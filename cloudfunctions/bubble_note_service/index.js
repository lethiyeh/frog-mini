const cloud = require("wx-server-sdk")
const crypto = require("crypto")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const BUBBLE_COLLECTION = "fc_bubbles"
const NOTE_COLLECTION = "fc_bubble_notes"
const USER_PROFILES_COLLECTION = "fc_user_profiles"

function normalizeText(value) {
  return String(value || "").trim()
}

function fail(code, message) {
  return {
    ok: false,
    code,
    message
  }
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

function getBubbleContent(bubble = {}) {
  return normalizeText(
    bubble.displayContent ||
      bubble.display_content ||
      bubble.content ||
      bubble.text ||
      bubble.declaration ||
      bubble.wish
  )
}

async function findCurrentProfile(openid) {
  const result = await db.collection(USER_PROFILES_COLLECTION)
    .where({
      _openid: openid
    })
    .limit(1)
    .get()

  return result.data && result.data[0] ? result.data[0] : null
}

function normalizeNote(item = {}) {
  return {
    noteId: normalizeText(item.note_id || item._id),
    bubbleId: normalizeText(item.bubble_id),
    bubbleContent: normalizeText(item.bubble_content),
    sourceType: normalizeText(item.source_type) || "bubble",
    senderFcId: normalizeText(item.sender_fc_id),
    senderNickname: normalizeText(item.sender_nickname) || "未命名节点",
    message: normalizeText(item.message),
    contact: normalizeText(item.contact),
    status: normalizeText(item.status) || "normal",
    createdAt: item.created_at || null
  }
}

async function sendNote(event, senderProfile) {
  const bubbleId = normalizeText(event.bubbleId || event.bubble_id)
  const message = normalizeText(event.message)
  const contact = normalizeText(event.contact)
  const senderFcId = normalizeText(senderProfile.fc_id)

  if (!bubbleId) return fail("INVALID_BUBBLE_ID", "缺少贴纸 ID")
  if (!message || message.length > 80) return fail("INVALID_MESSAGE", "请填写 1 到 80 字说明")
  if (!contact || contact.length > 80) return fail("INVALID_CONTACT", "请填写 1 到 80 字联系方式")

  const bubbleResult = await db.collection(BUBBLE_COLLECTION).doc(bubbleId).get()
  const bubble = bubbleResult.data || null

  if (!bubble || normalizeText(bubble.status) !== "active") {
    return fail("BUBBLE_NOT_FOUND", "贴纸不存在或已下架")
  }

  const bubbleOwnerFcId = getPublisherFcId(bubble)
  if (!bubbleOwnerFcId) return fail("NO_BUBBLE_OWNER", "贴纸发布者身份不完整")
  if (bubbleOwnerFcId === senderFcId) return fail("SELF_NOTE_NOT_ALLOWED", "不能给自己的贴纸发送小纸条")

  const noteId = crypto.randomBytes(16).toString("hex")
  const now = db.serverDate()

  await db.collection(NOTE_COLLECTION).add({
    data: {
      _id: noteId,
      note_id: noteId,
      bubble_id: bubbleId,
      bubble_owner_fc_id: bubbleOwnerFcId,
      bubble_content: getBubbleContent(bubble).slice(0, 80),
      sender_fc_id: senderFcId,
      sender_nickname: normalizeText(senderProfile.nickname) || "未命名节点",
      message,
      contact,
      status: "normal",
      created_at: now,
      updated_at: now
    }
  })

  return {
    ok: true,
    noteId
  }
}

async function listNotes(event, ownerProfile) {
  const ownerFcId = normalizeText(ownerProfile.fc_id)
  const requestedLimit = Number(event.limit)
  const requestedOffset = Number(event.offset)
  const limit = Number.isFinite(requestedLimit)
    ? Math.min(Math.max(Math.floor(requestedLimit), 1), 20)
    : 20
  const offset = Number.isFinite(requestedOffset)
    ? Math.max(Math.floor(requestedOffset), 0)
    : 0
  const result = await db.collection(NOTE_COLLECTION)
    .where({
      bubble_owner_fc_id: ownerFcId
    })
    .orderBy("created_at", "desc")
    .skip(offset)
    .limit(limit + 1)
    .get()

  const list = Array.isArray(result.data) ? result.data : []
  const hasMore = list.length > limit
  return {
    ok: true,
    notes: list
      .slice(0, limit)
      .filter(item => normalizeText(item.status) === "normal")
      .map(normalizeNote),
    hasMore,
    nextOffset: offset + limit
  }
}

exports.main = async (event = {}) => {
  const action = normalizeText(event.action)
  const openid = normalizeText(cloud.getWXContext().OPENID)

  if (!openid) return fail("NO_OPENID", "未获取到微信身份")

  try {
    const profile = await findCurrentProfile(openid)
    if (!profile || !normalizeText(profile.fc_id)) {
      return fail("NO_FC_ID", "请先注册 FC-ID")
    }

    if (action === "send") return await sendNote(event, profile)
    if (action === "list") return await listNotes(event, profile)

    return fail("INVALID_ACTION", "不支持的小纸条操作")
  } catch (error) {
    console.error("[bubble_note_service] failed:", error)
    return fail("DB_ERROR", error && error.message ? error.message : String(error))
  }
}
