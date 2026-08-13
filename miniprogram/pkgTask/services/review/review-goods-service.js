const {
  normalizeText,
  toTimestamp,
  isReviewDone,
  getUserKey
} = require("./review-utils")

const ORDERS_COLLECTION = "orders"
const GOODS_COLLECTION = "fc_goods"

function getLevelScore(level) {
  const map = {
    recommend: 100,
    hold: 60,
    not_recommend: 35,
    blacklist: 10
  }

  return map[level] || 60
}

function buildReviewSampleStatus(uniqueCount) {
  if (uniqueCount >= 20) return "mature"
  if (uniqueCount >= 5) return "basic"
  return "insufficient"
}

function resolveTrustStatus(payload) {
  const {
    uniqueCount,
    recommendValue,
    recommendCount,
    holdCount,
    notRecommendCount,
    blacklistCount
  } = payload

  if (uniqueCount === 0) return "normal_trust"

  const negativeCount = notRecommendCount + blacklistCount
  const negativeRate = uniqueCount > 0 ? negativeCount / uniqueCount : 0

  if (blacklistCount >= 2 || recommendValue < 45 || negativeRate >= 0.5) {
    return "caution"
  }

  if (recommendValue >= 80 && negativeRate < 0.2 && blacklistCount === 0) {
    return "high_trust"
  }

  if (negativeRate >= 0.3 || (recommendCount > 0 && holdCount > 0 && negativeCount > 0)) {
    return "mixed_feedback"
  }

  return "normal_trust"
}

function buildTrustSummary(payload) {
  const {
    uniqueCount,
    sampleStatus,
    trustStatus,
    recommendCount,
    holdCount,
    notRecommendCount,
    blacklistCount
  } = payload

  if (uniqueCount === 0) {
    return "这件宝物还在等第一批真实买家留下判断。"
  }

  if (sampleStatus === "insufficient") {
    if (recommendCount > 0 && notRecommendCount === 0 && blacklistCount === 0) {
      return "刚有第一批买家愿意推荐，还在继续积累样本。"
    }

    if (blacklistCount > 0 || notRecommendCount > 0) {
      return "已经出现第一批谨慎反馈，下单前建议先判断。"
    }

    return "目前已有少量真实判断，平台还在继续观察。"
  }

  if (trustStatus === "high_trust") {
    return "多数买家当前愿意推荐，这件宝物的信任感已经立起来了。"
  }

  if (trustStatus === "caution") {
    return "近期负向反馈偏多，下单前建议先仔细判断。"
  }

  if (trustStatus === "mixed_feedback") {
    return "评价正在分化，有人愿意推荐，也有人选择保留。"
  }

  if (holdCount > 0 && recommendCount > 0) {
    return "整体反馈还不错，但也有人选择先放一放。"
  }

  return "整体反馈比较平稳，可以先看看再决定。"
}

async function fetchReviewedOrdersByProductId(db, productId) {
  if (!productId) return []

  const res = await db.collection(ORDERS_COLLECTION)
    .where({
      product_id: productId
    })
    .limit(200)
    .get()

  const list = Array.isArray(res.data) ? res.data : []
  return list.filter(item => isReviewDone(item))
}

async function rebuildGoodsTrustSummary(db, productId) {
  if (!productId) return

  const reviewedOrders = await fetchReviewedOrdersByProductId(db, productId)
  const latestMap = {}

  reviewedOrders.forEach(item => {
    const userKey = getUserKey(item)
    if (!userKey) return

    const prev = latestMap[userKey]
    const currentTime = toTimestamp(
      item.review_updated_at || item.review_submitted_at || item.updated_at || item.created_at
    )
    const prevTime = toTimestamp(
      prev && (prev.review_updated_at || prev.review_submitted_at || prev.updated_at || prev.created_at)
    )

    if (!prev || currentTime > prevTime) {
      latestMap[userKey] = item
    }
  })

  const effectiveOrders = Object.values(latestMap)
  const uniqueCount = effectiveOrders.length

  const goodsRes = await db.collection(GOODS_COLLECTION)
    .where({
      id: productId
    })
    .limit(1)
    .get()

  const goodsList = Array.isArray(goodsRes.data) ? goodsRes.data : []
  if (!goodsList.length) return

  if (!uniqueCount) {
    const now = Date.now()
    await db.collection(GOODS_COLLECTION).doc(goodsList[0]._id).update({
      data: {
        recommend_value: 60,
        trust_status: "normal_trust",
        trust_summary: "这件宝物还在等第一批真实买家留下判断。",
        unique_review_user_count: 0,
        review_sample_status: "insufficient",
        recommend_count: 0,
        hold_count: 0,
        not_recommend_count: 0,
        blacklist_count: 0,
        totalRecommend: 0,
        total_recommend: 0,
        updated_at: now,
        updateTime: now
      }
    })
    return
  }

  let scoreTotal = 0
  let recommendCount = 0
  let holdCount = 0
  let notRecommendCount = 0
  let blacklistCount = 0

  effectiveOrders.forEach(item => {
    const level = normalizeText(item.review_level)
    scoreTotal += getLevelScore(level)

    if (level === "recommend") recommendCount += 1
    else if (level === "hold") holdCount += 1
    else if (level === "not_recommend") notRecommendCount += 1
    else if (level === "blacklist") blacklistCount += 1
  })

  const baseAvg = scoreTotal / uniqueCount
  const sampleFactor = Math.min(1, uniqueCount / 5)
  const recommendValue = Math.round((baseAvg * sampleFactor + 60 * (1 - sampleFactor)) * 10) / 10
  const sampleStatus = buildReviewSampleStatus(uniqueCount)
  const trustStatus = resolveTrustStatus({
    uniqueCount,
    recommendValue,
    recommendCount,
    holdCount,
    notRecommendCount,
    blacklistCount
  })
  const trustSummary = buildTrustSummary({
    uniqueCount,
    sampleStatus,
    trustStatus,
    recommendCount,
    holdCount,
    notRecommendCount,
    blacklistCount
  })

  const now = Date.now()

  await db.collection(GOODS_COLLECTION).doc(goodsList[0]._id).update({
    data: {
      recommend_value: recommendValue,
      trust_status: trustStatus,
      trust_summary: trustSummary,
      unique_review_user_count: uniqueCount,
      review_sample_status: sampleStatus,
      recommend_count: recommendCount,
      hold_count: holdCount,
      not_recommend_count: notRecommendCount,
      blacklist_count: blacklistCount,
      totalRecommend: recommendCount,
      total_recommend: recommendCount,
      updated_at: now,
      updateTime: now
    }
  })
}

async function syncGoodsRecommend(productId, prevLevel, nextLevel, options = {}) {
  const safeProductId = normalizeText(productId)
  if (!safeProductId) return

  const orderId = normalizeText(options.orderId || options.order_id)
  const userFcId = normalizeText(options.userFcId || options.user_fc_id || options.reviewerFcId)

  try {
    const res = await wx.cloud.callFunction({
      name: "goods_recommend",
      data: {
        productId: safeProductId,
        prevLevel: normalizeText(prevLevel).toLowerCase(),
        nextLevel: normalizeText(nextLevel).toLowerCase(),
        orderId,
        userFcId
      }
    })

    const result = (res && res.result) || {}
    if (!result.ok) {
      console.error("同步商品今日推荐数失败：", result)
    }
  } catch (error) {
    console.error("调用 goods_recommend 失败：", error)
  }
}

module.exports = {
  GOODS_COLLECTION,
  getLevelScore,
  buildReviewSampleStatus,
  resolveTrustStatus,
  buildTrustSummary,
  fetchReviewedOrdersByProductId,
  rebuildGoodsTrustSummary,
  syncGoodsRecommend
}
