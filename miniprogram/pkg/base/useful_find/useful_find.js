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
    const url = `/pkgTreasure/pages/useful_find/useful_find${buildQuery(options)}`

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
