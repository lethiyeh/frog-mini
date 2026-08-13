const cloud = require("wx-server-sdk")
const crypto = require("crypto")

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const INVITE_COLLECTION = "fc_relationship_invites"
const RELATION_COLLECTION = "fc_node_relations"
const BINDING_HISTORY_COLLECTION = "fc_binding_history"
const ENTITY_COLLECTION = "fc_merchant_entities"
const OPERATOR_COLLECTION = "fc_entity_operators"
const PROFILE_COLLECTION = "fc_user_profiles"
const GUEST_PROFILE_COLLECTION = "fc_guest_profiles"
const INVITE_VALID_DAYS = 30
const RELATION_BIND_VALID_DAYS = 90
const DAY_MS = 24 * 60 * 60 * 1000

function text(value) {
  return String(value || "").trim()
}

function ok(data = {}) {
  return { ok: true, ...data }
}

function fail(code, message) {
  return { ok: false, code, message }
}

function toTime(value) {
  if (!value) return 0
  const parsed = new Date(value).getTime()
  return Number.isFinite(parsed) ? parsed : 0
}

function isActiveBinding(relation, nowTime = Date.now()) {
  return Boolean(relation) && text(relation.status) === "active" && toTime(relation.bind_expires_at) > nowTime
}

async function findOne(collection, query) {
  const res = await db.collection(collection).where(query).limit(1).get()
  return Array.isArray(res.data) ? res.data[0] || null : null
}

async function ensureCollection(collection) {
  if (typeof db.createCollection !== "function") return
  try {
    await db.createCollection(collection)
  } catch (error) {
    const message = text(error && error.message).toLowerCase()
    if (!message.includes("exist") && !message.includes("already")) throw error
  }
}

async function readProfile(openid, event = {}) {
  const fcId = text(event.fcId || event.fc_id).toUpperCase()
  const guestId = text(event.guestId || event.guest_id).toUpperCase()
  if (fcId) return await findOne(PROFILE_COLLECTION, { _openid: openid, fc_id: fcId })
  if (guestId) {
    const guestProfile = await findOne(GUEST_PROFILE_COLLECTION, { openid, guest_id: guestId })
    if (guestProfile) return guestProfile
  }
  const opcProfile = await findOne(PROFILE_COLLECTION, { _openid: openid })
  if (opcProfile) return opcProfile
  return await findOne(GUEST_PROFILE_COLLECTION, { openid })
}

async function readAuthorizedEntity(entId, openid, profile) {
  const safeEntId = text(entId).toUpperCase()
  if (!safeEntId) return null
  const entity = await findOne(ENTITY_COLLECTION, { ent_id: safeEntId, status: "active" })
  if (!entity) return null

  const fcId = text(profile && profile.fc_id).toUpperCase()
  const guestId = text(profile && profile.guest_id).toUpperCase()
  const conditions = [{ ent_id: safeEntId, operator_openid: openid, status: "active" }]
  if (fcId) {
    conditions.push({ ent_id: safeEntId, fc_id: fcId, status: "active" })
    conditions.push({ ent_id: safeEntId, operator_fc_id: fcId, status: "active" })
  }
  if (guestId) {
    conditions.push({ ent_id: safeEntId, guest_id: guestId, status: "active" })
    conditions.push({ ent_id: safeEntId, operator_guest_id: guestId, status: "active" })
  }
  for (const condition of conditions) {
    const operator = await findOne(OPERATOR_COLLECTION, condition)
    if (operator) return { entity, operator }
  }
  return null
}

function publicInvite(invite = {}) {
  return {
    token: text(invite.token),
    sourceSubjectType: text(invite.source_subject_type),
    sourceSubjectId: text(invite.source_subject_id),
    sourceSubjectName: text(invite.source_subject_name),
    expiresAt: invite.expires_at || null
  }
}

async function createInvite(event, openid) {
  const profile = await readProfile(openid, event)
  const sourceEntId = text(event.sourceEntId || event.source_subject_id).toUpperCase()
  const authorized = await readAuthorizedEntity(sourceEntId, openid, profile)
  if (!authorized) return fail("ENTITY_FORBIDDEN", "当前账号无权代表该经营主体发出邀请")

  await ensureCollection(INVITE_COLLECTION)
  const now = new Date()
  const expiresAt = new Date(now.getTime() + INVITE_VALID_DAYS * DAY_MS)
  const token = crypto.randomBytes(24).toString("hex")
  await db.collection(INVITE_COLLECTION).add({
    data: {
      token,
      source_subject_type: "entity",
      source_subject_id: sourceEntId,
      source_subject_name: text(authorized.entity.enterprise_name) || sourceEntId,
      issued_by_openid: openid,
      issued_by_fc_id: text(profile && profile.fc_id),
      issued_by_guest_id: text(profile && profile.guest_id),
      status: "active",
      accept_count: 0,
      expires_at: expiresAt,
      created_at: now,
      updated_at: now
    }
  })
  return ok({ invite: publicInvite({ token, source_subject_type: "entity", source_subject_id: sourceEntId, source_subject_name: authorized.entity.enterprise_name, expires_at: expiresAt }) })
}

async function resolveInvite(event) {
  const token = text(event.token)
  if (!token) return fail("INVALID_TOKEN", "邀请信息不存在")
  const invite = await findOne(INVITE_COLLECTION, { token, status: "active" })
  if (!invite) return fail("INVITE_NOT_FOUND", "邀请已失效")
  if (invite.expires_at && new Date(invite.expires_at).getTime() <= Date.now()) {
    return fail("INVITE_EXPIRED", "邀请已过期")
  }
  return ok({ invite: publicInvite(invite) })
}

async function acceptInvite(event, openid) {
  const resolved = await resolveInvite(event)
  if (!resolved.ok) return resolved
  const invite = await findOne(INVITE_COLLECTION, { token: text(event.token), status: "active" })
  const profile = await readProfile(openid, event)
  const targetType = text(event.targetType).toLowerCase()
  let targetId = ""
  let targetName = ""

  if (targetType === "personal") {
    if (!profile) return fail("PERSONAL_IDENTITY_REQUIRED", "请先登录或注册个人账号")
    targetId = text(profile.fc_id || profile.guest_id).toUpperCase()
    targetName = text(profile.nickname) || targetId
    if (!targetId) return fail("PERSONAL_IDENTITY_REQUIRED", "当前个人身份无效")
  } else if (targetType === "entity") {
    const targetEntId = text(event.targetId).toUpperCase()
    const authorized = await readAuthorizedEntity(targetEntId, openid, profile)
    if (!authorized) return fail("ENTITY_FORBIDDEN", "当前账号无权代表该经营主体接受邀请")
    targetId = targetEntId
    targetName = text(authorized.entity.enterprise_name) || targetEntId
  } else {
    return fail("INVALID_TARGET_TYPE", "请选择个人或经营主体身份")
  }

  if (targetType === "entity" && targetId === text(invite.source_subject_id).toUpperCase()) {
    return fail("SELF_INVITE", "不能接受自己经营主体发出的邀请")
  }

  await ensureCollection(RELATION_COLLECTION)
  await ensureCollection(BINDING_HISTORY_COLLECTION)
  const now = new Date()
  const relationType = targetType === "entity" ? "entity_invited_entity" : "entity_invited_personal"
  const relationKey = `${invite.source_subject_type}:${invite.source_subject_id}>${targetType}:${targetId}`
  const sameRelation = await findOne(RELATION_COLLECTION, { relation_key: relationKey })
  const activeRes = await db.collection(RELATION_COLLECTION).where({
    relation_type: relationType,
    target_subject_type: targetType,
    target_subject_id: targetId,
    status: "active"
  }).limit(50).get()
  const activeRelations = Array.isArray(activeRes.data) ? activeRes.data : []
  const protectedRelation = activeRelations.find((item) =>
    isActiveBinding(item, now.getTime()) && text(item.source_subject_id).toUpperCase() !== text(invite.source_subject_id).toUpperCase()
  )
  if (protectedRelation) return fail("ACTIVE_UPLINE_EXISTS", "当前身份已有有效企业推荐关系，到期后才能绑定新的推荐企业")

  const bindExpiresAt = new Date(now.getTime() + RELATION_BIND_VALID_DAYS * DAY_MS)
  const relationData = {
      relation_key: relationKey,
      relation_type: relationType,
      source_subject_type: text(invite.source_subject_type),
      source_subject_id: text(invite.source_subject_id),
      source_subject_name: text(invite.source_subject_name),
      target_subject_type: targetType,
      target_subject_id: targetId,
      target_subject_name: targetName,
      invitation_token: text(invite.token),
      operator_fc_id: text(profile && profile.fc_id),
      operator_guest_id: text(profile && profile.guest_id),
      accepted_by_openid: openid,
      status: "active",
      binding_status: "active",
      affects_reward_binding: true,
      bind_valid_days: RELATION_BIND_VALID_DAYS,
      bind_started_at: now,
      bind_expires_at: bindExpiresAt,
      updated_at: now
  }

  let relationId = ""
  let renewed = false
  if (sameRelation && sameRelation._id) {
    renewed = true
    relationId = sameRelation._id
    await db.collection(RELATION_COLLECTION).doc(sameRelation._id).update({ data: relationData })
  } else {
    const addRes = await db.collection(RELATION_COLLECTION).add({ data: { ...relationData, created_at: now } })
    relationId = addRes._id || ""
  }

  await db.collection(BINDING_HISTORY_COLLECTION).add({ data: {
    relation_id: relationId,
    relation_key: relationKey,
    relation_type: relationType,
    source_subject_type: text(invite.source_subject_type),
    source_subject_id: text(invite.source_subject_id),
    target_subject_type: targetType,
    target_subject_id: targetId,
    invitation_token: text(invite.token),
    action: renewed ? "renew" : "bind",
    bind_started_at: now,
    bind_expires_at: bindExpiresAt,
    operator_fc_id: text(profile && profile.fc_id),
    operator_guest_id: text(profile && profile.guest_id),
    accepted_by_openid: openid,
    created_at: now
  } })

  await db.collection(INVITE_COLLECTION).doc(invite._id).update({
    data: {
      accept_count: db.command.inc(1),
      last_accepted_at: now,
      updated_at: now
    }
  })
  return ok({ relationId, alreadyAccepted: false, renewed, affectsRewardBinding: true, bindStartedAt: now, bindExpiresAt })
}

exports.main = async (event = {}) => {
  const openid = cloud.getWXContext().OPENID || ""
  try {
    const action = text(event.action)
    if (action === "resolve") return await resolveInvite(event)
    if (!openid) return fail("NO_OPENID", "未获取到微信身份")
    if (action === "create") return await createInvite(event, openid)
    if (action === "accept") return await acceptInvite(event, openid)
    return fail("INVALID_ACTION", "不支持的邀请操作")
  } catch (error) {
    console.error("[relationship_invite_service] failed:", error)
    return fail("SERVER_ERROR", error && error.message ? error.message : "邀请服务暂不可用")
  }
}
