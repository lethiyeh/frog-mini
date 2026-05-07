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
    const url = `/pkgTask/pages/review_line/review_line${buildQuery(options)}`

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
