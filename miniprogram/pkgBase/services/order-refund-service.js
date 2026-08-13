const db = wx.cloud.database()
const ORDERS_COLLECTION = "orders"

function normalizeText(value) {
  return String(value || "").trim()
}

async function resolveOrderDocId(orderId) {
  const safeId = normalizeText(orderId)
  if (!safeId) {
    throw new Error("order id is required")
  }

  try {
    const docRes = await db.collection(ORDERS_COLLECTION).doc(safeId).get()
    if (docRes && docRes.data && docRes.data._id) {
      return docRes.data._id
    }
  } catch (error) {
    // Continue compatible lookup.
  }

  const fields = ["id", "order_id", "orderId", "order_no", "orderNo"]
  for (let i = 0; i < fields.length; i += 1) {
    const res = await db.collection(ORDERS_COLLECTION)
      .where({ [fields[i]]: safeId })
      .limit(1)
      .get()
    const list = Array.isArray(res.data) ? res.data : []
    if (list[0] && list[0]._id) {
      return list[0]._id
    }
  }

  throw new Error("order not found")
}

async function updateOrder(orderId, data) {
  const docId = await resolveOrderDocId(orderId)
  await db.collection(ORDERS_COLLECTION).doc(docId).update({ data })
  return { docId }
}

async function requestRefund(orderId, reason) {
  const now = new Date()
  const refundReason = normalizeText(reason)

  return updateOrder(orderId, {
    refund_status: "requested",
    refundStatus: "requested",
    refund_reason: refundReason,
    refundReason,
    refund_requested_at: now,
    refundRequestedAt: now,
    order_status: "refunding",
    orderStatus: "refunding",
    updated_at: now,
    updatedAt: now
  })
}

async function approveRefund(orderId) {
  const now = new Date()

  return updateOrder(orderId, {
    refund_status: "approved",
    refundStatus: "approved",
    order_status: "refunded",
    orderStatus: "refunded",
    refunded_at: now,
    refundedAt: now,
    updated_at: now,
    updatedAt: now
  })
}

async function cancelUnpaidOrder(orderId) {
  const now = new Date()

  return updateOrder(orderId, {
    order_status: "canceled",
    orderStatus: "canceled",
    canceled_at: now,
    canceledAt: now,
    updated_at: now,
    updatedAt: now
  })
}

module.exports = {
  requestRefund,
  approveRefund,
  cancelUnpaidOrder
}
