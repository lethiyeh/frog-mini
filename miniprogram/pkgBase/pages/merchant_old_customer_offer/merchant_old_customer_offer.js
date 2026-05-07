const salesGuideService = require("../../services/merchant-sales-guide-service")

Page({
  data: {
    loading: false,
    hasStoreContext: true,
    storeName: "当前会员店",
    goodsList: []
  },

  async onLoad() {
    await this.loadPageData()
  },

  async onShow() {
    await this.loadPageData()
  },

  async loadPageData() {
    this.setData({ loading: true })

    try {
      const data = await salesGuideService.getOldCustomerOfferPageData()
      this.setData({
        hasStoreContext: data.hasStoreContext,
        storeName: data.storeName,
        goodsList: data.goodsList || []
      })
    } catch (error) {
      console.error("读取老客户专享配置失败：", error)
      wx.showToast({ title: "读取失败", icon: "none" })
    } finally {
      this.setData({ loading: false })
    }
  },

  handleVisibleChange(e) {
    const index = Number(e.currentTarget.dataset.index)
    this.setData({
      [`goodsList[${index}].visibleChecked`]: e.detail.value
    })
  },

  handleAccessChange(e) {
    const index = Number(e.currentTarget.dataset.index)
    this.setData({
      [`goodsList[${index}].accessChecked`]: e.detail.value
    })
  },

  async handleSave(e) {
    const index = Number(e.currentTarget.dataset.index)
    const goods = this.data.goodsList[index]
    if (!goods) return

    const result = await salesGuideService.saveOldCustomerOffer(goods.id, {
      visible: goods.visibleChecked,
      access: goods.accessChecked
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
