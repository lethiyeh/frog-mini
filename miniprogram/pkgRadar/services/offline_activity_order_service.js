const OFFLINE_ACTIVITY_ORDER_COLLECTION = "fc_offline_activity_orders"
const FORCE_VISITOR_MODE_KEY = "fc_force_visitor_mode"

const AVATAR_CLOUD_MAP = {
  charlie: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/charlie.png",
  edison: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/edison.png",
  badman: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/badman.png",
  guaxixi: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/guaxixi.png",
  kedou: "/images/npc/kedou.png"
}

const AVATAR_LETTER_COLORS = [
  "#E95A4F",
  "#E9A23B",
  "#D7B53A",
  "#1FAD83",
  "#3E82D8",
  "#E978A7",
  "#6E5AA6",
  "#3F8F6B"
]

function normalizeText(value) {
  return String(value || "").trim()
}

function isForceVisitorMode() {
  return wx.getStorageSync(FORCE_VISITOR_MODE_KEY) === true
}

function assertWritableIdentity() {
  if (isForceVisitorMode()) {
    const error = new Error("fc_force_visitor_mode is active")
    error.stage = "identity"
    error.code = "FORCE_VISITOR_MODE"
    throw error
  }

  const participantFcId = normalizeText(wx.getStorageSync("fc_id"))
  if (!participantFcId) {
    const error = new Error("fc_id is required")
    error.stage = "identity"
    error.code = "FC_ID_REQUIRED"
    throw error
  }

  return participantFcId
}

function createOrderId() {
  return `ACT${Date.now()}${Math.floor(Math.random() * 10000)}`
}

function createRandomVerifyCode() {
  return String(Math.floor(10000000 + Math.random() * 90000000))
}

async function isVerifyCodeUsed(activityId, verifyCode) {
  const safeActivityId = normalizeText(activityId)
  const safeVerifyCode = normalizeText(verifyCode)
  if (!safeActivityId || !safeVerifyCode || !wx.cloud || typeof wx.cloud.database !== "function") return false

  const db = wx.cloud.database()
  const res = await db.collection(OFFLINE_ACTIVITY_ORDER_COLLECTION)
    .where({
      activityId: safeActivityId,
      verifyCode: safeVerifyCode
    })
    .limit(1)
    .get()

  return Array.isArray(res.data) && res.data.length > 0
}

async function createUniqueVerifyCode(activityId) {
  for (let index = 0; index < 8; index += 1) {
    const verifyCode = createRandomVerifyCode()
    const used = await isVerifyCodeUsed(activityId, verifyCode)
    if (!used) return verifyCode
  }

  return `${Date.now()}`.slice(-8)
}

function getAvatarColor(text) {
  const value = normalizeText(text) || "参"
  let hash = value.length * 17

  for (let index = 0; index < value.length; index += 1) {
    hash += value.charCodeAt(index) * (index + 1)
  }

  return AVATAR_LETTER_COLORS[Math.abs(hash) % AVATAR_LETTER_COLORS.length]
}

function getAvatarImageSrc(avatarKey) {
  const key = normalizeText(avatarKey)
  if (key === "custom") return normalizeText(wx.getStorageSync("fc_avatar_url"))
  return AVATAR_CLOUD_MAP[key] || ""
}

function getCurrentParticipantProfile() {
  const nickname = normalizeText(
    wx.getStorageSync("fc_profile_nickname") ||
    wx.getStorageSync("fc_nickname")
  )
  const avatarKey = normalizeText(wx.getStorageSync("fc_avatar")) || "default"
  const participantName = nickname || "参与者"
  const avatarUrl = getAvatarImageSrc(avatarKey)

  return {
    participantNickname: participantName,
    participantAvatarKey: avatarKey,
    participantAvatar: avatarUrl,
    participantAvatarUrl: avatarUrl,
    participantAvatarLetter: participantName.charAt(0) || "参",
    participantAvatarColor: getAvatarColor(participantName)
  }
}

function normalizeConfirmMode(value, participationType, payStatus) {
  const mode = normalizeText(value)
  if (mode === "checkin" || mode === "verify" || mode === "none") return mode
  if (payStatus === "pending" || participationType === "presale") return "verify"
  return "none"
}

function normalizeConfirmStatus(value, confirmMode) {
  const status = normalizeText(value)
  if (status === "pending" || status === "done" || status === "verified") return status
  if (confirmMode === "none") return "done"
  return "pending"
}

function normalizeCompletionMethod(value) {
  const method = normalizeText(value)
  if (method === "open_experience" || method === "verify_code") return method
  return "open_experience"
}

function buildInitialVerifyStatus(completionMethod, fallback = "") {
  const status = normalizeText(fallback)
  if (status) return status

  if (completionMethod === "verify_code") return "pending"
  return "verified"
}

function getNow() {
  return new Date().toISOString()
}

function normalizeAmount(value) {
  const amount = Number(value)
  return Number.isFinite(amount) ? amount : 0
}

function normalizeRegistrationInfo(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {}

  return Object.keys(value).reduce((info, key) => {
    const item = value[key]
    if (!item || typeof item !== "object") return info

    const safeKey = normalizeText(key)
    if (!safeKey) return info

    info[safeKey] = {
      key: normalizeText(item.key),
      label: normalizeText(item.label),
      value: normalizeText(item.value)
    }
    return info
  }, {})
}

function isCollectionNotExists(error) {
  const message = `${normalizeText(error && error.errMsg)} ${normalizeText(error && error.message)}`
  return message.includes("collection not exists") ||
    message.includes("Db or Table not exist") ||
    message.includes("DATABASE_COLLECTION_NOT_EXIST") ||
    normalizeText(error && error.errCode) === "-502005"
}

async function createActivityParticipationRecord(payload = {}) {
  if (!wx.cloud || typeof wx.cloud.database !== "function") {
    const error = new Error("wx.cloud.database is not available")
    error.stage = "database"
    throw error
  }

  const participantFcId = assertWritableIdentity()

  const now = getNow()
  const price = payload.price
  const orderId = normalizeText(payload.orderId) || createOrderId()
  const activityId = normalizeText(payload.activityId)
  const rawPayStatus = normalizeText(payload.payStatus) || "pending"
  const rawJoinStatus = normalizeText(payload.joinStatus) || "pending"
  const rawOrderStatus = normalizeText(payload.orderStatus) || "pending_payment"
  const participationType = normalizeText(payload.participationType)
  const isFreeOrder = rawPayStatus === "free" || rawJoinStatus === "joined" || rawOrderStatus === "joined"
  const payStatus = isFreeOrder ? "free" : rawPayStatus
  const joinStatus = isFreeOrder ? "joined" : rawJoinStatus
  const orderStatus = isFreeOrder ? "joined" : rawOrderStatus
  const normalizedPrice = isFreeOrder ? 0 : price
  const completionMethod = isFreeOrder ? normalizeCompletionMethod(payload.completionMethod) : ""
  const confirmMode = normalizeConfirmMode(payload.confirmMode, participationType, payStatus)
  const confirmStatus = normalizeConfirmStatus(payload.confirmStatus, confirmMode)
  const generatedVerifyCode = confirmMode === "none"
    ? ""
    : (normalizeText(payload.confirmCode) || normalizeText(payload.verifyCode) || await createUniqueVerifyCode(activityId))
  const confirmCode = confirmMode === "none"
    ? normalizeText(payload.confirmCode)
    : generatedVerifyCode
  const verifyStatus = isFreeOrder
    ? buildInitialVerifyStatus(completionMethod, payload.verifyStatus)
    : (normalizeText(payload.verifyStatus) || (confirmMode === "none" ? "none" : "pending"))
  const verifyCode = normalizeText(payload.verifyCode) || confirmCode
  const activityProductCode = normalizeText(payload.activityProductCode)
  const participantProfile = getCurrentParticipantProfile()
  if (!activityProductCode) {
    console.warn("创建线下活动订单缺少 activityProductCode：", normalizeText(payload.activityId))
  }

  const order = {
    orderId,
    activityId,
    activityProductCode,
    productType: "offline_activity",
    activityTitle: normalizeText(payload.activityTitle),
    participantFcId,
    participantOpenid: normalizeText(wx.getStorageSync("fc_openid")),
    participantNickname: normalizeText(payload.participantNickname) || participantProfile.participantNickname,
    participantAvatarKey: normalizeText(payload.participantAvatarKey) || participantProfile.participantAvatarKey,
    participantAvatar: normalizeText(payload.participantAvatar) || participantProfile.participantAvatar,
    participantAvatarUrl: normalizeText(payload.participantAvatarUrl) || participantProfile.participantAvatarUrl,
    participantAvatarLetter: normalizeText(payload.participantAvatarLetter) || participantProfile.participantAvatarLetter,
    participantAvatarColor: normalizeText(payload.participantAvatarColor) || participantProfile.participantAvatarColor,
    participationType,
    formData: payload.formData && typeof payload.formData === "object" ? payload.formData : {},
    registrationInfo: normalizeRegistrationInfo(payload.registrationInfo),
    amount: isFreeOrder ? 0 : normalizeAmount(payload.amount == null ? normalizedPrice : payload.amount),
    price: normalizedPrice,
    ticketItemId: normalizeText(payload.ticketItemId || (payload.ticketItem && payload.ticketItem.id)),
    ticketItemLabel: normalizeText(payload.ticketItemLabel || (payload.ticketItem && payload.ticketItem.label)),
    ticketItemName: normalizeText(payload.ticketItemName || (payload.ticketItem && (payload.ticketItem.displayName || payload.ticketItem.model || payload.ticketItem.name))),
    ticketItemUnit: normalizeText(payload.ticketItemUnit || (payload.ticketItem && payload.ticketItem.unit)),
    ticketItemPrice: isFreeOrder ? "0" : normalizeText(normalizedPrice || (payload.ticketItem && payload.ticketItem.price)),
    refundPolicy: normalizeText(payload.refundPolicy),
    refundPolicyText: normalizeText(payload.refundPolicyText),
    refundStatus: normalizeText(payload.refundStatus),
    refundRequestedAt: payload.refundRequestedAt || null,
    recommenderFcId: normalizeText(payload.recommenderFcId),
    recommendSourceOrderId: normalizeText(payload.recommendSourceOrderId),
    recommendSource: normalizeText(payload.recommendSource),
    recommendRewardType: normalizeText(payload.recommendRewardType),
    recommendRewardValue: normalizeText(payload.recommendRewardValue),
    recommendRewardAmount: normalizeAmount(payload.recommendRewardAmount),
    recommendRewardStatus: normalizeText(payload.recommendRewardStatus),
    payStatus,
    joinStatus,
    orderStatus,
    confirmMode,
    confirmStatus,
    confirmCode,
    verifyCode,
    verifyStatus,
    reviewStatus: normalizeText(payload.reviewStatus, "pending"),
    reviewLevel: normalizeText(payload.reviewLevel),
    reviewText: normalizeText(payload.reviewText),
    reviewedAt: payload.reviewedAt || null,
    createdAt: now,
    updatedAt: now,
    source: normalizeText(payload.source, "radar_activity_detail")
  }

  if (isFreeOrder) {
    order.completionMethod = completionMethod
  }

  const db = wx.cloud.database()
  const res = await db.collection(OFFLINE_ACTIVITY_ORDER_COLLECTION).add({
    data: order
  })

  return {
    id: normalizeText(res && res._id),
    orderId: order.orderId,
    order
  }
}

function createPendingActivityOrder(payload = {}) {
  return createActivityParticipationRecord(Object.assign({}, payload, {
    payStatus: "pending",
    joinStatus: "pending",
    orderStatus: "pending_payment",
    confirmMode: "verify",
    confirmStatus: "pending",
    verifyStatus: "pending"
  }))
}

async function getLatestActivityOrderForUser(activityId) {
  const safeActivityId = normalizeText(activityId)
  if (isForceVisitorMode()) return null

  const participantFcId = normalizeText(wx.getStorageSync("fc_id"))

  if (!safeActivityId || !participantFcId || !wx.cloud || typeof wx.cloud.database !== "function") {
    return null
  }

  try {
    const db = wx.cloud.database()
    const res = await db.collection(OFFLINE_ACTIVITY_ORDER_COLLECTION)
      .where({
        activityId: safeActivityId,
        participantFcId
      })
      .orderBy("createdAt", "desc")
      .limit(1)
      .get()

    const list = Array.isArray(res.data) ? res.data : []
    return list[0] || null
  } catch (error) {
    if (!isCollectionNotExists(error)) {
      console.error("读取当前用户活动订单失败：", error)
    }
    return null
  }
}

async function markActivityOrderPaid(orderId) {
  const safeOrderId = normalizeText(orderId)

  if (!safeOrderId || !wx.cloud || typeof wx.cloud.database !== "function") {
    return {
      success: false,
      message: "orderId is required"
    }
  }

  const now = new Date().toISOString()
  const db = wx.cloud.database()
  const res = await db.collection(OFFLINE_ACTIVITY_ORDER_COLLECTION)
    .where({ orderId: safeOrderId })
    .update({
      data: {
        payStatus: "paid",
        orderStatus: "paid",
        paidAt: now,
        updatedAt: now
      }
    })

  return {
    success: Number(res && res.stats && res.stats.updated) > 0,
    paidAt: now
  }
}

module.exports = {
  OFFLINE_ACTIVITY_ORDER_COLLECTION,
  createActivityParticipationRecord,
  createPendingActivityOrder,
  getLatestActivityOrderForUser,
  markActivityOrderPaid
}
