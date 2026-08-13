const db = wx.cloud.database()
const NICKNAMES_COLLECTION = "fc_nicknames"
const TOUCH_LOGS_COLLECTION = "fc_touch_logs"

function normalizeText(value) {
  return String(value || "").trim()
}

function safeDecode(value) {
  const text = normalizeText(value)
  if (!text) return ""

  try {
    return decodeURIComponent(text)
  } catch (error) {
    return text
  }
}

function parseRef(options = {}) {
  const directRef = normalizeText(options.ref)
  if (directRef) return directRef

  const scene = safeDecode(options.scene)
  if (!scene) return ""
  if (scene.indexOf("=") === -1) return normalizeText(scene)

  const query = scene.charAt(0) === "?" ? scene.slice(1) : scene
  const pairs = query.split("&")

  for (let index = 0; index < pairs.length; index += 1) {
    const pair = pairs[index] || ""
    const separatorIndex = pair.indexOf("=")
    if (separatorIndex === -1) continue

    const key = safeDecode(pair.slice(0, separatorIndex))
    if (key !== "ref" && key !== "r") continue

    return normalizeText(safeDecode(pair.slice(separatorIndex + 1)))
  }

  return ""
}

function ensureVisitorTraceId() {
  let traceId = normalizeText(wx.getStorageSync("fc_visitor_trace_id"))

  if (!traceId) {
    traceId = `trace_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
    wx.setStorageSync("fc_visitor_trace_id", traceId)
  }

  return traceId
}

async function ensureCurrentOpenid() {
  let openid = normalizeText(wx.getStorageSync("fc_openid"))
  if (openid) return openid

  try {
    const loginRes = await wx.cloud.callFunction({
      name: "fc_login",
      data: {}
    })
    const result = (loginRes && loginRes.result) || {}
    openid = normalizeText(result.openid)

    if (openid) {
      wx.setStorageSync("fc_openid", openid)
    }
  } catch (error) {
    console.warn("个人邀请入口获取 openid 失败：", error)
  }

  return openid
}

async function findInviter(ref) {
  const res = await db.collection(NICKNAMES_COLLECTION)
    .where({ fc_id: ref })
    .limit(1)
    .get()
  const list = Array.isArray(res.data) ? res.data : []
  return list[0] || null
}

async function findCurrentTouch(ref, visitorTraceId, openid) {
  if (openid) {
    const openidRes = await db.collection(TOUCH_LOGS_COLLECTION)
      .where({
        inviter_fc_id: ref,
        source_type: "invite_entry",
        _openid: openid
      })
      .limit(1)
      .get()
    const openidList = Array.isArray(openidRes.data) ? openidRes.data : []
    if (openidList[0]) return openidList[0]
  }

  const traceRes = await db.collection(TOUCH_LOGS_COLLECTION)
    .where({
      inviter_fc_id: ref,
      visitor_trace_id: visitorTraceId,
      source_type: "invite_entry"
    })
    .limit(1)
    .get()
  const traceList = Array.isArray(traceRes.data) ? traceRes.data : []
  return traceList[0] || null
}

function writePendingStorage(ref, inviter, touchRecordId) {
  wx.setStorageSync("pending_inviter_id", ref)
  wx.setStorageSync("pending_inviter_name", inviter.nickname || "")
  wx.setStorageSync("pending_inviter_mid", inviter._id || "")
  wx.setStorageSync("pending_bind_status", "pending_activation")
  wx.setStorageSync("pending_bind_source", "share_entry")
  wx.setStorageSync("pending_touch_record_id", touchRecordId || "")
}

async function capturePersonalInviteEntry(options = {}) {
  const ref = parseRef(options)
  if (!ref) return null

  try {
    const inviter = await findInviter(ref)
    if (!inviter) return null

    const visitorTraceId = ensureVisitorTraceId()
    const openid = await ensureCurrentOpenid()
    const now = new Date()
    const current = await findCurrentTouch(ref, visitorTraceId, openid)

    if (current && current._id) {
      await db.collection(TOUCH_LOGS_COLLECTION).doc(current._id).update({
        data: {
          inviter_mid: inviter._id || "",
          inviter_nickname: inviter.nickname || "",
          entry_ref: ref,
          source_type: "invite_entry",
          visitor_trace_id: current.visitor_trace_id || visitorTraceId,
          touch_status: normalizeText(current.touch_status) || "pending_activation",
          bind_status: normalizeText(current.bind_status) || "pending_activation",
          last_touch_at: now,
          touch_count: Number(current.touch_count || 0) + 1,
          updated_at: now
        }
      })
      writePendingStorage(ref, inviter, current._id)
      return current._id
    }

    const addRes = await db.collection(TOUCH_LOGS_COLLECTION).add({
      data: {
        inviter_fc_id: ref,
        inviter_mid: inviter._id || "",
        inviter_nickname: inviter.nickname || "",
        visitor_trace_id: visitorTraceId,
        entry_ref: ref,
        source_type: "invite_entry",
        touch_status: "pending_activation",
        bind_status: "pending_activation",
        bound_fc_id: "",
        clicked_at: now,
        last_touch_at: now,
        bind_time: null,
        touch_count: 1,
        created_at: now,
        updated_at: now
      }
    })

    writePendingStorage(ref, inviter, addRes._id || "")
    return addRes._id || ""
  } catch (error) {
    console.warn("个人邀请触达记录失败：", error)
    return null
  }
}

module.exports = {
  parseRef,
  capturePersonalInviteEntry
}
