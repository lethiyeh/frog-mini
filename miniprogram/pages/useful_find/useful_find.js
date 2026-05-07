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
    this.bridgeUrl = `/pkgTreasure/pages/useful_find/useful_find${buildQuery(options)}`
  },

  onReady() {
    const url = this.bridgeUrl || "/pkgTreasure/pages/useful_find/useful_find"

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
