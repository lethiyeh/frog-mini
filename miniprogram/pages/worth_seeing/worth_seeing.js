function buildQuery(options = {}) {
  const query = Object.keys(options || {}).reduce((list, key) => {
    const value = options[key]
    if (value === undefined || value === null || value === "") return list
    list.push(`${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    return list
  }, [])

  return query.length ? `?${query.join("&")}` : ""
}

Page({
  onLoad(options = {}) {
    this.bridgeUrl = `/pkgTreasure/pages/worth_seeing/worth_seeing${buildQuery(options)}`
  },

  onReady() {
    const url = this.bridgeUrl || "/pkgTreasure/pages/worth_seeing/worth_seeing"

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
