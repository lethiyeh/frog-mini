const merchantCloudService = require("./merchant-cloud-service")

const ORDERS_COLLECTION = "orders"
const CURRENT_MERCHANT_KEY = "pkgbase_current_merchant_id"
const LEGACY_CURRENT_STORE_KEY = "fc_current_store_id"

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

function formatDate(value) {
  const time = toTimestamp(value)
  if (!time) return "暂无记录"

  const date = new Date(time)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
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

function getOrderAmount(order) {
  return normalizeNumber(
    order.paid_amount ||
    order.paidAmount ||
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

function getOrderTime(order) {
  return (
    order.paid_at ||
    order.pay_time ||
    order.payTime ||
    order.order_time ||
    order.orderTime ||
    order.created_at ||
    order.createdAt ||
    order.updated_at ||
    order.updatedAt ||
    order.updateTime
  )
}

function getUserFcId(order) {
  return normalizeText(
    order.user_fc_id ||
    order.userFcId ||
    order.buyer_fc_id ||
    order.buyerFcId ||
    order.fc_id ||
    order.fcId
  )
}

function getNickname(order) {
  return normalizeText(
    order.nickname ||
    order.user_nickname ||
    order.userNickname ||
    order.buyer_nickname ||
    order.buyerNickname ||
    order.buyer_name ||
    order.buyerName
  )
}

function getAvatarUrl(order) {
  return normalizeText(
    order.avatar_url ||
    order.avatarUrl ||
    order.user_avatar_url ||
    order.userAvatarUrl ||
    order.avatar ||
    order.buyer_avatar_url ||
    order.buyerAvatarUrl
  )
}

function getUserKey(order) {
  return (
    getUserFcId(order) ||
    normalizeText(order.openid || order.open_id || order.user_openid || order.userOpenid) ||
    normalizeText(order.user_id || order.userId || order.buyer_id || order.buyerId) ||
    getNickname(order) ||
    `order_${getOrderKey(order)}`
  )
}

function isOldCustomer(customer) {
  return Number(customer.orderCount || 0) >= 2 && Number(customer.totalSpentAmount || 0) > 0
}

function getAvatarText(customer) {
  const source = normalizeText(customer.nickname || customer.userFcId || "客")
  return source.charAt(0) || "客"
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
    console.error(`读取老客户订单失败：${field}`, error)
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
    console.error("读取老客户店铺名称失败：", error)
    return ""
  }
}

function buildEmptyArchive(storeId, storeName, hasStoreContext) {
  return {
    hasStoreContext,
    storeId: normalizeText(storeId),
    storeName: normalizeText(storeName) || "当前会员店",
    customerTotal: 0,
    oldCustomerTotal: 0,
    repurchaseCustomerTotal: 0,
    customers: []
  }
}

function aggregateCustomers(storeId, storeName, orders) {
  const map = {}

  ;(orders || []).forEach(order => {
    const userKey = getUserKey(order)
    if (!userKey) return

    if (!map[userKey]) {
      map[userKey] = {
        userKey,
        userFcId: getUserFcId(order),
        nickname: getNickname(order),
        avatarUrl: getAvatarUrl(order),
        latestOrderTime: "",
        latestOrderTimestamp: 0,
        latestOrderTimeText: "暂无记录",
        orderCount: 0,
        totalSpentAmount: 0,
        totalSpentText: "¥0.00",
        isOldCustomer: false,
        avatarText: "客"
      }
    }

    const customer = map[userKey]
    const orderTime = getOrderTime(order)
    const orderTimestamp = toTimestamp(orderTime)

    customer.orderCount += 1
    customer.totalSpentAmount += getOrderAmount(order)
    customer.userFcId = customer.userFcId || getUserFcId(order)
    customer.nickname = customer.nickname || getNickname(order)
    customer.avatarUrl = customer.avatarUrl || getAvatarUrl(order)

    if (orderTimestamp > customer.latestOrderTimestamp) {
      customer.latestOrderTimestamp = orderTimestamp
      customer.latestOrderTime = orderTime || ""
      customer.latestOrderTimeText = formatDate(orderTime)
    }
  })

  const customers = Object.keys(map)
    .map(key => {
      const customer = map[key]
      customer.isOldCustomer = isOldCustomer(customer)
      customer.avatarText = getAvatarText(customer)
      customer.displayName = normalizeText(customer.nickname) || "未命名客户"
      customer.totalSpentText = `¥${formatMoney(customer.totalSpentAmount)}`
      return customer
    })
    .sort((a, b) => {
      if (b.isOldCustomer !== a.isOldCustomer) return b.isOldCustomer ? 1 : -1
      if (b.orderCount !== a.orderCount) return b.orderCount - a.orderCount
      return b.latestOrderTimestamp - a.latestOrderTimestamp
    })

  return {
    hasStoreContext: true,
    storeId: normalizeText(storeId),
    storeName: normalizeText(storeName) || "当前会员店",
    customerTotal: customers.length,
    oldCustomerTotal: customers.filter(item => item.isOldCustomer).length,
    repurchaseCustomerTotal: customers.filter(item => Number(item.orderCount || 0) >= 2).length,
    customers
  }
}

async function getMerchantCustomerArchive(params = {}) {
  const storeId = getLockedStoreId(params.storeId)

  if (!storeId) {
    return buildEmptyArchive("", "", false)
  }

  const storeName = await resolveStoreName(storeId)
  const orders = await fetchStoreOrders(storeId)
  return aggregateCustomers(storeId, storeName, orders)
}

module.exports = {
  formatMoney,
  getMerchantCustomerArchive
}
