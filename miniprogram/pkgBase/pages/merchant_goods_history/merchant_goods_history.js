const goodsCloudService = require("../../services/goods-cloud-service")
const merchantCloudService = require("../../services/merchant-cloud-service")
const userStateService = require("../../../shared/services/user-state-service")

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  return { fcId, forceVisitorMode, canUseFcIdentity: !!fcId && !forceVisitorMode }
}

Page({
  data: {
    loading: false,
    goodsList: [],
    expandedId: ""
  },

  async onLoad() {
    if (!(await this.ensureMerchantAccess())) return
    await this.loadHistory()
  },

  async onShow() {
    if (!(await this.ensureMerchantAccess({ silent: true }))) return
    await this.loadHistory()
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
      content: "开通商户身份后，才能查看商品历史。",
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
      this.setData({ goodsList: [], expandedId: "", loading: false })
      if (!options.silent) this.showIdentityGuide(identity)
      return false
    }

    const profile = await merchantCloudService.getMerchantProfile()
    if (!profile) {
      this.setData({ goodsList: [], expandedId: "", loading: false })
      if (!options.silent) this.showMerchantRequiredGuide()
      return false
    }

    return true
  },

  normalizeCover(item) {
    const imageUrls = Array.isArray(item.imageUrls) ? item.imageUrls : []
    return item.coverUrl || item.coverText || imageUrls[0] || ""
  },

  formatDate(value) {
    if (!value) return "未记录"
    const date = new Date(value)
    if (!Number.isFinite(date.getTime())) return String(value).slice(0, 16) || "未记录"

    const year = date.getFullYear()
    const month = `${date.getMonth() + 1}`.padStart(2, "0")
    const day = `${date.getDate()}`.padStart(2, "0")
    const hour = `${date.getHours()}`.padStart(2, "0")
    const minute = `${date.getMinutes()}`.padStart(2, "0")
    return `${year}-${month}-${day} ${hour}:${minute}`
  },

  formatDeleteReason(value) {
    const reason = String(value || "").trim()
    if (reason === "merchant_delete") return "商家删除"
    return reason || "未记录"
  },

  formatValue(value) {
    const text = String(value || "").trim()
    return text || "暂无"
  },

  buildHistoryItem(item) {
    return Object.assign({}, item, {
      cover: this.normalizeCover(item),
      deletedAtText: this.formatDate(item.deletedAt || item.updatedAt),
      deleteReasonText: this.formatDeleteReason(item.deleteReason),
      originalStatusText: this.formatValue(item.originalStatus || item.status),
      recommendValueText: this.formatValue(item.recommendValue),
      reviewCountText: this.formatValue(item.reviewCount),
      orderCountText: this.formatValue(item.orderCount)
    })
  },

  async loadHistory() {
    this.setData({ loading: true })

    try {
      const list = await goodsCloudService.getDeletedGoodsList()
      this.setData({
        goodsList: list.map(item => this.buildHistoryItem(item))
      })
    } catch (error) {
      console.error("读取商品历史记录失败：", error)
      wx.showToast({ title: "读取失败，请重试", icon: "none" })
    } finally {
      this.setData({ loading: false })
    }
  },

  handleToggleRecord(e) {
    const goodsId = e.currentTarget.dataset.id || ""
    this.setData({
      expandedId: this.data.expandedId === goodsId ? "" : goodsId
    })
  }
})
