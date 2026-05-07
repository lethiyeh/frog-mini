const cloud = require("wx-server-sdk")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const OFFLINE_ACTIVITY_COLLECTION = "fc_offline_activities"
const OFFLINE_ACTIVITY_DRAFT_COLLECTION = "fc_offline_activity_drafts"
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
  const record = normalizeActivityRuleFields(Object.assign({}, safeObject(payload), {
    _openid: wxContext.OPENID || "",
    creatorOpenid: normalizeText(payload.creatorOpenid) || wxContext.OPENID || "",
    status: "published",
    source: "merchant_publish",
    createdAt: normalizeText(payload.createdAt) || getNow(),
    updatedAt: getNow()
  }))

  const res = await db.collection(OFFLINE_ACTIVITY_COLLECTION).add({
    data: record
  })

  return {
    ok: true,
    id: normalizeText(res && res._id),
    activityId: normalizeText(record.activityId),
    record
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
  const updatePayload = normalizeActivityRuleFields(Object.assign({}, safeObject(payload), {
    creatorOpenid: normalizeText(payload.creatorOpenid) || (currentRecord && currentRecord.creatorOpenid) || wxContext.OPENID || "",
    updatedAt: getNow()
  }), currentRecord)
  let updated = 0

  UPDATE_FORBIDDEN_FIELDS.forEach(field => {
    delete updatePayload[field]
  })

  const byActivityId = await db.collection(OFFLINE_ACTIVITY_COLLECTION)
    .where({ activityId: safeActivityId })
    .update({ data: updatePayload })
  updated = Number((byActivityId && byActivityId.stats && byActivityId.stats.updated) || 0)

  if (!updated && currentRecord && currentRecord._id) {
    const byDoc = await db.collection(OFFLINE_ACTIVITY_COLLECTION)
      .doc(currentRecord._id)
      .update({ data: updatePayload })
    updated = Number((byDoc && byDoc.stats && byDoc.stats.updated) || 0)
  }

  return {
    ok: true,
    activityId: safeActivityId,
    updated,
    record: updatePayload
  }
}

async function saveDraft(payload, wxContext) {
  const fields = safeObject(payload.fields)
  const activityId = normalizeText(payload.activityId || fields.activityId)
  const now = getNow()
  const record = {
    _openid: wxContext.OPENID || "",
    activityId,
    fields,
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
