const merchantCloudService = require("./merchant-cloud-service")
const reviewConfig = require("../config/goods-review-status")
const lifecycleConfig = require("../config/goods-lifecycle-status")
const goodsFormOptions = require("../config/goods-form-options")
const activeSubjectService = require("../../shared/services/active-subject-service")

const GOODS_COLLECTION = "fc_goods"
const LEGACY_GOODS_STORAGE_KEYS = [
  "pkgbase_goods_list",
  "pkgbase_merchant_goods_list",
  "pkgbase_goods_area_list",
  "pkgbase_goods_records",
  "merchant_goods_list",
  "merchant_goods_records",
  "fc_merchant_goods_list",
  "fc_goods_list"
]

const db = wx.cloud.database()
const QUALIFICATION_REQUIRED_CODE = "MERCHANT_QUALIFICATION_REQUIRED"
const MISSING_GOODS_STORE_ID_CODE = "MISSING_GOODS_STORE_ID"

function normalizeText(value) {
  return String(value || "").trim()
}

function getNow() {
  return new Date().toISOString()
}

function buildQualificationRequiredError(check) {
  const error = new Error((check && check.message) || merchantCloudService.QUALIFICATION_REQUIRED_MESSAGE)
  error.code = QUALIFICATION_REQUIRED_CODE
  error.qualification = check || null
  return error
}

function buildMissingGoodsStoreIdError() {
  const error = new Error("商品缺少所属店铺ID，暂不能上架")
  error.code = MISSING_GOODS_STORE_ID_CODE
  return error
}

function shouldRequireQualificationForSave(form, reviewStatus) {
  const safeReviewStatus = reviewConfig.normalizeReviewStatus(reviewStatus || (form && form.reviewStatus))
  const targetStatus = lifecycleConfig.normalizeGoodsStatus((form && (form.status || form.lifecycleStatus || form.lifecycle_status)) || "")
  return targetStatus === "onshelf" || safeReviewStatus === "pending"
}

function pickFormValue(form, old, key) {
  if (Object.prototype.hasOwnProperty.call(form || {}, key)) {
    return form[key]
  }
  return old ? old[key] : ""
}

function getStoreId() {
  return merchantCloudService.getLocalMerchantId()
}

function getFcId() {
  return merchantCloudService.getCurrentFcId()
}

function isStrictPartnerSubject() {
  const subject = activeSubjectService.readActiveSubject()
  return activeSubjectService.isEntitySubject(subject) || activeSubjectService.isStoreSubject(subject)
}

function isGoodsOwnedByCurrentSubject(record = {}) {
  const storeId = normalizeText(getStoreId())
  if (!storeId) return false
  const ownerIds = [
    record.store_id,
    record.storeId,
    record.merchant_store_id,
    record.merchantStoreId,
    record.merchant_id,
    record.merchantId,
    record.ent_id,
    record.entId,
    record.merchant_entity_id,
    record.merchantEntityId
  ].map(normalizeText).filter(Boolean)
  return ownerIds.includes(storeId)
}

function getGoodsQualificationStoreId(goods, options = {}) {
  const item = goods || {}
  const rawStoreId = normalizeText(
    item.qualificationStoreId ||
    item.rawStoreId ||
    item.rawMerchantId ||
    item.merchant_id ||
    item.merchant_store_id ||
    item.merchantStoreId
  )
  if (rawStoreId) return rawStoreId
  if (!options.allowDisplayedStoreId) return ""
  return normalizeText(item.store_id || item.storeId || item.merchantId)
}

async function resolveQualificationMerchantProfile(goods, options = {}) {
  const storeId = getGoodsQualificationStoreId(goods, options) || (options.allowCurrentStoreFallback ? getStoreId() : "")
  if (!storeId) {
    return {
      storeId: "",
      merchantProfile: null,
      check: merchantCloudService.checkMerchantQualification(null)
    }
  }

  const merchantProfile = await merchantCloudService.getMerchantProfileByStoreId(storeId)
  return {
    storeId,
    merchantProfile,
    check: merchantCloudService.checkMerchantQualification(merchantProfile)
  }
}

async function getRequiredMerchantProfile() {
  const profile = await merchantCloudService.getMerchantProfile()
  if (!profile || !profile.merchantId) return null
  return profile
}

function normalizeVisibility(value) {
  const text = normalizeText(value).toLowerCase()

  if (text === "public" || text === "公开" || text === "公开可见") return "public"
  if (text === "private" || text === "私域" || text === "私密可见") return "private"
  return "private"
}

function isPositiveNumber(value) {
  const num = Number(value)
  return Number.isFinite(num) && num > 0
}

function normalizeDetailBlocks(value) {
  const list = Array.isArray(value) ? value : []

  return list
    .map((item, index) => {
      if (!item || !item.type) return null

      if (item.type === "text") {
        const text = normalizeText(item.text)
        if (!text) return null
        return {
          id: normalizeText(item.id) || `detail_text_${index}`,
          type: "text",
          text
        }
      }

      if (item.type === "image") {
        const url = normalizeText(item.url || item.image_url || item.src)
        if (!url) return null
        return {
          id: normalizeText(item.id) || `detail_image_${index}`,
          type: "image",
          url
        }
      }

      if (item.type === "divider") {
        return {
          id: normalizeText(item.id) || `detail_divider_${index}`,
          type: "divider"
        }
      }

      return null
    })
    .filter(Boolean)
}

function normalizeSpecGroups(value) {
  const groups = Array.isArray(value) ? value : []
  return groups.slice(0, 2).map((group, groupIndex) => ({
    specId: normalizeText(group && (group.specId || group.spec_id)) || `spec_${groupIndex}`,
    name: normalizeText(group && group.name).slice(0, 8),
    values: (Array.isArray(group && group.values) ? group.values : []).slice(0, 12).map((item, valueIndex) => ({
      valueId: normalizeText(item && (item.valueId || item.value_id)) || `value_${groupIndex}_${valueIndex}`,
      name: normalizeText(item && item.name).slice(0, 16),
      imageUrl: normalizeText(item && (item.imageUrl || item.image_url))
    })).filter(item => item.name)
  })).filter(group => group.name)
}

function normalizeSkuList(value) {
  const list = Array.isArray(value) ? value : []
  return list.slice(0, 100).map((item, index) => ({
    skuId: normalizeText(item && (item.skuId || item.sku_id)) || `sku_${index}`,
    optionValueIds: (Array.isArray(item && (item.optionValueIds || item.option_value_ids))
      ? (item.optionValueIds || item.option_value_ids)
      : []).map(id => normalizeText(id)).filter(Boolean),
    optionLabels: (Array.isArray(item && (item.optionLabels || item.option_labels))
      ? (item.optionLabels || item.option_labels)
      : []).map(label => normalizeText(label)).filter(Boolean),
    label: normalizeText(item && item.label),
    price: normalizeText(item && item.price),
    stock: normalizeText(item && item.stock),
    specNote: normalizeText(item && (item.specNote || item.spec_note)),
    weight: normalizeText(item && item.weight),
    weightUnit: normalizeText(item && (item.weightUnit || item.weight_unit)) === "g" ? "g" : "kg",
    packageLength: normalizeText(item && (item.packageLength || item.package_length)),
    packageWidth: normalizeText(item && (item.packageWidth || item.package_width)),
    packageHeight: normalizeText(item && (item.packageHeight || item.package_height)),
    imageUrl: normalizeText(item && (item.imageUrl || item.image_url)),
    status: normalizeText(item && item.status) || "onshelf"
  }))
}

function validateOnshelfGoods(goodsRecord, merchantProfile) {
  const goods = goodsRecord ? normalizeGoodsRecord(goodsRecord) : null
  const hasMerchantProfile = arguments.length >= 2
  const qualificationCheck = hasMerchantProfile
    ? merchantCloudService.checkMerchantQualification(merchantProfile)
    : { ok: true, status: "approved", message: "" }
  const requiredFields = [
    { key: "name", label: "商品名称" },
    { key: "price", label: "价格" },
    { key: "stock", label: "库存" },
    { key: "specText", label: "商品规格" },
    { key: "traceIntro", label: "溯源" },
    { key: "category", label: "分类" },
    { key: "coverUrl", label: "商品图" },
    { key: "visibility", label: "可见范围" },
    { key: "deliveryType", label: "发货方式" }
  ]
  const missingFields = []

  requiredFields.forEach(field => {
    const value = goods && goods[field.key]
    if (value === undefined || value === null || String(value).trim() === "") {
      missingFields.push(field.label)
    }
  })

  const currentReviewStatus = goods ? goods.reviewStatus : ""
  const currentStatus = goods ? goods.status : ""
  const needApproved = currentReviewStatus !== "approved"
  const invalidBonus = !!(goods && !isPositiveNumber(goods.bonusAmount))
  const needShippingRegion = goods && (goods.deliveryType === "express" || goods.deliveryType === "local")
  const invalidShippingRegion = !!(needShippingRegion && !goods.shippingRegion && !goods.shippingScope)

  if (invalidShippingRegion) {
    missingFields.push("发货地区")
  }

  return {
    canOnshelf: !!goods && qualificationCheck.ok && !needApproved && missingFields.length === 0 && !invalidBonus,
    qualificationOk: qualificationCheck.ok,
    qualificationStatus: qualificationCheck.status,
    qualificationMessage: qualificationCheck.message,
    qualificationCheck,
    missingFields,
    needApproved,
    invalidBonus,
    invalidShippingRegion,
    currentReviewStatus,
    currentStatus,
    goods
  }
}

async function getShopNameFallback() {
  const profile = await merchantCloudService.getMerchantProfile()
  const shopName = normalizeText(profile && profile.shopName)
  if (shopName) return shopName
  return "我的会员店"
}

function normalizeGoodsRecord(record) {
  const item = record || {}
  const reviewStatus = reviewConfig.normalizeReviewStatus(item.review_status || item.reviewStatus)
  let status = lifecycleConfig.normalizeGoodsStatus(item.status || item.lifecycle_status || item.lifecycleStatus)
  const rawStoreId = normalizeText(item.store_id || item.storeId || item.merchant_store_id || item.merchantStoreId)
  const rawMerchantId = normalizeText(item.merchant_id || item.merchantId)
  const qualificationStoreId = rawStoreId || rawMerchantId

  if ((item.is_deleted === true || item.isDeleted === true) && !status) {
    status = "deleted"
  }

  if (reviewStatus === "approved" && !status) {
    status = "goods_list"
  }

  const imageUrls = Array.isArray(item.image_urls)
    ? item.image_urls
    : (Array.isArray(item.imageUrls) ? item.imageUrls : [])
  const coverUrl = normalizeText(item.cover_url || item.coverUrl || item.cover_text || imageUrls[0])
  const detailBlocks = normalizeDetailBlocks(item.detail_blocks || item.detailBlocks)
  const detailImageUrls = Array.isArray(item.detail_image_urls)
    ? item.detail_image_urls.map(url => normalizeText(url)).filter(Boolean)
    : detailBlocks.filter(block => block.type === "image").map(block => block.url)

  const normalizedSpecGroups = normalizeSpecGroups(item.spec_groups || item.specGroups)
  const normalizedSkuMode = normalizeText(item.sku_mode || item.skuMode) === "multi" ? "multi" : "single"
  const normalizedSkuStructure = normalizeText(item.sku_structure || item.skuStructure) ||
    (normalizedSkuMode === "multi"
      ? (normalizedSpecGroups.length > 1 ? "multi_level" : "single_level")
      : "uniform")

  return {
    _id: normalizeText(item._id),
    id: normalizeText(item.goods_id || item.id || item._id),
    storeId: rawStoreId || getStoreId(),
    merchantId: rawMerchantId || rawStoreId || getStoreId(),
    qualificationStoreId,
    rawStoreId,
    rawMerchantId,
    shopName: normalizeText(item.shop_name || item.shopName),
    name: normalizeText(item.title || item.name),
    intro: normalizeText(item.intro),
    traceIntro: normalizeText(item.trace_intro || item.traceIntro || item.origin_intro || item.originIntro || item.intro),
    category: normalizeText(item.category),
    coverUrl,
    coverText: normalizeText(item.cover_text || item.coverText || coverUrl),
    imageUrls: imageUrls.length ? imageUrls.map(url => normalizeText(url)).filter(Boolean) : (coverUrl ? [coverUrl] : []),
    detailBlocks,
    detailImageUrls,
    price: normalizeText(item.price),
    stock: normalizeText(item.stock),
    specText: normalizeText(item.spec_text || item.specText || item.subtitle || item.sub),
    salesUnit: normalizeText(item.sales_unit || item.salesUnit),
    weight: normalizeText(item.weight),
    weightUnit: normalizeText(item.weight_unit || item.weightUnit) === "g" ? "g" : "kg",
    skuMode: normalizedSkuMode,
    skuStructure: normalizedSkuStructure,
    specGroups: normalizedSpecGroups,
    skuList: normalizeSkuList(item.sku_list || item.skuList),
    visibility: normalizeVisibility(item.visibility),
    rewardType: normalizeText(item.reward_type || item.rewardType || "fixed"),
    deliveryType: normalizeText(item.delivery_type || item.deliveryType || "pickup"),
    shippingScope: normalizeText(item.shipping_scope || item.shippingScope),
    shippingRegion: normalizeText(item.shipping_region || item.shippingRegion),
    pickupAddress: normalizeText(item.pickup_address || item.pickupAddress),
    pickupContactPhone: normalizeText(item.pickup_contact_phone || item.pickupContactPhone),
    pickupTimeNote: normalizeText(item.pickup_time_note || item.pickupTimeNote),
    expressFreight: normalizeText(item.express_freight || item.expressFreight),
    deliveryFee: normalizeText(item.delivery_fee || item.deliveryFee),
    freeShippingThreshold: normalizeText(item.free_shipping_threshold || item.freeShippingThreshold),
    deliveryTimeNote: normalizeText(item.delivery_time_note || item.deliveryTimeNote),
    excludedRegion: normalizeText(item.excluded_region || item.excludedRegion),
    onlineDeliveryMethod: normalizeText(item.online_delivery_method || item.onlineDeliveryMethod),
    onlineUseNote: normalizeText(item.online_use_note || item.onlineUseNote),
    purchaseLimitEnabled: item.purchase_limit_enabled === true || item.purchaseLimitEnabled === true,
    perOrderLimit: normalizeText(item.per_order_limit || item.perOrderLimit),
    totalPurchaseLimit: normalizeText(item.total_purchase_limit || item.totalPurchaseLimit),
    purchaseLimitPeriod: normalizeText(item.purchase_limit_period || item.purchaseLimitPeriod || "lifetime"),
    purchaseLimitScope: normalizeText(item.purchase_limit_scope || item.purchaseLimitScope || "account"),
    canDistribute: item.can_distribute === true || item.canDistribute === true,
    bonusAmount: normalizeText(item.bonus_amount || item.bonusAmount),
    reviewStatus,
    status,
    isDeleted: item.is_deleted === true || item.isDeleted === true || status === "deleted",
    lifecycleStatus: normalizeText(item.lifecycle_status || item.lifecycleStatus || status),
    deletedAt: item.deleted_at || item.deletedAt || "",
    deleteReason: normalizeText(item.delete_reason || item.deleteReason),
    originalStatus: normalizeText(item.original_status || item.originalStatus),
    recommendValue: normalizeText(item.recommend_value || item.recommendValue || item.total_recommend || item.totalRecommend),
    reviewCount: normalizeText(item.review_count || item.reviewCount || item.unique_review_user_count || item.uniqueReviewUserCount),
    orderCount: normalizeText(item.order_count || item.orderCount || item.sold_count || item.soldCount || item.total_sales || item.totalSales),
    updatedAt: item.updated_at || item.updatedAt || "",
    createdAt: item.created_at || item.createdAt || ""
  }
}

function toCloudGoods(form, reviewStatus, oldGoods, merchantProfile) {
  const now = getNow()
  const old = oldGoods || {}
  const goodsId = normalizeText(old.id || old.goods_id || form.id) || `pkgbase_goods_${Date.now()}`
  const safeReviewStatus = reviewConfig.normalizeReviewStatus(reviewStatus || form.reviewStatus)
  const status = lifecycleConfig.normalizeGoodsStatus(form.status || old.status)
  const storeId = normalizeText(form.storeId || old.storeId) || getStoreId()
  const imageUrls = Array.isArray(form.imageUrls)
    ? form.imageUrls.map(url => normalizeText(url)).filter(Boolean).slice(0, 10)
    : (Array.isArray(old.imageUrls) ? old.imageUrls : [])
  const coverUrl = normalizeText(form.coverUrl || form.cover_url || form.coverText || imageUrls[0])
  const detailBlocks = normalizeDetailBlocks(form.detailBlocks || form.detail_blocks || old.detailBlocks)
  const detailImageUrls = Array.isArray(form.detailImageUrls)
    ? form.detailImageUrls.map(url => normalizeText(url)).filter(Boolean)
    : detailBlocks.filter(block => block.type === "image").map(block => block.url)
  const skuMode = normalizeText(form.skuMode || form.sku_mode || old.skuMode || old.sku_mode) === "multi"
    ? "multi"
    : "single"
  const specGroups = skuMode === "multi"
    ? normalizeSpecGroups(form.specGroups || form.spec_groups || old.specGroups || old.spec_groups)
    : []
  const skuList = skuMode === "multi"
    ? normalizeSkuList(form.skuList || form.sku_list || old.skuList || old.sku_list)
    : []
  const rawSkuStructure = normalizeText(form.skuStructure || form.sku_structure || old.skuStructure || old.sku_structure)
  const skuStructure = skuMode === "single"
    ? "uniform"
    : (rawSkuStructure === "multi_level" || specGroups.length > 1 ? "multi_level" : "single_level")
  const shopName =
    normalizeText(form.shopName || old.shopName) ||
    normalizeText(merchantProfile && merchantProfile.shopName) ||
    "我的会员店"

  return {
    goods_id: goodsId,
    store_id: storeId,
    merchant_id: storeId,
    fc_id: getFcId(),
    shop_name: shopName,
    title: normalizeText(form.name),
    intro: normalizeText(form.intro),
    trace_intro: normalizeText(form.traceIntro || form.trace_intro || old.traceIntro || old.trace_intro),
    category: goodsFormOptions.normalizeCategory(form.category),
    cover_url: coverUrl,
    cover_text: normalizeText(form.coverText || coverUrl),
    image_urls: imageUrls.length ? imageUrls : (coverUrl ? [coverUrl] : []),
    detail_blocks: detailBlocks,
    detail_image_urls: detailImageUrls,
    price: normalizeText(form.price),
    stock: normalizeText(form.stock),
    spec_text: normalizeText(pickFormValue(form, old, "specText")),
    specText: normalizeText(pickFormValue(form, old, "specText")),
    sales_unit: normalizeText(form.salesUnit || form.sales_unit || old.salesUnit || old.sales_unit),
    weight: skuMode === "single" ? normalizeText(form.weight || old.weight) : "",
    weight_unit: skuMode === "single"
      ? (normalizeText(form.weightUnit || form.weight_unit || old.weightUnit || old.weight_unit) === "g" ? "g" : "kg")
      : "",
    sku_mode: skuMode,
    sku_structure: skuStructure,
    spec_groups: specGroups,
    sku_list: skuList,
    visibility: normalizeVisibility(form.visibility || old.visibility),
    reward_type: "percentage",
    delivery_type: normalizeText(form.deliveryType || old.deliveryType || "pickup"),
    shipping_scope: normalizeText(pickFormValue(form, old, "shippingScope")),
    shipping_region: normalizeText(pickFormValue(form, old, "shippingRegion")),
    pickup_address: normalizeText(pickFormValue(form, old, "pickupAddress")),
    pickup_contact_phone: normalizeText(pickFormValue(form, old, "pickupContactPhone")),
    pickup_time_note: normalizeText(pickFormValue(form, old, "pickupTimeNote")),
    express_freight: normalizeText(pickFormValue(form, old, "expressFreight")),
    delivery_fee: normalizeText(pickFormValue(form, old, "deliveryFee")),
    free_shipping_threshold: normalizeText(pickFormValue(form, old, "freeShippingThreshold")),
    delivery_time_note: normalizeText(pickFormValue(form, old, "deliveryTimeNote")),
    excluded_region: normalizeText(pickFormValue(form, old, "excludedRegion")),
    online_delivery_method: normalizeText(pickFormValue(form, old, "onlineDeliveryMethod")),
    online_use_note: normalizeText(pickFormValue(form, old, "onlineUseNote")),
    purchase_limit_enabled: form.purchaseLimitEnabled === true,
    per_order_limit: form.purchaseLimitEnabled === true ? normalizeText(form.perOrderLimit) : "",
    total_purchase_limit: form.purchaseLimitEnabled === true ? normalizeText(form.totalPurchaseLimit) : "",
    purchase_limit_period: form.purchaseLimitEnabled === true ? normalizeText(form.purchaseLimitPeriod || "lifetime") : "",
    purchase_limit_scope: form.purchaseLimitEnabled === true ? normalizeText(form.purchaseLimitScope || "account") : "",
    can_distribute: form.canDistribute === true,
    bonus_amount: normalizeText(form.bonusAmount),
    review_status: safeReviewStatus,
    status:
      safeReviewStatus === "approved"
        ? (status || "goods_list")
        : (status === "onshelf" ? "goods_list" : status),
    updated_at: now,
    created_at: old.createdAt || old.created_at || now,
    is_deleted: form.isDeleted === true || old.isDeleted === true,
    isDeleted: form.isDeleted === true || old.isDeleted === true,
    deleted_at: form.deleted_at || form.deletedAt || old.deleted_at || old.deletedAt || "",
    deletedAt: form.deletedAt || form.deleted_at || old.deletedAt || old.deleted_at || "",
    delete_reason: normalizeText(form.delete_reason || form.deleteReason || old.delete_reason || old.deleteReason),
    deleteReason: normalizeText(form.deleteReason || form.delete_reason || old.deleteReason || old.delete_reason),
    lifecycle_status: normalizeText(form.lifecycle_status || form.lifecycleStatus || old.lifecycle_status || old.lifecycleStatus || status),
    lifecycleStatus: normalizeText(form.lifecycleStatus || form.lifecycle_status || old.lifecycleStatus || old.lifecycle_status || status)
  }
}

function getLegacyGoodsStorageKeys() {
  const keyMap = {}
  LEGACY_GOODS_STORAGE_KEYS.forEach(key => {
    keyMap[key] = true
  })

  try {
    const info = wx.getStorageInfoSync()
    const keys = Array.isArray(info && info.keys) ? info.keys : []
    keys.forEach(key => {
      const text = normalizeText(key)
      const lower = text.toLowerCase()
      const looksLikeGoods = lower.indexOf("goods") !== -1 || text.indexOf("商品") !== -1
      const looksLikeMerchant = lower.indexOf("merchant") !== -1 || lower.indexOf("pkgbase") !== -1 || lower.indexOf("fc_") !== -1
      if (looksLikeGoods && looksLikeMerchant) keyMap[text] = true
    })
  } catch (error) {
    // Storage enumeration is a best-effort bridge for old local goods.
  }

  return Object.keys(keyMap)
}

function extractLegacyGoodsCandidates(value) {
  if (Array.isArray(value)) return value
  if (!value || typeof value !== "object") return []

  const fields = [
    "goodsList",
    "list",
    "items",
    "records",
    "data",
    "warehouseGoods",
    "onshelfGoods"
  ]

  for (let index = 0; index < fields.length; index += 1) {
    const list = value[fields[index]]
    if (Array.isArray(list)) return list
  }

  return []
}

function readLegacyGoodsList() {
  const goodsMap = {}
  const keys = getLegacyGoodsStorageKeys()

  keys.forEach(key => {
    let value = null
    try {
      value = wx.getStorageSync(key)
    } catch (error) {
      value = null
    }

    extractLegacyGoodsCandidates(value).forEach(item => {
      const goods = normalizeGoodsRecord(item)
      if (!goods || !goods.id || goods.isDeleted) return
      goodsMap[goods.id] = Object.assign({}, goods, {
        source: "legacy_local",
        legacyStorageKey: key
      })
    })
  })

  return Object.keys(goodsMap).map(key => goodsMap[key])
}

function mergeGoodsList(cloudList, legacyList) {
  const list = []
  const usedIds = {}

  ;(cloudList || []).forEach(goods => {
    if (!goods || !goods.id || usedIds[goods.id]) return
    usedIds[goods.id] = true
    list.push(goods)
  })

  ;(legacyList || []).forEach(goods => {
    if (!goods || !goods.id || usedIds[goods.id]) return
    usedIds[goods.id] = true
    list.push(goods)
  })

  return list
}

function isDeletedGoodsRecord(item) {
  const raw = item || {}
  const status = normalizeText(raw.status).toLowerCase()
  const lifecycleStatus = normalizeText(raw.lifecycle_status || raw.lifecycleStatus).toLowerCase()
  return status === "deleted" ||
    lifecycleStatus === "deleted" ||
    raw.is_deleted === true ||
    raw.isDeleted === true
}

function getGoodsPublicStatus(record, fallbackId) {
  const id = normalizeText(fallbackId)

  if (!record) {
    return {
      exists: false,
      id,
      status: "",
      visibility: "",
      isDeleted: false,
      lifecycleStatus: "",
      canPublicRecommend: false,
      unavailableReason: "missing"
    }
  }

  const raw = record || {}
  const goods = normalizeGoodsRecord(raw)
  const status = normalizeText(goods.status || raw.status).toLowerCase()
  const visibility = normalizeText(goods.visibility || raw.visibility).toLowerCase()
  const lifecycleStatus = normalizeText(goods.lifecycleStatus || raw.lifecycle_status || raw.lifecycleStatus).toLowerCase()
  const isDeleted = goods.isDeleted === true ||
    raw.is_deleted === true ||
    raw.isDeleted === true ||
    status === "deleted" ||
    lifecycleStatus === "deleted"
  const canPublicRecommend = status === "onshelf" && visibility === "public" && !isDeleted

  return {
    exists: true,
    id: normalizeText(goods.id || raw.goods_id || raw.id || raw._id || id),
    _id: normalizeText(raw._id || goods._id),
    goodsId: normalizeText(raw.goods_id || goods.id),
    status,
    visibility,
    isDeleted,
    lifecycleStatus,
    canPublicRecommend,
    unavailableReason: canPublicRecommend ? "" : (isDeleted ? "deleted" : "offshelf")
  }
}

function dedupeRawGoodsList(list) {
  const map = {}
  ;(list || []).forEach(item => {
    const key = normalizeText(item && (item._id || item.goods_id || item.id))
    if (!key) return
    map[key] = item
  })
  return Object.keys(map).map(key => map[key])
}

async function fetchCloudGoodsList() {
  const storeId = getStoreId()
  const fcId = getFcId()
  const strictPartnerSubject = isStrictPartnerSubject()

  try {
    let list = []
    if (storeId) {
      const ownerQueries = [
        { store_id: storeId },
        { storeId },
        { merchant_store_id: storeId },
        { merchantStoreId: storeId },
        { merchant_id: storeId },
        { merchantId: storeId },
        { ent_id: storeId },
        { entId: storeId },
        { merchant_entity_id: storeId },
        { merchantEntityId: storeId }
      ]
      const ownerResults = await Promise.all(ownerQueries.map(query => {
        return db.collection(GOODS_COLLECTION).where(query).limit(200).get()
      }))
      list = dedupeRawGoodsList([].concat(...ownerResults.map(res => Array.isArray(res.data) ? res.data : [])))
    }

    if (!strictPartnerSubject && !list.length && fcId) {
      const byMerchant = await db.collection(GOODS_COLLECTION).where({
        merchant_id: fcId
      }).limit(200).get()
      list = Array.isArray(byMerchant.data) ? byMerchant.data : []
    }

    const normalized = list
      .filter(item => !strictPartnerSubject || isGoodsOwnedByCurrentSubject(item))
      .map(item => normalizeGoodsRecord(item))
      .filter(item => !item.isDeleted)

    return normalized
  } catch (error) {
    console.error("读取 pkgBase 云端商品失败：", error)
    return []
  }
}

async function fetchDeletedCloudGoodsList() {
  const storeId = getStoreId()
  const fcId = getFcId()
  const queries = []

  if (storeId) {
    queries.push({ store_id: storeId })
    queries.push({ storeId })
    queries.push({ merchant_id: storeId })
    queries.push({ merchantId: storeId })
    queries.push({ merchant_store_id: storeId })
    queries.push({ merchantStoreId: storeId })
  }

  if (!isStrictPartnerSubject() && fcId && fcId !== storeId) {
    queries.push({ merchant_id: fcId })
    queries.push({ merchantId: fcId })
  }

  try {
    const results = await Promise.all(queries.map(query => {
      return db.collection(GOODS_COLLECTION).where(query).limit(200).get()
    }))
    const rawList = dedupeRawGoodsList([].concat(...results.map(res => Array.isArray(res.data) ? res.data : [])))

    return rawList
      .filter(isDeletedGoodsRecord)
      .map(item => normalizeGoodsRecord(item))
  } catch (error) {
    console.error("读取 pkgBase 历史商品失败：", error)
    return []
  }
}

async function getGoodsList() {
  const merchantProfile = await getRequiredMerchantProfile()
  if (!merchantProfile) return []

  const cloudList = await fetchCloudGoodsList()
  return isStrictPartnerSubject()
    ? cloudList
    : mergeGoodsList(cloudList, readLegacyGoodsList())
}

async function getDeletedGoodsList() {
  const merchantProfile = await getRequiredMerchantProfile()
  if (!merchantProfile) return []

  const list = await fetchDeletedCloudGoodsList()
  return list.sort((a, b) => {
    const bTime = new Date(b.deletedAt || b.updatedAt || b.createdAt || 0).getTime()
    const aTime = new Date(a.deletedAt || a.updatedAt || a.createdAt || 0).getTime()
    return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0)
  })
}

async function getGoodsPublicStatusMap(productIds) {
  const ids = Array.from(new Set((Array.isArray(productIds) ? productIds : [])
    .map(id => normalizeText(id))
    .filter(Boolean)))
  const map = {}

  ids.forEach(id => {
    map[id] = getGoodsPublicStatus(null, id)
  })

  if (!ids.length) {
    return map
  }

  const _ = db.command
  const queries = [
    { goods_id: _.in(ids) },
    { id: _.in(ids) },
    { _id: _.in(ids) }
  ]

  try {
    const results = await Promise.all(queries.map(query => {
      return db.collection(GOODS_COLLECTION).where(query).limit(200).get()
    }))
    const rawList = dedupeRawGoodsList([].concat(...results.map(res => Array.isArray(res.data) ? res.data : [])))

    rawList.forEach(item => {
      const status = getGoodsPublicStatus(item)
      const keys = [
        normalizeText(item && item._id),
        normalizeText(item && item.goods_id),
        normalizeText(item && item.id),
        status.id,
        status.goodsId
      ].filter(Boolean)

      keys.forEach(key => {
        if (map[key] !== undefined) {
          map[key] = status
        }
      })
    })
  } catch (error) {
    console.error("批量读取商品公开状态失败：", error)
  }

  return map
}

async function getGoodsById(id) {
  const safeId = normalizeText(id)
  const merchantProfile = await getRequiredMerchantProfile()
  if (!merchantProfile) return null

  try {
    if (safeId) {
      const byGoodsId = await db.collection(GOODS_COLLECTION).where({
        goods_id: safeId
      }).limit(1).get()
      const list = Array.isArray(byGoodsId.data) ? byGoodsId.data : []

      if (list.length) {
        if (isStrictPartnerSubject() && !isGoodsOwnedByCurrentSubject(list[0])) return null
        const goods = normalizeGoodsRecord(list[0])
        if (goods.isDeleted) return null
        return goods
      }
    }
  } catch (error) {
    console.error("按 goods_id 读取 pkgBase 云端商品失败：", error)
  }

  const legacyGoods = isStrictPartnerSubject()
    ? null
    : readLegacyGoodsList().find(goods => goods.id === safeId || goods._id === safeId)
  if (legacyGoods) return legacyGoods

  try {
    if (safeId) {
      const byDocId = await db.collection(GOODS_COLLECTION).doc(safeId).get()
      if (isStrictPartnerSubject() && !isGoodsOwnedByCurrentSubject(byDocId && byDocId.data)) return null
      const goods = normalizeGoodsRecord(byDocId && byDocId.data)

      if (goods && goods.id && !goods.isDeleted) return goods
    }
  } catch (error) {
    console.error("按 _id 读取 pkgBase 云端商品失败：", error)
  }

  return null
}

async function findCloudGoodsDoc(id) {
  const safeId = normalizeText(id)
  if (!safeId) return null

  const res = await db.collection(GOODS_COLLECTION).where({
    goods_id: safeId
  }).limit(1).get()
  const list = Array.isArray(res.data) ? res.data : []
  if (list[0]) return list[0]

  try {
    const byDocId = await db.collection(GOODS_COLLECTION).doc(safeId).get()
    return (byDocId && byDocId.data) || null
  } catch (error) {
    return null
  }
}

async function saveGoods(form, reviewStatus, id) {
  const oldGoods = id ? await getGoodsById(id) : null
  const merchantProfile = await getRequiredMerchantProfile()
  let targetMerchantProfile = merchantProfile
  if (!merchantProfile) {
    const error = new Error("Merchant identity is required to save goods")
    error.code = "MERCHANT_IDENTITY_REQUIRED"
    throw error
  }
  if (shouldRequireQualificationForSave(form, reviewStatus)) {
    const qualificationTarget = Object.assign({}, oldGoods || {}, form || {})
    const qualificationProfile = await resolveQualificationMerchantProfile(qualificationTarget, {
      allowCurrentStoreFallback: !oldGoods,
      allowDisplayedStoreId: !oldGoods
    })
    const qualificationCheck = qualificationProfile.check
    if (oldGoods && !qualificationProfile.storeId) {
      throw buildMissingGoodsStoreIdError()
    }
    if (!qualificationCheck.ok) {
      throw buildQualificationRequiredError(qualificationCheck)
    }
    targetMerchantProfile = qualificationProfile.merchantProfile || merchantProfile
  }
  const cloudData = toCloudGoods(
    Object.assign({}, oldGoods || {}, form, { id }),
    reviewStatus,
    oldGoods,
    targetMerchantProfile
  )

  try {
    const oldDoc = cloudData.goods_id ? await findCloudGoodsDoc(cloudData.goods_id) : null

    if (oldDoc && oldDoc._id) {
      await db.collection(GOODS_COLLECTION).doc(oldDoc._id).update({
        data: cloudData
      })
    } else {
      await db.collection(GOODS_COLLECTION).add({
        data: cloudData
      })
    }

    return {
      ok: true,
      source: "cloud",
      goods: normalizeGoodsRecord(cloudData)
    }
  } catch (error) {
    console.error("保存 pkgBase 云端商品失败：", error)
    throw error
  }
}

async function updateReviewStatus(id, reviewStatus) {
  const goods = await getGoodsById(id)
  if (!goods) return { ok: false, source: "none", goods: null }
  const safeReviewStatus = reviewConfig.normalizeReviewStatus(reviewStatus)
  if (safeReviewStatus === "pending" || safeReviewStatus === "approved") {
    const qualificationProfile = await resolveQualificationMerchantProfile(goods)
    if (!qualificationProfile.storeId) {
      throw buildMissingGoodsStoreIdError()
    }
    const qualificationCheck = qualificationProfile.check
    if (!qualificationCheck.ok) {
      throw buildQualificationRequiredError(qualificationCheck)
    }
  }
  return saveGoods(goods, reviewStatus, goods.id)
}

async function relistGoods(id) {
  const goods = await getGoodsById(id)
  if (!goods || goods.isDeleted || goods.status === "deleted") {
    return {
      ok: false,
      reason: "商品已进入历史记录，不能再次上架",
      checkResult: null
    }
  }

  const qualificationProfile = await resolveQualificationMerchantProfile(goods)
  if (!qualificationProfile.storeId) {
    return {
      ok: false,
      code: MISSING_GOODS_STORE_ID_CODE,
      reason: "商品缺少所属店铺ID，暂不能上架",
      checkResult: validateOnshelfGoods(goods, null)
    }
  }

  const merchantProfile = qualificationProfile.merchantProfile
  const qualificationCheck = qualificationProfile.check

  if (!qualificationCheck.ok) {
    return {
      ok: false,
      code: QUALIFICATION_REQUIRED_CODE,
      reason: qualificationCheck.message,
      checkResult: validateOnshelfGoods(goods, merchantProfile)
    }
  }

  const check = validateOnshelfGoods(goods, merchantProfile)

  if (!check.canOnshelf) {
    return {
      ok: false,
      reason: check.needApproved
        ? "需审核通过后才可展示"
        : (check.invalidBonus ? "需先补充奖励金额" : "商品资料不完整，暂不能上架"),
      checkResult: check
    }
  }

  return saveGoods(Object.assign({}, goods, {
    status: "onshelf",
    storeId: qualificationProfile.storeId,
    merchantId: qualificationProfile.storeId
  }), goods.reviewStatus, goods.id)
}

async function offShelfGoods(id) {
  return moveToGoodsList(id)
}

async function moveToGoodsList(id) {
  const goods = await getGoodsById(id)
  if (!goods) return { ok: false, source: "none", goods: null }
  return saveGoods(Object.assign({}, goods, { status: "goods_list" }), goods.reviewStatus, goods.id)
}

async function moveToWarehouse(id) {
  const goods = await getGoodsById(id)
  if (!goods) return { ok: false, source: "none", goods: null }
  return saveGoods(Object.assign({}, goods, { status: "warehouse" }), goods.reviewStatus, goods.id)
}

async function softDeleteGoods(id) {
  const merchantProfile = await getRequiredMerchantProfile()
  if (!merchantProfile) return { ok: false, source: "none", goods: null }

  const goods = await getGoodsById(id)
  if (!goods) return { ok: false, source: "none", goods: null }

  const oldDoc = await findCloudGoodsDoc(goods.id)
  const deletedAt = new Date()
  const deleteData = {
    status: "deleted",
    visibility: "private",
    isDeleted: true,
    is_deleted: true,
    deletedAt,
    deleted_at: deletedAt,
    deleteReason: "merchant_delete",
    delete_reason: "merchant_delete",
    lifecycleStatus: "deleted",
    lifecycle_status: "deleted",
    originalStatus: goods.status || "",
    original_status: goods.status || "",
    updated_at: getNow()
  }

  if (oldDoc && oldDoc._id) {
    await db.collection(GOODS_COLLECTION).doc(oldDoc._id).update({
      data: deleteData
    })
  } else {
    await saveGoods(Object.assign({}, goods, deleteData), goods.reviewStatus, goods.id)
  }

  return {
    ok: true,
    source: oldDoc && oldDoc._id ? "cloud" : "cloud_upsert",
    goods: normalizeGoodsRecord(Object.assign({}, goods, deleteData))
  }
}

async function getWarehouseGoodsList() {
  const list = await getGoodsList()
  return list.filter(item => item.status === "warehouse")
}

async function getOnshelfGoodsList() {
  const list = await getGoodsList()
  return list.filter(item => item.status === "onshelf")
}

async function getGoodsAreaList() {
  const list = await getGoodsList()
  return list.filter(item => item.status === "goods_list")
}

module.exports = {
  QUALIFICATION_REQUIRED_CODE,
  MISSING_GOODS_STORE_ID_CODE,
  normalizeGoodsRecord,
  validateOnshelfGoods,
  getGoodsPublicStatusMap,
  getGoodsList,
  getDeletedGoodsList,
  getGoodsById,
  saveGoods,
  updateReviewStatus,
  relistGoods,
  offShelfGoods,
  moveToGoodsList,
  moveToWarehouse,
  softDeleteGoods,
  getWarehouseGoodsList,
  getOnshelfGoodsList,
  getGoodsAreaList
}
