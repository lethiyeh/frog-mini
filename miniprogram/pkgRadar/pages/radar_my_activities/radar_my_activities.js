const ORDER_COLLECTION = "fc_offline_activity_orders"
const ACTIVITY_COLLECTION = "fc_offline_activities"
const qrCode = require("../../../shared/utils/simple_qr")

const TAB_LIST = [
  { id: "joined", text: "我的活动" },
  { id: "published", text: "我的发布" }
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
  const payStatus = safeText(record.payStatus, "pending")
  const joinStatus = safeText(record.joinStatus, "pending")
  const verifyStatus = safeText(record.verifyStatus, "pending")
  const reviewStatus = safeText(record.reviewStatus, "pending")
  const confirmDisplay = buildConfirmDisplay(record, participationType, payStatus)
  const refundDisplay = buildRefundDisplay(record, payStatus, confirmDisplay)

  return {
    id: safeText(record._id || record.id || record.orderId),
    orderId: safeText(record.orderId),
    activityId: safeText(record.activityId),
    activityTitle: safeText(record.activityTitle, "未命名活动"),
    participationType,
    participationTypeText: PARTICIPATION_TYPE_TEXT[participationType] || participationType || "参与",
    amountText: formatMoney(record),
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
    verifyQrPayload: buildVerifyQrPayload(record)
  }
}

function normalizePublishedActivity(record = {}) {
  const participationType = safeText(record.participationType)
  const title = safeText(record.title || record.name || record.activityTitle, "未命名活动")
  const status = safeText(record.status, "published").toLowerCase()
  const isDraft = status === "draft" || safeText(record.source) === "merchant_draft"

  return {
    id: safeText(record._id || record.id || record.activityId),
    activityId: safeText(record.activityId || record.id || record._id),
    title,
    timeText: formatActivityTime(record),
    location: safeText(record.location || record.address || record.place || record.venueName, "地点待确认"),
    status: PUBLISHED_ACTIVITY_STATUS_TEXT[status] || status,
    statusType: isDraft ? "draft" : status,
    isDraft,
    participationTypeText: PARTICIPATION_TYPE_TEXT[participationType] || participationType || "喜欢",
    priceText: formatMoney(record),
    actionText: isDraft ? "编辑上架" : "管理"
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
    loadingJoined: true,
    loadingPublished: true,
    joinedOrders: [],
    publishedActivities: [],
    verifyPanelVisible: false,
    activeVerifyOrder: null
  },

  onLoad() {
    this.hasLoadedOnce = true
    this.refreshData()
  },

  onShow() {
    if (this.hasLoadedOnce) {
      this.hasLoadedOnce = false
      return
    }

    this.refreshData()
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

  async loadJoinedOrders() {
    this.setData({ loadingJoined: true })

    try {
      const fcId = safeText(wx.getStorageSync("fc_id"))
      if (!fcId || !wx.cloud || typeof wx.cloud.database !== "function") {
        this.setData({ joinedOrders: [], loadingJoined: false })
        return
      }

      const db = wx.cloud.database()
      const res = await db.collection(ORDER_COLLECTION)
        .where({ participantFcId: fcId })
        .orderBy("createdAt", "desc")
        .limit(100)
        .get()

      const list = Array.isArray(res.data) ? res.data : []
      this.setData({
        joinedOrders: list.filter(item => safeText(item && item.orderDeletedAt) === "").map(normalizeOrder),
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

    const fcId = safeText(wx.getStorageSync("fc_id"))
    const openid = safeText(wx.getStorageSync("fc_openid"))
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

    this.setData({
      publishedActivities: finalList.map(normalizePublishedActivity),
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
    const modalResult = await new Promise(resolve => {
      wx.showModal({
        title: isPaid ? "谨慎删除订单" : "删除订单",
        content: isPaid
          ? "这笔订单已支付，删除可能影响核销码、退款申请和后续处理。确认后仅从你的列表隐藏，请谨慎操作。"
          : "这笔订单还未支付，删除后将从我的活动里移除。",
        confirmText: isPaid ? "确认删除" : "删除",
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
    wx.navigateTo({
      url: isDraft
        ? `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?mode=draft&activityId=${activityId}`
        : `/pkgRadar/pages/radar_activity_manage/radar_activity_manage?activityId=${activityId}`
    })
  }
})
