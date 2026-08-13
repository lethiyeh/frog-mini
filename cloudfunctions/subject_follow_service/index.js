const cloud = require("wx-server-sdk")
const crypto = require("crypto")

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const command = db.command
const FOLLOW_COLLECTION = "fc_subject_follows"
const USER_PROFILE_COLLECTION = "fc_user_profiles"
const ENTITY_COLLECTION = "fc_merchant_entities"
const ENTITY_OPERATOR_COLLECTION = "fc_entity_operators"
const STORE_COLLECTION = "fc_merchants"
const SUBJECT_TYPES = ["personal", "entity", "store"]

function text(value) {
  return String(value || "").trim()
}

function type(value) {
  const result = text(value).toLowerCase()
  return SUBJECT_TYPES.includes(result) ? result : ""
}

function fail(code, message) {
  return { ok: false, code, message }
}

function relationId(followerType, followerId, targetType, targetId) {
  return crypto
    .createHash("sha256")
    .update(`${followerType}:${followerId}->${targetType}:${targetId}`)
    .digest("hex")
}

async function ensureFollowCollection() {
  if (typeof db.createCollection !== "function") return
  try {
    await db.createCollection(FOLLOW_COLLECTION)
  } catch (error) {
    if (!/exist|duplicate|already/i.test(String(error && (error.message || error.errMsg) || error))) throw error
  }
}

async function firstByFields(collectionName, fields, value) {
  const safeValue = text(value)
  if (!safeValue) return null
  const collection = db.collection(collectionName)
  for (const field of fields) {
    try {
      const result = await collection.where({ [field]: safeValue }).limit(1).get()
      if (result.data && result.data[0]) return result.data[0]
    } catch (error) {
      console.warn(`[subject_follow_service] query ${collectionName}.${field} failed`, error)
    }
  }
  try {
    const result = await collection.doc(safeValue).get()
    return result && result.data ? result.data : null
  } catch (error) {
    return null
  }
}

async function currentProfile(openid) {
  return firstByFields(USER_PROFILE_COLLECTION, ["_openid"], openid)
}

async function verifyEntityOperator(entId, openid, profile) {
  const entity = await firstByFields(
    ENTITY_COLLECTION,
    ["ent_id", "merchant_entity_id", "entity_id", "company_id"],
    entId
  )
  if (!entity) return null
  if (text(entity._openid) === openid || text(entity.operator_openid) === openid) return entity

  const operatorResult = await db.collection(ENTITY_OPERATOR_COLLECTION)
    .where({ ent_id: entId, status: "active" })
    .limit(100)
    .get()
  const fcId = text(profile && profile.fc_id)
  const guestId = text(profile && profile.guest_id)
  const matched = (operatorResult.data || []).some(item => {
    return text(item.operator_openid) === openid ||
      (!!fcId && text(item.fc_id) === fcId) ||
      (!!guestId && text(item.operator_guest_id || item.guest_id) === guestId)
  })
  return matched ? entity : null
}

async function verifyStoreOperator(storeId, openid, profile) {
  const store = await firstByFields(STORE_COLLECTION, ["store_id", "merchant_id"], storeId)
  if (!store) return null
  if (text(store._openid) === openid || text(store.operator_openid) === openid) return store
  const entId = text(store.ent_id || store.merchant_entity_id || store.entity_id)
  if (entId && await verifyEntityOperator(entId, openid, profile)) return store
  const fcId = text(profile && profile.fc_id)
  const guestId = text(profile && profile.guest_id)
  if (fcId && [store.fc_id, store.operator_fc_id, store.owner_fc_id].some(value => text(value) === fcId)) return store
  if (guestId && [store.guest_id, store.operator_guest_id].some(value => text(value) === guestId)) return store
  return null
}

async function resolveFollower(event, openid, profile) {
  const requestedType = type(event.followerSubjectType || event.follower_subject_type) || "personal"
  const requestedId = text(event.followerSubjectId || event.follower_subject_id)
  if (requestedType === "personal") {
    const fcId = text(profile && profile.fc_id)
    return fcId ? { subjectType: "personal", subjectId: fcId } : null
  }
  if (!requestedId) return null
  if (requestedType === "entity") {
    const entity = await verifyEntityOperator(requestedId, openid, profile)
    return entity ? { subjectType: "entity", subjectId: requestedId } : null
  }
  const store = await verifyStoreOperator(requestedId, openid, profile)
  if (!store) return null
  const entId = text(store.ent_id || store.merchant_entity_id || store.entity_id)
  return entId
    ? { subjectType: "entity", subjectId: entId }
    : { subjectType: "store", subjectId: requestedId }
}

async function resolveTarget(targetType, targetId) {
  if (targetType === "personal") {
    return firstByFields(USER_PROFILE_COLLECTION, ["fc_id"], targetId)
  }
  if (targetType === "entity") {
    return firstByFields(ENTITY_COLLECTION, ["ent_id", "merchant_entity_id", "entity_id", "company_id"], targetId)
  }
  return firstByFields(STORE_COLLECTION, ["store_id", "merchant_id"], targetId)
}

async function getRelation(follower, targetType, targetId) {
  const id = relationId(follower.subjectType, follower.subjectId, targetType, targetId)
  try {
    const result = await db.collection(FOLLOW_COLLECTION).doc(id).get()
    return result && result.data ? result.data : null
  } catch (error) {
    return null
  }
}

async function updateTargetCount(targetType, target, delta, now) {
  if (!target || !target._id || !delta) return
  const collectionName = targetType === "personal"
    ? USER_PROFILE_COLLECTION
    : (targetType === "entity" ? ENTITY_COLLECTION : STORE_COLLECTION)
  const countData = targetType === "personal"
    ? { follower_count: command.inc(delta), updated_at: now }
    : { follow_count: command.inc(delta), updated_at: now }
  await db.collection(collectionName).doc(target._id).update({ data: countData }).catch(error => {
    console.warn("[subject_follow_service] update target count failed", error)
  })
}

async function updateFollowerCount(follower, delta, now) {
  if (!delta) return
  const record = await resolveTarget(follower.subjectType, follower.subjectId)
  if (!record || !record._id) return
  const collectionName = follower.subjectType === "personal"
    ? USER_PROFILE_COLLECTION
    : (follower.subjectType === "entity" ? ENTITY_COLLECTION : STORE_COLLECTION)
  await db.collection(collectionName).doc(record._id).update({
    data: { following_count: command.inc(delta), updated_at: now }
  }).catch(error => {
    console.warn("[subject_follow_service] update follower count failed", error)
  })
}

async function status(follower, targetType, targetId) {
  const relation = await getRelation(follower, targetType, targetId)
  return { ok: true, isFollowing: !!(relation && relation.status === "active") }
}

async function toggle(follower, targetType, targetId, target, openid, profile) {
  const id = relationId(follower.subjectType, follower.subjectId, targetType, targetId)
  const current = await getRelation(follower, targetType, targetId)
  const isFollowing = !(current && current.status === "active")
  const delta = isFollowing ? 1 : -1
  const now = db.serverDate()
  const data = {
    relation_id: id,
    follower_subject_type: follower.subjectType,
    follower_subject_id: follower.subjectId,
    target_subject_type: targetType,
    target_subject_id: targetId,
    operator_openid: openid,
    operator_fc_id: text(profile && profile.fc_id),
    operator_guest_id: text(profile && profile.guest_id),
    status: isFollowing ? "active" : "cancelled",
    updated_at: now
  }
  if (current) {
    await db.collection(FOLLOW_COLLECTION).doc(id).update({ data })
  } else {
    await db.collection(FOLLOW_COLLECTION).add({ data: Object.assign({ _id: id, created_at: now }, data) })
  }
  await Promise.all([
    updateTargetCount(targetType, target, delta, now),
    updateFollowerCount(follower, delta, now)
  ])
  return { ok: true, isFollowing, followerDelta: delta }
}

async function listFollowing(follower) {
  const result = await db.collection(FOLLOW_COLLECTION).where({
    follower_subject_type: follower.subjectType,
    follower_subject_id: follower.subjectId,
    status: "active"
  }).limit(100).get()
  const followingSubjects = (result.data || []).map(item => ({
    subjectType: type(item.target_subject_type),
    subjectId: text(item.target_subject_id)
  })).filter(item => item.subjectType && item.subjectId)
  return { ok: true, followingSubjects }
}

exports.main = async (event = {}) => {
  const action = text(event.action)
  const openid = text(cloud.getWXContext().OPENID)
  if (!openid) return fail("NO_OPENID", "未获取到微信身份")
  try {
    await ensureFollowCollection()
    const profile = await currentProfile(openid)
    const follower = await resolveFollower(event, openid, profile)
    if (!follower) return fail("FOLLOWER_NOT_AUTHORIZED", "当前身份无权执行关注操作")
    if (action === "list_following") return listFollowing(follower)

    const targetType = type(event.targetSubjectType || event.target_subject_type)
    const targetId = text(event.targetSubjectId || event.target_subject_id)
    if (!targetType || !targetId) return fail("NO_TARGET", "缺少关注目标")
    if (follower.subjectType === targetType && follower.subjectId === targetId) {
      return fail("SELF_ACTION_NOT_ALLOWED", "不能关注自己")
    }
    const target = await resolveTarget(targetType, targetId)
    if (!target) return fail("TARGET_NOT_FOUND", "关注目标不存在")
    if (action === "follow_status") return status(follower, targetType, targetId)
    if (action === "toggle_follow") return toggle(follower, targetType, targetId, target, openid, profile)
    return fail("INVALID_ACTION", "不支持的关注操作")
  } catch (error) {
    console.error("[subject_follow_service] failed", error)
    return fail("DB_ERROR", error && error.message ? error.message : String(error))
  }
}
