Page({
  onLoad() {
    this.bridgeUrl = "/pkg/base/gold_exchange/gold_exchange"
  },

  onReady() {
    const url = this.bridgeUrl || "/pkg/base/gold_exchange/gold_exchange"

    wx.redirectTo({
      url,
      fail: () => {
        wx.reLaunch({
          url
        })
      }
    })
  }
})
