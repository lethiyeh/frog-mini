const cloud = require("wx-server-sdk")

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const ORDERS_COLLECTION = "orders"
const VERIFY_LOGS_COLLECTION = "fc_order_verify_logs"
const MERCHANTS_COLLECTION = "fc_merchants"
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const NICKNAMES_COLLECTION = "fc_nicknames"

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeLower(value) {
  return normalizeText(value).toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_")
}

function normalizeCode(value) {
  return normalizeText(value).replace(/\s+/g, "").toUpperCase()
}

function fail(code, message) {
  return {
    ok: false,
    code,
    message
  }
}

function pickText(item, keys) {
  for (let i = 0; i < keys.length; i += 1) {
    const value = normalizeText(item && item[keys[i]])
    if (value) return value
  }
  return ""
}

async function findOrder(orderId) {
  const safeId = normalizeText(orderId)
  if (!safeId) return null

  try {
    const docRes = await db.collection(ORDERS_COLLECTION).doc(safeId).get()
    if (docRes && docRes.data) return docRes.data
  } catch (error) {
    // Continue compatible lookup for business ids.
  }

  const fields = ["id", "order_id", "orderId", "order_no", "orderNo"]
  for (let i = 0; i < fields.length; i += 1) {
    try {
      const res = await db.collection(ORDERS_COLLECTION)
        .where({ [fields[i]]: safeId })
        .limit(1)
        .get()
      const list = Array.isArray(res.data) ? res.data : []
      if (list[0]) return list[0]
    } catch (error) {
      // Continue trying legacy fields.
    }
  }

  return null
}

async function findOperatorProfile(openid, fallbackFcId) {
  const safeOpenid = normalizeText(openid)
  const safeFallbackFcId = normalizeText(fallbackFcId)

  if (safeOpenid) {
    const profileRes = await db.collection(USER_PROFILES_COLLECTION)
      .where({ _openid: safeOpenid })
      .limit(1)
      .get()
    const profileList = Array.isArray(profileRes.data) ? profileRes.data : []
    if (profileList[0]) return profileList[0]

    const nicknameRes = await db.collection(NICKNAMES_COLLECTION)
      .where({ _openid: safeOpenid })
      .limit(1)
      .get()
    const nicknameList = Array.isArray(nicknameRes.data) ? nicknameRes.data : []
    if (nicknameList[0]) return nicknameList[0]
  }

  if (safeFallbackFcId) {
    return {
      fc_id: safeFallbackFcId
    }
  }

  return null
}

function isGoodsOrder(order) {
  const productType = normalizeLower(order.productType || order.product_type || order.type || order.order_category || order.orderCategory)
  const activityId = normalizeText(order.activityId || order.activity_id || order.offlineActivityId || order.offline_activity_id)
  const activityTypes = ["offline_activity", "activity", "ticket", "event"]

  if (activityId) return false
  if (activityTypes.indexOf(productType) !== -1) return false
  return true
}

async function isStoreOwnedByOperator(storeId, operatorFcId) {
  const safeStoreId = normalizeText(storeId)
  const safeOperatorFcId = normalizeText(operatorFcId)
  if (!safeStoreId || !safeOperatorFcId) return false

  const fields = ["merchant_id", "store_id", "merchantId", "storeId"]
  for (let i = 0; i < fields.length; i += 1) {
    const res = await db.collection(MERCHANTS_COLLECTION)
      .where({
        [fields[i]]: safeStoreId,
        fc_id: safeOperatorFcId
      })
      .limit(1)
      .get()
    const list = Array.isArray(res.data) ? res.data : []
    if (list[0]) return true
  }

  return false
}

async function isOperatorAllowed(order, input, operatorFcId) {
  const safeOperatorFcId = normalizeText(operatorFcId)
  const merchantId = normalizeText(input.merchantId || input.merchant_id)
  const storeId = normalizeText(input.storeId || input.store_id)
  const storeCandidates = [merchantId, storeId].filter(Boolean)
  const fcCandidates = [safeOperatorFcId].filter(Boolean)

  const orderStoreFields = [
    order.store_id,
    order.storeId,
    order.merchant_id,
    order.merchantId,
    order.merchant_store_id,
    order.merchantStoreId
  ].map(normalizeText).filter(Boolean)

  const orderFcFields = [
    order.merchant_fc_id,
    order.merchantFcId,
    order.merchant_fc_id_snapshot,
    order.merchantFcIdSnapshot,
    order.seller_fc_id,
    order.sellerFcId,
    order.store_fc_id,
    order.storeFcId
  ].map(normalizeText).filter(Boolean)

  for (let i = 0; i < storeCandidates.length; i += 1) {
    if (
      orderStoreFields.indexOf(storeCandidates[i]) !== -1 &&
      await isStoreOwnedByOperator(storeCandidates[i], safeOperatorFcId)
    ) return true
  }

  for (let i = 0; i < fcCandidates.length; i += 1) {
    if (orderFcFields.indexOf(fcCandidates[i]) !== -1) return true
  }

  return false
}

function isPickupVerifyOrder(order) {
  const deliveryType = normalizeLower(order.delivery_type || order.deliveryType)
  const orderType = normalizeLower(order.order_type || order.orderType)
  const orderStatus = normalizeLower(order.order_status || order.orderStatus || order.status)
  const verifyStatus = normalizeLower(order.verify_status || order.verifyStatus)

  return deliveryType === "pickup" ||
    deliveryType === "self_pickup" ||
    orderType === "verify" ||
    orderStatus === "to_verify" ||
    verifyStatus === "unused"
}

function isRefundOrder(order) {
  const refundStatus = normalizeLower(order.refund_status || order.refundStatus)
  const orderStatus = normalizeLower(order.order_status || order.orderStatus || order.status)
  return orderStatus === "refunding" ||
    orderStatus === "refunded" ||
    refundStatus === "requested" ||
    refundStatus === "processing" ||
    refundStatus === "approved"
}

function isCanceledOrder(order) {
  const orderStatus = normalizeLower(order.order_status || order.orderStatus || order.status)
  return orderStatus === "canceled" ||
    orderStatus === "cancelled" ||
    orderStatus === "closed" ||
    orderStatus === "已取消" ||
    orderStatus === "已关闭"
}

function isFinishedOrder(order) {
  const orderStatus = normalizeLower(order.order_status || order.orderStatus || order.status)
  const verifyStatus = normalizeLower(order.verify_status || order.verifyStatus)
  return verifyStatus === "verified" ||
    orderStatus === "done" ||
    orderStatus === "completed" ||
    orderStatus === "finished" ||
    orderStatus === "received" ||
    orderStatus === "已完成"
}

function isPendingVerifyOrder(order) {
  const orderStatus = normalizeLower(order.order_status || order.orderStatus || order.status)
  const verifyStatus = normalizeLower(order.verify_status || order.verifyStatus)
  return isPickupVerifyOrder(order) && (verifyStatus === "unused" || orderStatus === "to_verify")
}

function getVerifyCodes(order) {
  return [
    order.verifyCode,
    order.verify_code,
    order.confirmCode,
    order.confirm_code
  ].map(normalizeCode).filter(Boolean)
}

function isVerifyCodeMatched(order, inputCode) {
  const safeCode = normalizeCode(inputCode)
  if (!safeCode) return false
  return getVerifyCodes(order).indexOf(safeCode) !== -1
}

function maskVerifyCode(value) {
  const code = normalizeCode(value)
  if (!code) return ""
  if (code.length <= 4) return "****"
  return `${code.slice(0, 2)}****${code.slice(-2)}`
}

function getProductId(order) {
  return pickText(order, ["product_id", "productId", "goods_id", "goodsId", "id"])
}

async function writeVerifyLog(order, input, docId, verifyCode, now, operatorFcId) {
  try {
    await db.collection(VERIFY_LOGS_COLLECTION).add({
      data: {
        orderId: pickText(order, ["order_id", "orderId", "order_no", "orderNo", "id"]) || docId,
        orderDocId: docId,
        productId: getProductId(order),
        storeId: normalizeText(input.storeId || input.store_id) || pickText(order, ["store_id", "storeId", "merchant_store_id", "merchantStoreId"]),
        merchantId: normalizeText(input.merchantId || input.merchant_id) || pickText(order, ["merchant_id", "merchantId"]),
        operatorFcId: normalizeText(operatorFcId || input.operatorFcId || input.operator_fc_id),
        verifyCodeMasked: maskVerifyCode(verifyCode),
        verifyType: "goods_pickup",
        verifyStatus: "success",
        verifiedAt: now
      }
    })
  } catch (error) {
    console.error("写入商品订单核销日志失败：", error)
  }
}

exports.main = async event => {
  const wxContext = cloud.getWXContext()
  const orderId = normalizeText(event.orderId || event.order_id || event.id)
  const verifyCode = normalizeText(event.verifyCode || event.verify_code || event.confirmCode || event.confirm_code)

  if (!orderId) return fail("ORDER_NOT_FOUND", "订单不存在")
  if (!verifyCode) return fail("INVALID_CODE", "核销码不正确")

  try {
    const order = await findOrder(orderId)
    if (!order) return fail("ORDER_NOT_FOUND", "订单不存在")

    const operatorProfile = await findOperatorProfile(wxContext.OPENID, event.operatorFcId || event.operator_fc_id)
    const operatorFcId = normalizeText(operatorProfile && (operatorProfile.fc_id || operatorProfile.fcId))
    if (!operatorFcId) return fail("NO_PERMISSION", "无权限核销")

    if (!await isOperatorAllowed(order, event, operatorFcId)) {
      return fail("NO_PERMISSION", "无权限核销")
    }

    if (!isGoodsOrder(order)) {
      return fail("INVALID_STATUS", "订单状态不可核销")
    }

    if (!isPickupVerifyOrder(order) || !isPendingVerifyOrder(order)) {
      return fail("INVALID_STATUS", "订单状态不可核销")
    }

    if (isRefundOrder(order) || isCanceledOrder(order) || isFinishedOrder(order)) {
      return fail("INVALID_STATUS", "订单状态不可核销")
    }

    if (!isVerifyCodeMatched(order, verifyCode)) {
      return fail("INVALID_CODE", "核销码不正确")
    }

    const docId = normalizeText(order._id || orderId)
    if (!docId) return fail("ORDER_NOT_FOUND", "订单不存在")

    const now = db.serverDate()
    const verifiedBy = operatorFcId || normalizeText(event.merchantId || event.merchant_id || event.storeId || event.store_id) || "merchant"

    await db.collection(ORDERS_COLLECTION).doc(docId).update({
      data: {
        verify_status: "verified",
        verifyStatus: "verified",
        order_status: "done",
        orderStatus: "done",
        shipping_status: "none",
        shippingStatus: "none",
        verified_at: now,
        verifiedAt: now,
        verified_by: verifiedBy,
        verifiedBy: verifiedBy,
        updated_at: now,
        updatedAt: now
      }
    })

    await writeVerifyLog(order, event, docId, verifyCode, now, operatorFcId)

    return {
      ok: true,
      status: "verified",
      message: "核销成功"
    }
  } catch (error) {
    console.error("商品订单核销失败：", error)
    return fail("DB_ERROR", error && error.message ? error.message : "核销失败，请稍后再试")
  }
}
