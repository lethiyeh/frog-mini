const merchantCloudService = require("../../services/merchant-cloud-service")

const STATUS_TEXT = {
  empty: {
    title: "暂未找到经营主体身份",
    desc: "请先返回经营主体入驻入口，提交主体资料。"
  },
  active: {
    title: "经营主体身份已创建",
    desc: "ENT-ID 已生成，当前微信身份已记录为企业操作人。"
  }
}

Page({
  data: {
    status: "empty",
    statusTitle: STATUS_TEXT.empty.title,
    statusDesc: STATUS_TEXT.empty.desc,
    entId: ""
  },

  onLoad() {
    this.refreshStatus()
  },

  onShow() {
    this.refreshStatus()
  },

  async refreshStatus() {
    const entity = await merchantCloudService.getLatestMerchantEntity()
    this.syncStatus(entity)
  },

  syncStatus(entity) {
    const safeStatus = entity && STATUS_TEXT[entity.status] ? entity.status : "empty"
    const current = STATUS_TEXT[safeStatus]

    this.setData({
      status: safeStatus,
      statusTitle: current.title,
      statusDesc: current.desc,
      entId: entity && entity.entId ? entity.entId : ""
    })
  },

  handleBackBase() {
    wx.switchTab({
      url: "/pages/base/base"
    })
  },

  handleGoQualification() {
    if (!this.data.entId) {
      wx.showToast({
        title: "请先创建经营主体身份",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: "/pkgBase/pages/merchant_apply_form/merchant_apply_form"
    })
  },

  noop() {}
})
