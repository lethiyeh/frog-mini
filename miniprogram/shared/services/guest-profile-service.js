const GUEST_PROFILE_SERVICE = "guest_profile_service"

function normalizeText(value) {
  return String(value || "").trim()
}

function readPendingInviteContext() {
  const inviterFcId = normalizeText(wx.getStorageSync("pending_inviter_id"))
  const sourceTouchRecordId = normalizeText(wx.getStorageSync("pending_touch_record_id"))
  const inviteScene = normalizeText(wx.getStorageSync("pending_invite_scene"))
  const bindSource = normalizeText(wx.getStorageSync("pending_bind_source"))
  const sourceType = inviteScene || (bindSource === "share_entry" ? "invite_entry" : bindSource)

  return {
    inviter_fc_id: inviterFcId,
    source_touch_record_id: sourceTouchRecordId,
    source_type: sourceType
  }
}

function ensureGuestProfile(guestId, options = {}) {
  const safeGuestId = normalizeText(guestId)
  const nickname = normalizeText(options.nickname)
  const loginPassword = normalizeText(options.loginPassword)
  if (!safeGuestId) {
    return Promise.reject(new Error("Missing guest_id"))
  }

  if (!wx.cloud || typeof wx.cloud.callFunction !== "function") {
    return Promise.reject(new Error("wx.cloud.callFunction is not available"))
  }

  const pendingInviteContext = readPendingInviteContext()

  return wx.cloud.callFunction({
    name: GUEST_PROFILE_SERVICE,
    data: {
      action: "ensureGuestProfile",
      guest_id: safeGuestId,
      nickname,
      loginPassword,
      inviter_fc_id: pendingInviteContext.inviter_fc_id,
      source_touch_record_id: pendingInviteContext.source_touch_record_id,
      source_type: pendingInviteContext.source_type
    }
  }).then(response => {
    const result = response && response.result
    if (!result || !result.ok) {
      const error = new Error((result && result.message) || "普通用户档案服务暂不可用")
      error.code = result && result.code
      throw error
    }
    return result.profile || null
  })
}

module.exports = {
  ensureGuestProfile
}
