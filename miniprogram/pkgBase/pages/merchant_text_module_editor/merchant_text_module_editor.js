const merchantCloudService = require("../../services/merchant-cloud-service")
const userStateService = require("../../../shared/services/user-state-service")

function normalizeText(value) {
  return String(value || "").trim()
}

function decodeRouteText(value) {
  const text = normalizeText(value)
  if (!text || text.indexOf("%") === -1) return text

  try {
    return normalizeText(decodeURIComponent(text))
  } catch (error) {
    return text
  }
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
    type: "text_body",
    title: "正文",
    placeholder: "请填写文字模块内文",
    content: "",
    align: "left"
  },

  async onLoad(options) {
    if (!(await this.ensureMerchantAccess())) return
    const type = normalizeText(options && options.type) === "text_title" ? "text_title" : "text_body"
    const content = decodeRouteText(options && options.content)
    const align = normalizeText(options && options.align) === "center" ? "center" : "left"
    this.setData({
      type,
      content,
      align,
      title: type === "text_title" ? "标题" : "正文",
      placeholder: type === "text_title" ? "请填写标题文字" : "请填写文字模块内文"
    })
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
      content: "开通商户身份后，才能编辑店铺文字模块。",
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

  async ensureMerchantAccess() {
    const identity = getPrivateIdentity()
    if (!identity.canUseFcIdentity) {
      this.showIdentityGuide(identity)
      return false
    }

    const profile = await merchantCloudService.getMerchantProfile()
    if (!profile) {
      this.showMerchantRequiredGuide()
      return false
    }

    return true
  },

  handleInput(e) {
    this.setData({
      content: e.detail.value
    })
  },

  async handleAlignTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const align = normalizeText(e.currentTarget.dataset.align)
    if (align !== "left" && align !== "center") return
    triggerLightHaptic()
    this.setData({ align })
  },

  async handleDone() {
    if (!(await this.ensureMerchantAccess())) return
    triggerLightHaptic()
    const content = normalizeText(this.data.content)
    if (!content) {
      wx.showToast({
        title: this.data.type === "text_title" ? "请填写标题" : "请填写正文",
        icon: "none"
      })
      return
    }

    const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (channel && channel.emit) {
      channel.emit("textModuleDone", {
        type: this.data.type,
        content,
        align: this.data.align
      })
    }
    wx.navigateBack()
  }
})
