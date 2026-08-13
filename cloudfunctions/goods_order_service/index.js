const cloud = require("wx-server-sdk")

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const ORDERS_COLLECTION = "orders"
const PROFILE_COLLECTION = "fc_user_profiles"
const GUEST_PROFILE_COLLECTION = "fc_guest_profiles"
const DEFAULT_PAGE_SIZE = 20
const MAX_PAGE_SIZE = 50
const SEARCH_SCAN_SIZE = 100
const MAX_SEARCH_SCAN_BATCHES = 10

function text(value) {
  return String(value || "").trim()
}

function status(value) {
  return text(value).toLowerCase().replace(/-/g, "_")
}

function normalizeSearchText(value) {
  return text(value).toLowerCase()
}

function matchesOrderKeyword(order, keyword) {
  const safeKeyword = normalizeSearchText(keyword)
  if (!safeKeyword) return true

  const haystack = [
    order && (order.order_no || order.orderNo || order.order_id || order.orderId),
    order && (order.product_title || order.productTitle || order.title),
    order && (order.shop_name || order.shopName || order.store_name || order.storeName),
    order && (
      order.sku_label ||
      order.skuLabel ||
      order.sku_name ||
      order.skuName ||
      order.spec_text ||
      order.specText ||
      order.goods_spec
    )
  ]
    .map(normalizeSearchText)
    .filter(Boolean)
    .join(" ")

  return haystack.includes(safeKeyword)
}

function fail(code, message) {
  return { ok: false, code, message }
}

function buildError(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

async function validateBuyerIdentity(source, openid, fcId, guestId) {
  const safeFcId = text(fcId)
  const safeGuestId = text(guestId)
  if (safeFcId) {
    const result = await source.collection(PROFILE_COLLECTION).where({ _openid: text(openid), fc_id: safeFcId }).limit(1).get()
    const list = Array.isArray(result && result.data) ? result.data : []
    if (list.length) return { type: "fc", id: safeFcId, field: "user_fc_id" }
  }
  if (safeGuestId) {
    const result = await source.collection(GUEST_PROFILE_COLLECTION).where({ openid: text(openid), guest_id: safeGuestId }).limit(1).get()
    const list = Array.isArray(result && result.data) ? result.data : []
    if (list.length) return { type: "guest", id: safeGuestId, field: "user_guest_id" }
  }
  throw buildError("ACCOUNT_ID_MISMATCH", "当前账号身份已变化，请重新登录后再操作")
}

async function findOrder(source, orderId) {
  const safeId = text(orderId)
  if (!safeId) throw buildError("ORDER_ID_REQUIRED", "订单编号缺失")

  try {
    const result = await source.collection(ORDERS_COLLECTION).doc(safeId).get()
    if (result && result.data) return result.data
  } catch (error) {
    // Continue compatible lookup.
  }

  const fields = ["order_no", "orderNo", "order_id", "orderId", "id"]
  for (let index = 0; index < fields.length; index += 1) {
    const result = await source.collection(ORDERS_COLLECTION)
      .where({ [fields[index]]: safeId })
      .limit(1)
      .get()
    const list = Array.isArray(result && result.data) ? result.data : []
    if (list[0]) return list[0]
  }
  throw buildError("ORDER_NOT_FOUND", "订单不存在")
}

function assertOrderOwner(order, buyer) {
  const ownerId = buyer.type === "guest"
    ? text(order.user_guest_id || order.userGuestId || (order.buyer_identity_type === "guest" && order.buyer_identity_id))
    : text(order.user_fc_id || order.userFcId || order.buyer_fc_id || order.buyerFcId || (order.buyer_identity_type === "fc" && order.buyer_identity_id))
  if (!ownerId || ownerId !== buyer.id) {
    throw buildError("ORDER_ACCESS_DENIED", "无权查看或操作该订单")
  }
}

function getOrderStatus(order) {
  return status(order.order_status || order.orderStatus || order.status)
}

function getRefundStatus(order) {
  return status(order.refund_status || order.refundStatus)
}

function getShippingStatus(order) {
  return status(order.shipping_status || order.shippingStatus)
}

function getOrderTimestamp(order) {
  const value = order && (
    order.created_at ||
    order.createdAt ||
    order.updated_at ||
    order.updatedAt ||
    order.order_time ||
    order.orderTime
  )
  if (!value) return 0
  if (typeof value === "number") return value
  if (value && typeof value.seconds === "number") return value.seconds * 1000
  if (value && typeof value._seconds === "number") return value._seconds * 1000
  if (value && typeof value.getTime === "function") return value.getTime()
  const timestamp = new Date(value).getTime()
  return Number.isFinite(timestamp) ? timestamp : 0
}

async function listBuyerOrders(source, buyer, cursor, requestedPageSize, keyword) {
  const pageSize = Math.min(
    MAX_PAGE_SIZE,
    Math.max(1, Math.floor(Number(requestedPageSize) || DEFAULT_PAGE_SIZE))
  )
  const safeKeyword = normalizeSearchText(keyword)
  let scanCursor = text(cursor)
  let sourceHasMore = true
  let scanBatchCount = 0
  const matchedOrders = []

  while (
    sourceHasMore &&
    matchedOrders.length <= pageSize &&
    scanBatchCount < MAX_SEARCH_SCAN_BATCHES
  ) {
    scanBatchCount += 1
    const query = { [buyer.field]: buyer.id }
    if (scanCursor) {
      query.order_sort_key = db.command.lt(scanCursor)
    }

    const result = await source.collection(ORDERS_COLLECTION)
      .where(query)
      .orderBy("order_sort_key", "desc")
      .limit(SEARCH_SCAN_SIZE)
      .get()
    const rows = Array.isArray(result && result.data) ? result.data : []
    rows.forEach(order => assertOrderOwner(order, buyer))

    if (!rows.length) {
      sourceHasMore = false
      break
    }

    for (let index = 0; index < rows.length; index += 1) {
      const order = rows[index]
      scanCursor = text(order.order_sort_key)
      if (matchesOrderKeyword(order, safeKeyword)) {
        matchedOrders.push(order)
        if (matchedOrders.length > pageSize) break
      }
    }

    if (matchedOrders.length > pageSize) break
    sourceHasMore = rows.length === SEARCH_SCAN_SIZE
  }

  const hasMore = matchedOrders.length > pageSize || sourceHasMore
  const orders = matchedOrders.slice(0, pageSize)
  const lastOrder = orders[orders.length - 1] || null
  const nextCursor = matchedOrders.length > pageSize
    ? text(lastOrder && lastOrder.order_sort_key)
    : scanCursor
  return {
    orders,
    hasMore,
    nextCursor: hasMore ? nextCursor : ""
  }
}

async function mutateOrder(openid, fcId, guestId, orderId, action, event) {
  return db.runTransaction(async transaction => {
    const buyer = await validateBuyerIdentity(transaction, openid, fcId, guestId)
    const order = await findOrder(transaction, orderId)
    assertOrderOwner(order, buyer)

    const docId = text(order._id)
    if (!docId) throw buildError("ORDER_DOC_ID_MISSING", "订单数据异常")

    const orderStatus = getOrderStatus(order)
    const refundStatus = getRefundStatus(order)
    const shippingStatus = getShippingStatus(order)
    const now = db.serverDate()
    let updateData = null

    if (action === "cancel_unpaid") {
      if (["canceled", "cancelled", "closed"].includes(orderStatus)) {
        return { order, idempotent: true }
      }
      if (!["pending_payment", "pending_pay", "unpaid", "to_pay"].includes(orderStatus)) {
        throw buildError("ORDER_CANNOT_CANCEL", "当前订单不能取消")
      }
      updateData = {
        order_status: "canceled",
        orderStatus: "canceled",
        canceled_at: now,
        canceledAt: now,
        updated_at: now,
        updatedAt: now
      }
    } else if (action === "request_refund") {
      if (["requested", "processing"].includes(refundStatus) || orderStatus === "refunding") {
        return { order, idempotent: true }
      }
      if (refundStatus === "approved" || orderStatus === "refunded") {
        throw buildError("ORDER_ALREADY_REFUNDED", "该订单已经退款")
      }
      if (!["to_ship", "to_verify", "paid", "unused"].includes(orderStatus)) {
        throw buildError("ORDER_CANNOT_REFUND", "当前订单暂不能申请退款")
      }
      const reason = text(event.reason).slice(0, 200)
      updateData = {
        refund_status: "requested",
        refundStatus: "requested",
        refund_reason: reason,
        refundReason: reason,
        refund_requested_at: now,
        refundRequestedAt: now,
        order_status: "refunding",
        orderStatus: "refunding",
        updated_at: now,
        updatedAt: now
      }
    } else if (action === "confirm_receive") {
      if (orderStatus === "done" && shippingStatus === "received") {
        return { order, idempotent: true }
      }
      if (orderStatus !== "to_receive" && shippingStatus !== "shipped") {
        throw buildError("ORDER_CANNOT_RECEIVE", "当前订单还不能确认收货")
      }
      if (refundStatus && !["none", "rejected"].includes(refundStatus)) {
        throw buildError("ORDER_IN_AFTERSALE", "订单正在售后处理中，不能确认收货")
      }
      updateData = {
        order_status: "done",
        orderStatus: "done",
        shipping_status: "received",
        shippingStatus: "received",
        review_status: "pending",
        received_at: now,
        receivedAt: now,
        updated_at: now,
        updatedAt: now
      }
    } else {
      throw buildError("INVALID_ACTION", "不支持的订单操作")
    }

    await transaction.collection(ORDERS_COLLECTION).doc(docId).update({
      data: updateData
    })
    return {
      orderId: docId,
      idempotent: false
    }
  })
}

exports.main = async event => {
  const wxContext = cloud.getWXContext()
  const action = status(event && event.action)
  const orderId = text(event && (event.orderId || event.order_id || event.id))
  const fcId = text(event && (event.fcId || event.fc_id || event.user_fc_id))
  const guestId = text(event && (event.guestId || event.guest_id || event.user_guest_id))

  try {
    if (action === "get_order") {
      const buyer = await validateBuyerIdentity(db, wxContext.OPENID, fcId, guestId)
      const order = await findOrder(db, orderId)
      assertOrderOwner(order, buyer)
      return { ok: true, order }
    }

    if (action === "list_orders") {
      const buyer = await validateBuyerIdentity(db, wxContext.OPENID, fcId, guestId)
      const page = await listBuyerOrders(
        db,
        buyer,
        event && event.cursor,
        event && event.pageSize,
        event && event.keyword
      )
      return Object.assign({ ok: true }, page)
    }

    const result = await mutateOrder(wxContext.OPENID, fcId, guestId, orderId, action, event || {})
    return Object.assign({ ok: true }, result)
  } catch (error) {
    console.error("goods_order_service failed", error)
    return fail(
      text(error && error.code) || "ORDER_SERVICE_FAILED",
      text(error && error.message) || "订单操作失败，请稍后重试"
    )
  }
}
