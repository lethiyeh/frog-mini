const merchantCloudService = require("./merchant-cloud-service")

const ORDERS_COLLECTION = "orders"
const CURRENT_MERCHANT_KEY = "pkgbase_current_merchant_id"
const LEGACY_CURRENT_STORE_KEY = "fc_current_store_id"

const db = wx.cloud.database()

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeStatus(value) {
  return normalizeText(value).toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_")
}

function normalizeNumber(value) {
  if (value === null || value === undefined) return 0
  const text = String(value).replace(/[^\d.-]/g, "")
  const num = Number(text)
  return Number.isFinite(num) ? num : 0
}

function formatMoney(value) {
  return normalizeNumber(value).toFixed(2)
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

function isToday(value) {
  const time = toTimestamp(value)
  if (!time) return false

  const now = new Date()
  const target = new Date(time)
  return (
    now.getFullYear() === target.getFullYear() &&
    now.getMonth() === target.getMonth() &&
    now.getDate() === target.getDate()
  )
}

function getOrderTime(order) {
  return (
    order.paid_at ||
    order.pay_time ||
    order.payTime ||
    order.order_time ||
    order.orderTime ||
    order.created_at ||
    order.createdAt ||
    order.updateTime ||
    order.updated_at
  )
}

function getLockedStoreId(inputStoreId) {
  return (
    normalizeText(inputStoreId) ||
    normalizeText(wx.getStorageSync(CURRENT_MERCHANT_KEY)) ||
    normalizeText(wx.getStorageSync(LEGACY_CURRENT_STORE_KEY))
  )
}

function getOrderKey(order) {
  return normalizeText(order && (order._id || order.id || order.order_no || order.orderNo))
}

function isOrderForStore(order, storeId) {
  const safeStoreId = normalizeText(storeId)
  if (!order || !safeStoreId) return false

  const fields = [
    order.store_id,
    order.storeId,
    order.merchant_id,
    order.merchantId,
    order.merchant_store_id,
    order.merchantStoreId
  ]

  return fields.some(value => normalizeText(value) === safeStoreId)
}

function isRevenueOrder(order) {
  const incomeStatus = normalizeStatus(order.income_status || order.incomeStatus)
  const orderStatus = normalizeStatus(order.order_status || order.orderStatus || order.status)
  const refundStatus = normalizeStatus(order.refund_status || order.refundStatus)

  if (incomeStatus === "invalid") return false
  if (orderStatus === "canceled" || orderStatus === "cancelled" || orderStatus === "closed") return false
  if (refundStatus && refundStatus !== "none" && refundStatus !== "rejected") return false
  return true
}

function getOrderIncomeAmount(order) {
  const explicitIncome = normalizeNumber(
    order.merchant_income_amount ||
    order.merchantIncomeAmount ||
    order.income_amount ||
    order.incomeAmount ||
    order.settle_amount ||
    order.settleAmount
  )

  if (explicitIncome > 0) return explicitIncome

  return normalizeNumber(
    order.order_amount ||
    order.orderAmount ||
    order.total_amount ||
    order.totalAmount ||
    order.pay_amount ||
    order.payAmount ||
    order.amount ||
    order.price ||
    order.product_price ||
    order.productPrice
  )
}

function getPlatformServiceFee(order) {
  return normalizeNumber(
    order.platform_service_fee_amount ||
    order.platformServiceFeeAmount ||
    order.platform_service_fee ||
    order.platformServiceFee ||
    order.service_fee ||
    order.serviceFee
  )
}

function getRewardCost(order) {
  return normalizeNumber(
    order.reward_cost_amount ||
    order.rewardCostAmount ||
    order.promotion_cost_amount ||
    order.promotionCostAmount ||
    order.bonus_amount ||
    order.bonusAmount ||
    order.coin_reward_amount ||
    order.coinRewardAmount
  )
}

function getSettleBucket(order) {
  const incomeStatus = normalizeStatus(order.income_status || order.incomeStatus)
  const settleStatus = normalizeStatus(order.settle_status || order.settleStatus)
  const status = incomeStatus || settleStatus

  if (status === "settled" || status === "paid" || status === "withdrawn") return "settled"
  if (status === "available" || status === "settleable" || status === "arrived") return "available"
  return "pending"
}

function dedupeOrders(list) {
  const map = {}

  ;(list || []).forEach(item => {
    const key = getOrderKey(item)
    if (!key) return
    map[key] = item
  })

  return Object.keys(map).map(key => map[key])
}

async function queryOrdersByField(field, storeId) {
  try {
    const res = await db.collection(ORDERS_COLLECTION).where({
      [field]: storeId
    }).limit(200).get()

    return Array.isArray(res.data) ? res.data : []
  } catch (error) {
    console.error(`读取会员店收入订单失败：${field}`, error)
    return []
  }
}

async function fetchStoreOrders(storeId) {
  const safeStoreId = normalizeText(storeId)
  if (!safeStoreId) return []

  const fields = ["store_id", "merchant_id", "storeId", "merchantId", "merchant_store_id"]
  const results = await Promise.all(fields.map(field => queryOrdersByField(field, safeStoreId)))
  return dedupeOrders([].concat(...results)).filter(item => isOrderForStore(item, safeStoreId))
}

async function resolveStoreName(storeId) {
  try {
    const list = await merchantCloudService.getMerchantList()
    const match = (list || []).find(item => normalizeText(item.merchantId) === normalizeText(storeId))
    return normalizeText(match && match.shopName)
  } catch (error) {
    console.error("读取会员店名称失败：", error)
    return ""
  }
}

function buildEmptySummary(storeId, storeName, hasStoreContext) {
  return {
    hasStoreContext,
    storeId: normalizeText(storeId),
    storeName: normalizeText(storeName) || "当前会员店",
    orderCount: 0,
    todayIncomeAmount: 0,
    totalIncomeAmount: 0,
    pendingSettleAmount: 0,
    availableSettleAmount: 0,
    settledAmount: 0,
    platformServiceFeeAmount: 0,
    rewardCostAmount: 0
  }
}

function summarizeOrders(storeId, storeName, orders) {
  const summary = buildEmptySummary(storeId, storeName, true)

  ;(orders || []).filter(isRevenueOrder).forEach(order => {
    const incomeAmount = getOrderIncomeAmount(order)
    const bucket = getSettleBucket(order)

    summary.orderCount += 1
    summary.totalIncomeAmount += incomeAmount
    summary.platformServiceFeeAmount += getPlatformServiceFee(order)
    summary.rewardCostAmount += getRewardCost(order)

    if (isToday(getOrderTime(order))) {
      summary.todayIncomeAmount += incomeAmount
    }

    if (bucket === "settled") {
      summary.settledAmount += incomeAmount
    } else if (bucket === "available") {
      summary.availableSettleAmount += incomeAmount
    } else {
      summary.pendingSettleAmount += incomeAmount
    }
  })

  return summary
}

async function getMerchantIncomeSummary(params = {}) {
  const storeId = getLockedStoreId(params.storeId)

  if (!storeId) {
    return buildEmptySummary("", "", false)
  }

  const storeName = await resolveStoreName(storeId)
  const orders = await fetchStoreOrders(storeId)
  return summarizeOrders(storeId, storeName, orders)
}

module.exports = {
  formatMoney,
  getMerchantIncomeSummary
}
