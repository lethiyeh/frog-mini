Page({
  onLoad(options = {}) {
    const query = []
    const fromAccount = String(options.fromAccount || "").trim()

    if (fromAccount) {
      query.push(`fromAccount=${encodeURIComponent(fromAccount)}`)
    }

    this.bridgeUrl = `/pkg/base/register/register${query.length ? `?${query.join("&")}` : ""}`
  },

  onReady() {
    const url = this.bridgeUrl || "/pkg/base/register/register"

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
