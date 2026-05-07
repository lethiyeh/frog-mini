const goodsCloudService = require("../../services/goods-cloud-service")
const reviewConfig = require("../../config/goods-review-status")
const lifecycleConfig = require("../../config/goods-lifecycle-status")

Page({
  data: {
    goodsList: [],
    totalCount: 0,
    publicCount: 0,
    privateCount: 0
  },

  onLoad() {
    this.loadGoodsList()
  },

  onShow() {
    this.loadGoodsList()
  },

  async loadGoodsList() {
    const sourceList = await goodsCloudService.getGoodsAreaList()
    const goodsList = sourceList.map(item => {
      const meta = reviewConfig.getReviewStatusMeta(item.reviewStatus)
      return Object.assign({}, item, {
        reviewStatusLabel: meta.label,
        statusLabel: lifecycleConfig.getGoodsStatusLabel(item.status)
      })
    })

    this.setData({ goodsList }, () => {
      this.refreshStats()
    })
  },

  refreshStats() {
    const goodsList = this.data.goodsList || []

    this.setData({
      totalCount: goodsList.length,
      publicCount: goodsList.filter(item => item.visibility === "public").length,
      privateCount: goodsList.filter(item => item.visibility === "private").length
    })
  },

  handleGoodsTap(e) {
    const goodsId = e.currentTarget.dataset.id || ""

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_edit/merchant_goods_edit?id=${goodsId}`
    })
  },

  handleReviewStatusTap(e) {
    const goodsId = e.currentTarget.dataset.id || ""

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_review_status/merchant_goods_review_status?id=${goodsId}`
    })
  },

  handleOnshelfCheckTap(e) {
    const goodsId = e.currentTarget.dataset.id || ""

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_onshelf_check/merchant_goods_onshelf_check?id=${goodsId}`
    })
  },

  async handleOnshelfTap(e) {
    const goodsId = e.currentTarget.dataset.id || ""
    const current = (this.data.goodsList || []).find(item => item.id === goodsId)

    if (!current || current.reviewStatus !== "approved") {
      wx.showToast({
        title: "需审核通过后才可展示",
        icon: "none"
      })
      return
    }

    const result = await goodsCloudService.relistGoods(goodsId)
    if (!result || !result.ok) {
      wx.navigateTo({
        url: `/pkgBase/pages/merchant_goods_onshelf_check/merchant_goods_onshelf_check?id=${goodsId}`
      })
      return
    }
    await this.loadGoodsList()

    wx.showToast({
      title: "已进入在售",
      icon: "none"
    })
  },

  async handleMoveToWarehouseTap(e) {
    const goodsId = e.currentTarget.dataset.id || ""
    await goodsCloudService.moveToWarehouse(goodsId)
    await this.loadGoodsList()

    wx.showToast({
      title: "已放回仓库",
      icon: "none"
    })
  },

  handlePublishTap() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_goods_publish/merchant_goods_publish"
    })
  },

  handleWarehouseTap() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_warehouse_goods/merchant_warehouse_goods"
    })
  },

  handleOnshelfPageTap() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_onshelf_goods/merchant_onshelf_goods"
    })
  }
})
