const cloud = require("wx-server-sdk")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const OFFLINE_ACTIVITY_COLLECTION = "fc_offline_activities"
const OFFLINE_ACTIVITY_DRAFT_COLLECTION = "fc_offline_activity_drafts"
const MERCHANT_COLLECTION = "fc_merchants"
const NICKNAMES_COLLECTION = "fc_nicknames"
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const UPDATE_FORBIDDEN_FIELDS = [
  "_id",
  "_openid",
  "activityId",
  "id",
  "createdAt"
]
const PAID_VERIFICATION_METHOD = "onsite_qr_verify"
const PAID_VERIFICATION_METHOD_TEXT = "到场扫码核销"
const REFUND_POLICY_TEXT_MAP = {
  refundable: "可退款",
  no_refund: "不支持退款",
  before_24h: "可退款",
  before_48h: "可退款"
}

function normalizeText(value) {
  return String(value || "").trim()
}

function getNow() {
  return new Date().toISOString()
}

function safeObject(value) {
  return value && typeof value === "object" && !Array.isArray(value) ? value : {}
}

function buildError(code, message) {
  const error = new Error(message)
  error.errCode = code
  return error
}

function pickFcId(record) {
  return normalizeText(record && (record.fc_id || record.fcId))
}

function pickMerchantId(record) {
  return normalizeText(record && (
    record.merchantId ||
    record.merchant_id ||
    record.storeId ||
    record.store_id
  ))
}

function pickStoreId(record) {
  return normalizeText(record && (
    record.storeId ||
    record.store_id ||
    record.merchantId ||
    record.merchant_id
  ))
}

function pickMerchantOwnerFcId(record) {
  return normalizeText(record && (
    record.fc_id ||
    record.fcId ||
    record.owner_fc_id ||
    record.ownerFcId ||
    record.operator_fc_id ||
    record.operatorFcId
  ))
}

async function findOne(collection, query) {
  const res = await db.collection(collection)
    .where(query)
    .limit(1)
    .get()

  const list = Array.isArray(res.data) ? res.data : []
  return list[0] || null
}

async function findCurrentUser(wxContext) {
  const openid = normalizeText(wxContext && wxContext.OPENID)
  if (!openid) throw buildError("NO_OPENID", "未获取到 openid")

  const profile = await findOne(USER_PROFILES_COLLECTION, { _openid: openid })
  if (profile && pickFcId(profile)) {
    return {
      openid,
      fcId: pickFcId(profile),
      profile
    }
  }

  const nickname = await findOne(NICKNAMES_COLLECTION, { _openid: openid })
  if (nickname && pickFcId(nickname)) {
    return {
      openid,
      fcId: pickFcId(nickname),
      profile: nickname
    }
  }

  throw buildError("FC_ID_REQUIRED", "请先登录或注册 FC-ID")
}

function buildMerchantQueries(merchantId, callerFcId) {
  const safeMerchantId = normalizeText(merchantId)
  const safeFcId = normalizeText(callerFcId)
  if (!safeMerchantId || !safeFcId) return []

  return [
    { merchant_id: safeMerchantId, fc_id: safeFcId },
    { store_id: safeMerchantId, fc_id: safeFcId },
    { merchantId: safeMerchantId, fc_id: safeFcId },
    { storeId: safeMerchantId, fc_id: safeFcId },
    { merchant_id: safeMerchantId, owner_fc_id: safeFcId },
    { store_id: safeMerchantId, owner_fc_id: safeFcId },
    { merchant_id: safeMerchantId, operator_fc_id: safeFcId },
    { store_id: safeMerchantId, operator_fc_id: safeFcId }
  ]
}

async function findMerchantPermission(merchantId, callerFcId) {
  const queries = buildMerchantQueries(merchantId, callerFcId)

  for (let index = 0; index < queries.length; index += 1) {
    const merchant = await findOne(MERCHANT_COLLECTION, queries[index])
    if (merchant) return merchant
  }

  return null
}

async function findAnyMerchantForCaller(callerFcId) {
  const safeFcId = normalizeText(callerFcId)
  if (!safeFcId) return null

  const queries = [
    { fc_id: safeFcId },
    { owner_fc_id: safeFcId },
    { operator_fc_id: safeFcId }
  ]

  for (let index = 0; index < queries.length; index += 1) {
    const merchant = await findOne(MERCHANT_COLLECTION, queries[index])
    if (merchant) return merchant
  }

  return null
}

async function assertMerchantAccess(wxContext, record = {}, currentRecord = null) {
  const user = await findCurrentUser(wxContext)
  const targetMerchantId = pickMerchantId(currentRecord) ||
    pickStoreId(currentRecord) ||
    pickMerchantId(record) ||
    pickStoreId(record)
  let merchant = null

  if (targetMerchantId) {
    merchant = await findMerchantPermission(targetMerchantId, user.fcId)
  } else {
    merchant = await findAnyMerchantForCaller(user.fcId)
  }

  if (!merchant) {
    throw buildError("MERCHANT_REQUIRED", "需要商户或店铺操作权限")
  }

  const merchantId = pickMerchantId(merchant)
  const storeId = pickStoreId(merchant) || merchantId
  const merchantFcId = pickMerchantOwnerFcId(merchant) || user.fcId

  return {
    user,
    merchant,
    merchantId,
    storeId,
    merchantFcId
  }
}

function applyServerOwnerFields(record, access, wxContext, currentRecord = null) {
  const source = currentRecord || {}
  const callerOpenid = normalizeText(wxContext && wxContext.OPENID)
  const creatorOpenid = normalizeText(source.creatorOpenid) || callerOpenid
  const creatorFcId = normalizeText(source.creatorFcId) || access.user.fcId

  return Object.assign({}, record, {
    creatorOpenid,
    creatorFcId,
    merchantId: normalizeText(source.merchantId) || access.merchantId,
    storeId: normalizeText(source.storeId) || access.storeId,
    merchantFcId: normalizeText(source.merchantFcId) || access.merchantFcId
  })
}

function normalizeRefundPolicy(value) {
  const policy = normalizeText(value)
  if (policy === "before_24h" || policy === "before_48h") return "refundable"
  return REFUND_POLICY_TEXT_MAP[policy] ? policy : "refundable"
}

function getRefundPolicyText(value) {
  const policy = normalizeRefundPolicy(value)
  return REFUND_POLICY_TEXT_MAP[policy] || REFUND_POLICY_TEXT_MAP.refundable
}

function normalizeActivityRuleFields(record = {}, currentRecord = null) {
  const currentIsPaid = currentRecord && (currentRecord.isPaid === true || normalizeText(currentRecord.participationType) === "presale")
  const isPaid = record.isPaid === true || normalizeText(record.participationType) === "presale" || currentIsPaid
  const nextRecord = Object.assign({}, record)

  if (isPaid) {
    nextRecord.isPaid = true
    nextRecord.participationType = "presale"
    nextRecord.confirmMode = "verify"
    nextRecord.verificationMethod = PAID_VERIFICATION_METHOD
    nextRecord.verificationMethodText = PAID_VERIFICATION_METHOD_TEXT
    nextRecord.refundPolicy = normalizeRefundPolicy(record.refundPolicy)
    nextRecord.refundPolicyText = getRefundPolicyText(record.refundPolicy)
    delete nextRecord.completionMethod
    return nextRecord
  }

  nextRecord.isPaid = false
  nextRecord.participationType = "none"
  nextRecord.verificationMethod = ""
  nextRecord.verificationMethodText = ""
  nextRecord.refundPolicy = ""
  nextRecord.refundPolicyText = ""
  return nextRecord
}

async function findActivityByActivityId(activityId) {
  const safeActivityId = normalizeText(activityId)
  if (!safeActivityId) return null

  const res = await db.collection(OFFLINE_ACTIVITY_COLLECTION)
    .where({ activityId: safeActivityId })
    .limit(1)
    .get()

  return Array.isArray(res.data) && res.data[0] ? res.data[0] : null
}

async function createActivity(payload, wxContext) {
  const access = await assertMerchantAccess(wxContext, payload)
  const record = normalizeActivityRuleFields(Object.assign({}, safeObject(payload), {
    _openid: wxContext.OPENID || "",
    status: "published",
    source: "merchant_publish",
    createdAt: normalizeText(payload.createdAt) || getNow(),
    updatedAt: getNow()
  }))
  const safeRecord = applyServerOwnerFields(record, access, wxContext)

  const res = await db.collection(OFFLINE_ACTIVITY_COLLECTION).add({
    data: safeRecord
  })

  return {
    ok: true,
    id: normalizeText(res && res._id),
    activityId: normalizeText(safeRecord.activityId),
    record: safeRecord
  }
}

async function updateActivity(activityId, payload, wxContext) {
  const safeActivityId = normalizeText(activityId || payload.activityId)
  if (!safeActivityId) {
    return {
      ok: false,
      message: "activityId is required"
    }
  }

  const currentRecord = await findActivityByActivityId(safeActivityId)
  if (!currentRecord) {
    return {
      ok: false,
      message: "activity not found"
    }
  }

  const access = await assertMerchantAccess(wxContext, payload, currentRecord)
  const updatePayload = normalizeActivityRuleFields(Object.assign({}, safeObject(payload), {
    updatedAt: getNow()
  }), currentRecord)
  let updated = 0

  UPDATE_FORBIDDEN_FIELDS.forEach(field => {
    delete updatePayload[field]
  })
  const safeUpdatePayload = applyServerOwnerFields(updatePayload, access, wxContext, currentRecord)

  const byActivityId = await db.collection(OFFLINE_ACTIVITY_COLLECTION)
    .where({ activityId: safeActivityId })
    .update({ data: safeUpdatePayload })
  updated = Number((byActivityId && byActivityId.stats && byActivityId.stats.updated) || 0)

  if (!updated && currentRecord && currentRecord._id) {
    const byDoc = await db.collection(OFFLINE_ACTIVITY_COLLECTION)
      .doc(currentRecord._id)
      .update({ data: safeUpdatePayload })
    updated = Number((byDoc && byDoc.stats && byDoc.stats.updated) || 0)
  }

  return {
    ok: true,
    activityId: safeActivityId,
    updated,
    record: safeUpdatePayload
  }
}

async function saveDraft(payload, wxContext) {
  const fields = safeObject(payload.fields)
  const access = await assertMerchantAccess(wxContext, fields)
  const activityId = normalizeText(payload.activityId || fields.activityId)
  const now = getNow()
  const record = {
    _openid: wxContext.OPENID || "",
    activityId,
    fields: applyServerOwnerFields(fields, access, wxContext),
    status: "draft",
    source: "merchant_publish_draft",
    updatedAt: now
  }

  const existing = await db.collection(OFFLINE_ACTIVITY_DRAFT_COLLECTION)
    .where({ _openid: wxContext.OPENID || "" })
    .limit(1)
    .get()
  const current = Array.isArray(existing.data) && existing.data[0] ? existing.data[0] : null

  if (current && current._id) {
    await db.collection(OFFLINE_ACTIVITY_DRAFT_COLLECTION)
      .doc(current._id)
      .update({
        data: Object.assign({}, record, {
          createdAt: current.createdAt || now
        })
      })
  } else {
    await db.collection(OFFLINE_ACTIVITY_DRAFT_COLLECTION)
      .add({
        data: Object.assign({}, record, {
          createdAt: now
        })
      })
  }

  return {
    ok: true,
    activityId,
    record
  }
}

async function getDraft(wxContext) {
  await assertMerchantAccess(wxContext)
  const res = await db.collection(OFFLINE_ACTIVITY_DRAFT_COLLECTION)
    .where({ _openid: wxContext.OPENID || "" })
    .orderBy("updatedAt", "desc")
    .limit(1)
    .get()
  const draft = Array.isArray(res.data) && res.data[0] ? res.data[0] : null

  return {
    ok: true,
    draft
  }
}

async function clearDraft(wxContext) {
  await assertMerchantAccess(wxContext)
  const res = await db.collection(OFFLINE_ACTIVITY_DRAFT_COLLECTION)
    .where({ _openid: wxContext.OPENID || "" })
    .remove()

  return {
    ok: true,
    removed: Number((res && res.stats && res.stats.removed) || 0)
  }
}

exports.main = async (event = {}) => {
  const wxContext = cloud.getWXContext()
  const action = normalizeText(event.action)
  const payload = safeObject(event.payload)

  try {
    if (action === "create") return createActivity(payload, wxContext)
    if (action === "update") return updateActivity(event.activityId, payload, wxContext)
    if (action === "saveDraft") return saveDraft(payload, wxContext)
    if (action === "getDraft") return getDraft(wxContext)
    if (action === "clearDraft") return clearDraft(wxContext)

    return {
      ok: false,
      message: "unknown action"
    }
  } catch (error) {
    console.error("offlineActivityService failed:", error)
    return {
      ok: false,
      message: error.message || "offline activity service failed",
      errCode: error.errCode || "",
      errMsg: error.errMsg || ""
    }
  }
}
