const cloud = require("wx-server-sdk")
const crypto = require("crypto")
const https = require("https")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const OCR_HOST = "ocr.tencentcloudapi.com"
const OCR_SERVICE = "ocr"
const OCR_ACTION = "BusinessLicenseOCR"
const OCR_VERSION = "2018-11-19"
const DEFAULT_REGION = "ap-guangzhou"

function normalizeText(value) {
  return String(value || "").trim()
}

function fail(code, message) {
  return {
    ok: false,
    code,
    message,
    data: null
  }
}

function success(data) {
  return {
    ok: true,
    code: "OK",
    message: "识别成功",
    data
  }
}

function sha256(value, encoding = "hex") {
  return crypto.createHash("sha256").update(value).digest(encoding)
}

function hmacSha256(key, value, encoding) {
  return crypto.createHmac("sha256", key).update(value).digest(encoding)
}

function getSecretConfig() {
  return {
    secretId: normalizeText(process.env.TENCENT_SECRET_ID || process.env.TC_SECRET_ID),
    secretKey: normalizeText(process.env.TENCENT_SECRET_KEY || process.env.TC_SECRET_KEY),
    region: normalizeText(process.env.TENCENT_OCR_REGION || process.env.TC_OCR_REGION) || DEFAULT_REGION
  }
}

function buildAuthorization({ secretId, secretKey, timestamp, payload }) {
  const date = new Date(timestamp * 1000).toISOString().slice(0, 10)
  const canonicalHeaders = `content-type:application/json; charset=utf-8\nhost:${OCR_HOST}\nx-tc-action:${OCR_ACTION.toLowerCase()}\n`
  const signedHeaders = "content-type;host;x-tc-action"
  const hashedRequestPayload = sha256(payload)
  const canonicalRequest = [
    "POST",
    "/",
    "",
    canonicalHeaders,
    signedHeaders,
    hashedRequestPayload
  ].join("\n")

  const credentialScope = `${date}/${OCR_SERVICE}/tc3_request`
  const stringToSign = [
    "TC3-HMAC-SHA256",
    timestamp,
    credentialScope,
    sha256(canonicalRequest)
  ].join("\n")

  const secretDate = hmacSha256(`TC3${secretKey}`, date)
  const secretService = hmacSha256(secretDate, OCR_SERVICE)
  const secretSigning = hmacSha256(secretService, "tc3_request")
  const signature = hmacSha256(secretSigning, stringToSign, "hex")

  return `TC3-HMAC-SHA256 Credential=${secretId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`
}

function postTencentOcr(payload, config) {
  const timestamp = Math.floor(Date.now() / 1000)
  const authorization = buildAuthorization({
    secretId: config.secretId,
    secretKey: config.secretKey,
    timestamp,
    payload
  })

  const options = {
    hostname: OCR_HOST,
    method: "POST",
    path: "/",
    headers: {
      "Authorization": authorization,
      "Content-Type": "application/json; charset=utf-8",
      "Host": OCR_HOST,
      "X-TC-Action": OCR_ACTION,
      "X-TC-Version": OCR_VERSION,
      "X-TC-Timestamp": String(timestamp),
      "X-TC-Region": config.region
    }
  }

  return new Promise((resolve, reject) => {
    const req = https.request(options, res => {
      const chunks = []

      res.on("data", chunk => chunks.push(chunk))
      res.on("end", () => {
        const body = Buffer.concat(chunks).toString("utf8")
        try {
          resolve(JSON.parse(body))
        } catch (error) {
          reject(new Error(`OCR response parse failed: ${body}`))
        }
      })
    })

    req.on("error", reject)
    req.write(payload)
    req.end()
  })
}

function pickInfo(infos, labels) {
  if (!Array.isArray(infos)) return ""

  for (let i = 0; i < labels.length; i += 1) {
    const label = labels[i]
    const found = infos.find(item => {
      const name = normalizeText(item && (item.Name || item.name || item.Title || item.title))
      return name.indexOf(label) !== -1
    })

    if (found) {
      const value = normalizeText(found.Value || found.value || found.Text || found.text)
      if (value) return value
    }
  }

  return ""
}

function normalizeEstablishedDate(value) {
  const text = normalizeText(value)
  if (!text) return ""

  const match = text.match(/(\d{4})[年./-]?(\d{1,2})[月./-]?(\d{1,2})/)
  if (!match) return text

  const year = match[1]
  const month = String(match[2]).padStart(2, "0")
  const day = String(match[3]).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function normalizeLicenseType(value) {
  const text = normalizeText(value)
  if (text.indexOf("个体") !== -1) return "个体工商户"
  if (text.indexOf("公司") !== -1 || text.indexOf("企业") !== -1 || text.indexOf("有限") !== -1) return "企业 / 公司"
  return text ? "其他组织" : ""
}

function normalizeOcrResponse(raw) {
  const response = raw && raw.Response ? raw.Response : {}
  const infos = response.BusinessLicenseInfos || response.BusinessLicenseInfo || []
  const type = normalizeText(response.Type || pickInfo(infos, ["类型", "主体类型"]))
  const address = normalizeText(response.Address || pickInfo(infos, ["住所", "经营场所", "地址"]))

  return {
    businessLicenseType: normalizeLicenseType(type),
    unifiedSocialCreditCode: normalizeText(response.RegNum || response.CreditCode || pickInfo(infos, ["统一社会信用代码", "注册号"])).toUpperCase(),
    businessEntityName: normalizeText(response.Name || pickInfo(infos, ["名称"])),
    legalPersonName: normalizeText(response.Person || response.LegalPerson || pickInfo(infos, ["法定代表人", "经营者", "负责人"])),
    businessRegisteredAddress: address,
    businessRegisteredCity: "",
    businessEstablishedDate: normalizeEstablishedDate(response.SetDate || pickInfo(infos, ["成立日期", "注册日期", "成立时间"])),
    raw
  }
}

exports.main = async (event = {}) => {
  const fileID = normalizeText(event.fileID || event.fileId)
  if (!fileID || fileID.indexOf("cloud://") !== 0) {
    return fail("INVALID_FILE", "请先上传营业执照图片")
  }

  const config = getSecretConfig()
  if (!config.secretId || !config.secretKey) {
    return fail("OCR_NOT_CONFIGURED", "未配置腾讯云 OCR 密钥")
  }

  try {
    const fileRes = await cloud.downloadFile({ fileID })
    const fileContent = fileRes && fileRes.fileContent
    if (!fileContent || !Buffer.isBuffer(fileContent)) {
      return fail("FILE_DOWNLOAD_FAILED", "营业执照图片读取失败")
    }

    const payload = JSON.stringify({
      ImageBase64: fileContent.toString("base64")
    })
    const raw = await postTencentOcr(payload, config)

    if (raw && raw.Response && raw.Response.Error) {
      return fail(raw.Response.Error.Code || "OCR_FAILED", raw.Response.Error.Message || "营业执照识别失败")
    }

    return success(normalizeOcrResponse(raw))
  } catch (error) {
    console.error("[merchant_license_ocr] failed:", error)
    return fail("SERVER_ERROR", error && error.message ? error.message : "营业执照识别失败")
  }
}
