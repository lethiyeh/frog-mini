function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeShortText(value, maxLength = 24) {
  return normalizeText(value).slice(0, maxLength)
}

function getProfileFcId(profile = {}) {
  return normalizeText(profile.fc_id || profile.fcId || profile.FC_ID)
}

function getProfileNickname(profile = {}) {
  return normalizeShortText(profile.nickname || profile.nickName || profile.name || "未命名节点", 24)
}

function getProfileUplineFcId(profile = {}) {
  return normalizeText(
    profile.current_upline_id ||
      profile.upline_level_1_id ||
      profile.currentUplineId ||
      profile.uplineLevel1Id
  )
}

function buildRelationNodeItem(profile = {}, relationText = "") {
  const fcId = getProfileFcId(profile)
  const nickname = getProfileNickname(profile)
  return {
    fcId,
    avatarText: nickname.charAt(0) || "节",
    nickname,
    meta: relationText ? `${relationText} · ${fcId}` : fcId
  }
}

function getTouchNodeStatus(item = {}) {
  const bindStatus = normalizeText(item.bind_status || item.bindStatus).toLowerCase()
  const touchStatus = normalizeText(item.touch_status || item.touchStatus).toLowerCase()
  const boundFcId = normalizeText(item.bound_fc_id || item.boundFcId)
  return bindStatus === "bound" || touchStatus === "bound" || boundFcId ? "bound" : "pending"
}

function getTouchNodeFcId(item = {}) {
  return normalizeText(item.bound_fc_id || item.boundFcId || item.pending_fc_id || item.user_fc_id)
}

function getTouchNodeNickname(item = {}) {
  return normalizeShortText(
    item.bound_nickname ||
      item.boundNickname ||
      item.pending_nickname ||
      item.visitor_nickname ||
      item.user_nickname ||
      item.nickname ||
      "未命名节点",
    24
  )
}

function getTouchNodeTime(item = {}) {
  const value = item.bind_time || item.updated_at || item.last_touch_at || item.created_at || item.clicked_at
  if (!value) return 0
  if (value instanceof Date) return value.getTime()
  if (typeof value === "object" && typeof value.toDate === "function") return value.toDate().getTime()
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 0 : date.getTime()
}

function buildRelationNodeFromTouch(item = {}) {
  const status = getTouchNodeStatus(item)
  const fcId = getTouchNodeFcId(item)
  const nickname = getTouchNodeNickname(item)
  const relationText = status === "bound" ? "我邀请的节点" : "待激活节点"
  return {
    fcId: fcId || normalizeText(item._id),
    avatarText: nickname.charAt(0) || "节",
    nickname,
    meta: fcId ? `${relationText} · ${fcId}` : relationText,
    sortTime: getTouchNodeTime(item)
  }
}

function dedupeRelationNodes(list = []) {
  const seen = {}
  return list.filter(item => {
    const fcId = normalizeText(item && item.fcId)
    if (!fcId || seen[fcId]) return false
    seen[fcId] = true
    return true
  })
}

function createProfileRelationshipService(options = {}) {
  const db = options.db
  const userProfilesCollection = options.userProfilesCollection || "fc_user_profiles"
  const touchLogsCollection = options.touchLogsCollection || "fc_touch_logs"
  const logger = options.logger || console

  if (!db || typeof db.collection !== "function") {
    throw new Error("profile-relationship-service requires a database instance")
  }

  async function fetchProfileByFcId(fcId) {
    const safeFcId = normalizeText(fcId)
    if (!safeFcId) return null
    try {
      const res = await db.collection(userProfilesCollection).where({ fc_id: safeFcId }).limit(1).get()
      const list = Array.isArray(res.data) ? res.data : []
      return list[0] || null
    } catch (error) {
      logger.error("读取用户档案失败：", error)
      return null
    }
  }

  async function fetchInviteTouchNodes(fcId) {
    const safeFcId = normalizeText(fcId)
    if (!safeFcId) return []
    try {
      const res = await db.collection(touchLogsCollection)
        .where({ inviter_fc_id: safeFcId })
        .orderBy("updated_at", "desc")
        .limit(20)
        .get()
      return Array.isArray(res.data) ? res.data : []
    } catch (error) {
      try {
        const fallbackRes = await db.collection(touchLogsCollection)
          .where({ inviter_fc_id: safeFcId })
          .orderBy("created_at", "desc")
          .limit(20)
          .get()
        return Array.isArray(fallbackRes.data) ? fallbackRes.data : []
      } catch (fallbackError) {
        logger.error("读取邀请触达节点失败：", fallbackError)
        return []
      }
    }
  }

  async function fetchDirectDownlineProfiles(fcId) {
    const safeFcId = normalizeText(fcId)
    if (!safeFcId) return []
    try {
      const res = await db.collection(userProfilesCollection)
        .where({ upline_level_1_id: safeFcId })
        .limit(20)
        .get()
      const profileList = Array.isArray(res.data) ? res.data : []
      const map = {}
      profileList.forEach(profile => {
        const childFcId = getProfileFcId(profile)
        if (!childFcId || childFcId === safeFcId) return
        map[childFcId] = profile
      })
      return Object.keys(map).map(key => map[key])
    } catch (error) {
      logger.error("读取真实节点关系失败：", error)
      return []
    }
  }

  async function buildCurrentRelationNodeFromTouch(item = {}, ownerFcId = "") {
    const status = getTouchNodeStatus(item)
    const boundFcId = getTouchNodeFcId(item)
    const safeOwnerFcId = normalizeText(ownerFcId)
    if (status === "pending" || !boundFcId || !safeOwnerFcId) return null
    const profile = await fetchProfileByFcId(boundFcId)
    if (getProfileUplineFcId(profile || {}) !== safeOwnerFcId) return null
    return profile ? buildRelationNodeItem(profile, "我邀请的节点") : buildRelationNodeFromTouch(item)
  }

  async function loadRelationshipNodes(fcId, limit = 6) {
    const safeFcId = normalizeText(fcId)
    if (!safeFcId || safeFcId === "Pending") return []
    const selfProfile = await fetchProfileByFcId(safeFcId)
    const uplineFcId = getProfileUplineFcId(selfProfile || {})
    const [uplineProfile, downlineProfiles, touchNodes] = await Promise.all([
      uplineFcId ? fetchProfileByFcId(uplineFcId) : Promise.resolve(null),
      fetchDirectDownlineProfiles(safeFcId),
      fetchInviteTouchNodes(safeFcId)
    ])
    const relationNodes = []
    if (uplineProfile) relationNodes.push(buildRelationNodeItem(uplineProfile, "邀请我的节点"))
    downlineProfiles.forEach(profile => relationNodes.push(buildRelationNodeItem(profile, "我邀请的节点")))
    const touchRelationNodes = await Promise.all(
      touchNodes.map(item => buildCurrentRelationNodeFromTouch(item, safeFcId))
    )
    touchRelationNodes.filter(Boolean).forEach(item => relationNodes.push(item))
    return dedupeRelationNodes(relationNodes)
      .sort((a, b) => Number(b.sortTime || 0) - Number(a.sortTime || 0))
      .slice(0, limit)
  }

  return {
    fetchProfileByFcId,
    loadRelationshipNodes
  }
}

module.exports = {
  normalizeText,
  getProfileFcId,
  getProfileNickname,
  getProfileUplineFcId,
  buildRelationNodeItem,
  getTouchNodeStatus,
  getTouchNodeFcId,
  getTouchNodeNickname,
  getTouchNodeTime,
  buildRelationNodeFromTouch,
  dedupeRelationNodes,
  createProfileRelationshipService
}
