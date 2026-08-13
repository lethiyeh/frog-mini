const goodsCloudService = require("../../services/goods-cloud-service")
const merchantCloudService = require("../../services/merchant-cloud-service")
const reviewConfig = require("../../config/goods-review-status")
const userStateService = require("../../../shared/services/user-state-service")

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  return { fcId, forceVisitorMode, canUseFcIdentity: !!fcId && !forceVisitorMode }
}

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
    if (!(await this.ensureMerchantAccess())) return
    await this.loadGoodsStatus(options.id || "")
  },

  async onShow() {
    if (!(await this.ensureMerchantAccess({ silent: true }))) return
    await this.loadGoodsStatus(this.data.goodsId)
  },

  showIdentityGuide(identity) {
    if (this.guardModalVisible) return
    this.guardModalVisible = true
    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去登录",
      success: res => {
        if (res.confirm) {
          if (identity.forceVisitorMode && identity.fcId) userStateService.clearForceVisitorMode()
          wx.navigateTo({
            url: identity.forceVisitorMode && identity.fcId
              ? "/pages/register/register" : "/pages/register/register"
          })
          return
        }
        wx.navigateBack()
      },
      complete: () => {
        this.guardModalVisible = false
      }
    })
  },

  showMerchantRequiredGuide() {
    if (this.guardModalVisible) return
    this.guardModalVisible = true
    wx.showModal({
      title: "需要商户身份",
      content: "开通商户身份后，才能查看商品审核状态。",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去开通",
      success: res => {
        if (res.confirm) {
          wx.navigateTo({ url: "/pkgBase/pages/merchant_store_create/merchant_store_create" })
          return
        }
        wx.navigateBack()
      },
      complete: () => {
        this.guardModalVisible = false
      }
    })
  },

  async ensureMerchantAccess(options = {}) {
    const identity = getPrivateIdentity()
    if (!identity.canUseFcIdentity) {
      if (!options.silent) this.showIdentityGuide(identity)
      return false
    }

    const profile = await merchantCloudService.getMerchantProfile()
    if (!profile) {
      if (!options.silent) this.showMerchantRequiredGuide()
      return false
    }

    return true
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

  async handleBackToEdit() {
    if (!(await this.ensureMerchantAccess())) return
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_edit/merchant_goods_edit?id=${this.data.goodsId}`
    })
  }
})
