Page({
  onLoad(options = {}) {
    const query = Object.keys(options || {}).reduce((list, key) => {
      const value = options[key]
      if (value === undefined || value === null || value === "") return list
      list.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
      return list
    }, [])
    this.bridgeUrl = `/pkgTask/pages/review_line/review_line${query.length ? `?${query.join("&")}` : ""}`
  },

  onReady() {
    const url = this.bridgeUrl || "/pkgTask/pages/review_line/review_line"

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
