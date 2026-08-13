function normalizeText(value) {
  return String(value || "").trim()
}

async function call(action, data = {}) {
  const res = await wx.cloud.callFunction({
    name: "relationship_invite_service",
    data: Object.assign({
      action,
      fcId: normalizeText(wx.getStorageSync("fc_id")),
      guestId: normalizeText(wx.getStorageSync("guest_id"))
    }, data)
  })
  const result = (res && res.result) || {}
  if (!result.ok) throw new Error(result.message || "邀请服务暂不可用")
  return result
}

module.exports = {
  createEntityInvite(sourceEntId) {
    return call("create", { sourceEntId: normalizeText(sourceEntId) })
  },
  resolveInvite(token) {
    return call("resolve", { token: normalizeText(token) })
  },
  acceptInvite(options = {}) {
    return call("accept", {
      token: normalizeText(options.token),
      targetType: normalizeText(options.targetType),
      targetId: normalizeText(options.targetId)
    })
  }
}
