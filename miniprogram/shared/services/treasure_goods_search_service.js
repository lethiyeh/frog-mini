const ACTIVITY_TYPE_KEYWORDS = [
  "activity",
  "offline_activity",
  "radar",
  "ticket",
  "event",
  "coupon",
  "verify",
  "onsite"
]

const PUBLIC_SEARCH_ELIGIBLE_FIELDS = [
  "searchEligible",
  "publicSearchEligible",
  "crossedLine",
  "isCrossedLine",
  "hasCrossedLine",
  "search_status",
  "searchStatus",
  "public_search_status",
  "publicSearchStatus",
  "trustPassed",
  "trust_passed",
  "recommendQualified",
  "recommend_qualified"
]

const PUBLIC_SEARCH_ELIGIBLE_VALUES = [
  "true",
  "1",
  "yes",
  "passed",
  "eligible",
  "qualified",
  "public"
]

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeLower(value) {
  return normalizeText(value).toLowerCase()
}

function normalizeArrayText(value) {
  if (Array.isArray(value)) {
    return value.map(item => normalizeText(item)).filter(Boolean).join(" ")
  }

  if (value && typeof value === "object") {
    return Object.keys(value).map(key => normalizeText(value[key])).filter(Boolean).join(" ")
  }

  return normalizeText(value)
}

function includesActivityMarker(value) {
  const text = normalizeLower(value)
  if (!text) return false
  return ACTIVITY_TYPE_KEYWORDS.some(keyword => text.includes(keyword))
}

function isOnlineMemberStoreGoods(item = {}) {
  const productType = normalizeLower(item.productType || item.product_type || item.type || item.goodsType || item.goods_type)
  const orderType = normalizeLower(item.orderType || item.order_type || item.deliveryType || item.tradeType)
  const source = normalizeLower(item.source || item.recordSource || item.record_source)
  const activityId = normalizeText(item.activityId || item.activity_id || item.activityProductCode || item.activity_product_code)

  if (activityId) return false
  if (includesActivityMarker(productType)) return false
  if (includesActivityMarker(orderType)) return false
  if (includesActivityMarker(source)) return false

  return true
}

function isPublicSearchEligible(goods = {}) {
  for (const field of PUBLIC_SEARCH_ELIGIBLE_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(goods, field)) continue

    const value = goods[field]
    if (value === true || value === 1) return true
    if (value === false || value === 0 || value === null || value === undefined) return false

    return PUBLIC_SEARCH_ELIGIBLE_VALUES.includes(normalizeLower(value))
  }

  // 当前未发现统一冲线字段时，精准搜索默认保护：
  // 没有明确公域搜索资格字段的商品不进入搜索。
  return false
}

function buildSearchText(item = {}) {
  return [
    item.title,
    item.name,
    item.goods_name,
    item.intro,
    item.desc,
    item.description,
    item.subtitle,
    item.tags,
    item.tagList,
    item.category,
    item.categoryName,
    item.category_name,
    item.categoryLabel,
    item.shop_name,
    item.shopName,
    item.storeName,
    item.store_name,
    item.merchant_name,
    item.merchantName,
    item.brandName,
    item.brand_name
  ].map(normalizeArrayText).filter(Boolean).join(" ").toLowerCase()
}

function searchTreasureGoods(goodsList = [], keyword = "") {
  const safeKeyword = normalizeLower(keyword)
  if (!safeKeyword) return []

  return (Array.isArray(goodsList) ? goodsList : [])
    .filter(isOnlineMemberStoreGoods)
    .filter(isPublicSearchEligible)
    .filter(item => buildSearchText(item).includes(safeKeyword))
}

module.exports = {
  isOnlineMemberStoreGoods,
  isPublicSearchEligible,
  searchTreasureGoods
}
