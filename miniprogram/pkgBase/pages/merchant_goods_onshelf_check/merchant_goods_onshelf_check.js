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
    goodsId: "",
    goodsName: "未命名商品",
    reviewStatus: "",
    reviewStatusLabel: "",
    status: "",
    statusLabel: "",
    qualificationStatus: "none",
    qualificationOk: false,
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
    if (!(await this.ensureMerchantAccess())) return
    await this.refreshCheck(goodsId)
  },

  async onShow() {
    if (!(await this.ensureMerchantAccess({ silent: true }))) return
    if (!this.data.goodsId) return
    await this.refreshCheck(this.data.goodsId)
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
      content: "开通商户身份后，才能检查商品上架。",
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

  showMerchantQualificationGuide() {
    if (this.qualificationModalVisible) return
    this.qualificationModalVisible = true
    wx.showModal({
      title: "请先完成主体认证",
      content: merchantCloudService.QUALIFICATION_REQUIRED_MESSAGE,
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去主体认证",
      success: res => {
        if (!res.confirm) return
        wx.navigateTo({
          url: "/pkgBase/pages/merchant_apply_form/merchant_apply_form"
        })
      },
      complete: () => {
        this.qualificationModalVisible = false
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

  buildBlockReasons(result) {
    const reasons = []

    if (!result || !result.goods) {
      reasons.push("未找到商品")
      return reasons
    }

    if (!result.qualificationOk) {
      reasons.push("店铺主体认证未通过")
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
        qualificationStatus: "none",
        qualificationOk: false,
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

    const profile = await merchantCloudService.getMerchantProfile()
    const result = goodsCloudService.validateOnshelfGoods(cloudGoods || null, profile)
    const currentGoods = (result && result.goods) || {}
    const reviewMeta = reviewConfig.getReviewStatusMeta(result.currentReviewStatus)

    this.setData({
      goodsId: currentGoods.id || goodsId || "",
      goodsName: currentGoods.name || "未命名商品",
      reviewStatus: result.currentReviewStatus || "",
      reviewStatusLabel: reviewMeta.label || "",
      status: result.currentStatus || "",
      statusLabel: lifecycleConfig.getGoodsStatusLabel(result.currentStatus),
      qualificationStatus: result.qualificationStatus || "none",
      qualificationOk: !!result.qualificationOk,
      canOnshelf: !!result.canOnshelf,
      missingFields: Array.isArray(result.missingFields) ? result.missingFields : [],
      needApproved: !!result.needApproved,
      invalidBonus: !!result.invalidBonus,
      blockReasons: this.buildBlockReasons(result)
    })
  },

  handleEditTap() {
    this.ensureMerchantAccess().then(ok => {
      if (!ok || !this.data.goodsId) return
      wx.navigateTo({
        url: `/pkgBase/pages/merchant_goods_edit/merchant_goods_edit?id=${this.data.goodsId}`
      })
    })
  },

  handleDistributeTap() {
    this.ensureMerchantAccess().then(ok => {
      if (!ok || !this.data.goodsId) return
      wx.navigateTo({
        url: `/pkgBase/pages/merchant_goods_edit/merchant_goods_edit?id=${this.data.goodsId}`
      })
    })
  },

  async handleRefreshTap() {
    if (!(await this.ensureMerchantAccess())) return
    await this.refreshCheck(this.data.goodsId)

    wx.showToast({
      title: "已重新检查",
      icon: "none"
    })
  },

  async handleConfirmOnshelf() {
    if (!(await this.ensureMerchantAccess())) return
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

      if (result && result.code === goodsCloudService.QUALIFICATION_REQUIRED_CODE) {
        this.showMerchantQualificationGuide()
        return
      }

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
