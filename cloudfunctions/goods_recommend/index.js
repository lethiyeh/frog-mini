const cloud = require("wx-server-sdk")

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command
const GOODS_COLLECTION = "fc_goods"

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value, fallback = 0) {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

exports.main = async (event, context) => {
  const productId = normalizeText(event.productId || event.goodsId || event.id)
  const prevLevel = normalizeText(event.prevLevel).toLowerCase()
  const nextLevel = normalizeText(event.nextLevel).toLowerCase()

  if (!productId) {
    return {
      ok: false,
      code: "INVALID_PRODUCT_ID",
      message: "productId required"
    }
  }

  const shouldAddToday = prevLevel !== "recommend" && nextLevel === "recommend"
  const shouldReduceToday = prevLevel === "recommend" && nextLevel !== "recommend"

  if (!shouldAddToday && !shouldReduceToday) {
    return {
      ok: true,
      changed: false,
      message: "no recommend delta"
    }
  }

  try {
    const goodsRes = await db.collection(GOODS_COLLECTION)
      .where({
        id: productId
      })
      .limit(1)
      .get()

    const goodsList = Array.isArray(goodsRes.data) ? goodsRes.data : []
    if (!goodsList.length) {
      return {
        ok: false,
        code: "GOODS_NOT_FOUND",
        message: "goods not found"
      }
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
    return {
      ok: false,
      code: "DB_ERROR",
      message: error?.message || String(error)
    }
  }
}