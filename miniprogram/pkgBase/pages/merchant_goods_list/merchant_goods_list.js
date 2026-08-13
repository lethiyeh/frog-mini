const goodsCloudService = require("../../services/goods-cloud-service")
const merchantCloudService = require("../../services/merchant-cloud-service")
const reviewConfig = require("../../config/goods-review-status")
const lifecycleConfig = require("../../config/goods-lifecycle-status")
const userStateService = require("../../../shared/services/user-state-service")

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: !!fcId && !forceVisitorMode
  }
}

Page({
  data: {
    goodsList: [],
    totalCount: 0,
    publicCount: 0,
    privateCount: 0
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
      this.setData({ goodsList: [], totalCount: 0, publicCount: 0, privateCount: 0 })
      if (!options.silent) this.showIdentityGuide(identity)
      return false
    }

    const profile = await merchantCloudService.getMerchantProfile()
    if (!profile) {
      this.setData({ goodsList: [], totalCount: 0, publicCount: 0, privateCount: 0 })
      if (!options.silent) this.showMerchantRequiredGuide()
      return false
    }

    return true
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

  async handleGoodsTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = e.currentTarget.dataset.id || ""

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_edit/merchant_goods_edit?id=${goodsId}`
    })
  },

  async handleReviewStatusTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = e.currentTarget.dataset.id || ""

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_review_status/merchant_goods_review_status?id=${goodsId}`
    })
  },

  async handleOnshelfCheckTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = e.currentTarget.dataset.id || ""

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_onshelf_check/merchant_goods_onshelf_check?id=${goodsId}`
    })
  },

  async handleOnshelfTap(e) {
    if (!(await this.ensureMerchantAccess())) return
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
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = e.currentTarget.dataset.id || ""
    await goodsCloudService.moveToWarehouse(goodsId)
    await this.loadGoodsList()

    wx.showToast({
      title: "已放回仓库",
      icon: "none"
    })
  },

  async handlePublishTap() {
    if (!(await this.ensureMerchantAccess())) return
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_goods_publish/merchant_goods_publish"
    })
  },

  async handleWarehouseTap() {
    if (!(await this.ensureMerchantAccess())) return
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_warehouse_goods/merchant_warehouse_goods"
    })
  },

  async handleOnshelfPageTap() {
    if (!(await this.ensureMerchantAccess())) return
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_onshelf_goods/merchant_onshelf_goods"
    })
  }
})
