const merchantCloudService = require("../../services/merchant-cloud-service")
const userStateService = require("../../../shared/services/user-state-service")
const imageUploadUtils = require("../../../shared/utils/image-upload-utils")

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeImageList(value) {
  return Array.isArray(value) ? value.map(item => normalizeText(item)).filter(Boolean) : []
}

function createAdSlot(index, imageUrl) {
  return {
    id: `carousel_ad_${Date.now()}_${index}_${Math.floor(Math.random() * 1000)}`,
    imageUrl: normalizeText(imageUrl),
    uploading: false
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
    adSlots: [
      createAdSlot(1, ""),
      createAdSlot(2, "")
    ],
    saving: false
  },

  async onLoad() {
    await this.ensureMerchantAccess()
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
      content: "开通商户身份后，才能编辑店铺广告图。",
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

  async handleChooseImage(e) {
    if (!(await this.ensureMerchantAccess())) return
    const index = Number(e.currentTarget.dataset.index)
    if (!Number.isFinite(index) || index < 0 || index >= this.data.adSlots.length) return

    triggerLightHaptic()
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: async res => {
        const file = (res.tempFiles && res.tempFiles[0]) || {}
        const filePath = normalizeText(file.tempFilePath)
        if (!filePath) return

        const adSlots = this.data.adSlots.slice()
        adSlots[index] = Object.assign({}, adSlots[index], {
          imageUrl: filePath,
          uploading: true
        })
        this.setData({ adSlots })

        wx.showLoading({ title: "上传中..." })
        try {
          const uploadPath = await imageUploadUtils.optimizeImageForDisplay(filePath, {
            maxLongEdge: 1600,
            quality: 0.82
          })
          const fileID = await this.uploadImage(uploadPath)
          const nextSlots = this.data.adSlots.slice()
          if (!nextSlots[index]) return
          nextSlots[index] = Object.assign({}, nextSlots[index], {
            imageUrl: fileID,
            uploading: false
          })
          this.setData({ adSlots: nextSlots })
          wx.hideLoading()
        } catch (error) {
          wx.hideLoading()
          const nextSlots = this.data.adSlots.slice()
          if (nextSlots[index]) {
            nextSlots[index] = Object.assign({}, nextSlots[index], {
              imageUrl: "",
              uploading: false
            })
          }
          this.setData({ adSlots: nextSlots })
          console.error("上传轮播广告图失败：", error)
          wx.showToast({
            title: "图片上传失败",
            icon: "none"
          })
        }
      }
    })
  },

  async handleAddSlot() {
    if (!(await this.ensureMerchantAccess())) return
    triggerLightHaptic()
    const adSlots = this.data.adSlots.concat(createAdSlot(this.data.adSlots.length + 1, ""))
    this.setData({ adSlots })
  },

  async handleDeleteSlot(e) {
    if (!(await this.ensureMerchantAccess())) return
    const index = Number(e.currentTarget.dataset.index)
    const adSlots = this.data.adSlots.slice()
    if (!Number.isFinite(index) || index < 0 || index >= adSlots.length) return

    triggerLightHaptic()
    if (adSlots.length <= 2) {
      wx.showToast({
        title: "至少保留2个广告位",
        icon: "none"
      })
      return
    }

    this.setData({
      adSlots: adSlots.filter((item, itemIndex) => itemIndex !== index)
    })
  },

  async handleMoveUp(e) {
    if (!(await this.ensureMerchantAccess())) return
    const index = Number(e.currentTarget.dataset.index)
    const adSlots = this.data.adSlots.slice()
    if (!Number.isFinite(index) || index <= 0 || index >= adSlots.length) return

    triggerLightHaptic()
    const current = adSlots[index]
    adSlots[index] = adSlots[index - 1]
    adSlots[index - 1] = current
    this.setData({ adSlots })
  },

  async handleDone() {
    if (!(await this.ensureMerchantAccess())) return
    triggerLightHaptic()
    const uploading = this.data.adSlots.some(item => item && item.uploading)
    if (uploading) {
      wx.showToast({
        title: "图片还在上传",
        icon: "none"
      })
      return
    }

    const images = normalizeImageList(this.data.adSlots.map(item => item && item.imageUrl))
    if (images.length < 2) {
      wx.showToast({
        title: "轮播至少添加2张图",
        icon: "none"
      })
      return
    }

    const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (channel && channel.emit) {
      channel.emit("carouselAdDone", { images })
    }
    wx.navigateBack()
  },

  uploadImage(filePath) {
    const suffix = filePath.split(".").pop() || "jpg"
    const cloudPath = `pkgbase/store-ad/${Date.now()}-${Math.floor(Math.random() * 1000)}.${suffix}`

    return new Promise((resolve, reject) => {
      wx.cloud.uploadFile({
        cloudPath,
        filePath,
        success: res => {
          if (!res.fileID) {
            reject(new Error("Missing uploaded fileID"))
            return
          }
          resolve(res.fileID)
        },
        fail: reject
      })
    })
  }
})
