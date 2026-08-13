const merchantCloudService = require("./merchant-cloud-service")

const GOODS_COLLECTION = "fc_goods"
const GOLD_MALL_LIMIT = 3
const GOLD_MALL_STOCK_LIMIT = 100
const NEW_GOODS_THRESHOLD = 100
const COOLDOWN_DAYS = 7
const BUY_N_COUPON_VALID_DAYS = 30

const db = wx.cloud.database()

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value) {
  if (value === null || value === undefined) return 0
  const text = String(value).replace(/[^\d.-]/g, "")
  const num = Number(text)
  return Number.isFinite(num) ? num : 0
}

function getNowIso() {
  return new Date().toISOString()
}

function addDaysIso(days) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString()
}

function toTimestamp(value) {
  if (!value) return 0
  if (typeof value === "number") return value
  if (value instanceof Date) return value.getTime()
  if (value && typeof value.getTime === "function") return value.getTime()
  if (value && typeof value.seconds === "number") return value.seconds * 1000
  if (value && typeof value._seconds === "number") return value._seconds * 1000

  const time = new Date(value).getTime()
  return Number.isFinite(time) ? time : 0
}

function formatMoney(value) {
  return normalizeNumber(value).toFixed(2)
}

function getLockedStoreId(inputStoreId) {
  return (
    normalizeText(inputStoreId) ||
    normalizeText(merchantCloudService.getLocalMerchantId && merchantCloudService.getLocalMerchantId())
  )
}

function isInCooldown(value) {
  const time = toTimestamp(value)
  return time > Date.now()
}

function getCooldownText(value) {
  const time = toTimestamp(value)
  if (!time || time <= Date.now()) return ""
  const days = Math.ceil((time - Date.now()) / (24 * 60 * 60 * 1000))
  return `冷却中，约 ${days} 天后可再次配置`
}

function normalizeVisibility(value) {
  const text = normalizeText(value).toLowerCase()
  if (text === "public" || text === "公开" || text === "公开可见") return "public"
  if (text === "private" || text === "私域" || text === "私密可见") return "private"
  return text || "private"
}

function normalizeStatus(value) {
  return normalizeText(value).toLowerCase()
}

function normalizeGoods(item) {
  const raw = item || {}
  const price = normalizeNumber(raw.price || raw.product_price || raw.productPrice)
  const status = normalizeStatus(raw.status)
  const visibility = normalizeVisibility(raw.visibility)
  const recommendValue = normalizeNumber(raw.recommend_value || raw.recommendValue)
  const goldStockLimit = normalizeNumber(raw.gold_mall_stock_limit)
  const goldSoldCount = normalizeNumber(raw.gold_mall_sold_count)
  const oldVisible = raw.old_customer_only_visible === true
  const oldAccess = raw.old_customer_only_access === true
  const buyNEnabled = raw.buy_n_get_one_enabled === true

  return {
    _id: normalizeText(raw._id),
    id: normalizeText(raw.goods_id || raw.id || raw._id),
    name: normalizeText(raw.title || raw.name) || "未命名商品",
    price,
    priceText: `¥${formatMoney(price)}`,
    stock: normalizeText(raw.stock || "0"),
    status,
    statusText: getStatusText(status),
    visibility,
    intro: normalizeText(raw.intro),
    category: normalizeText(raw.category),
    coverUrl: normalizeText(raw.cover_url || raw.coverUrl || raw.cover_text),
    deliveryType: normalizeText(raw.delivery_type || raw.deliveryType),
    reviewStatus: normalizeText(raw.review_status || raw.reviewStatus),
    recommendValue,
    recommendValueText: String(recommendValue),
    goldMallEnabled: raw.gold_mall_enabled === true,
    goldMallStatus: normalizeText(raw.gold_mall_status),
    goldMallStockLimit: goldStockLimit,
    goldMallSoldCount: goldSoldCount,
    goldDeductAmount: normalizeNumber(raw.gold_deduct_amount),
    cashPayAmount: normalizeNumber(raw.cash_pay_amount),
    goldMallCooldownUntil: raw.gold_mall_cooldown_until || "",
    newGoodsEnabled: raw.new_goods_enabled === true,
    newGoodsStatus: normalizeText(raw.new_goods_status),
    newGoodsStartedAt: raw.new_goods_started_at || "",
    newGoodsCooldownUntil: raw.new_goods_cooldown_until || "",
    newGoodsThreshold: normalizeNumber(raw.new_goods_threshold || NEW_GOODS_THRESHOLD),
    oldCustomerOnlyVisible: oldVisible,
    oldCustomerOnlyAccess: oldAccess,
    oldCustomerRuleVersion: normalizeText(raw.old_customer_rule_version),
    buyNGetOneEnabled: buyNEnabled,
    buyNThreshold: normalizeNumber(raw.buy_n_threshold),
    buyNCouponValidDays: normalizeNumber(raw.buy_n_coupon_valid_days || BUY_N_COUPON_VALID_DAYS),
    buyNRewardType: normalizeText(raw.buy_n_reward_type),
    raw
  }
}

function isGoodsArea(goods) {
  return goods.status === "goods_list"
}

function isOnshelf(goods) {
  return goods.status === "onshelf"
}

function getStatusText(status) {
  const map = {
    goods_list: "商品列表 / 经营区",
    onshelf: "在售",
    warehouse: "仓库"
  }
  return map[status] || "未入库"
}

function isPublic(goods) {
  return goods.visibility === "public"
}

function isProfileComplete(goods) {
  return !!(
    normalizeText(goods.name) &&
    goods.price > 0 &&
    normalizeText(goods.intro) &&
    normalizeText(goods.category) &&
    normalizeText(goods.coverUrl) &&
    normalizeText(goods.deliveryType)
  )
}

function isGoldMallActive(goods) {
  if (!goods.goldMallEnabled) return false
  if (goods.goldMallStatus === "ended") return false
  if (goods.goldMallStockLimit > 0 && goods.goldMallSoldCount >= goods.goldMallStockLimit) return false
  return true
}

function getGoldMallEligibility(goods, activeCount) {
  if (!goods._id) return { ok: false, reason: "缺少云端商品记录" }
  if (!isGoodsArea(goods)) return { ok: false, reason: "只允许从商品列表 / 经营区选择，仓库和在售商品暂不加入" }
  if (isInCooldown(goods.goldMallCooldownUntil)) return { ok: false, reason: getCooldownText(goods.goldMallCooldownUntil) }
  if (!goods.goldMallEnabled && activeCount >= GOLD_MALL_LIMIT) return { ok: false, reason: "本店金币商城名额已满" }
  if (goods.price <= 1) return { ok: false, reason: "商品原价需大于 1 元" }
  return { ok: true, reason: "可配置" }
}

function getNewGoodsStatus(goods) {
  if (isInCooldown(goods.newGoodsCooldownUntil)) return { key: "cooldown", text: getCooldownText(goods.newGoodsCooldownUntil) }
  if (goods.newGoodsEnabled && goods.newGoodsStatus === "showing" && goods.recommendValue >= NEW_GOODS_THRESHOLD) {
    return { key: "reached", text: "已达门槛退出" }
  }
  if (goods.newGoodsEnabled && goods.newGoodsStatus === "showing") return { key: "showing", text: "展示中" }
  return { key: "none", text: "未加入" }
}

function getNewGoodsEligibility(goods) {
  const status = getNewGoodsStatus(goods)
  if (!goods._id) return { ok: false, reason: "缺少云端商品记录", status }
  if (status.key === "cooldown") return { ok: false, reason: status.text, status }
  if (status.key === "reached") return { ok: false, reason: "推荐值已达当前门槛", status }
  if (!isOnshelf(goods)) return { ok: false, reason: "只允许在售商品加入", status }
  if (!isPublic(goods)) return { ok: false, reason: "商品需公开可见", status }
  if (!isProfileComplete(goods)) return { ok: false, reason: "商品资料不完整", status }
  if (goods.recommendValue >= NEW_GOODS_THRESHOLD) return { ok: false, reason: "推荐值已达当前门槛", status }
  return { ok: true, reason: "可加入新品上线", status }
}

function getStoreContext(inputStoreId) {
  const storeId = getLockedStoreId(inputStoreId)
  return {
    hasStoreContext: !!storeId,
    storeId
  }
}

async function getRequiredMerchantProfile() {
  const profile = await merchantCloudService.getMerchantProfile()
  if (!profile || !normalizeText(profile.merchantId)) return null
  return profile
}

async function getStoreName(storeId) {
  try {
    const list = await merchantCloudService.getMerchantList()
    const match = (list || []).find(item => normalizeText(item.merchantId || item.merchant_id || item.store_id) === storeId)
    return normalizeText(match && match.shopName) || "当前会员店"
  } catch (error) {
    console.error("读取销售宝典店铺名称失败：", error)
    return "当前会员店"
  }
}

async function queryGoodsByField(field, storeId) {
  try {
    const res = await db.collection(GOODS_COLLECTION).where({
      [field]: storeId
    }).limit(200).get()
    return Array.isArray(res.data) ? res.data : []
  } catch (error) {
    console.error(`读取销售宝典商品失败：${field}`, error)
    return []
  }
}

function dedupeGoods(list) {
  const map = {}
  ;(list || []).forEach(item => {
    const key = normalizeText(item && (item._id || item.goods_id || item.id))
    if (!key) return
    map[key] = item
  })
  return Object.keys(map).map(key => map[key])
}

async function fetchStoreGoods(storeId) {
  if (!storeId) return []
  const results = await Promise.all([
    queryGoodsByField("store_id", storeId),
    queryGoodsByField("merchant_id", storeId)
  ])
  return dedupeGoods([].concat(...results)).map(normalizeGoods)
}

async function getBaseData(params = {}) {
  const profile = await getRequiredMerchantProfile()
  if (!profile) {
    return {
      hasStoreContext: false,
      storeId: "",
      storeName: "未选择会员店",
      goodsList: []
    }
  }

  const context = getStoreContext(params.storeId)
  if (!context.hasStoreContext) {
    return Object.assign({}, context, {
      storeName: "未选择会员店",
      goodsList: []
    })
  }

  const [storeName, goodsList] = await Promise.all([
    getStoreName(context.storeId),
    fetchStoreGoods(context.storeId)
  ])

  return Object.assign({}, context, {
    storeName,
    goodsList
  })
}

async function getGoldMallPageData(params = {}) {
  const base = await getBaseData(params)
  const activeCount = base.goodsList.filter(isGoldMallActive).length
  const goodsList = base.goodsList
    .filter(goods => isGoodsArea(goods) || goods.goldMallEnabled)
    .map(goods => {
      const eligibility = getGoldMallEligibility(goods, activeCount)
      const cashPayAmount = Math.max(0, goods.price - goods.goldDeductAmount)
      return Object.assign({}, goods, {
        statusText: goods.goldMallEnabled ? "活动中" : "未配置",
        canConfigure: eligibility.ok,
        blockReason: eligibility.reason,
        cashPayText: `¥${formatMoney(cashPayAmount)}`
      })
    })

  return Object.assign({}, base, {
    activeCount,
    limit: GOLD_MALL_LIMIT,
    goodsList
  })
}

async function getNewGoodsPageData(params = {}) {
  const base = await getBaseData(params)
  const goodsList = base.goodsList
    .filter(goods => isOnshelf(goods) || goods.newGoodsEnabled)
    .map(goods => {
      const eligibility = getNewGoodsEligibility(goods)
      return Object.assign({}, goods, {
        newGoodsStatusText: eligibility.status.text,
        canJoin: eligibility.ok,
        blockReason: eligibility.reason
      })
    })

  return Object.assign({}, base, {
    threshold: NEW_GOODS_THRESHOLD,
    goodsList
  })
}

async function getOldCustomerOfferPageData(params = {}) {
  const base = await getBaseData(params)
  const goodsList = base.goodsList
    .filter(goods => isGoodsArea(goods) || isOnshelf(goods))
    .map(goods => Object.assign({}, goods, {
      visibleChecked: goods.oldCustomerOnlyVisible,
      accessChecked: goods.oldCustomerOnlyAccess,
      statusText: (goods.oldCustomerOnlyVisible || goods.oldCustomerOnlyAccess) ? "已配置" : "未配置"
    }))

  return Object.assign({}, base, { goodsList })
}

async function getBuyNPageData(params = {}) {
  const base = await getBaseData(params)
  const goodsList = base.goodsList
    .filter(goods => isOnshelf(goods))
    .map(goods => Object.assign({}, goods, {
      enabledChecked: goods.buyNGetOneEnabled,
      thresholdInput: goods.buyNThreshold ? String(goods.buyNThreshold) : "10",
      statusText: goods.buyNGetOneEnabled ? "已开启" : "未配置"
    }))

  return Object.assign({}, base, {
    couponValidDays: BUY_N_COUPON_VALID_DAYS,
    goodsList
  })
}

async function updateGoodsFields(goodsId, data) {
  const profile = await getRequiredMerchantProfile()
  if (!profile) {
    return { ok: false, message: "需要商户身份" }
  }

  const safeId = normalizeText(goodsId)
  if (!safeId) {
    return { ok: false, message: "缺少商品" }
  }

  const byGoods = await db.collection(GOODS_COLLECTION).where({
    goods_id: safeId
  }).limit(1).get()
  let list = Array.isArray(byGoods.data) ? byGoods.data : []

  if (!list.length) {
    const byDoc = await db.collection(GOODS_COLLECTION).where({
      _id: safeId
    }).limit(1).get()
    list = Array.isArray(byDoc.data) ? byDoc.data : []
  }

  const doc = list[0]
  if (!doc || !doc._id) {
    return { ok: false, message: "未找到云端商品记录" }
  }

  await db.collection(GOODS_COLLECTION).doc(doc._id).update({
    data: Object.assign({}, data, {
      updated_at: getNowIso(),
      updateTime: Date.now()
    })
  })

  return { ok: true }
}

function validateGoldMallConfig(goods, form, activeCount) {
  const eligibility = getGoldMallEligibility(goods, activeCount)
  if (!goods.goldMallEnabled && !eligibility.ok) return eligibility.reason

  const goldDeductAmount = normalizeNumber(form.goldDeductAmount)
  const stockLimit = normalizeNumber(form.stockLimit)
  const cashPayAmount = goods.price - goldDeductAmount

  if (goldDeductAmount <= 0) return "请填写抵扣金币数"
  if (goldDeductAmount >= goods.price) return "金币抵扣必须小于商品原价"
  if (cashPayAmount < 1) return "至少保留 1 元人民币支付"
  if (stockLimit <= 0) return "请填写活动库存"
  if (stockLimit > GOLD_MALL_STOCK_LIMIT) return "活动库存不能超过 100 件"
  return ""
}

async function saveGoldMallConfig(goodsId, form) {
  const pageData = await getGoldMallPageData()
  const goods = pageData.goodsList.find(item => item.id === goodsId || item._id === goodsId)
  if (!goods) return { ok: false, message: "未找到可配置商品" }

  const error = validateGoldMallConfig(goods, form, pageData.activeCount)
  if (error) return { ok: false, message: error }

  const goldDeductAmount = normalizeNumber(form.goldDeductAmount)
  const stockLimit = normalizeNumber(form.stockLimit)

  return updateGoodsFields(goods.id, {
    gold_mall_enabled: true,
    gold_mall_status: "active",
    gold_mall_stock_limit: stockLimit,
    gold_mall_sold_count: goods.goldMallSoldCount || 0,
    gold_deduct_amount: goldDeductAmount,
    cash_pay_amount: goods.price - goldDeductAmount,
    gold_mall_started_at: goods.goldMallEnabled ? (goods.raw.gold_mall_started_at || getNowIso()) : getNowIso()
  })
}

async function endGoldMallConfig(goodsId) {
  return updateGoodsFields(goodsId, {
    gold_mall_enabled: false,
    gold_mall_status: "ended",
    gold_mall_ended_at: getNowIso(),
    gold_mall_cooldown_until: addDaysIso(COOLDOWN_DAYS)
  })
}

async function joinNewGoods(goodsId) {
  const pageData = await getNewGoodsPageData()
  const goods = pageData.goodsList.find(item => item.id === goodsId || item._id === goodsId)
  if (!goods) return { ok: false, message: "未找到可加入商品" }

  const eligibility = getNewGoodsEligibility(goods)
  if (!eligibility.ok) return { ok: false, message: eligibility.reason }

  return updateGoodsFields(goods.id, {
    new_goods_enabled: true,
    new_goods_status: "showing",
    new_goods_started_at: getNowIso(),
    new_goods_threshold: NEW_GOODS_THRESHOLD
  })
}

async function saveOldCustomerOffer(goodsId, form) {
  const visible = form.visible === true || form.visible === "true"
  const access = form.access === true || form.access === "true"
  return updateGoodsFields(goodsId, {
    old_customer_only_visible: visible,
    old_customer_only_access: access,
    old_customer_rule_version: "1.0"
  })
}

async function saveBuyNConfig(goodsId, form) {
  const enabled = form.enabled === true || form.enabled === "true"
  const threshold = normalizeNumber(form.threshold)

  if (enabled && (!Number.isInteger(threshold) || threshold < 2)) {
    return { ok: false, message: "N 值需为不小于 2 的整数" }
  }

  return updateGoodsFields(goodsId, {
    buy_n_get_one_enabled: enabled,
    buy_n_threshold: enabled ? threshold : 0,
    buy_n_coupon_valid_days: BUY_N_COUPON_VALID_DAYS,
    buy_n_reward_type: "same_goods_coupon"
  })
}

module.exports = {
  GOLD_MALL_LIMIT,
  GOLD_MALL_STOCK_LIMIT,
  NEW_GOODS_THRESHOLD,
  BUY_N_COUPON_VALID_DAYS,
  formatMoney,
  getGoldMallPageData,
  getNewGoodsPageData,
  getOldCustomerOfferPageData,
  getBuyNPageData,
  saveGoldMallConfig,
  endGoldMallConfig,
  joinNewGoods,
  saveOldCustomerOffer,
  saveBuyNConfig
}
