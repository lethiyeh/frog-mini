const cloud = require("wx-server-sdk")

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const GOODS_COLLECTION = "fc_goods"
const ORDERS_COLLECTION = "orders"
const REALNAME_COLLECTION = "fc_realname_verifications"

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeLower(value) {
  return normalizeText(value).toLowerCase()
}

function normalizeNumber(value, fallback = 0) {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

function pickText(item, keys) {
  for (let i = 0; i < keys.length; i += 1) {
    const value = normalizeText(item && item[keys[i]])
    if (value) return value
  }

  return ""
}

function fail(code, message) {
  return {
    ok: false,
    code,
    message
  }
}

async function findOneByDocOrFields(collectionName, id, fields) {
  if (!id) return null

  try {
    const docRes = await db.collection(collectionName).doc(id).get()
    if (docRes && docRes.data) return docRes.data
  } catch (error) {
    // Legacy data may use business ids instead of document ids.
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

function isReviewedOrder(order) {
  const reviewStatus = normalizeLower(order.review_status || order.reviewStatus)
  const reviewLevel = normalizeLower(order.review_level || order.reviewLevel)

  return ["completed", "done", "reviewed", "已评价"].includes(reviewStatus) ||
    (!!reviewLevel && reviewLevel !== "none")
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

exports.main = async (event, context) => {
  const productId = normalizeText(event.productId || event.goodsId || event.id)
  const orderId = normalizeText(event.orderId || event.order_id)
  const userFcId = normalizeText(event.userFcId || event.user_fc_id || event.reviewerFcId)
  const prevLevel = normalizeText(event.prevLevel).toLowerCase()
  const nextLevel = normalizeText(event.nextLevel).toLowerCase()

  if (!productId) {
    return fail("INVALID_PRODUCT_ID", "productId required")
  }

  if (!orderId || !userFcId) {
    return fail("CONTEXT_REQUIRED", "需要订单和实名上下文后，推荐计数才会同步。")
  }

  const shouldAddToday = prevLevel !== "recommend" && nextLevel === "recommend"
  const shouldReduceToday = prevLevel === "recommend" && nextLevel !== "recommend"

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
    if (orderOwnerFcId !== userFcId) {
      return fail("ORDER_OWNER_MISMATCH", "order does not belong to user")
    }

    const orderProductId = pickText(order, [
      "product_id",
      "productId",
      "goods_id",
      "goodsId"
    ])
    if (!orderProductId || orderProductId !== productId) {
      return fail("ORDER_PRODUCT_MISMATCH", "order product mismatch")
    }

    if (!isReviewedOrder(order)) {
      return fail("ORDER_NOT_REVIEWED", "order is not reviewed")
    }

    const isRealnameVerified = await isRealnameVerifiedByFcId(userFcId)
    if (!isRealnameVerified) {
      return fail("REALNAME_REQUIRED", "完成实名后，推荐值才会正式生效。")
    }

    if (!shouldAddToday && !shouldReduceToday) {
      return {
        ok: true,
        changed: false,
        message: "no recommend delta"
      }
    }

    const goodsRes = await db.collection(GOODS_COLLECTION)
      .where({
        id: productId
      })
      .limit(1)
      .get()

    const goodsList = Array.isArray(goodsRes.data) ? goodsRes.data : []
    if (!goodsList.length) {
      return fail("GOODS_NOT_FOUND", "goods not found")
    }

    const goods = goodsList[0]
    const currentTodayRecommend = normalizeNumber(
      goods.todayRecommend ?? goods.today_recommend,
      0
    )

    const nextTodayRecommend = shouldAddToday
      ? currentTodayRecommend + 1
      : Math.max(0, currentTodayRecommend - 1)

    const now = Date.now()

    await db.collection(GOODS_COLLECTION).doc(goods._id).update({
      data: {
        todayRecommend: nextTodayRecommend,
        today_recommend: nextTodayRecommend,
        updated_at: now,
        updateTime: now
      }
    })

    return {
      ok: true,
      changed: true,
      productId,
      todayRecommend: nextTodayRecommend
    }
  } catch (error) {
    return fail("DB_ERROR", error && error.message ? error.message : String(error))
  }
}
