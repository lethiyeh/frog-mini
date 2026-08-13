const cloud = require("wx-server-sdk")

const MERCHANT_COLLECTION = "fc_merchants"
const ENTITY_COLLECTION = "fc_merchant_entities"
const ADMIN_FC_IDS = ["FC-000001"]
const STORE_CODE_ASSIGNED_BY = "admin_manual_2026_05_24"
const DEFAULT_LIMIT = 50
const MAX_LIMIT = 100
const HISTORICAL_STORE_CODE_MAPPING = [
  {
    _id: "69d4baf669dca7de041239353358a475",
    shop_name: "豆豆的小店",
    merchant_id: "store_1776068574479_sbgjot",
    store_id: "store_1776068574479_sbgjot",
    store_code: "STORE-000001",
    official_store_id: "STORE-000001"
  },
  {
    _id: "5065eed869e5ddcb004918f71a9f9718",
    shop_name: "豆豆的小店店",
    merchant_id: "store_1776672201812_600",
    store_id: "store_1776672201812_600",
    store_code: "STORE-000002",
    official_store_id: "STORE-000002"
  },
  {
    _id: "1bbc242969e5ead20049c10e69355ab4",
    shop_name: "豆豆379",
    merchant_id: "store_1776675577530_788",
    store_id: "store_1776675577530_788",
    store_code: "STORE-000003",
    official_store_id: "STORE-000003"
  }
]

let db = null
let cloudReady = false

function initCloud() {
  if (!cloudReady) {
    cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
    cloudReady = true
  }
}

function getDb() {
  initCloud()

  if (!db) {
    db = cloud.database()
  }

  return db
}

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeStatus(value) {
  const status = normalizeText(value).toLowerCase()
  if (status === "approved") return "approved"
  if (status === "pending") return "pending"
  if (status === "rejected") return "rejected"
  return "none"
}

function normalizeLimit(value) {
  const num = Number(value || DEFAULT_LIMIT)
  if (!Number.isFinite(num) || num <= 0) return DEFAULT_LIMIT
  return Math.min(Math.floor(num), MAX_LIMIT)
}

function successList(list, authInfo, limit) {
  const safeList = Array.isArray(list) ? list : []

  return {
    ok: true,
    success: true,
    code: "OK",
    message: "OK",
    action: "listPending",
    count: safeList.length,
    list: safeList,
    data: {
      action: "listPending",
      collection: ENTITY_COLLECTION,
      auth: authInfo || null,
      limit,
      total: safeList.length,
      items: safeList
    }
  }
}

function successAction(action, data = {}) {
  return {
    ok: true,
    success: true,
    code: "OK",
    message: "OK",
    action,
    data
  }
}

function healthCheck() {
  return {
    ok: true,
    success: true,
    code: "OK",
    action: "healthCheck",
    message: "admin_merchant_qualification alive"
  }
}

function getStoreCodeSnapshot(item) {
  const safeItem = item && typeof item === "object" ? item : {}

  return {
    _id: normalizeText(safeItem._id),
    shop_name: normalizeText(safeItem.shop_name),
    merchant_id: normalizeText(safeItem.merchant_id),
    store_id: normalizeText(safeItem.store_id),
    store_code: normalizeText(safeItem.store_code),
    official_store_id: normalizeText(safeItem.official_store_id),
    store_code_assigned_at: safeItem.store_code_assigned_at || null,
    store_code_assigned_by: normalizeText(safeItem.store_code_assigned_by)
  }
}

function compareHistoricalStore(item, expected) {
  const actual = getStoreCodeSnapshot(item)
  const checks = [
    {
      field: "shop_name",
      expected: expected.shop_name,
      actual: actual.shop_name,
      ok: actual.shop_name === expected.shop_name
    },
    {
      field: "merchant_id",
      expected: expected.merchant_id,
      actual: actual.merchant_id,
      ok: actual.merchant_id === expected.merchant_id
    },
    {
      field: "store_id",
      expected: expected.store_id,
      actual: actual.store_id,
      ok: actual.store_id === expected.store_id
    }
  ]

  return {
    _id: expected._id,
    shop_name: expected.shop_name,
    store_code: expected.store_code,
    official_store_id: expected.official_store_id,
    ok: checks.every((check) => check.ok),
    checks,
    before: actual
  }
}

async function readHistoricalStoreCodeTargets(database) {
  const results = []

  for (const expected of HISTORICAL_STORE_CODE_MAPPING) {
    const res = await database.collection(MERCHANT_COLLECTION)
      .doc(expected._id)
      .get()
    const doc = res && res.data ? res.data : null

    if (!doc) {
      results.push({
        _id: expected._id,
        shop_name: expected.shop_name,
        store_code: expected.store_code,
        official_store_id: expected.official_store_id,
        ok: false,
        checks: [
          {
            field: "_id",
            expected: expected._id,
            actual: "",
            ok: false
          }
        ],
        before: null
      })
    } else {
      results.push(compareHistoricalStore(doc, expected))
    }
  }

  return results
}

function fail(code, message, detail = "") {
  return {
    ok: false,
    success: false,
    code,
    message,
    detail: normalizeText(detail),
    data: null
  }
}

function ensureAdmin(adminFcId) {
  const safeAdminFcId = normalizeText(adminFcId)

  if (!safeAdminFcId || !ADMIN_FC_IDS.includes(safeAdminFcId)) {
    return fail("NO_PERMISSION", "无管理员权限")
  }

  return null
}

function normalizeMerchantQualification(item) {
  const merchantStatus = normalizeStatus(item.merchant_qualification_status || item.merchantQualificationStatus)
  const licenseStatus = normalizeStatus(item.business_license_status || item.businessLicenseStatus)

  return {
    merchantDocId: normalizeText(item._id || item.ent_id),
    entId: normalizeText(item.ent_id),
    merchantId: normalizeText(item.merchant_id || item.store_id || item.merchantId || item.storeId),
    storeId: normalizeText(item.store_id || item.storeId || item.merchant_id || item.merchantId),
    shopName: normalizeText(item.shop_name || item.shopName || item.enterprise_name),
    businessEntityName: normalizeText(item.business_entity_name || item.businessEntityName || item.enterprise_name),
    businessSubjectType: normalizeText(item.business_subject_type || item.businessSubjectType),
    unifiedSocialCreditCode: normalizeText(item.unified_social_credit_code || item.unifiedSocialCreditCode),
    legalPersonName: normalizeText(item.legal_person_name || item.legalPersonName),
    businessRegisteredCity: normalizeText(item.business_registered_city || item.businessRegisteredCity),
    businessRegisteredAddress: normalizeText(item.business_registered_address || item.businessRegisteredAddress),
    businessEstablishedDate: normalizeText(item.business_established_date || item.businessEstablishedDate),
    businessScope: normalizeText(item.business_scope || item.businessScope),
    businessLicenseTermType: normalizeText(item.business_license_term_type || item.businessLicenseTermType),
    businessLicenseValidFrom: normalizeText(item.business_license_valid_from || item.businessLicenseValidFrom),
    businessLicenseValidTo: normalizeText(item.business_license_valid_to || item.businessLicenseValidTo),
    businessLicenseUrl: normalizeText(item.business_license_url || item.businessLicenseUrl),
    qualificationContactName: normalizeText(item.qualification_contact_name || item.qualificationContactName),
    qualificationContactPhone: normalizeText(item.qualification_contact_phone || item.qualificationContactPhone),
    qualificationContactWechat: normalizeText(item.qualification_contact_wechat || item.qualificationContactWechat),
    qualificationSubmitterFcId: normalizeText(item.qualification_submitter_fc_id || item.qualificationSubmitterFcId),
    qualificationSubmittedAt: item.qualification_submitted_at || item.qualificationSubmittedAt || "",
    operatorFcId: normalizeText(item.operator_fc_id || item.operatorFcId || item.qualification_submitter_fc_id),
    ownerFcId: normalizeText(item.owner_fc_id || item.ownerFcId),
    fcId: normalizeText(item.fc_id || item.fcId),
    merchantQualificationStatus: merchantStatus,
    businessLicenseStatus: licenseStatus
  }
}

async function assignHistoricalStoreCodes() {
  try {
    const database = getDb()
    const validations = await readHistoricalStoreCodeTargets(database)
    const failedValidations = validations.filter((item) => !item.ok)

    if (failedValidations.length) {
      return fail(
        "STORE_CODE_TARGET_MISMATCH",
        "历史会员店校验不一致，已停止写入",
        JSON.stringify({
          collection: MERCHANT_COLLECTION,
          failed: failedValidations
        })
      )
    }

    const writeResults = []

    for (const expected of HISTORICAL_STORE_CODE_MAPPING) {
      const res = await database.collection(MERCHANT_COLLECTION)
        .doc(expected._id)
        .update({
          data: {
            store_code: expected.store_code,
            official_store_id: expected.official_store_id,
            store_code_assigned_at: database.serverDate(),
            store_code_assigned_by: STORE_CODE_ASSIGNED_BY
          }
        })

      writeResults.push({
        _id: expected._id,
        shop_name: expected.shop_name,
        store_code: expected.store_code,
        official_store_id: expected.official_store_id,
        updated: res && res.stats ? res.stats.updated : res && res.updated
      })
    }

    const finalReads = await readHistoricalStoreCodeTargets(database)
    const finalResults = finalReads.map((item) => ({
      _id: item._id,
      shop_name: item.shop_name,
      merchant_id: item.before && item.before.merchant_id,
      store_id: item.before && item.before.store_id,
      store_code: item.before && item.before.store_code,
      official_store_id: item.before && item.before.official_store_id,
      store_code_assigned_at: item.before && item.before.store_code_assigned_at,
      store_code_assigned_by: item.before && item.before.store_code_assigned_by
    }))

    return successAction("assignHistoricalStoreCodes", {
      collection: MERCHANT_COLLECTION,
      assignedBy: STORE_CODE_ASSIGNED_BY,
      validations,
      writeResults,
      finalResults
    })
  } catch (error) {
    console.error("[admin_merchant_qualification] assignHistoricalStoreCodes catch:", error && error.message)
    return fail(
      "STORE_CODE_ASSIGN_ERROR",
      error && error.message ? error.message : "历史会员店 STORE 编号写入失败",
      String(error && error.stack ? error.stack : error)
    )
  }
}

async function getLicenseTempUrl(event) {
  const fileId = normalizeText(event.fileId || event.businessLicenseUrl)

  if (!fileId) {
    return fail("MISSING_FILE_ID", "缺少执照文件 ID")
  }

  if (!fileId.startsWith("cloud://")) {
    return fail("INVALID_FILE_ID", "只支持 cloud:// 云存储文件")
  }

  try {
    initCloud()

    const res = await cloud.getTempFileURL({
      fileList: [fileId]
    })
    const fileItem = Array.isArray(res.fileList) ? res.fileList[0] : null
    const tempUrl = normalizeText(fileItem && (fileItem.tempFileURL || fileItem.url))

    if (!tempUrl) {
      return fail(
        "TEMP_URL_ERROR",
        "获取执照临时链接失败",
        JSON.stringify({
          fileID: fileItem && fileItem.fileID,
          status: fileItem && fileItem.status,
          errMsg: fileItem && fileItem.errMsg
        })
      )
    }

    console.log("[admin_merchant_qualification] getLicenseTempUrl ok:", {
      hasFileId: Boolean(fileId),
      hasTempUrl: Boolean(tempUrl)
    })

    return {
      ok: true,
      success: true,
      code: "OK",
      message: "OK",
      action: "getLicenseTempUrl",
      fileId,
      tempUrl,
      data: {
        fileId,
        tempUrl
      }
    }
  } catch (error) {
    console.error("[admin_merchant_qualification] getLicenseTempUrl catch:", error && error.message)
    return fail(
      "TEMP_URL_ERROR",
      error && error.message ? error.message : "获取执照临时链接失败",
      String(error && error.stack ? error.stack : error)
    )
  }
}

async function listPending(event, authInfo) {
  const limit = normalizeLimit(event.limit)
  const database = getDb()
  const res = await database.collection(ENTITY_COLLECTION)
    .where({
      merchant_qualification_status: "pending"
    })
    .limit(limit)
    .get()

  const rawList = Array.isArray(res.data) ? res.data : []
  const list = rawList
    .slice(0, limit)
    .map(normalizeMerchantQualification)

  console.log("[admin_merchant_qualification] query count:", {
    entityQualificationPending: rawList.length,
    returned: list.length
  })

  return successList(list, authInfo, limit)
}

async function reviewQualification(event, status, adminFcId) {
  const merchantDocId = normalizeText(event.merchantDocId || event._id)
  const rejectReason = normalizeText(event.rejectReason || event.qualificationRejectReason)

  if (!merchantDocId) {
    return fail("MISSING_MERCHANT_DOC_ID", "缺少主体认证记录 ID")
  }

  if (status === "rejected" && !rejectReason) {
    return fail("MISSING_REJECT_REASON", "请填写拒绝原因")
  }

  try {
    const database = getDb()
    const updateData = {
      merchant_qualification_status: status,
      business_license_status: status,
      qualification_reviewed_at: database.serverDate(),
      qualification_reviewer_fc_id: adminFcId,
      qualification_reject_reason: status === "rejected" ? rejectReason : ""
    }

    const res = await database.collection(ENTITY_COLLECTION)
      .doc(merchantDocId)
      .update({
        data: updateData
      })

    console.log("[admin_merchant_qualification] review ok:", {
      action: status === "approved" ? "approve" : "reject",
      merchantDocId,
      updated: res && res.stats ? res.stats.updated : res && res.updated
    })

    return successAction(status === "approved" ? "approve" : "reject", {
      merchantDocId,
      status,
      updated: res && res.stats ? res.stats.updated : res && res.updated
    })
  } catch (error) {
    console.error("[admin_merchant_qualification] review catch:", error && error.message)
    return fail(
      "DB_UPDATE_ERROR",
      error && error.message ? error.message : "主体认证审核写入失败",
      String(error && error.stack ? error.stack : error)
    )
  }
}

exports.main = async (event = {}) => {
  try {
    const action = normalizeText(event.action)
    const adminFcId = normalizeText(event.adminFcId)

    console.log("[admin_merchant_qualification] request:", {
      action,
      adminFcId
    })

    if (action === "healthCheck") {
      return healthCheck()
    }

    if (
      action !== "listPending" &&
      action !== "getLicenseTempUrl" &&
      action !== "approve" &&
      action !== "reject" &&
      action !== "assignHistoricalStoreCodes"
    ) {
      return fail("UNSUPPORTED_ACTION", "当前版本只支持 listPending / getLicenseTempUrl / approve / reject / assignHistoricalStoreCodes")
    }

    const adminError = ensureAdmin(adminFcId)
    if (adminError) return adminError

    const authInfo = {
      adminFcId,
      mode: "ADMIN_FC_ID_TEMP_WHITELIST",
      note: "0.1 内测临时方案：当前仅校验 adminFcId，后续必须升级为正式管理员角色表"
    }

    if (action === "getLicenseTempUrl") {
      return await getLicenseTempUrl(event)
    }

    if (action === "approve") {
      return await reviewQualification(event, "approved", adminFcId)
    }

    if (action === "reject") {
      return await reviewQualification(event, "rejected", adminFcId)
    }

    if (action === "assignHistoricalStoreCodes") {
      return await assignHistoricalStoreCodes()
    }

    return await listPending(event, authInfo)
  } catch (error) {
    console.error("[admin_merchant_qualification] catch:", error && error.message)
    return fail(
      "DB_ERROR",
      error && error.message ? error.message : "数据库查询失败",
      String(error && error.stack ? error.stack : error)
    )
  }
}
