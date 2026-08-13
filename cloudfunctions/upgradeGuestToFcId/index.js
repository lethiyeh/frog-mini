const cloud = require("wx-server-sdk")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()

const GUEST_PROFILE_COLLECTION = "fc_guest_profiles"
const NICKNAMES_COLLECTION = "fc_nicknames"
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const REALNAME_COLLECTION = "fc_realname_verifications"
const OPC_CARD_COLLECTION = "fc_opc_cards"
const SYSTEM_COLLECTION = "fc_system"
const COUNTER_DOC_ID = "fc_counter"
const OPC_CARD_TEMPLATE_CODE = "opc-card-front-v1"
const OPC_CARD_TEMPLATE_PATH = "/images/base/opc-card-front.svg"
let opcCardCollectionReady = false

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

function success(data) {
  return {
    ok: true,
    data
  }
}

function isCloudFileId(value) {
  return /^cloud:\/\//i.test(normalizeText(value))
}

function isCollectionAlreadyExistsError(error) {
  const text = normalizeText(
    (error && error.errCode) ||
      (error && error.code) ||
      (error && error.message) ||
      error
  )
  return /already|exist|DATABASE_COLLECTION_EXIST/i.test(text)
}

async function ensureOpcCardCollection() {
  if (opcCardCollectionReady) return true
  if (typeof db.createCollection !== "function") return false

  try {
    await db.createCollection(OPC_CARD_COLLECTION)
    opcCardCollectionReady = true
    return true
  } catch (error) {
    if (isCollectionAlreadyExistsError(error)) {
      opcCardCollectionReady = true
      return true
    }
    console.warn("[upgradeGuestToFcId] create opc card collection failed:", error)
    return false
  }
}

function buildOpcCardDocId(fcId) {
  return `OPC_CARD_${normalizeText(fcId)}`.replace(/[^0-9a-zA-Z_-]/g, "_")
}

async function ensureOpcCardForProfile({ fcId, guestId, nickname, openid, now }) {
  const safeFcId = normalizeText(fcId)
  if (!safeFcId) return null

  const cardDocId = buildOpcCardDocId(safeFcId)
  const cardData = {
    card_id: safeFcId,
    card_no: safeFcId,
    card_type: "opc_passport",
    card_template: OPC_CARD_TEMPLATE_CODE,
    card_template_path: OPC_CARD_TEMPLATE_PATH,
    owner_subject_type: "personal",
    owner_subject_id: safeFcId,
    fc_id: safeFcId,
    source_guest_id: normalizeText(guestId),
    nickname: normalizeText(nickname),
    operator_openid: normalizeText(openid),
    status: "active",
    updated_at: now
  }

  await ensureOpcCardCollection()

  try {
    const existing = await db.collection(OPC_CARD_COLLECTION).doc(cardDocId).get()
    if (existing && existing.data) {
      await db.collection(OPC_CARD_COLLECTION).doc(cardDocId).update({
        data: cardData
      })
    } else {
      await db.collection(OPC_CARD_COLLECTION).doc(cardDocId).set({
        data: {
          ...cardData,
          display_side: "front",
          created_at: now,
          issued_at: now
        }
      })
    }
  } catch (error) {
    try {
      await db.collection(OPC_CARD_COLLECTION).doc(cardDocId).set({
        data: {
          ...cardData,
          display_side: "front",
          created_at: now,
          issued_at: now
        }
      })
    } catch (setError) {
      console.warn("[upgradeGuestToFcId] opc card issue failed:", safeFcId, setError)
      return null
    }
  }

  return {
    _id: cardDocId,
    ...cardData
  }
}

async function readOpcProfileByFcId(fcId) {
  const safeFcId = normalizeText(fcId)
  if (!safeFcId) return null

  const profile = await findOne(USER_PROFILES_COLLECTION, { fc_id: safeFcId })
  if (!profile) return null

  return {
    _id: profile._id,
    fcId: safeFcId,
    guestId: normalizeText(profile.source_guest_id || profile.guest_id || profile.guestId),
    nickname: normalizeText(profile.nickname || profile.nickName || profile.name),
    openid: normalizeText(profile._openid || profile.openid || profile.operator_openid)
  }
}

function normalizeOpcCard(card = {}) {
  if (!card || typeof card !== "object") return null

  return {
    _id: normalizeText(card._id),
    card_id: normalizeText(card.card_id || card.cardId),
    card_no: normalizeText(card.card_no || card.cardNo),
    card_type: normalizeText(card.card_type || card.cardType),
    card_template: normalizeText(card.card_template || card.cardTemplate),
    card_template_path: normalizeText(card.card_template_path || card.cardTemplatePath),
    owner_subject_type: normalizeText(card.owner_subject_type || card.ownerSubjectType),
    owner_subject_id: normalizeText(card.owner_subject_id || card.ownerSubjectId),
    fc_id: normalizeText(card.fc_id || card.fcId),
    source_guest_id: normalizeText(card.source_guest_id || card.sourceGuestId),
    nickname: normalizeText(card.nickname),
    display_side: normalizeText(card.display_side || card.displaySide) === "back" ? "back" : "front",
    back_image_file_id: normalizeText(card.back_image_file_id || card.backImageFileId),
    back_image_cloud_path: normalizeText(card.back_image_cloud_path || card.backImageCloudPath),
    status: normalizeText(card.status || "active"),
    issued_at: card.issued_at || card.issuedAt || null,
    updated_at: card.updated_at || card.updatedAt || null
  }
}

async function getOpcCard(event = {}, openid = "") {
  const fcId = normalizeText(event.fcId || event.fc_id)
  if (!fcId) return fail("MISSING_FC_ID", "缺少 OPC 身份编号")

  const profile = await readOpcProfileByFcId(fcId)
  if (!profile) return fail("OPC_PROFILE_NOT_FOUND", "OPC 资料不存在")

  const now = db.serverDate()
  await ensureOpcCardForProfile({
    fcId,
    guestId: profile.guestId,
    nickname: profile.nickname,
    openid: openid || profile.openid,
    now
  })

  try {
    const cardDocId = buildOpcCardDocId(fcId)
    const res = await db.collection(OPC_CARD_COLLECTION).doc(cardDocId).get()
    return {
      ok: true,
      card: normalizeOpcCard(res && res.data)
    }
  } catch (error) {
    console.warn("[upgradeGuestToFcId] get opc card failed:", fcId, error)
    return fail("OPC_CARD_NOT_FOUND", "OPC 卡片暂不可用")
  }
}

async function updateOpcCardBack(event = {}, openid = "") {
  const fcId = normalizeText(event.fcId || event.fc_id)
  const backImageFileId = normalizeText(event.backImageFileId || event.back_image_file_id)
  const backImageCloudPath = normalizeText(event.backImageCloudPath || event.back_image_cloud_path)
  if (!fcId) return fail("MISSING_FC_ID", "缺少 OPC 身份编号")
  if (!isCloudFileId(backImageFileId)) return fail("INVALID_BACK_IMAGE", "请先上传卡片背面图片")

  const profile = await readOpcProfileByFcId(fcId)
  if (!profile) return fail("OPC_PROFILE_NOT_FOUND", "OPC 资料不存在")

  const now = db.serverDate()
  await ensureOpcCardForProfile({
    fcId,
    guestId: profile.guestId,
    nickname: profile.nickname,
    openid: openid || profile.openid,
    now
  })

  const cardDocId = buildOpcCardDocId(fcId)
  await db.collection(OPC_CARD_COLLECTION).doc(cardDocId).update({
    data: {
      back_image_file_id: backImageFileId,
      back_image_cloud_path: backImageCloudPath,
      display_side: "back",
      back_image_updated_at: now,
      display_side_updated_at: now,
      updated_at: now
    }
  })

  return {
    ok: true,
    card: {
      _id: cardDocId,
      fc_id: fcId,
      back_image_file_id: backImageFileId,
      back_image_cloud_path: backImageCloudPath,
      display_side: "back"
    }
  }
}

async function updateOpcCardDisplaySide(event = {}, openid = "") {
  const fcId = normalizeText(event.fcId || event.fc_id)
  const displaySide = normalizeText(event.displaySide || event.display_side).toLowerCase()
  const safeSide = displaySide === "back" ? "back" : "front"
  if (!fcId) return fail("MISSING_FC_ID", "缺少 OPC 身份编号")

  const profile = await readOpcProfileByFcId(fcId)
  if (!profile) return fail("OPC_PROFILE_NOT_FOUND", "OPC 资料不存在")

  const now = db.serverDate()
  await ensureOpcCardForProfile({
    fcId,
    guestId: profile.guestId,
    nickname: profile.nickname,
    openid: openid || profile.openid,
    now
  })

  const cardDocId = buildOpcCardDocId(fcId)
  await db.collection(OPC_CARD_COLLECTION).doc(cardDocId).update({
    data: {
      display_side: safeSide,
      display_side_updated_at: now,
      updated_at: now
    }
  })

  return {
    ok: true,
    card: {
      _id: cardDocId,
      fc_id: fcId,
      display_side: safeSide
    }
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

function pickLatest(list = []) {
  return list.slice().sort((a, b) => {
    const aTime = new Date(a.updated_at || a.created_at || 0).getTime()
    const bTime = new Date(b.updated_at || b.created_at || 0).getTime()
    return bTime - aTime
  })[0] || null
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
      if (current > maxId) maxId = current
    })

    hasMore = list.length >= limit
    skip += limit
  }

  return maxId
}

async function getCurrentCounterValue() {
  try {
    const res = await db.collection(SYSTEM_COLLECTION).doc(COUNTER_DOC_ID).get()
    const currentId = Number(res && res.data && res.data.current_id)
    if (Number.isFinite(currentId) && currentId > 0) return currentId
  } catch (error) {
    console.warn("[upgradeGuestToFcId] read counter failed, fallback to max:", error)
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
  } catch (error) {
    console.warn("[upgradeGuestToFcId] update counter failed, try set:", error)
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
  } catch (error) {
    console.error("[upgradeGuestToFcId] set counter failed:", error)
    return false
  }
}

async function generateFcId(now) {
  for (let index = 0; index < 3; index += 1) {
    const currentId = await getCurrentCounterValue()
    const nextId = currentId + 1
    const fcId = buildFcId(nextId)
    const existed = await findOne(NICKNAMES_COLLECTION, { fc_id: fcId })
    await syncCounterSafely(nextId, now)

    if (!existed) return fcId
  }

  return ""
}

async function getAccountSecurityRecord(guestId) {
  const res = await db.collection(REALNAME_COLLECTION)
    .where({
      guest_id: guestId,
      is_active: true,
      verify_status: "approved"
    })
    .limit(20)
    .get()

  return pickLatest(Array.isArray(res.data) ? res.data : [])
}

function isAccountSecurityCompleted(record = {}) {
  return !!(
    record &&
    record.account_security_completed === true &&
    normalizeText(record.realname) &&
    (
      normalizeText(record.id_number_raw) ||
      normalizeText(record.id_number_hash) ||
      normalizeText(record.id_number_masked)
    ) &&
    (
      normalizeText(record.mobile) ||
      normalizeText(record.phone) ||
      normalizeText(record.mobile_hash) ||
      normalizeText(record.phone_hash)
    )
  )
}

function validatePayload(event = {}) {
  const opcIntro = normalizeText(event.opcIntro || event.opc_intro)

  if (opcIntro.length > 60) return { error: "OPC 简介最多 60 字" }

  return {
    value: {
      opcIntro
    }
  }
}

function buildProfileData({ openid, guestId, fcId, nickname, realnameRecord, opcIntro, now }) {
  return {
    _openid: openid,
    source_guest_id: guestId,
    guest_id: guestId,
    fc_id: fcId,
    nickname,
    user_type: "user",
    identityType: "personal",
    identity_stage: "opc",
    opc_enabled: true,
    has_opc_passport: true,
    opc_role: "轻创业小白",
    profile_role: "轻创业小白",
    opc_intro: opcIntro,
    profile_intro: opcIntro,
    account_security_completed: true,
    realname: normalizeText(realnameRecord.realname),
    realname_verified: true,
    verify_status: "approved",
    trust_score: 100,
    trustScore: 100,
    trust_value: 100,
    trustValue: 100,
    balance: 0,
    frozen_amount: 0,
    coin_balance: 0,
    sticker_count: 0,
    content_collected_count: 0,
    following_count: 0,
    follower_count: 0,
    updated_at: now
  }
}

exports.main = async (event = {}) => {
  const wxContext = cloud.getWXContext()
  const openid = normalizeText(wxContext.OPENID)
  const action = normalizeText(event.action).toLowerCase()

  if (action === "getopccard") return getOpcCard(event, openid)
  if (action === "updateopccardback") return updateOpcCardBack(event, openid)
  if (action === "updateopccarddisplayside") return updateOpcCardDisplaySide(event, openid)

  const guestId = normalizeText(event.guest_id || event.guestId)

  if (!guestId) return fail("MISSING_GUEST_ID", "缺少当前普通用户编号")

  try {
    const guestProfile = await findOne(GUEST_PROFILE_COLLECTION, { guest_id: guestId })
    if (!guestProfile) return fail("GUEST_NOT_FOUND", "当前普通用户资料不存在")
    if (normalizeText(guestProfile.linked_fc_id)) return fail("ALREADY_HAS_OPC", "你已经领取过 OPC 通行证")

    const nicknameRecord = await findOne(NICKNAMES_COLLECTION, { guest_id: guestId })
    if (!nicknameRecord) return fail("NICKNAME_NOT_FOUND", "当前普通用户昵称资料不存在")
    if (normalizeText(nicknameRecord.fc_id || nicknameRecord.linked_fc_id)) {
      return fail("ALREADY_HAS_OPC", "你已经领取过 OPC 通行证")
    }

    const nickname = normalizeText(nicknameRecord.nickname || guestProfile.nickname)
    if (!nickname) return fail("NICKNAME_NOT_FOUND", "当前普通用户昵称资料不存在")

    const realnameRecord = await getAccountSecurityRecord(guestId)
    if (!isAccountSecurityCompleted(realnameRecord)) {
      return fail("ACCOUNT_SECURITY_REQUIRED", "请先完成账号与安全，才能领取 OPC 通行证。")
    }

    const payload = validatePayload(event)
    if (payload.error) return fail("INVALID_OPC_PROFILE", payload.error)

    const now = new Date()
    const fcId = await generateFcId(now)
    if (!fcId) return fail("FC_ID_CONFLICT", "身份编号生成失败，请稍后再试")

    const fcIdTaken = await findOne(NICKNAMES_COLLECTION, { fc_id: fcId })
    if (fcIdTaken) return fail("FC_ID_CONFLICT", "身份编号生成失败，请稍后再试")

    const passportData = {
      fc_id: fcId,
      linked_fc_id: fcId,
      identity_stage: "opc",
      identityType: "personal",
      user_type: "user",
      opc_enabled: true,
      has_opc_passport: true,
      opc_role: "轻创业小白",
      profile_role: "轻创业小白",
      opc_intro: payload.value.opcIntro,
      profile_intro: payload.value.opcIntro,
      account_security_completed: true,
      trust_score: 100,
      trustScore: 100,
      trust_value: 100,
      trustValue: 100,
      updated_at: now
    }

    await db.collection(NICKNAMES_COLLECTION).doc(nicknameRecord._id).update({
      data: passportData
    })

    await db.collection(GUEST_PROFILE_COLLECTION).doc(guestProfile._id).update({
      data: {
        linked_fc_id: fcId,
        linked_at: now,
        opc_intro: payload.value.opcIntro,
        updated_at: now
      }
    })

    await db.collection(REALNAME_COLLECTION).doc(realnameRecord._id).update({
      data: {
        fc_id: fcId,
        guest_id: "",
        account_type: "fc",
        account_id: fcId,
        updated_at: now
      }
    })

    const existingProfile = await findOne(USER_PROFILES_COLLECTION, { fc_id: fcId })
    const profileData = buildProfileData({
      openid: openid || normalizeText(guestProfile.openid),
      guestId,
      fcId,
      nickname,
      realnameRecord,
      opcIntro: payload.value.opcIntro,
      now
    })

    if (existingProfile && existingProfile._id) {
      await db.collection(USER_PROFILES_COLLECTION).doc(existingProfile._id).update({
        data: profileData
      })
    } else {
      await db.collection(USER_PROFILES_COLLECTION).add({
        data: Object.assign({}, profileData, {
          created_at: now
        })
      })
    }

    const opcCard = await ensureOpcCardForProfile({
      fcId,
      guestId,
      nickname,
      openid,
      now
    })

    return success({
      fc_id: fcId,
      nickname,
      joinDate: `${now.getFullYear()}.${String(now.getMonth() + 1).padStart(2, "0")}`,
      opc_role: "轻创业小白",
      opc_intro: payload.value.opcIntro,
      opcCard
    })
  } catch (error) {
    console.error("[upgradeGuestToFcId] failed:", error)
    return fail("SERVER_ERROR", "领取 OPC 通行证失败，请稍后重试")
  }
}
