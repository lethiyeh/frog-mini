const goodsCloudService = require("../../services/goods-cloud-service")
const reviewConfig = require("../../config/goods-review-status")
const lifecycleConfig = require("../../config/goods-lifecycle-status")

Page({
  data: {
    goodsId: "",
    goodsName: "未命名商品",
    reviewStatus: "",
    reviewStatusLabel: "",
    status: "",
    statusLabel: "",
    canOnshelf: false,
    missingFields: [],
    needApproved: false,
    invalidBonus: false,
    blockReasons: []
  },

  async onLoad(options) {
    const goodsId = (options && options.id) || ""
    this.setData({
      goodsId
    })
    await this.refreshCheck(goodsId)
  },

  async onShow() {
    if (!this.data.goodsId) return
    await this.refreshCheck(this.data.goodsId)
  },

  buildBlockReasons(result) {
    const reasons = []

    if (!result || !result.goods) {
      reasons.push("未找到商品")
      return reasons
    }

    if (result.needApproved) {
      reasons.push("商品需审核通过后才允许上架")
    }

    if (Array.isArray(result.missingFields) && result.missingFields.length > 0) {
      reasons.push("商品基础资料未补齐")
    }

    if (result.invalidBonus) {
      reasons.push("开启分发后需填写有效奖金")
    }

    return reasons
  },

  async refreshCheck(goodsId) {
    if (!goodsId) {
      this.setData({
        goodsId: "",
        goodsName: "未命名商品",
        reviewStatus: "",
        reviewStatusLabel: "",
        status: "",
        statusLabel: "",
        canOnshelf: false,
        missingFields: [],
        needApproved: false,
        invalidBonus: false,
        blockReasons: ["缺少商品ID"]
      })
      return
    }

    let cloudGoods = null

    try {
      cloudGoods = await goodsCloudService.getGoodsById(goodsId)
    } catch (err) {
      console.warn("goodsCloudService.getGoodsById failed:", err)
    }

    const result = goodsCloudService.validateOnshelfGoods(cloudGoods || null)
    const currentGoods = (result && result.goods) || {}
    const reviewMeta = reviewConfig.getReviewStatusMeta(result.currentReviewStatus)

    this.setData({
      goodsId: currentGoods.id || goodsId || "",
      goodsName: currentGoods.name || "未命名商品",
      reviewStatus: result.currentReviewStatus || "",
      reviewStatusLabel: reviewMeta.label || "",
      status: result.currentStatus || "",
      statusLabel: lifecycleConfig.getGoodsStatusLabel(result.currentStatus),
      canOnshelf: !!result.canOnshelf,
      missingFields: Array.isArray(result.missingFields) ? result.missingFields : [],
      needApproved: !!result.needApproved,
      invalidBonus: !!result.invalidBonus,
      blockReasons: this.buildBlockReasons(result)
    })
  },

  handleEditTap() {
    if (!this.data.goodsId) return

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_edit/merchant_goods_edit?id=${this.data.goodsId}`
    })
  },

  handleDistributeTap() {
    if (!this.data.goodsId) return

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_edit/merchant_goods_edit?id=${this.data.goodsId}`
    })
  },

  async handleRefreshTap() {
    await this.refreshCheck(this.data.goodsId)

    wx.showToast({
      title: "已重新检查",
      icon: "none"
    })
  },

  async handleConfirmOnshelf() {
    if (!this.data.goodsId) {
      wx.showToast({
        title: "缺少商品ID",
        icon: "none"
      })
      return
    }

    const result = await goodsCloudService.relistGoods(this.data.goodsId)

    if (!result || !result.ok) {
      await this.refreshCheck(this.data.goodsId)

      wx.showToast({
        title: (result && result.reason) || "暂不能上架",
        icon: "none"
      })
      return
    }

    wx.showToast({
      title: "已进入在售",
      icon: "none"
    })

    wx.navigateTo({
      url: "/pkgBase/pages/merchant_onshelf_goods/merchant_onshelf_goods"
    })
  },

  handleBackWarehouse() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_warehouse_goods/merchant_warehouse_goods"
    })
  }
})
