const {
  normalizeText,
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
  buildRewardText
} = require("./review-utils")

const ORDERS_COLLECTION = "orders"

function buildTaskFromOrder(order, levelOptions) {
  if (!order) return null

  return {
    id: getSafeOrderId(order),
    cover: getSafeCover(order),
    shopName: getSafeShopName(order),
    itemName: getSafeItemName(order),
    statusText: isReviewDone(order) ? "可修改" : "待评价",
    rewardText: buildRewardText(order),
    selectedLevel: normalizeText(order.review_level),
    comment: normalizeText(order.review_comment),
    levelOptions: Array.isArray(levelOptions) ? levelOptions.map(item => ({ ...item })) : []
  }
}

async function fetchOrderById(db, orderId) {
  if (!orderId) return null

  try {
    const byDocRes = await db.collection(ORDERS_COLLECTION).doc(orderId).get()
    if (byDocRes && byDocRes.data) {
      return byDocRes.data
    }
  } catch (error) {
    console.error("按文档ID读取订单失败：", error)
  }

  try {
    const byOrderNoRes = await db.collection(ORDERS_COLLECTION)
      .where({
        order_no: orderId
      })
      .limit(1)
      .get()

    const list = Array.isArray(byOrderNoRes.data) ? byOrderNoRes.data : []
    if (list.length > 0) {
      return list[0]
    }
  } catch (error) {
    console.error("按订单号读取订单失败：", error)
  }

  return null
}

function normalizeOrder(order) {
  if (!order) return null

  return {
    ...order,
    _id: getSafeOrderId(order),
    product_id: getSafeProductId(order),
    review_status: getSafeReviewStatus(order),
    income_status: getSafeIncomeStatus(order)
  }
}

async function fetchAllOrdersByField(db, field, value) {
  const safeValue = normalizeText(value)
  if (!safeValue) return []

  const batchSize = 100
  let skip = 0
  let all = []
  let hasMore = true

  while (hasMore) {
    const res = await db.collection(ORDERS_COLLECTION)
      .where({
        [field]: safeValue
      })
      .skip(skip)
      .limit(batchSize)
      .get()

    const list = Array.isArray(res.data) ? res.data : []
    all = all.concat(list)

    if (list.length < batchSize) {
      hasMore = false
    } else {
      skip += batchSize
    }
  }

  return all
}

function dedupeOrders(list) {
  const map = {}

  ;(list || []).forEach(item => {
    const id = getSafeOrderId(item)
    if (!id) return
    map[id] = item
  })

  return Object.keys(map).map(key => map[key])
}

function isSameProductOrder(baseOrder, candidateOrder) {
  const baseProductId = getSafeProductId(baseOrder)
  const candidateProductId = getSafeProductId(candidateOrder)

  if (baseProductId && candidateProductId) {
    return baseProductId === candidateProductId
  }

  const baseTitle = getSafeProductTitle(baseOrder)
  const candidateTitle = getSafeProductTitle(candidateOrder)

  if (baseTitle && candidateTitle) {
    return baseTitle === candidateTitle
  }

  return false
}

async function fetchSameUserOrders(db, order) {
  const userFcId = getSafeUserFcId(order)
  if (!userFcId) return []

  const [listA, listB] = await Promise.all([
    fetchAllOrdersByField(db, "user_fc_id", userFcId),
    fetchAllOrdersByField(db, "userFcId", userFcId)
  ])

  return dedupeOrders([...(listA || []), ...(listB || [])])
}

async function syncSameProductReviewedOrders(db, order, payload) {
  const currentOrderId = getSafeOrderId(order)
  if (!currentOrderId) return

  const sameUserOrders = await fetchSameUserOrders(db, order)
  const syncTargets = (sameUserOrders || []).filter(item => {
    const itemId = getSafeOrderId(item)
    if (!itemId || itemId === currentOrderId) return false
    if (!isSameProductOrder(order, item)) return false
    return isReviewDone(item)
  })

  for (const item of syncTargets) {
    const itemId = getSafeOrderId(item)
    if (!itemId) continue

    await db.collection(ORDERS_COLLECTION).doc(itemId).update({
      data: {
        review_status: "done",
        review_level: payload.selectedLevel,
        review_comment: payload.comment,
        review_updated_at: payload.now,
        updated_at: payload.now,
        updateTime: payload.now
      }
    })
  }
}

module.exports = {
  ORDERS_COLLECTION,
  buildTaskFromOrder,
  fetchOrderById,
  normalizeOrder,
  fetchAllOrdersByField,
  dedupeOrders,
  isSameProductOrder,
  fetchSameUserOrders,
  syncSameProductReviewedOrders
}