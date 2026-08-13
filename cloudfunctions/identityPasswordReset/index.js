const cloud = require("wx-server-sdk")
const crypto = require("crypto")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const NICKNAMES_COLLECTION = "fc_nicknames"
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const REALNAME_COLLECTION = "fc_realname_verifications"
const AUTH_ATTEMPTS_COLLECTION = "fc_auth_attempts"

const PASSWORD_ITERATIONS = 120000
const PASSWORD_KEY_LENGTH = 32
const PASSWORD_DIGEST = "sha256"
const AUTH_FAILURE_LIMIT = 5
const AUTH_FAILURE_WINDOW_MS = 15 * 60 * 1000
const AUTH_LOCK_MS = 15 * 60 * 1000

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeIdNumber(value) {
  return normalizeText(value).replace(/\s+/g, "").toUpperCase()
}

function normalizeMobile(value) {
  return normalizeText(value).replace(/\s+/g, "")
}

function successResponse(data, message = "密码已重设") {
  return {
    success: true,
    code: "OK",
    message,
    data
  }
}

function errorResponse(code, message) {
  return {
    success: false,
    code,
    message,
    data: null
  }
}

function validateLoginPassword(password) {
  if (!password) return "请设置新登录密码"
  if (/\s/.test(password)) return "登录密码不能包含空格"
  if (password.length < 6) return "登录密码至少6位"
  if (password.length > 24) return "登录密码最多24位"
  return ""
}

function isAccountSecurityComplete(record = {}) {
  return !!(
    normalizeText(record.realname) &&
    (
      normalizeText(record.id_number_raw) ||
      normalizeText(record.id_number_hash) ||
      normalizeText(record.id_number_masked)
    ) &&
    (
      normalizeMobile(record.mobile || record.phone) ||
      normalizeText(record.mobile_hash || record.phone_hash) ||
      normalizeText(record.mobile_masked || record.phone_masked)
    )
  )
}

function buildPasswordFields(password, now) {
  const salt = crypto.randomBytes(16).toString("hex")
  const hash = crypto.pbkdf2Sync(
    password,
    salt,
    PASSWORD_ITERATIONS,
    PASSWORD_KEY_LENGTH,
    PASSWORD_DIGEST
  ).toString("hex")

  return {
    password_hash: hash,
    password_salt: salt,
    password_algo: `pbkdf2-${PASSWORD_DIGEST}`,
    password_iterations: PASSWORD_ITERATIONS,
    password_set: true,
    password_updated_at: now
  }
}

function buildAttemptDocId(scope, openid, nickname) {
  const hash = crypto.createHash("sha256")
    .update(`${scope}:${normalizeText(openid)}:${normalizeText(nickname).toLowerCase()}`)
    .digest("hex")
  return `auth_${hash.slice(0, 56)}`
}

async function readAttempt(scope, openid, nickname) {
  const docId = buildAttemptDocId(scope, openid, nickname)
  try {
    const result = await db.collection(AUTH_ATTEMPTS_COLLECTION).doc(docId).get()
    return { record: result && result.data ? result.data : null }
  } catch (error) {
    return { record: null }
  }
}

async function checkAttemptLimit(scope, openid, nickname) {
  const state = await readAttempt(scope, openid, nickname)
  const lockedUntil = new Date(state.record && state.record.locked_until || 0).getTime()
  return Number.isFinite(lockedUntil) && lockedUntil > Date.now()
}

async function recordAuthFailure(scope, openid, nickname) {
  const docId = buildAttemptDocId(scope, openid, nickname)
  const now = new Date()
  const nowMs = now.getTime()
  let locked = false

  await db.runTransaction(async transaction => {
    let oldRecord = null
    try {
      const oldResult = await transaction.collection(AUTH_ATTEMPTS_COLLECTION).doc(docId).get()
      oldRecord = oldResult && oldResult.data
    } catch (error) {
      oldRecord = null
    }

    const oldWindowStartedAt = new Date(oldRecord && oldRecord.window_started_at || 0).getTime()
    const withinWindow = Number.isFinite(oldWindowStartedAt) &&
      oldWindowStartedAt > 0 &&
      nowMs - oldWindowStartedAt < AUTH_FAILURE_WINDOW_MS
    const failureCount = (withinWindow ? Number(oldRecord && oldRecord.failure_count || 0) : 0) + 1
    locked = failureCount >= AUTH_FAILURE_LIMIT

    await transaction.collection(AUTH_ATTEMPTS_COLLECTION).doc(docId).set({
      data: {
        type: "personal_auth_rate_limit",
        scope,
        failure_count: failureCount,
        window_started_at: withinWindow ? oldRecord.window_started_at : now,
        locked_until: locked ? new Date(nowMs + AUTH_LOCK_MS) : null,
        last_failed_at: now,
        updated_at: now,
        created_at: oldRecord && oldRecord.created_at ? oldRecord.created_at : now
      }
    })
  })

  return locked
}

async function clearAuthFailures(scope, openid, nickname) {
  const docId = buildAttemptDocId(scope, openid, nickname)
  try {
    const now = new Date()
    await db.collection(AUTH_ATTEMPTS_COLLECTION).doc(docId).update({
      data: {
        failure_count: 0,
        locked_until: null,
        cleared_at: now,
        updated_at: now
      }
    })
  } catch (error) {
    // 没有失败记录时无需处理。
  }
}

async function findOne(collection, query) {
  const res = await db.collection(collection)
    .where(query)
    .limit(1)
    .get()

  const list = Array.isArray(res.data) ? res.data : []
  return list[0] || null
}

async function findLatestRealnameRecord(user) {
  const fcId = normalizeText(user && user.fc_id)
  const guestId = normalizeText(user && user.guest_id)
  const query = {
    is_active: true,
    verify_status: "approved"
  }

  if (fcId) {
    query.fc_id = fcId
  } else if (guestId) {
    query.guest_id = guestId
  } else {
    return null
  }

  const res = await db.collection(REALNAME_COLLECTION)
    .where(query)
    .limit(20)
    .get()
  const list = Array.isArray(res.data) ? res.data : []

  return list.slice().sort((a, b) => {
    const aTime = new Date(a.updated_at || a.created_at || 0).getTime()
    const bTime = new Date(b.updated_at || b.created_at || 0).getTime()
    return bTime - aTime
  })[0] || null
}

function matchesAccountSecurity(record, event) {
  const realname = normalizeText(event.realname)
  const idNumber = normalizeIdNumber(event.idNumber || event.id_number)
  const mobile = normalizeMobile(event.mobile || event.phone)
  const recordMobile = normalizeMobile(record.mobile || record.phone)

  return normalizeText(record.realname) === realname &&
    normalizeIdNumber(record.id_number_raw) === idNumber &&
    recordMobile === mobile
}

async function verifyAccountSecurity(event = {}, openid = "") {
  const nickname = normalizeText(event.nickname)
  if (!nickname) return errorResponse("INVALID_NICKNAME", "请输入昵称")

  if (await checkAttemptLimit("personal_recovery", openid, nickname)) {
    return errorResponse("TOO_MANY_ATTEMPTS", "验证次数过多，请15分钟后再试")
  }

  const user = await findOne(NICKNAMES_COLLECTION, { nickname })
  if (!user || (!normalizeText(user.fc_id) && !normalizeText(user.guest_id))) {
    const locked = await recordAuthFailure("personal_recovery", openid, nickname)
    if (locked) return errorResponse("TOO_MANY_ATTEMPTS", "验证次数过多，请15分钟后再试")
    return errorResponse("ACCOUNT_SECURITY_MISMATCH", "信息不匹配，无法找回该账号。")
  }

  const record = await findLatestRealnameRecord(user)
  if (!record || !isAccountSecurityComplete(record)) {
    return errorResponse(
      "ACCOUNT_SECURITY_INCOMPLETE",
      "该账号未完成账号与安全信息，暂时无法自助找回密码。\n你可以重新注册一个普通账号。"
    )
  }

  if (!matchesAccountSecurity(record, event)) {
    const locked = await recordAuthFailure("personal_recovery", openid, nickname)
    if (locked) return errorResponse("TOO_MANY_ATTEMPTS", "验证次数过多，请15分钟后再试")
    return errorResponse("ACCOUNT_SECURITY_MISMATCH", "信息不匹配，无法找回该账号。")
  }

  await clearAuthFailures("personal_recovery", openid, nickname)
  return successResponse({
    user: buildUserPayload(user)
  }, "身份校验通过")
}

async function updateProfilePasswordState(fcId, patch) {
  const profile = await findOne(USER_PROFILES_COLLECTION, { fc_id: fcId })
  if (!profile || !profile._id) return

  await db.collection(USER_PROFILES_COLLECTION)
    .doc(profile._id)
    .update({
      data: patch
    })
}

function buildUserPayload(user) {
  return {
    _id: user._id || "",
    fc_id: user.fc_id || "",
    guest_id: user.guest_id || "",
    identity_stage: user.identity_stage || (user.fc_id ? "opc" : "guest"),
    nickname: user.nickname || "",
    user_type: user.user_type || (user.fc_id ? "user" : "guest"),
    is_root: !!user.is_root,
    password_set: true,
    current_upline_id: user.current_upline_id || ""
  }
}

exports.main = async (event = {}) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID || ""
  const action = normalizeText(event.action) || "resetByOpenid"

  if (!openid) {
    return errorResponse("NO_OPENID", "未获取到 openid")
  }

  if (action === "verifyAccountSecurity") {
    return await verifyAccountSecurity(event, openid)
  }

  const nickname = normalizeText(event.nickname)
  const newPassword = normalizeText(event.newPassword)

  if (!nickname) {
    return errorResponse("INVALID_NICKNAME", "请输入你的昵称")
  }

  const passwordError = validateLoginPassword(newPassword)
  if (passwordError) {
    return errorResponse("INVALID_PASSWORD", passwordError)
  }

  const user = await findOne(NICKNAMES_COLLECTION, {
    nickname
  })

  if (!user || (!normalizeText(user.fc_id) && !normalizeText(user.guest_id))) {
    return errorResponse("NOT_REGISTERED", "没有找到这个账号")
  }

  if (action === "resetByAccountSecurity") {
    const verifyResult = await verifyAccountSecurity(event, openid)
    if (!verifyResult.success) return verifyResult
  } else {
    const savedOpenid = normalizeText(user._openid || user.openid)
    if (savedOpenid && savedOpenid !== openid) {
      return errorResponse("OPENID_MISMATCH", "请使用这个账号注册时的微信进入")
    }
  }

  const now = new Date()
  const passwordFields = buildPasswordFields(newPassword, now)

  await db.collection(NICKNAMES_COLLECTION)
    .doc(user._id)
    .update({
      data: passwordFields
    })

  if (normalizeText(user.fc_id)) {
    await updateProfilePasswordState(user.fc_id, {
      password_set: true,
      password_updated_at: now
    })
  }

  return successResponse({
    user: buildUserPayload(user)
  }, action === "resetByAccountSecurity" ? "密码已重置，请重新登录。" : "密码已重设")
}
