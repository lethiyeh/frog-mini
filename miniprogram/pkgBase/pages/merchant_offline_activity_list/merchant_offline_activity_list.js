const radarActivitySpec = require("../../../shared/services/radar_activity_spec")
const offlineActivityService = require("../../services/offline_activity_service")
const merchantCloudService = require("../../services/merchant-cloud-service")
const userStateService = require("../../../shared/services/user-state-service")

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function parseDate(value) {
  if (!value) return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}

function resolveStatus(record = {}) {
  const endDate = parseDate(record.endAt || record.endTime)
  if (String(record.status || "").trim() === "ended") return "ended"
  if (endDate && endDate.getTime() <= Date.now()) return "ended"
  return "ongoing"
}

function buildSceneByJoinMode(joinMode) {
  return joinMode === "relay_signup" ? "relay" : "free"
}

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: !!fcId && !forceVisitorMode
  }
}

Page({
  data: {
    currentTab: "ongoing",
    ongoingActivities: [],
    endedActivities: []
  },

  onShow() {
    this.ensureMerchantAccess().then(canAccess => {
      if (canAccess) this.refreshActivities()
    })
  },

  async ensureMerchantAccess() {
    const identity = getPrivateIdentity()
    if (!identity.canUseFcIdentity) {
      this.showIdentityGuide("更多功能请先登录", identity)
      this.setData({
        ongoingActivities: [],
        endedActivities: []
      })
      return false
    }

    const profile = await merchantCloudService.getMerchantProfile()
    if (profile) return true

    this.showMerchantRequiredGuide()
    this.setData({
      ongoingActivities: [],
      endedActivities: []
    })
    return false
  },

  showIdentityGuide(message, identity = getPrivateIdentity()) {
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
        if (identity.forceVisitorMode && identity.fcId) userStateService.clearForceVisitorMode()
        wx.navigateTo({
          url: identity.forceVisitorMode && identity.fcId
            ? "/pages/register/register" : "/pages/register/register"
        })
      }
    })
  },

  showMerchantRequiredGuide() {
    wx.showModal({
      title: "需要商户身份",
      content: "开通商户身份后，才能管理商户活动。",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去开通",
      success: res => {
        if (res.confirm) {
          wx.navigateTo({ url: "/pkgBase/pages/merchant_store_create/merchant_store_create" })
          return
        }
        wx.navigateBack()
      }
    })
  },

  async refreshActivities() {
    if (!await this.ensureMerchantAccess()) return

    const ongoingActivities = []
    const endedActivities = []
    let activityRecords = []

    try {
      activityRecords = await offlineActivityService.listOfflineActivitiesForCurrentMerchant()
    } catch (error) {
      console.error("读取云端线下活动列表失败：", error)
      wx.showToast({
        title: "云端活动读取失败",
        icon: "none"
      })
    }

    activityRecords
      .slice()
      .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
      .forEach(item => {
        const normalized = {
          id: item.id,
          scene: buildSceneByJoinMode(item.joinMode),
          title: String(item.title || "").trim() || "未命名活动",
          activityTypeText: radarActivitySpec.getRadarCategoryText(item.activityType),
          joinModeText: radarActivitySpec.getRadarJoinModeText(item.joinMode),
          timeText: radarActivitySpec.formatRadarActivityTime(item.startAt || item.startTime, item.endAt || item.endTime),
          endedTimeText: parseDate(item.endAt || item.endTime)
            ? radarActivitySpec.formatRadarActivityTime(item.endAt || item.endTime, item.endAt || item.endTime)
            : "未填写结束时间",
          statusText: radarActivitySpec.getRadarStatusText(item.status || "enrolling"),
          locationText: radarActivitySpec.buildRadarActivityLocation(item.venueName, item.district),
          summary: String(item.summary || "").trim()
        }

        if (resolveStatus(item) === "ended") {
          endedActivities.push(normalized)
        } else {
          ongoingActivities.push(normalized)
        }
      })

    this.setData({
      ongoingActivities,
      endedActivities
    })
  },

  handleCreateTap(event) {
    this.ensureMerchantAccess().then(canAccess => {
      if (!canAccess) return
      const scene = String(event.currentTarget.dataset.scene || "free")
      wx.navigateTo({
        url: `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?scene=${scene}`
      })
    })
  },

  handleTabTap(event) {
    const currentTab = String(event.currentTarget.dataset.tab || "ongoing")
    this.setData({ currentTab })
  },

  handleEditTap(event) {
    this.ensureMerchantAccess().then(canAccess => {
      if (!canAccess) return
      const id = String(event.currentTarget.dataset.id || "")
      if (!id) return

      wx.navigateTo({
        url: `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?id=${id}`
      })
    })
  },

  handleCloseTap(event) {
    this.ensureMerchantAccess().then(canAccess => {
      if (!canAccess) return
      this.closeActivity(event)
    })
  },

  closeActivity(event) {
    const id = String(event.currentTarget.dataset.id || "")
    if (!id) return

    wx.showModal({
      title: "结束活动",
      content: "结束后活动会进入“已结束”列表。",
      success: res => {
        if (!res.confirm) return

        offlineActivityService.updateOfflineActivity(id, {
            activityId: id,
            status: "ended",
            endAt: new Date().toISOString()
          })
          .then(() => {
            wx.showToast({
              title: "活动已结束",
              icon: "success"
            })
            this.refreshActivities()
          })
          .catch(error => {
            console.error("云端结束活动失败：", error)
            wx.showToast({
              title: "云端更新失败",
              icon: "none"
            })
          })
      }
    })
  },

  handleViewTap(event) {
    this.ensureMerchantAccess().then(canAccess => {
      if (!canAccess) return
      const id = String(event.currentTarget.dataset.id || "")
      if (!id) return

      wx.navigateTo({
        url: `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?id=${id}&readonly=1`
      })
    })
  },

  handleDuplicateTap(event) {
    this.ensureMerchantAccess().then(canAccess => {
      if (!canAccess) return
      const id = String(event.currentTarget.dataset.id || "")
      const scene = String(event.currentTarget.dataset.scene || "free")
      if (!id) return

      wx.navigateTo({
        url: `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?duplicateId=${id}&scene=${scene}`
      })
    })
  },

  handleRelaunchTap(event) {
    this.ensureMerchantAccess().then(canAccess => {
      if (!canAccess) return
      const id = String(event.currentTarget.dataset.id || "")
      const scene = String(event.currentTarget.dataset.scene || "free")
      if (!id) return

      wx.navigateTo({
        url: `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?relaunchId=${id}&scene=${scene}`
      })
    })
  },

  noop() {}
})
