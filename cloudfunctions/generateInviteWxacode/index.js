const cloud = require("wx-server-sdk")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()

const NICKNAMES_COLLECTION = "fc_nicknames"
const PAGE_PATH = "pages/share_entry/share_entry"
const ENV_VERSION = "develop"

function successResponse(data, message = "生成成功") {
  return {
    success: true,
    code: "OK",
    message,
    data
  }
}

function errorResponse(code, message) {
  return {
    success: false,
    code,
    message,
    data: null
  }
}

function normalizeText(value) {
  return String(value || "").trim()
}

function validateFcId(fcId) {
  if (!fcId) return "FC-ID 不能为空"
  if (!fcId.startsWith("FC-")) return "FC-ID 必须以 FC- 开头"
  if (!/^FC-[0-9A-Za-z_-]+$/.test(fcId)) return "FC-ID 格式不正确"
  return ""
}

async function findInviterByFcId(fcId) {
  const res = await db.collection(NICKNAMES_COLLECTION)
    .where({
      fc_id: fcId
    })
    .limit(1)
    .get()

  const list = Array.isArray(res.data) ? res.data : []
  return list[0] || null
}

exports.main = async (event) => {
  const fcId = normalizeText(event && event.fcId)
  const validateMessage = validateFcId(fcId)

  if (validateMessage) {
    return errorResponse("INVALID_FC_ID", validateMessage)
  }

  try {
    const inviter = await findInviterByFcId(fcId)

    if (!inviter) {
      return errorResponse("INVITER_NOT_FOUND", "未找到邀请人")
    }

    const scene = `ref=${fcId}`
    const timestamp = Date.now()
    const cloudPath = `invite-wxacodes/${fcId}/invite-${timestamp}.png`

    const wxacodeRes = await cloud.openapi.wxacode.getUnlimited({
      scene,
      page: PAGE_PATH,
      check_path: false,
      env_version: ENV_VERSION
    })

    const uploadRes = await cloud.uploadFile({
      cloudPath,
      fileContent: wxacodeRes.buffer
    })

    return successResponse({
      fileID: uploadRes.fileID,
      cloudPath,
      scene,
      page: PAGE_PATH
    })
  } catch (err) {
    console.error("[generateInviteWxacode] failed:", err)
    return errorResponse("GENERATE_FAILED", "小程序码生成失败")
  }
}
