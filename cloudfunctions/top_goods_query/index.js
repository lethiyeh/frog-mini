const cloud = require("wx-server-sdk")

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const GOODS_COLLECTION = "fc_goods"
const SNAPSHOT_COLLECTION = "fc_rank_daily_snapshots"
const ORDERS_COLLECTION = "orders"
const REFERRER_APPLICATION_COLLECTION = "fc_product_referrer_applications"
const MAX_QUERY_LIMIT = 500
const GOODS_PAGE_SIZE = 200
const METRIC_QUERY_PAGE_SIZE = 100
const IN_QUERY_LIMIT = 10

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value, fallback = 0) {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

function getChinaDateKey(timestamp = Date.now()) {
  const chinaTime = new Date(timestamp + 8 * 60 * 60 * 1000)
  return chinaTime.toISOString().slice(0, 10)
}

function getPreviousChinaDateKey() {
  return getChinaDateKey(Date.now() - 24 * 60 * 60 * 1000)
}

function getGoodsKey(item) {
  return normalizeText(item && (item.id || item.goods_id || item.product_id || item._id))
}

function getRecordProductId(item) {
  return normalizeText(item && (item.product_id || item.productId || item.goods_id || item.goodsId))
}

function normalizeStatus(value) {
  return normalizeText(value).toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_")
}

function isCompletedSale(order) {
  const orderStatus = normalizeStatus(order && (order.order_status || order.orderStatus || order.status))
  const refundStatus = normalizeStatus(order && (order.refund_status || order.refundStatus))
  const excluded = ["canceled", "cancelled", "closed", "refunded", "refunding", "failed", "deleted", "已取消", "已关闭", "已退款"]
  if (excluded.includes(orderStatus) || excluded.includes(refundStatus)) return false
  return ["done", "completed", "finished", "received", "verified", "已完成", "已收货", "已核销"].includes(orderStatus)
}

function isActiveReferrerApplication(item) {
  const status = normalizeStatus(item && (item.status || item.apply_status || item.applyStatus))
  return status === "approved" && item.is_deleted !== true && item.isDeleted !== true
}

function getReferrerIdentity(item) {
  return normalizeText(item && (
    item.applicant_fc_id || item.applicantFcId || item.fc_id || item.fcId ||
    item.applicant_id || item.applicantId || item._openid || item._id
  ))
}

async function queryRecordsByProductIds(collectionName, productIds) {
  const records = []
  for (let chunkStart = 0; chunkStart < productIds.length; chunkStart += IN_QUERY_LIMIT) {
    const chunk = productIds.slice(chunkStart, chunkStart + IN_QUERY_LIMIT)
    let skip = 0
    while (true) {
      const res = await db.collection(collectionName)
        .where({ product_id: db.command.in(chunk) })
        .skip(skip)
        .limit(METRIC_QUERY_PAGE_SIZE)
        .get()
      const page = Array.isArray(res.data) ? res.data : []
      records.push(...page)
      if (page.length < METRIC_QUERY_PAGE_SIZE) break
      skip += METRIC_QUERY_PAGE_SIZE
    }
  }
  return records
}

async function fetchCommerceMetrics(productIds) {
  const metrics = new Map(productIds.map(id => [id, { referrerCount: 0, soldCount: 0 }]))
  const referrerSets = new Map(productIds.map(id => [id, new Set()]))
  if (!productIds.length) return metrics

  const orders = await queryRecordsByProductIds(ORDERS_COLLECTION, productIds)
  orders.forEach(order => {
    const productId = getRecordProductId(order)
    if (!metrics.has(productId) || !isCompletedSale(order)) return
    metrics.get(productId).soldCount += Math.max(1, Math.floor(normalizeNumber(order.quantity || order.count || order.num, 1)))
  })

  try {
    const applications = await queryRecordsByProductIds(REFERRER_APPLICATION_COLLECTION, productIds)
    applications.forEach(item => {
      const productId = getRecordProductId(item)
      const identity = getReferrerIdentity(item)
      if (!referrerSets.has(productId) || !identity || !isActiveReferrerApplication(item)) return
      referrerSets.get(productId).add(identity)
    })
  } catch (error) {
    const message = normalizeText(error && error.message).toLowerCase()
    if (!message.includes("not exist") && !message.includes("collection")) throw error
  }

  referrerSets.forEach((set, productId) => {
    metrics.get(productId).referrerCount = set.size
  })
  return metrics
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

function getShopLogo(item) {
  return normalizeText(item && (
    item.logoUrl || item.logo_url ||
    item.storeLogoUrl || item.store_logo_url ||
    item.shopLogoUrl || item.shop_logo_url
  ))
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

async function ensureSnapshotCollection() {
  if (typeof db.createCollection !== "function") return

  try {
    await db.createCollection(SNAPSHOT_COLLECTION)
  } catch (error) {
    const message = normalizeText(error && error.message).toLowerCase()
    if (!message.includes("exist") && !message.includes("already")) throw error
  }
}

function isCurrentlyPublicOnshelf(item) {
  const status = normalizeText(item && item.status).toLowerCase()
  const visibility = normalizeText((item && item.visibility) || "public").toLowerCase()
  const lifecycleStatus = normalizeText(item && (item.lifecycleStatus || item.lifecycle_status)).toLowerCase()

  return status === "onshelf" &&
    visibility === "public" &&
    item.isDeleted !== true &&
    item.is_deleted !== true &&
    lifecycleStatus !== "deleted"
}

function mapGoodsItem(snapshotItem, currentGoods, rank) {
  const goods = currentGoods || {}
  const yesterdayRecommend = normalizeNumber(
    snapshotItem.todayRecommend ?? snapshotItem.today_recommend,
    0
  )

  return {
    rank,
    id: getGoodsKey(goods) || getGoodsKey(snapshotItem),
    storeId: normalizeText(goods.store_id || goods.storeId || snapshotItem.storeId),
    merchantId: normalizeText(goods.merchant_id || goods.merchantId || snapshotItem.merchantId),
    shopName: normalizeText(goods.shop_name || goods.shopName || snapshotItem.shopName || "未命名合作伙伴"),
    logoUrl: getShopLogo(goods) || getShopLogo(snapshotItem),
    title: normalizeText(goods.title || snapshotItem.title || "未命名商品"),
    intro: normalizeText(goods.intro || snapshotItem.intro || ""),
    price: normalizeText(goods.price || snapshotItem.price || "0"),
    yesterdayRecommend,
    todayRecommend: yesterdayRecommend,
    totalRecommend: normalizeNumber(
      snapshotItem.totalRecommend ?? snapshotItem.total_recommend,
      0
    ),
    recommendValue: normalizeNumber(
      snapshotItem.recommendValue ?? snapshotItem.recommend_value,
      60
    ),
    trustStatus: normalizeText(goods.trust_status || goods.trustStatus || "normal_trust"),
    trustStatusLabel: getTrustStatusLabel(goods.trust_status || goods.trustStatus),
    trustSummary: normalizeText(goods.trust_summary || goods.trustSummary || ""),
    uniqueReviewUserCount: normalizeNumber(
      goods.unique_review_user_count ?? goods.uniqueReviewUserCount,
      0
    ),
    goodsImages: {
      rankCover: getRankCover(goods) || getRankCover(snapshotItem),
      cover: goods.goodsImages?.cover || snapshotItem.goodsImages?.cover || "",
      freshCover: goods.goodsImages?.freshCover || snapshotItem.goodsImages?.freshCover || "",
      featuredCover: goods.goodsImages?.featuredCover || snapshotItem.goodsImages?.featuredCover || ""
    }
  }
}

async function fetchSnapshot(snapshotDateKey) {
  const res = await db.collection(SNAPSHOT_COLLECTION)
    .where({ snapshotDateKey })
    .limit(1)
    .get()

  const list = Array.isArray(res.data) ? res.data : []
  return list[0] || null
}

async function fetchAllCurrentGoods() {
  let skip = 0
  const allList = []

  while (true) {
    const res = await db.collection(GOODS_COLLECTION)
      .where({
        status: "onshelf",
        visibility: "public"
      })
      .skip(skip)
      .limit(GOODS_PAGE_SIZE)
      .get()

    const pageList = Array.isArray(res.data) ? res.data : []
    allList.push(...pageList)
    if (pageList.length < GOODS_PAGE_SIZE) break
    skip += GOODS_PAGE_SIZE
  }

  return allList
}

exports.main = async event => {
  const limitCount = Math.max(1, Math.min(MAX_QUERY_LIMIT, Number(event.limit) || 10))
  const snapshotDateKey = getPreviousChinaDateKey()

  try {
    await ensureSnapshotCollection()
    const snapshot = await fetchSnapshot(snapshotDateKey)
    if (!snapshot) {
      return {
        ok: true,
        snapshotDateKey,
        limit: limitCount,
        total: 0,
        list: []
      }
    }

    const currentGoodsList = await fetchAllCurrentGoods()
    const currentGoodsMap = new Map()
    currentGoodsList.forEach(item => {
      const key = getGoodsKey(item)
      if (key && isCurrentlyPublicOnshelf(item)) currentGoodsMap.set(key, item)
    })

    const snapshotList = Array.isArray(snapshot.list) ? snapshot.list : []
    const finalList = snapshotList
      .filter(item => normalizeNumber(item.todayRecommend ?? item.today_recommend, 0) > 0)
      .filter(item => currentGoodsMap.has(getGoodsKey(item)))
      .slice(0, limitCount)
      .map((item, index) => mapGoodsItem(item, currentGoodsMap.get(getGoodsKey(item)), index + 1))
    const commerceMetrics = await fetchCommerceMetrics(finalList.map(item => item.id))
    const enrichedList = finalList.map(item => Object.assign({}, item, commerceMetrics.get(item.id)))

    return {
      ok: true,
      snapshotDateKey,
      limit: limitCount,
      total: enrichedList.length,
      list: enrichedList
    }
  } catch (error) {
    return {
      ok: false,
      code: "DB_ERROR",
      message: error?.message || String(error),
      snapshotDateKey,
      list: []
    }
  }
}
