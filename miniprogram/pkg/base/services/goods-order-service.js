function text(value) {
  return String(value || "").trim()
}

async function call(action, orderId, extra = {}) {
  const guestId = text(wx.getStorageSync("guest_id"))
  const fcId = guestId ? "" : text(wx.getStorageSync("fc_id"))
  if (!fcId && !guestId) throw new Error("请先登录")

  const response = await wx.cloud.callFunction({
    name: "goods_order_service",
    data: Object.assign({
      action,
      orderId: text(orderId),
      fcId,
      guestId
    }, extra)
  })
  const result = response && response.result ? response.result : {}
  if (!result.ok) {
    const error = new Error(text(result.message) || "订单操作失败，请稍后重试")
    error.code = text(result.code)
    throw error
  }
  return result
}

async function getOrder(orderId) {
  const result = await call("get_order", orderId)
  return result.order || null
}

async function listOrders(cursor = "", pageSize = 50, keyword = "") {
  const result = await call("list_orders", "", {
    cursor: text(cursor),
    pageSize,
    keyword: text(keyword)
  })
  return {
    orders: Array.isArray(result.orders) ? result.orders : [],
    nextCursor: text(result.nextCursor),
    hasMore: result.hasMore === true
  }
}

function cancelUnpaidOrder(orderId) {
  return call("cancel_unpaid", orderId)
}

function requestRefund(orderId, reason) {
  return call("request_refund", orderId, {
    reason: text(reason)
  })
}

function confirmReceive(orderId) {
  return call("confirm_receive", orderId)
}

module.exports = {
  getOrder,
  listOrders,
  cancelUnpaidOrder,
  requestRefund,
  confirmReceive
}
