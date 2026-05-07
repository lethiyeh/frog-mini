const radarActivitySpec = require("../../../shared/services/radar_activity_spec")
const offlineActivityService = require("../../services/offline_activity_service")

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

Page({
  data: {
    currentTab: "ongoing",
    ongoingActivities: [],
    endedActivities: []
  },

  onShow() {
    this.refreshActivities()
  },

  async refreshActivities() {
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
    const scene = String(event.currentTarget.dataset.scene || "free")
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?scene=${scene}`
    })
  },

  handleTabTap(event) {
    const currentTab = String(event.currentTarget.dataset.tab || "ongoing")
    this.setData({ currentTab })
  },

  handleEditTap(event) {
    const id = String(event.currentTarget.dataset.id || "")
    if (!id) return

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?id=${id}`
    })
  },

  handleCloseTap(event) {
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
    const id = String(event.currentTarget.dataset.id || "")
    if (!id) return

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?id=${id}&readonly=1`
    })
  },

  handleDuplicateTap(event) {
    const id = String(event.currentTarget.dataset.id || "")
    const scene = String(event.currentTarget.dataset.scene || "free")
    if (!id) return

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?duplicateId=${id}&scene=${scene}`
    })
  },

  handleRelaunchTap(event) {
    const id = String(event.currentTarget.dataset.id || "")
    const scene = String(event.currentTarget.dataset.scene || "free")
    if (!id) return

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish?relaunchId=${id}&scene=${scene}`
    })
  }
})
