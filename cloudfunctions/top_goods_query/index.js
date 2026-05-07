const cloud = require("wx-server-sdk")

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const GOODS_COLLECTION = "fc_goods"

const PHASE_CONFIG = {
  experiment: 100,
  public: 1000
}

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value, fallback = 0) {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

function getPhase(event) {
  const phase = normalizeText(event.phase).toLowerCase()
  if (phase === "public") return "public"
  return "experiment"
}

function getThreshold(phase) {
  return PHASE_CONFIG[phase] || PHASE_CONFIG.experiment
}

function getTodayRecommend(item) {
  return normalizeNumber(item.todayRecommend ?? item.today_recommend, 0)
}

function getTotalRecommend(item) {
  return normalizeNumber(item.totalRecommend ?? item.total_recommend, 0)
}

function getRecommendValue(item) {
  return normalizeNumber(item.recommend_value ?? item.recommendValue, 60)
}

function getUpdateTime(item) {
  return normalizeNumber(
    item.updateTime ??
      item.updated_at ??
      item.update_at ??
      item.onshelfTime ??
      item.onshelf_time,
    0
  )
}

function getRankCover(item) {
  return (
    item.goodsImages?.rankCover ||
    item.goodsImages?.cover ||
    item.goodsImages?.featuredCover ||
    item.goodsImages?.freshCover ||
    ""
  )
}

function getTrustStatusLabel(status) {
  const map = {
    high_trust: "高信任",
    normal_trust: "正常信任",
    mixed_feedback: "反馈分化",
    caution: "谨慎观察"
  }

  return map[normalizeText(status)] || "评价积累中"
}

function mapGoodsItem(item, rank) {
  return {
    rank,
    id: normalizeText(item.id || item.goods_id),
    storeId: normalizeText(item.store_id || item.storeId),
    merchantId: normalizeText(item.merchant_id || item.merchantId),
    shopName: normalizeText(item.shop_name || item.shopName || "会员店"),
    title: normalizeText(item.title || "未命名商品"),
    intro: normalizeText(item.intro || ""),
    price: normalizeText(item.price || "0"),
    todayRecommend: getTodayRecommend(item),
    totalRecommend: getTotalRecommend(item),
    recommendValue: getRecommendValue(item),
    trustStatus: normalizeText(item.trust_status || item.trustStatus || "normal_trust"),
    trustStatusLabel: getTrustStatusLabel(item.trust_status || item.trustStatus),
    trustSummary: normalizeText(item.trust_summary || item.trustSummary || ""),
    uniqueReviewUserCount: normalizeNumber(
      item.unique_review_user_count ?? item.uniqueReviewUserCount,
      0
    ),
    goodsImages: {
      rankCover: getRankCover(item),
      cover: item.goodsImages?.cover || "",
      freshCover: item.goodsImages?.freshCover || "",
      featuredCover: item.goodsImages?.featuredCover || ""
    }
  }
}

async function fetchAllPublicOnshelfGoods() {
  const pageSize = 200
  let skip = 0
  let allList = []
  let hasMore = true

  while (hasMore) {
    const res = await db.collection(GOODS_COLLECTION)
      .where({
        status: "onshelf",
        visibility: "public"
      })
      .skip(skip)
      .limit(pageSize)
      .get()

    const list = Array.isArray(res.data) ? res.data : []
    allList = allList.concat(list)

    if (list.length < pageSize) {
      hasMore = false
    } else {
      skip += pageSize
    }
  }

  return allList
}

function sortGoodsList(list) {
  return (list || []).sort((a, b) => {
    const todayDiff = getTodayRecommend(b) - getTodayRecommend(a)
    if (todayDiff !== 0) return todayDiff

    const totalDiff = getTotalRecommend(b) - getTotalRecommend(a)
    if (totalDiff !== 0) return totalDiff

    const scoreDiff = getRecommendValue(b) - getRecommendValue(a)
    if (scoreDiff !== 0) return scoreDiff

    return getUpdateTime(b) - getUpdateTime(a)
  })
}

exports.main = async (event, context) => {
  const limitCount = Math.max(1, Math.min(100, Number(event.limit) || 10))
  const phase = getPhase(event)
  const publicThreshold = getThreshold(phase)

  try {
    const goodsList = await fetchAllPublicOnshelfGoods()

    const qualifiedList = goodsList.filter(item => {
      return getTotalRecommend(item) >= publicThreshold
    })

    const sortedList = sortGoodsList(qualifiedList)
    const finalList = sortedList
      .slice(0, limitCount)
      .map((item, index) => mapGoodsItem(item, index + 1))

    return {
      ok: true,
      phase,
      publicThreshold,
      limit: limitCount,
      total: finalList.length,
      list: finalList
    }
  } catch (error) {
    return {
      ok: false,
      code: "DB_ERROR",
      message: error?.message || String(error),
      phase,
      publicThreshold,
      list: []
    }
  }
}