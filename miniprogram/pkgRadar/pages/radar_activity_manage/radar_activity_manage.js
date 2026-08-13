const ACTIVITY_COLLECTION = "fc_offline_activities"
const ORDER_COLLECTION = "fc_offline_activity_orders"
const USER_PROFILE_COLLECTION = "fc_user_profiles"
const activityStatus = require("../../services/activity_status")
const userStateService = require("../../../shared/services/user-state-service")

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

const TAB_LIST = [
  { id: "overview", text: "活动概览" },
  { id: "participants", text: "参与名单" },
  { id: "verifications", text: "核销中心" }
]

const PARTICIPATION_TYPE_TEXT = {
  none: "参与",
  signup: "报名",
  relay: "接龙",
  presale: "预售"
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
  none: "无需核销",
  verified: "已核销",
  done: "已核销"
}

const ACTIVITY_STATUS_TEXT = {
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

const EDITABLE_ACTIVITY_STATUSES = ["published", "enrolling", "upcoming", "ongoing", "draft"]
const OFFLINE_ACTIVITY_STATUSES = ["published", "enrolling", "upcoming", "ongoing"]

function safeText(value, fallback = "") {
  const text = String(value || "").trim()
  return text || fallback
}

function parseVerifyScanResult(value = "") {
  const text = safeText(value)
  if (!text) return { raw: "" }

  if (text.indexOf("FCV1|") === 0) {
    const parts = text.split("|")
    return {
      raw: text,
      activityId: safeText(parts[1]),
      orderId: safeText(parts[2]),
      verifyCode: safeText(parts[3])
    }
  }

  return {
    raw: text,
    verifyCode: text
  }
}

function getAvatarColor(text) {
  const value = safeText(text, "参")
  let hash = value.length * 17

  for (let index = 0; index < value.length; index += 1) {
    hash += value.charCodeAt(index) * (index + 1)
  }

  return AVATAR_LETTER_COLORS[Math.abs(hash) % AVATAR_LETTER_COLORS.length]
}

function getAvatarImageSrc(avatarKey, customUrl = "") {
  const key = safeText(avatarKey)
  if (key === "custom") return safeText(customUrl)
  return AVATAR_CLOUD_MAP[key] || ""
}

function getProfileAvatarUrl(profile = {}) {
  return safeText(
    profile.avatarUrl ||
    profile.avatar_url ||
    profile.userAvatar ||
    profile.user_avatar ||
    getAvatarImageSrc(profile.avatarKey || profile.avatar_key || profile.avatar, profile.customAvatarUrl || profile.custom_avatar_url)
  )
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

  if (startDate && startTime && endDate && endTime) {
    return startDate === endDate
      ? `${startDate} ${startTime}-${endTime}`
      : `${startDate} ${startTime} - ${endDate} ${endTime}`
  }

  return safeText(activity.startAt || activity.startTime || activity.dateText, "时间待确认")
}

function formatMoney(record = {}) {
  const rawAmount = record.amount == null || record.amount === "" ? record.price : record.amount
  const amountText = safeText(rawAmount)
  const amount = Number(amountText)

  if (!amountText || amount === 0) return "免费"
  return Number.isFinite(amount) ? `¥${amount}` : `¥${amountText}`
}

function normalizeActivity(record = {}) {
  const participationType = safeText(record.participationType, "none")
  const displayStatus = activityStatus.getActivityDisplayStatus(record)
  const status = displayStatus.statusKey
  const completionMethod = safeText(record.completionMethod, "open_experience")
  const confirmMode = safeText(record.confirmMode)

  return {
    id: safeText(record._id || record.id || record.activityId),
    cloudDocId: safeText(record._id),
    activityId: safeText(record.activityId || record.id || record._id),
    title: safeText(record.title || record.name || record.activityTitle, "未命名活动"),
    timeText: formatActivityTime(record),
    location: safeText(record.location || record.address || record.place || record.venueName, "地点待确认"),
    status,
    statusText: displayStatus.displayStatus || ACTIVITY_STATUS_TEXT[status] || status,
    creatorFcId: safeText(record.creatorFcId || record.fc_id),
    creatorOpenid: safeText(record.creatorOpenid || record._openid || record.openid),
    merchantFcId: safeText(record.merchantFcId),
    merchantId: safeText(record.merchantId),
    fc_id: safeText(record.fc_id),
    openid: safeText(record._openid || record.openid),
    participationType,
    participationTypeText: PARTICIPATION_TYPE_TEXT[participationType] || participationType || "喜欢",
    completionMethod,
    confirmMode,
    needsVerification: completionMethod === "verify_code" || confirmMode === "verify" || participationType === "presale",
    priceText: formatMoney(record),
    joinedCount: Number(record.joinedCount || 0),
    heatCount: Number(record.heatCount || record.favoriteCount || 0),
    favoriteCount: Number(record.favoriteCount || 0),
    signupCount: Number(record.signupCount || 0),
    relayCount: Number(record.relayCount || 0),
    presaleCount: Number(record.presaleCount || 0),
    recommendCount: Number(record.recommendCount || 0)
  }
}

function shouldShowVerificationTab(activity = {}, orders = []) {
  if (activity.needsVerification) return true

  return orders.some(item => {
    const completionMethod = safeText(item.completionMethod)
    const confirmMode = safeText(item.confirmMode)
    const participationType = safeText(item.participationType)
    return completionMethod === "verify_code" ||
      confirmMode === "verify" ||
      participationType === "presale"
  })
}

function getActivityParticipantCount(activity = {}, orders = []) {
  const orderCount = Array.isArray(orders) ? orders.length : 0
  const countFields = [
    activity.joinedCount,
    activity.signupCount,
    activity.relayCount,
    activity.presaleCount
  ]
  const activityCount = countFields.reduce((total, value) => {
    const count = Number(value || 0)
    return total + (Number.isFinite(count) && count > 0 ? count : 0)
  }, 0)

  return Math.max(orderCount, activityCount)
}

function buildOrderImpactStats(activity = {}, orders = []) {
  const list = Array.isArray(orders) ? orders : []
  const fallbackParticipantCount = Number(activity.signupCount || 0) +
    Number(activity.relayCount || 0) +
    Number(activity.presaleCount || 0)

  return {
    participantCount: Math.max(list.length, fallbackParticipantCount),
    pendingPayCount: list.filter(item => item.payStatus === "pending" || item.orderStatus === "pending_payment").length,
    paidCount: list.filter(item => item.payStatus === "paid").length,
    pendingVerifyCount: list.filter(item => item.verifyStatus === "pending").length,
    verifiedCount: list.filter(item => item.verifyStatus === "verified" || item.verifyStatus === "done").length
  }
}

function buildPublishedDeleteBlockedContent(activity = {}, orders = []) {
  const stats = buildOrderImpactStats(activity, orders)
  const lines = [
    `当前已有 ${stats.participantCount} 条参与记录，不能直接删除活动。`,
    "",
    "如果强删，会影响参与者票夹、核销码、支付/退款、评价推荐和后续凭证。"
  ]

  if (stats.pendingPayCount > 0) lines.push(`待支付 ${stats.pendingPayCount} 条：用户仍可能回来处理订单。`)
  if (stats.paidCount > 0) lines.push(`已支付 ${stats.paidCount} 条：不能通过删除活动绕过履约、退款或售后。`)
  if (stats.pendingVerifyCount > 0) lines.push(`待核销 ${stats.pendingVerifyCount} 条：用户还需要现场出示核销码。`)
  if (stats.verifiedCount > 0) lines.push(`已核销 ${stats.verifiedCount} 条：这些记录还会影响评价和推荐。`)

  lines.push("")
  lines.push("建议先下架活动，停止新用户进入；已产生的参与记录继续保留。")

  return lines.join("\n")
}

function showDeleteBlockedModal(activity = {}, orders = []) {
  wx.showModal({
    title: "活动不能直接删除",
    content: buildPublishedDeleteBlockedContent(activity, orders),
    confirmText: "知道了",
    showCancel: false
  })
}

function buildPublishedDeleteConfirmContent(activity = {}) {
  const status = safeText(activity.status)
  const heatCount = Number(activity.heatCount || activity.favoriteCount || 0)
  const recommendCount = Number(activity.recommendCount || 0)
  const lines = [
    "当前没有检测到参与记录，可以删除。",
    "",
    "删除后活动会从公开活动列表、我的发布和活动管理中移除，分享链接也无法继续作为有效活动入口。",
    "这个操作不能恢复。"
  ]

  if (status === "published" || status === "enrolling" || status === "upcoming" || status === "ongoing") {
    lines.push("如果只是暂时不想让用户报名，建议优先使用“下架活动”。")
  }

  if (heatCount > 0 || recommendCount > 0) {
    lines.push(`这条活动已有热力/推荐痕迹：热力 ${heatCount}，推荐 ${recommendCount}。删除后这些公开展示价值会一起消失。`)
  }

  return lines.join("\n")
}

function getCurrentManageIdentity() {
  const forceVisitorMode = userStateService.isForceVisitorMode()
  const currentFcId = forceVisitorMode ? "" : safeText(wx.getStorageSync("fc_id"))

  return {
    currentFcId,
    currentOpenid: safeText(wx.getStorageSync("fc_openid")),
    currentMerchantId: safeText(
      wx.getStorageSync("pkgbase_current_merchant_id") ||
      wx.getStorageSync("fc_current_store_id") ||
      wx.getStorageSync("merchantId")
    ),
    currentMerchantFcId: safeText(
      wx.getStorageSync("pkgbase_current_merchant_fc_id") ||
      wx.getStorageSync("fc_merchant_id") ||
      wx.getStorageSync("merchantFcId")
    )
  }
}

function getActivityDeleteState(activity = {}) {
  const { currentFcId, currentOpenid, currentMerchantId, currentMerchantFcId } = getCurrentManageIdentity()
  const creatorFcId = safeText(activity.creatorFcId)
  const creatorOpenid = safeText(activity.creatorOpenid)
  const merchantFcId = safeText(activity.merchantFcId)
  const merchantId = safeText(activity.merchantId)
  const legacyFcId = safeText(activity.fc_id)
  const openid = safeText(activity.openid)

  return {
    canDeleteFromCloud: (
      (!!currentFcId && creatorFcId === currentFcId) ||
      (!!currentFcId && merchantFcId === currentFcId) ||
      (!!currentMerchantFcId && merchantFcId === currentMerchantFcId) ||
      (!!currentFcId && legacyFcId === currentFcId) ||
      (!!currentOpenid && creatorOpenid === currentOpenid) ||
      (!!currentOpenid && openid === currentOpenid) ||
      (!!currentMerchantId && merchantId === currentMerchantId)
    )
  }
}

function getActivityOwnerState(activity = {}) {
  const { currentFcId, currentOpenid, currentMerchantId, currentMerchantFcId } = getCurrentManageIdentity()
  const creatorFcId = safeText(activity.creatorFcId)
  const creatorOpenid = safeText(activity.creatorOpenid || activity.openid)
  const merchantFcId = safeText(activity.merchantFcId)
  const merchantId = safeText(activity.merchantId)
  const ownerMissing = !creatorOpenid && !creatorFcId && !merchantId && !merchantFcId

  return {
    ownerMissing,
    hasManagePermission: !ownerMissing && (
      (!!currentOpenid && creatorOpenid === currentOpenid) ||
      (!!currentFcId && creatorFcId === currentFcId) ||
      (!!currentMerchantId && merchantId === currentMerchantId) ||
      (!!currentFcId && merchantFcId === currentFcId) ||
      (!!currentMerchantFcId && merchantFcId === currentMerchantFcId)
    )
  }
}

function getActivityActionState(activity = {}, hasManagePermission = false) {
  const status = safeText(activity.status).toLowerCase()
  return {
    canEditActivity: hasManagePermission && EDITABLE_ACTIVITY_STATUSES.includes(status),
    canOfflineActivity: hasManagePermission && OFFLINE_ACTIVITY_STATUSES.includes(status)
  }
}

function showNoManagePermissionToast() {
  wx.showToast({
    title: "你没有这个活动的管理权限",
    icon: "none"
  })
}

function updateLocalOfflineActivityStatus(activityId, patch = {}) {
  return false
}

function hasLocalOfflineActivity(activityId) {
  return false
}

function removeLocalOfflineActivity(activityId) {
  return false
}

function normalizeFormFields(formData) {
  if (!formData || typeof formData !== "object" || Array.isArray(formData)) return []

  return Object.keys(formData).map(key => {
    const item = formData[key]
    if (item && typeof item === "object" && !Array.isArray(item)) {
      return {
        key,
        label: safeText(item.title || item.label || key),
        value: safeText(item.value)
      }
    }

    return {
      key,
      label: key,
      value: safeText(item)
    }
  }).filter(item => item.label || item.value)
}

function findFormFieldValue(formFields = [], keywords = []) {
  const matched = formFields.find(field => {
    const label = safeText(field && field.label)
    const key = safeText(field && field.key)
    return keywords.some(keyword => label.includes(keyword) || key.includes(keyword))
  })

  return safeText(matched && matched.value)
}

function normalizeOrder(record = {}) {
  const participationType = safeText(record.participationType)
  const payStatus = safeText(record.payStatus, "pending")
  const joinStatus = safeText(record.joinStatus, "pending")
  const orderStatus = safeText(record.orderStatus)
  const verifyStatus = safeText(record.verifyStatus, "pending")
  const registrationFields = normalizeFormFields(record.registrationInfo)
  const formFields = normalizeFormFields(record.formData)
  const profileFields = registrationFields.concat(formFields)
  const participantFcId = safeText(record.participantFcId, "未知用户")
  const participantName = safeText(
    record.participantNickname ||
    record.nickname ||
    record.nickName ||
    record.userName ||
    findFormFieldValue(profileFields, ["昵称", "姓名", "名字", "联系人"]),
    "参与者"
  )
  const participantContact = safeText(
    record.participantPhone ||
    record.phone ||
    record.contact ||
    record.contactPhone ||
    record.contactWechat ||
    findFormFieldValue(profileFields, ["联系方式", "联系电话", "手机", "电话", "微信", "微信号"])
  )
  const participantAvatar = safeText(
    record.participantAvatar ||
    record.participantAvatarUrl ||
    record.avatarUrl ||
    record.avatar_url ||
    record.userAvatar ||
    record.userAvatarUrl
  )
  const participantInitial = safeText(participantName.slice(0, 1), "参").toUpperCase()
  const participantAvatarColor = safeText(record.participantAvatarColor || record.avatarColor, getAvatarColor(participantName))

  return {
    id: safeText(record._id || record.id || record.orderId),
    cloudDocId: safeText(record._id),
    orderId: safeText(record.orderId),
    activityId: safeText(record.activityId),
    participantFcId,
    participantName,
    participantContact,
    participantAvatar,
    participantInitial,
    participantAvatarColor,
    participationType,
    participationTypeText: PARTICIPATION_TYPE_TEXT[participationType] || participationType || "参与",
    payStatus,
    payStatusText: PAY_STATUS_TEXT[payStatus] || payStatus || "待支付",
    orderStatus,
    joinStatus,
    joinStatusText: JOIN_STATUS_TEXT[joinStatus] || joinStatus || "待确认",
    verifyStatus,
    verifyStatusText: VERIFY_STATUS_TEXT[verifyStatus] || verifyStatus || "未核销",
    verifyCode: safeText(record.verifyCode || record.confirmCode || record.orderId, "------"),
    verifiedAtText: verifyStatus === "verified" || verifyStatus === "done" ? formatTime(record.verifiedAt) : "未核销",
    recommenderFcId: safeText(record.recommenderFcId),
    recommendRewardAmount: Number(record.recommendRewardAmount || 0),
    recommendRewardStatus: safeText(record.recommendRewardStatus),
    createdAtText: formatTime(record.createdAt),
    registrationFields,
    hasRegistrationFields: registrationFields.length > 0,
    formFields,
    hasFormFields: formFields.length > 0
  }
}

function buildStats(activity = {}, orders = []) {
  const participantCount = orders.length || (
    Number(activity.signupCount || 0) +
    Number(activity.relayCount || 0) +
    Number(activity.presaleCount || 0)
  )

  return {
    cumulativeStats: [
      { id: "heat", label: "热力值", value: Number(activity.heatCount || activity.favoriteCount || 0) },
      { id: "participants", label: "参与人数", value: participantCount },
      { id: "recommend", label: "推荐值", value: Number(activity.recommendCount || 0) }
    ],
    periodStats: [
      { id: "pendingPay", label: "待支付", value: orders.filter(item => item.payStatus === "pending" || item.orderStatus === "pending_payment").length },
      { id: "paid", label: "已支付", value: orders.filter(item => item.payStatus === "paid").length },
      { id: "pendingVerify", label: "待核销", value: orders.filter(item => item.verifyStatus === "pending").length },
      { id: "verified", label: "已核销", value: orders.filter(item => item.verifyStatus === "verified" || item.verifyStatus === "done").length }
    ]
  }
}

Page({
  data: {
    tabs: TAB_LIST,
    activeTab: "overview",
    activityId: "",
    activity: null,
    orders: [],
    cumulativeStats: buildStats({}, []).cumulativeStats,
    periodStats: buildStats({}, []).periodStats,
    loading: true,
    emptyText: "",
    verifyCodeInput: "",
    showVerificationTools: false,
    hasManagePermission: false,
    canEditActivity: false,
    canOfflineActivity: false,
    canDeleteActivity: false,
    canDeleteFromCloud: false,
    ownerMissing: false,
    permissionTipText: ""
  },

  getPrivateIdentity() {
    const fcId = safeText(wx.getStorageSync("fc_id"))
    const forceVisitorMode = userStateService.isForceVisitorMode()
    return {
      fcId,
      forceVisitorMode,
      canUseFcIdentity: !!fcId && !forceVisitorMode
    }
  },

  ensurePrivateIdentity(message) {
    const identity = this.getPrivateIdentity()
    if (identity.canUseFcIdentity) return true

    this.showPrivateIdentityGuide(message, identity)
    this.setData({
      loading: false,
      emptyText: "更多功能请先登录"
    })
    return false
  },

  showPrivateIdentityGuide(message, identity = this.getPrivateIdentity()) {
    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去登录",
      success: res => {
        if (!res.confirm) {
          wx.navigateBack()
          return
        }

        if (identity.forceVisitorMode && identity.fcId) {
          userStateService.clearForceVisitorMode()
        }

        wx.navigateTo({
          url: identity.forceVisitorMode && identity.fcId
            ? "/pages/register/register" : "/pages/register/register"
        })
      }
    })
  },

  onLoad(options = {}) {
    this.activityId = safeText(options.activityId)
    this.initialTab = safeText(options.tab)
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return
    this.refreshData()
  },

  async refreshData() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return

    this.setData({
      loading: true,
      emptyText: ""
    })

    if (!this.activityId) {
      wx.showToast({
        title: "活动不存在或已删除",
        icon: "none"
      })
      this.setData({
        activity: null,
        orders: [],
        cumulativeStats: buildStats({}, []).cumulativeStats,
        periodStats: buildStats({}, []).periodStats,
        loading: false,
        emptyText: "活动不存在或已删除",
        hasManagePermission: false,
        canEditActivity: false,
        canOfflineActivity: false,
        canDeleteActivity: false
      })
      return
    }

    const activityRecord = await this.loadActivity()
    if (!activityRecord) {
      removeLocalOfflineActivity(this.activityId)

      wx.showToast({
        title: "活动不存在或已删除",
        icon: "none"
      })
      this.setData({
        activity: null,
        orders: [],
        cumulativeStats: buildStats({}, []).cumulativeStats,
        periodStats: buildStats({}, []).periodStats,
        loading: false,
        emptyText: "活动不存在或已删除",
        hasManagePermission: false,
        canEditActivity: false,
        canOfflineActivity: false,
        canDeleteActivity: false
      })
      return
    }

    const activity = normalizeActivity(activityRecord)
    const ownerState = getActivityOwnerState(activity)
    const deleteState = getActivityDeleteState(activity)
    const actionState = getActivityActionState(activity, ownerState.hasManagePermission)
    const localActivityExists = hasLocalOfflineActivity(activity.activityId || this.activityId)
    const canDeleteActivity =
      ownerState.hasManagePermission ||
      deleteState.canDeleteFromCloud ||
      ownerState.ownerMissing ||
      localActivityExists
    const permissionTipText = ownerState.ownerMissing
      ? "旧活动缺少归属信息，编辑、上下架受限，但可以从我的发布中删除。"
      : (ownerState.hasManagePermission ? "" : "你没有这个活动的管理权限")
    const orders = ownerState.hasManagePermission
      ? await this.loadOrders(activity.activityId || this.activityId)
      : []
    const enrichedOrders = await this.enrichOrdersWithUserProfiles(orders)
    const normalizedOrders = enrichedOrders.map(normalizeOrder)
    const stats = buildStats(activity, normalizedOrders)
    const showVerificationTools = shouldShowVerificationTab(activity, normalizedOrders)

    this.setData({
      tabs: TAB_LIST,
      activity,
      activityId: activity.activityId || this.activityId,
      orders: normalizedOrders,
      cumulativeStats: stats.cumulativeStats,
      periodStats: stats.periodStats,
      loading: false,
      emptyText: "",
      showVerificationTools,
      hasManagePermission: ownerState.hasManagePermission,
      canEditActivity: actionState.canEditActivity,
      canOfflineActivity: actionState.canOfflineActivity,
      canDeleteActivity,
      canDeleteFromCloud: deleteState.canDeleteFromCloud,
      ownerMissing: ownerState.ownerMissing,
      permissionTipText,
      activeTab: ownerState.hasManagePermission
        ? (TAB_LIST.some(item => item.id === this.initialTab) ? this.initialTab : this.data.activeTab)
        : "overview"
    })
    this.initialTab = ""
  },

  async loadActivity() {
    if (!wx.cloud || typeof wx.cloud.database !== "function") {
      console.warn("活动管理页读取活动失败：wx.cloud.database 不可用")
      return null
    }

    const db = wx.cloud.database()

    try {
      const res = await db.collection(ACTIVITY_COLLECTION)
        .where({ activityId: this.activityId })
        .limit(1)
        .get()

      if (Array.isArray(res.data) && res.data.length) return res.data[0]
    } catch (error) {
      if (!isCollectionNotExists(error)) {
        console.warn("活动管理页按 activityId 读取活动失败：", error)
      }
    }

    try {
      const res = await db.collection(ACTIVITY_COLLECTION).doc(this.activityId).get()
      if (res.data && typeof res.data === "object" && safeText(res.data._id || res.data.activityId)) return res.data
    } catch (error) {
      if (!isCollectionNotExists(error)) {
        console.warn("活动管理页按 _id 读取活动失败：", error)
      }
    }

    return null
  },

  async loadOrders(activityId) {
    const safeActivityId = safeText(activityId)
    if (!safeActivityId || !wx.cloud || typeof wx.cloud.database !== "function") {
      console.warn("活动管理页读取订单失败：activityId 或 wx.cloud.database 不可用")
      return []
    }

    try {
      const db = wx.cloud.database()
      const res = await db.collection(ORDER_COLLECTION)
        .where({ activityId: safeActivityId })
        .orderBy("createdAt", "desc")
        .limit(100)
        .get()

      return Array.isArray(res.data) ? res.data : []
    } catch (error) {
      if (!isCollectionNotExists(error)) {
        console.warn("活动管理页读取订单失败：", error)
      }
      return []
    }
  },

  async enrichOrdersWithUserProfiles(orders = []) {
    if (!Array.isArray(orders) || !orders.length || !wx.cloud || typeof wx.cloud.database !== "function") {
      return orders
    }

    const ids = orders.map(item => safeText(item && item.participantFcId)).filter(Boolean)
    const uniqueIds = Array.from(new Set(ids))
    if (!uniqueIds.length) return orders

    try {
      const db = wx.cloud.database()
      const _ = db.command
      const res = await db.collection(USER_PROFILE_COLLECTION)
        .where({ fc_id: _.in(uniqueIds) })
        .limit(100)
        .get()
      const profiles = Array.isArray(res.data) ? res.data : []
      const profileMap = profiles.reduce((map, profile) => {
        const fcId = safeText(profile && (profile.fc_id || profile.fcId))
        if (fcId) map[fcId] = profile
        return map
      }, Object.create(null))

      return orders.map(order => {
        const profile = profileMap[safeText(order && order.participantFcId)]
        if (!profile) return order

        const profileNickname = safeText(profile.nickname || profile.nickName)
        const profileAvatar = getProfileAvatarUrl(profile)
        const profileAvatarKey = safeText(profile.avatarKey || profile.avatar_key || profile.avatar)
        const displayName = profileNickname || safeText(order.participantNickname || order.nickname)

        return Object.assign({}, order, {
          participantNickname: safeText(order.participantNickname || order.nickname) || profileNickname,
          participantAvatarKey: safeText(order.participantAvatarKey) || profileAvatarKey,
          participantAvatar: safeText(order.participantAvatar || order.participantAvatarUrl || order.avatarUrl) || profileAvatar,
          participantAvatarUrl: safeText(order.participantAvatarUrl || order.avatarUrl) || profileAvatar,
          participantAvatarColor: safeText(order.participantAvatarColor) || getAvatarColor(displayName),
          participantAvatarLetter: safeText(order.participantAvatarLetter) || safeText(displayName.charAt(0), "参")
        })
      })
    } catch (error) {
      if (!isCollectionNotExists(error)) {
        console.warn("活动管理页补充参与者头像失败：", error)
      }
      return orders
    }
  },

  switchTab(event) {
    const tab = safeText(event.currentTarget.dataset.tab)
    if (!tab || tab === this.data.activeTab) return

    if (tab !== "overview" && !this.data.hasManagePermission) {
      showNoManagePermissionToast()
      return
    }

    triggerLightHaptic()
    this.setData({ activeTab: tab })
  },

  ensureManagePermission() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return false
    if (this.data.hasManagePermission) return true
    showNoManagePermissionToast()
    return false
  },

  handleVerifyCodeInput(event) {
    this.setData({
      verifyCodeInput: String(event.detail.value || "")
    })
  },

  findOrderForVerifyToken(token = {}) {
    const activityId = safeText(token.activityId)
    const orderId = safeText(token.orderId)
    const verifyCode = safeText(token.verifyCode || token.raw)

    if (activityId && safeText(this.data.activity && this.data.activity.activityId) && activityId !== safeText(this.data.activity.activityId)) {
      return null
    }

    return this.data.orders.find(item =>
      (verifyCode && (
        safeText(item.verifyCode) === verifyCode ||
        safeText(item.orderId) === verifyCode ||
        safeText(item.orderId).slice(-8) === verifyCode ||
        safeText(item.orderId).slice(-6) === verifyCode
      )) ||
      (orderId && safeText(item.orderId) === orderId)
    ) || null
  },

  handleScancodeVerify() {
    if (!this.ensureManagePermission()) return

    if (!wx || typeof wx.scanCode !== "function") {
      wx.showToast({
        title: "当前环境不支持扫码",
        icon: "none"
      })
      return
    }

    triggerLightHaptic()
    wx.scanCode({
      onlyFromCamera: true,
      scanType: ["qrCode"],
      success: res => {
        const token = parseVerifyScanResult(res && res.result)
        const matchedOrder = this.findOrderForVerifyToken(token)

        if (!matchedOrder) {
          wx.showToast({
            title: "未找到该二维码",
            icon: "none"
          })
          return
        }

        if (matchedOrder.verifyStatus === "verified" || matchedOrder.verifyStatus === "done") {
          wx.showToast({
            title: "该订单已核销",
            icon: "none"
          })
          return
        }

        this.verifyOrder(matchedOrder)
      },
      fail: error => {
        if (safeText(error && error.errMsg).includes("cancel")) return
        wx.showToast({
          title: "扫码失败",
          icon: "none"
        })
      }
    })
  },

  handleManualVerify() {
    if (!this.ensureManagePermission()) return

    const verifyCode = safeText(this.data.verifyCodeInput)
    if (!verifyCode) {
      wx.showToast({
        title: "请输入备用核销码",
        icon: "none"
      })
      return
    }

    const matchedOrder = this.findOrderForVerifyToken({ verifyCode })

    if (!matchedOrder) {
      wx.showToast({
        title: "未找到核销码",
        icon: "none"
      })
      return
    }

    if (matchedOrder.verifyStatus === "verified" || matchedOrder.verifyStatus === "done") {
      wx.showToast({
        title: "该订单已核销",
        icon: "none"
      })
      return
    }

    triggerLightHaptic()
    this.verifyOrder(matchedOrder)
  },

  async verifyOrder(order = {}) {
    const docId = safeText(order.cloudDocId || order.id)
    if (!docId || !wx.cloud || typeof wx.cloud.database !== "function") {
      wx.showToast({
        title: "核销暂不可用",
        icon: "none"
      })
      return
    }

    wx.showLoading({
      title: "核销中...",
      mask: true
    })

    try {
      const now = new Date().toISOString()
      const patch = {
        confirmStatus: "done",
        verifyStatus: "verified",
        verifiedAt: now,
        confirmedAt: now,
        verifiedByMerchantFcId: safeText(wx.getStorageSync("fc_merchant_id") || wx.getStorageSync("merchantFcId") || wx.getStorageSync("fc_id")),
        verifiedByOpenid: safeText(wx.getStorageSync("fc_openid")),
        updatedAt: now
      }
      if (safeText(order.recommenderFcId) && Number(order.recommendRewardAmount || 0) > 0) {
        patch.recommendRewardStatus = "pending_settlement"
        patch.recommendVerifiedAt = now
      }
      const db = wx.cloud.database()
      await db.collection(ORDER_COLLECTION).doc(docId).update({
        data: patch
      })

      wx.hideLoading()
      wx.showToast({
        title: "核销完成",
        icon: "success"
      })

      this.setData({
        verifyCodeInput: ""
      })
      this.refreshData()
    } catch (error) {
      wx.hideLoading()
      console.error("核销线下活动订单失败：", error)
      wx.showToast({
        title: "核销失败，请稍后再试",
        icon: "none"
      })
    }
  },

  handleEditActivity() {
    if (!this.ensureManagePermission()) return

    if (!this.data.canEditActivity) {
      wx.showToast({
        title: "当前状态不可直接编辑",
        icon: "none"
      })
      return
    }

    const activity = this.data.activity || {}
    const activityId = safeText(activity.activityId || activity._id || this.data.activityId)
    if (!activityId) {
      wx.showToast({
        title: "活动暂不可编辑",
        icon: "none"
      })
      return
    }

    triggerLightHaptic()
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?mode=edit&activityId=${encodeURIComponent(activityId)}`
    })
  },

  handleOfflineActivity() {
    if (!this.ensureManagePermission()) return

    if (!this.data.canOfflineActivity) {
      wx.showToast({
        title: "当前状态不可下架",
        icon: "none"
      })
      return
    }

    const activity = this.data.activity || {}
    const activityId = safeText(activity.activityId || this.data.activityId)

    if (!activityId) {
      wx.showToast({
        title: "活动暂不可下架",
        icon: "none"
      })
      return
    }

    if (safeText(activity.status) === "offline") {
      wx.showToast({
        title: "活动已下架",
        icon: "none"
      })
      return
    }

    triggerLightHaptic()

    wx.showModal({
      title: "确认下架活动？",
      content: "下架后，活动将不再出现在 Radar 公开列表，但你仍可以在“我的发布”中查看和管理。",
      confirmText: "确认下架",
      confirmColor: "#E95A4F",
      cancelText: "取消",
      success: async res => {
        if (!res.confirm) return
        await this.offlineActivity(activity)
      }
    })
  },

  async offlineActivity(activity = {}) {
    if (!this.ensureManagePermission()) return

    const activityId = safeText(activity.activityId || this.data.activityId)
    const cloudDocId = safeText(activity.cloudDocId || activity.id)

    if (!activityId || !wx.cloud || typeof wx.cloud.database !== "function") {
      wx.showToast({
        title: "活动暂不可下架",
        icon: "none"
      })
      return
    }

    wx.showLoading({
      title: "下架中...",
      mask: true
    })

    try {
      const now = new Date().toISOString()
      const patch = {
        status: "offline",
        offlineAt: now,
        updatedAt: now
      }
      const db = wx.cloud.database()
      let updated = 0

      try {
        const res = await db.collection(ACTIVITY_COLLECTION)
          .where({ activityId })
          .update({ data: patch })
        updated = Number(res && res.stats && res.stats.updated || 0)
      } catch (error) {
        if (!isCollectionNotExists(error)) {
          console.warn("按 activityId 下架活动失败：", error)
        }
      }

      if (!updated && cloudDocId) {
        try {
          const res = await db.collection(ACTIVITY_COLLECTION)
            .doc(cloudDocId)
            .update({ data: patch })
          updated = Number(res && res.stats && res.stats.updated || 0)
        } catch (error) {
          if (!isCollectionNotExists(error)) {
            console.warn("按 _id 下架活动失败：", error)
          }
        }
      }

      if (!updated) {
        wx.hideLoading()
        wx.showToast({
          title: "活动不存在或已下架",
          icon: "none"
        })
        return
      }

      updateLocalOfflineActivityStatus(activityId, patch)

      this.setData({
        activity: Object.assign({}, activity, patch, {
          statusText: ACTIVITY_STATUS_TEXT.offline
        })
      })

      wx.hideLoading()
      wx.showToast({
        title: "活动已下架",
        icon: "success"
      })
    } catch (error) {
      wx.hideLoading()
      console.warn("下架活动失败：", error)
      wx.showToast({
        title: "下架失败，请稍后再试",
        icon: "none"
      })
    }
  },

  handleShareActivity() {
    triggerLightHaptic()
    wx.showToast({
      title: "分享活动即将开放",
      icon: "none"
    })
  },

  handleRelistActivity() {
    if (!this.ensureManagePermission()) return

    const activityId = safeText(this.data.activity && this.data.activity.activityId)
    if (!activityId) {
      wx.showToast({
        title: "活动暂不可再次上架",
        icon: "none"
      })
      return
    }

    triggerLightHaptic()
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?relistFrom=${activityId}`
    })
  },

  async handleDeleteActivity() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return

    const activity = this.data.activity || {}
    const activityId = safeText(activity.activityId || this.data.activityId)
    if (!activityId) {
      wx.showToast({
        title: "活动暂不可删除",
        icon: "none"
      })
      return
    }

    if (!this.data.canDeleteActivity) {
      showNoManagePermissionToast()
      return
    }

    triggerLightHaptic()

    if (!this.data.hasManagePermission && !this.data.canDeleteFromCloud) {
      wx.showModal({
        title: "移除旧活动",
        content: "这个活动缺少完整管理归属，将先从你的“我的发布”中移除，不影响其他用户已产生的参与记录。",
        confirmText: "移除",
        confirmColor: "#E95A4F",
        cancelText: "取消",
        success: async res => {
          if (!res.confirm) return
          await this.removeLegacyActivity(activity)
        }
      })
      return
    }

    if (getActivityParticipantCount(activity, this.data.orders) > 0) {
      showDeleteBlockedModal(activity, this.data.orders)
      return
    }

    const latestOrders = await this.loadOrders(activityId)
    if (getActivityParticipantCount(activity, latestOrders) > 0) {
      this.setData({
        orders: latestOrders.map(normalizeOrder)
      })
      showDeleteBlockedModal(activity, latestOrders.map(normalizeOrder))
      return
    }

    wx.showModal({
      title: "永久删除活动",
      content: buildPublishedDeleteConfirmContent(activity),
      confirmText: "删除",
      confirmColor: "#E95A4F",
      cancelText: "取消",
      success: async res => {
        if (!res.confirm) return
        await this.deleteActivity(activity)
      }
    })
  },

  async removeLegacyActivity(activity = {}) {
    const activityId = safeText(activity.activityId || this.data.activityId)
    if (!activityId) {
      wx.showToast({
        title: "活动暂不可删除",
        icon: "none"
      })
      return
    }

    const removedLocal = removeLocalOfflineActivity(activityId)

    wx.showToast({
      title: removedLocal ? "活动已移除" : "已从当前列表移除",
      icon: "success"
    })

    setTimeout(() => {
      wx.navigateBack()
    }, 600)
  },

  async deleteActivity(activity = {}) {
    if (!this.data.hasManagePermission && !this.data.canDeleteFromCloud) {
      showNoManagePermissionToast()
      return
    }

    const activityId = safeText(activity.activityId || this.data.activityId)
    const cloudDocId = safeText(activity.cloudDocId || activity.id)

    if (!activityId || !wx.cloud || typeof wx.cloud.database !== "function") {
      wx.showToast({
        title: "活动暂不可删除",
        icon: "none"
      })
      return
    }

    wx.showLoading({
      title: "删除中...",
      mask: true
    })

    try {
      const latestOrders = await this.loadOrders(activityId)
      if (getActivityParticipantCount(activity, latestOrders) > 0) {
        wx.hideLoading()
        const normalizedOrders = latestOrders.map(normalizeOrder)
        this.setData({
          orders: normalizedOrders
        })
        showDeleteBlockedModal(activity, normalizedOrders)
        return
      }

      const db = wx.cloud.database()
      let removed = 0

      try {
        const res = await db.collection(ACTIVITY_COLLECTION)
          .where({ activityId })
          .remove()
        removed = Number(res && res.stats && res.stats.removed || 0)
      } catch (error) {
        if (!isCollectionNotExists(error)) {
          console.warn("按 activityId 删除活动失败：", error)
        }
      }

      if (!removed && cloudDocId) {
        try {
          const res = await db.collection(ACTIVITY_COLLECTION)
            .doc(cloudDocId)
            .remove()
          removed = Number(res && res.stats && res.stats.removed || 0)
        } catch (error) {
          if (!isCollectionNotExists(error)) {
            console.warn("按 _id 删除活动失败：", error)
          }
        }
      }

      if (!removed) {
        wx.hideLoading()
        wx.showToast({
          title: "活动不存在或已删除",
          icon: "none"
        })
        return
      }

      removeLocalOfflineActivity(activityId)

      wx.hideLoading()
      wx.showToast({
        title: "活动已删除",
        icon: "success"
      })

      setTimeout(() => {
        wx.navigateBack()
      }, 600)
    } catch (error) {
      wx.hideLoading()
      console.warn("删除活动失败：", error)
      wx.showToast({
        title: "删除失败，请稍后再试",
        icon: "none"
      })
    }
  }
})
