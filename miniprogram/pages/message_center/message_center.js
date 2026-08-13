const informationCenterService = require("../../shared/services/information-center-service")

Page({
  data: {
    loading: true,
    subjectType: "personal",
    subjectName: "个人身份",
    channels: []
  },

  onShow() {
    this.refreshCenter()
  },

  async refreshCenter() {
    this.setData({ loading: true })
    const snapshot = await informationCenterService.loadSnapshot()
    this.setData({ ...snapshot, loading: false })
  },

  openChannel(event) {
    const channel = String(event.currentTarget.dataset.channel || "").trim()
    if (!channel) return
    if (channel === "trade") {
      wx.navigateTo({
        url: "/pkg/base/goods_messages/goods_messages?from=information_center",
        fail: () => wx.showToast({ title: "商品消息暂时无法打开", icon: "none" })
      })
      return
    }
    wx.navigateTo({
      url: `${informationCenterService.CHANNEL_DETAIL_URL}?channel=${encodeURIComponent(channel)}`,
      fail: () => wx.showToast({ title: "暂时无法打开这类信息", icon: "none" })
    })
  }
})
