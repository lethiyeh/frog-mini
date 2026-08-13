const cloud = require("wx-server-sdk")
const crypto = require("crypto")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const _ = db.command

const NICKNAMES_COLLECTION = "fc_nicknames"
const TOUCH_LOGS_COLLECTION = "fc_touch_logs"
const SYSTEM_COLLECTION = "fc_system"
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const RELATION_BINDINGS_COLLECTION = "fc_relation_bindings"
const COUNTER_DOC_ID = "fc_counter"

const PUBLIC_LAUNCH_START_AT = new Date("2027-01-01T00:00:00+08:00").getTime()
const SYSTEM_STAGE = Date.now() >= PUBLIC_LAUNCH_START_AT ? "public_launch" : "internal_test"
const DEFAULT_BIND_SOURCE = "share_entry"
const BIND_VALID_DAYS = {
  user: 30,
  merchant: 90
}
const MERCHANT_INVITE_USER_SOURCE = "merchant_invite_user"
const MERCHANT_SHARE_SOURCES = [
  MERCHANT_INVITE_USER_SOURCE,
  "merchant_goods_share",
  "merchant_store_share",
  "merchant_activity_share"
]
const PASSWORD_ITERATIONS = 120000
const PASSWORD_KEY_LENGTH = 32
const PASSWORD_DIGEST = "sha256"
const AVATAR_COLORS = [
  "#1FAD83",
  "#E95A4F",
  "#E9A23B",
  "#D7B53A",
  "#3E82D8",
  "#E978A7",
  "#6E5AA6",
  "#3F8F6B"
]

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

function getFirstVisibleChar(value) {
  const chars = Array.from(normalizeText(value))
  return chars[0] || ""
}

function hashText(value) {
  const text = normalizeText(value)
  let hash = 0

  for (let index = 0; index < text.length; index += 1) {
    hash = ((hash << 5) - hash) + text.charCodeAt(index)
    hash |= 0
  }

  return Math.abs(hash)
}

function buildAvatarFields(nickname, fcId) {
  const safeNickname = normalizeText(nickname)
  const safeFcId = normalizeText(fcId)
  const nicknameChar = getFirstVisibleChar(safeNickname)
  const fcTail = safeFcId ? safeFcId.replace(/^FC-/i, "").slice(-2) : ""
  const avatarText = nicknameChar || fcTail || "F"
  const colorSeed = safeNickname || safeFcId || avatarText

  return {
    avatarType: "letter",
    avatarText: avatarText.length === 1 ? avatarText.toUpperCase() : avatarText,
    avatarColor: AVATAR_COLORS[hashText(colorSeed) % AVATAR_COLORS.length] || "#1FAD83",
    avatarUrl: ""
  }
}

function maskPhoneNumber(phoneNumber) {
  const safePhone = normalizeText(phoneNumber)
  if (safePhone.length < 7) return ""
  return `${safePhone.slice(0, 3)}****${safePhone.slice(-4)}`
}

async function tryGetPhoneInfo(phoneCode) {
  const code = normalizeText(phoneCode)
  if (!code) {
    return {
      phoneBindStatus: "skipped",
      mobile: "",
      phoneMasked: ""
    }
  }

  try {
    const res = await cloud.openapi.phonenumber.getPhoneNumber({
      code
    })
    const phoneInfo = (res && res.phoneInfo) || {}
    const mobile = normalizeText(phoneInfo.purePhoneNumber || phoneInfo.phoneNumber)

    if (!mobile) {
      return {
        phoneBindStatus: "failed",
        mobile: "",
        phoneMasked: ""
      }
    }

    return {
      phoneBindStatus: "bound",
      mobile,
      phoneMasked: maskPhoneNumber(mobile),
      phoneCountryCode: normalizeText(phoneInfo.countryCode)
    }
  } catch (err) {
    console.warn("[registerByInvite] phone bind skipped:", err)
    return {
      phoneBindStatus: "failed",
      mobile: "",
      phoneMasked: ""
    }
  }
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

function validateLoginPassword(password) {
  if (!password) return "请设置登录密码"
  if (/\s/.test(password)) return "登录密码不能包含空格"
  if (password.length < 6) return "登录密码至少6位"
  if (password.length > 24) return "登录密码最多24位"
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

function addDays(now, days) {
  const startTime = now instanceof Date ? now.getTime() : new Date(now).getTime()
  if (!Number.isFinite(startTime)) return null
  return new Date(startTime + days * 24 * 60 * 60 * 1000)
}

function isFutureTime(value, now) {
  if (!value) return false

  let time = 0
  if (value instanceof Date) {
    time = value.getTime()
  } else if (value && typeof value.getTime === "function") {
    time = value.getTime()
  } else if (value && typeof value.seconds === "number") {
    time = value.seconds * 1000
  } else if (value && typeof value._seconds === "number") {
    time = value._seconds * 1000
  } else {
    time = new Date(value).getTime()
  }

  const nowTime = now instanceof Date ? now.getTime() : new Date(now).getTime()
  return Number.isFinite(time) && Number.isFinite(nowTime) && time > nowTime
}

function isMerchantInviteUserTouch(touchRecord) {
  return MERCHANT_SHARE_SOURCES.indexOf(normalizeText(touchRecord && touchRecord.source_type)) !== -1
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

function buildMerchantInviteUserSourceFields({ bindSource }) {
  const safeBindSource = normalizeText(bindSource) || MERCHANT_INVITE_USER_SOURCE

  // operatorFcId only records the actual operator. Merchant-side revenue ownership
  // must be resolved from fc_relation_bindings / store/entity rules, not personal upline fields.
  return {
    current_upline_id: null,
    upline_level_1_id: "",
    upline_level_2_id: "",
    bind_status: "free",
    bind_time: null,
    bind_start_time: null,
    bind_expire_time: null,
    bind_source: safeBindSource,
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

function buildBaseProfileData({ openid, fcId, nickname, inviterUser, inviterId, now, coinBalance, giftAmount, giftGranted, bindSource, bindingFields, avatarFields, phoneFields }) {
  const safePhoneFields = phoneFields || {}

  return {
    _openid: openid,
    fc_id: fcId,
    nickname,
    user_type: "user",
    avatar: "letter",
    avatarType: avatarFields.avatarType,
    avatarText: avatarFields.avatarText,
    avatarColor: avatarFields.avatarColor,
    avatarUrl: avatarFields.avatarUrl,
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
    mobile: safePhoneFields.mobile || "",
    phoneMasked: safePhoneFields.phoneMasked || "",
    phoneBindStatus: safePhoneFields.phoneBindStatus || "skipped",
    phoneCountryCode: safePhoneFields.phoneCountryCode || "",
    region: "",
    email: "",
    updated_at: now,
    coin_balance: coinBalance,
    trust_chips: 0,
    trustChips: 0,
    trust_score: 0,
    trustScore: 0,
    new_user_coin_granted: giftGranted,
    new_user_coin_amount: giftGranted ? giftAmount : 0,
    new_user_coin_granted_at: giftGranted ? now : null
  }
}

function mergePhoneFields(phoneFields = {}, existingProfile = null) {
  if (phoneFields.phoneBindStatus === "bound") {
    return phoneFields
  }

  return {
    mobile: normalizeText(existingProfile && existingProfile.mobile),
    phoneMasked: normalizeText(existingProfile && (existingProfile.phoneMasked || existingProfile.phone_masked)),
    phoneBindStatus: normalizeText(phoneFields.phoneBindStatus) || "skipped",
    phoneCountryCode: normalizeText(existingProfile && (existingProfile.phoneCountryCode || existingProfile.phone_country_code))
  }
}

async function createUserProfileForInvite({ openid, fcId, nickname, inviterUser, inviterId, bindSource, bindingFields, avatarFields, phoneFields, now, rollbackState }) {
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
          bindingFields,
          avatarFields,
          phoneFields: mergePhoneFields(phoneFields, existingProfile)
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
        bindingFields,
        avatarFields,
        phoneFields: mergePhoneFields(phoneFields)
      }),
      sticker_count: 0,
      content_collected_count: 0,
      following_count: 0,
      follower_count: 0,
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

  if (state.relationDocId) {
    if (state.relationCreated) {
      rollbackTasks.push(
        db.collection(RELATION_BINDINGS_COLLECTION)
          .doc(state.relationDocId)
          .remove()
      )
    } else if (state.relationBefore) {
      rollbackTasks.push(
        db.collection(RELATION_BINDINGS_COLLECTION)
          .doc(state.relationDocId)
          .update({
            data: omitInternalId(state.relationBefore)
          })
      )
    }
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

  const sourceType = normalizeText(touchRecord.source_type)
  if (sourceType !== "invite_entry" && MERCHANT_SHARE_SOURCES.indexOf(sourceType) === -1) {
    return {
      valid: false,
      code: "INVALID_INVITE",
      message: "邀请入口类型无效"
    }
  }

  if (MERCHANT_SHARE_SOURCES.indexOf(sourceType) !== -1) {
    const sourceScene = normalizeText(touchRecord.source_scene)
    if (
      normalizeText(touchRecord.invite_owner_type) !== "store" ||
      !normalizeText(touchRecord.invite_owner_id) ||
      normalizeText(touchRecord.operator_fc_id) !== inviterId ||
      MERCHANT_SHARE_SOURCES.indexOf(sourceScene) === -1 ||
      sourceScene !== sourceType
    ) {
      return {
        valid: false,
        code: "INVALID_INVITE",
        message: "商家关系入口信息无效"
      }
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

async function findActiveMerchantInviteUserBinding(touchRecord, targetFcId) {
  const inviteOwnerType = normalizeText(touchRecord.invite_owner_type)
  const inviteOwnerId = normalizeText(touchRecord.invite_owner_id)
  const safeTargetFcId = normalizeText(targetFcId)

  if (!inviteOwnerType || !inviteOwnerId || !safeTargetFcId) return null

  const res = await db.collection(RELATION_BINDINGS_COLLECTION)
    .where({
      bindType: MERCHANT_INVITE_USER_SOURCE,
      inviteOwnerType,
      inviteOwnerId,
      targetFcId: safeTargetFcId,
      bindStatus: "active"
    })
    .limit(10)
    .get()

  const list = Array.isArray(res.data) ? res.data : []
  return list[0] || null
}

async function upsertMerchantInviteUserBinding({ touchRecord, targetFcId, now, rollbackState }) {
  if (!isMerchantInviteUserTouch(touchRecord)) return null

  const inviteOwnerType = normalizeText(touchRecord.invite_owner_type)
  const inviteOwnerId = normalizeText(touchRecord.invite_owner_id)
  const operatorFcId = normalizeText(touchRecord.operator_fc_id)
  const safeTargetFcId = normalizeText(targetFcId)
  const sourcePath = normalizeText(touchRecord.source_path)
  const sourceScene = normalizeText(touchRecord.source_scene) || MERCHANT_INVITE_USER_SOURCE
  const bindExpiresAt = SYSTEM_STAGE === "internal_test" ? null : addDays(now, BIND_VALID_DAYS.merchant)
  const existing = await findActiveMerchantInviteUserBinding(touchRecord, safeTargetFcId)

  if (existing && existing._id) {
    rollbackState.relationDocId = existing._id || ""
    rollbackState.relationCreated = false
    rollbackState.relationBefore = existing

    const stillActive = SYSTEM_STAGE === "internal_test" ||
      isFutureTime(existing.bindExpiresAt || existing.bind_expires_at, now)
    const updateData = stillActive
      ? {
        lastTouchedAt: now,
        touchCount: normalizeNumber(existing.touchCount || existing.touch_count, 0) + 1,
        updatedAt: now
      }
      : {
        bindStartedAt: now,
        bindExpiresAt,
        lastTouchedAt: now,
        touchCount: normalizeNumber(existing.touchCount || existing.touch_count, 0) + 1,
        sourceScene,
        sourcePath,
        sourceTouchRecordId: normalizeText(touchRecord._id),
        updatedAt: now
      }

    await db.collection(RELATION_BINDINGS_COLLECTION)
      .doc(existing._id)
      .update({
        data: updateData
      })

    return existing._id
  }

  const addRes = await db.collection(RELATION_BINDINGS_COLLECTION).add({
    data: {
      bindType: MERCHANT_INVITE_USER_SOURCE,
      inviteOwnerType,
      inviteOwnerId,
      storeId: normalizeText(touchRecord.store_id) || inviteOwnerId,
      merchantId: normalizeText(touchRecord.merchant_id) || inviteOwnerId,
      operatorFcId,
      targetFcId: safeTargetFcId,
      bindStatus: "active",
      bindStartedAt: now,
      bindExpiresAt,
      sourceScene,
      sourcePath,
      sourceTouchRecordId: normalizeText(touchRecord._id),
      lastTouchedAt: now,
      touchCount: 1,
      createdAt: now,
      updatedAt: now
    }
  })

  rollbackState.relationDocId = addRes._id || ""
  rollbackState.relationCreated = true
  rollbackState.relationBefore = null
  return addRes._id || ""
}

exports.main = async (event = {}) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID || ""

  if (!openid) {
    return errorResponse("NO_OPENID", "未获取到 openid")
  }

  const nickname = normalizeText(event.nickname)
  const loginPassword = normalizeText(event.loginPassword)
  const inviterId = normalizeText(event.inviterId)
  const bindSource = normalizeText(event.bindSource) || DEFAULT_BIND_SOURCE
  const visitorTraceId = normalizeText(event.visitorTraceId)
  const pendingTouchRecordId = normalizeText(event.pendingTouchRecordId)
  const phoneCode = normalizeText(event.phoneCode)

  if (!inviterId) {
    return errorResponse("INVALID_INVITE", "缺少邀请人 FC-ID")
  }

  const nicknameError = validateNickname(nickname)
  if (nicknameError) {
    return errorResponse("INVALID_NICKNAME", nicknameError)
  }

  const passwordError = validateLoginPassword(loginPassword)
  if (passwordError) {
    return errorResponse("INVALID_PASSWORD", passwordError)
  }

  const rollbackState = {
    nicknameDocId: "",
    profileDocId: "",
    profileCreated: false,
    profileBefore: null,
    touchUpdated: false,
    touchRecordBefore: null,
    pendingTouchRecordId,
    relationDocId: "",
    relationCreated: false,
    relationBefore: null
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

    const isMerchantInviteUser = isMerchantInviteUserTouch(touchCheck.touchRecord)
    const bindingFields = isMerchantInviteUser
      ? buildMerchantInviteUserSourceFields({
        bindSource
      })
      : buildBindingFields({
        inviterUser,
        inviterId,
        now,
        bindSource
      })
    const passwordFields = buildPasswordFields(loginPassword, now)
    const avatarFields = buildAvatarFields(nickname, fcId)
    const phoneFields = await tryGetPhoneInfo(phoneCode)

    const nicknameAddRes = await db.collection(NICKNAMES_COLLECTION).add({
      data: {
        _openid: openid,
        fc_id: fcId,
        nickname,
        user_type: "user",
        avatar: "letter",
        avatarType: avatarFields.avatarType,
        avatarText: avatarFields.avatarText,
        avatarColor: avatarFields.avatarColor,
        avatarUrl: avatarFields.avatarUrl,
        is_root: false,
        inviter_mid: isMerchantInviteUser ? "" : (inviterUser ? inviterUser._id || "" : ""),
        ...bindingFields,
        ...passwordFields,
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
      inviterUser: isMerchantInviteUser ? null : inviterUser,
      inviterId,
      bindSource,
      bindingFields,
      avatarFields,
      phoneFields,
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
        bound_avatar_letter: avatarFields.avatarText || "F",
        bound_at: now,
        bind_time: now,
        last_touch_at: now,
        updated_at: now
      }
    })

    rollbackState.touchUpdated = true

    await upsertMerchantInviteUserBinding({
      touchRecord: Object.assign({}, touchCheck.touchRecord || {}, {
        _id: pendingTouchRecordId
      }),
      targetFcId: fcId,
      now,
      rollbackState
    })

    return successResponse({
      fc_id: fcId,
      nickname,
      user_type: "user",
      is_root: false,
      current_upline_id: bindingFields.current_upline_id,
      upline_level_1_id: bindingFields.upline_level_1_id,
      upline_level_2_id: bindingFields.upline_level_2_id,
      system_stage: SYSTEM_STAGE,
      avatarType: avatarFields.avatarType,
      avatarText: avatarFields.avatarText,
      avatarColor: avatarFields.avatarColor,
      avatarUrl: avatarFields.avatarUrl,
      phoneBindStatus: phoneFields.phoneBindStatus,
      phoneMasked: phoneFields.phoneMasked || ""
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
