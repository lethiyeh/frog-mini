const cloud = require("wx-server-sdk")

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const _ = db.command
const GOODS_COLLECTION = "fc_goods"
const SNAPSHOT_COLLECTION = "fc_rank_daily_snapshots"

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

function mapSnapshotItem(item, rank) {
  return {
    rank,
    id: normalizeText(item.id || item.goods_id),
    storeId: normalizeText(item.store_id || item.storeId),
    merchantId: normalizeText(item.merchant_id || item.merchantId),
    shopName: normalizeText(item.shop_name || item.shopName || "会员店"),
    title: normalizeText(item.title || "未命名商品"),
    intro: normalizeText(item.intro || ""),
    price: normalizeText(item.price || "0"),
    todayRecommend: normalizeNumber(item.todayRecommend ?? item.today_recommend, 0),
    totalRecommend: normalizeNumber(item.totalRecommend ?? item.total_recommend, 0),
    recommendValue: normalizeNumber(item.recommend_value ?? item.recommendValue, 60),
    goodsImages: {
      cover: item.goodsImages?.cover || "",
      freshCover: item.goodsImages?.freshCover || "",
      featuredCover: item.goodsImages?.featuredCover || "",
      rankCover: item.goodsImages?.rankCover || ""
    }
  }
}

async function queryTodayTop100() {
  const res = await db.collection(GOODS_COLLECTION)
    .where({
      status: "onshelf",
      visibility: "public",
      todayRecommend: _.gt(0)
    })
    .orderBy("todayRecommend", "desc")
    .orderBy("totalRecommend", "desc")
    .orderBy("recommend_value", "desc")
    .orderBy("updateTime", "desc")
    .limit(100)
    .get()

  const list = Array.isArray(res.data) ? res.data : []
  return list.map((item, index) => mapSnapshotItem(item, index + 1))
}

async function saveSnapshot(snapshotDateKey, list) {
  const oldRes = await db.collection(SNAPSHOT_COLLECTION)
    .where({
      snapshotDateKey
    })
    .limit(1)
    .get()

  const oldList = Array.isArray(oldRes.data) ? oldRes.data : []
  const now = Date.now()
  const payload = {
    snapshotDateKey,
    list,
    count: list.length,
    created_at: now,
    updated_at: now,
    updateTime: now
  }

  if (oldList.length > 0) {
    await db.collection(SNAPSHOT_COLLECTION).doc(oldList[0]._id).update({
      data: payload
    })
  } else {
    await db.collection(SNAPSHOT_COLLECTION).add({
      data: payload
    })
  }
}

async function resetTodayRecommendBatch() {
  let resetCount = 0

  while (true) {
    const res = await db.collection(GOODS_COLLECTION)
      .where({
        todayRecommend: _.gt(0)
      })
      .field({
        _id: true
      })
      .limit(100)
      .get()

    const list = Array.isArray(res.data) ? res.data : []
    if (!list.length) break

    for (const item of list) {
      await db.collection(GOODS_COLLECTION).doc(item._id).update({
        data: {
          todayRecommend: 0,
          today_recommend: 0,
          updated_at: Date.now(),
          updateTime: Date.now()
        }
      })
      resetCount += 1
    }
  }

  return resetCount
}

exports.main = async (event, context) => {
  try {
    const snapshotDateKey = getChinaDateKey(Date.now() - 1000)
    const top100List = await queryTodayTop100()

    await saveSnapshot(snapshotDateKey, top100List)
    const resetCount = await resetTodayRecommendBatch()

    return {
      ok: true,
      snapshotDateKey,
      snapshotCount: top100List.length,
      resetCount
    }
  } catch (error) {
    return {
      ok: false,
      code: "RESET_ERROR",
      message: error?.message || String(error)
    }
  }
}