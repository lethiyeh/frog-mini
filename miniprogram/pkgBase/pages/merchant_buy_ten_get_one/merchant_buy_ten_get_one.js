const salesGuideService = require("../../services/merchant-sales-guide-service")
const merchantAccessGuard = require("../../services/merchant-access-guard")

Page({
  data: {
    loading: false,
    hasStoreContext: true,
    storeName: "当前会员店",
    couponValidDays: 30,
    goodsList: []
  },

  async onLoad() {
    if (!(await this.ensureMerchantAccess())) return
    await this.loadPageData()
  },

  async onShow() {
    if (!(await this.ensureMerchantAccess({ silent: true }))) return
    await this.loadPageData()
  },

  ensureMerchantAccess(options = {}) {
    return merchantAccessGuard.ensureMerchantAccess(this, Object.assign({
      identityMessage: "更多功能请先登录",
      merchantMessage: "开通商户身份后，才能配置买十送一。"
    }, options))
  },

  async loadPageData() {
    this.setData({ loading: true })

    try {
      const data = await salesGuideService.getBuyNPageData()
      this.setData({
        hasStoreContext: data.hasStoreContext,
        storeName: data.storeName,
        couponValidDays: data.couponValidDays || salesGuideService.BUY_N_COUPON_VALID_DAYS,
        goodsList: data.goodsList || []
      })
    } catch (error) {
      console.error("读取买N送1配置失败：", error)
      wx.showToast({ title: "读取失败", icon: "none" })
    } finally {
      this.setData({ loading: false })
    }
  },

  handleEnabledChange(e) {
    const index = Number(e.currentTarget.dataset.index)
    this.setData({
      [`goodsList[${index}].enabledChecked`]: e.detail.value
    })
  },

  handleThresholdInput(e) {
    const index = Number(e.currentTarget.dataset.index)
    this.setData({
      [`goodsList[${index}].thresholdInput`]: e.detail.value
    })
  },

  async handleSave(e) {
    if (!(await this.ensureMerchantAccess())) return
    const index = Number(e.currentTarget.dataset.index)
    const goods = this.data.goodsList[index]
    if (!goods) return

    const result = await salesGuideService.saveBuyNConfig(goods.id, {
      enabled: goods.enabledChecked,
      threshold: goods.thresholdInput
    })

    if (!result.ok) {
      wx.showToast({ title: result.message || "保存失败", icon: "none" })
      return
    }

    wx.showToast({ title: "已保存", icon: "success" })
    await this.loadPageData()
  },

  handleGoStoreList() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_store_list/merchant_store_list"
    })
  },

  handleBackGuide() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_sales_guide/merchant_sales_guide"
    })
  }
})
