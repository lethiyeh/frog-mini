const cloud = require("wx-server-sdk")
const crypto = require("crypto")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV,
})

const db = cloud.database()
const BUBBLE_COLLECTION = "fc_bubbles"
const BLESS_LOG_COLLECTION = "fc_bubble_bless_logs"

function normalizeText(value) {
  return String(value || "").trim()
}

function fail(code, message) {
  return {
    ok: false,
    code,
    message,
  }
}

function normalizeDocId(value) {
  return normalizeText(value)
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 80)
}

function getBlessLogId(blesserId, bubbleId) {
  const raw = `bless_${normalizeDocId(blesserId)}_${normalizeDocId(bubbleId)}`
  if (raw.length <= 120) return raw
  const hash = crypto.createHash("sha1").update(raw).digest("hex").slice(0, 24)
  return `bless_${hash}`
}

function isCollectionExistsError(error) {
  const message = String((error && (error.errMsg || error.message)) || error || "")
  return /collection.*exist|already exists|already exist|集合.*存在/i.test(message)
}

async function ensureBlessCollection() {
  if (typeof db.createCollection !== "function") return
  try {
    await db.createCollection(BLESS_LOG_COLLECTION)
  } catch (error) {
    if (!isCollectionExistsError(error)) throw error
  }
}

async function findExistingBlessLog(bubbleId, blesserId) {
  const result = await db.collection(BLESS_LOG_COLLECTION)
    .where({
      bubbleId,
      blesserFcId: blesserId,
    })
    .limit(1)
    .get()

  if (result.data && result.data[0]) return result.data[0]

  const legacyResult = await db.collection(BLESS_LOG_COLLECTION)
    .where({
      bubbleId,
      userId: blesserId,
    })
    .limit(1)
    .get()

  return legacyResult.data && legacyResult.data[0] ? legacyResult.data[0] : null
}

async function blessBubble(event, openid) {
  const bubbleId = normalizeText(event.bubbleId || event.bubble_id)
  const blesserId = normalizeText(event.blesserId || event.blesser_id || event.blesserFcId || event.blesser_fc_id)
  const blesserIdType = normalizeText(event.blesserIdType || event.blesser_id_type || "guest_id")
  const blesserFcId = normalizeText(event.blesserFcId || event.blesser_fc_id)
  const blesserNickname = normalizeText(event.blesserNickname || event.blesser_nickname || "匿名用户")

  if (!bubbleId) return fail("INVALID_BUBBLE_ID", "缺少贴纸 ID")
  if (!blesserId) return fail("INVALID_BLESSER", "缺少加油人身份")

  await ensureBlessCollection()

  const bubbleResult = await db.collection(BUBBLE_COLLECTION).doc(bubbleId).get()
  const bubble = bubbleResult.data || null
  if (!bubble || normalizeText(bubble.status) !== "active") {
    return fail("BUBBLE_NOT_FOUND", "贴纸不存在或已下架")
  }

  const existingLog = await findExistingBlessLog(bubbleId, blesserId)
  if (existingLog) {
    return {
      ok: false,
      code: "ALREADY_BLESSED",
      message: "已经为 TA 加油啦",
      powerCount: Number(bubble.powerCount || 0),
    }
  }

  const now = db.serverDate()
  const logId = getBlessLogId(blesserId, bubbleId)

  try {
    await db.collection(BLESS_LOG_COLLECTION).add({
      data: {
        _id: logId,
        bubbleId,
        bubble_id: bubbleId,
        blesserFcId: blesserId,
        blesser_fc_id: blesserId,
        blesserId,
        blesser_id: blesserId,
        blesserIdType,
        blesser_id_type: blesserIdType,
        fcId: blesserFcId || blesserId,
        fc_id: blesserFcId || blesserId,
        userId: blesserId,
        user_id: blesserId,
        blesserNickname,
        blesser_nickname: blesserNickname,
        blesser_openid: openid,
        createdAt: now,
        created_at: now,
      },
    })
  } catch (error) {
    if (isCollectionExistsError(error)) {
      return {
        ok: false,
        code: "ALREADY_BLESSED",
        message: "已经为 TA 加油啦",
        powerCount: Number(bubble.powerCount || 0),
      }
    }
    throw error
  }

  await db.collection(BUBBLE_COLLECTION).doc(bubbleId).update({
    data: {
      powerCount: db.command.inc(1),
      updatedAt: now,
    },
  })

  return {
    ok: true,
    powerCount: Number(bubble.powerCount || 0) + 1,
  }
}

exports.main = async (event = {}) => {
  const action = normalizeText(event.action || "bless")
  const openid = normalizeText(cloud.getWXContext().OPENID)

  if (!openid) return fail("NO_OPENID", "未获取到微信身份")

  try {
    if (action === "bless") return await blessBubble(event, openid)
    return fail("INVALID_ACTION", "不支持的加油操作")
  } catch (error) {
    console.error("[bubble_bless_service] failed:", error)
    return fail("DB_ERROR", error && error.message ? error.message : String(error))
  }
}
