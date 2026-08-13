const goodsCloudService = require("../../services/goods-cloud-service")
const merchantCloudService = require("../../services/merchant-cloud-service")
const reviewConfig = require("../../config/goods-review-status")
const lifecycleConfig = require("../../config/goods-lifecycle-status")
const userStateService = require("../../../shared/services/user-state-service")

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  return { fcId, forceVisitorMode, canUseFcIdentity: !!fcId && !forceVisitorMode }
}

Page({
  data: {
    goodsList: [],
    totalCount: 0,
    warehouseCount: 0
  },

  async onLoad() {
    if (!(await this.ensureMerchantAccess())) return
    await this.loadGoodsList()
  },

  async onShow() {
    if (!(await this.ensureMerchantAccess({ silent: true }))) return
    await this.loadGoodsList()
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
      content: "开通商户身份后，才能管理商品。",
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
      this.setData({ goodsList: [], totalCount: 0, warehouseCount: 0 })
      if (!options.silent) this.showIdentityGuide(identity)
      return false
    }

    const profile = await merchantCloudService.getMerchantProfile()
    if (!profile) {
      this.setData({ goodsList: [], totalCount: 0, warehouseCount: 0 })
      if (!options.silent) this.showMerchantRequiredGuide()
      return false
    }

    return true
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
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = e.currentTarget.dataset.id || ""
    await goodsCloudService.moveToGoodsList(goodsId)

    await this.loadGoodsList()
    wx.showToast({
      title: "已加入商品列表",
      icon: "none"
    })
  },

  async handleEditTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = e.currentTarget.dataset.id || ""

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_edit/merchant_goods_edit?id=${goodsId}`
    })
  },

  async handleReviewTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = e.currentTarget.dataset.id || ""

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_review_status/merchant_goods_review_status?id=${goodsId}`
    })
  },

  async handlePublishTap() {
    if (!(await this.ensureMerchantAccess())) return
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_goods_publish/merchant_goods_publish"
    })
  },

  handleBackHome() {
    wx.navigateTo({
      url: "/pkg/base/hunter_center/hunter_center?scene=self"
    })
  }
})
