const cloud = require("wx-server-sdk")
const crypto = require("crypto")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const NOTE_COLLECTION = "fc_bubble_notes"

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

async function findCurrentProfile(openid) {
  const result = await db.collection(USER_PROFILES_COLLECTION)
    .where({
      _openid: openid
    })
    .limit(1)
    .get()

  return result.data && result.data[0] ? result.data[0] : null
}

async function findProfileByFcId(fcId) {
  const result = await db.collection(USER_PROFILES_COLLECTION)
    .where({
      fc_id: fcId
    })
    .limit(1)
    .get()

  return result.data && result.data[0] ? result.data[0] : null
}

async function sendProfileNote(senderProfile, targetProfile, event) {
  const message = normalizeText(event.message)

  if (!message || message.length > 120) {
    return fail("INVALID_MESSAGE", "请填写 1 到 120 字小纸条")
  }

  const noteId = crypto.randomBytes(16).toString("hex")
  const now = db.serverDate()

  await db.collection(NOTE_COLLECTION).add({
    data: {
      _id: noteId,
      note_id: noteId,
      source_type: "profile",
      bubble_id: "",
      bubble_owner_fc_id: normalizeText(targetProfile.fc_id),
      bubble_content: "个人主页",
      sender_fc_id: normalizeText(senderProfile.fc_id),
      sender_nickname: normalizeText(senderProfile.nickname) || "未命名节点",
      message,
      contact: "",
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

exports.main = async (event = {}) => {
  const action = normalizeText(event.action)
  const targetFcId = normalizeText(event.targetFcId || event.target_fc_id)
  const openid = normalizeText(cloud.getWXContext().OPENID)

  if (!openid) return fail("NO_OPENID", "未获取到微信身份")
  try {
    const senderProfile = await findCurrentProfile(openid)
    if (!senderProfile || !normalizeText(senderProfile.fc_id)) {
      return fail("NO_FC_ID", "请先注册 FC-ID")
    }

    if (!targetFcId) return fail("NO_TARGET", "缺少目标用户")

    if (normalizeText(senderProfile.fc_id) === targetFcId) {
      return fail("SELF_ACTION_NOT_ALLOWED", "不能对自己的主页执行该操作")
    }

    const targetProfile = await findProfileByFcId(targetFcId)
    if (!targetProfile) return fail("TARGET_NOT_FOUND", "目标用户不存在")

    if (action === "send_profile_note") return await sendProfileNote(senderProfile, targetProfile, event)

    return fail("INVALID_ACTION", "不支持的主页互动操作")
  } catch (error) {
    console.error("[profile_social_service] failed:", error)
    return fail("DB_ERROR", error && error.message ? error.message : String(error))
  }
}
