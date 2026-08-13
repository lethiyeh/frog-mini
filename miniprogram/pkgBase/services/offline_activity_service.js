const OFFLINE_ACTIVITY_COLLECTION = "fc_offline_activities"
const MERCHANT_OFFLINE_ACTIVITY_PREVIEW_STORAGE_KEY = "fc_merchant_offline_activity_preview_v1"
const OFFLINE_ACTIVITY_CLOUD_FUNCTION = "offlineActivityService"
const userStateService = require("../../shared/services/user-state-service")
const merchantCloudService = require("./merchant-cloud-service")
const DEFAULT_TICKET_UNIT = "人"
const PAID_VERIFICATION_METHOD = "onsite_qr_verify"
const PAID_VERIFICATION_METHOD_TEXT = "到场扫码核销"
const REFUND_POLICY_TEXT_MAP = {
  no_refund: "不支持退款",
  before_24h: "活动开始前24小时可退",
  before_48h: "活动开始前48小时可退"
}

function normalizeText(value) {
  return String(value || "").trim()
}

function getNow() {
  return new Date().toISOString()
}

function createActivityProductCode() {
  return `offline_activity_product_${Date.now()}_${Math.floor(Math.random() * 100000)}`
}

async function assertOfflineActivityPublishAccess() {
  if (userStateService.isForceVisitorMode()) {
    const error = new Error("fc_force_visitor_mode is active")
    error.code = "FORCE_VISITOR_MODE"
    error.stage = "identity"
    throw error
  }

  const fcId = normalizeText(wx.getStorageSync("fc_id"))
  if (!fcId) {
    const error = new Error("fc_id is required")
    error.code = "FC_ID_REQUIRED"
    error.stage = "identity"
    throw error
  }

  const profile = await merchantCloudService.getMerchantProfile()
  if (!profile || !normalizeText(profile.merchantId)) {
    const error = new Error("merchant identity is required")
    error.code = "MERCHANT_REQUIRED"
    error.stage = "merchant"
    throw error
  }

  return profile
}

function normalizeFingerprintText(value) {
  return normalizeText(value).replace(/\s+/g, " ").toLowerCase()
}

function normalizeFingerprintTime(value) {
  const text = normalizeText(value)
  if (!text) return ""

  const date = new Date(text)
  if (!Number.isNaN(date.getTime())) return date.toISOString()

  return text
}

function normalizeFingerprintAmount(value) {
  const amount = Number(String(value || "").replace(/[^\d.]/g, ""))
  return Number.isFinite(amount) ? String(Math.round(amount * 100) / 100) : "0"
}

function createStableHash(text) {
  let hash = 5381
  const source = String(text || "")

  for (let index = 0; index < source.length; index += 1) {
    hash = ((hash << 5) + hash) + source.charCodeAt(index)
    hash >>>= 0
  }

  return hash.toString(36)
}

function buildActivityFingerprint(payload = {}) {
  const isPaid = normalizeBoolean(payload.isPaid) || normalizeText(payload.participationType) === "presale"
  const parts = [
    normalizeText(payload.merchantId || payload.merchant_id || payload.storeId || payload.store_id || payload.merchantFcId || payload.creatorFcId),
    normalizeText(payload.storeId || payload.store_id || payload.merchantId || payload.merchant_id),
    normalizeFingerprintText(payload.title),
    normalizeFingerprintTime(payload.startAt || buildDateTime(payload.startDate, payload.startTime, "00:00")),
    normalizeFingerprintTime(payload.endAt || buildDateTime(payload.endDate, payload.endTime, "23:59")),
    normalizeFingerprintText(payload.location || payload.venueName || payload.address),
    normalizeFingerprintText(payload.categoryKey || payload.category || payload.activityType || payload.activityCategory),
    normalizeText(payload.participationType),
    isPaid ? "paid" : "free",
    normalizeFingerprintAmount(payload.price || payload.adultPrice || payload.ticketPrice || payload.activitySkuPrice)
  ]

  return `radar_${createStableHash(parts.join("|"))}`
}

async function callOfflineActivityCloud(action, data = {}) {
  if (!wx.cloud || typeof wx.cloud.callFunction !== "function") {
    const error = new Error("wx.cloud.callFunction is not available")
    error.stage = "cloud-function"
    throw error
  }

  const res = await wx.cloud.callFunction({
    name: OFFLINE_ACTIVITY_CLOUD_FUNCTION,
    data: Object.assign({ action }, data)
  })
  const result = res && res.result ? res.result : null

  if (!result || result.ok !== true) {
    const error = new Error((result && result.message) || "offline activity cloud function failed")
    error.code = normalizeText(result && result.errCode)
    error.errCode = normalizeText(result && result.errCode)
    error.errMsg = normalizeText(result && result.errMsg)
    error.stage = "cloud-function"
    error.result = result
    throw error
  }

  return result
}

function normalizeBoolean(value) {
  return value === true
}

function normalizeParticipationType(value, fallbackNeedRelay = false) {
  const type = normalizeText(value)
  if (type === "presale") return "presale"
  return "none"
}

function normalizeConfirmMode(value, participationType, needCheckin) {
  const mode = normalizeText(value)
  if (participationType === "none") return "none"
  if (participationType === "presale") return "verify"
  return mode === "checkin" || mode === "verify" ? mode : "none"
}

function normalizeCompletionMethod(value) {
  const method = normalizeText(value)
  if (method === "open_experience" || method === "verify_code") return method
  return "open_experience"
}

function normalizeRefundPolicy(value) {
  const policy = normalizeText(value)
  return REFUND_POLICY_TEXT_MAP[policy] ? policy : "before_24h"
}

function getRefundPolicyText(value) {
  const policy = normalizeRefundPolicy(value)
  return REFUND_POLICY_TEXT_MAP[policy] || REFUND_POLICY_TEXT_MAP.before_24h
}

function normalizeCustomSignupFields(fields = []) {
  if (!Array.isArray(fields)) return []

  return fields.map((item, index) => {
    const type = normalizeText(item && item.type)
    const safeType = type === "textarea" || type === "number" ? type : "text"

    return {
      id: normalizeText(item && item.id) || `custom_signup_field_${index + 1}`,
      title: normalizeText(item && item.title).slice(0, 12),
      description: normalizeText(item && item.description).slice(0, 40),
      type: safeType,
      required: (item && item.required) === true
    }
  }).filter(item => item.title).slice(0, 8)
}

function normalizeRegistrationFields(fields = []) {
  if (!Array.isArray(fields)) return []

  return fields.map((item, index) => {
    const key = normalizeText(item && item.key)
    const label = normalizeText(item && item.label).slice(0, 12)

    if (key === "name") return { key, label: "姓名", type: "text", required: true }
    if (key === "phone") return { key, label: "联系电话", type: "text", required: true }
    if (key === "gender") return { key, label: "性别", type: "select", required: true }
    if (key === "job") return { key, label: "职业", type: "text", required: true }
    if (key === "custom" && label) {
      return {
        key,
        id: normalizeText(item && item.id) || `registration_custom_${index + 1}`,
        label,
        type: "text",
        required: true
      }
    }

    return null
  }).filter(Boolean).slice(0, 7)
}

function normalizeTicketItems(items = [], fallback = {}) {
  const source = Array.isArray(items) && items.length
    ? items
    : (Array.isArray(fallback.activitySkuList) && fallback.activitySkuList.length
      ? fallback.activitySkuList
      : (Array.isArray(fallback.skuList) ? fallback.skuList : []))

  const normalized = source.map((item, index) => ({
    id: normalizeText(item && item.id) || `ticket_item_${index + 1}`,
    label: normalizeText(item && item.label) || `收费项${index + 1}`,
    model: normalizeText(item && (item.model || item.ticketModel || item.name || item.title)),
    price: normalizeText(item && (item.price || item.ticketPrice)),
    unit: normalizeText(item && (item.unit || item.ticketUnit)) === "张" &&
      !normalizeText(item && (item.model || item.ticketModel || item.name || item.title)) &&
      !normalizeText(item && (item.price || item.ticketPrice)) &&
      !normalizeText(item && (item.stock || item.ticketStock))
      ? DEFAULT_TICKET_UNIT
      : (normalizeText(item && (item.unit || item.ticketUnit)) || DEFAULT_TICKET_UNIT),
    stock: normalizeText(item && (item.stock || item.ticketStock))
  })).filter(item => item.model || item.price || item.stock)

  if (normalized.length) return normalized

  const model = normalizeText(fallback.ticketModel || fallback.activitySkuModel)
  const price = normalizeText(fallback.ticketPrice || fallback.activitySkuPrice || fallback.price || fallback.adultPrice)
  const unit = normalizeText(fallback.ticketUnit || fallback.activitySkuUnit || fallback.unit) || DEFAULT_TICKET_UNIT
  const stock = normalizeText(fallback.ticketStock || fallback.activitySkuStock || fallback.stock)

  if (!model && !price && !stock) return []

  return [{
    id: "ticket_item_1",
    label: "收费项一",
    model: model || "活动票",
    price,
    unit,
    stock
  }]
}

function normalizeClockText(value, fallback = "") {
  const text = normalizeText(value || fallback)
  const match = text.match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/)
  if (!match) return ""

  const hour = Number(match[1])
  const minute = Number(match[2])
  const second = match[3] === undefined ? 0 : Number(match[3])

  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    !Number.isInteger(second) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return ""
  }

  return [
    String(hour).padStart(2, "0"),
    String(minute).padStart(2, "0"),
    String(second).padStart(2, "0")
  ].join(":")
}

function buildDateTime(dateValue, timeValue, fallbackTime = "") {
  const dateText = normalizeText(dateValue)
  const clockText = normalizeClockText(timeValue, fallbackTime)
  if (!dateText || !clockText) return ""
  return `${dateText}T${clockText}+08:00`
}

function mapParticipationTypeToJoinMode(participationType, isPaid) {
  if (participationType === "presale") return "reservation"
  return isPaid ? "reservation" : "direct"
}

function buildLocalOfflineActivityRecord(record = {}) {
  const activityId = normalizeText(record.activityId) || `offline_activity_${Date.now()}`
  const activityProductCode = normalizeText(record.activityProductCode) || createActivityProductCode()
  const isPaid = normalizeBoolean(record.isPaid) || normalizeText(record.participationType) === "presale"
  const participationType = isPaid ? "presale" : normalizeParticipationType(record.participationType, normalizeBoolean(record.needRelay))
  const needCheckin = false
  const participantsVisibleToAll = false
  const confirmMode = normalizeConfirmMode(record.confirmMode, participationType, needCheckin)
  const registrationFields = normalizeRegistrationFields(record.registrationFields)
  const registrationRequired = record.registrationRequired === true && registrationFields.length > 0
  const startAt = normalizeText(record.startAt) || buildDateTime(record.startDate, record.startTime, "00:00")
  const endAt = normalizeText(record.endAt) || buildDateTime(record.endDate, record.endTime, "23:59")
  const detailText = normalizeText(record.activityDetailText)

  const localRecord = Object.assign({}, record, {
    id: activityId,
    activityId,
    activityProductCode,
    recordSource: "merchant_offline_activity",
    title: normalizeText(record.title) || "未命名活动",
    summary: normalizeText(record.summary) || detailText.slice(0, 32) || "一条新的线下活动。",
    activityType: normalizeText(record.categoryKey || record.activityType || record.activityCategory),
    activityCategory: normalizeText(record.categoryKey || record.activityCategory || record.activityType),
    joinMode: normalizeText(record.joinMode) || mapParticipationTypeToJoinMode(participationType, isPaid),
    startAt,
    endAt,
    startTime: normalizeText(record.startTime),
    endTime: normalizeText(record.endTime),
    venueName: normalizeText(record.venueName || record.location),
    district: normalizeText(record.district),
    contactName: normalizeText(record.contactName || record.organizerName),
    contactInfo: normalizeText(record.contactInfo || record.contact || record.contactPhone || record.contactWechat),
    cardCoverImage: normalizeText(record.cardCoverImage || record.coverImage),
    coverImage: normalizeText(record.coverImage || record.cardCoverImage),
    participantLimit: normalizeText(record.participantLimit || record.capacityLimit || record.capacity),
    capacityLimit: normalizeText(record.capacityLimit || record.participantLimit || record.capacity),
    detailShareImages: Array.isArray(record.detailShareImages)
      ? record.detailShareImages.map(item => normalizeText(item)).filter(Boolean).slice(0, 5)
      : (normalizeText(record.coverImage || record.cardCoverImage) ? [normalizeText(record.coverImage || record.cardCoverImage)] : []),
    participationType,
    needRelay: false,
    needCheckin,
    participantsVisibleToAll,
    confirmMode,
    verificationMethod: isPaid ? PAID_VERIFICATION_METHOD : "",
    verificationMethodText: isPaid ? PAID_VERIFICATION_METHOD_TEXT : "",
    refundPolicy: isPaid ? normalizeRefundPolicy(record.refundPolicy) : "",
    refundPolicyText: isPaid ? getRefundPolicyText(record.refundPolicy) : "",
    registrationRequired,
    registrationFields: registrationRequired ? registrationFields : [],
    isPaid,
    status: normalizeText(record.status) || "enrolling",
    updatedAt: record.updatedAt || Date.now(),
    createdAt: record.createdAt || Date.now()
  })

  if (!isPaid) {
    localRecord.completionMethod = normalizeCompletionMethod(record.completionMethod)
  }

  return localRecord
}

function getCurrentActivityOwnerQueryFields() {
  const currentFcId = normalizeText(wx.getStorageSync("fc_id"))
  const currentOpenid = normalizeText(wx.getStorageSync("fc_openid"))
  const currentMerchantId = normalizeText(
    merchantCloudService.getLocalMerchantId && merchantCloudService.getLocalMerchantId()
  )
  const currentMerchantFcId = normalizeText(
    wx.getStorageSync("pkgbase_current_merchant_fc_id") ||
    wx.getStorageSync("fc_merchant_id") ||
    wx.getStorageSync("merchantFcId") ||
    currentFcId
  )

  return {
    creatorFcId: currentFcId,
    creatorOpenid: currentOpenid,
    merchantId: currentMerchantId,
    merchantFcId: currentMerchantFcId
  }
}

function mergeActivityRecords(records = []) {
  const recordMap = Object.create(null)

  records.forEach(record => {
    const activityId = normalizeText(record && (record.activityId || record.id || record._id))
    if (!activityId) return

    recordMap[activityId] = Object.assign({}, record, {
      id: activityId,
      activityId
    })
  })

  return Object.keys(recordMap)
    .map(activityId => recordMap[activityId])
    .sort((a, b) => {
      const aTime = new Date(a.updatedAt || a.createdAt || 0).getTime() || Number(a.updatedAt || a.createdAt || 0)
      const bTime = new Date(b.updatedAt || b.createdAt || 0).getTime() || Number(b.updatedAt || b.createdAt || 0)
      return bTime - aTime
    })
}

function isDeletedActivityRecord(item = {}) {
  const status = normalizeText(item.status).toLowerCase()
  const lifecycleStatus = normalizeText(item.lifecycle_status || item.lifecycleStatus).toLowerCase()
  return status === "deleted" ||
    lifecycleStatus === "deleted" ||
    item.isDeleted === true ||
    item.is_deleted === true
}

function normalizeActivityId(record = {}) {
  return normalizeText(record.activityId || record.id || record._id)
}

async function findOfflineActivityDoc(activityId) {
  const safeActivityId = normalizeText(activityId)
  if (!safeActivityId || !wx.cloud || typeof wx.cloud.database !== "function") return null

  const db = wx.cloud.database()

  try {
    const byActivityId = await db.collection(OFFLINE_ACTIVITY_COLLECTION)
      .where({ activityId: safeActivityId })
      .limit(1)
      .get()
    const list = Array.isArray(byActivityId.data) ? byActivityId.data : []
    if (list.length) return list[0]
  } catch (error) {
    console.error("按 activityId 查找线下活动失败：", error)
  }

  try {
    const byDoc = await db.collection(OFFLINE_ACTIVITY_COLLECTION).doc(safeActivityId).get()
    if (byDoc && byDoc.data) return byDoc.data
  } catch (error) {
    console.error("按 _id 查找线下活动失败：", error)
  }

  return null
}

function getActivitySortTime(record = {}) {
  const rawTime = record.deletedAt || record.deleted_at || record.updatedAt || record.updated_at || record.createdAt || record.created_at
  if (typeof rawTime === "number" && Number.isFinite(rawTime)) return rawTime
  const time = new Date(rawTime || 0).getTime()
  return Number.isFinite(time) ? time : 0
}

async function getDeletedOfflineActivityList() {
  const list = await listOfflineActivitiesForCurrentMerchant()
  return list
    .filter(isDeletedActivityRecord)
    .sort((a, b) => getActivitySortTime(b) - getActivitySortTime(a))
}

async function softDeleteOfflineActivity(activityId) {
  const activity = await findOfflineActivityDoc(activityId)
  if (!activity) return { ok: false, source: "none", activity: null }

  const safeActivityId = normalizeActivityId(activity)
  const docId = normalizeText(activity._id)
  const deletedAt = new Date()
  const originalStatus = normalizeText(activity.originalStatus || activity.original_status || activity.status)
  const updatedAt = getNow()
  const deleteData = {
    status: "deleted",
    visibility: "private",
    isDeleted: true,
    is_deleted: true,
    deletedAt,
    deleted_at: deletedAt,
    deleteReason: "merchant_delete",
    delete_reason: "merchant_delete",
    lifecycleStatus: "deleted",
    lifecycle_status: "deleted",
    originalStatus,
    original_status: originalStatus,
    updatedAt,
    updated_at: updatedAt
  }

  if (!wx.cloud || typeof wx.cloud.database !== "function") {
    const error = new Error("wx.cloud.database is not available")
    error.stage = "database"
    throw error
  }

  const db = wx.cloud.database()
  if (docId) {
    await db.collection(OFFLINE_ACTIVITY_COLLECTION).doc(docId).update({
      data: deleteData
    })
  } else {
    await db.collection(OFFLINE_ACTIVITY_COLLECTION)
      .where({ activityId: safeActivityId })
      .update({ data: deleteData })
  }

  return {
    ok: true,
    source: "cloud",
    activity: Object.assign({}, activity, deleteData)
  }
}

async function listOfflineActivitiesForCurrentMerchant() {
  if (!wx.cloud || typeof wx.cloud.database !== "function") {
    const error = new Error("wx.cloud.database is not available")
    error.stage = "database"
    throw error
  }

  const db = wx.cloud.database()
  const ownerFields = getCurrentActivityOwnerQueryFields()
  const queryList = []

  if (ownerFields.creatorOpenid) {
    queryList.push(db.collection(OFFLINE_ACTIVITY_COLLECTION).where({ _openid: ownerFields.creatorOpenid }).limit(100).get())
  }
  if (ownerFields.creatorFcId) {
    queryList.push(db.collection(OFFLINE_ACTIVITY_COLLECTION).where({ creatorFcId: ownerFields.creatorFcId }).limit(100).get())
  }
  if (ownerFields.merchantFcId) {
    queryList.push(db.collection(OFFLINE_ACTIVITY_COLLECTION).where({ merchantFcId: ownerFields.merchantFcId }).limit(100).get())
  }
  if (ownerFields.merchantId) {
    queryList.push(db.collection(OFFLINE_ACTIVITY_COLLECTION).where({ merchantId: ownerFields.merchantId }).limit(100).get())
  }

  if (!queryList.length) return []

  const settled = await Promise.all(queryList.map(query => query.catch(error => {
    if (!String(error && (error.errMsg || error.message) || "").includes("permission")) {
      console.error("读取云端线下活动列表失败：", error)
    }
    return null
  })))
  const cloudRecords = settled.reduce((records, res) => {
    return records.concat(Array.isArray(res && res.data) ? res.data : [])
  }, [])

  return mergeActivityRecords(cloudRecords)
}

function saveOfflineActivityPreviewLocally(record = {}) {
  const previewRecord = buildLocalOfflineActivityRecord(Object.assign({}, record, {
    source: "merchant_preview",
    status: "preview"
  }))

  try {
    wx.setStorageSync(MERCHANT_OFFLINE_ACTIVITY_PREVIEW_STORAGE_KEY, previewRecord)
  } catch (error) {
    error.stage = "preview-storage"
    throw error
  }

  return previewRecord
}

function isLocalActivityImagePath(value) {
  const text = normalizeText(value)
  return (
    text.includes("__tmp__") ||
    text.indexOf("wxfile://") === 0 ||
    text.indexOf("http://127.0.0.1") === 0 ||
    text.indexOf("http://tmp/") === 0 ||
    text.indexOf("https://tmp/") === 0 ||
    text.indexOf("tmp/") === 0 ||
    text.indexOf("/tmp/") === 0 ||
    text.indexOf("http://usr/") === 0 ||
    text.indexOf("https://usr/") === 0 ||
    text.indexOf("blob:") === 0
  )
}

function hasLocalActivityImagePath(html) {
  const text = String(html || "")
  return (
    text.includes("__tmp__") ||
    text.includes("wxfile://") ||
    text.includes("http://127.0.0.1") ||
    text.includes("http://tmp/") ||
    text.includes("https://tmp/") ||
    text.includes("tmp/") ||
    text.includes("/tmp/") ||
    text.includes("http://usr/") ||
    text.includes("https://usr/") ||
    text.includes("blob:")
  )
}

function getImgSrcFromTag(tag = "") {
  const quotedMatch = String(tag || "").match(/\ssrc\s*=\s*(["'])(.*?)\1/i)
  if (quotedMatch) return normalizeText(quotedMatch[2])

  const unquotedMatch = String(tag || "").match(/\ssrc\s*=\s*([^\s>]+)/i)
  return unquotedMatch ? normalizeText(unquotedMatch[1]) : ""
}

function extractLocalImageSourcesFromHtml(html = "") {
  const sourceMap = Object.create(null)
  const sources = []
  const tagReg = /<img\b[^>]*>/gi
  let match

  while ((match = tagReg.exec(String(html || "")))) {
    const source = getImgSrcFromTag(match[0])
    if (!source || !isLocalActivityImagePath(source) || sourceMap[source]) continue

    sourceMap[source] = true
    sources.push(source)
  }

  return sources
}

function replaceAllText(text, fromValue, toValue) {
  if (!fromValue) return text
  return String(text || "").split(fromValue).join(toValue)
}

function removeLocalImageAttrsFromTag(tag = "") {
  const src = getImgSrcFromTag(tag)

  return String(tag || "").replace(/\s+[a-zA-Z_:][-a-zA-Z0-9_:.]*\s*=\s*(["'])(.*?)\1/g, (attr, quote, value) => {
    if (src && /^\s+src\s*=/i.test(attr)) return attr
    return hasLocalActivityImagePath(value) ? "" : attr
  })
}

function removeLocalImageAttrsFromHtml(html = "") {
  return String(html || "").replace(/<img\b[^>]*>/gi, tag => removeLocalImageAttrsFromTag(tag))
}

function normalizeOfflineActivity(payload = {}) {
  const activityProductCode = normalizeText(payload.activityProductCode) || createActivityProductCode()
  const isPaid = normalizeBoolean(payload.isPaid) || normalizeText(payload.participationType) === "presale"
  const participationType = isPaid ? "presale" : "none"
  const needRelay = false
  const needCheckin = false
  const participantsVisibleToAll = false
  const confirmMode = normalizeConfirmMode(payload.confirmMode, participationType, needCheckin)
  const rewardType = normalizeText(payload.rewardType)
  const safeRewardType = rewardType === "percent" || rewardType === "fixed" ? rewardType : ""
  const customSignupFields = []
  const registrationFields = normalizeRegistrationFields(payload.registrationFields)
  const registrationRequired = payload.registrationRequired === true && registrationFields.length > 0
  const ticketItems = isPaid ? normalizeTicketItems(payload.ticketItems, payload) : []
  const primaryTicketItem = ticketItems[0] || {}
  const startDate = normalizeText(payload.startDate)
  const startTime = normalizeText(payload.startTime)
  const endDate = normalizeText(payload.endDate)
  const endTime = normalizeText(payload.endTime)
  const startAt = normalizeText(payload.startAt) || buildDateTime(startDate, startTime, "00:00")
  const endAt = normalizeText(payload.endAt) || buildDateTime(endDate, endTime, "23:59")

  const normalized = {
    activityId: normalizeText(payload.activityId),
    activityProductCode,
    creatorFcId: normalizeText(payload.creatorFcId),
    creatorOpenid: normalizeText(payload.creatorOpenid),
    merchantId: normalizeText(payload.merchantId),
    storeId: normalizeText(payload.storeId || payload.store_id || payload.merchantId),
    merchantFcId: normalizeText(payload.merchantFcId),
    title: normalizeText(payload.title),
    organizerName: normalizeText(payload.organizerName),
    contact: normalizeText(payload.contact),
    contactPhone: normalizeText(payload.contactPhone),
    contactWechat: normalizeText(payload.contactWechat),
    categoryKey: normalizeText(payload.categoryKey),
    categoryLabel: normalizeText(payload.categoryLabel),
    coverImage: normalizeText(payload.coverImage),
    startDate,
    startTime,
    endDate,
    endTime,
    startAt,
    endAt,
    location: normalizeText(payload.location),
    activityDetailHtml: normalizeText(payload.activityDetailHtml),
    activityDetailText: normalizeText(payload.activityDetailText),
    isPaid,
    price: isPaid ? normalizeText(primaryTicketItem.price || payload.price) : "",
    adultPrice: isPaid ? normalizeText(primaryTicketItem.price || payload.adultPrice || payload.price) : "",
    childPrice: isPaid ? normalizeText(payload.childPrice) : "",
    ticketItems,
    activitySkuList: ticketItems,
    skuList: ticketItems,
    ticketModel: isPaid ? normalizeText(primaryTicketItem.model || payload.ticketModel || payload.activitySkuModel) : "",
    ticketPrice: isPaid ? normalizeText(primaryTicketItem.price || payload.ticketPrice || payload.activitySkuPrice || payload.price) : "",
    ticketUnit: isPaid ? normalizeText(primaryTicketItem.unit || payload.ticketUnit || payload.activitySkuUnit || payload.unit) : "",
    ticketStock: isPaid ? normalizeText(primaryTicketItem.stock || payload.ticketStock || payload.activitySkuStock || payload.stock) : "",
    activitySkuModel: isPaid ? normalizeText(primaryTicketItem.model || payload.ticketModel || payload.activitySkuModel) : "",
    activitySkuPrice: isPaid ? normalizeText(primaryTicketItem.price || payload.ticketPrice || payload.activitySkuPrice || payload.price) : "",
    activitySkuUnit: isPaid ? normalizeText(primaryTicketItem.unit || payload.ticketUnit || payload.activitySkuUnit || payload.unit) : "",
    activitySkuStock: isPaid ? normalizeText(primaryTicketItem.stock || payload.ticketStock || payload.activitySkuStock || payload.stock) : "",
    stock: isPaid ? normalizeText(primaryTicketItem.stock || payload.stock) : "",
    unit: isPaid ? normalizeText(primaryTicketItem.unit || payload.unit) : "",
    ticketTypes: isPaid && Array.isArray(payload.ticketTypes)
      ? payload.ticketTypes.map(item => ({
        id: normalizeText(item && item.id),
        name: normalizeText(item && item.name),
        price: normalizeText(item && item.price)
      })).filter(item => item.id && item.name)
      : [],
    rewardType: isPaid ? safeRewardType : "",
    rewardValue: isPaid ? normalizeText(payload.rewardValue) : "",
    rewardUnit: isPaid && safeRewardType === "percent" ? "%" : (isPaid && safeRewardType === "fixed" ? "yuan" : ""),
    verificationMethod: isPaid ? PAID_VERIFICATION_METHOD : "",
    verificationMethodText: isPaid ? PAID_VERIFICATION_METHOD_TEXT : "",
    refundPolicy: isPaid ? normalizeRefundPolicy(payload.refundPolicy) : "",
    refundPolicyText: isPaid ? getRefundPolicyText(payload.refundPolicy) : "",
    participantLimit: normalizeText(payload.participantLimit || payload.capacityLimit || payload.capacity),
    capacityLimit: normalizeText(payload.capacityLimit || payload.participantLimit || payload.capacity),
    participationType,
    needRelay,
    needCheckin,
    participantsVisibleToAll,
    confirmMode,
    relayFields: needRelay ? ["姓名", "联系方式"] : [],
    customSignupFields,
    registrationRequired,
    registrationFields: registrationRequired ? registrationFields : [],
    status: normalizeText(payload.status) || "published",
    createdAt: payload.createdAt || "",
    updatedAt: payload.updatedAt || "",
    publishedAt: payload.publishedAt || "",
    publishRequestId: normalizeText(payload.publishRequestId),
    activityFingerprint: normalizeText(payload.activityFingerprint),
    duplicateCheckSource: normalizeText(payload.duplicateCheckSource),
    source: normalizeText(payload.source) || "merchant_publish"
  }

  if (!isPaid) {
    normalized.completionMethod = normalizeCompletionMethod(payload.completionMethod)
  }

  return normalized
}

const UPDATE_FORBIDDEN_FIELDS = [
  "_id",
  "_openid",
  "activityId",
  "id",
  "createdAt",
  "creatorFcId",
  "creatorOpenid",
  "merchantId",
  "storeId",
  "merchantFcId",
  "heatCount",
  "favoriteCount",
  "signupCount",
  "relayCount",
  "presaleCount",
  "recommendCount",
  "notRecommendCount",
  "blacklistCount",
  "recommendRate",
  "orders",
  "verifyCode",
  "verifyStatus",
  "confirmCode",
  "confirmStatus",
  "activityFingerprint",
  "duplicateCheckSource",
  "publishedAt",
  "publishRequestId"
]

const ACTIVITY_PRODUCT_LOCKED_UPDATE_FIELDS = [
  "activityProductCode",
  "isPaid",
  "participationType",
  "categoryKey",
  "categoryLabel",
  "activityType",
  "activityCategory",
  "price",
  "adultPrice",
  "childPrice",
  "ticketItems",
  "activitySkuList",
  "skuList",
  "ticketModel",
  "ticketPrice",
  "ticketUnit",
  "ticketStock",
  "activitySkuModel",
  "activitySkuPrice",
  "activitySkuUnit",
  "activitySkuStock",
  "stock",
  "unit",
  "payMode",
  "ticketTypes",
  "rewardType",
  "rewardValue",
  "rewardUnit",
  "needRelay",
  "needCheckin",
  "participantsVisibleToAll",
  "confirmMode",
  "completionMethod",
  "relayFields",
  "customSignupFields"
]

function buildOfflineActivityUpdatePayload(payload = {}, currentRecord = null) {
  const activityProductCode = normalizeText(currentRecord && currentRecord.activityProductCode) ||
    normalizeText(payload.activityProductCode) ||
    createActivityProductCode()
  const normalized = normalizeOfflineActivity(Object.assign({}, payload, {
    activityId: normalizeText(payload.activityId) || "editing_activity",
    activityProductCode
  }))
  const updatePayload = Object.assign({}, normalized, {
    updatedAt: getNow()
  })

  UPDATE_FORBIDDEN_FIELDS.forEach(field => {
    delete updatePayload[field]
  })

  ACTIVITY_PRODUCT_LOCKED_UPDATE_FIELDS.forEach(field => {
    delete updatePayload[field]
  })

  Object.keys(updatePayload).forEach(key => {
    if (updatePayload[key] === undefined) delete updatePayload[key]
  })

  return updatePayload
}

function uploadActivityImage(filePath, activityId, type) {
  const safeFilePath = normalizeText(filePath)
  const safeActivityId = normalizeText(activityId)
  const safeType = normalizeText(type) || "image"

  if (!wx.cloud || typeof wx.cloud.uploadFile !== "function") {
    const error = new Error("wx.cloud.uploadFile is not available")
    error.stage = "upload"
    return Promise.reject(error)
  }

  if (!safeFilePath || !safeActivityId) {
    return Promise.resolve("")
  }

  const cloudPath = `offline-activities/${safeActivityId}/${safeType}-${Date.now()}.png`

  return new Promise((resolve, reject) => {
    wx.cloud.uploadFile({
      cloudPath,
      filePath: safeFilePath,
      success: res => resolve(normalizeText(res && res.fileID)),
      fail: error => {
        error.stage = "upload"
        error.cloudPath = cloudPath
        reject(error)
      }
    })
  })
}

async function uploadActivityDetailImagesInHtml(html, activityId) {
  const safeHtml = String(html || "")
  const safeActivityId = normalizeText(activityId)
  if (!safeHtml) return ""

  const localSources = extractLocalImageSourcesFromHtml(safeHtml)
  if (!localSources.length) return removeLocalImageAttrsFromHtml(safeHtml)

  let nextHtml = safeHtml

  for (let index = 0; index < localSources.length; index += 1) {
    const source = localSources[index]
    let fileID = ""

    try {
      fileID = await uploadActivityImage(source, safeActivityId, `detail-${index + 1}`)
    } catch (error) {
      error.stage = error.stage || "detail-image-upload"
      error.activityId = safeActivityId
      error.detailImageIndex = index + 1
      error.detailImageSource = source
      throw error
    }

    if (!fileID) {
      const error = new Error("activity detail image upload failed")
      error.stage = "detail-image-upload"
      error.activityId = safeActivityId
      error.detailImageIndex = index + 1
      error.detailImageSource = source
      throw error
    }

    nextHtml = replaceAllText(nextHtml, source, fileID)
  }

  return removeLocalImageAttrsFromHtml(nextHtml)
}

async function updateOfflineActivity(activityId, payload = {}) {
  await assertOfflineActivityPublishAccess()

  const safeActivityId = normalizeText(activityId)
  if (!safeActivityId) {
    const error = new Error("activityId is required")
    error.stage = "database"
    throw error
  }
  const updatePayload = buildOfflineActivityUpdatePayload(Object.assign({}, payload, {
    activityId: safeActivityId
  }))
  const result = await callOfflineActivityCloud("update", {
    activityId: safeActivityId,
    payload: updatePayload
  })

  return Object.assign({}, result, {
    source: "cloud-function",
    record: updatePayload
  })
}

function isDuplicateCheckUnavailable(error) {
  const message = `${normalizeText(error && error.errMsg)} ${normalizeText(error && error.message)}`
  return message.includes("collection not exists") ||
    message.includes("Db or Table not exist") ||
    message.includes("DATABASE_COLLECTION_NOT_EXIST") ||
    message.includes("permission") ||
    normalizeText(error && error.errCode) === "-502005"
}

async function queryDuplicateActivityByOwnerField(db, field, value, fingerprint, excludeActivityId) {
  const ownerValue = normalizeText(value)
  if (!ownerValue) return []

  const command = db.command
  const whereQuery = {
    activityFingerprint: fingerprint
  }
  whereQuery[field] = ownerValue

  if (command && typeof command.nin === "function") {
    whereQuery.status = command.nin(["deleted", "offline", "canceled", "cancelled"])
  }

  const res = await db.collection(OFFLINE_ACTIVITY_COLLECTION).where(whereQuery).limit(10).get()
  const list = Array.isArray(res && res.data) ? res.data : []

  return list.filter(item => {
    const itemActivityId = normalizeText(item && (item.activityId || item.id || item._id))
    const status = normalizeText(item && item.status).toLowerCase()
    if (excludeActivityId && itemActivityId === excludeActivityId) return false
    return !["deleted", "offline", "canceled", "cancelled"].includes(status)
  })
}

async function findDuplicateOfflineActivity(record = {}) {
  const fingerprint = normalizeText(record.activityFingerprint)
  if (!fingerprint || !wx.cloud || typeof wx.cloud.database !== "function") return null

  const db = wx.cloud.database()
  const excludeActivityId = normalizeText(record.activityId || record.id)
  const ownerQueries = [
    ["merchantId", record.merchantId],
    ["storeId", record.storeId],
    ["merchantFcId", record.merchantFcId],
    ["creatorFcId", record.creatorFcId]
  ]
  const seen = Object.create(null)

  for (let index = 0; index < ownerQueries.length; index += 1) {
    const query = ownerQueries[index]
    let matches = []

    try {
      matches = await queryDuplicateActivityByOwnerField(db, query[0], query[1], fingerprint, excludeActivityId)
    } catch (error) {
      if (isDuplicateCheckUnavailable(error)) continue
      throw error
    }

    for (let matchIndex = 0; matchIndex < matches.length; matchIndex += 1) {
      const match = matches[matchIndex]
      const matchId = normalizeText(match && (match._id || match.activityId || match.id))
      if (matchId && seen[matchId]) continue
      if (matchId) seen[matchId] = true
      return match
    }
  }

  return null
}

async function createOfflineActivity(payload = {}) {
  await assertOfflineActivityPublishAccess()

  const now = getNow()
  const record = normalizeOfflineActivity(Object.assign({}, payload, {
    createdAt: now,
    updatedAt: now,
    publishedAt: now,
    status: "published",
    source: "merchant_publish"
  }))
  record.activityFingerprint = buildActivityFingerprint(record)
  record.duplicateCheckSource = "publish"
  record.publishRequestId = normalizeText(payload.publishRequestId) || `publish_${Date.now()}_${Math.floor(Math.random() * 100000)}`

  const duplicatedActivity = await findDuplicateOfflineActivity(record)
  if (duplicatedActivity) {
    const error = new Error("发现重复活动，请先检查已发布内容。")
    error.code = "DUPLICATE_ACTIVITY"
    error.stage = "duplicate-check"
    error.duplicatedActivity = duplicatedActivity
    throw error
  }

  const result = await callOfflineActivityCloud("create", { payload: record })

  return Object.assign({}, result, {
    source: "cloud-function",
    activityId: record.activityId,
    record
  })
}

async function saveOfflineActivityDraft(payload = {}) {
  return callOfflineActivityCloud("saveDraft", { payload })
}

async function getOfflineActivityDraft() {
  const result = await callOfflineActivityCloud("getDraft")
  return result.draft || null
}

async function clearOfflineActivityDraft() {
  return callOfflineActivityCloud("clearDraft")
}

module.exports = {
  OFFLINE_ACTIVITY_COLLECTION,
  MERCHANT_OFFLINE_ACTIVITY_PREVIEW_STORAGE_KEY,
  uploadActivityImage,
  uploadActivityDetailImagesInHtml,
  hasLocalActivityImagePath,
  createOfflineActivity,
  updateOfflineActivity,
  saveOfflineActivityDraft,
  getOfflineActivityDraft,
  clearOfflineActivityDraft,
  listOfflineActivitiesForCurrentMerchant,
  getDeletedOfflineActivityList,
  softDeleteOfflineActivity,
  saveOfflineActivityPreviewLocally,
  buildActivityFingerprint,
  normalizeOfflineActivity
}
