const informationCenterService = require("../../shared/services/information-center-service")

Page({
  data: {
    loading: true,
    channelKey: "",
    channel: { name: "信息" },
    subjectName: "",
    subjectType: "personal",
    items: []
  },

  onLoad(options = {}) {
    this.setData({ channelKey: String(options.channel || "") })
  },

  onShow() {
    this.refreshChannel()
  },

  async refreshChannel() {
    this.setData({ loading: true })
    const snapshot = await informationCenterService.loadChannel(this.data.channelKey)
    const title = snapshot.channel && snapshot.channel.name ? snapshot.channel.name : "信息"
    wx.setNavigationBarTitle({ title })
    this.setData({ ...snapshot, loading: false })
  },

  handleItemTap(event) {
    const route = String(event.currentTarget.dataset.route || "").trim()
    if (!route) return
    wx.navigateTo({
      url: route,
      fail: () => wx.showToast({ title: "暂时无法处理这条信息", icon: "none" })
    })
  }
})
