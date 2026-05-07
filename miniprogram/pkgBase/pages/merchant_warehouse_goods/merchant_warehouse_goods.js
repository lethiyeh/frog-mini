const goodsCloudService = require("../../services/goods-cloud-service")
const reviewConfig = require("../../config/goods-review-status")
const lifecycleConfig = require("../../config/goods-lifecycle-status")

Page({
  data: {
    goodsList: [],
    totalCount: 0,
    warehouseCount: 0
  },

  onLoad() {
    this.loadGoodsList()
  },

  onShow() {
    this.loadGoodsList()
  },

  async loadGoodsList() {
    const sourceList = await goodsCloudService.getWarehouseGoodsList()
    const goodsList = sourceList.map(item => {
      const reviewMeta = reviewConfig.getReviewStatusMeta(item.reviewStatus)

      return Object.assign({}, item, {
        reviewStatusLabel: reviewMeta.label,
        statusLabel: lifecycleConfig.getGoodsStatusLabel(item.status)
      })
    })

    this.setData({
      goodsList,
      totalCount: goodsList.length,
      warehouseCount: goodsList.filter(item => item.status === "warehouse").length
    })
  },

  async handleMoveToGoodsListTap(e) {
    const goodsId = e.currentTarget.dataset.id || ""
    await goodsCloudService.moveToGoodsList(goodsId)

    await this.loadGoodsList()
    wx.showToast({
      title: "已加入商品列表",
      icon: "none"
    })
  },

  handleEditTap(e) {
    const goodsId = e.currentTarget.dataset.id || ""

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_edit/merchant_goods_edit?id=${goodsId}`
    })
  },

  handleReviewTap(e) {
    const goodsId = e.currentTarget.dataset.id || ""

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_review_status/merchant_goods_review_status?id=${goodsId}`
    })
  },

  handlePublishTap() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_goods_publish/merchant_goods_publish"
    })
  },

  handleBackHome() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_home/merchant_home"
    })
  }
})
