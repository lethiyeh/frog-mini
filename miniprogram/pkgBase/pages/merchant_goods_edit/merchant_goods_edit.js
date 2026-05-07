const goodsCloudService = require("../../services/goods-cloud-service")
const reviewConfig = require("../../config/goods-review-status")
const goodsOptions = require("../../config/goods-form-options")

Page({
  data: {
    goodsId: "",
    goodsStatus: "draft",
    goodsStatusLabel: "草稿",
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
      canDistribute: true,
      rewardType: "fixed",
      bonusAmount: "",
      intro: ""
    }
  },

  async onLoad(options) {
    const goodsId = options.id || ""
    const goods = await goodsCloudService.getGoodsById(goodsId)
    if (!goods) {
      wx.showToast({
        title: "未找到云端商品",
        icon: "none"
      })
      return
    }
    this.fillGoodsForm(goods)
  },

  fillGoodsForm(goods) {
    const meta = reviewConfig.getReviewStatusMeta(goods && goods.reviewStatus)
    const category = (goods && goods.category) || goodsOptions.CATEGORY_OPTIONS[0]
    const visibility = (goods && goods.visibility) || "public"
    const rewardType = (goods && goods.rewardType) || "fixed"
    const deliveryType = (goods && goods.deliveryType) || "pickup"
    const imageUrls = (goods && goods.imageUrls && goods.imageUrls.length)
      ? goods.imageUrls
      : ((goods && (goods.coverUrl || goods.coverText)) ? [goods.coverUrl || goods.coverText] : [])
    const categoryIndex = Math.max(goodsOptions.CATEGORY_OPTIONS.indexOf(category), 0)
    const visibilityIndex = goodsOptions.findIndexByValue(goodsOptions.VISIBILITY_OPTIONS, visibility, 0)
    const rewardTypeIndex = goodsOptions.findIndexByValue(goodsOptions.REWARD_TYPE_OPTIONS, rewardType, 0)
    const deliveryTypeIndex = goodsOptions.findIndexByValue(goodsOptions.DELIVERY_TYPE_OPTIONS, deliveryType, 0)

    this.setData({
      goodsId: (goods && goods.id) || "demo-goods-1",
      goodsStatus: (goods && goods.reviewStatus) || "draft",
      goodsStatusLabel: meta.label,
      categoryIndex,
      visibilityIndex,
      rewardTypeIndex,
      deliveryTypeIndex,
      visibilityLabel: goodsOptions.VISIBILITY_OPTIONS[visibilityIndex].label,
      rewardTypeLabel: goodsOptions.REWARD_TYPE_OPTIONS[rewardTypeIndex].label,
      rewardSuffix: goodsOptions.REWARD_TYPE_OPTIONS[rewardTypeIndex].suffix,
      deliveryTypeLabel: goodsOptions.DELIVERY_TYPE_OPTIONS[deliveryTypeIndex].label,
      "form.name": (goods && goods.name) || "示例商品",
      "form.price": (goods && goods.price) || "99.00",
      "form.stock": String((goods && goods.stock) || "12"),
      "form.category": category,
      "form.imageUrls": imageUrls.slice(0, 5),
      "form.coverUrl": imageUrls[0] || "",
      "form.visibility": visibility,
      "form.deliveryType": deliveryType,
      "form.shippingScope": (goods && goods.shippingScope) || (deliveryType === "express" ? goodsOptions.DEFAULT_SHIPPING_SCOPE : ""),
      "form.shippingRegion": (goods && goods.shippingRegion) || (deliveryType === "express" ? goodsOptions.DEFAULT_SHIPPING_REGION : ""),
      "form.canDistribute": true,
      "form.rewardType": rewardType,
      "form.bonusAmount": (goods && goods.bonusAmount) || "",
      "form.intro": (goods && goods.intro) || "这是一个用于跑通编辑链路的示例商品。"
    })
  },

  handleInput(e) {
    const field = e.currentTarget.dataset.field
    if (!field) return

    this.setData({
      [`form.${field}`]: e.detail.value
    })
  },

  handleCategoryChange(e) {
    const index = Number(e.detail.value || 0)
    this.setData({
      categoryIndex: index,
      "form.category": goodsOptions.CATEGORY_OPTIONS[index] || goodsOptions.CATEGORY_OPTIONS[0]
    })
  },

  handleVisibilityChange(e) {
    const index = Number(e.detail.value || 0)
    const option = goodsOptions.VISIBILITY_OPTIONS[index] || goodsOptions.VISIBILITY_OPTIONS[0]
    this.setData({
      visibilityIndex: index,
      visibilityLabel: option.label,
      "form.visibility": option.value
    })
  },

  handleDeliveryTypeChange(e) {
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
    const index = Number(e.detail.value || 0)
    const option = goodsOptions.REWARD_TYPE_OPTIONS[index] || goodsOptions.REWARD_TYPE_OPTIONS[0]
    this.setData({
      rewardTypeIndex: index,
      rewardTypeLabel: option.label,
      rewardSuffix: option.suffix,
      "form.rewardType": option.value
    })
  },

  chooseGoodsImages() {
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
    const index = Number(e.currentTarget.dataset.index)
    const imageUrls = this.data.form.imageUrls.filter((_, itemIndex) => itemIndex !== index)
    this.setData({
      "form.imageUrls": imageUrls,
      "form.coverUrl": imageUrls[0] || ""
    })
  },

  buildGoodsForm() {
    const form = this.data.form
    return {
      name: form.name,
      price: form.price,
      stock: form.stock,
      category: form.category,
      imageUrls: form.imageUrls,
      coverUrl: form.imageUrls[0] || form.coverUrl,
      coverText: form.imageUrls[0] || form.coverUrl,
      visibility: form.visibility,
      deliveryType: form.deliveryType,
      shippingScope: form.deliveryType === "express" ? (form.shippingScope || goodsOptions.DEFAULT_SHIPPING_SCOPE) : "",
      shippingRegion: form.deliveryType === "express" ? form.shippingRegion : "",
      canDistribute: true,
      rewardType: form.rewardType,
      bonusAmount: form.bonusAmount,
      intro: form.intro
    }
  },

  async updateGoods(reviewStatus) {
    const result = await goodsCloudService.saveGoods(
      this.buildGoodsForm(),
      reviewStatus,
      this.data.goodsId
    )
    const goods = result.goods
    const meta = reviewConfig.getReviewStatusMeta(goods.reviewStatus)

    this.setData({
      goodsId: goods.id,
      goodsStatus: goods.reviewStatus,
      goodsStatusLabel: meta.label
    })

    return result
  },

  async handleSaveDraft() {
    wx.showLoading({ title: "保存中..." })
    try {
      await this.updateGoods("draft")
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
    wx.showLoading({ title: "校验中..." })
    try {
      await this.updateGoods("approved")
      wx.hideLoading()
      wx.showToast({
        title: "系统校验通过",
        icon: "success"
      })
      wx.navigateTo({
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

  handleReviewStatus() {
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_review_status/merchant_goods_review_status?id=${this.data.goodsId}`
    })
  },

  async handleDelete() {
    wx.showLoading({ title: "处理中..." })
    const result = await goodsCloudService.softDeleteGoods(this.data.goodsId)
    wx.hideLoading()
    wx.showToast({
      title: result.ok ? "商品已退场" : "已本地退场，云端未成功",
      icon: "none"
    })
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_goods_list/merchant_goods_list"
    })
  },

  handleBackToList() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_goods_list/merchant_goods_list"
    })
  },

  handleBackToWarehouse() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_warehouse_goods/merchant_warehouse_goods"
    })
  }
})
