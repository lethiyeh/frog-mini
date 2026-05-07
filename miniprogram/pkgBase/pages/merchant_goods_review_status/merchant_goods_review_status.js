const goodsCloudService = require("../../services/goods-cloud-service")
const reviewConfig = require("../../config/goods-review-status")

Page({
  data: {
    goodsId: "",
    goodsName: "未命名商品",
    reviewStatus: "draft",
    reviewStatusLabel: "草稿",
    reviewStatusDesc: ""
  },

  async onLoad(options) {
    this.setData({
      goodsId: options.id || ""
    })
    await this.loadGoodsStatus(options.id || "")
  },

  async onShow() {
    await this.loadGoodsStatus(this.data.goodsId)
  },

  async loadGoodsStatus(goodsId) {
    const goods = await goodsCloudService.getGoodsById(goodsId) || {}
    const meta = reviewConfig.getReviewStatusMeta(goods.reviewStatus)

    this.setData({
      goodsId: goods.id || goodsId || "",
      goodsName: goods.name || "未命名商品",
      reviewStatus: reviewConfig.normalizeReviewStatus(goods.reviewStatus),
      reviewStatusLabel: meta.label,
      reviewStatusDesc: meta.desc
    })
  },

  handleBackToList() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_goods_list/merchant_goods_list"
    })
  },

  handleBackToEdit() {
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_edit/merchant_goods_edit?id=${this.data.goodsId}`
    })
  }
})
