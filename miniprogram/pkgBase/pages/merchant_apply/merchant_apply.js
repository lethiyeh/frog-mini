Page({
  handleStartTap() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_apply_form/merchant_apply_form"
    })
  },

  handleBackBase() {
    wx.switchTab({
      url: "/pages/base/base"
    })
  }
})
