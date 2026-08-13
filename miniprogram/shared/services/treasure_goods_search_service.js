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

function includesKeyword(value, keyword) {
  return normalizeLower(normalizeArrayText(value)).includes(keyword)
}

function getSearchRelevance(item = {}, keyword = "") {
  const title = normalizeLower(item.title || item.name || item.goods_name)
  if (title === keyword) return 600
  if (title.includes(keyword)) return 500

  if (includesKeyword(item.tags || item.tagList, keyword)) return 400
  if (includesKeyword(
    item.category || item.categoryName || item.category_name || item.categoryLabel,
    keyword
  )) return 400

  if (includesKeyword(
    item.shop_name || item.shopName || item.storeName || item.store_name ||
      item.merchant_name || item.merchantName || item.brandName || item.brand_name,
    keyword
  )) return 300

  if (includesKeyword(
    item.traceIntro || item.trace_intro || item.intro || item.desc ||
      item.description || item.subtitle,
    keyword
  )) return 200

  return 100
}

function getTotalRecommend(item = {}) {
  const value = Number(item.totalRecommend ?? item.total_recommend ?? 0)
  return Number.isFinite(value) ? value : 0
}

function getOnshelfTime(item = {}) {
  const value = item.onshelfTime ?? item.onshelf_time ?? item.created_at ?? item.createdAt ?? 0
  if (typeof value === "number") return Number.isFinite(value) ? value : 0
  const timestamp = new Date(value).getTime()
  return Number.isFinite(timestamp) ? timestamp : 0
}

function searchTreasureGoods(goodsList = [], keyword = "") {
  const safeKeyword = normalizeLower(keyword)
  if (!safeKeyword) return []

  return (Array.isArray(goodsList) ? goodsList : [])
    .filter(isOnlineMemberStoreGoods)
    .filter(item => buildSearchText(item).includes(safeKeyword))
    .map((item, sourceIndex) => ({
      item,
      sourceIndex,
      relevance: getSearchRelevance(item, safeKeyword),
      totalRecommend: getTotalRecommend(item),
      onshelfTime: getOnshelfTime(item)
    }))
    .sort((a, b) => {
      const relevanceDiff = b.relevance - a.relevance
      if (relevanceDiff !== 0) return relevanceDiff

      const recommendDiff = b.totalRecommend - a.totalRecommend
      if (recommendDiff !== 0) return recommendDiff

      const timeDiff = b.onshelfTime - a.onshelfTime
      if (timeDiff !== 0) return timeDiff

      return a.sourceIndex - b.sourceIndex
    })
    .map(entry => entry.item)
}

module.exports = {
  isOnlineMemberStoreGoods,
  searchTreasureGoods
}
