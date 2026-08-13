const cloud = require("wx-server-sdk")
const crypto = require("crypto")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const BUBBLE_COLLECTION = "fc_bubbles"
const VIEW_LOG_COLLECTION = "fc_bubble_view_logs"
const USER_PROFILES_COLLECTION = "fc_user_profiles"

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value, fallback = 0) {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

function getBubbleViewCount(bubble = {}) {
  const raw = bubble.viewCount !== undefined && bubble.viewCount !== null
    ? bubble.viewCount
    : bubble.view_count
  return normalizeNumber(raw, 0)
}

function getPublisherFcId(bubble = {}) {
  return normalizeText(
    bubble.publisherFcId ||
      bubble.publisher_fc_id ||
      bubble.publisherId ||
      bubble.publisher_id ||
      bubble.ownerFcId ||
      bubble.owner_fc_id ||
      bubble.fcId ||
      bubble.fc_id
  )
}

function buildLogId(bubbleId, viewerFcId) {
  return crypto
    .createHash("sha256")
    .update(`${bubbleId}::${viewerFcId}`)
    .digest("hex")
}

function isDuplicateError(error) {
  const text = normalizeText(error && (error.errMsg || error.message || error))
  return /duplicate|already exists|-502001/i.test(text)
}

function fail(code, message) {
  return {
    ok: false,
    code,
    message
  }
}

async function findViewerProfile(openid) {
  const result = await db.collection(USER_PROFILES_COLLECTION)
    .where({
      _openid: openid
    })
    .limit(1)
    .get()

  return result.data && result.data[0] ? result.data[0] : null
}

exports.main = async (event = {}) => {
  const bubbleId = normalizeText(event.bubbleId || event.bubble_id || event.id)
  const openid = normalizeText(cloud.getWXContext().OPENID)

  if (!bubbleId) {
    return fail("INVALID_BUBBLE_ID", "缺少贴纸 ID")
  }

  if (!openid) {
    return fail("NO_OPENID", "未获取到微信身份")
  }

  try {
    const bubbleResult = await db.collection(BUBBLE_COLLECTION).doc(bubbleId).get()
    const bubble = bubbleResult.data || null

    if (!bubble || normalizeText(bubble.status) !== "active") {
      return fail("BUBBLE_NOT_FOUND", "贴纸不存在或已下架")
    }

    const viewCount = getBubbleViewCount(bubble)
    const viewerProfile = await findViewerProfile(openid)
    const viewerFcId = normalizeText(viewerProfile && viewerProfile.fc_id)

    if (!viewerFcId) {
      return {
        ok: true,
        status: "guest_ignored",
        counted: false,
        viewCount
      }
    }

    const publisherFcId = getPublisherFcId(bubble)
    if (publisherFcId && publisherFcId === viewerFcId) {
      return {
        ok: true,
        status: "self_ignored",
        counted: false,
        viewCount
      }
    }

    const logId = buildLogId(bubbleId, viewerFcId)

    try {
      await db.collection(VIEW_LOG_COLLECTION).add({
        data: {
          _id: logId,
          bubble_id: bubbleId,
          viewer_fc_id: viewerFcId,
          publisher_fc_id: publisherFcId,
          created_at: db.serverDate()
        }
      })
    } catch (error) {
      if (isDuplicateError(error)) {
        return {
          ok: true,
          status: "already_counted",
          counted: false,
          viewCount
        }
      }
      throw error
    }

    try {
      await db.collection(BUBBLE_COLLECTION).doc(bubbleId).update({
        data: {
          viewCount: db.command.inc(1),
          updatedAt: db.serverDate()
        }
      })
    } catch (error) {
      await db.collection(VIEW_LOG_COLLECTION).doc(logId).remove().catch(() => {})
      throw error
    }

    return {
      ok: true,
      status: "counted",
      counted: true,
      viewCount: viewCount + 1
    }
  } catch (error) {
    console.error("[bubble_view_touch] failed:", error)
    return fail("DB_ERROR", error && error.message ? error.message : String(error))
  }
}
