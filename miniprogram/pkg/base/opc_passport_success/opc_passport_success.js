function normalizeText(value) {
  return String(value || "").trim()
}

Page({
  data: {
    fcId: "",
    nickname: "",
    joinDate: ""
  },

  onLoad(options = {}) {
    this.setData({
      fcId: normalizeText(options.fcId) || normalizeText(wx.getStorageSync("fc_id")),
      nickname: normalizeText(options.nickname) || normalizeText(wx.getStorageSync("fc_nickname")),
      joinDate: normalizeText(options.joinDate) || normalizeText(wx.getStorageSync("fc_join_date")) || "Pending"
    })
  },

  acceptPassport() {
    wx.redirectTo({
      url: "/pkg/base/hunter_center/hunter_center?scene=self",
      fail: () => {
        wx.switchTab({
          url: "/pages/base/base"
        })
      }
    })
  }
})
