const cloud = require("wx-server-sdk")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const _ = db.command

const NICKNAMES_COLLECTION = "fc_nicknames"
const TOUCH_LOGS_COLLECTION = "fc_touch_logs"
const SYSTEM_COLLECTION = "fc_system"
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const COUNTER_DOC_ID = "fc_counter"

const SYSTEM_STAGE = "internal_test"
const DEFAULT_BIND_SOURCE = "share_entry"
const BIND_VALID_DAYS = {
  user: 30,
  merchant: 90
}

function successResponse(data, message = "注册成功") {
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

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value, fallback = 0) {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

function validateNickname(nickname) {
  if (!nickname) return "请输入代号"
  if (/\s/.test(nickname)) return "代号不能包含空格"
  if (nickname.length < 2) return "代号至少2个字"
  if (nickname.length > 12) return "代号最多12个字"

  const specialChars = nickname.match(/[^0-9a-zA-Z\u4e00-\u9fa5]/g) || []
  if (specialChars.length > 1) return "特殊字符最多1个"

  return ""
}

function parseFcIdNumber(fcId) {
  const match = normalizeText(fcId).match(/^FC-(\d+)$/i)
  if (!match) return 0

  const value = Number(match[1])
  return Number.isFinite(value) ? value : 0
}

function buildFcId(num) {
  const safeNum = Number(num) || 0
  return "FC-" + String(safeNum).padStart(6, "0")
}

function getUplineLevel2Id(inviterUser) {
  if (!inviterUser) return ""

  return normalizeText(
    inviterUser.current_upline_id ||
      inviterUser.upline_level_1_id ||
      inviterUser.currentUplineId ||
      inviterUser.uplineLevel1Id ||
      ""
  )
}

function normalizeBindRole(role) {
  return normalizeText(role).toLowerCase() === "merchant" ? "merchant" : "user"
}

function getBindExpireTime(now, role) {
  if (SYSTEM_STAGE === "internal_test") {
    return null
  }

  if (SYSTEM_STAGE !== "public_launch") {
    return null
  }

  const safeRole = normalizeBindRole(role)
  const days = BIND_VALID_DAYS[safeRole] || BIND_VALID_DAYS.user
  const startTime = now instanceof Date ? now.getTime() : new Date(now).getTime()

  if (!Number.isFinite(startTime)) {
    return null
  }

  return new Date(startTime + days * 24 * 60 * 60 * 1000)
}

function buildBindingFields({ inviterUser, inviterId, now, bindSource, boundRole = "user" }) {
  const uplineLevel1Id = inviterUser
    ? normalizeText(inviterUser.fc_id || inviterId)
    : ""
  const uplineLevel2Id = getUplineLevel2Id(inviterUser)
  const hasUpline = !!uplineLevel1Id
  const safeBindSource = normalizeText(bindSource) || DEFAULT_BIND_SOURCE
  const bindExpireTime = hasUpline
    ? getBindExpireTime(now, boundRole)
    : null

  return {
    current_upline_id: hasUpline ? uplineLevel1Id : null,
    upline_level_1_id: uplineLevel1Id,
    upline_level_2_id: uplineLevel2Id,
    bind_status: hasUpline ? "bound" : "free",
    bind_time: hasUpline ? now : null,
    bind_start_time: hasUpline ? now : null,
    bind_expire_time: bindExpireTime,
    bind_source: hasUpline ? safeBindSource : "",
    system_stage: SYSTEM_STAGE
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

async function getMaxExistingFcIdNumber() {
  let skip = 0
  const limit = 100
  let maxId = 0
  let hasMore = true

  while (hasMore) {
    const res = await db.collection(NICKNAMES_COLLECTION)
      .skip(skip)
      .limit(limit)
      .get()

    const list = Array.isArray(res.data) ? res.data : []

    list.forEach(item => {
      const current = parseFcIdNumber(item && item.fc_id)
      if (current > maxId) {
        maxId = current
      }
    })

    if (list.length < limit) {
      hasMore = false
    } else {
      skip += limit
    }
  }

  return maxId
}

async function getCurrentCounterValue() {
  try {
    const res = await db.collection(SYSTEM_COLLECTION).doc(COUNTER_DOC_ID).get()
    const currentId = Number(res && res.data && res.data.current_id)

    if (Number.isFinite(currentId) && currentId > 0) {
      return currentId
    }
  } catch (err) {
    console.warn("[registerByInvite] read fc_counter failed, fallback to max fc_id:", err)
  }

  return await getMaxExistingFcIdNumber()
}

async function syncCounterSafely(nextId, now) {
  const safeNextId = Number(nextId) || 0
  if (!safeNextId) return false

  try {
    await db.collection(SYSTEM_COLLECTION).doc(COUNTER_DOC_ID).update({
      data: {
        current_id: safeNextId,
        updated_at: now
      }
    })
    return true
  } catch (updateErr) {
    console.warn("[registerByInvite] update fc_counter failed, try set:", updateErr)
  }

  try {
    await db.collection(SYSTEM_COLLECTION).doc(COUNTER_DOC_ID).set({
      data: {
        current_id: safeNextId,
        created_at: now,
        updated_at: now
      }
    })
    return true
  } catch (setErr) {
    console.error("[registerByInvite] set fc_counter failed:", setErr)
    return false
  }
}

async function generateFcId(now) {
  for (let i = 0; i < 3; i += 1) {
    const currentId = await getCurrentCounterValue()
    const nextId = currentId + 1
    const fcId = buildFcId(nextId)
    const existed = await findOne(NICKNAMES_COLLECTION, { fc_id: fcId })

    if (existed) {
      await syncCounterSafely(nextId, now)
      continue
    }

    await syncCounterSafely(nextId, now)

    const doubleCheck = await findOne(NICKNAMES_COLLECTION, { fc_id: fcId })
    if (doubleCheck) {
      continue
    }

    return {
      fcId,
      nextId
    }
  }

  const err = new Error("身份编号生成失败，请稍后再试")
  err.code = "FC_ID_CONFLICT"
  throw err
}

async function findUserProfile(openid, fcId) {
  if (openid) {
    const profile = await findOne(USER_PROFILES_COLLECTION, {
      _openid: openid
    })

    if (profile) return profile
  }

  if (fcId) {
    const profile = await findOne(USER_PROFILES_COLLECTION, {
      fc_id: fcId
    })

    if (profile) return profile
  }

  return null
}

function buildBaseProfileData({ openid, fcId, nickname, inviterUser, inviterId, now, coinBalance, giftAmount, giftGranted, bindSource, bindingFields }) {
  return {
    _openid: openid,
    fc_id: fcId,
    nickname,
    user_type: "user",
    is_root: false,
    inviter_mid: inviterUser ? inviterUser._id || "" : "",
    ...bindingFields,
    create_source: "invite_entry",
    balance: 0,
    frozen_amount: 0,
    can_withdraw: false,
    payment_verified: false,
    payment_verify_time: null,
    bank_verified: false,
    bank_bind_time: null,
    bank_name: "",
    bank_card_masked: "",
    birthday: "",
    gender: "",
    mobile: "",
    region: "",
    email: "",
    updated_at: now,
    coin_balance: coinBalance,
    new_user_coin_granted: giftGranted,
    new_user_coin_amount: giftGranted ? giftAmount : 0,
    new_user_coin_granted_at: giftGranted ? now : null
  }
}

async function createUserProfileForInvite({ openid, fcId, nickname, inviterUser, inviterId, bindSource, bindingFields, now, rollbackState }) {
  const giftAmount = 0
  const existingProfile = await findUserProfile(openid, fcId)

  if (existingProfile && existingProfile._id) {
    rollbackState.profileDocId = existingProfile._id || ""
    rollbackState.profileCreated = false
    rollbackState.profileBefore = existingProfile

    const alreadyGranted = !!existingProfile.new_user_coin_granted
    const currentCoinBalance = normalizeNumber(existingProfile.coin_balance, 0)
    const nextCoinBalance = alreadyGranted ? currentCoinBalance : (currentCoinBalance + giftAmount)
    const giftGranted = !alreadyGranted && giftAmount > 0

    await db.collection(USER_PROFILES_COLLECTION)
      .doc(existingProfile._id)
      .update({
        data: buildBaseProfileData({
          openid,
          fcId,
          nickname,
          inviterUser,
          inviterId,
          now,
          coinBalance: nextCoinBalance,
          giftAmount,
          giftGranted: alreadyGranted ? true : giftGranted,
          bindSource,
          bindingFields
        })
      })

    return {
      profileId: existingProfile._id || "",
      giftGranted,
      giftAmount,
      coinBalance: nextCoinBalance
    }
  }

  const initialCoinBalance = giftAmount > 0 ? giftAmount : 0
  const giftGranted = giftAmount > 0

  const addRes = await db.collection(USER_PROFILES_COLLECTION).add({
    data: {
      ...buildBaseProfileData({
        openid,
        fcId,
        nickname,
        inviterUser,
        inviterId,
        now,
        coinBalance: initialCoinBalance,
        giftAmount,
        giftGranted,
        bindSource,
        bindingFields
      }),
      created_at: now
    }
  })

  rollbackState.profileDocId = addRes._id || ""
  rollbackState.profileCreated = true

  return {
    profileId: addRes._id || "",
    giftGranted,
    giftAmount,
    coinBalance: initialCoinBalance
  }
}

function omitInternalId(data) {
  const clean = {
    ...(data || {})
  }

  delete clean._id
  return clean
}

async function rollbackRegistration(state) {
  if (!state) return

  const rollbackTasks = []

  if (state.touchUpdated && state.pendingTouchRecordId) {
    const previousTouch = state.touchRecordBefore || {}

    rollbackTasks.push(
      db.collection(TOUCH_LOGS_COLLECTION)
        .doc(state.pendingTouchRecordId)
        .update({
          data: {
            touch_status: previousTouch.touch_status || "pending_activation",
            bind_status: previousTouch.bind_status || "pending_activation",
            bound_fc_id: previousTouch.bound_fc_id || "",
            bound_mid: previousTouch.bound_mid || "",
            bound_nickname: previousTouch.bound_nickname || "",
            bound_avatar_letter: previousTouch.bound_avatar_letter || "",
            bound_at: previousTouch.bound_at || _.remove(),
            bind_time: previousTouch.bind_time || null,
            updated_at: new Date()
          }
        })
    )
  }

  if (state.profileDocId) {
    if (state.profileCreated) {
      rollbackTasks.push(
        db.collection(USER_PROFILES_COLLECTION)
          .doc(state.profileDocId)
          .remove()
      )
    } else if (state.profileBefore) {
      rollbackTasks.push(
        db.collection(USER_PROFILES_COLLECTION)
          .doc(state.profileDocId)
          .update({
            data: omitInternalId(state.profileBefore)
          })
      )
    }
  }

  if (state.nicknameDocId) {
    rollbackTasks.push(
      db.collection(NICKNAMES_COLLECTION)
        .doc(state.nicknameDocId)
        .remove()
    )
  }

  const results = await Promise.allSettled(rollbackTasks)
  results.forEach(result => {
    if (result.status === "rejected") {
      console.warn("[registerByInvite] rollback failed:", result.reason)
    }
  })
}

async function validateTouchRecord({ pendingTouchRecordId, inviterId, visitorTraceId, openid }) {
  if (!pendingTouchRecordId) {
    return {
      valid: false,
      code: "INVALID_INVITE",
      message: "缺少邀请触达记录"
    }
  }

  let touchRecord = null

  try {
    const res = await db.collection(TOUCH_LOGS_COLLECTION).doc(pendingTouchRecordId).get()
    touchRecord = res && res.data ? res.data : null
  } catch (err) {
    touchRecord = null
  }

  if (!touchRecord) {
    return {
      valid: false,
      code: "INVALID_INVITE",
      message: "邀请触达记录不存在"
    }
  }

  if (normalizeText(touchRecord.inviter_fc_id) !== inviterId) {
    return {
      valid: false,
      code: "INVALID_INVITE",
      message: "邀请来源不匹配"
    }
  }

  if (normalizeText(touchRecord.source_type) !== "invite_entry") {
    return {
      valid: false,
      code: "INVALID_INVITE",
      message: "邀请入口类型无效"
    }
  }

  const recordOpenid = normalizeText(touchRecord._openid)
  if (recordOpenid && recordOpenid !== openid) {
    return {
      valid: false,
      code: "INVALID_INVITE",
      message: "邀请触达记录不属于当前用户"
    }
  }

  const recordVisitorTraceId = normalizeText(touchRecord.visitor_trace_id)
  if (recordVisitorTraceId && recordVisitorTraceId !== visitorTraceId) {
    return {
      valid: false,
      code: "INVALID_INVITE",
      message: "邀请访问记录不匹配"
    }
  }

  const boundFcId = normalizeText(touchRecord.bound_fc_id)
  if (boundFcId) {
    return {
      valid: false,
      code: "INVALID_INVITE",
      message: "邀请触达记录已绑定"
    }
  }

  return {
    valid: true,
    touchRecord
  }
}

exports.main = async (event = {}) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID || ""

  if (!openid) {
    return errorResponse("NO_OPENID", "未获取到 openid")
  }

  const nickname = normalizeText(event.nickname)
  const inviterId = normalizeText(event.inviterId)
  const bindSource = normalizeText(event.bindSource) || DEFAULT_BIND_SOURCE
  const visitorTraceId = normalizeText(event.visitorTraceId)
  const pendingTouchRecordId = normalizeText(event.pendingTouchRecordId)

  if (!inviterId) {
    return errorResponse("INVALID_INVITE", "缺少邀请人 FC-ID")
  }

  const nicknameError = validateNickname(nickname)
  if (nicknameError) {
    return errorResponse("INVALID_NICKNAME", nicknameError)
  }

  const rollbackState = {
    nicknameDocId: "",
    profileDocId: "",
    profileCreated: false,
    profileBefore: null,
    touchUpdated: false,
    touchRecordBefore: null,
    pendingTouchRecordId
  }

  try {
    const existingUser = await findOne(NICKNAMES_COLLECTION, {
      _openid: openid
    })

    if (existingUser && existingUser.fc_id) {
      return errorResponse("ALREADY_REGISTERED", "当前微信身份已经注册")
    }

    const nicknameOwner = await findOne(NICKNAMES_COLLECTION, {
      nickname
    })

    if (nicknameOwner) {
      return errorResponse("NICKNAME_TAKEN", "该代号已被占用")
    }

    const inviterUser = await findOne(NICKNAMES_COLLECTION, {
      fc_id: inviterId
    })

    if (!inviterUser) {
      return errorResponse("INVALID_INVITE", "邀请人不存在")
    }

    if (normalizeText(inviterUser._openid) === openid) {
      return errorResponse("INVALID_INVITE", "不能通过自己的邀请入口注册")
    }

    const touchCheck = await validateTouchRecord({
      pendingTouchRecordId,
      inviterId,
      visitorTraceId,
      openid
    })

    if (!touchCheck.valid) {
      return errorResponse(touchCheck.code, touchCheck.message)
    }

    rollbackState.touchRecordBefore = touchCheck.touchRecord || null

    const now = new Date()
    let fcId = ""

    for (let i = 0; i < 3; i += 1) {
      const generated = await generateFcId(now)
      const candidateFcId = generated.fcId
      const fcIdTakenBeforeWrite = await findOne(NICKNAMES_COLLECTION, {
        fc_id: candidateFcId
      })

      if (!fcIdTakenBeforeWrite) {
        fcId = candidateFcId
        break
      }
    }

    if (!fcId) {
      return errorResponse("FC_ID_CONFLICT", "身份编号生成失败，请稍后再试")
    }

    const bindingFields = buildBindingFields({
      inviterUser,
      inviterId,
      now,
      bindSource
    })

    const nicknameAddRes = await db.collection(NICKNAMES_COLLECTION).add({
      data: {
        _openid: openid,
        fc_id: fcId,
        nickname,
        user_type: "user",
        avatar: "letter",
        is_root: false,
        inviter_mid: inviterUser ? inviterUser._id || "" : "",
        ...bindingFields,
        createTime: now,
        create_source: "invite_entry",
        created_at: now,
        updated_at: now
      }
    })

    rollbackState.nicknameDocId = nicknameAddRes._id || ""

    await createUserProfileForInvite({
      openid,
      fcId,
      nickname,
      inviterUser,
      inviterId,
      bindSource,
      bindingFields,
      now,
      rollbackState
    })

    await db.collection(TOUCH_LOGS_COLLECTION).doc(pendingTouchRecordId).update({
      data: {
        inviter_mid: inviterUser ? inviterUser._id || "" : "",
        inviter_nickname: inviterUser ? inviterUser.nickname || "" : "",
        visitor_trace_id: visitorTraceId || (touchCheck.touchRecord && touchCheck.touchRecord.visitor_trace_id) || "",
        touch_status: "bound",
        bind_status: "bound",
        bound_fc_id: fcId,
        bound_mid: nicknameAddRes._id || "",
        bound_nickname: nickname,
        bound_avatar_letter: nickname.charAt(0) || "F",
        bound_at: now,
        bind_time: now,
        last_touch_at: now,
        updated_at: now
      }
    })

    rollbackState.touchUpdated = true

    return successResponse({
      fc_id: fcId,
      nickname,
      user_type: "user",
      is_root: false,
      current_upline_id: bindingFields.current_upline_id,
      upline_level_1_id: bindingFields.upline_level_1_id,
      upline_level_2_id: bindingFields.upline_level_2_id,
      system_stage: SYSTEM_STAGE
    })
  } catch (err) {
    console.error("[registerByInvite] failed:", err)
    await rollbackRegistration(rollbackState)

    if (err && err.code === "FC_ID_CONFLICT") {
      return errorResponse("FC_ID_CONFLICT", "身份编号生成失败，请稍后再试")
    }

    return errorResponse("SERVER_ERROR", err && err.message ? err.message : "注册失败，请稍后重试")
  }
}
