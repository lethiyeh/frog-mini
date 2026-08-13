const offlineActivityService = require("../../services/offline_activity_service")
const userStateService = require("../../../shared/services/user-state-service")

function safeText(value, fallback = "") {
  const text = String(value || "").trim()
  return text || fallback
}

function normalizeNumber(value, fallback = 0) {
  const numberValue = Number(value)
  if (!Number.isFinite(numberValue) || numberValue < 0) return fallback
  return Math.floor(numberValue)
}

Page({
  data: {
    loading: false,
    activityList: [],
    expandedId: ""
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
      activityList: []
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

  onLoad() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return
    this.loadHistory()
  },

  onShow() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return
    this.loadHistory()
  },

  formatDate(value) {
    if (!value) return "未记录"
    const date = new Date(value)
    if (!Number.isFinite(date.getTime())) return String(value).slice(0, 16) || "未记录"

    const year = date.getFullYear()
    const month = `${date.getMonth() + 1}`.padStart(2, "0")
    const day = `${date.getDate()}`.padStart(2, "0")
    const hour = `${date.getHours()}`.padStart(2, "0")
    const minute = `${date.getMinutes()}`.padStart(2, "0")
    return `${year}-${month}-${day} ${hour}:${minute}`
  },

  formatDeleteReason(value) {
    const reason = safeText(value)
    if (reason === "merchant_delete") return "商家删除"
    return reason || "未记录"
  },

  formatStatus(value) {
    const status = safeText(value)
    const map = {
      published: "上架中",
      enrolling: "报名中",
      ongoing: "进行中",
      draft: "草稿",
      offline: "已下架",
      closed: "已下架",
      offsale: "已下架",
      pending_review: "审核中",
      review_failed: "审核未通过",
      ended: "已结束",
      archived: "已结束"
    }
    return map[status] || status || "未记录"
  },

  formatTimeText(item = {}) {
    const start = safeText(item.startAt || item.start_at || item.startTime || item.start_time)
    const end = safeText(item.endAt || item.end_at || item.endTime || item.end_time)
    if (start && end) return `${start} - ${end}`
    return safeText(item.timeText || item.activityTime || item.dateText, "时间待确认")
  },

  formatValue(value) {
    const text = safeText(value)
    return text || "暂无"
  },

  buildHistoryItem(item = {}) {
    const id = safeText(item.activityId || item.id || item._id)
    return Object.assign({}, item, {
      id,
      activityId: id,
      title: safeText(item.title || item.name || item.activityTitle, "未命名活动"),
      timeText: this.formatTimeText(item),
      locationText: safeText(item.location || item.address || item.place || item.venueName, "地点待确认"),
      deletedAtText: this.formatDate(item.deletedAt || item.deleted_at || item.updatedAt),
      deleteReasonText: this.formatDeleteReason(item.deleteReason || item.delete_reason),
      originalStatusText: this.formatStatus(item.originalStatus || item.original_status || item.status),
      participantCountText: this.formatValue(item.participantCount || item.participationCount || item.joinedCount || item.signupCount),
      verifiedCountText: this.formatValue(item.verifiedCount || item.verified_count),
      recommendCountText: this.formatValue(item.recommendCount || item.recommend_count),
      coverImage: safeText(item.coverImage || item.cardCoverImage || item.poster || item.squareImage),
      fallbackLabel: safeText(item.title || item.name || item.activityTitle, "史").slice(0, 1) || "史",
      participantCount: normalizeNumber(item.participantCount || item.participationCount || item.joinedCount || item.signupCount),
      verifiedCount: normalizeNumber(item.verifiedCount || item.verified_count),
      recommendCount: normalizeNumber(item.recommendCount || item.recommend_count)
    })
  },

  async loadHistory() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return

    this.setData({ loading: true })

    try {
      const list = await offlineActivityService.getDeletedOfflineActivityList()
      this.setData({
        activityList: list.map(item => this.buildHistoryItem(item))
      })
    } catch (error) {
      console.error("读取活动历史记录失败：", error)
      wx.showToast({ title: "读取失败，请重试", icon: "none" })
    } finally {
      this.setData({ loading: false })
    }
  },

  handleToggleRecord(event) {
    const activityId = safeText(event.currentTarget.dataset.id)
    this.setData({
      expandedId: this.data.expandedId === activityId ? "" : activityId
    })
  }
})
