const salesGuideService = require("../../services/merchant-sales-guide-service")

Page({
  data: {
    loading: false,
    hasStoreContext: true,
    storeName: "当前会员店",
    threshold: 100,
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
      const data = await salesGuideService.getNewGoodsPageData()
      this.setData({
        hasStoreContext: data.hasStoreContext,
        storeName: data.storeName,
        threshold: data.threshold || salesGuideService.NEW_GOODS_THRESHOLD,
        goodsList: data.goodsList || []
      })
    } catch (error) {
      console.error("读取新品上线配置失败：", error)
      wx.showToast({ title: "读取失败", icon: "none" })
    } finally {
      this.setData({ loading: false })
    }
  },

  async handleJoin(e) {
    const goodsId = e.currentTarget.dataset.id || ""
    const result = await salesGuideService.joinNewGoods(goodsId)

    if (!result.ok) {
      wx.showToast({ title: result.message || "加入失败", icon: "none" })
      return
    }

    wx.showToast({ title: "已加入", icon: "success" })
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
