const goodsCloudService = require("../../services/goods-cloud-service")
const reviewConfig = require("../../config/goods-review-status")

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
    const sourceList = await goodsCloudService.getOnshelfGoodsList()
    const goodsList = sourceList.map(item => {
      const reviewMeta = reviewConfig.getReviewStatusMeta(item.reviewStatus)

      return Object.assign({}, item, {
        reviewStatusLabel: reviewMeta.label,
        canDistributeText: item.canDistribute ? "开启" : "关闭"
      })
    })

    this.setData({
      goodsList,
      totalCount: goodsList.length,
      publicCount: goodsList.filter(item => item.visibility === "public" || item.visibility === "公开可见").length,
      privateCount: goodsList.filter(item => item.visibility === "private" || item.visibility === "私密可见").length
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

  handleOffShelfTap(e) {
    const goodsId = e.currentTarget.dataset.id || ""

    wx.showModal({
      title: "确认下架",
      content: "下架不会删除商品，商品会回到商品列表。",
      confirmText: "下架",
      cancelText: "取消",
      success: (res) => {
        if (!res.confirm) return

        goodsCloudService.offShelfGoods(goodsId).then(() => {
          this.loadGoodsList()
        })
        wx.showToast({
          title: "已下架并回到商品列表",
          icon: "none"
        })
      }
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

  handleBackHome() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_home/merchant_home"
    })
  }
})
