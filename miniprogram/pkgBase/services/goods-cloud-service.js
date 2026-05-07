const merchantCloudService = require("./merchant-cloud-service")
const reviewConfig = require("../config/goods-review-status")
const lifecycleConfig = require("../config/goods-lifecycle-status")

const GOODS_COLLECTION = "fc_goods"

const db = wx.cloud.database()

function normalizeText(value) {
  return String(value || "").trim()
}

function getNow() {
  return new Date().toISOString()
}

function getStoreId() {
  return merchantCloudService.getLocalMerchantId()
}

function getFcId() {
  return merchantCloudService.getCurrentFcId()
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

function validateOnshelfGoods(goodsRecord) {
  const goods = goodsRecord ? normalizeGoodsRecord(goodsRecord) : null
  const requiredFields = [
    { key: "name", label: "商品名称" },
    { key: "price", label: "价格" },
    { key: "stock", label: "库存" },
    { key: "intro", label: "简介" },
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
  const invalidShippingRegion = !!(goods && goods.deliveryType === "express" && !goods.shippingRegion && !goods.shippingScope)

  if (invalidShippingRegion) {
    missingFields.push("发货地区")
  }

  return {
    canOnshelf: !!goods && !needApproved && missingFields.length === 0 && !invalidBonus,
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
  let status = lifecycleConfig.normalizeGoodsStatus(item.status)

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

  return {
    _id: normalizeText(item._id),
    id: normalizeText(item.goods_id || item.id || item._id),
    storeId: normalizeText(item.store_id || item.storeId) || getStoreId(),
    merchantId: normalizeText(item.merchant_id || item.merchantId || item.store_id || item.storeId) || getStoreId(),
    shopName: normalizeText(item.shop_name || item.shopName),
    name: normalizeText(item.title || item.name),
    intro: normalizeText(item.intro),
    category: normalizeText(item.category),
    coverUrl,
    coverText: normalizeText(item.cover_text || item.coverText || coverUrl),
    imageUrls: imageUrls.length ? imageUrls.map(url => normalizeText(url)).filter(Boolean) : (coverUrl ? [coverUrl] : []),
    detailBlocks,
    detailImageUrls,
    price: normalizeText(item.price),
    stock: normalizeText(item.stock),
    visibility: normalizeVisibility(item.visibility),
    rewardType: normalizeText(item.reward_type || item.rewardType || "fixed"),
    deliveryType: normalizeText(item.delivery_type || item.deliveryType || "pickup"),
    shippingScope: normalizeText(item.shipping_scope || item.shippingScope),
    shippingRegion: normalizeText(item.shipping_region || item.shippingRegion),
    canDistribute: item.can_distribute === true || item.canDistribute === true,
    bonusAmount: normalizeText(item.bonus_amount || item.bonusAmount),
    reviewStatus,
    status,
    isDeleted: item.is_deleted === true || item.isDeleted === true,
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
    ? form.imageUrls.map(url => normalizeText(url)).filter(Boolean).slice(0, 5)
    : (Array.isArray(old.imageUrls) ? old.imageUrls : [])
  const coverUrl = normalizeText(form.coverUrl || form.cover_url || form.coverText || imageUrls[0])
  const detailBlocks = normalizeDetailBlocks(form.detailBlocks || form.detail_blocks || old.detailBlocks)
  const detailImageUrls = Array.isArray(form.detailImageUrls)
    ? form.detailImageUrls.map(url => normalizeText(url)).filter(Boolean)
    : detailBlocks.filter(block => block.type === "image").map(block => block.url)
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
    category: normalizeText(form.category),
    cover_url: coverUrl,
    cover_text: normalizeText(form.coverText || coverUrl),
    image_urls: imageUrls.length ? imageUrls : (coverUrl ? [coverUrl] : []),
    detail_blocks: detailBlocks,
    detail_image_urls: detailImageUrls,
    price: normalizeText(form.price),
    stock: normalizeText(form.stock),
    visibility: normalizeVisibility(form.visibility || old.visibility),
    reward_type: normalizeText(form.rewardType || old.rewardType || "fixed"),
    delivery_type: normalizeText(form.deliveryType || old.deliveryType || "pickup"),
    shipping_scope: normalizeText(form.shippingScope || old.shippingScope),
    shipping_region: normalizeText(form.shippingRegion || old.shippingRegion),
    can_distribute: form.canDistribute === true,
    bonus_amount: normalizeText(form.bonusAmount),
    review_status: safeReviewStatus,
    status:
      safeReviewStatus === "approved"
        ? (status || "goods_list")
        : (status === "onshelf" ? "goods_list" : status),
    updated_at: now,
    created_at: old.createdAt || old.created_at || now,
    is_deleted: form.isDeleted === true || old.isDeleted === true
  }
}

async function fetchCloudGoodsList() {
  const storeId = getStoreId()
  const fcId = getFcId()

  try {
    let list = []

    if (storeId) {
      const byStore = await db.collection(GOODS_COLLECTION).where({
        store_id: storeId
      }).limit(200).get()
      list = Array.isArray(byStore.data) ? byStore.data : []
    }

    if (!list.length && fcId) {
      const byMerchant = await db.collection(GOODS_COLLECTION).where({
        merchant_id: fcId
      }).limit(200).get()
      list = Array.isArray(byMerchant.data) ? byMerchant.data : []
    }

    if (!list.length && storeId) {
      const byMerchantStoreId = await db.collection(GOODS_COLLECTION).where({
        merchant_id: storeId
      }).limit(200).get()
      list = Array.isArray(byMerchantStoreId.data) ? byMerchantStoreId.data : []
    }

    const normalized = list
      .map(item => normalizeGoodsRecord(item))
      .filter(item => !item.isDeleted)

    return normalized
  } catch (error) {
    console.error("读取 pkgBase 云端商品失败：", error)
    return []
  }
}

async function getGoodsList() {
  const cloudList = await fetchCloudGoodsList()
  return cloudList
}

async function getGoodsById(id) {
  const safeId = normalizeText(id)

  try {
    if (safeId) {
      const byGoodsId = await db.collection(GOODS_COLLECTION).where({
        goods_id: safeId
      }).limit(1).get()
      const list = Array.isArray(byGoodsId.data) ? byGoodsId.data : []

      if (list.length) {
        const goods = normalizeGoodsRecord(list[0])
        if (goods.isDeleted) return null
        return goods
      }
    }
  } catch (error) {
    console.error("按 goods_id 读取 pkgBase 云端商品失败：", error)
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
  return list[0] || null
}

async function saveGoods(form, reviewStatus, id) {
  const oldGoods = id ? await getGoodsById(id) : null
  const merchantProfile = await merchantCloudService.getMerchantProfile()
  const cloudData = toCloudGoods(
    Object.assign({}, oldGoods || {}, form, { id }),
    reviewStatus,
    oldGoods,
    merchantProfile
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
  return saveGoods(goods, reviewStatus, goods.id)
}

async function relistGoods(id) {
  const goods = await getGoodsById(id)
  const check = validateOnshelfGoods(goods)

  if (!check.canOnshelf) {
    return {
      ok: false,
      reason: check.needApproved
        ? "需审核通过后才可展示"
        : (check.invalidBonus ? "需先补充奖励金额" : "商品资料不完整，暂不能上架"),
      checkResult: check
    }
  }

  return saveGoods(Object.assign({}, goods, { status: "onshelf" }), goods.reviewStatus, goods.id)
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
  const goods = await getGoodsById(id)
  if (!goods) return { ok: false, source: "none", goods: null }

  const result = await saveGoods(Object.assign({}, goods, {
    isDeleted: true,
    visibility: "private",
    status: "goods_list"
  }), goods.reviewStatus, goods.id)

  return result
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
  normalizeGoodsRecord,
  validateOnshelfGoods,
  getGoodsList,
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
