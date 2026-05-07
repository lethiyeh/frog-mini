const radarStore = require("../../services/radar_mock_store")

Page({
  data: {
    joins: []
  },

  onLoad() {
    this.refreshJoins()
  },

  onShow() {
    this.refreshJoins()
  },

  refreshJoins() {
    this.setData({
      joins: radarStore.listMyJoins()
    })
  },

  handleDetailTap(event) {
    const id = String(event.currentTarget.dataset.id || "")
    if (!id) return

    wx.navigateTo({
      url: `/pkgRadar/pages/radar_activity_detail/radar_activity_detail?id=${id}`
    })
  }
})
