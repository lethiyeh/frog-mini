const ORDER_COLLECTION = "fc_offline_activity_orders"
const ACTIVITY_COLLECTION = "fc_offline_activities"
const db = wx.cloud.database()
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const TREASURE_SHOWCASE_LIMIT = 12
const TREASURE_STORAGE_LIMIT = 100
const DEFAULT_STORAGE_UNLOCKED = 10
const qrCode = require("../../utils/simple_qr")
const activityStatus = require("../../services/activity_status")
const offlineActivityService = require("../../services/offline_activity_service")
const userStateService = require("../../../shared/services/user-state-service")

const TAB_LIST = [
  { id: "joined", text: "活动票夹" },
  { id: "published", text: "我的发布" }
]

const ACTIVITY_ORDER_TABS = [
  { key: "recommendable", text: "可推荐", tone: "mint" },
  { key: "to_review", text: "待评价", tone: "yellow" },
  { key: "pending_payment", text: "待付款", tone: "pink" },
  { key: "pending_confirm", text: "待确认", tone: "cream" },
  { key: "to_verify", text: "待核销", tone: "blue" },
  { key: "aftersale", text: "退款/售后", tone: "peach" }
]

const PUBLISHED_ACTIVITY_TABS = [
  { key: "active", text: "上架中", tone: "mint" },
  { key: "unpublished", text: "未上架", tone: "yellow" },
  { key: "review", text: "审核中", tone: "blue" },
  { key: "ended", text: "已结束", tone: "peach" }
]

const PARTICIPATION_TYPE_TEXT = {
  signup: "报名",
  relay: "接龙",
  presale: "预售",
  none: "参与"
}

const PAY_STATUS_TEXT = {
  free: "免费参与",
  pending: "待支付",
  paid: "已支付",
  failed: "支付失败",
  cancelled: "已取消"
}

const JOIN_STATUS_TEXT = {
  joined: "已参与",
  pending: "待确认"
}

const VERIFY_STATUS_TEXT = {
  open_pending: "已完成",
  pending: "待核销",
  confirm_pending: "待确认",
  verified: "已核销",
  done: "已核销"
}

const REVIEW_STATUS_TEXT = {
  pending: "待评价",
  submitted: "已评价"
}

const REFUND_STATUS_TEXT = {
  pending: "退款申请中",
  approved: "退款已通过",
  refunded: "已退款",
  rejected: "退款未通过",
  cancelled: "退款已取消"
}

const CHECKIN_STATUS_TEXT = {
  pending: "待签到",
  done: "已签到",
  verified: "已签到"
}

const PUBLISHED_ACTIVITY_STATUS_TEXT = {
  published: "上架中",
  enrolling: "报名中",
  upcoming: "即将开始",
  ongoing: "进行中",
  full: "已满员",
  ended: "已结束",
  offline: "已下架",
  draft: "草稿",
  deleted: "已删除"
}

function safeText(value, fallback = "") {
  const text = String(value || "").trim()
  return text || fallback
}

function getPrivateActionIdentity() {
  const fcId = safeText(wx.getStorageSync("fc_id"))
  const forceVisitorMode = userStateService.isForceVisitorMode()

  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: !!fcId && !forceVisitorMode
  }
}

function triggerLightHaptic() {
  if (!wx || typeof wx.vibrateShort !== "function") return

  try {
    wx.vibrateShort({ type: "medium" })
  } catch (error) {
    try {
      wx.vibrateShort()
    } catch (fallbackError) {
      // Ignore haptic failures in unsupported environments.
    }
  }
}

function isCollectionNotExists(error) {
  const message = `${safeText(error && error.errMsg)} ${safeText(error && error.message)}`
  return message.includes("collection not exists") ||
    message.includes("Db or Table not exist") ||
    message.includes("DATABASE_COLLECTION_NOT_EXIST") ||
    safeText(error && error.errCode) === "-502005"
}

function formatMoney(record = {}) {
  const rawAmount = record.amount == null || record.amount === "" ? record.price : record.amount
  const amountText = safeText(rawAmount)
  const amount = Number(amountText)

  if (!amountText || amount === 0) return "免费"
  return Number.isFinite(amount) ? `¥${amount}` : `¥${amountText}`
}

function formatTime(value) {
  if (!value) return "时间待确认"

  if (typeof value === "number") {
    const date = new Date(value)
    if (!Number.isNaN(date.getTime())) {
      return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`
    }
  }

  const text = safeText(value)
  if (!text) return "时间待确认"

  const date = new Date(text)
  if (!Number.isNaN(date.getTime())) {
    return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()} ${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`
  }

  return text
}

function formatActivityTime(activity = {}) {
  const directText = safeText(activity.timeText || activity.activityTime)
  if (directText) return directText

  const startDate = safeText(activity.startDate)
  const startTime = safeText(activity.startTime || activity.startTimeValue)
  const endDate = safeText(activity.endDate)
  const endTime = safeText(activity.endTime || activity.endTimeValue)
  const startAt = safeText(activity.startAt)
  const endAt = safeText(activity.endAt)
  const startTimeIsFullDate = startTime.includes("T")
  const endTimeIsFullDate = endTime.includes("T")

  if (startDate && startTime && endDate && endTime && !startTimeIsFullDate && !endTimeIsFullDate) {
    return startDate === endDate
      ? `${startDate} ${startTime}-${endTime}`
      : `${startDate} ${startTime} - ${endDate} ${endTime}`
  }

  if (startAt || endAt || startTime || endTime) {
    return [startAt || startTime, endAt || endTime].filter(Boolean).map(formatTime).join(" - ")
  }

  return safeText(activity.dateText, "时间待确认")
}

function getVerifyCode(record = {}) {
  const confirmCode = safeText(record.confirmCode)
  if (confirmCode) return confirmCode

  const verifyCode = safeText(record.verifyCode)
  if (verifyCode) return verifyCode

  const orderId = safeText(record.orderId)
  return orderId ? orderId.slice(-8) : "--------"
}

function buildVerifyQrPayload(record = {}) {
  return [
    "FCV1",
    safeText(record.activityId),
    safeText(record.orderId || record.id || record._id),
    getVerifyCode(record)
  ].join("|")
}

function normalizeNumber(value, fallback = 0) {
  const numberValue = Number(value)
  if (!Number.isFinite(numberValue) || numberValue < 0) return fallback
  return Math.floor(numberValue)
}

function getSafeMedia(value) {
  const text = safeText(value)
  if (!text) return ""
  if (/^cloud:\/\//.test(text) || /^https?:\/\//i.test(text)) return text
  return ""
}

function normalizeRefundPolicy(value) {
  const policy = safeText(value)
  if (policy === "no_refund") return "no_refund"
  return "refundable"
}

function isPaidActivityOrder(record = {}, payStatus = "") {
  const participationType = safeText(record.participationType)
  const amount = Number(String(record.amount == null || record.amount === "" ? record.price : record.amount).replace(/[^\d.]/g, ""))
  return participationType === "presale" || payStatus === "paid" || (Number.isFinite(amount) && amount > 0)
}

function resolvePayStatus(record = {}) {
  const rawStatus = safeText(record.payStatus)
  if (rawStatus) return rawStatus

  const participationType = safeText(record.participationType)
  const amount = Number(String(record.amount == null || record.amount === "" ? record.price : record.amount).replace(/[^\d.]/g, ""))
  if (participationType === "presale" || (Number.isFinite(amount) && amount > 0)) return "pending"
  return "free"
}

function isOrderUsed(record = {}, confirmDisplay = {}) {
  const verifyStatus = safeText(record.verifyStatus || record.confirmStatus || confirmDisplay.confirmStatus)
  return verifyStatus === "verified" ||
    verifyStatus === "done" ||
    safeText(record.verifiedAt) !== "" ||
    safeText(record.usedAt) !== "" ||
    safeText(record.checkedInAt) !== ""
}

function buildRefundDisplay(record = {}, payStatus = "", confirmDisplay = {}) {
  if (!isPaidActivityOrder(record, payStatus)) {
    return {
      showRefundButton: false,
      refundButtonText: "",
      refundButtonTone: "muted",
      refundDisabledReason: ""
    }
  }

  const refundStatus = safeText(record.refundStatus)
  if (refundStatus) {
    return {
      showRefundButton: true,
      refundButtonText: REFUND_STATUS_TEXT[refundStatus] || "退款处理中",
      refundButtonTone: "muted",
      refundDisabledReason: REFUND_STATUS_TEXT[refundStatus] || "退款处理中"
    }
  }

  if (payStatus !== "paid") {
    return {
      showRefundButton: true,
      refundButtonText: "待支付",
      refundButtonTone: "muted",
      refundDisabledReason: "支付完成后才可申请退款"
    }
  }

  const refundPolicy = normalizeRefundPolicy(record.refundPolicy)
  if (refundPolicy === "no_refund") {
    return {
      showRefundButton: true,
      refundButtonText: "不支持退款",
      refundButtonTone: "muted",
      refundDisabledReason: "该活动不支持退款"
    }
  }

  if (isOrderUsed(record, confirmDisplay)) {
    return {
      showRefundButton: true,
      refundButtonText: "已参与不可退",
      refundButtonTone: "muted",
      refundDisabledReason: "已参与或已核销后不可申请退款"
    }
  }

  return {
    showRefundButton: true,
    refundButtonText: "申请退款",
    refundButtonTone: "danger",
    refundDisabledReason: ""
  }
}

function isActivityReviewCompleted(record = {}) {
  const reviewStatus = safeText(record.reviewStatus || record.review_status)
  return reviewStatus === "submitted" ||
    reviewStatus === "done" ||
    reviewStatus === "recommend" ||
    safeText(record.reviewedAt || record.reviewed_at) !== ""
}

function normalizeActivityOrderStatusKey(record = {}, payStatus = "", joinStatus = "", confirmDisplay = {}) {
  const refundStatus = safeText(record.refundStatus)
  if (refundStatus && refundStatus !== "cancelled") return "aftersale"

  if (payStatus === "pending" || payStatus === "failed") return "pending_payment"
  if (payStatus === "cancelled") return "aftersale"

  if (joinStatus === "pending" || confirmDisplay.confirmStatus === "confirm_pending") return "pending_confirm"

  if (
    confirmDisplay.confirmMode !== "none" &&
    ["pending", "open_pending"].includes(confirmDisplay.confirmStatus)
  ) {
    return "to_verify"
  }

  if (!isActivityReviewCompleted(record)) return "to_review"
  return "recommendable"
}

function getActivityStatusText(statusKey) {
  const map = {
    recommendable: "可推荐",
    to_review: "待评价",
    pending_payment: "待付款",
    pending_confirm: "待确认",
    to_verify: "待核销",
    aftersale: "售后中"
  }

  return map[statusKey] || "处理中"
}

function getActivityStatusTone(statusKey) {
  const map = {
    recommendable: "green",
    to_review: "yellow",
    pending_payment: "pink",
    pending_confirm: "orange",
    to_verify: "blue",
    aftersale: "purple"
  }

  return map[statusKey] || "orange"
}

function canRecommendActivityOrder(statusKey, activityId) {
  return statusKey === "recommendable" && !!safeText(activityId)
}

function getActivityRecommendHint(statusKey, activityId) {
  if (canRecommendActivityOrder(statusKey, activityId)) return "可放入藏宝箱"
  if (statusKey === "to_review") return "评价后可推荐"
  if (statusKey === "recommendable") return "缺少活动入口"
  return "完成后可推荐"
}

function buildDeleteOrderModal(order = {}) {
  const isPaid = order.payStatus === "paid"
  const statusKey = safeText(order.statusKey)
  const statusText = safeText(order.statusText, "活动票")
  const baseTip = "删除后只会从你的活动票夹隐藏，不会删除活动本身。"
  const paidTip = isPaid ? "\n\n这不是退款，也不会取消支付或售后记录。" : ""

  const map = {
    recommendable: {
      title: "删除可推荐活动？",
      content: `${baseTip}\n\n这张票删除后，你将无法再从票夹把它放入藏宝箱，也不方便再次推荐这个活动。${paidTip}`,
      confirmText: "确认删除"
    },
    to_review: {
      title: "删除待评价活动？",
      content: `${baseTip}\n\n这张票删除后，你将无法从票夹进入评价；未评价就不能变成可推荐，也不能放入藏宝箱。${paidTip}`,
      confirmText: "确认删除"
    },
    pending_payment: {
      title: "删除待付款活动？",
      content: `${baseTip}\n\n这张票删除后，你将无法从票夹继续处理这笔待付款记录；需要参加时要重新进入活动。`,
      confirmText: "删除"
    },
    pending_confirm: {
      title: "删除待确认活动？",
      content: `${baseTip}\n\n这张票删除后，你将无法在票夹里查看主办方确认进度；报名是否通过也不会在这里继续展示。${paidTip}`,
      confirmText: "确认删除"
    },
    to_verify: {
      title: "删除待核销活动？",
      content: `${baseTip}\n\n这张票删除后，你将无法从票夹出示核销码，现场核销和后续评价推荐都会受影响。${paidTip}`,
      confirmText: "确认删除"
    },
    aftersale: {
      title: "删除售后中活动？",
      content: `${baseTip}\n\n这张票删除后，你将无法从票夹继续查看退款/售后状态；售后记录本身不会被撤销。${paidTip}`,
      confirmText: "确认删除"
    }
  }

  return map[statusKey] || {
    title: `删除${statusText}？`,
    content: `${baseTip}\n\n删除后你将无法从票夹继续查看和处理这张活动票。${paidTip}`,
    confirmText: isPaid ? "确认删除" : "删除"
  }
}

function getActivityActionText(statusKey) {
  const map = {
    recommendable: "再参加",
    to_review: "去评价",
    pending_payment: "去付款",
    pending_confirm: "查看详情",
    to_verify: "出示核销码",
    aftersale: "查看售后"
  }

  return map[statusKey] || "查看详情"
}

function getPublishedStatusGroup(status, isDraft) {
  if (status === "ended" || status === "archived") return "ended"
  if (status === "pending_review" || status === "review_failed") return "review"
  if (isDraft || ["draft", "offline", "closed", "offsale", "unpublished"].includes(status)) return "unpublished"
  if (["deleted", "cancelled", "canceled"].includes(status)) return "unpublished"
  return "active"
}

function getPublishedStatusTone(statusGroup) {
  const map = {
    active: "green",
    unpublished: "yellow",
    review: "blue",
    ended: "purple"
  }

  return map[statusGroup] || "orange"
}

function getPublishedStatusText(record = {}, status = "", displayText = "") {
  if (status === "pending_review") return "审核中"
  if (status === "review_failed") return "审核未通过"
  if (status === "ended" || status === "archived") return "已结束"
  if (["draft", "offline", "closed", "offsale", "unpublished"].includes(status)) return "未上架"
  return displayText || PUBLISHED_ACTIVITY_STATUS_TEXT[status] || status
}

function getReviewFailReason(record = {}) {
  return safeText(
    record.reviewFailedReason ||
    record.review_failed_reason ||
    record.reviewReason ||
    record.review_reason ||
    record.auditReason ||
    record.audit_reason ||
    record.rejectReason ||
    record.reject_reason
  )
}

function getPublishedActionText(statusGroup, status) {
  if (status === "review_failed") return "去整改"
  if (statusGroup === "review") return "查看状态"
  if (statusGroup === "unpublished") return "上架"
  if (statusGroup === "ended") return "复制再发布"
  return "下架"
}

function normalizeConfirmMode(record = {}, participationType = "", payStatus = "") {
  const mode = safeText(record.confirmMode)
  if (mode === "none" || mode === "checkin" || mode === "verify") return mode
  if (payStatus === "pending" || payStatus === "paid" || participationType === "presale") return "verify"
  return "none"
}

function buildConfirmDisplay(record = {}, participationType = "", payStatus = "") {
  const confirmMode = normalizeConfirmMode(record, participationType, payStatus)
  const rawStatus = safeText(record.verifyStatus || record.confirmStatus, confirmMode === "none" ? "done" : "pending")
  const completionMethod = safeText(record.completionMethod)

  if (rawStatus === "open_pending") {
    return {
      confirmMode: "none",
      confirmStatus: rawStatus,
      confirmStatusLabel: "完成状态",
      confirmStatusText: "已完成",
      showConfirmCodeButton: false,
      confirmCodeButtonText: "",
      confirmPanelTitle: "",
      confirmPanelTip: ""
    }
  }

  if (rawStatus === "confirm_pending") {
    return {
      confirmMode: "none",
      confirmStatus: rawStatus,
      confirmStatusLabel: "完成状态",
      confirmStatusText: "待确认",
      showConfirmCodeButton: false,
      confirmCodeButtonText: "",
      confirmPanelTitle: "",
      confirmPanelTip: ""
    }
  }

  if (rawStatus === "verified" && confirmMode === "none") {
    return {
      confirmMode: "none",
      confirmStatus: rawStatus,
      confirmStatusLabel: "完成状态",
      confirmStatusText: "已完成",
      showConfirmCodeButton: false,
      confirmCodeButtonText: "",
      confirmPanelTitle: "",
      confirmPanelTip: ""
    }
  }

  if (completionMethod === "verify_code" && rawStatus === "pending" && confirmMode === "none") {
    return {
      confirmMode: "verify",
      confirmStatus: rawStatus,
      confirmStatusLabel: "核销状态",
      confirmStatusText: "未核销",
      showConfirmCodeButton: true,
      confirmCodeButtonText: "出示核销码",
      confirmPanelTitle: "活动核销二维码",
      confirmPanelTip: "到场后给主办方扫码核销"
    }
  }

  if (confirmMode === "checkin") {
    return {
      confirmMode,
      confirmStatus: rawStatus,
      confirmStatusLabel: "签到状态",
      confirmStatusText: CHECKIN_STATUS_TEXT[rawStatus] || "待签到",
      showConfirmCodeButton: true,
      confirmCodeButtonText: "出示签到码",
      confirmPanelTitle: "活动签到码",
      confirmPanelTip: "到场后出示给工作人员处理"
    }
  }

  if (confirmMode === "verify") {
    return {
      confirmMode,
      confirmStatus: rawStatus,
      confirmStatusLabel: "核销状态",
      confirmStatusText: VERIFY_STATUS_TEXT[rawStatus] || "待核销",
      showConfirmCodeButton: true,
      confirmCodeButtonText: "出示核销码",
      confirmPanelTitle: "活动核销二维码",
      confirmPanelTip: "到场后给主办方扫码核销"
    }
  }

  return {
    confirmMode: "none",
    confirmStatus: "done",
    confirmStatusLabel: "参与状态",
    confirmStatusText: participationType === "relay" ? "已接龙" : (participationType === "signup" ? "已报名" : "已完成"),
    showConfirmCodeButton: false,
    confirmCodeButtonText: "",
    confirmPanelTitle: "",
    confirmPanelTip: ""
  }
}

function normalizeOrder(record = {}) {
  const participationType = safeText(record.participationType)
  const payStatus = resolvePayStatus(record)
  const joinStatus = safeText(record.joinStatus, "pending")
  const verifyStatus = safeText(record.verifyStatus, "pending")
  const reviewStatus = safeText(record.reviewStatus, "pending")
  const confirmDisplay = buildConfirmDisplay(record, participationType, payStatus)
  const refundDisplay = buildRefundDisplay(record, payStatus, confirmDisplay)
  const statusKey = normalizeActivityOrderStatusKey(record, payStatus, joinStatus, confirmDisplay)
  const activityId = safeText(record.activityId)
  const reviewCompleted = isActivityReviewCompleted(record)
  const activityTitle = safeText(record.activityTitle, "未命名活动")
  const organizerName = safeText(
    record.organizerName || record.hostName || record.merchantName || record.shopName || record.venueName,
    "活动主办方"
  )
  const activityImage = getSafeMedia(
    record.activityImage || record.signalImage || record.cover || record.coverImage || record.poster || record.squareImage
  )

  return {
    id: safeText(record._id || record.id || record.orderId),
    orderId: safeText(record.orderId),
    activityId,
    activityTitle,
    organizerName,
    activityImage,
    fallbackLabel: activityTitle.slice(0, 1) || "活",
    participationType,
    participationTypeText: PARTICIPATION_TYPE_TEXT[participationType] || participationType || "参与",
    amountText: formatMoney(record),
    activityTimeText: safeText(record.activityTimeText || record.timeText || record.activityTime, "活动时间待确认"),
    locationText: safeText(record.location || record.address || record.place || record.venueName, "地点待确认"),
    payStatus,
    payStatusText: PAY_STATUS_TEXT[payStatus] || payStatus || "待支付",
    canDeleteOrder: true,
    deleteOrderTone: payStatus === "paid" ? "danger" : "secondary",
    joinStatus,
    joinStatusText: JOIN_STATUS_TEXT[joinStatus] || joinStatus || "待确认",
    confirmMode: confirmDisplay.confirmMode,
    confirmStatus: confirmDisplay.confirmStatus,
    confirmStatusLabel: confirmDisplay.confirmStatusLabel,
    confirmStatusText: confirmDisplay.confirmStatusText,
    showConfirmCodeButton: confirmDisplay.showConfirmCodeButton,
    confirmCodeButtonText: confirmDisplay.confirmCodeButtonText,
    confirmPanelTitle: confirmDisplay.confirmPanelTitle,
    confirmPanelTip: confirmDisplay.confirmPanelTip,
    verifyStatus,
    verifyStatusText: VERIFY_STATUS_TEXT[verifyStatus] || verifyStatus || "待核销",
    reviewStatus,
    reviewStatusText: REVIEW_STATUS_TEXT[reviewStatus] || reviewStatus || "待评价",
    refundPolicy: normalizeRefundPolicy(record.refundPolicy),
    refundPolicyText: safeText(record.refundPolicyText, normalizeRefundPolicy(record.refundPolicy) === "no_refund" ? "不支持退款" : "可退款"),
    refundStatus: safeText(record.refundStatus),
    refundStatusText: REFUND_STATUS_TEXT[safeText(record.refundStatus)] || "",
    showRefundButton: refundDisplay.showRefundButton,
    refundButtonText: refundDisplay.refundButtonText,
    refundButtonTone: refundDisplay.refundButtonTone,
    refundDisabledReason: refundDisplay.refundDisabledReason,
    createdAtText: formatTime(record.createdAt),
    verifyCode: getVerifyCode(record),
    verifyQrPayload: buildVerifyQrPayload(record),
    statusKey,
    statusText: getActivityStatusText(statusKey),
    statusTone: getActivityStatusTone(statusKey),
    reviewCompleted,
    needsReview: statusKey === "to_review",
    canRecommend: canRecommendActivityOrder(statusKey, activityId),
    recommendHint: getActivityRecommendHint(statusKey, activityId),
    actionText: getActivityActionText(statusKey),
    actionTone: ["pending_payment", "to_verify"].includes(statusKey) ? "primary" : "light",
    inTreasureBox: false,
    joinedCount: normalizeNumber(record.joinedCount || record.purchaseCount || record.buyCount, 1),
    recommendCount: normalizeNumber(record.recommendCount || record.recommend_count || record.shareCount)
  }
}

function normalizePublishedActivity(record = {}) {
  const participationType = safeText(record.participationType)
  const title = safeText(record.title || record.name || record.activityTitle, "未命名活动")
  const displayStatus = activityStatus.getActivityDisplayStatus(record)
  const status = displayStatus.statusKey
  const isDraft = status === "draft" || safeText(record.source) === "merchant_draft"
  const statusGroup = getPublishedStatusGroup(status, isDraft)
  const isReviewFailed = status === "review_failed"
  const isReviewPending = status === "pending_review"
  const canPreview = statusGroup === "active"
  const signupCount = normalizeNumber(record.signupCount || record.signup_count)
  const relayCount = normalizeNumber(record.relayCount || record.relay_count)
  const presaleCount = normalizeNumber(record.presaleCount || record.presale_count)
  const participantCount = Math.max(
    normalizeNumber(record.participantCount || record.participationCount || record.joinedCount || record.joined_count),
    signupCount + relayCount + presaleCount
  )
  const pendingVerifyCount = normalizeNumber(record.pendingVerifyCount || record.toVerifyCount || record.pending_verify_count || record.to_verify_count)
  const recommendCount = normalizeNumber(record.recommendCount || record.recommend_count)
  const canDelete = statusGroup === "unpublished" || isReviewFailed || (statusGroup === "ended" && pendingVerifyCount <= 0)

  return {
    id: safeText(record._id || record.id || record.activityId),
    activityId: safeText(record.activityId || record.id || record._id),
    title,
    timeText: formatActivityTime(record),
    location: safeText(record.location || record.address || record.place || record.venueName, "地点待确认"),
    status: getPublishedStatusText(record, status, displayStatus.displayStatus),
    statusType: isDraft ? "draft" : status,
    statusGroup,
    statusTone: getPublishedStatusTone(statusGroup),
    isDraft,
    isActive: statusGroup === "active",
    isUnpublished: statusGroup === "unpublished",
    isReview: statusGroup === "review",
    isReviewFailed,
    isReviewPending,
    isEnded: statusGroup === "ended",
    canPreview,
    canDelete,
    reviewFailReason: getReviewFailReason(record),
    participationTypeText: PARTICIPATION_TYPE_TEXT[participationType] || participationType || "喜欢",
    priceText: formatMoney(record),
    participantCount,
    pendingVerifyCount,
    recommendCount,
    actionText: getPublishedActionText(statusGroup, status),
    secondaryActionText: statusGroup === "ended" ? "查看报名" : "查看报名"
  }
}

function isDeletedActivity(record = {}) {
  const status = safeText(record.status).toLowerCase()
  return status === "deleted" ||
    record.isDeleted === true ||
    record.is_deleted === true ||
    safeText(record.deletedAt) !== "" ||
    safeText(record.deleteAt) !== ""
}

function getSortTime(record = {}) {
  const candidates = [
    record.createdAt,
    record.updatedAt,
    record.startAt,
    record.startTime,
    record.endAt,
    record.endTime
  ]

  for (let index = 0; index < candidates.length; index += 1) {
    const value = candidates[index]
    if (!value) continue

    if (typeof value === "number" && Number.isFinite(value)) return value

    const time = new Date(value).getTime()
    if (Number.isFinite(time)) return time
  }

  return 0
}

function sortByNewest(list = []) {
  return list.slice().sort((a, b) => getSortTime(b) - getSortTime(a))
}

function uniqById(list = []) {
  const seen = Object.create(null)
  return list.filter(item => {
    const id = safeText(item && (item.activityId || item.orderId || item.id || item._id))
    if (!id) return true
    if (seen[id]) return false
    seen[id] = true
    return true
  })
}

Page({
  data: {
    tabs: TAB_LIST,
    activeTab: "joined",
    activityOrderTabs: ACTIVITY_ORDER_TABS,
    currentOrderTab: "recommendable",
    orderSearchValue: "",
    activitySummary: {
      total: 0,
      active: 0,
      done: 0,
      toReview: 0,
      recommendable: 0
    },
    publishedTabs: PUBLISHED_ACTIVITY_TABS,
    currentPublishedTab: "active",
    publishedSummary: {
      active: 0,
      pendingVerify: 0,
      participants: 0,
      recommend: 0
    },
    treasureBoxFull: false,
    loadingJoined: true,
    loadingPublished: true,
    joinedOrders: [],
    visibleJoinedOrders: [],
    publishedActivities: [],
    visiblePublishedActivities: [],
    verifyPanelVisible: false,
    activeVerifyOrder: null
  },

  onLoad() {
    this.hasLoadedOnce = true
    if (!this.ensurePrivateActionIdentity("更多功能请先登录")) return

    this.refreshData()
  },

  onShow() {
    if (this.hasLoadedOnce) {
      this.hasLoadedOnce = false
      return
    }

    if (!this.ensurePrivateActionIdentity("更多功能请先登录")) return

    this.refreshData()
  },

  ensurePrivateActionIdentity(message) {
    const identity = getPrivateActionIdentity()
    if (identity.canUseFcIdentity) return true

    this.showPrivateActionIdentityGuide(message, identity)
    return false
  },

  showPrivateActionIdentityGuide(message = "更多功能请先登录", identity = getPrivateActionIdentity()) {
    const shouldEnterExisting = identity.forceVisitorMode && !!identity.fcId

    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      confirmText: "去登录",
      cancelText: "先继续逛逛",
      success: res => {
        if (!res || !res.confirm) return

        if (shouldEnterExisting) {
          userStateService.clearForceVisitorMode()
          wx.navigateTo({
            url: "/pages/register/register"
          })
          return
        }

        wx.navigateTo({
          url: "/pages/register/register"
        })
      }
    })
  },

  refreshData() {
    this.loadJoinedOrders()
    this.loadPublishedActivities()
  },

  switchTab(event) {
    const tab = safeText(event.currentTarget.dataset.tab)
    if (!tab || tab === this.data.activeTab) return

    triggerLightHaptic()
    this.setData({ activeTab: tab })
  },

  switchOrderTab(event) {
    const key = safeText(event.currentTarget.dataset.key, "recommendable")
    triggerLightHaptic()
    this.setData({
      currentOrderTab: key,
      visibleJoinedOrders: this.filterVisibleJoinedOrders(this.data.joinedOrders, key, this.data.orderSearchValue)
    })
  },

  switchPublishedTab(event) {
    const key = safeText(event.currentTarget.dataset.key, "active")
    triggerLightHaptic()
    this.setData({
      currentPublishedTab: key,
      visiblePublishedActivities: this.filterVisiblePublishedActivities(this.data.publishedActivities, key)
    })
  },

  onOrderSearchInput(event) {
    const value = safeText(event.detail && event.detail.value)
    this.setData({
      orderSearchValue: value,
      visibleJoinedOrders: this.filterVisibleJoinedOrders(this.data.joinedOrders, this.data.currentOrderTab, value)
    })
  },

  clearOrderSearch() {
    this.setData({
      orderSearchValue: "",
      visibleJoinedOrders: this.filterVisibleJoinedOrders(this.data.joinedOrders, this.data.currentOrderTab, "")
    })
  },

  buildActivitySummary(orders = []) {
    const list = Array.isArray(orders) ? orders : []
    return {
      total: list.length,
      active: list.filter(item => ["pending_payment", "pending_confirm", "to_verify", "aftersale"].includes(item.statusKey)).length,
      done: list.filter(item => ["to_review", "recommendable"].includes(item.statusKey)).length,
      toReview: list.filter(item => item.statusKey === "to_review").length,
      recommendable: list.filter(item => item.canRecommend).length
    }
  },

  matchOrderKeyword(item, keyword) {
    const text = safeText(keyword).toLowerCase()
    if (!text) return true

    return [
      item.activityTitle,
      item.organizerName,
      item.orderId,
      item.locationText
    ].join(" ").toLowerCase().includes(text)
  },

  filterVisibleJoinedOrders(orders = [], tabKey = "recommendable", keyword = "") {
    const list = Array.isArray(orders) ? orders : []
    return list.filter(item => {
      if (tabKey === "recommendable" && !item.canRecommend) return false
      if (tabKey === "to_review" && item.statusKey !== "to_review") return false
      if (!["recommendable", "to_review"].includes(tabKey) && item.statusKey !== tabKey) return false
      return this.matchOrderKeyword(item, keyword)
    })
  },

  buildPublishedSummary(activities = []) {
    const list = Array.isArray(activities) ? activities : []
    return {
      active: list.filter(item => item.statusGroup === "active").length,
      pendingVerify: list.reduce((total, item) => total + normalizeNumber(item.pendingVerifyCount), 0),
      participants: list.reduce((total, item) => total + normalizeNumber(item.participantCount), 0),
      recommend: list.reduce((total, item) => total + normalizeNumber(item.recommendCount), 0)
    }
  },

  filterVisiblePublishedActivities(activities = [], tabKey = "active") {
    const list = Array.isArray(activities) ? activities : []
    return list.filter(item => item.statusGroup === tabKey)
  },

  normalizeText(value) {
    return safeText(value)
  },

  normalizeSlotLimit(value, fallback, max) {
    const count = Number(value)
    if (!Number.isFinite(count) || count < 0) return fallback
    return Math.min(Math.floor(count), max)
  },

  getSlotItemId(slot) {
    if (!slot) return ""
    return this.normalizeText(slot.activityId || slot.activity_id || slot.goodsId || slot.goods_id || slot.productId || slot.product_id)
  },

  async fetchTreasureBoxState() {
    const identity = getPrivateActionIdentity()
    const fcId = identity.canUseFcIdentity ? identity.fcId : ""
    if (!fcId) {
      return {
        activityIds: [],
        full: false
      }
    }

    try {
      const res = await db.collection(USER_PROFILES_COLLECTION).where({ fc_id: fcId }).limit(1).get()
      const profile = Array.isArray(res.data) ? res.data[0] : null
      const rawShowcaseSlots = Array.isArray(profile && profile.treasure_showcase_slots)
        ? profile.treasure_showcase_slots
        : []
      const rawStorageSlots = Array.isArray(profile && profile.treasure_storage_slots)
        ? profile.treasure_storage_slots
        : []
      const storageLimit = this.normalizeSlotLimit(
        profile && profile.treasure_storage_limit,
        DEFAULT_STORAGE_UNLOCKED,
        TREASURE_STORAGE_LIMIT
      )
      const showcaseSlots = Array.from({ length: TREASURE_SHOWCASE_LIMIT }).map((_, index) => rawShowcaseSlots[index] || null)
      const storageSlots = Array.from({ length: TREASURE_STORAGE_LIMIT }).map((_, index) => rawStorageSlots[index] || null)
      const activityIds = showcaseSlots.concat(storageSlots)
        .filter(slot => safeText(slot && (slot.itemType || slot.item_type)) === "activity" || safeText(slot && (slot.activityId || slot.activity_id)))
        .map(slot => safeText(slot.activityId || slot.activity_id))
        .filter(Boolean)

      return {
        profile,
        activityIds,
        storageSlots,
        storageLimit,
        full: storageSlots.slice(0, storageLimit).every(slot => !!this.getSlotItemId(slot))
      }
    } catch (error) {
      console.error("读取活动藏宝箱状态失败：", error)
      return {
        activityIds: [],
        full: false
      }
    }
  },

  attachTreasureBoxState(orders, treasureState) {
    const activityIdMap = {}
    ;((treasureState && treasureState.activityIds) || []).forEach(id => {
      activityIdMap[this.normalizeText(id)] = true
    })

    ;(orders || []).forEach(item => {
      const activityId = this.normalizeText(item && item.activityId)
      item.inTreasureBox = !!(activityId && activityIdMap[activityId])
      if (item.inTreasureBox) {
        item.recommendHint = "已放入藏宝箱"
      }
    })
  },

  async loadJoinedOrders() {
    this.setData({ loadingJoined: true })

    try {
      const identity = getPrivateActionIdentity()
      const fcId = identity.canUseFcIdentity ? identity.fcId : ""
      if (!fcId || !wx.cloud || typeof wx.cloud.database !== "function") {
        this.setData({ joinedOrders: [], loadingJoined: false })
        return
      }

      const res = await db.collection(ORDER_COLLECTION)
        .where({ participantFcId: fcId })
        .orderBy("createdAt", "desc")
        .limit(100)
        .get()

      const list = Array.isArray(res.data) ? res.data : []
      const treasureState = await this.fetchTreasureBoxState()
      const joinedOrders = list.filter(item => safeText(item && item.orderDeletedAt) === "").map(normalizeOrder)
      this.attachTreasureBoxState(joinedOrders, treasureState)
      this.setData({
        joinedOrders,
        visibleJoinedOrders: this.filterVisibleJoinedOrders(joinedOrders, this.data.currentOrderTab, this.data.orderSearchValue),
        activitySummary: this.buildActivitySummary(joinedOrders),
        treasureBoxFull: treasureState.full,
        loadingJoined: false
      })
    } catch (error) {
      if (!isCollectionNotExists(error)) {
        console.error("读取我的活动订单失败：", error)
      }
      this.setData({
        joinedOrders: [],
        loadingJoined: false
      })
    }
  },

  async loadPublishedActivities() {
    this.setData({ loadingPublished: true })

    const identity = getPrivateActionIdentity()
    const fcId = identity.canUseFcIdentity ? identity.fcId : ""
    const openid = identity.canUseFcIdentity ? safeText(wx.getStorageSync("fc_openid")) : ""
    let cloudList = []

    if (wx.cloud && typeof wx.cloud.database === "function") {
      try {
        const db = wx.cloud.database()
        const queryList = []

        if (openid) {
          queryList.push(db.collection(ACTIVITY_COLLECTION).where({ _openid: openid }).limit(100).get())
        }

        if (fcId) {
          queryList.push(db.collection(ACTIVITY_COLLECTION).where({ creatorFcId: fcId }).limit(100).get())
          queryList.push(db.collection(ACTIVITY_COLLECTION).where({ merchantFcId: fcId }).limit(100).get())
          queryList.push(db.collection(ACTIVITY_COLLECTION).where({ fc_id: fcId }).limit(100).get())
        }

        const results = await Promise.all(queryList.map(task => task.catch(error => {
          if (!isCollectionNotExists(error)) {
            console.error("读取我的发布活动分支失败：", error)
          }
          return { data: [] }
        })))

        cloudList = results.reduce((list, res) => list.concat(Array.isArray(res.data) ? res.data : []), [])
      } catch (error) {
        if (!isCollectionNotExists(error)) {
          console.error("读取我的发布活动失败：", error)
        }
      }
    }

    const finalList = sortByNewest(uniqById(cloudList))
      .filter(item => !isDeletedActivity(item))
      .map(normalizePublishedActivity)

    this.setData({
      publishedActivities: finalList,
      visiblePublishedActivities: this.filterVisiblePublishedActivities(finalList, this.data.currentPublishedTab),
      publishedSummary: this.buildPublishedSummary(finalList),
      loadingPublished: false
    })
  },

  handleViewDetail(event) {
    const activityId = safeText(event.currentTarget.dataset.id)
    if (!activityId) {
      wx.showToast({
        title: "活动详情暂不可用",
        icon: "none"
      })
      return
    }

    triggerLightHaptic()
    wx.navigateTo({
      url: `/pkgRadar/pages/radar_activity_detail/radar_activity_detail?id=${activityId}`
    })
  },

  handleShowVerifyCode(event) {
    const orderId = safeText(event.currentTarget.dataset.id)
    const activeVerifyOrder = this.data.joinedOrders.find(item => item.id === orderId || item.orderId === orderId)
    if (!activeVerifyOrder) return

    triggerLightHaptic()
    this.setData({
      activeVerifyOrder,
      verifyPanelVisible: true
    })
    setTimeout(() => {
      if (!this.data.verifyPanelVisible || !this.data.activeVerifyOrder) return
      qrCode.drawQrToCanvas("verifyQrCanvas", this.data.activeVerifyOrder.verifyQrPayload, {
        page: this,
        cellSize: 5,
        quiet: 4
      })
    }, 80)
  },

  buildStorageItemFromActivity(order) {
    return {
      itemType: "activity",
      activityId: order.activityId || "",
      goodsId: "",
      title: order.activityTitle || "已收藏活动",
      image: order.activityImage || "",
      orderId: order.id || order.orderId || "",
      price: order.amountText || "",
      priceText: order.amountText || "",
      recommendCount: normalizeNumber(order.recommendCount)
    }
  },

  async putIntoTreasureBox(event) {
    const id = safeText(event.currentTarget.dataset.id)
    const targetOrder = this.data.joinedOrders.find(item => item.id === id || item.orderId === id)
    triggerLightHaptic()

    if (!this.ensurePrivateActionIdentity("更多功能请先登录")) return

    if (targetOrder && targetOrder.inTreasureBox) {
      wx.showToast({
        title: "这个活动已在藏宝箱里",
        icon: "none"
      })
      return
    }

    if (this.data.treasureBoxFull) {
      wx.showToast({
        title: "你的藏宝箱已经装不下了",
        icon: "none"
      })
      return
    }

    if (!targetOrder || !targetOrder.canRecommend) {
      wx.showToast({
        title: "还不能放入藏宝箱",
        icon: "none"
      })
      return
    }

    await this.addActivityToTreasureStorage(targetOrder)
  },

  async addActivityToTreasureStorage(order) {
    const identity = getPrivateActionIdentity()
    const fcId = identity.canUseFcIdentity ? identity.fcId : ""
    if (!fcId) {
      this.showPrivateActionIdentityGuide("更多功能请先登录")
      return
    }

    try {
      const res = await db.collection(USER_PROFILES_COLLECTION).where({ fc_id: fcId }).limit(1).get()
      const profile = Array.isArray(res.data) ? res.data[0] : null
      const storageLimit = this.normalizeSlotLimit(
        profile && profile.treasure_storage_limit,
        DEFAULT_STORAGE_UNLOCKED,
        TREASURE_STORAGE_LIMIT
      )
      const rawStorageSlots = Array.isArray(profile && profile.treasure_storage_slots)
        ? profile.treasure_storage_slots
        : []
      const storageSlots = Array.from({ length: TREASURE_STORAGE_LIMIT }).map((_, index) => rawStorageSlots[index] || {})
      const targetIndex = storageSlots
        .slice(0, storageLimit)
        .findIndex(slot => !this.getSlotItemId(slot))

      if (targetIndex < 0) {
        wx.showToast({
          title: "你的藏宝箱已经装不下了",
          icon: "none"
        })
        return
      }

      storageSlots[targetIndex] = this.buildStorageItemFromActivity(order)

      const data = {
        fc_id: fcId,
        treasure_storage_limit: storageLimit,
        treasure_showcase_limit: this.normalizeSlotLimit(
          profile && profile.treasure_showcase_limit,
          0,
          TREASURE_SHOWCASE_LIMIT
        ),
        treasure_storage_slots: storageSlots,
        updated_at: new Date()
      }

      if (profile && profile._id) {
        await db.collection(USER_PROFILES_COLLECTION).doc(profile._id).update({ data })
      } else {
        await db.collection(USER_PROFILES_COLLECTION).add({ data })
      }

      wx.showToast({
        title: "已放入藏宝箱仓库",
        icon: "success"
      })
      await this.loadJoinedOrders()
    } catch (error) {
      console.error("活动放入藏宝箱失败：", error)
      wx.showToast({
        title: "放入失败",
        icon: "none"
      })
    }
  },

  handlePrimaryOrderAction(event) {
    const orderId = safeText(event.currentTarget.dataset.id)
    const targetOrder = this.data.joinedOrders.find(item => item.id === orderId || item.orderId === orderId)
    if (!targetOrder) return

    if (targetOrder.statusKey === "to_verify") {
      this.handleShowVerifyCode(event)
      return
    }

    if (targetOrder.statusKey === "pending_payment") {
      this.handlePendingPaymentOrder(targetOrder)
      return
    }

    if (targetOrder.statusKey === "to_review") {
      wx.showToast({
        title: "评价页待接入",
        icon: "none"
      })
      return
    }

    this.handleViewDetail({
      currentTarget: {
        dataset: {
          id: targetOrder.activityId
        }
      }
    })
  },

  closeVerifyPanel() {
    triggerLightHaptic()
    this.setData({
      activeVerifyOrder: null,
      verifyPanelVisible: false
    })
  },

  stopVerifyPanelTap() {},

  async updateOrderById(targetOrder = {}, patch = {}) {
    const db = wx.cloud.database()

    if (targetOrder.id && targetOrder.id !== targetOrder.orderId) {
      await db.collection(ORDER_COLLECTION).doc(targetOrder.id).update({ data: patch })
      return
    }

    await db.collection(ORDER_COLLECTION)
      .where({ orderId: targetOrder.orderId })
      .update({ data: patch })
  },

  async handleRefundRequest(event) {
    const orderId = safeText(event.currentTarget.dataset.id)
    const targetOrder = this.data.joinedOrders.find(item => item.id === orderId || item.orderId === orderId)
    if (!targetOrder) return

    triggerLightHaptic()

    if (targetOrder.payStatus !== "paid" && targetOrder.refundButtonText === "待支付") {
      await this.handlePendingPaymentOrder(targetOrder)
      return
    }

    if (targetOrder.refundDisabledReason) {
      wx.showToast({
        title: targetOrder.refundDisabledReason,
        icon: "none"
      })
      return
    }

    const modalResult = await new Promise(resolve => {
      wx.showModal({
        title: "申请退款",
        content: "未参与、未核销前可申请退款。提交后等待主办方处理。",
        confirmText: "提交申请",
        cancelText: "再想想",
        success: resolve,
        fail: () => resolve({ confirm: false })
      })
    })

    if (!modalResult.confirm) return

    try {
      const db = wx.cloud.database()
      const now = new Date().toISOString()
      const patch = {
        refundStatus: "pending",
        refundRequestedAt: now,
        refundStatusText: "退款申请中",
        updatedAt: now
      }

      await this.updateOrderById(targetOrder, patch)

      wx.showToast({
        title: "退款申请已提交",
        icon: "success"
      })
      this.loadJoinedOrders()
    } catch (error) {
      console.error("提交活动退款申请失败：", error)
      wx.showToast({
        title: "提交失败，请重试",
        icon: "none"
      })
    }
  },

  async handlePendingPaymentOrder(targetOrder = {}) {
    const modalResult = await new Promise(resolve => {
      wx.showModal({
        title: "确认支付完成",
        content: "当前支付通道还在接入中。确认后这笔订单会变为已支付，未核销前可按规则申请退款。",
        confirmText: "确认已支付",
        cancelText: "取消",
        success: resolve,
        fail: () => resolve({ confirm: false })
      })
    })

    if (!modalResult.confirm) return

    try {
      const now = new Date().toISOString()
      await this.updateOrderById(targetOrder, {
        payStatus: "paid",
        orderStatus: "paid",
        paidAt: now,
        updatedAt: now
      })

      wx.showToast({
        title: "支付状态已更新",
        icon: "success"
      })
      this.loadJoinedOrders()
    } catch (error) {
      console.error("更新活动订单支付状态失败：", error)
      wx.showToast({
        title: "更新失败，请重试",
        icon: "none"
      })
    }
  },

  async handleDeleteOrder(event) {
    const orderId = safeText(event.currentTarget.dataset.id)
    const targetOrder = this.data.joinedOrders.find(item => item.id === orderId || item.orderId === orderId)
    if (!targetOrder) return

    triggerLightHaptic()

    const isPaid = targetOrder.payStatus === "paid"
    const deleteModal = buildDeleteOrderModal(targetOrder)
    const modalResult = await new Promise(resolve => {
      wx.showModal({
        title: deleteModal.title,
        content: deleteModal.content,
        confirmText: deleteModal.confirmText,
        cancelText: "取消",
        success: resolve,
        fail: () => resolve({ confirm: false })
      })
    })

    if (!modalResult.confirm) return

    try {
      const now = new Date().toISOString()
      await this.updateOrderById(targetOrder, {
        orderDeletedAt: now,
        orderDeleteType: isPaid ? "paid_user_hide" : "unpaid_user_delete",
        updatedAt: now
      })

      wx.showToast({
        title: "订单已删除",
        icon: "success"
      })
      this.loadJoinedOrders()
    } catch (error) {
      console.error("删除活动订单失败：", error)
      wx.showToast({
        title: "删除失败，请重试",
        icon: "none"
      })
    }
  },

  handleManageActivity(event) {
    const activityId = safeText(event.currentTarget.dataset.id)
    if (!activityId) {
      wx.showToast({
        title: "活动管理暂不可用",
        icon: "none"
      })
      return
    }

    triggerLightHaptic()
    const targetActivity = this.data.publishedActivities.find(item => item.activityId === activityId || item.id === activityId)
    const isDraft = targetActivity && targetActivity.isDraft
    const shouldOpenPublisher = targetActivity && (
      targetActivity.isUnpublished ||
      targetActivity.isReviewFailed
    )
    wx.navigateTo({
      url: isDraft || shouldOpenPublisher
        ? `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?mode=draft&activityId=${activityId}`
        : `/pkgRadar/pages/radar_activity_manage/radar_activity_manage?activityId=${activityId}`
    })
  },

  getPublishedActivityById(activityId) {
    return this.data.publishedActivities.find(item => item.activityId === activityId || item.id === activityId)
  },

  handlePreviewPublishedActivity(event) {
    const activityId = safeText(event.currentTarget.dataset.id)
    if (!activityId) return

    triggerLightHaptic()
    wx.navigateTo({
      url: `/pkgRadar/pages/radar_activity_detail/radar_activity_detail?id=${activityId}`
    })
  },

  handleDeletePublishedActivity(event) {
    const activityId = safeText(event.currentTarget.dataset.id)
    const targetActivity = this.getPublishedActivityById(activityId)
    if (!targetActivity || !targetActivity.canDelete) return

    triggerLightHaptic()
    wx.showModal({
      title: "活动将进入历史记录",
      content: "删除后，该活动不能以原身份再次上架。\n历史报名、支付、退款、核销、评价、推荐和参与记录会继续保留，用于售后、凭证和信任追溯。\n如果以后重新发布，需要创建新的活动身份，推荐值和评价将从 0 开始。",
      cancelText: "取消",
      confirmText: "确认删除并归入历史",
      success: async res => {
        if (!res.confirm) return

        try {
          wx.showLoading({ title: "处理中", mask: true })
          const blockReason = await this.getActivityDeleteBlockReason(activityId)
          if (blockReason) {
            wx.hideLoading()
            wx.showModal({
              title: "活动暂不能删除",
              content: blockReason,
              showCancel: false,
              confirmText: "知道了"
            })
            return
          }

          await offlineActivityService.softDeleteOfflineActivity(activityId)
          wx.hideLoading()
          wx.showToast({
            title: "已归入历史",
            icon: "success"
          })
          this.loadPublishedActivities()
        } catch (error) {
          wx.hideLoading()
          console.error("活动删除进历史失败：", error)
          wx.showToast({
            title: "删除失败，请重试",
            icon: "none"
          })
        }
      }
    })
  },

  async getActivityDeleteBlockReason(activityId) {
    const safeActivityId = safeText(activityId)
    if (!safeActivityId || !wx.cloud || typeof wx.cloud.database !== "function") {
      return "暂时无法确认活动状态，请稍后再试。"
    }

    try {
      const res = await db.collection(ORDER_COLLECTION)
        .where({ activityId: safeActivityId })
        .limit(100)
        .get()
      const orders = Array.isArray(res.data) ? res.data : []
      const hasPendingPay = orders.some(item => {
        const payStatus = safeText(item.payStatus || item.pay_status)
        const orderStatus = safeText(item.orderStatus || item.order_status || item.status)
        return payStatus === "pending" || payStatus === "failed" || orderStatus === "pending_payment"
      })
      const hasPendingVerify = orders.some(item => {
        const verifyStatus = safeText(item.verifyStatus || item.verify_status)
        return verifyStatus === "pending" || verifyStatus === "open_pending" || verifyStatus === "confirm_pending"
      })
      const hasPendingRefund = orders.some(item => {
        const refundStatus = safeText(item.refundStatus || item.refund_status)
        return refundStatus && !["cancelled", "canceled", "rejected", "refunded"].includes(refundStatus)
      })

      if (hasPendingPay || hasPendingVerify || hasPendingRefund) {
        const lines = ["当前活动仍有待处理记录，不能直接归入历史。"]
        if (hasPendingPay) lines.push("仍有待支付记录。")
        if (hasPendingVerify) lines.push("仍有待核销或待确认记录。")
        if (hasPendingRefund) lines.push("仍有退款/售后待处理记录。")
        lines.push("请先处理完这些记录，再删除活动。")
        return lines.join("\n")
      }
    } catch (error) {
      console.error("确认活动是否可删除失败：", error)
      return "暂时无法确认是否存在待处理记录，请稍后再试。"
    }

    return ""
  },

  handleOpenActivityHistory() {
    triggerLightHaptic()
    wx.navigateTo({
      url: "/pkgRadar/pages/radar_activity_history/radar_activity_history"
    })
  },

  handlePublishedMore(event) {
    const activityId = safeText(event.currentTarget.dataset.id)
    const targetActivity = this.getPublishedActivityById(activityId)
    if (!targetActivity || !targetActivity.isActive) return

    triggerLightHaptic()
    wx.showActionSheet({
      itemList: ["推广活动", "置顶", "分享活动"],
      success: res => {
        const text = ["推广活动", "置顶", "分享活动"][res.tapIndex] || "更多"
        wx.showToast({
          title: `${text}待接入`,
          icon: "none"
        })
      }
    })
  },

  handlePublishedPrimaryAction(event) {
    const activityId = safeText(event.currentTarget.dataset.id)
    const targetActivity = this.getPublishedActivityById(activityId)
    if (!activityId || !targetActivity) {
      wx.showToast({
        title: "活动暂不可处理",
        icon: "none"
      })
      return
    }

    triggerLightHaptic()

    if (targetActivity.isEnded) {
      wx.navigateTo({
        url: `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?relistFrom=${activityId}`
      })
      return
    }

    if (targetActivity.isUnpublished || targetActivity.isReviewFailed) {
      wx.navigateTo({
        url: `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?mode=draft&activityId=${activityId}`
      })
      return
    }

    wx.navigateTo({
      url: `/pkgRadar/pages/radar_activity_manage/radar_activity_manage?activityId=${activityId}`
    })
  },

  handleViewPublishedParticipants(event) {
    const activityId = safeText(event.currentTarget.dataset.id)
    if (!activityId) {
      wx.showToast({
        title: "活动管理暂不可用",
        icon: "none"
      })
      return
    }

    triggerLightHaptic()
    wx.navigateTo({
      url: `/pkgRadar/pages/radar_activity_manage/radar_activity_manage?activityId=${activityId}&tab=participants`
    })
  },

  handleViewPublishedVerifications(event) {
    const activityId = safeText(event.currentTarget.dataset.id)
    if (!activityId) {
      wx.showToast({
        title: "核销中心暂不可用",
        icon: "none"
      })
      return
    }

    triggerLightHaptic()
    wx.navigateTo({
      url: `/pkgRadar/pages/radar_activity_manage/radar_activity_manage?activityId=${activityId}&tab=verifications`
    })
  }
})
