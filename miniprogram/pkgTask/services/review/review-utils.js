const REVIEW_REWARD_COINS = 10
const DEFAULT_COVER = "https://dummyimage.com/240x240/f3f6ef/97a08f&text=FC"

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value, fallback = 0) {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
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

function getSafeOrderId(order) {
  return normalizeText(order && (order._id || order.id || order.order_id || order.orderId))
}

function getSafeProductId(order) {
  return normalizeText(order && (order.product_id || order.productId))
}

function getSafeUserFcId(order) {
  return normalizeText(
    order && (
      order.user_fc_id ||
      order.userFcId
    )
  ) || normalizeText(wx.getStorageSync("fc_id"))
}

function getSafeProductTitle(order) {
  return normalizeText(
    order && (
      order.product_title ||
      order.productTitle ||
      order.title ||
      order.goods_title
    )
  )
}

function getSafeReviewStatus(order) {
  return normalizeText(order && order.review_status).toLowerCase()
}

function getSafeIncomeStatus(order) {
  return normalizeText(order && order.income_status).toLowerCase()
}

function getSafeCover(order) {
  const goodsImages = Array.isArray(order && order.goods_images) ? order.goods_images : []
  const firstGoodsImage = normalizeText(goodsImages[0])

  return normalizeText(
    order && (
      order.product_cover ||
      order.product_image ||
      order.productImage ||
      order.cover ||
      firstGoodsImage
    )
  ) || DEFAULT_COVER
}

function getSafeShopName(order) {
  return normalizeText(
    order && (
      order.shop_name ||
      order.shopName ||
      order.merchant_name ||
      order.merchantName
    )
  ) || "未知店铺"
}

function getSafeItemName(order) {
  return normalizeText(
    order && (
      order.product_title ||
      order.productTitle ||
      order.title ||
      order.goods_title
    )
  ) || "未命名商品"
}

function isReviewDone(order) {
  const reviewStatus = getSafeReviewStatus(order)
  return reviewStatus === "done" || reviewStatus === "reviewed"
}

function buildRewardText(order) {
  if (isReviewDone(order)) {
    return "这条评价已经完成，继续修改不会重复获得金币。"
  }
  return `首次完成评价，可获得 ${REVIEW_REWARD_COINS} 金币。`
}

function getUserKey(order) {
  return normalizeText(
    order && (
      order.user_fc_id ||
      order.userFcId ||
      order.user_nickname ||
      order.userNickname
    )
  )
}

module.exports = {
  REVIEW_REWARD_COINS,
  DEFAULT_COVER,
  normalizeText,
  normalizeNumber,
  toTimestamp,
  getSafeOrderId,
  getSafeProductId,
  getSafeUserFcId,
  getSafeProductTitle,
  getSafeReviewStatus,
  getSafeIncomeStatus,
  getSafeCover,
  getSafeShopName,
  getSafeItemName,
  isReviewDone,
  buildRewardText,
  getUserKey
}