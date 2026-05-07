Page({
  onLoad() {
    this.bridgeUrl = "/pkg/base/account/account"
  },

  onReady() {
    const url = this.bridgeUrl || "/pkg/base/account/account"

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
