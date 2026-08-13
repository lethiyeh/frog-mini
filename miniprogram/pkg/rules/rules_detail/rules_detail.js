Page({
  openRule(e) {
    const key = e.currentTarget.dataset.key || ""

    if (!key) return

    wx.navigateTo({
      url: `/pkg/rules/rule_article/rule_article?key=${key}`
    })
  },

  openFaq() {
    wx.navigateTo({
      url: "/pkg/rules/rule_faq/rule_faq"
    })
  },

  goBack() {
    const pages = getCurrentPages()

    if (pages.length > 1) {
      wx.navigateBack({
        delta: 1
      })
    } else {
      wx.navigateTo({
        url: "/pkg/base/identity/identity"
      })
    }
  }
})
