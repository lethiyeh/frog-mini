const goodsCloudService = require("../../services/goods-cloud-service")
const goodsOptions = require("../../config/goods-form-options")

function triggerLightHaptic() {
  if (!wx || typeof wx.vibrateShort !== "function") return

  try {
    wx.vibrateShort({ type: "light" })
  } catch (error) {
    try {
      wx.vibrateShort()
    } catch (fallbackError) {
      // Ignore haptic failures in unsupported environments.
    }
  }
}

Page({
  data: {
    categoryOptions: goodsOptions.CATEGORY_OPTIONS,
    visibilityOptions: goodsOptions.VISIBILITY_OPTIONS,
    rewardTypeOptions: goodsOptions.REWARD_TYPE_OPTIONS,
    deliveryTypeOptions: goodsOptions.DELIVERY_TYPE_OPTIONS,
    categoryIndex: 0,
    visibilityIndex: 0,
    rewardTypeIndex: 0,
    deliveryTypeIndex: 0,
    visibilityLabel: "公开",
    rewardTypeLabel: "固定金额",
    rewardSuffix: "元",
    deliveryTypeLabel: "到店自提",
    priceStockPanelVisible: false,
    detailEditorVisible: false,
    detailAddPanelVisible: false,
    detailSummary: "去添加",
    priceDraft: "",
    stockDraft: "",
    form: {
      name: "",
      price: "",
      stock: "",
      category: goodsOptions.CATEGORY_OPTIONS[0],
      imageUrls: [],
      coverUrl: "",
      visibility: "public",
      deliveryType: "pickup",
      shippingScope: "",
      shippingRegion: goodsOptions.DEFAULT_SHIPPING_REGION,
      rewardType: "fixed",
      bonusAmount: "",
      intro: "",
      detailBlocks: []
    }
  },

  handleInput(e) {
    const field = e.currentTarget.dataset.field
    if (!field) return

    this.setData({
      [`form.${field}`]: e.detail.value
    })
  },

  openPriceStockPanel() {
    triggerLightHaptic()
    this.setData({
      priceStockPanelVisible: true,
      priceDraft: this.data.form.price || "",
      stockDraft: this.data.form.stock || ""
    })
  },

  closePriceStockPanel() {
    this.setData({
      priceStockPanelVisible: false,
      priceDraft: "",
      stockDraft: ""
    })
  },

  stopPriceStockPanelTap() {},

  handlePriceStockDraftInput(e) {
    const field = e.currentTarget.dataset.field
    if (!field) return

    this.setData({
      [field]: e.detail.value
    })
  },

  confirmPriceStockPanel() {
    triggerLightHaptic()
    this.setData({
      "form.price": this.data.priceDraft,
      "form.stock": this.data.stockDraft,
      priceStockPanelVisible: false,
      priceDraft: "",
      stockDraft: ""
    })
  },

  handleCategoryChange(e) {
    triggerLightHaptic()
    const index = Number(e.detail.value || 0)
    this.setData({
      categoryIndex: index,
      "form.category": goodsOptions.CATEGORY_OPTIONS[index] || goodsOptions.CATEGORY_OPTIONS[0]
    })
  },

  handleVisibilityChange(e) {
    triggerLightHaptic()
    const index = Number(e.detail.value || 0)
    const option = goodsOptions.VISIBILITY_OPTIONS[index] || goodsOptions.VISIBILITY_OPTIONS[0]
    this.setData({
      visibilityIndex: index,
      visibilityLabel: option.label,
      "form.visibility": option.value
    })
  },

  handleDeliveryTypeChange(e) {
    triggerLightHaptic()
    const index = Number(e.detail.value || 0)
    const option = goodsOptions.DELIVERY_TYPE_OPTIONS[index] || goodsOptions.DELIVERY_TYPE_OPTIONS[0]
    this.setData({
      deliveryTypeIndex: index,
      deliveryTypeLabel: option.label,
      "form.deliveryType": option.value,
      "form.shippingScope": option.value === "express" ? goodsOptions.DEFAULT_SHIPPING_SCOPE : "",
      "form.shippingRegion": option.value === "express" ? goodsOptions.DEFAULT_SHIPPING_REGION : ""
    })
  },

  handleRewardTypeChange(e) {
    triggerLightHaptic()
    const index = Number(e.detail.value || 0)
    const option = goodsOptions.REWARD_TYPE_OPTIONS[index] || goodsOptions.REWARD_TYPE_OPTIONS[0]
    this.setData({
      rewardTypeIndex: index,
      rewardTypeLabel: option.label,
      rewardSuffix: option.suffix,
      "form.rewardType": option.value
    })
  },

  openDetailEditor() {
    triggerLightHaptic()
    this.setData({
      detailEditorVisible: true
    })
  },

  closeDetailEditor() {
    triggerLightHaptic()
    this.syncIntroFromDetailBlocks()
    this.setData({
      detailEditorVisible: false,
      detailAddPanelVisible: false
    })
  },

  showDetailAddPanel() {
    triggerLightHaptic()
    this.setData({
      detailAddPanelVisible: true
    })
  },

  closeDetailAddPanel() {
    this.setData({
      detailAddPanelVisible: false
    })
  },

  stopDetailAddPanelTap() {},

  buildDetailBlock(type, extra) {
    return Object.assign({
      id: `detail_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      type
    }, extra || {})
  },

  addDetailTextBlock() {
    triggerLightHaptic()
    const detailBlocks = this.data.form.detailBlocks.slice()
    detailBlocks.push(this.buildDetailBlock("text", { text: "" }))
    this.setData({
      "form.detailBlocks": detailBlocks,
      detailAddPanelVisible: false,
      detailSummary: this.getDetailSummary(detailBlocks)
    })
  },

  addDetailImageBlock() {
    triggerLightHaptic()
    this.setData({
      detailAddPanelVisible: false
    })

    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: async res => {
        const file = res.tempFiles && res.tempFiles[0]
        const tempFilePath = file && file.tempFilePath
        if (!tempFilePath) return

        wx.showLoading({ title: "上传中..." })
        const fileID = await this.uploadGoodsImage(tempFilePath)
        wx.hideLoading()

        if (!fileID) {
          wx.showToast({ title: "图片上传失败", icon: "none" })
          return
        }

        const detailBlocks = this.data.form.detailBlocks.slice()
        detailBlocks.push(this.buildDetailBlock("image", { url: fileID }))
        this.setData({
          "form.detailBlocks": detailBlocks,
          detailSummary: this.getDetailSummary(detailBlocks)
        })
        this.syncIntroFromDetailBlocks()
      }
    })
  },

  addDetailDividerBlock() {
    triggerLightHaptic()
    const detailBlocks = this.data.form.detailBlocks.slice()
    detailBlocks.push(this.buildDetailBlock("divider"))
    this.setData({
      "form.detailBlocks": detailBlocks,
      detailAddPanelVisible: false,
      detailSummary: this.getDetailSummary(detailBlocks)
    })
  },

  handleDetailTextInput(e) {
    const index = Number(e.currentTarget.dataset.index)
    const detailBlocks = this.data.form.detailBlocks.slice()
    if (!detailBlocks[index] || detailBlocks[index].type !== "text") return

    detailBlocks[index] = Object.assign({}, detailBlocks[index], {
      text: e.detail.value
    })

    this.setData({
      "form.detailBlocks": detailBlocks
    })
    this.syncIntroFromDetailBlocks(detailBlocks)
  },

  removeDetailBlock(e) {
    triggerLightHaptic()
    const index = Number(e.currentTarget.dataset.index)
    const detailBlocks = this.data.form.detailBlocks.filter((_, itemIndex) => itemIndex !== index)
    this.setData({
      "form.detailBlocks": detailBlocks
    })
    this.syncIntroFromDetailBlocks(detailBlocks)
  },

  moveDetailBlockUp(e) {
    triggerLightHaptic()
    const index = Number(e.currentTarget.dataset.index)
    const detailBlocks = this.data.form.detailBlocks.slice()

    if (index <= 0 || index >= detailBlocks.length) return

    const current = detailBlocks[index]
    detailBlocks[index] = detailBlocks[index - 1]
    detailBlocks[index - 1] = current

    this.setData({
      "form.detailBlocks": detailBlocks
    })
    this.syncIntroFromDetailBlocks(detailBlocks)
  },

  moveDetailBlockDown(e) {
    triggerLightHaptic()
    const index = Number(e.currentTarget.dataset.index)
    const detailBlocks = this.data.form.detailBlocks.slice()

    if (index < 0 || index >= detailBlocks.length - 1) return

    const current = detailBlocks[index]
    detailBlocks[index] = detailBlocks[index + 1]
    detailBlocks[index + 1] = current

    this.setData({
      "form.detailBlocks": detailBlocks
    })
    this.syncIntroFromDetailBlocks(detailBlocks)
  },

  getCleanDetailBlocks(blocks) {
    return (blocks || [])
      .map(item => {
        if (!item || !item.type) return null
        if (item.type === "text") {
          const text = String(item.text || "").trim()
          return text ? Object.assign({}, item, { text }) : null
        }
        if (item.type === "image") {
          const url = String(item.url || "").trim()
          return url ? Object.assign({}, item, { url }) : null
        }
        if (item.type === "divider") {
          return Object.assign({}, item)
        }
        return null
      })
      .filter(Boolean)
  },

  syncIntroFromDetailBlocks(blocks) {
    const cleanBlocks = this.getCleanDetailBlocks(blocks || this.data.form.detailBlocks)
    const introText = cleanBlocks
      .filter(item => item.type === "text")
      .map(item => item.text)
      .join("\n")
      .trim()

    this.setData({
      "form.intro": introText || (cleanBlocks.length ? "商品图文已上传" : ""),
      detailSummary: this.getDetailSummary(blocks || this.data.form.detailBlocks)
    })
  },

  getDetailSummary(blocks) {
    const cleanBlocks = this.getCleanDetailBlocks(blocks || this.data.form.detailBlocks)
    const textCount = cleanBlocks.filter(item => item.type === "text").length
    const imageCount = cleanBlocks.filter(item => item.type === "image").length
    const dividerCount = cleanBlocks.filter(item => item.type === "divider").length

    if (!cleanBlocks.length) return "去添加"
    if (textCount || imageCount) {
      const parts = []
      if (textCount) parts.push(`${textCount} 段文字`)
      if (imageCount) parts.push(`${imageCount} 张图`)
      if (dividerCount) parts.push(`${dividerCount} 条线`)
      return parts.join(" / ")
    }
    return `${dividerCount} 条线`
  },

  chooseGoodsImages() {
    triggerLightHaptic()
    const currentCount = this.data.form.imageUrls.length
    const remaining = 5 - currentCount

    if (remaining <= 0) {
      wx.showToast({ title: "最多上传 5 张商品图", icon: "none" })
      return
    }

    wx.chooseMedia({
      count: remaining,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: async res => {
        const files = res.tempFiles || []
        if (!files.length) return
        await this.cropAndUploadImages(files.map(item => item.tempFilePath))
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

  async cropAndUploadImages(tempFilePaths) {
    const list = (tempFilePaths || []).filter(Boolean)
    if (!list.length) return

    const uploaded = []
    const cropAndUploadNext = index => {
      if (index >= list.length) {
        if (!uploaded.length) {
          wx.showToast({ title: "商品图上传失败", icon: "none" })
          return
        }

        const imageUrls = this.data.form.imageUrls.concat(uploaded).slice(0, 5)
        this.setData({
          "form.imageUrls": imageUrls,
          "form.coverUrl": imageUrls[0] || ""
        })
        return
      }

      this.openSquareCropper(list[index], async croppedPath => {
        wx.showLoading({ title: "上传中..." })
        const fileID = await this.uploadGoodsImage(croppedPath)
        wx.hideLoading()
        if (fileID) uploaded.push(fileID)
        cropAndUploadNext(index + 1)
      })
    }

    cropAndUploadNext(0)
  },

  chooseMainImage(e) {
    triggerLightHaptic()
    const index = Number(e.currentTarget.dataset.index)

    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: res => {
        const file = res.tempFiles && res.tempFiles[0]
        const tempFilePath = file && file.tempFilePath
        if (!tempFilePath) return

        this.openSquareCropper(tempFilePath, async croppedPath => {
          wx.showLoading({ title: "上传中..." })
          const fileID = await this.uploadGoodsImage(croppedPath)
          wx.hideLoading()

          if (!fileID) {
            wx.showToast({ title: "商品图上传失败", icon: "none" })
            return
          }

          const imageUrls = this.data.form.imageUrls.slice()
          imageUrls[index] = fileID
          this.setData({
            "form.imageUrls": imageUrls,
            "form.coverUrl": imageUrls[0] || ""
          })
        })
      }
    })
  },

  uploadGoodsImage(tempFilePath) {
    const suffix = tempFilePath.split(".").pop() || "jpg"
    const cloudPath = `pkgbase/goods/${Date.now()}-${Math.floor(Math.random() * 1000)}.${suffix}`

    return new Promise(resolve => {
      wx.cloud.uploadFile({
        cloudPath,
        filePath: tempFilePath,
        success: res => resolve(res.fileID || ""),
        fail: () => resolve("")
      })
    })
  },

  removeImage(e) {
    triggerLightHaptic()
    const index = Number(e.currentTarget.dataset.index)
    const imageUrls = this.data.form.imageUrls.filter((_, itemIndex) => itemIndex !== index)
    this.setData({
      "form.imageUrls": imageUrls,
      "form.coverUrl": imageUrls[0] || ""
    })
  },

  isPositiveNumber(value) {
    const number = Number(value)
    return Number.isFinite(number) && number > 0
  },

  validateForm() {
    const form = this.data.form
    const cleanDetailBlocks = this.getCleanDetailBlocks(form.detailBlocks)
    const hasDetailContent = cleanDetailBlocks.some(item => item.type === "text" || item.type === "image")
    const required = [
      { key: "name", label: "商品名称" },
      { key: "price", label: "价格" },
      { key: "stock", label: "库存" },
      { key: "category", label: "分类" },
      { key: "visibility", label: "可见范围" },
      { key: "deliveryType", label: "发货方式" }
    ]
    const missing = required.find(item => !String(form[item.key] || "").trim())

    if (missing) {
      wx.showToast({ title: `请补充${missing.label}`, icon: "none" })
      return false
    }

    if (!hasDetailContent) {
      wx.showToast({ title: "请补充商品图文", icon: "none" })
      return false
    }

    if (!form.imageUrls.length) {
      wx.showToast({ title: "请至少上传 1 张商品图", icon: "none" })
      return false
    }

    if (form.deliveryType === "express" && !String(form.shippingRegion || "").trim()) {
      wx.showToast({ title: "请填写发货地区", icon: "none" })
      return false
    }

    if (!this.isPositiveNumber(form.bonusAmount)) {
      wx.showToast({ title: "请设置有效奖励金额", icon: "none" })
      return false
    }

    return true
  },

  buildGoodsForm(status) {
    const form = this.data.form
    const detailBlocks = this.getCleanDetailBlocks(form.detailBlocks)
    const detailImageUrls = detailBlocks
      .filter(item => item.type === "image")
      .map(item => item.url)

    return {
      name: form.name,
      price: form.price,
      stock: form.stock,
      category: form.category,
      imageUrls: form.imageUrls,
      coverUrl: form.imageUrls[0] || form.coverUrl,
      coverText: form.imageUrls[0] || form.coverUrl,
      visibility: form.visibility || "public",
      deliveryType: form.deliveryType,
      shippingScope: form.deliveryType === "express" ? (form.shippingScope || goodsOptions.DEFAULT_SHIPPING_SCOPE) : "",
      shippingRegion: form.deliveryType === "express" ? form.shippingRegion : "",
      rewardType: form.rewardType || "fixed",
      canDistribute: true,
      bonusAmount: form.bonusAmount,
      intro: form.intro || (detailBlocks.length ? "商品图文已上传" : ""),
      detailBlocks,
      detailImageUrls,
      status
    }
  },

  async saveWithStatusCloudFirst(reviewStatus, status) {
    return goodsCloudService.saveGoods(this.buildGoodsForm(status), reviewStatus)
  },

  async handleSaveDraft() {
    triggerLightHaptic()
    if (!this.validateForm()) return

    wx.showLoading({ title: "保存中..." })
    try {
      await this.saveWithStatusCloudFirst("draft", "")
      wx.hideLoading()
      wx.showToast({
        title: "草稿已上云",
        icon: "success"
      })
    } catch (error) {
      wx.hideLoading()
      console.error("商品草稿云端保存失败：", error)
      wx.showModal({
        title: "云端保存失败",
        content: "商品草稿没有写入云端，请检查云数据库 fc_goods 权限或网络后重试。",
        showCancel: false,
        confirmText: "我知道了"
      })
    }
  },

  async handleSubmitReview() {
    triggerLightHaptic()
    if (!this.validateForm()) return

    wx.showLoading({ title: "校验中..." })
    try {
      await this.saveWithStatusCloudFirst("approved", "goods_list")
      wx.hideLoading()
      wx.showToast({
        title: "系统校验通过，已进入商品列表",
        icon: "success"
      })
      wx.redirectTo({
        url: "/pkgBase/pages/merchant_goods_list/merchant_goods_list"
      })
    } catch (error) {
      wx.hideLoading()
      console.error("商品提交云端保存失败：", error)
      wx.showModal({
        title: "云端保存失败",
        content: "商品没有写入云端，请检查云数据库 fc_goods 权限或网络后重试。",
        showCancel: false,
        confirmText: "我知道了"
      })
    }
  },

  handleBackTap() {
    triggerLightHaptic()
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack()
      return
    }

    wx.redirectTo({
      url: "/pkgBase/pages/merchant_home/merchant_home"
    })
  },

  handleBackToList() {
    triggerLightHaptic()
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_goods_list/merchant_goods_list"
    })
  }
})
