const cloud = require("wx-server-sdk")

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const ORDERS_COLLECTION = "orders"
const GOODS_COLLECTION = "fc_goods"
const LOGS_COLLECTION = "fc_goods_recommend_logs"
const REALNAME_COLLECTION = "fc_realname_verifications"
const SOURCE_TYPE = "goods_order_share"

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeLower(value) {
  return normalizeText(value).toLowerCase()
}

function pickText(item, keys) {
  for (let i = 0; i < keys.length; i += 1) {
    const value = normalizeText(item && item[keys[i]])
    if (value) return value
  }

  return ""
}

function isCompletedOrder(order) {
  const status = normalizeLower(
    order.order_status ||
    order.orderStatus ||
    order.status
  )
  const shippingStatus = normalizeLower(order.shipping_status || order.shippingStatus)
  const verifyStatus = normalizeLower(order.verify_status || order.verifyStatus)
  const completedStatusList = ["done", "completed", "finished", "已完成"]

  return completedStatusList.includes(status) ||
    shippingStatus === "received" ||
    verifyStatus === "verified"
}

function isReviewedOrder(order) {
  const reviewStatus = normalizeLower(order.review_status || order.reviewStatus)
  const reviewLevel = normalizeLower(order.review_level || order.reviewLevel)

  return ["completed", "done", "reviewed", "已评价"].includes(reviewStatus) ||
    (!!reviewLevel && reviewLevel !== "none")
}

function isPublicRecommendableGoods(goods) {
  const status = normalizeLower(goods.status)
  const visibility = normalizeLower(goods.visibility || "public")
  const lifecycleStatus = normalizeLower(goods.lifecycleStatus || goods.lifecycle_status)

  return status === "onshelf" &&
    visibility === "public" &&
    goods.isDeleted !== true &&
    goods.is_deleted !== true &&
    lifecycleStatus !== "deleted"
}

async function findOneByDocOrFields(collectionName, id, fields) {
  if (!id) return null

  try {
    const docRes = await db.collection(collectionName).doc(id).get()
    if (docRes && docRes.data) return docRes.data
  } catch (error) {
    // Ignore doc lookup miss; legacy data may use business ids.
  }

  for (let i = 0; i < fields.length; i += 1) {
    try {
      const res = await db.collection(collectionName)
        .where({
          [fields[i]]: id
        })
        .limit(1)
        .get()

      const list = Array.isArray(res.data) ? res.data : []
      if (list.length) return list[0]
    } catch (error) {
      // Continue trying compatible legacy fields.
    }
  }

  return null
}

async function isRealnameVerifiedByFcId(fcId) {
  const safeFcId = normalizeText(fcId)
  if (!safeFcId) return false

  const res = await db.collection(REALNAME_COLLECTION)
    .where({
      fc_id: safeFcId,
      is_active: true,
      verify_status: "approved"
    })
    .limit(1)
    .get()

  const list = Array.isArray(res.data) ? res.data : []
  return list.length > 0
}

function fail(code, message) {
  return {
    ok: false,
    code,
    message
  }
}

exports.main = async event => {
  const productId = normalizeText(event.productId || event.goodsId || event.id)
  const orderId = normalizeText(event.orderId || event.order_id)
  const referrerFcId = normalizeText(event.referrerFcId || event.referrer || event.user_fc_id)
  const visitorFcId = normalizeText(event.visitorFcId || event.visitor_fc_id)
  const visitorTraceId = normalizeText(event.visitorTraceId || event.visitor_trace_id)

  if (!referrerFcId) return fail("INVALID_REFERRER", "referrerFcId required")
  if (!orderId) return fail("INVALID_ORDER_ID", "orderId required")
  if (!productId) return fail("INVALID_PRODUCT_ID", "productId required")

  try {
    const order = await findOneByDocOrFields(ORDERS_COLLECTION, orderId, [
      "id",
      "orderId",
      "order_id",
      "order_no",
      "orderNo"
    ])

    if (!order) return fail("ORDER_NOT_FOUND", "order not found")

    const orderOwnerFcId = pickText(order, ["user_fc_id", "userFcId"])
    if (orderOwnerFcId !== referrerFcId) {
      return fail("ORDER_OWNER_MISMATCH", "order does not belong to referrer")
    }

    const orderProductId = pickText(order, [
      "product_id",
      "productId",
      "goods_id",
      "goodsId"
    ])
    if (orderProductId && orderProductId !== productId) {
      return fail("ORDER_PRODUCT_MISMATCH", "order product mismatch")
    }

    if (!isCompletedOrder(order)) {
      return fail("ORDER_NOT_COMPLETED", "order is not completed")
    }

    if (!isReviewedOrder(order)) {
      return fail("ORDER_NOT_REVIEWED", "order is not reviewed")
    }

    const goods = await findOneByDocOrFields(GOODS_COLLECTION, productId, [
      "id",
      "goods_id",
      "product_id",
      "productId"
    ])

    if (!goods) return fail("GOODS_NOT_FOUND", "goods not found")
    if (!isPublicRecommendableGoods(goods)) {
      return fail("GOODS_NOT_RECOMMENDABLE", "goods is not public recommendable")
    }

    const isRealnameVerified = await isRealnameVerifiedByFcId(referrerFcId)
    if (!isRealnameVerified) {
      return fail("REALNAME_REQUIRED", "完成实名后，推荐才会进入正式记录。")
    }

    const duplicateRes = await db.collection(LOGS_COLLECTION)
      .where({
        referrerFcId,
        orderId,
        productId,
        sourceType: SOURCE_TYPE
      })
      .limit(1)
      .get()

    const duplicateList = Array.isArray(duplicateRes.data) ? duplicateRes.data : []
    if (duplicateList.length) {
      return {
        ok: true,
        status: "already_exists"
      }
    }

    await db.collection(LOGS_COLLECTION).add({
      data: {
        productId,
        orderId,
        referrerFcId,
        visitorFcId,
        visitorTraceId,
        sourceType: SOURCE_TYPE,
        touchStatus: "touched",
        convertStatus: "none",
        createdAt: db.serverDate(),
        updatedAt: db.serverDate()
      }
    })

    return {
      ok: true,
      status: "created"
    }
  } catch (error) {
    return fail("DB_ERROR", error && error.message ? error.message : String(error))
  }
}
