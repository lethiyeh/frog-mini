const merchantCloudService = require("../../services/merchant-cloud-service")

const STATUS_TEXT = {
  pending: {
    title: "申请审核中",
    desc: "你的入驻申请已提交，审核结果会以云端记录为准。"
  },
  approved: {
    title: "申请已通过",
    desc: "申请已通过，可以进入新商家后台首页。"
  },
  rejected: {
    title: "申请已驳回",
    desc: "申请已驳回，可以返回申请入口重新整理资料。"
  }
}

Page({
  data: {
    status: "pending",
    statusTitle: STATUS_TEXT.pending.title,
    statusDesc: STATUS_TEXT.pending.desc
  },

  onLoad() {
    this.refreshStatus()
  },

  onShow() {
    this.refreshStatus()
  },

  async refreshStatus() {
    const application = await merchantCloudService.getLatestMerchantApplication()
    this.syncStatus(application && application.status)
  },

  syncStatus(status) {
    const safeStatus = STATUS_TEXT[status] ? status : "pending"
    const current = STATUS_TEXT[safeStatus]

    this.setData({
      status: safeStatus,
      statusTitle: current.title,
      statusDesc: current.desc
    })
  },

  handleBackBase() {
    wx.switchTab({
      url: "/pages/base/base"
    })
  },

  handleGoHome() {
    if (this.data.status === "approved") {
      wx.navigateTo({
        url: "/pkgBase/pages/merchant_home/merchant_home"
      })
      return
    }

    wx.showToast({
      title: "当前状态还不能进入后台",
      icon: "none"
    })
  },

  noop() {}
})
