const merchantCloudService = require("../../services/merchant-cloud-service")
const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")
const protectedBrandWords = require("../../config/protected_brand_words")
const protectedBrandSuffixes = require("../../config/protected_brand_suffixes")

const BRAND_RULE_CONTENT = [
  "1. 店铺名称、LOGO、简介等内容，不得冒用、仿冒或误导他人为其他品牌、企业、门店、官方账号或授权账号。",
  "2. 未经授权，不得使用他人品牌名称、商标、LOGO、官方视觉元素，或使用“官方”“旗舰”“授权”“直营”等易引发误解的表述。",
  "3. 如平台发现或接到举报，经核实后，有权要求商家立即修改店铺名称、LOGO或相关信息；情节严重的，可限制功能、下架店铺或冻结处理。",
  "4. 因冒用、侵权、误导宣传等行为引发的投诉、纠纷或法律责任，由店铺创建者自行承担。",
  "5. 提交创建店铺，即视为你已阅读并同意本规则。"
].join("\n\n")

const BRAND_RISK_TIP = "该名称可能涉及品牌、商标或授权误导，请更换店名，或提交授权证明后再使用。"
const IDENTITY_REQUIRED_MESSAGE = "创建店铺前，需要先完成个人 FC-ID 绑定。"
const IDENTITY_BIND_URL = "/pages/register/register?redirect=%2FpkgBase%2Fpages%2Fmerchant_store_create%2Fmerchant_store_create"
const PARTNER_ONBOARDING_FLOW_KEY = "partner_onboarding_flow_active"

function triggerLightHaptic() {
  if (!wx || typeof wx.vibrateShort !== "function") return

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

function isPartnerOnboardingFlow() {
  return wx.getStorageSync(PARTNER_ONBOARDING_FLOW_KEY) === true
}

Page({
  data: {
    typeList: merchantCloudService.MERCHANT_TYPE_OPTIONS,
    typeIndex: 0,
    hasAgreedRule: false,
    coverPreviewUrl: "",
    coverUploadStatus: "idle",
    logoPreviewUrl: "",
    logoUploadStatus: "idle",
    activeEntity: null,
    form: {
      shopName: "",
      merchantType: merchantCloudService.MERCHANT_TYPE_OPTIONS[0],
      coverUrl: "",
      logoUrl: "",
      contact: ""
    }
  },

  onLoad() {
    const activeSubject = activeSubjectService.readActiveSubject()
    const activeEntity = activeSubjectService.isEntitySubject(activeSubject)
      ? {
          entId: activeSubject.entId || activeSubject.subjectId,
          enterpriseName: activeSubject.subjectName
        }
      : null

    this.setData({ activeEntity })
  },

  handleInput(e) {
    const field = e.currentTarget.dataset.field
    if (!field) return
    this.setData({
      [`form.${field}`]: e.detail.value
    })
  },

  handleTypeChange(e) {
    const typeIndex = Number(e.detail.value || 0)
    this.setData({
      typeIndex,
      "form.merchantType": this.data.typeList[typeIndex] || merchantCloudService.MERCHANT_TYPE_OPTIONS[0]
    })
  },

  handleChooseLogo() {
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: (res) => {
        const file = (res.tempFiles && res.tempFiles[0]) || {}
        const tempFilePath = file.tempFilePath || ""
        if (!tempFilePath) return
        this.openSquareCropper(tempFilePath, croppedPath => {
          this.setData({
            logoPreviewUrl: croppedPath,
            logoUploadStatus: "uploading",
            "form.logoUrl": ""
          })
          this.uploadLogo(croppedPath)
        })
      }
    })
  },

  handleChooseCover() {
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: (res) => {
        const file = (res.tempFiles && res.tempFiles[0]) || {}
        const tempFilePath = file.tempFilePath || ""
        if (!tempFilePath) return
        this.openWideCropper(tempFilePath, croppedPath => {
          this.setData({
            coverPreviewUrl: croppedPath,
            coverUploadStatus: "uploading",
            "form.coverUrl": ""
          })
          this.uploadCover(croppedPath)
        })
      }
    })
  },

  openSquareCropper(tempFilePath, onDone) {
    wx.setStorageSync("pkgbase_square_crop_source", tempFilePath)
    wx.navigateTo({
      url: "/pkgBase/pages/image_cropper/image_cropper",
      events: {
        cropdone: data => {
          if (data && data.tempFilePath && typeof onDone === "function") {
            onDone(data.tempFilePath)
          }
        }
      }
    })
  },

  openWideCropper(tempFilePath, onDone) {
    wx.setStorageSync("pkgbase_image_crop_payload", {
      sourcePath: tempFilePath,
      title: "裁剪店铺封面",
      desc: "用于 Treasure 首页会员店横向卡，建议保留清楚的门面或主视觉。",
      cropWidth: 5,
      cropHeight: 3,
      exportWidth: 1200,
      exportHeight: 720
    })
    wx.navigateTo({
      url: "/pkgBase/pages/image_cropper/image_cropper",
      events: {
        cropdone: data => {
          if (data && data.tempFilePath && typeof onDone === "function") {
            onDone(data.tempFilePath)
          }
        }
      }
    })
  },

  uploadCover(tempFilePath) {
    const suffix = tempFilePath.split(".").pop() || "jpg"
    const cloudPath = `pkgbase/store-cover/${Date.now()}-${Math.floor(Math.random() * 1000)}.${suffix}`

    wx.cloud.uploadFile({
      cloudPath,
      filePath: tempFilePath,
      success: res => {
        if (!this.isCloudFileId(res.fileID)) {
          this.setData({
            coverUploadStatus: "failed",
            "form.coverUrl": ""
          })
          wx.showToast({
            title: "封面上传失败",
            icon: "none"
          })
          return
        }

        this.setData({
          coverUploadStatus: "done",
          "form.coverUrl": res.fileID
        })
      },
      fail: () => {
        this.setData({
          coverUploadStatus: "failed",
          "form.coverUrl": ""
        })
        wx.showToast({
          title: "封面上传失败",
          icon: "none"
        })
      }
    })
  },

  uploadLogo(tempFilePath) {
    const suffix = tempFilePath.split(".").pop() || "jpg"
    const cloudPath = `pkgbase/store-logo/${Date.now()}-${Math.floor(Math.random() * 1000)}.${suffix}`

    wx.cloud.uploadFile({
      cloudPath,
      filePath: tempFilePath,
      success: res => {
        if (!this.isCloudFileId(res.fileID)) {
          this.setData({
            logoUploadStatus: "failed",
            "form.logoUrl": ""
          })
          wx.showToast({
            title: "LOGO 上传失败",
            icon: "none"
          })
          return
        }

        this.setData({
          logoUploadStatus: "done",
          "form.logoUrl": res.fileID
        })
      },
      fail: () => {
        this.setData({
          logoUploadStatus: "failed",
          "form.logoUrl": ""
        })
        wx.showToast({
          title: "LOGO 上传失败",
          icon: "none"
        })
      }
    })
  },

  isCloudFileId(value) {
    return String(value || "").trim().indexOf("cloud://") === 0
  },

  getCurrentFcId() {
    if (userStateService.isForceVisitorMode()) return ""

    if (merchantCloudService && typeof merchantCloudService.getCurrentFcId === "function") {
      return merchantCloudService.getCurrentFcId()
    }

    return String(wx.getStorageSync("fc_id") || "").trim()
  },

  showIdentityBindRequired(content = IDENTITY_REQUIRED_MESSAGE) {
    const hasLocalFcId = !!String(wx.getStorageSync("fc_id") || "").trim()
    const shouldEnterExisting = userStateService.isForceVisitorMode() && hasLocalFcId

    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      showCancel: true,
      cancelText: "稍后",
      confirmText: "去登录",
      success: res => {
        if (!res.confirm) return

        if (shouldEnterExisting) {
          userStateService.clearForceVisitorMode()
        }

        wx.navigateTo({
          url: shouldEnterExisting ? "/pages/register/register" : IDENTITY_BIND_URL,
          fail: () => {
            wx.redirectTo({
              url: IDENTITY_BIND_URL
            })
          }
        })
      }
    })
  },

  ensureFcIdBeforeCreate() {
    const activeSubject = activeSubjectService.readActiveSubject()
    if (activeSubjectService.isEntitySubject(activeSubject) || this.getCurrentFcId()) return true

    this.showIdentityBindRequired()
    return false
  },

  handleShowRule() {
    wx.showModal({
      title: "店铺名称与 LOGO 规则",
      content: BRAND_RULE_CONTENT,
      showCancel: false,
      confirmText: "我知道了"
    })
  },

  handleToggleAgree() {
    this.setData({
      hasAgreedRule: !this.data.hasAgreedRule
    })
  },

  hasProtectedNameRisk(shopName) {
    const normalizedName = String(shopName || "").replace(/\s+/g, "")
    if (!normalizedName) return false

    const hasBrandWord = protectedBrandWords.some(word => {
      return word && normalizedName.indexOf(word) !== -1
    })
    if (hasBrandWord) return true

    return protectedBrandSuffixes.some(suffix => {
      return suffix && normalizedName.indexOf(suffix) !== -1
    })
  },

  async handleCreateTap() {
    triggerLightHaptic()

    if (!this.ensureFcIdBeforeCreate()) {
      return
    }

    if (!this.data.hasAgreedRule) {
      wx.showModal({
        title: "请先同意规则",
        content: "请先阅读并同意店铺名称与 LOGO 规则",
        showCancel: false,
        confirmText: "我知道了"
      })
      return
    }

    if (!this.data.form.shopName) {
      wx.showToast({
        title: "请填写店铺名称",
        icon: "none"
      })
      return
    }

    if (!this.data.form.merchantType) {
      wx.showToast({
        title: "请选择店铺类型",
        icon: "none"
      })
      return
    }

    if (this.data.logoUploadStatus === "uploading" || this.data.coverUploadStatus === "uploading") {
      wx.showToast({
        title: "图片正在上传",
        icon: "none"
      })
      return
    }

    if (!this.isCloudFileId(this.data.form.logoUrl)) {
      wx.showToast({
        title: "请先上传店铺 LOGO",
        icon: "none"
      })
      return
    }

    if (this.hasProtectedNameRisk(this.data.form.shopName)) {
      wx.showModal({
        title: "名称不可用",
        content: BRAND_RISK_TIP,
        showCancel: false,
        confirmText: "我知道了"
      })
      return
    }

    wx.showLoading({ title: "创建中..." })
    try {
      const result = await merchantCloudService.createMerchantStore(this.data.form)
      if (result && (result.success === false || result.ok === false)) {
        wx.hideLoading()
        if (result.code === "MISSING_ENTITY_OPERATOR") {
          wx.showModal({
            title: "请重新选择经营主体",
            content: result.message,
            showCancel: false,
            confirmText: "我知道了"
          })
          return
        }

        this.showIdentityBindRequired(result.message || IDENTITY_REQUIRED_MESSAGE)
        return
      }

      wx.hideLoading()
      wx.showToast({
        title: "店铺已创建",
        icon: "success"
      })
      this.backToStoreList()
    } catch (error) {
      wx.hideLoading()
      console.error("创建店铺失败：", error)
      wx.showModal({
        title: "云端创建失败",
        content: "店铺没有写入云端，请检查云数据库 fc_merchants 权限或网络后重试。",
        showCancel: false,
        confirmText: "我知道了"
      })
    }
  },

  backToStoreList() {
    const pages = getCurrentPages()
    const prevPage = pages.length > 1 ? pages[pages.length - 2] : null

    if (prevPage && prevPage.route === "pkgBase/pages/merchant_store_list/merchant_store_list") {
      wx.navigateBack({ delta: 1 })
      return
    }

    wx.redirectTo({
      url: isPartnerOnboardingFlow()
        ? "/pkgBase/pages/merchant_store_list/merchant_store_list?from=partner_onboarding"
        : "/pkgBase/pages/merchant_store_list/merchant_store_list"
    })
  }
})
