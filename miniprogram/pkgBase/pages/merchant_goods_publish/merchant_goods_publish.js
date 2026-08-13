const goodsCloudService = require("../../services/goods-cloud-service")
const merchantCloudService = require("../../services/merchant-cloud-service")
const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")
const imageUploadUtils = require("../../../shared/utils/image-upload-utils")
const goodsOptions = require("../../config/goods-form-options")

const MAX_GOODS_IMAGES = 6

const DELIVERY_DETAIL_FIELDS = [
  "pickupAddress",
  "pickupContactPhone",
  "expressFreight",
  "shippingRegion",
  "deliveryFee",
  "freeShippingThreshold",
  "deliveryTimeNote",
  "excludedRegion",
  "onlineDeliveryMethod",
  "onlineUseNote"
]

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

function getGoodsPublishIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  const activeSubject = activeSubjectService.readActiveSubject()
  const isPartnerSubject = activeSubjectService.isEntitySubject(activeSubject) ||
    activeSubjectService.isStoreSubject(activeSubject)
  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: (!!fcId || isPartnerSubject) && !forceVisitorMode
  }
}

Page({
  data: {
    goodsId: "",
    isEditMode: false,
    pageTitle: "发布商品",
    submitButtonText: "提交审核",
    categoryOptions: goodsOptions.CATEGORY_OPTIONS,
    categoryDetailOptions: goodsOptions.CATEGORY_DETAIL_OPTIONS,
    visibilityOptions: goodsOptions.VISIBILITY_OPTIONS,
    deliveryTypeOptions: goodsOptions.DELIVERY_TYPE_OPTIONS,
    purchaseLimitPeriodOptions: [
      { label: "永久", value: "lifetime" },
      { label: "每日", value: "daily" },
      { label: "每月", value: "monthly" }
    ],
    purchaseLimitScopeOptions: [
      { label: "账号", value: "account" },
      { label: "实名手机号", value: "verified_phone" }
    ],
    expressFreightOptions: goodsOptions.EXPRESS_FREIGHT_OPTIONS,
    expressRegionOptions: goodsOptions.EXPRESS_REGION_OPTIONS,
    expressTimeOptions: goodsOptions.EXPRESS_TIME_OPTIONS,
    categoryIndex: 0,
    visibilityIndex: 0,
    deliveryTypeIndex: 0,
    expressFreightIndex: 0,
    expressRegionIndex: 1,
    expressTimeIndex: 1,
    visibilityLabel: "公开",
    deliveryTypeLabel: "到店自提",
    deliverySummary: "到店自提",
    skuModeOptions: [
      { label: "统一规格", value: "uniform" },
      { label: "多规格", value: "single_level" }
    ],
    weightUnitOptions: ["g", "kg"],
    weightUnitIndex: 1,
    skuModeIndex: 0,
    skuSummary: "单规格",
    skuEditorVisible: false,
    priceStockPanelVisible: false,
    categoryPanelVisible: false,
    detailEditorVisible: false,
    detailAddPanelVisible: false,
    purchaseLimitPanelVisible: false,
    purchaseLimitSummary: "不限购",
    purchaseLimitPeriodIndex: 0,
    purchaseLimitScopeIndex: 0,
    focusedField: "",
    detailSummary: "去添加",
    priceDraft: "",
    stockDraft: "",
    form: {
      name: "",
      price: "",
      stock: "",
      specText: "",
      salesUnit: "",
      weight: "",
      weightUnit: "kg",
      skuMode: "single",
      skuStructure: "uniform",
      specGroups: [],
      skuList: [],
      category: goodsOptions.CATEGORY_OPTIONS[0],
      imageUrls: [],
      coverUrl: "",
      visibility: "public",
      deliveryType: "pickup",
      shippingScope: "",
      shippingRegion: "",
      pickupAddress: "",
      pickupContactPhone: "",
      pickupTimeNote: "",
      expressFreight: goodsOptions.DEFAULT_EXPRESS_FREIGHT,
      deliveryFee: "",
      freeShippingThreshold: "",
      deliveryTimeNote: "",
      excludedRegion: "",
      onlineDeliveryMethod: "",
      onlineUseNote: "",
      purchaseLimitEnabled: false,
      perOrderLimit: "",
      totalPurchaseLimit: "",
      purchaseLimitPeriod: "lifetime",
      purchaseLimitScope: "account",
      rewardType: "percentage",
      bonusAmount: "",
      intro: "",
      traceIntro: "",
      detailBlocks: []
    }
  },

  async onLoad(options) {
    if (!await this.ensureGoodsPublishAccess()) return

    const goodsId = String((options && options.id) || "").trim()
    if (!goodsId) {
      await this.offerLatestDraft()
      return
    }

    this.setData({
      goodsId,
      isEditMode: true,
      pageTitle: "编辑商品",
      submitButtonText: "保存上架"
    })
    this.loadEditGoods(goodsId)
  },

  async offerLatestDraft() {
    let drafts = []
    try {
      const list = await goodsCloudService.getGoodsList()
      drafts = (list || [])
        .filter(item => item.reviewStatus === "draft" && !item.isDeleted)
        .sort((a, b) => {
          const bTime = new Date(b.updatedAt || b.createdAt || 0).getTime()
          const aTime = new Date(a.updatedAt || a.createdAt || 0).getTime()
          return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0)
        })
    } catch (error) {
      console.error("读取商品草稿失败：", error)
      return
    }

    const latestDraft = drafts[0]
    if (!latestDraft || !latestDraft.id) return

    wx.showModal({
      title: "发现未完成草稿",
      content: latestDraft.name ? `是否继续编辑“${latestDraft.name}”？` : "是否继续上次未完成的商品？",
      cancelText: "新建商品",
      confirmText: "继续编辑",
      success: res => {
        if (!res.confirm) return
        this.setData({
          goodsId: latestDraft.id,
          isEditMode: true,
          pageTitle: "编辑草稿",
          submitButtonText: "提交审核"
        })
        wx.setNavigationBarTitle({ title: "编辑草稿" })
        this.loadEditGoods(latestDraft.id)
      }
    })
  },

  async ensureGoodsPublishAccess() {
    const identity = getGoodsPublishIdentity()
    if (!identity.canUseFcIdentity) {
      this.showGoodsPublishIdentityGuide(identity)
      return false
    }

    const profile = await merchantCloudService.getMerchantProfile()
    if (profile) return true

    this.showGoodsPublishMerchantGuide()
    return false
  },

  showGoodsPublishIdentityGuide(identity = getGoodsPublishIdentity()) {
    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去登录",
      success: res => {
        if (!res.confirm) {
          wx.navigateBack()
          return
        }

        if (identity.forceVisitorMode && identity.fcId) {
          userStateService.clearForceVisitorMode()
        }

        wx.navigateTo({
          url: identity.forceVisitorMode && identity.fcId
            ? "/pages/register/register" : "/pages/register/register"
        })
      }
    })
  },

  showGoodsPublishMerchantGuide() {
    wx.showModal({
      title: "需要商户身份",
      content: "开通商户身份后，才能发布商品。",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去开通",
      success: res => {
        if (res.confirm) {
          wx.navigateTo({
            url: "/pkgBase/pages/merchant_store_create/merchant_store_create"
          })
          return
        }

        wx.navigateBack()
      }
    })
  },

  showMerchantQualificationGuide() {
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
      }
    })
  },

  async ensureMerchantQualificationForPublish() {
    const profile = await merchantCloudService.getMerchantProfile()
    const check = merchantCloudService.checkMerchantQualification(profile)
    if (check.ok) return true

    this.showMerchantQualificationGuide()
    return false
  },

  async loadEditGoods(goodsId) {
    wx.showLoading({ title: "读取中..." })

    try {
      const goods = await goodsCloudService.getGoodsById(goodsId)
      wx.hideLoading()

      if (!goods) {
        wx.showToast({ title: "商品不存在", icon: "none" })
        return
      }

      this.fillGoodsForm(goods)
    } catch (error) {
      wx.hideLoading()
      console.error("读取编辑商品失败：", error)
      wx.showToast({ title: "读取失败", icon: "none" })
    }
  },

  fillGoodsForm(goods) {
    const normalizedCategory = goodsOptions.normalizeCategory(goods.category)
    const categoryIndex = Math.max(0, goodsOptions.CATEGORY_OPTIONS.indexOf(normalizedCategory))
    const visibilityIndex = goodsOptions.findIndexByValue(goodsOptions.VISIBILITY_OPTIONS, goods.visibility, 0)
    const deliveryTypeIndex = goodsOptions.findIndexByValue(goodsOptions.DELIVERY_TYPE_OPTIONS, goods.deliveryType, 0)
    const savedRewardType = goods.rewardType || goods.reward_type || ""
    const imageUrls = Array.isArray(goods.imageUrls)
      ? goods.imageUrls.filter(Boolean).slice(0, MAX_GOODS_IMAGES)
      : (goods.coverUrl ? [goods.coverUrl] : [])
    const detailBlocks = Array.isArray(goods.detailBlocks) ? goods.detailBlocks : []
    const rawSpecGroups = Array.isArray(goods.specGroups) ? goods.specGroups : (Array.isArray(goods.spec_groups) ? goods.spec_groups : [])
    const rawSkuList = Array.isArray(goods.skuList) ? goods.skuList : (Array.isArray(goods.sku_list) ? goods.sku_list : [])
    const isLegacyCombined = rawSpecGroups.length > 1 || goods.skuStructure === "multi_level" || goods.sku_structure === "multi_level"
    const legacyValues = isLegacyCombined
      ? rawSkuList.map((item, index) => ({
        valueId: `legacy_${item.skuId || item.sku_id || index}`,
        name: item.label || (item.optionLabels || item.option_labels || []).join(" / ") || `规格${index + 1}`,
        imageUrl: item.imageUrl || item.image_url || ""
      }))
      : []
    const normalizedSpecGroups = isLegacyCombined
      ? [{ specId: "legacy_flattened_spec", name: "规格", values: legacyValues }]
      : rawSpecGroups
    const normalizedSkuList = isLegacyCombined
      ? rawSkuList.map((item, index) => {
        const value = legacyValues[index]
        return Object.assign({}, item, {
          optionValueIds: [value.valueId],
          optionLabels: [value.name],
          label: value.name,
          imageUrl: value.imageUrl || item.imageUrl || item.image_url || ""
        })
      })
      : rawSkuList
    const form = Object.assign({}, this.data.form, {
      name: goods.name || "",
      price: goods.price || "",
      stock: goods.stock || "",
      specText: goods.specText || goods.spec_text || "",
      salesUnit: goods.salesUnit || goods.sales_unit || "",
      weight: goods.weight || "",
      weightUnit: goods.weightUnit === "g" || goods.weight_unit === "g" ? "g" : "kg",
      skuMode: isLegacyCombined || goods.skuMode === "multi" || goods.sku_mode === "multi" ? "multi" : "single",
      skuStructure: isLegacyCombined || goods.skuMode === "multi" || goods.sku_mode === "multi" ? "single_level" : "uniform",
      specGroups: normalizedSpecGroups,
      skuList: normalizedSkuList,
      category: goodsOptions.CATEGORY_OPTIONS[categoryIndex] || goodsOptions.CATEGORY_OPTIONS[0],
      imageUrls,
      coverUrl: imageUrls[0] || goods.coverUrl || "",
      visibility: goods.visibility || "public",
      deliveryType: goods.deliveryType || "pickup",
      shippingScope: goods.shippingScope || "",
      shippingRegion: goods.shippingRegion || "",
      pickupAddress: goods.pickupAddress || "",
      pickupContactPhone: goods.pickupContactPhone || goods.pickup_contact_phone || "",
      pickupTimeNote: goods.pickupTimeNote || "",
      expressFreight: goods.expressFreight || goodsOptions.DEFAULT_EXPRESS_FREIGHT,
      deliveryFee: goods.deliveryFee || "",
      freeShippingThreshold: goods.freeShippingThreshold || goods.free_shipping_threshold || "",
      deliveryTimeNote: goods.deliveryTimeNote || "",
      excludedRegion: goods.excludedRegion || "",
      onlineDeliveryMethod: goods.onlineDeliveryMethod || goods.online_delivery_method || "",
      onlineUseNote: goods.onlineUseNote || goods.online_use_note || "",
      purchaseLimitEnabled: goods.purchaseLimitEnabled === true || goods.purchase_limit_enabled === true,
      perOrderLimit: goods.perOrderLimit || goods.per_order_limit || "",
      totalPurchaseLimit: goods.totalPurchaseLimit || goods.total_purchase_limit || "",
      purchaseLimitPeriod: goods.purchaseLimitPeriod || goods.purchase_limit_period || "lifetime",
      purchaseLimitScope: goods.purchaseLimitScope || goods.purchase_limit_scope || "account",
      rewardType: "percentage",
      bonusAmount: savedRewardType === "percentage" ? (goods.bonusAmount || "") : "",
      intro: goods.intro || "",
      traceIntro: goods.traceIntro || goods.trace_intro || "",
      detailBlocks
    })
    const expressFreightIndex = this.findOptionIndexByLabel(goodsOptions.EXPRESS_FREIGHT_OPTIONS, form.expressFreight, 0)
    const expressRegionIndex = this.findOptionIndexByLabel(goodsOptions.EXPRESS_REGION_OPTIONS, form.shippingRegion, 1)
    const expressTimeIndex = this.findOptionIndexByLabel(goodsOptions.EXPRESS_TIME_OPTIONS, form.deliveryTimeNote, 1)
    if (form.deliveryType === "express") {
      const expressRegionOption = goodsOptions.EXPRESS_REGION_OPTIONS[expressRegionIndex]
      form.shippingScope = expressRegionOption ? expressRegionOption.value : goodsOptions.DEFAULT_SHIPPING_SCOPE
    }

    this.setData({
      categoryIndex,
      visibilityIndex,
      deliveryTypeIndex,
      expressFreightIndex,
      expressRegionIndex,
      expressTimeIndex,
      visibilityLabel: goodsOptions.getLabelByValue(goodsOptions.VISIBILITY_OPTIONS, form.visibility, 0),
      deliveryTypeLabel: this.getDeliveryLabel(form.deliveryType),
      deliverySummary: this.getDeliverySummary(form),
      skuModeIndex: Math.max(0, this.data.skuModeOptions.findIndex(item => item.value === form.skuStructure)),
      weightUnitIndex: form.weightUnit === "g" ? 0 : 1,
      skuSummary: this.getSkuSummary(form),
      purchaseLimitSummary: this.getPurchaseLimitSummary(form),
      purchaseLimitPeriodIndex: Math.max(0, this.data.purchaseLimitPeriodOptions.findIndex(item => item.value === form.purchaseLimitPeriod)),
      purchaseLimitScopeIndex: Math.max(0, this.data.purchaseLimitScopeOptions.findIndex(item => item.value === form.purchaseLimitScope)),
      detailSummary: this.getDetailSummary(detailBlocks),
      form
    })
  },

  handleInput(e) {
    const field = e.currentTarget.dataset.field
    if (!field) return

    this.setData({
      [`form.${field}`]: e.detail.value
    })

    if (DELIVERY_DETAIL_FIELDS.indexOf(field) >= 0) {
      const form = Object.assign({}, this.data.form, {
        [field]: e.detail.value
      })
      this.setData({
        deliverySummary: this.getDeliverySummary(form)
      })
    }
  },

  getSkuSummary(form = this.data.form) {
    if (form.skuMode !== "multi") return "统一规格"
    const groups = Array.isArray(form.specGroups) ? form.specGroups : []
    const list = Array.isArray(form.skuList) ? form.skuList : []
    const structureLabel = "多规格"
    if (!groups.length || !list.length) return `${structureLabel}，待设置`
    return `${structureLabel} · ${list.length}个组合`
  },

  handleSkuModeChange(e) {
    triggerLightHaptic()
    const index = Number(e.detail.value || 0)
    const option = this.data.skuModeOptions[index] || this.data.skuModeOptions[0]
    const isUniform = option.value === "uniform"
    const patch = {
      skuModeIndex: index,
      "form.skuMode": isUniform ? "single" : "multi",
      "form.skuStructure": option.value
    }
    if (isUniform) {
      patch.skuSummary = "统一规格"
      this.setData(patch)
      return
    }
    patch["form.rewardType"] = "percentage"
    patch.skuSummary = this.getSkuSummary(Object.assign({}, this.data.form, {
      skuMode: "multi",
      skuStructure: option.value
    }))
    this.setData(patch, () => {
      if (switchingFixedRewardToMulti) {
        wx.showToast({ title: "多规格请重新填写奖励比例", icon: "none" })
      }
      this.openSkuEditorPage()
    })
  },

  handleUniformWeightUnitChange(e) {
    const index = Number(e.detail.value || 0)
    const weightUnit = this.data.weightUnitOptions[index] || "kg"
    this.setData({
      weightUnitIndex: index,
      "form.weightUnit": weightUnit
    })
  },

  openSkuEditor() {
    triggerLightHaptic()
    if (this.data.form.skuMode !== "multi") return
    this.openSkuEditorPage()
  },

  openSkuEditorPage() {
    const form = this.data.form
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_goods_sku_editor/merchant_goods_sku_editor",
      success: res => {
        res.eventChannel.emit("initSkuEditor", {
          skuMode: form.skuMode,
          skuStructure: form.skuStructure,
          specGroups: form.specGroups || [],
          skuList: form.skuList || []
        })
        res.eventChannel.on("skuSaved", result => {
          if (!result) return
          this.setData({
            "form.skuMode": result.skuMode,
            "form.skuStructure": result.skuStructure,
            "form.specGroups": result.specGroups,
            "form.skuList": result.skuList,
            "form.price": result.price,
            "form.stock": result.stock,
            skuSummary: result.skuSummary
          })
        })
      }
    })
  },

  closeSkuEditor() {
    triggerLightHaptic()
    this.setData({ skuEditorVisible: false })
    wx.setNavigationBarTitle({ title: this.data.pageTitle || "发布商品" })
  },

  createSpecId(prefix) {
    return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 10000)}`
  },

  addSpecGroup() {
    triggerLightHaptic()
    const groups = Array.isArray(this.data.form.specGroups) ? this.data.form.specGroups.slice() : []
    const maxGroups = 1
    if (groups.length >= maxGroups) {
      wx.showToast({
        title: "当前多规格使用一组规格名称",
        icon: "none"
      })
      return
    }
    wx.showModal({
      title: "添加规格分类",
      editable: true,
      placeholderText: "例如：颜色、尺码、容量",
      confirmText: "添加",
      success: res => {
        const name = String(res.content || "").trim()
        if (!res.confirm) return
        if (!name) {
          wx.showToast({ title: "请输入规格名称", icon: "none" })
          return
        }
        if (groups.some(item => item.name === name)) {
          wx.showToast({ title: "规格名称不能重复", icon: "none" })
          return
        }
        groups.push({
          specId: this.createSpecId("spec"),
          name: name.slice(0, 8),
          values: []
        })
        this.setData({ "form.specGroups": groups })
        this.rebuildSkuList(groups)
      }
    })
  },

  addSingleLevelModel() {
    triggerLightHaptic()
    const groups = Array.isArray(this.data.form.specGroups) ? this.data.form.specGroups.slice(0, 1) : []
    const group = groups[0] || {
      specId: this.createSpecId("spec"),
      name: "规格",
      values: []
    }
    const values = Array.isArray(group.values) ? group.values.slice() : []
    if (values.length >= 100) {
      wx.showToast({ title: "规格最多 100 个", icon: "none" })
      return
    }
    values.push({
      valueId: this.createSpecId("value"),
      name: "",
      imageUrl: ""
    })
    groups[0] = Object.assign({}, group, { values })
    this.setData({ "form.specGroups": groups })
    this.rebuildSkuList(groups)
  },

  handleSingleLevelNameInput(e) {
    const index = Number(e.currentTarget.dataset.index)
    const name = String(e.detail.value || "").slice(0, 16)
    const groups = this.data.form.specGroups.slice(0, 1)
    const group = groups[0]
    if (!group || !group.values || !group.values[index]) return
    const values = group.values.slice()
    values[index] = Object.assign({}, values[index], { name })
    groups[0] = Object.assign({}, group, { values })
    const skuList = this.data.form.skuList.slice()
    if (skuList[index]) {
      skuList[index] = Object.assign({}, skuList[index], {
        optionLabels: [name],
        label: name
      })
    }
    this.setData({
      "form.specGroups": groups,
      "form.skuList": skuList
    })
  },

  renameSpecGroup(e) {
    const groupIndex = Number(e.currentTarget.dataset.groupIndex)
    const groups = this.data.form.specGroups.slice()
    const group = groups[groupIndex]
    if (!group) return
    wx.showModal({
      title: "修改规格名称",
      editable: true,
      content: group.name || "",
      placeholderText: "例如：颜色、尺码",
      success: res => {
        const name = String(res.content || "").trim()
        if (!res.confirm || !name) return
        groups[groupIndex] = Object.assign({}, group, { name: name.slice(0, 8) })
        this.setData({ "form.specGroups": groups })
        this.rebuildSkuList(groups)
      }
    })
  },

  removeSpecGroup(e) {
    triggerLightHaptic()
    const groupIndex = Number(e.currentTarget.dataset.groupIndex)
    const groups = this.data.form.specGroups.filter((_, index) => index !== groupIndex)
    this.setData({ "form.specGroups": groups })
    this.rebuildSkuList(groups)
  },

  addSpecValue(e) {
    triggerLightHaptic()
    const groupIndex = Number(e.currentTarget.dataset.groupIndex)
    const groups = this.data.form.specGroups.slice()
    const group = groups[groupIndex]
    if (!group) return
    const values = Array.isArray(group.values) ? group.values.slice() : []
    if (values.length >= 12) {
      wx.showToast({ title: "每组最多 12 个规格值", icon: "none" })
      return
    }
    wx.showModal({
      title: `添加${group.name}`,
      editable: true,
      placeholderText: "请输入规格值",
      confirmText: "添加",
      success: res => {
        const name = String(res.content || "").trim()
        if (!res.confirm) return
        if (!name) {
          wx.showToast({ title: "请输入规格值", icon: "none" })
          return
        }
        if (values.some(item => item.name === name)) {
          wx.showToast({ title: "规格值不能重复", icon: "none" })
          return
        }
        const otherGroup = groups.find((_, index) => index !== groupIndex)
        const otherCount = otherGroup && Array.isArray(otherGroup.values) && otherGroup.values.length
          ? otherGroup.values.length
          : 1
        if ((values.length + 1) * otherCount > 100) {
          wx.showToast({ title: "规格组合最多 100 个", icon: "none" })
          return
        }
        values.push({
          valueId: this.createSpecId("value"),
          name: name.slice(0, 16),
          imageUrl: ""
        })
        groups[groupIndex] = Object.assign({}, group, { values })
        this.setData({ "form.specGroups": groups })
        this.rebuildSkuList(groups)
      }
    })
  },

  removeSpecValue(e) {
    triggerLightHaptic()
    const groupIndex = Number(e.currentTarget.dataset.groupIndex)
    const valueIndex = Number(e.currentTarget.dataset.valueIndex)
    const groups = this.data.form.specGroups.slice()
    const group = groups[groupIndex]
    if (!group) return
    groups[groupIndex] = Object.assign({}, group, {
      values: (group.values || []).filter((_, index) => index !== valueIndex)
    })
    this.setData({ "form.specGroups": groups })
    this.rebuildSkuList(groups)
  },

  chooseSpecValueImage(e) {
    triggerLightHaptic()
    const groupIndex = Number(e.currentTarget.dataset.groupIndex)
    const valueIndex = Number(e.currentTarget.dataset.valueIndex)
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: async res => {
        const file = res.tempFiles && res.tempFiles[0]
        if (!file || !file.tempFilePath) return
        wx.showLoading({ title: "上传中..." })
        const uploadPath = await imageUploadUtils.optimizeImageForDisplay(file.tempFilePath, {
          maxLongEdge: 1200,
          quality: 0.82
        })
        const fileID = await this.uploadGoodsImage(uploadPath)
        wx.hideLoading()
        if (!fileID) {
          wx.showToast({ title: "图片上传失败", icon: "none" })
          return
        }
        const groups = this.data.form.specGroups.slice()
        const group = groups[groupIndex]
        if (!group || !group.values || !group.values[valueIndex]) return
        const values = group.values.slice()
        values[valueIndex] = Object.assign({}, values[valueIndex], { imageUrl: fileID })
        groups[groupIndex] = Object.assign({}, group, { values })
        this.setData({ "form.specGroups": groups })
        this.rebuildSkuList(groups)
      }
    })
  },

  rebuildSkuList(groupsInput) {
    const groups = Array.isArray(groupsInput) ? groupsInput : []
    const validGroups = groups.filter(group => Array.isArray(group.values) && group.values.length)
    const oldList = Array.isArray(this.data.form.skuList) ? this.data.form.skuList : []
    const oldMap = {}
    oldList.forEach(item => {
      oldMap[(item.optionValueIds || []).join("|")] = item
    })
    let combinations = [[]]
    validGroups.forEach(group => {
      const next = []
      combinations.forEach(base => {
        group.values.forEach(value => next.push(base.concat([value])))
      })
      combinations = next
    })
    const skuList = validGroups.length === groups.length && groups.length
      ? combinations.slice(0, 100).map(values => {
        const optionValueIds = values.map(value => value.valueId)
        const key = optionValueIds.join("|")
        const old = oldMap[key] || {}
        return Object.assign({
          skuId: old.skuId || this.createSpecId("sku"),
          optionValueIds,
          optionLabels: values.map(value => value.name),
          label: values.map(value => value.name).join(" / "),
          price: old.price || "",
          stock: old.stock || "",
          weight: old.weight || "",
          weightUnit: old.weightUnit || "kg",
          packageLength: old.packageLength || "",
          packageWidth: old.packageWidth || "",
          packageHeight: old.packageHeight || "",
          imageUrl: values.map(value => value.imageUrl).find(Boolean) || old.imageUrl || "",
          status: old.status || "onshelf"
        }, old, {
          optionValueIds,
          optionLabels: values.map(value => value.name),
          label: values.map(value => value.name).join(" / "),
          imageUrl: values.map(value => value.imageUrl).find(Boolean) || old.imageUrl || ""
        })
      })
      : []
    this.setData({
      "form.skuList": skuList,
      skuSummary: this.getSkuSummary(Object.assign({}, this.data.form, {
        skuMode: "multi",
        specGroups: groups,
        skuList
      }))
    })
  },

  handleSkuFieldInput(e) {
    const index = Number(e.currentTarget.dataset.index)
    const field = e.currentTarget.dataset.field
    const skuList = this.data.form.skuList.slice()
    if (!skuList[index] || !field) return
    skuList[index] = Object.assign({}, skuList[index], { [field]: e.detail.value })
    this.setData({ "form.skuList": skuList })
  },

  handleSkuWeightUnitChange(e) {
    const index = Number(e.currentTarget.dataset.index)
    const valueIndex = Number(e.detail.value || 0)
    const skuList = this.data.form.skuList.slice()
    if (!skuList[index]) return
    skuList[index] = Object.assign({}, skuList[index], {
      weightUnit: valueIndex === 0 ? "g" : "kg"
    })
    this.setData({ "form.skuList": skuList })
  },

  batchSetSkuValues() {
    triggerLightHaptic()
    wx.showModal({
      title: "批量设置价格",
      editable: true,
      placeholderText: "请输入统一价格",
      confirmText: "下一步",
      success: priceRes => {
        const price = String(priceRes.content || "").trim()
        if (!priceRes.confirm) return
        if (!this.isPositiveNumber(price)) {
          wx.showToast({ title: "请输入有效价格", icon: "none" })
          return
        }
        wx.showModal({
          title: "批量设置库存",
          editable: true,
          placeholderText: "请输入每个组合库存",
          confirmText: "确定",
          success: stockRes => {
            const stock = String(stockRes.content || "").trim()
            if (!stockRes.confirm) return
            const stockNumber = Number(stock)
            if (!Number.isInteger(stockNumber) || stockNumber < 0) {
              wx.showToast({ title: "请输入有效库存", icon: "none" })
              return
            }
            wx.showModal({
              title: "批量设置重量",
              editable: true,
              placeholderText: "选填，单位 kg",
              confirmText: "确定",
              success: weightRes => {
                if (!weightRes.confirm) return
                const weight = String(weightRes.content || "").trim()
                if (weight && (!Number.isFinite(Number(weight)) || Number(weight) < 0)) {
                  wx.showToast({ title: "请输入有效重量", icon: "none" })
                  return
                }
                const skuList = this.data.form.skuList.map(item => Object.assign({}, item, {
                  price,
                  stock,
                  weight
                }))
                this.setData({ "form.skuList": skuList })
              }
            })
          }
        })
      }
    })
  },

  handleSkuSecondaryAction() {
    if (this.data.form.skuStructure === "single_level") {
      if (!this.data.form.skuList.length) {
        wx.showToast({ title: "请先添加规格", icon: "none" })
        return
      }
      this.batchSetSkuValues()
      return
    }
    this.closeSkuEditor()
  },

  saveSkuEditor() {
    triggerLightHaptic()
    const groups = this.data.form.specGroups || []
    const skuList = this.data.form.skuList || []
    if (!groups.length || groups.some(group => !group.name || !group.values || !group.values.length)) {
      wx.showToast({ title: "请完整设置规格分类和规格值", icon: "none" })
      return
    }
    if (!skuList.length) {
      wx.showToast({ title: "请生成规格组合", icon: "none" })
      return
    }
    const invalid = skuList.find(item => {
      const weight = String(item.weight || "").trim()
      const sizes = [item.packageLength, item.packageWidth, item.packageHeight]
      return !String(item.label || "").trim() ||
        !this.isPositiveNumber(item.price) ||
        !Number.isInteger(Number(item.stock)) ||
        Number(item.stock) < 0 ||
        (weight && (!Number.isFinite(Number(weight)) || Number(weight) < 0)) ||
        sizes.some(value => String(value || "").trim() && (!Number.isFinite(Number(value)) || Number(value) < 0))
    })
    if (invalid) {
      wx.showToast({ title: "请补全规格、价格和库存", icon: "none" })
      return
    }
    const prices = skuList.map(item => Number(item.price))
    const stock = skuList.reduce((sum, item) => sum + Number(item.stock || 0), 0)
    const minPrice = Math.min.apply(null, prices)
    const maxPrice = Math.max.apply(null, prices)
    this.setData({
      "form.price": String(minPrice),
      "form.stock": String(stock),
      skuSummary: `${skuList.length}个组合 · RMB ${minPrice}${minPrice === maxPrice ? "" : `-${maxPrice}`} · 库存${stock}`,
      skuEditorVisible: false
    })
    wx.setNavigationBarTitle({ title: this.data.pageTitle || "发布商品" })
  },

  getPurchaseLimitSummary(form = this.data.form) {
    if (!form.purchaseLimitEnabled) return "不限购"
    const scope = form.purchaseLimitScope === "verified_phone" ? "同一实名手机号" : "同一账号"
    const periodMap = { lifetime: "永久", daily: "每日", monthly: "每月" }
    const total = Number(form.totalPurchaseLimit || form.perOrderLimit || 1)
    return `${scope}${periodMap[form.purchaseLimitPeriod] || "永久"}限购 ${total} 件`
  },

  openPurchaseLimitPanel() {
    triggerLightHaptic()
    this.setData({ purchaseLimitPanelVisible: true })
  },

  closePurchaseLimitPanel() {
    this.setData({
      purchaseLimitPanelVisible: false,
      purchaseLimitSummary: this.getPurchaseLimitSummary()
    })
  },

  stopPurchaseLimitPanelTap() {},

  handlePurchaseLimitEnabledChange(e) {
    const enabled = !!(e && e.detail && e.detail.value)
    this.setData({
      "form.purchaseLimitEnabled": enabled,
      "form.perOrderLimit": enabled ? (this.data.form.perOrderLimit || "1") : "",
      "form.totalPurchaseLimit": enabled ? (this.data.form.totalPurchaseLimit || "1") : ""
    })
  },

  handlePurchaseLimitPeriodChange(e) {
    const index = Number(e.detail.value || 0)
    const option = this.data.purchaseLimitPeriodOptions[index] || this.data.purchaseLimitPeriodOptions[0]
    this.setData({
      purchaseLimitPeriodIndex: index,
      "form.purchaseLimitPeriod": option.value
    })
  },

  handlePurchaseLimitScopeChange(e) {
    const index = Number(e.detail.value || 0)
    const option = this.data.purchaseLimitScopeOptions[index] || this.data.purchaseLimitScopeOptions[0]
    this.setData({
      purchaseLimitScopeIndex: index,
      "form.purchaseLimitScope": option.value
    })
  },

  handleFieldFocus(e) {
    const focusedField = e.currentTarget.dataset.focusKey || e.currentTarget.dataset.field || ""
    this.setData({
      focusedField
    })

  },

  handleFieldBlur() {
    this.setData({
      focusedField: ""
    })
  },

  getDeliveryLabel(value) {
    return goodsOptions.getLabelByValue(goodsOptions.DELIVERY_TYPE_OPTIONS, value, 0)
  },

  getDeliverySummary(formData) {
    const form = formData || this.data.form
    return this.getDeliveryLabel(form.deliveryType)
  },

  findOptionIndexByLabel(list, label, fallbackIndex) {
    const text = String(label || "").trim()
    const index = list.findIndex(item => item.label === text || item.value === text)
    return index >= 0 ? index : fallbackIndex
  },

  chooseDeliveryType(e) {
    triggerLightHaptic()
    const deliveryType = e.currentTarget.dataset.deliveryType || "pickup"
    this.applyDeliveryType(deliveryType)
  },

  handleDeliveryTypeChange(e) {
    triggerLightHaptic()
    const index = Number(e.detail.value || 0)
    const option = goodsOptions.DELIVERY_TYPE_OPTIONS[index] || goodsOptions.DELIVERY_TYPE_OPTIONS[0]
    this.applyDeliveryType(option.value || "pickup")
  },

  applyDeliveryType(deliveryType) {
    const currentDeliveryType = this.data.form.deliveryType
    const keepCurrentDetail = currentDeliveryType === deliveryType
    const index = goodsOptions.findIndexByValue(goodsOptions.DELIVERY_TYPE_OPTIONS, deliveryType, 0)
    const patch = {
      deliveryTypeIndex: index,
      deliveryTypeLabel: this.getDeliveryLabel(deliveryType),
      "form.deliveryType": deliveryType
    }

    if (deliveryType === "pickup") {
      patch["form.shippingScope"] = ""
      patch["form.shippingRegion"] = ""
      patch["form.deliveryFee"] = ""
      patch["form.freeShippingThreshold"] = ""
      patch["form.deliveryTimeNote"] = ""
      patch["form.onlineDeliveryMethod"] = ""
      patch["form.onlineUseNote"] = ""
      patch["form.pickupContactPhone"] = keepCurrentDetail && this.data.form.pickupContactPhone
        ? this.data.form.pickupContactPhone
        : ""
      patch["form.pickupTimeNote"] = ""
    } else if (deliveryType === "express") {
      const expressFreightIndex = this.findOptionIndexByLabel(
        goodsOptions.EXPRESS_FREIGHT_OPTIONS,
        keepCurrentDetail ? this.data.form.expressFreight : goodsOptions.DEFAULT_EXPRESS_FREIGHT,
        0
      )
      const expressRegionIndex = this.findOptionIndexByLabel(
        goodsOptions.EXPRESS_REGION_OPTIONS,
        keepCurrentDetail ? this.data.form.shippingRegion : goodsOptions.DEFAULT_SHIPPING_REGION,
        1
      )
      const expressTimeIndex = this.findOptionIndexByLabel(
        goodsOptions.EXPRESS_TIME_OPTIONS,
        keepCurrentDetail ? this.data.form.deliveryTimeNote : goodsOptions.DEFAULT_EXPRESS_TIME_NOTE,
        1
      )

      patch.expressFreightIndex = expressFreightIndex
      patch.expressRegionIndex = expressRegionIndex
      patch.expressTimeIndex = expressTimeIndex
      patch["form.pickupContactPhone"] = ""
      patch["form.shippingScope"] = goodsOptions.DEFAULT_SHIPPING_SCOPE
      patch["form.shippingRegion"] = goodsOptions.EXPRESS_REGION_OPTIONS[expressRegionIndex].label
      patch["form.expressFreight"] = goodsOptions.EXPRESS_FREIGHT_OPTIONS[expressFreightIndex].label
      patch["form.deliveryFee"] = keepCurrentDetail && this.data.form.expressFreight === "固定运费"
        ? this.data.form.deliveryFee
        : ""
      patch["form.freeShippingThreshold"] = keepCurrentDetail && this.data.form.expressFreight === "满额包邮"
        ? this.data.form.freeShippingThreshold
        : ""
      patch["form.deliveryTimeNote"] = goodsOptions.EXPRESS_TIME_OPTIONS[expressTimeIndex].label
      patch["form.onlineDeliveryMethod"] = ""
      patch["form.onlineUseNote"] = ""
    } else if (deliveryType === "online") {
      patch["form.pickupContactPhone"] = ""
      patch["form.shippingScope"] = ""
      patch["form.shippingRegion"] = ""
      patch["form.expressFreight"] = ""
      patch["form.deliveryFee"] = ""
      patch["form.freeShippingThreshold"] = ""
      patch["form.deliveryTimeNote"] = ""
      patch["form.excludedRegion"] = ""
      patch["form.onlineDeliveryMethod"] = keepCurrentDetail && this.data.form.onlineDeliveryMethod
        ? this.data.form.onlineDeliveryMethod
        : "下单后线上发送"
      patch["form.onlineUseNote"] = keepCurrentDetail && this.data.form.onlineUseNote
        ? this.data.form.onlineUseNote
        : ""
    } else {
      patch["form.pickupContactPhone"] = ""
      patch["form.shippingScope"] = "local"
      patch["form.shippingRegion"] = keepCurrentDetail && this.data.form.shippingRegion
        ? this.data.form.shippingRegion
        : goodsOptions.DEFAULT_LOCAL_REGION
      patch["form.deliveryFee"] = keepCurrentDetail && this.data.form.deliveryFee
        ? this.data.form.deliveryFee
        : goodsOptions.DEFAULT_LOCAL_FEE
      patch["form.freeShippingThreshold"] = ""
      patch["form.deliveryTimeNote"] = keepCurrentDetail && this.data.form.deliveryTimeNote
        ? this.data.form.deliveryTimeNote
        : goodsOptions.DEFAULT_LOCAL_TIME_NOTE
      patch["form.onlineDeliveryMethod"] = ""
      patch["form.onlineUseNote"] = ""
    }

    const nextForm = Object.assign({}, this.data.form)
    Object.keys(patch).forEach(key => {
      if (key.indexOf("form.") === 0) {
        nextForm[key.replace("form.", "")] = patch[key]
      }
    })
    patch.deliverySummary = this.getDeliverySummary(nextForm)

    this.setData(patch)
  },

  handleExpressFreightChange(e) {
    triggerLightHaptic()
    const index = Number(e.detail.value || 0)
    const option = goodsOptions.EXPRESS_FREIGHT_OPTIONS[index] || goodsOptions.EXPRESS_FREIGHT_OPTIONS[0]
    const patch = {
      expressFreightIndex: index,
      "form.expressFreight": option.label
    }

    if (option.label !== "固定运费") {
      patch["form.deliveryFee"] = ""
    }

    if (option.label !== "满额包邮") {
      patch["form.freeShippingThreshold"] = ""
    }

    this.setData(patch)
  },

  handleExpressRegionChange(e) {
    triggerLightHaptic()
    const index = Number(e.detail.value || 0)
    const option = goodsOptions.EXPRESS_REGION_OPTIONS[index] || goodsOptions.EXPRESS_REGION_OPTIONS[1]
    const patch = {
      expressRegionIndex: index,
      "form.shippingScope": option.value,
      "form.shippingRegion": option.label
    }
    if (option.value !== "specified") patch["form.excludedRegion"] = ""
    this.setData(patch)
  },

  handleExpressTimeChange(e) {
    triggerLightHaptic()
    const index = Number(e.detail.value || 0)
    const option = goodsOptions.EXPRESS_TIME_OPTIONS[index] || goodsOptions.EXPRESS_TIME_OPTIONS[1]
    this.setData({
      expressTimeIndex: index,
      "form.deliveryTimeNote": option.label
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

  openCategoryPanel() {
    triggerLightHaptic()
    this.setData({
      categoryPanelVisible: true
    })
  },

  closeCategoryPanel() {
    this.setData({
      categoryPanelVisible: false
    })
  },

  stopCategoryPanelTap() {},

  handleCategorySelect(e) {
    triggerLightHaptic()
    const index = Number(e.currentTarget.dataset.index || 0)
    const option = this.data.categoryDetailOptions[index] || this.data.categoryDetailOptions[0]
    const category = option && option.name ? option.name : goodsOptions.CATEGORY_OPTIONS[0]
    const categoryIndex = Math.max(0, goodsOptions.CATEGORY_OPTIONS.indexOf(category))

    this.setData({
      categoryIndex,
      "form.category": category,
      categoryPanelVisible: false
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

  openDetailEditor() {
    triggerLightHaptic()
    wx.setNavigationBarTitle({
      title: "图文详情"
    })
    this.setData({
      detailEditorVisible: true
    })
  },

  closeDetailEditor() {
    triggerLightHaptic()
    this.syncIntroFromDetailBlocks()
    wx.setNavigationBarTitle({
      title: this.data.pageTitle || "发布商品"
    })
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
        const uploadPath = await imageUploadUtils.optimizeImageForDisplay(tempFilePath, {
          maxLongEdge: 1600,
          quality: 0.82
        })
        const fileID = await this.uploadGoodsImage(uploadPath)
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
    const remaining = MAX_GOODS_IMAGES - currentCount

    if (remaining <= 0) {
      wx.showToast({ title: `最多上传 ${MAX_GOODS_IMAGES} 张商品图`, icon: "none" })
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

        const imageUrls = this.data.form.imageUrls.concat(uploaded).slice(0, MAX_GOODS_IMAGES)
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
    const required = [
      { key: "name", label: "商品名称" },
      { key: "price", label: "价格" },
      { key: "stock", label: "库存" },
      { key: "salesUnit", label: "销售单位" },
      { key: "category", label: "分类" },
      { key: "visibility", label: "可见范围" },
      { key: "deliveryType", label: "发货方式" },
      { key: "traceIntro", label: "溯源" }
    ]
    const missing = required.find(item => !String(form[item.key] || "").trim())

    if (missing) {
      wx.showToast({ title: `请补充${missing.label}`, icon: "none" })
      return false
    }

    if (!form.imageUrls.length) {
      wx.showToast({ title: "请至少上传 1 张商品图", icon: "none" })
      return false
    }

    if (form.skuMode === "single" && !String(form.specText || "").trim()) {
      wx.showToast({ title: "请填写销售补充说明", icon: "none" })
      return false
    }
    if (
      form.skuMode === "single" &&
      (!Number.isInteger(Number(form.stock)) || Number(form.stock) < 0)
    ) {
      wx.showToast({ title: "库存只能填写整数", icon: "none" })
      return false
    }
    if (
      form.skuMode === "single" &&
      String(form.weight || "").trim() &&
      (!Number.isFinite(Number(form.weight)) || Number(form.weight) <= 0)
    ) {
      wx.showToast({ title: "请填写有效重量", icon: "none" })
      return false
    }

    if (form.skuMode === "multi") {
      const groups = Array.isArray(form.specGroups) ? form.specGroups : []
      const skuList = Array.isArray(form.skuList) ? form.skuList : []
      if (!groups.length || groups.some(group => !group.values || !group.values.length) || !skuList.length) {
        wx.showToast({ title: "请完成多规格设置", icon: "none" })
        return false
      }
      const invalidSku = skuList.find(item => {
        const weight = String(item.weight || "").trim()
        const sizes = [item.packageLength, item.packageWidth, item.packageHeight]
        return !String(item.label || "").trim() ||
          !this.isPositiveNumber(item.price) ||
          !Number.isInteger(Number(item.stock)) ||
          Number(item.stock) < 0 ||
          (weight && (!Number.isFinite(Number(weight)) || Number(weight) < 0)) ||
          sizes.some(value => String(value || "").trim() && (!Number.isFinite(Number(value)) || Number(value) < 0))
      })
      if (invalidSku) {
        wx.showToast({ title: "请补全所有规格的价格库存", icon: "none" })
        return false
      }
    }

    if ((form.deliveryType === "express" || form.deliveryType === "local") && !String(form.shippingRegion || "").trim()) {
      wx.showToast({ title: "请填写发货地区", icon: "none" })
      return false
    }
    if (
      form.deliveryType === "express" &&
      form.shippingScope === "specified" &&
      !String(form.excludedRegion || "").trim()
    ) {
      wx.showToast({ title: "请输入指定地区", icon: "none" })
      return false
    }

    if (form.deliveryType === "express" && form.expressFreight === "固定运费" && !this.isPositiveNumber(form.deliveryFee)) {
      wx.showToast({ title: "请填写固定运费", icon: "none" })
      return false
    }

    if (form.deliveryType === "express" && form.expressFreight === "满额包邮" && !this.isPositiveNumber(form.freeShippingThreshold)) {
      wx.showToast({ title: "请填写包邮门槛", icon: "none" })
      return false
    }

    if (form.deliveryType === "pickup" && !String(form.pickupAddress || "").trim()) {
      wx.showToast({ title: "请填写自提详细地址", icon: "none" })
      return false
    }

    if (form.deliveryType === "pickup" && !String(form.pickupContactPhone || "").trim()) {
      wx.showToast({ title: "请填写联系电话", icon: "none" })
      return false
    }

    if (form.purchaseLimitEnabled) {
      const perOrderLimit = Number(form.perOrderLimit)
      const totalPurchaseLimit = Number(form.totalPurchaseLimit)
      if (!Number.isInteger(perOrderLimit) || perOrderLimit < 1) {
        wx.showToast({ title: "请填写每单限购数量", icon: "none" })
        return false
      }
      if (!Number.isInteger(totalPurchaseLimit) || totalPurchaseLimit < perOrderLimit) {
        wx.showToast({ title: "累计限购不能小于每单限购", icon: "none" })
        return false
      }
    }

    const rewardRate = String(form.bonusAmount || "").trim()
    if (!/^\d+(\.\d{1,2})?$/.test(rewardRate) || !this.isPositiveNumber(rewardRate)) {
      wx.showToast({ title: "请填写有效奖励比例", icon: "none" })
      return false
    }
    if (Number(rewardRate) > 100) {
      wx.showToast({ title: "奖励比例不能超过100%", icon: "none" })
      return false
    }

    return true
  },

  validateDraftForm() {
    const form = this.data.form
    const hasDraftContent = [
      form.name,
      form.price,
      form.stock,
      form.specText,
      form.bonusAmount,
      form.intro,
      form.traceIntro,
      form.pickupAddress,
      form.pickupContactPhone,
      form.shippingRegion,
      form.deliveryFee,
      form.freeShippingThreshold,
      form.deliveryTimeNote,
      form.excludedRegion,
      form.onlineDeliveryMethod,
      form.onlineUseNote
    ].some(value => String(value || "").trim()) ||
      form.imageUrls.length ||
      this.getCleanDetailBlocks(form.detailBlocks).length

    if (!hasDraftContent) {
      wx.showToast({ title: "请先填写一点商品内容", icon: "none" })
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
      specText: form.skuMode === "single" ? String(form.specText || "").trim() : "",
      salesUnit: String(form.salesUnit || "").trim(),
      weight: form.skuMode === "single" ? String(form.weight || "").trim() : "",
      weightUnit: form.skuMode === "single" ? (form.weightUnit || "kg") : "",
      skuMode: form.skuMode || "single",
      skuStructure: form.skuStructure || (form.skuMode === "multi" ? "single_level" : "uniform"),
      specGroups: form.skuMode === "multi" ? form.specGroups : [],
      skuList: form.skuMode === "multi" ? form.skuList : [],
      category: form.category,
      imageUrls: form.imageUrls,
      coverUrl: form.imageUrls[0] || form.coverUrl,
      coverText: form.imageUrls[0] || form.coverUrl,
      visibility: form.visibility || "public",
      deliveryType: form.deliveryType,
      shippingScope: form.deliveryType === "express"
        ? (form.shippingScope || goodsOptions.DEFAULT_SHIPPING_SCOPE)
        : (form.deliveryType === "local" ? "local" : ""),
      shippingRegion: form.deliveryType === "pickup" ? "" : form.shippingRegion,
      pickupAddress: form.deliveryType === "pickup" ? form.pickupAddress : "",
      pickupContactPhone: form.deliveryType === "pickup" ? form.pickupContactPhone : "",
      pickupTimeNote: "",
      expressFreight: form.deliveryType === "express" ? form.expressFreight : "",
      deliveryFee: form.deliveryType === "local" || (form.deliveryType === "express" && form.expressFreight === "固定运费")
        ? form.deliveryFee
        : "",
      freeShippingThreshold: form.deliveryType === "express" && form.expressFreight === "满额包邮"
        ? form.freeShippingThreshold
        : "",
      deliveryTimeNote: form.deliveryType === "pickup" ? "" : form.deliveryTimeNote,
      excludedRegion: form.deliveryType === "express" ? form.excludedRegion : "",
      onlineDeliveryMethod: form.deliveryType === "online" ? form.onlineDeliveryMethod : "",
      onlineUseNote: form.deliveryType === "online" ? form.onlineUseNote : "",
      purchaseLimitEnabled: form.purchaseLimitEnabled === true,
      perOrderLimit: form.purchaseLimitEnabled ? String(form.perOrderLimit || "1") : "",
      totalPurchaseLimit: form.purchaseLimitEnabled ? String(form.totalPurchaseLimit || form.perOrderLimit || "1") : "",
      purchaseLimitPeriod: form.purchaseLimitEnabled ? (form.purchaseLimitPeriod || "lifetime") : "",
      purchaseLimitScope: form.purchaseLimitEnabled ? (form.purchaseLimitScope || "account") : "",
      rewardType: "percentage",
      canDistribute: true,
      bonusAmount: form.bonusAmount,
      intro: form.intro || (detailBlocks.length ? "商品图文已上传" : ""),
      traceIntro: String(form.traceIntro || "").trim(),
      detailBlocks,
      detailImageUrls,
      status
    }
  },

  async saveWithStatusCloudFirst(reviewStatus, status) {
    const result = await goodsCloudService.saveGoods(this.buildGoodsForm(status), reviewStatus, this.data.goodsId)
    const goodsId = result && result.goods && result.goods.id

    if (goodsId && goodsId !== this.data.goodsId) {
      this.setData({ goodsId })
    }

    return result
  },

  async handleSaveDraft() {
    triggerLightHaptic()
    if (!await this.ensureGoodsPublishAccess()) return
    if (!this.validateDraftForm()) return

    wx.showLoading({ title: "保存中..." })
    try {
      await this.saveWithStatusCloudFirst("draft", "")
      wx.hideLoading()
      wx.showToast({
        title: "草稿已保存",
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
    if (!await this.ensureGoodsPublishAccess()) return
    if (!await this.ensureMerchantQualificationForPublish()) return
    if (!this.validateForm()) return

    wx.showLoading({ title: "校验中..." })
    try {
      await this.saveWithStatusCloudFirst("approved", "onshelf")
      wx.hideLoading()
      wx.showToast({
        title: "已发布上架",
        icon: "success"
      })
      wx.redirectTo({
        url: "/pkgBase/pages/merchant_onshelf_goods/merchant_onshelf_goods"
      })
    } catch (error) {
      wx.hideLoading()
      console.error("商品提交云端保存失败：", error)
      if (error && error.code === goodsCloudService.QUALIFICATION_REQUIRED_CODE) {
        this.showMerchantQualificationGuide()
        return
      }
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
      url: "/pkg/base/hunter_center/hunter_center?scene=self"
    })
  },

  handleBackToList() {
    triggerLightHaptic()
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_goods_list/merchant_goods_list"
    })
  }
})
