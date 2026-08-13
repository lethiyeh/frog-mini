const salesGuideService = require("../../services/merchant-sales-guide-service")
const merchantAccessGuard = require("../../services/merchant-access-guard")

Page({
  data: {
    loading: false,
    hasStoreContext: true,
    storeName: "当前会员店",
    activeCount: 0,
    limit: 3,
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
      merchantMessage: "开通商户身份后，才能配置金币商城。"
    }, options))
  },

  async loadPageData() {
    this.setData({ loading: true })

    try {
      const data = await salesGuideService.getGoldMallPageData()
      this.setData({
        hasStoreContext: data.hasStoreContext,
        storeName: data.storeName,
        activeCount: data.activeCount || 0,
        limit: data.limit || salesGuideService.GOLD_MALL_LIMIT,
        goodsList: data.goodsList || []
      })
    } catch (error) {
      console.error("读取金币商城配置失败：", error)
      wx.showToast({ title: "读取失败", icon: "none" })
    } finally {
      this.setData({ loading: false })
    }
  },

  handleGoldInput(e) {
    const index = Number(e.currentTarget.dataset.index)
    const value = e.detail.value
    const goods = this.data.goodsList[index]
    if (!goods) return

    const goldDeductAmount = Number(value || 0)
    const cashPayAmount = Math.max(0, Number(goods.price || 0) - goldDeductAmount)

    this.setData({
      [`goodsList[${index}].goldDeductInput`]: value,
      [`goodsList[${index}].cashPayText`]: `¥${salesGuideService.formatMoney(cashPayAmount)}`
    })
  },

  handleStockInput(e) {
    const index = Number(e.currentTarget.dataset.index)
    this.setData({
      [`goodsList[${index}].stockLimitInput`]: e.detail.value
    })
  },

  async handleSave(e) {
    if (!(await this.ensureMerchantAccess())) return
    const index = Number(e.currentTarget.dataset.index)
    const goods = this.data.goodsList[index]
    if (!goods) return

    const goldDeductAmount = goods.goldDeductInput || goods.goldDeductAmount
    const stockLimit = goods.stockLimitInput || goods.goldMallStockLimit

    const result = await salesGuideService.saveGoldMallConfig(goods.id, {
      goldDeductAmount,
      stockLimit
    })

    if (!result.ok) {
      wx.showToast({ title: result.message || "保存失败", icon: "none" })
      return
    }

    wx.showToast({ title: "已保存", icon: "success" })
    await this.loadPageData()
  },

  async handleEnd(e) {
    if (!(await this.ensureMerchantAccess())) return
    const index = Number(e.currentTarget.dataset.index)
    const goods = this.data.goodsList[index]
    if (!goods) return

    const result = await salesGuideService.endGoldMallConfig(goods.id)

    if (!result.ok) {
      wx.showToast({ title: result.message || "结束失败", icon: "none" })
      return
    }

    wx.showToast({ title: "已结束", icon: "success" })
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
