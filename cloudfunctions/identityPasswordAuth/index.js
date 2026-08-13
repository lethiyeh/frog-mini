const cloud = require("wx-server-sdk")
const crypto = require("crypto")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const NICKNAMES_COLLECTION = "fc_nicknames"
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const GUEST_PROFILES_COLLECTION = "fc_guest_profiles"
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

function successResponse(data, message = "验证成功") {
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
  if (!password) return "请输入登录密码"
  if (/\s/.test(password)) return "登录密码不能包含空格"
  if (password.length < 6) return "登录密码至少6位"
  if (password.length > 24) return "登录密码最多24位"
  return ""
}

function validateNickname(nickname) {
  if (!nickname) return "请输入昵称"
  if (nickname.length < 2) return "昵称至少2个字"
  if (nickname.length > 12) return "昵称最多12个字"
  return ""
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

function verifyPassword(password, user) {
  const salt = normalizeText(user.password_salt)
  const storedHash = normalizeText(user.password_hash)
  const iterations = Number(user.password_iterations || PASSWORD_ITERATIONS)

  if (!salt || !storedHash || !Number.isFinite(iterations)) {
    return false
  }

  const hash = crypto.pbkdf2Sync(
    password,
    salt,
    iterations,
    PASSWORD_KEY_LENGTH,
    PASSWORD_DIGEST
  )
  const stored = Buffer.from(storedHash, "hex")

  return stored.length === hash.length && crypto.timingSafeEqual(stored, hash)
}

function isCurrentOpenidOwner(user, openid) {
  const savedOpenid = normalizeText(user && (user.openid || user._openid))
  return !savedOpenid || savedOpenid === normalizeText(openid)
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
    return { docId, record: result && result.data ? result.data : null }
  } catch (error) {
    return { docId, record: null }
  }
}

async function checkAttemptLimit(scope, openid, nickname) {
  const state = await readAttempt(scope, openid, nickname)
  const lockedUntil = new Date(state.record && state.record.locked_until || 0).getTime()
  return {
    docId: state.docId,
    locked: Number.isFinite(lockedUntil) && lockedUntil > Date.now()
  }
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

  return { locked }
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

async function updateProfilePasswordState(fcId, patch) {
  const profile = await findOne(USER_PROFILES_COLLECTION, { fc_id: fcId })
  if (!profile || !profile._id) return

  await db.collection(USER_PROFILES_COLLECTION)
    .doc(profile._id)
    .update({
      data: patch
    })
}

async function bindCurrentOpenidToIdentity(user, openid) {
  const safeOpenid = normalizeText(openid)
  const fcId = normalizeText(user && user.fc_id)
  const now = new Date()

  if (!safeOpenid || !user || !user._id) return

  await db.collection(NICKNAMES_COLLECTION)
    .doc(user._id)
    .update({
      data: {
        _openid: safeOpenid,
        openid: safeOpenid,
        last_login_at: now,
        updated_at: now
      }
    })

  const guestId = normalizeText(user && user.guest_id)
  if (guestId) {
    const guestProfile = await findOne(GUEST_PROFILES_COLLECTION, { guest_id: guestId })
    if (guestProfile && guestProfile._id) {
      await db.collection(GUEST_PROFILES_COLLECTION)
        .doc(guestProfile._id)
        .update({
          data: {
            openid: safeOpenid,
            last_login_at: now,
            updated_at: now
          }
        })
    }
  }

  if (!fcId) return

  const profile = await findOne(USER_PROFILES_COLLECTION, { fc_id: fcId })
  if (!profile || !profile._id) return

  await db.collection(USER_PROFILES_COLLECTION)
    .doc(profile._id)
    .update({
      data: {
        _openid: safeOpenid,
        openid: safeOpenid,
        last_login_at: now,
        updated_at: now
      }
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
    password_set: !!user.password_set,
    current_upline_id: user.current_upline_id || ""
  }
}

exports.main = async (event = {}) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID || ""

  if (!openid) {
    return errorResponse("NO_OPENID", "未获取到 openid")
  }

  const nickname = normalizeText(event.nickname)
  const action = normalizeText(event.action)

  if (action === "changePassword") {
    const currentPassword = String(event.currentPassword || "")
    const newPassword = String(event.newPassword || "")

    if (!nickname) return errorResponse("INVALID_NICKNAME", "未找到当前账号昵称")
    const currentPasswordError = validateLoginPassword(currentPassword)
    if (currentPasswordError) return errorResponse("INVALID_PASSWORD", currentPasswordError)
    const newPasswordError = validateLoginPassword(newPassword)
    if (newPasswordError) return errorResponse("INVALID_NEW_PASSWORD", newPasswordError)
    if (currentPassword === newPassword) {
      return errorResponse("PASSWORD_UNCHANGED", "新密码不能与当前密码相同")
    }

    const user = await findOne(NICKNAMES_COLLECTION, { nickname })
    if (!user || (!normalizeText(user.fc_id) && !normalizeText(user.guest_id))) {
      return errorResponse("NOT_REGISTERED", "没有找到这个账号")
    }
    if (!isCurrentOpenidOwner(user, openid)) {
      return errorResponse("ACCOUNT_OWNERSHIP_MISMATCH", "当前登录状态与账号不一致，请重新登录")
    }
    if (!user.password_set || !verifyPassword(currentPassword, user)) {
      return errorResponse("PASSWORD_MISMATCH", "当前登录密码不正确")
    }

    const now = new Date()
    const passwordFields = buildPasswordFields(newPassword, now)
    await db.collection(NICKNAMES_COLLECTION).doc(user._id).update({ data: passwordFields })
    if (normalizeText(user.fc_id)) {
      await updateProfilePasswordState(user.fc_id, {
        password_set: true,
        password_updated_at: now
      })
    }
    await clearAuthFailures("personal_login", openid, nickname)
    await bindCurrentOpenidToIdentity(user, openid)
    return successResponse({ password_updated_at: now }, "登录密码已修改")
  }

  if (action === "changeNickname") {
    const newNickname = normalizeText(event.newNickname)
    const currentPassword = String(event.currentPassword || "")
    if (!nickname) return errorResponse("INVALID_NICKNAME", "未找到当前账号昵称")
    const nicknameError = validateNickname(newNickname)
    if (nicknameError) return errorResponse("INVALID_NEW_NICKNAME", nicknameError)
    if (newNickname === nickname) return errorResponse("NICKNAME_UNCHANGED", "昵称没有变化")
    const passwordError = validateLoginPassword(currentPassword)
    if (passwordError) return errorResponse("INVALID_PASSWORD", passwordError)

    const user = await findOne(NICKNAMES_COLLECTION, { nickname })
    if (!user || (!normalizeText(user.fc_id) && !normalizeText(user.guest_id))) {
      return errorResponse("NOT_REGISTERED", "没有找到这个账号")
    }
    if (!isCurrentOpenidOwner(user, openid)) {
      return errorResponse("ACCOUNT_OWNERSHIP_MISMATCH", "当前登录状态与账号不一致，请重新登录")
    }
    if (!user.password_set || !verifyPassword(currentPassword, user)) {
      return errorResponse("PASSWORD_MISMATCH", "当前登录密码不正确")
    }

    const occupied = await findOne(NICKNAMES_COLLECTION, { nickname: newNickname })
    if (occupied && occupied._id !== user._id) {
      return errorResponse("NICKNAME_TAKEN", "这个昵称已经被使用")
    }

    const now = new Date()
    const guestId = normalizeText(user.guest_id)
    const fcId = normalizeText(user.fc_id)
    try {
      await db.runTransaction(async transaction => {
      const occupiedRes = await transaction.collection(NICKNAMES_COLLECTION)
        .where({ nickname: newNickname })
        .limit(1)
        .get()
      const occupiedInTransaction = Array.isArray(occupiedRes.data) ? occupiedRes.data[0] : null
      if (occupiedInTransaction && occupiedInTransaction._id !== user._id) {
        const occupiedError = new Error("这个昵称已经被使用")
        occupiedError.code = "NICKNAME_TAKEN"
        throw occupiedError
      }

      await transaction.collection(NICKNAMES_COLLECTION).doc(user._id).update({
        data: {
          nickname: newNickname,
          nickname_change_history: db.command.push({
            each: [{
              old_nickname: nickname,
              new_nickname: newNickname,
              changed_at: now
            }],
            position: 0,
            slice: 20
          }),
          updated_at: now
        }
      })

      if (guestId) {
        const guestRes = await transaction.collection(GUEST_PROFILES_COLLECTION)
          .where({ guest_id: guestId }).limit(1).get()
        const guestProfile = Array.isArray(guestRes.data) ? guestRes.data[0] : null
        if (guestProfile && guestProfile._id) {
          await transaction.collection(GUEST_PROFILES_COLLECTION).doc(guestProfile._id).update({
            data: { nickname: newNickname, updated_at: now }
          })
        }
      }

      if (fcId) {
        const profileRes = await transaction.collection(USER_PROFILES_COLLECTION)
          .where({ fc_id: fcId }).limit(1).get()
        const profile = Array.isArray(profileRes.data) ? profileRes.data[0] : null
        if (profile && profile._id) {
          await transaction.collection(USER_PROFILES_COLLECTION).doc(profile._id).update({
            data: { nickname: newNickname, updated_at: now }
          })
        }
      }

      const realnameQuery = guestId ? { guest_id: guestId } : { fc_id: fcId }
      const realnameRes = await transaction.collection(REALNAME_COLLECTION)
        .where(realnameQuery).limit(1).get()
      const realname = Array.isArray(realnameRes.data) ? realnameRes.data[0] : null
      if (realname && realname._id) {
        await transaction.collection(REALNAME_COLLECTION).doc(realname._id).update({
          data: { nickname: newNickname, updated_at: now }
        })
      }
      })
    } catch (error) {
      const message = normalizeText(error && error.message)
      if ((error && error.code === "NICKNAME_TAKEN") || /duplicate|重复|已经被使用/i.test(message)) {
        return errorResponse("NICKNAME_TAKEN", "这个昵称已经被使用")
      }
      throw error
    }

    await bindCurrentOpenidToIdentity({ ...user, nickname: newNickname }, openid)
    return successResponse({ nickname: newNickname }, "昵称已修改")
  }

  const loginPassword = normalizeText(event.loginPassword)
  const allowSetup = event.allowSetup !== false

  if (!nickname) {
    return errorResponse("INVALID_NICKNAME", "请输入你的昵称")
  }

  const passwordError = validateLoginPassword(loginPassword)
  if (passwordError) {
    return errorResponse("INVALID_PASSWORD", passwordError)
  }

  const attemptState = await checkAttemptLimit("personal_login", openid, nickname)
  if (attemptState.locked) {
    return errorResponse("TOO_MANY_ATTEMPTS", "尝试次数过多，请15分钟后再试")
  }

  const user = await findOne(NICKNAMES_COLLECTION, {
    nickname
  })

  if (!user || (!normalizeText(user.fc_id) && !normalizeText(user.guest_id))) {
    const failure = await recordAuthFailure("personal_login", openid, nickname)
    if (failure.locked) return errorResponse("TOO_MANY_ATTEMPTS", "尝试次数过多，请15分钟后再试")
    return errorResponse("NOT_REGISTERED", "没有找到这个账号")
  }

  const hasPassword = !!(user.password_set && user.password_hash && user.password_salt)
  const now = new Date()

  if (!hasPassword) {
    const sameOpenid = normalizeText(user._openid) && normalizeText(user._openid) === openid
    if (!allowSetup || !sameOpenid) {
      return errorResponse("PASSWORD_NOT_SET", "请先设置登录密码")
    }

    const passwordFields = buildPasswordFields(loginPassword, now)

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

    await clearAuthFailures("personal_login", openid, nickname)
    await bindCurrentOpenidToIdentity(user, openid)

    return successResponse({
      user: {
        ...buildUserPayload(user),
        password_set: true
      }
    }, "登录密码已设置")
  }

  if (!verifyPassword(loginPassword, user)) {
    const failure = await recordAuthFailure("personal_login", openid, nickname)
    if (failure.locked) return errorResponse("TOO_MANY_ATTEMPTS", "尝试次数过多，请15分钟后再试")
    return errorResponse("PASSWORD_MISMATCH", "登录密码不正确")
  }

  await clearAuthFailures("personal_login", openid, nickname)
  await bindCurrentOpenidToIdentity(user, openid)

  return successResponse({
    openid,
    user: buildUserPayload(user)
  })
}
