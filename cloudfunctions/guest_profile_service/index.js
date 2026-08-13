const cloud = require("wx-server-sdk")
const crypto = require("crypto")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const GUEST_PROFILE_COLLECTION = "fc_guest_profiles"
const TOUCH_LOGS_COLLECTION = "fc_touch_logs"
const NICKNAMES_COLLECTION = "fc_nicknames"
const PASSWORD_ITERATIONS = 120000
const PASSWORD_KEY_LENGTH = 32
const PASSWORD_DIGEST = "sha256"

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

function assertGuestOwner(record, openid, options = {}) {
  const currentOpenid = normalizeText(openid)
  const ownerOpenid = normalizeText(record && (record.openid || record._openid))

  if (!currentOpenid) {
    const error = new Error("未获取到当前微信身份")
    error.code = "NO_OPENID"
    throw error
  }

  if (!ownerOpenid && options.allowUnowned !== true) {
    const error = new Error("该历史账号需要先使用昵称和原密码登录认领")
    error.code = "GUEST_OWNER_UNVERIFIED"
    throw error
  }

  if (ownerOpenid && ownerOpenid !== currentOpenid) {
    const error = new Error("当前微信无权修改这个普通用户账号")
    error.code = "GUEST_OWNERSHIP_MISMATCH"
    throw error
  }
}

function pickGuestProfile(record = {}) {
  return {
    guest_id: normalizeText(record.guest_id),
    nickname: normalizeText(record.nickname),
    password_set: !!record.password_set,
    openid: normalizeText(record.openid),
    status: normalizeText(record.status) || "active",
    linked_fc_id: normalizeText(record.linked_fc_id),
    linked_at: record.linked_at || null,
    inviter_fc_id: normalizeText(record.inviter_fc_id),
    source_touch_record_id: normalizeText(record.source_touch_record_id),
    source_type: normalizeText(record.source_type),
    attribution_status: normalizeText(record.attribution_status),
    created_at: record.created_at || null,
    updated_at: record.updated_at || null
  }
}

function validateNickname(nickname) {
  if (!nickname) return ""
  if (/\s/.test(nickname)) return "昵称不能包含空格"
  if (nickname.length < 2) return "昵称至少2个字"
  if (nickname.length > 12) return "昵称最多12个字"

  const specialChars = nickname.match(/[^0-9a-zA-Z\u4e00-\u9fa5]/g) || []
  if (specialChars.length > 1) return "特殊字符最多1个"

  return ""
}

function validateLoginPassword(password) {
  if (!password) return ""
  if (/\s/.test(password)) return "登录密码不能包含空格"
  if (password.length < 6) return "登录密码至少6位"
  if (password.length > 24) return "登录密码最多24位"
  return ""
}

function buildPasswordFields(password, now) {
  const safePassword = normalizeText(password)
  if (!safePassword) return {}

  const passwordError = validateLoginPassword(safePassword)
  if (passwordError) {
    const error = new Error(passwordError)
    error.code = "INVALID_PASSWORD"
    throw error
  }

  const salt = crypto.randomBytes(16).toString("hex")
  const hash = crypto.pbkdf2Sync(
    safePassword,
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

async function findOne(source, collection, query) {
  const res = await source.collection(collection)
    .where(query)
    .limit(1)
    .get()

  const list = Array.isArray(res.data) ? res.data : []
  return list[0] || null
}

async function reserveGuestNickname({ source, openid, guestId, nickname, loginPassword, now, ownerVerified }) {
  const safeNickname = normalizeText(nickname)
  if (!safeNickname) return {}
  const passwordFields = buildPasswordFields(loginPassword, now)

  const nicknameError = validateNickname(safeNickname)
  if (nicknameError) {
    const error = new Error(nicknameError)
    error.code = "INVALID_NICKNAME"
    throw error
  }

  const existingNickname = await findOne(source, NICKNAMES_COLLECTION, {
    nickname: safeNickname
  })

  if (existingNickname) {
    const existingGuestId = normalizeText(existingNickname.guest_id || existingNickname.guestId)
    const existingFcId = normalizeText(existingNickname.fc_id || existingNickname.fcId)

    if (existingGuestId === guestId && !existingFcId) {
      assertGuestOwner(existingNickname, openid, { allowUnowned: ownerVerified === true })
      await source.collection(NICKNAMES_COLLECTION).doc(existingNickname._id).update({
        data: {
          _openid: normalizeText(existingNickname._openid) || openid,
          guest_id: guestId,
          identity_stage: "guest",
          ...passwordFields,
          updated_at: now
        }
      })
      return Object.assign(
        { nickname: safeNickname },
        passwordFields.password_set ? { password_set: true } : {}
      )
    }

    const error = new Error("这个昵称已经被占用")
    error.code = "NICKNAME_TAKEN"
    throw error
  }

  const existingGuestNickname = await findOne(source, NICKNAMES_COLLECTION, {
    guest_id: guestId
  })

  if (existingGuestNickname) {
    assertGuestOwner(existingGuestNickname, openid, { allowUnowned: ownerVerified === true })
    const oldNickname = normalizeText(existingGuestNickname.nickname)
    if (oldNickname && oldNickname !== safeNickname) {
      const error = new Error("当前普通用户已经绑定过昵称")
      error.code = "GUEST_NICKNAME_LOCKED"
      throw error
    }

    await source.collection(NICKNAMES_COLLECTION).doc(existingGuestNickname._id).update({
      data: {
        nickname: safeNickname,
        _openid: normalizeText(existingGuestNickname._openid) || openid,
        identity_stage: "guest",
        ...passwordFields,
        updated_at: now
      }
    })
    return Object.assign(
      { nickname: safeNickname },
      passwordFields.password_set ? { password_set: true } : {}
    )
  }

  await source.collection(NICKNAMES_COLLECTION).add({
    data: {
      _openid: openid,
      nickname: safeNickname,
      guest_id: guestId,
      fc_id: "",
      identity_stage: "guest",
      user_type: "guest",
      status: "active",
      create_source: "guest_register",
      bind_source: "guest_register",
      ...passwordFields,
      created_at: now,
      updated_at: now
    }
  })

  return Object.assign(
    { nickname: safeNickname },
    passwordFields.password_set ? { password_set: true } : {}
  )
}

function buildNewAttributionFields({ inviterFcId, sourceTouchRecordId, sourceType }) {
  const hasAttribution = !!(inviterFcId || sourceTouchRecordId || sourceType)

  return {
    inviter_fc_id: inviterFcId,
    source_touch_record_id: sourceTouchRecordId,
    source_type: sourceType,
    attribution_status: hasAttribution ? "pending_activation" : ""
  }
}

function buildSafeAttributionUpdate(oldProfile, { inviterFcId, sourceTouchRecordId, sourceType }) {
  const updateData = {}
  const oldInviterFcId = normalizeText(oldProfile.inviter_fc_id)
  const oldSourceTouchRecordId = normalizeText(oldProfile.source_touch_record_id)
  const oldSourceType = normalizeText(oldProfile.source_type)
  const oldAttributionStatus = normalizeText(oldProfile.attribution_status)

  if (inviterFcId && !oldInviterFcId) {
    updateData.inviter_fc_id = inviterFcId
  }

  if (sourceTouchRecordId && !oldSourceTouchRecordId) {
    updateData.source_touch_record_id = sourceTouchRecordId
  }

  if (sourceType && !oldSourceType) {
    updateData.source_type = sourceType
  }

  if ((inviterFcId || sourceTouchRecordId || sourceType) && !oldAttributionStatus) {
    updateData.attribution_status = "pending_activation"
  }

  return updateData
}

async function syncTouchLogGuestBinding({ sourceTouchRecordId, guestId, inviterFcId, sourceType, now }) {
  if (!sourceTouchRecordId) return

  try {
    const docRes = await db.collection(TOUCH_LOGS_COLLECTION).doc(sourceTouchRecordId).get()
    const touchRecord = docRes && docRes.data ? docRes.data : null
    if (!touchRecord) return

    const boundFcId = normalizeText(touchRecord.bound_fc_id)
    const existingGuestId = normalizeText(touchRecord.guest_id)
    const existingInviterFcId = normalizeText(touchRecord.inviter_fc_id)
    const existingSourceType = normalizeText(touchRecord.source_type)

    if (boundFcId) return
    if (existingGuestId && existingGuestId !== guestId) return
    if (existingInviterFcId && inviterFcId && existingInviterFcId !== inviterFcId) return

    const updateData = {
      guest_id: guestId,
      attribution_status: "guest_bound",
      updated_at: now
    }

    if (inviterFcId && !existingInviterFcId) {
      updateData.inviter_fc_id = inviterFcId
    }

    if (sourceType && !existingSourceType) {
      updateData.source_type = sourceType
    }

    await db.collection(TOUCH_LOGS_COLLECTION).doc(sourceTouchRecordId).update({
      data: updateData
    })
  } catch (error) {
    console.warn("[guest_profile_service] sync touch log guest binding failed:", error)
  }
}

async function ensureGuestProfile(event = {}) {
  const wxContext = cloud.getWXContext()
  const openid = normalizeText(wxContext.OPENID)
  const guestId = normalizeText(event.guest_id || event.guestId)
  const nickname = normalizeText(event.nickname)
  const loginPassword = normalizeText(event.loginPassword)
  const inviterFcId = normalizeText(event.inviter_fc_id || event.inviterFcId)
  const sourceTouchRecordId = normalizeText(event.source_touch_record_id || event.sourceTouchRecordId)
  const sourceType = normalizeText(event.source_type || event.sourceType)

  if (!guestId) {
    return fail("MISSING_GUEST_ID", "缺少普通用户编号")
  }

  if (!openid) {
    return fail("NO_OPENID", "未获取到当前微信身份")
  }

  const now = new Date()
  const profile = await db.runTransaction(async transaction => {
    const collection = transaction.collection(GUEST_PROFILE_COLLECTION)
    const res = await collection.where({
      guest_id: guestId
    }).limit(1).get()
    const list = Array.isArray(res.data) ? res.data : []
    const oldProfile = list[0] || null

    if (oldProfile) {
      assertGuestOwner(oldProfile, openid)
    }

    const nicknameFields = await reserveGuestNickname({
      source: transaction,
      openid,
      guestId,
      nickname,
      loginPassword,
      now,
      ownerVerified: !!oldProfile
    })

    if (oldProfile) {
      const attributionUpdate = buildSafeAttributionUpdate(oldProfile, {
        inviterFcId,
        sourceTouchRecordId,
        sourceType
      })
      const updateData = Object.assign({}, attributionUpdate, nicknameFields, {
        openid,
        updated_at: now
      })

      await collection.doc(oldProfile._id).update({
        data: updateData
      })
      return Object.assign({}, oldProfile, updateData)
    }

    const newProfile = {
      guest_id: guestId,
      ...nicknameFields,
      openid,
      status: "active",
      linked_fc_id: "",
      linked_at: null,
      ...buildNewAttributionFields({
        inviterFcId,
        sourceTouchRecordId,
        sourceType
      }),
      created_at: now,
      updated_at: now
    }

    await collection.add({ data: newProfile })
    return newProfile
  })

  await syncTouchLogGuestBinding({
    sourceTouchRecordId,
    guestId,
    inviterFcId,
    sourceType,
    now
  })

  return {
    ok: true,
    profile: pickGuestProfile(profile)
  }
}

exports.main = async (event = {}) => {
  const action = normalizeText(event.action) || "ensureGuestProfile"

  try {
    if (action === "ensureGuestProfile") {
      return await ensureGuestProfile(event)
    }

    return fail("UNSUPPORTED_ACTION", "不支持的普通用户档案操作")
  } catch (error) {
    console.error("[guest_profile_service] failed:", error)
    if (error && error.code === "INVALID_NICKNAME") {
      return fail(error.code, error.message || "昵称不符合规则")
    }
    if (error && error.code === "NICKNAME_TAKEN") {
      return fail(error.code, error.message || "这个昵称已经被占用")
    }
    if (error && error.code === "INVALID_PASSWORD") {
      return fail(error.code, error.message || "登录密码不符合规则")
    }
    if (error && error.code === "GUEST_NICKNAME_LOCKED") {
      return fail(error.code, error.message || "当前普通用户已经绑定过昵称")
    }
    if (error && error.code === "GUEST_OWNERSHIP_MISMATCH") {
      return fail(error.code, error.message || "当前微信无权修改这个普通用户账号")
    }
    if (error && error.code === "GUEST_OWNER_UNVERIFIED") {
      return fail(error.code, error.message || "该历史账号需要先使用昵称和原密码登录认领")
    }
    if (error && error.code === "NO_OPENID") {
      return fail(error.code, error.message || "未获取到当前微信身份")
    }
    return fail("SERVER_ERROR", "普通用户档案服务异常")
  }
}
