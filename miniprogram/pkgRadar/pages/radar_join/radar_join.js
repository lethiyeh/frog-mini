const radarStore = require("../../services/radar_mock_store")
const userStateService = require("../../../shared/services/user-state-service")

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

function getActivityActionIdentityState() {
  const fcId = safeText(wx.getStorageSync("fc_id"))
  const forceVisitorMode = userStateService.isForceVisitorMode()

  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: !!fcId && !forceVisitorMode
  }
}

function parseActivityStartTime(activity = {}) {
  const directStart = safeText(activity.startAt || activity.startTime)
  if (directStart) {
    const directValue = new Date(directStart).getTime()
    if (Number.isFinite(directValue)) return directValue
  }

  const startDate = safeText(activity.startDate)
  const startTime = safeText(activity.startTimeValue || activity.startTime)
  if (!startDate || !startTime) return NaN

  const value = new Date(`${startDate}T${startTime}:00+08:00`).getTime()
  return Number.isFinite(value) ? value : NaN
}

function formatTime(activity = {}) {
  const directTime = safeText(activity.timeText || activity.time || activity.activityTime)
  if (directTime) return directTime

  const startDate = safeText(activity.startDate)
  const startTime = safeText(activity.startTime)
  const endDate = safeText(activity.endDate)
  const endTime = safeText(activity.endTime)

  if (startDate && startTime && endDate && endTime) {
    return startDate === endDate
      ? `${startDate} ${startTime}-${endTime}`
      : `${startDate} ${startTime} - ${endDate} ${endTime}`
  }

  if (startDate && startTime) return `${startDate} ${startTime}`
  return "时间待确认"
}

function getRegisterState(activity = {}) {
  if (!activity) {
    return {
      text: "不可参加",
      disabled: true,
      reason: "活动不可用"
    }
  }

  if (activity.joined) {
    return {
      text: "已报名",
      disabled: true,
      reason: "你已报名该活动"
    }
  }

  const status = safeText(activity.status).toLowerCase()
  if (status === "full") {
    return {
      text: "已满员",
      disabled: true,
      reason: "活动名额已满"
    }
  }

  if (status === "ended" || status === "ongoing") {
    return {
      text: "已结束",
      disabled: true,
      reason: "活动已结束"
    }
  }

  const startValue = parseActivityStartTime(activity)
  if (Number.isFinite(startValue) && Date.now() >= startValue) {
    return {
      text: "已结束",
      disabled: true,
      reason: "活动已开始，不能再报名"
    }
  }

  const capacity = Number(activity.capacity || activity.capacityLimit || 0)
  const joinedCount = Number(activity.joinedCount || 0)
  if (capacity > 0 && joinedCount >= capacity) {
    return {
      text: "已满员",
      disabled: true,
      reason: "活动名额已满"
    }
  }

  return {
    text: "提交报名",
    disabled: false,
    reason: ""
  }
}

function buildActivityView(activity = {}) {
  const coverImage = safeText(activity.coverImage || activity.cover || activity.poster || activity.banner)
  const registerState = getRegisterState(activity)

  return {
    title: safeText(activity.title || activity.name || activity.activityTitle, "未命名活动"),
    timeText: formatTime(activity),
    coverImage,
    coverText: safeText(activity.title || activity.name || activity.activityTitle, "活动").slice(0, 2),
    submitText: registerState.text,
    submitDisabled: registerState.disabled,
    submitDisabledReason: registerState.reason
  }
}

Page({
  data: {
    activity: null,
    activityView: null,
    count: 1,
    contact: "",
    phone: "",
    remark: "",
    errorText: ""
  },

  async onLoad(options = {}) {
    const activityId = String(options.id || "")
    const activity = typeof radarStore.getActivityDetailAsync === "function"
      ? await radarStore.getActivityDetailAsync(activityId)
      : radarStore.getActivityDetail(activityId)

    this.setData({
      activity,
      activityView: activity ? buildActivityView(activity) : null
    })
  },

  handleBackTap() {
    triggerLightHaptic()

    wx.navigateBack({
      fail: () => {
        const activityId = this.data.activity && this.data.activity.id
        wx.redirectTo({
          url: activityId
            ? `/pkgRadar/pages/radar_activity_detail/radar_activity_detail?id=${activityId}`
            : "/pkgRadar/pages/radar_home/radar_home"
        })
      }
    })
  },

  handleCountInput(event) {
    const count = Math.max(1, Number(event.detail.value || 1))
    this.setData({ count, errorText: "" })
  },

  handleContactInput(event) {
    this.setData({
      contact: String(event.detail.value || "").slice(0, 20),
      errorText: ""
    })
  },

  handlePhoneInput(event) {
    this.setData({
      phone: String(event.detail.value || "").slice(0, 32),
      errorText: ""
    })
  },

  handleRemarkInput(event) {
    this.setData({
      remark: String(event.detail.value || "").slice(0, 80)
    })
  },

  ensureFcIdentityForActivityAction() {
    const identity = getActivityActionIdentityState()
    if (identity.canUseFcIdentity) return true

    this.showFcIdentityGuide(identity)
    return false
  },

  showFcIdentityGuide(identity = getActivityActionIdentityState()) {
    userStateService.showRegisterGuide({
      content: ""
    })
  },

  submitJoin() {
    const activity = this.data.activity
    const activityView = this.data.activityView || {}
    triggerLightHaptic()

    if (!this.ensureFcIdentityForActivityAction()) return

    if (!activity) {
      this.setData({ errorText: "活动不存在或暂不可用" })
      return
    }

    if (activityView.submitDisabled) {
      this.setData({ errorText: activityView.submitDisabledReason || "当前活动暂不可参加" })
      return
    }

    if (!this.data.count || Number(this.data.count) < 1) {
      this.setData({ errorText: "请填写参与人数" })
      return
    }

    if (!this.data.contact.trim()) {
      this.setData({ errorText: "请填写姓名" })
      return
    }

    if (!this.data.phone.trim()) {
      this.setData({ errorText: "请填写手机 / 微信" })
      return
    }

    const result = radarStore.joinActivity(activity.id, {
      count: this.data.count,
      contact: this.data.contact,
      phone: this.data.phone,
      remark: this.data.remark
    })

    if (!result.ok && activity.recordSource !== "cloud_offline_activity") {
      this.setData({ errorText: result.message || "报名失败" })
      return
    }

    wx.showToast({
      title: "报名成功",
      icon: "success"
    })

    setTimeout(() => {
      wx.redirectTo({
        url: `/pkgRadar/pages/radar_activity_detail/radar_activity_detail?id=${activity.id}`
      })
    }, 500)
  }
})
