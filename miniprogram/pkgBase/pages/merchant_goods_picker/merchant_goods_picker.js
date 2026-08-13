const goodsCloudService = require("../../services/goods-cloud-service")
const merchantCloudService = require("../../services/merchant-cloud-service")
const userStateService = require("../../../shared/services/user-state-service")

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeSelected(value) {
  const text = normalizeText(value)
  if (!text) return []
  return text.split(",").map(item => normalizeText(item)).filter(Boolean)
}

function normalizeCover(item) {
  const imageUrls = Array.isArray(item.imageUrls) ? item.imageUrls : []
  return normalizeText(item.coverUrl || item.coverText || imageUrls[0])
}

function triggerLightHaptic() {
  try {
    wx.vibrateShort({ type: "medium" })
  } catch (error) {
    try {
      wx.vibrateShort()
    } catch (fallbackError) {
      // Ignore haptic failures in unsupported environments.
    }
  }
}

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  return { fcId, forceVisitorMode, canUseFcIdentity: !!fcId && !forceVisitorMode }
}

Page({
  data: {
    loading: true,
    selectedGoodsIds: [],
    goodsList: []
  },

  async onLoad(options) {
    this.setData({
      selectedGoodsIds: normalizeSelected(options && options.selected)
    })
    if (!(await this.ensureMerchantAccess())) return
    await this.loadGoodsList()
  },

  async onShow() {
    if (!(await this.ensureMerchantAccess({ silent: true }))) return
    if (!this.data.loading) {
      await this.loadGoodsList()
    }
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
      content: "开通商户身份后，才能选择店铺商品。",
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
      this.setData({ loading: false, goodsList: [] })
      if (!options.silent) this.showIdentityGuide(identity)
      return false
    }

    const profile = await merchantCloudService.getMerchantProfile()
    if (!profile) {
      this.setData({ loading: false, goodsList: [] })
      if (!options.silent) this.showMerchantRequiredGuide()
      return false
    }

    return true
  },

  buildGoodsView(item) {
    const id = normalizeText(item && item.id)
    return Object.assign({}, item, {
      id,
      cover: normalizeCover(item),
      selected: this.data.selectedGoodsIds.indexOf(id) !== -1
    })
  },

  async loadGoodsList() {
    this.setData({ loading: true })
    try {
      const list = await goodsCloudService.getOnshelfGoodsList()
      this.setData({
        loading: false,
        goodsList: list.map(item => this.buildGoodsView(item)).filter(item => item.id)
      })
    } catch (error) {
      console.error("读取装修商品选择列表失败：", error)
      this.setData({
        loading: false,
        goodsList: []
      })
    }
  },

  async handleGoodsTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = normalizeText(e.currentTarget.dataset.id)
    const goods = this.data.goodsList.find(item => item.id === goodsId)
    if (!goods) return

    triggerLightHaptic()
    const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (channel && channel.emit) {
      channel.emit("goodsSelectedForDecoration", {
        goods
      })
    }

    const selectedGoodsIds = this.data.selectedGoodsIds.indexOf(goodsId) === -1
      ? this.data.selectedGoodsIds.concat(goodsId)
      : this.data.selectedGoodsIds
    this.setData({
      selectedGoodsIds,
      goodsList: this.data.goodsList.map(item => Object.assign({}, item, {
        selected: selectedGoodsIds.indexOf(item.id) !== -1
      }))
    })
    wx.showToast({
      title: "已加入模块",
      icon: "success"
    })
  },

  handleDoneTap() {
    triggerLightHaptic()
    wx.navigateBack()
  }
})
