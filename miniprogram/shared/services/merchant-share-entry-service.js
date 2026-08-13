const db = wx.cloud.database()
const TOUCH_LOGS_COLLECTION = "fc_touch_logs"

const MERCHANT_SHARE_SCENES = [
  "merchant_invite_user",
  "merchant_goods_share",
  "merchant_store_share",
  "merchant_activity_share"
]

function normalizeText(value) {
  return String(value || "").trim()
}

function ensureVisitorTraceId() {
  let traceId = normalizeText(wx.getStorageSync("fc_visitor_trace_id"))

  if (!traceId) {
    traceId = `trace_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
    wx.setStorageSync("fc_visitor_trace_id", traceId)
  }

  return traceId
}

function normalizeContext(options = {}, fallbackScene = "") {
  const inviteOwnerType = normalizeText(options.inviteOwnerType)
  const inviteOwnerId = normalizeText(options.inviteOwnerId || options.storeId || options.merchantId)
  const operatorFcId = normalizeText(options.operatorFcId)
  const inviteScene = normalizeText(options.inviteScene || fallbackScene)

  if (
    inviteOwnerType !== "store" ||
    !inviteOwnerId ||
    !operatorFcId ||
    MERCHANT_SHARE_SCENES.indexOf(inviteScene) === -1
  ) {
    return null
  }

  return {
    inviteOwnerType,
    inviteOwnerId,
    storeId: normalizeText(options.storeId) || inviteOwnerId,
    merchantId: normalizeText(options.merchantId) || inviteOwnerId,
    operatorFcId,
    inviteScene
  }
}

function writePendingStorage(context, touchRecordId) {
  wx.setStorageSync("pending_inviter_id", context.operatorFcId)
  wx.setStorageSync("pending_inviter_name", "")
  wx.setStorageSync("pending_inviter_mid", "")
  wx.setStorageSync("pending_bind_status", "pending_activation")
  wx.setStorageSync("pending_bind_source", context.inviteScene)
  wx.setStorageSync("pending_invite_owner_type", context.inviteOwnerType)
  wx.setStorageSync("pending_invite_owner_id", context.inviteOwnerId)
  wx.setStorageSync("pending_invite_store_id", context.storeId || context.inviteOwnerId)
  wx.setStorageSync("pending_invite_merchant_id", context.merchantId || context.inviteOwnerId)
  wx.setStorageSync("pending_operator_fc_id", context.operatorFcId)
  wx.setStorageSync("pending_invite_scene", context.inviteScene)
  wx.setStorageSync("pending_touch_record_id", touchRecordId || "")
}

async function captureMerchantShareEntry(options = {}, sourcePath = "", fallbackScene = "") {
  const context = normalizeContext(options, fallbackScene)
  if (!context) return null

  const visitorTraceId = ensureVisitorTraceId()
  const now = new Date()
  const baseData = {
    inviter_fc_id: context.operatorFcId,
    inviter_mid: "",
    inviter_nickname: "",
    entry_ref: context.operatorFcId,
    source_type: context.inviteScene,
    source_scene: context.inviteScene,
    source_path: sourcePath,
    invite_owner_type: context.inviteOwnerType,
    invite_owner_id: context.inviteOwnerId,
    store_id: context.storeId || context.inviteOwnerId,
    merchant_id: context.merchantId || context.inviteOwnerId,
    operator_fc_id: context.operatorFcId,
    visitor_trace_id: visitorTraceId
  }

  try {
    const currentRes = await db.collection(TOUCH_LOGS_COLLECTION)
      .where({
        invite_owner_type: context.inviteOwnerType,
        invite_owner_id: context.inviteOwnerId,
        visitor_trace_id: visitorTraceId,
        source_type: context.inviteScene
      })
      .limit(1)
      .get()
    const currentList = Array.isArray(currentRes.data) ? currentRes.data : []
    const current = currentList[0] || null

    if (current && current._id) {
      await db.collection(TOUCH_LOGS_COLLECTION).doc(current._id).update({
        data: Object.assign({}, baseData, {
          touch_status: normalizeText(current.touch_status) || "pending_activation",
          bind_status: normalizeText(current.bind_status) || "pending_activation",
          last_touch_at: now,
          touch_count: Number(current.touch_count || 0) + 1,
          updated_at: now
        })
      })
      writePendingStorage(context, current._id)
      return current._id
    }

    const addRes = await db.collection(TOUCH_LOGS_COLLECTION).add({
      data: Object.assign({}, baseData, {
        touch_status: "pending_activation",
        bind_status: "pending_activation",
        bound_fc_id: "",
        clicked_at: now,
        last_touch_at: now,
        bind_time: null,
        touch_count: 1,
        created_at: now,
        updated_at: now
      })
    })

    writePendingStorage(context, addRes._id || "")
    return addRes._id || ""
  } catch (error) {
    console.warn("商家分享触达记录失败：", error)
    return null
  }
}

module.exports = {
  MERCHANT_SHARE_SCENES,
  normalizeContext,
  captureMerchantShareEntry
}
