const cloud = require("wx-server-sdk")
const crypto = require("crypto")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()

const NICKNAMES_COLLECTION = "fc_nicknames"
const SYSTEM_COLLECTION = "fc_system"
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const COUNTER_DOC_ID = "fc_counter"

const BASIC_IDENTITY_TYPE = "basic"
const BASIC_INVITE_STATUS = "none"
const BASIC_BIND_STATUS = "free"
const BASIC_BIND_SOURCE = "basic_fc_id"
const DEFAULT_RULE_VERSION = "basic_fc_id_v1"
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
const FORBIDDEN_INPUT_KEYS = [
  "inviterId",
  "pendingTouchRecordId",
  "bindSource",
  "operatorFcId",
  "storeId",
  "merchantId",
  "current_upline_id",
  "upline_level_1_id"
]

function successResponse(data, message = "基础 FC-ID 创建成功") {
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

function normalizeRuleVersion(value) {
  const ruleVersion = normalizeText(value)
  return ruleVersion || DEFAULT_RULE_VERSION
}

function hasForbiddenIdentityInput(event = {}) {
  return FORBIDDEN_INPUT_KEYS.some(key => {
    const value = event[key]
    return value !== undefined && value !== null && normalizeText(value) !== ""
  })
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
      phoneMasked: "",
      phoneCountryCode: ""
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
        phoneMasked: "",
        phoneCountryCode: ""
      }
    }

    return {
      phoneBindStatus: "bound",
      mobile,
      phoneMasked: maskPhoneNumber(mobile),
      phoneCountryCode: normalizeText(phoneInfo.countryCode)
    }
  } catch (err) {
    console.warn("[registerBasicFcId] phone bind skipped:", err)
    return {
      phoneBindStatus: "failed",
      mobile: "",
      phoneMasked: "",
      phoneCountryCode: ""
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
    console.warn("[registerBasicFcId] read fc_counter failed, fallback to max fc_id:", err)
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
    console.warn("[registerBasicFcId] update fc_counter failed, try set:", updateErr)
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
    console.error("[registerBasicFcId] set fc_counter failed:", setErr)
    return false
  }
}

async function generateFcId(now) {
  for (let index = 0; index < 3; index += 1) {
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

function buildBasicIdentityFields({ openid, fcId, nickname, now, ruleVersion, avatarFields, phoneFields }) {
  const safePhoneFields = phoneFields || {}

  return {
    _openid: openid,
    fc_id: fcId,
    nickname,
    user_type: "user",
    identityType: BASIC_IDENTITY_TYPE,
    inviteStatus: BASIC_INVITE_STATUS,
    bind_status: BASIC_BIND_STATUS,
    bind_source: BASIC_BIND_SOURCE,
    current_upline_id: null,
    upline_level_1_id: "",
    upline_level_2_id: "",
    create_source: BASIC_BIND_SOURCE,
    is_root: false,
    avatar: "letter",
    avatarType: avatarFields.avatarType,
    avatarText: avatarFields.avatarText,
    avatarColor: avatarFields.avatarColor,
    avatarUrl: avatarFields.avatarUrl,
    mobile: safePhoneFields.mobile || "",
    phoneMasked: safePhoneFields.phoneMasked || "",
    phoneBindStatus: safePhoneFields.phoneBindStatus || "skipped",
    phoneCountryCode: safePhoneFields.phoneCountryCode || "",
    rule_version: ruleVersion,
    created_at: now,
    updated_at: now
  }
}

function buildBasicProfileFields(baseFields) {
  return {
    ...baseFields,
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
    region: "",
    email: "",
    coin_balance: 0,
    trust_chips: 0,
    trustChips: 0,
    trust_score: 0,
    trustScore: 0,
    sticker_count: 0,
    content_collected_count: 0,
    following_count: 0,
    follower_count: 0,
    new_user_coin_granted: false,
    new_user_coin_amount: 0,
    new_user_coin_granted_at: null
  }
}

async function rollbackBasicRegistration(state) {
  if (!state) return

  const rollbackTasks = []

  if (state.profileDocId) {
    rollbackTasks.push(
      db.collection(USER_PROFILES_COLLECTION)
        .doc(state.profileDocId)
        .remove()
    )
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
      console.warn("[registerBasicFcId] rollback failed:", result.reason)
    }
  })
}

exports.main = async (event = {}) => {
  const wxContext = cloud.getWXContext()
  const openid = wxContext.OPENID || ""

  if (!openid) {
    return errorResponse("NO_OPENID", "未获取到 openid")
  }

  if (hasForbiddenIdentityInput(event)) {
    return errorResponse("INVALID_BASIC_REGISTER_PAYLOAD", "基础 FC-ID 不能携带邀请、商家或上级绑定参数")
  }

  const nickname = normalizeText(event.nickname)
  const loginPassword = normalizeText(event.loginPassword)
  const phoneCode = normalizeText(event.phoneCode)
  const ruleVersion = normalizeRuleVersion(event.ruleVersion)
  const clientTraceId = normalizeText(event.clientTraceId)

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
    profileDocId: ""
  }

  try {
    const existingUser = await findOne(NICKNAMES_COLLECTION, {
      _openid: openid
    })

    if (existingUser && existingUser.fc_id) {
      return errorResponse("ALREADY_REGISTERED", "当前微信身份已经创建 FC-ID")
    }

    const existingProfile = await findOne(USER_PROFILES_COLLECTION, {
      _openid: openid
    })

    if (existingProfile && existingProfile.fc_id) {
      return errorResponse("ALREADY_REGISTERED", "当前微信身份已经创建 FC-ID")
    }

    const nicknameOwner = await findOne(NICKNAMES_COLLECTION, {
      nickname
    })

    if (nicknameOwner) {
      return errorResponse("NICKNAME_TAKEN", "该代号已被占用")
    }

    const now = new Date()
    let fcId = ""

    for (let index = 0; index < 3; index += 1) {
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

    const openidTakenBeforeWrite = await findOne(NICKNAMES_COLLECTION, {
      _openid: openid
    })
    if (openidTakenBeforeWrite) {
      return errorResponse("ALREADY_REGISTERED", "当前微信身份已经创建 FC-ID")
    }

    const nicknameTakenBeforeWrite = await findOne(NICKNAMES_COLLECTION, {
      nickname
    })
    if (nicknameTakenBeforeWrite) {
      return errorResponse("NICKNAME_TAKEN", "该代号已被占用")
    }

    const passwordFields = buildPasswordFields(loginPassword, now)
    const avatarFields = buildAvatarFields(nickname, fcId)
    const phoneFields = await tryGetPhoneInfo(phoneCode)
    const baseFields = buildBasicIdentityFields({
      openid,
      fcId,
      nickname,
      now,
      ruleVersion,
      avatarFields,
      phoneFields
    })

    const nicknameAddRes = await db.collection(NICKNAMES_COLLECTION).add({
      data: {
        ...baseFields,
        ...passwordFields,
        clientTraceId,
        createTime: now
      }
    })

    rollbackState.nicknameDocId = nicknameAddRes._id || ""

    const profileConflict = await findOne(USER_PROFILES_COLLECTION, {
      _openid: openid
    })
    if (profileConflict) {
      throw Object.assign(new Error("当前微信身份资料已存在，请稍后重试"), {
        code: "PROFILE_CONFLICT"
      })
    }

    const profileAddRes = await db.collection(USER_PROFILES_COLLECTION).add({
      data: buildBasicProfileFields(baseFields)
    })

    rollbackState.profileDocId = profileAddRes._id || ""

    return successResponse({
      fc_id: fcId,
      nickname,
      user_type: "user",
      identityType: BASIC_IDENTITY_TYPE,
      inviteStatus: BASIC_INVITE_STATUS,
      bind_status: BASIC_BIND_STATUS,
      bind_source: BASIC_BIND_SOURCE,
      current_upline_id: null,
      upline_level_1_id: "",
      upline_level_2_id: "",
      create_source: BASIC_BIND_SOURCE,
      is_root: false,
      avatarType: avatarFields.avatarType,
      avatarText: avatarFields.avatarText,
      avatarColor: avatarFields.avatarColor,
      avatarUrl: avatarFields.avatarUrl,
      phoneBindStatus: phoneFields.phoneBindStatus,
      phoneMasked: phoneFields.phoneMasked || "",
      rule_version: ruleVersion
    })
  } catch (err) {
    console.error("[registerBasicFcId] failed:", err)
    await rollbackBasicRegistration(rollbackState)

    if (err && err.code === "FC_ID_CONFLICT") {
      return errorResponse("FC_ID_CONFLICT", "身份编号生成失败，请稍后再试")
    }

    if (err && err.code === "PROFILE_CONFLICT") {
      return errorResponse("PROFILE_CONFLICT", err.message)
    }

    return errorResponse("SERVER_ERROR", err && err.message ? err.message : "基础 FC-ID 创建失败，请稍后重试")
  }
}
