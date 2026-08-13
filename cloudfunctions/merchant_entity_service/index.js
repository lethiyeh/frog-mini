const cloud = require("wx-server-sdk")
const crypto = require("crypto")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const ENTITY_COLLECTION = "fc_merchant_entities"
const ENTITY_CREDENTIAL_COLLECTION = "fc_merchant_entity_credentials"
const OPERATOR_COLLECTION = "fc_entity_operators"
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const NICKNAMES_COLLECTION = "fc_nicknames"
const PARTNER_CARD_COLLECTION = "fc_partner_cards"
const SYSTEM_COLLECTION = "fc_system"
const AUTH_ATTEMPT_COLLECTION = "fc_auth_attempts"
const COUNTER_DOC_ID = "ent_counter"
const PARTNER_CARD_TEMPLATE_CODE = "partner-card-front-v1"
const PARTNER_CARD_TEMPLATE_PATH = "/images/base/partner-card-front.svg"
const VALID_ROLES = ["legal_person", "owner", "admin", "operator"]
const VALID_SUBJECT_TYPES = ["company", "individual_business", "other"]
const PASSWORD_ITERATIONS = 120000
const PASSWORD_KEY_LENGTH = 32
const PASSWORD_DIGEST = "sha256"
const LEGAL_AUTH_MAX_FAILURES = 5
const LEGAL_AUTH_WINDOW_MS = 15 * 60 * 1000
const ENTERPRISE_LOGIN_MAX_FAILURES = 5
const ENTERPRISE_LOGIN_WINDOW_MS = 15 * 60 * 1000
const AUTO_APPROVE_PARTNER_FOR_TEST = true
const DEFAULT_PARTNER_INTRO_TITLE = "关于我们"
const PARTNER_INTRO_TITLE_MAX_LENGTH = 20
const PARTNER_INTRO_CONTENT_MAX_LENGTH = 500
let partnerCardCollectionReady = false

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeInlineText(value) {
  return normalizeText(value).replace(/\s+/g, " ")
}

function hashSensitiveValue(value) {
  return crypto.createHash("sha256").update(normalizeText(value).toUpperCase()).digest("hex")
}

function maskIdentityNumber(value) {
  const text = normalizeText(value).toUpperCase()
  if (text.length < 8) return ""
  return `${text.slice(0, 4)}**********${text.slice(-4)}`
}

function maskPhoneNumber(value) {
  const text = normalizeText(value)
  if (!/^1\d{10}$/.test(text)) return ""
  return `${text.slice(0, 3)}****${text.slice(-4)}`
}

function getFcIdVariants(value) {
  const raw = normalizeText(value).toUpperCase()
  if (!raw) return []

  const map = {}
  const add = item => {
    const text = normalizeText(item).toUpperCase()
    if (text) map[text] = true
  }
  const compact = raw.replace(/[^A-Z0-9]/g, "")

  add(raw)
  if (/^FC\d+$/.test(compact)) {
    const numberText = compact.slice(2)
    add(`FC-${numberText}`)
    add(`FC-${numberText.padStart(6, "0")}`)
    add(`FC${numberText}`)
    add(`FC${numberText.padStart(6, "0")}`)
  }

  return Object.keys(map)
}

async function findCurrentNicknameRecord(nickname, fcId, guestId, openid) {
  const record = await findOne(NICKNAMES_COLLECTION, { nickname: normalizeText(nickname) })
  if (!record) return null
  const fcVariants = getFcIdVariants(fcId)
  if (fcVariants.length) return fcVariants.indexOf(normalizeText(record.fc_id).toUpperCase()) !== -1 ? record : null
  if (normalizeText(guestId)) return normalizeText(record.guest_id) === normalizeText(guestId) ? record : null
  return normalizeText(record._openid) && normalizeText(record._openid) === normalizeText(openid) ? record : null
}

function fail(code, message) {
  return {
    ok: false,
    code,
    message
  }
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

async function ensurePartnerCardCollection() {
  if (partnerCardCollectionReady) return true
  if (typeof db.createCollection !== "function") return false

  try {
    await db.createCollection(PARTNER_CARD_COLLECTION)
    partnerCardCollectionReady = true
    return true
  } catch (error) {
    if (isCollectionAlreadyExistsError(error)) {
      partnerCardCollectionReady = true
      return true
    }
    console.warn("[merchant_entity_service] create partner card collection failed:", error)
    return false
  }
}

function validateLoginPassword(password) {
  if (!password) return "请设置企业登录密码"
  if (password.length < 6 || password.length > 24) return "企业密码需为6-24位"
  if (/\s/.test(password)) return "企业密码不能包含空格"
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
    password_updated_at: now,
    created_at: now,
    updated_at: now
  }
}

function buildPasswordUpdateFields(password, now) {
  const fields = buildPasswordFields(password, now)
  delete fields.created_at
  return fields
}

function verifyPassword(password, credential = {}) {
  const salt = normalizeText(credential.password_salt)
  const savedHash = normalizeText(credential.password_hash)
  const iterations = Number(credential.password_iterations) || PASSWORD_ITERATIONS

  if (!password || !salt || !savedHash) return false

  try {
    const currentHash = crypto.pbkdf2Sync(
      password,
      salt,
      iterations,
      PASSWORD_KEY_LENGTH,
      PASSWORD_DIGEST
    ).toString("hex")
    const saved = Buffer.from(savedHash, "hex")
    const current = Buffer.from(currentHash, "hex")

    if (saved.length !== current.length) return false
    return crypto.timingSafeEqual(saved, current)
  } catch (error) {
    console.error("[merchant_entity_service] password verify failed:", error)
    return false
  }
}

function validateLegalAuthorizationPassword(password) {
  if (!password) return "请输入法人授权密码"
  if (password.length < 6 || password.length > 24) return "法人授权密码需为6-24位"
  if (/\s/.test(password)) return "法人授权密码不能包含空格"
  return ""
}

function buildLegalAuthorizationPasswordFields(password, now) {
  const salt = crypto.randomBytes(16).toString("hex")
  const hash = crypto.pbkdf2Sync(password, salt, PASSWORD_ITERATIONS, PASSWORD_KEY_LENGTH, PASSWORD_DIGEST).toString("hex")
  return {
    legal_authorization_password_hash: hash,
    legal_authorization_password_salt: salt,
    legal_authorization_password_algo: `pbkdf2-${PASSWORD_DIGEST}`,
    legal_authorization_password_iterations: PASSWORD_ITERATIONS,
    legal_authorization_password_set: true,
    legal_authorization_password_updated_at: now,
    updated_at: now
  }
}

function verifyLegalAuthorizationPassword(password, credential = {}) {
  const salt = normalizeText(credential.legal_authorization_password_salt)
  const savedHash = normalizeText(credential.legal_authorization_password_hash)
  const iterations = Number(credential.legal_authorization_password_iterations) || PASSWORD_ITERATIONS
  if (!password || !salt || !savedHash) return false
  try {
    const hash = crypto.pbkdf2Sync(password, salt, iterations, PASSWORD_KEY_LENGTH, PASSWORD_DIGEST).toString("hex")
    const saved = Buffer.from(savedHash, "hex")
    const current = Buffer.from(hash, "hex")
    return saved.length === current.length && crypto.timingSafeEqual(saved, current)
  } catch (error) {
    return false
  }
}

function buildLegalAuthAttemptDocId(entId, openid) {
  const digest = crypto.createHash("sha256").update(`${normalizeText(entId)}:${normalizeText(openid)}`).digest("hex")
  return `entity_legal_${digest}`
}

async function assertLegalAuthorizationPassword(entId, openid, password, credential) {
  const docId = buildLegalAuthAttemptDocId(entId, openid)
  const nowMs = Date.now()
  let attempt = null
  try {
    const result = await db.collection(AUTH_ATTEMPT_COLLECTION).doc(docId).get()
    attempt = result && result.data
  } catch (error) {
    attempt = null
  }
  if (Number(attempt && attempt.locked_until_ms) > nowMs) {
    return fail("LEGAL_AUTH_LOCKED", "法人授权密码错误次数过多，请15分钟后再试")
  }
  if (!password && Number(attempt && attempt.authorized_until_ms) > nowMs) return null
  if (!password) return fail("LEGAL_AUTH_REQUIRED", "请先进入法人／经营者信息完成授权验证")
  if (verifyLegalAuthorizationPassword(password, credential)) {
    await db.collection(AUTH_ATTEMPT_COLLECTION).doc(docId).set({ data: {
      scope: "entity_legal_authorization", ent_id: entId, failure_count: 0,
      locked_until_ms: 0, authorized_until_ms: nowMs + 10 * 60 * 1000,
      cleared_at: db.serverDate(), updated_at: db.serverDate()
    }})
    return null
  }
  const windowStart = Number(attempt && attempt.window_started_at_ms)
  const inWindow = !!windowStart && nowMs - windowStart < LEGAL_AUTH_WINDOW_MS
  const failureCount = (inWindow ? Number(attempt && attempt.failure_count) : 0) + 1
  const lockedUntil = failureCount >= LEGAL_AUTH_MAX_FAILURES ? nowMs + LEGAL_AUTH_WINDOW_MS : 0
  await db.collection(AUTH_ATTEMPT_COLLECTION).doc(docId).set({ data: {
    scope: "entity_legal_authorization", ent_id: entId, failure_count: failureCount,
    window_started_at_ms: inWindow ? windowStart : nowMs, locked_until_ms: lockedUntil,
    last_failed_at: db.serverDate(), updated_at: db.serverDate()
  }})
  return fail(lockedUntil ? "LEGAL_AUTH_LOCKED" : "LEGAL_AUTH_FAILED", lockedUntil ? "法人授权密码错误次数过多，请15分钟后再试" : "法人授权密码错误")
}

function buildEntId(num) {
  return "ENT-" + String(Number(num) || 0).padStart(6, "0")
}

function parseEntIdNumber(entId) {
  const match = normalizeText(entId).match(/^ENT-(\d+)$/i)
  return match ? Number(match[1]) || 0 : 0
}

async function findOne(collection, query) {
  const result = await db.collection(collection)
    .where(query)
    .limit(1)
    .get()

  const list = Array.isArray(result.data) ? result.data : []
  return list[0] || null
}

async function findCurrentProfile(openid, event = {}) {
  const eventFcId = normalizeText(event.fcId || event.fc_id)
  const eventGuestId = normalizeText(event.guestId || event.guest_id)

  if (eventGuestId) {
    const profile = await findOne(USER_PROFILES_COLLECTION, {
      guest_id: eventGuestId
    })
    const profileOpenid = normalizeText(profile && (profile._openid || profile.openid))
    if (profile && profileOpenid && profileOpenid === openid) return profile
    return null
  }

  if (eventFcId) {
    const profile = await findOne(USER_PROFILES_COLLECTION, {
      fc_id: eventFcId
    })
    const profileOpenid = normalizeText(profile && (profile._openid || profile.openid))
    if (profile && profileOpenid && profileOpenid === openid) return profile
    return null
  }

  return await findOne(USER_PROFILES_COLLECTION, {
    _openid: openid
  })
}

function buildEnterpriseLoginAttemptDocId(unifiedSocialCreditCode, openid) {
  const digest = crypto.createHash("sha256")
    .update(`${normalizeText(unifiedSocialCreditCode).toUpperCase()}:${normalizeText(openid)}`)
    .digest("hex")
  return `entity_login_${digest}`
}

async function readEnterpriseLoginAttempt(unifiedSocialCreditCode, openid) {
  const docId = buildEnterpriseLoginAttemptDocId(unifiedSocialCreditCode, openid)
  try {
    const result = await db.collection(AUTH_ATTEMPT_COLLECTION).doc(docId).get()
    return { docId, data: result && result.data ? result.data : null }
  } catch (error) {
    return { docId, data: null }
  }
}

async function recordEnterpriseLoginFailure(unifiedSocialCreditCode, openid, attemptState) {
  const nowMs = Date.now()
  const attempt = attemptState && attemptState.data
  const windowStart = Number(attempt && attempt.window_started_at_ms)
  const inWindow = !!windowStart && nowMs - windowStart < ENTERPRISE_LOGIN_WINDOW_MS
  const failureCount = (inWindow ? Number(attempt && attempt.failure_count) : 0) + 1
  const lockedUntil = failureCount >= ENTERPRISE_LOGIN_MAX_FAILURES
    ? nowMs + ENTERPRISE_LOGIN_WINDOW_MS
    : 0
  await db.collection(AUTH_ATTEMPT_COLLECTION).doc(attemptState.docId).set({ data: {
    scope: "entity_enterprise_login",
    credit_code_hash: hashSensitiveValue(unifiedSocialCreditCode),
    failure_count: failureCount,
    window_started_at_ms: inWindow ? windowStart : nowMs,
    locked_until_ms: lockedUntil,
    last_failed_at: db.serverDate(),
    updated_at: db.serverDate()
  }})
  return lockedUntil
}

async function clearEnterpriseLoginFailures(attemptState) {
  if (!attemptState || !attemptState.data) return
  await db.collection(AUTH_ATTEMPT_COLLECTION).doc(attemptState.docId).set({ data: {
    scope: "entity_enterprise_login",
    failure_count: 0,
    window_started_at_ms: 0,
    locked_until_ms: 0,
    cleared_at: db.serverDate(),
    updated_at: db.serverDate()
  }})
}

function normalizeEntity(item = {}) {
  return {
    entId: normalizeText(item.ent_id),
    enterpriseName: normalizeText(item.enterprise_name),
    unifiedSocialCreditCode: normalizeText(item.unified_social_credit_code),
    legalRepresentativeName: normalizeText(item.legal_representative_name || item.legal_person_name),
    legalRepresentativeIdMasked: normalizeText(item.legal_representative_id_masked),
    legalRepresentativePhoneMasked: normalizeText(item.legal_representative_phone_masked),
    legalAuthorizationPasswordSet: !!item.legal_authorization_password_set,
    contactName: normalizeText(item.contact_name),
    contactPhone: normalizeText(item.contact_phone),
    businessDirection: normalizeText(item.business_direction),
    introTitle: normalizeText(item.intro_title),
    enterpriseIntro: normalizeText(item.enterprise_intro),
    businessLicenseType: normalizeText(item.business_license_type),
    businessSubjectType: normalizeText(item.business_subject_type),
    subjectTypeRaw: normalizeText(item.subject_type_raw),
    partnerSubjectType: normalizeText(item.partner_subject_type),
    qualificationType: normalizeText(item.qualification_type),
    qualificationFileId: normalizeText(item.qualification_file_id),
    qualificationFileName: normalizeText(item.qualification_file_name),
    qualificationFileType: normalizeText(item.qualification_file_type),
    qualificationFileCloudPath: normalizeText(item.qualification_file_cloud_path),
    qualificationUploadedAt: normalizeText(item.qualification_uploaded_at),
    authorizationNote: normalizeText(item.authorization_note),
    cooperationDirection: normalizeText(item.cooperation_direction),
    businessLicenseUrl: normalizeText(item.business_license_url),
    businessLicenseFileId: normalizeText(item.business_license_file_id),
    businessEntityName: normalizeText(item.business_entity_name),
    legalPersonName: normalizeText(item.legal_person_name),
    businessRegisteredCity: normalizeText(item.business_registered_city),
    businessRegisteredAddress: normalizeText(item.business_registered_address),
    businessEstablishedDate: normalizeText(item.business_established_date),
    businessScope: normalizeText(item.business_scope),
    businessLicenseTermType: normalizeText(item.business_license_term_type),
    businessLicenseValidFrom: normalizeText(item.business_license_valid_from),
    businessLicenseValidTo: normalizeText(item.business_license_valid_to),
    qualificationContactName: normalizeText(item.qualification_contact_name),
    qualificationContactPhone: normalizeText(item.qualification_contact_phone),
    qualificationContactWechat: normalizeText(item.qualification_contact_wechat),
    qualificationSubmitterFcId: normalizeText(item.qualification_submitter_fc_id),
    businessLicenseOcrRaw: item.business_license_ocr_raw || null,
    businessLicenseOcrFields: item.business_license_ocr_fields || {},
    qualificationSource: normalizeText(item.qualification_source) || "manual",
    merchantQualificationStatus: normalizeText(item.merchant_qualification_status),
    businessLicenseStatus: normalizeText(item.business_license_status),
    qualificationSubmittedAt: item.qualification_submitted_at || null,
    qualificationApprovedAt: item.qualification_approved_at || item.business_license_approved_at || null,
    qualificationRejectReason: normalizeText(item.qualification_reject_reason),
    role: normalizeText(item.role),
    roleRaw: normalizeText(item.role_raw),
    operatorOpenid: normalizeText(item.operator_openid),
    fcId: normalizeText(item.fc_id),
    guestId: normalizeText(item.guest_id || item.operator_guest_id || item.created_by_guest_id),
    operatorGuestId: normalizeText(item.operator_guest_id || item.guest_id || item.created_by_guest_id),
    status: normalizeText(item.status) || "active",
    createdByFcId: normalizeText(item.created_by_fc_id),
    createdByGuestId: normalizeText(item.created_by_guest_id),
    createdAt: item.created_at || null,
    updatedAt: item.updated_at || null
  }
}

function getOperatorFcId(operator = {}, fallbackFcId = "") {
  return normalizeText(
    operator.fc_id ||
      operator.operator_fc_id ||
      operator.owner_fc_id ||
      operator.created_by_fc_id ||
      fallbackFcId
  )
}

function isCloudFileId(value) {
  return normalizeText(value).indexOf("cloud://") === 0
}

function getInitialQualificationStatus() {
  return AUTO_APPROVE_PARTNER_FOR_TEST ? "approved" : "pending"
}

function buildQualificationStatusFields(now) {
  const status = getInitialQualificationStatus()
  const fields = {
    merchant_qualification_status: status,
    business_license_status: status,
    qualification_submitted_at: now,
    qualification_reject_reason: ""
  }

  if (status === "approved") {
    fields.qualification_approved_at = now
    fields.business_license_approved_at = now
  }

  return fields
}

function isQualificationApproved(record = {}) {
  return normalizeText(
    record.merchant_qualification_status ||
      record.business_license_status
  ) === "approved"
}

async function ensureTestApprovedLegacyEntity(entity = {}) {
  const entId = normalizeText(entity.ent_id || entity._id)
  if (!AUTO_APPROVE_PARTNER_FOR_TEST || !entId) return entity
  if (normalizeText(entity.status) !== "active") return entity
  if (isQualificationApproved(entity)) return entity

  const now = db.serverDate()
  const approvalFields = {
    ...buildQualificationStatusFields(now),
    auto_approved_for_test: true,
    auto_approved_for_test_at: now,
    updated_at: now
  }

  await db.collection(ENTITY_COLLECTION).doc(entId).update({
    data: approvalFields
  })

  return {
    ...entity,
    ...approvalFields
  }
}

function buildPartnerCardDocId(entId) {
  return `PARTNER_CARD_${normalizeText(entId)}`.replace(/[^0-9a-zA-Z_-]/g, "_")
}

async function ensurePartnerCardForApprovedEntity(entity = {}, operator = {}) {
  if (!isQualificationApproved(entity)) return null

  const entId = normalizeText(entity.ent_id || entity._id)
  if (!entId) return null

  const now = db.serverDate()
  const cardDocId = buildPartnerCardDocId(entId)
  const cardData = {
    card_id: entId,
    card_no: entId,
    card_type: "partner_enterprise",
    card_template: PARTNER_CARD_TEMPLATE_CODE,
    card_template_path: PARTNER_CARD_TEMPLATE_PATH,
    owner_subject_type: "entity",
    owner_subject_id: entId,
    ent_id: entId,
    enterprise_name: normalizeText(entity.enterprise_name),
    unified_social_credit_code: normalizeText(entity.unified_social_credit_code),
    issued_to_fc_id: normalizeText(
      operator.fc_id ||
        operator.operator_fc_id ||
        entity.created_by_fc_id
    ),
    issued_to_guest_id: normalizeText(
      operator.guest_id ||
        operator.operator_guest_id ||
        entity.guest_id ||
        entity.created_by_guest_id
    ),
    operator_openid: normalizeText(operator.operator_openid),
    status: "active",
    updated_at: now
  }

  await ensurePartnerCardCollection()

  try {
    const existing = await db.collection(PARTNER_CARD_COLLECTION).doc(cardDocId).get()
    if (existing && existing.data) {
      await db.collection(PARTNER_CARD_COLLECTION).doc(cardDocId).update({
        data: cardData
      })
    } else {
      await db.collection(PARTNER_CARD_COLLECTION).doc(cardDocId).set({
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
      await db.collection(PARTNER_CARD_COLLECTION).doc(cardDocId).set({
        data: {
          ...cardData,
          display_side: "front",
          created_at: now,
          issued_at: now
        }
      })
    } catch (setError) {
      console.warn("[merchant_entity_service] partner card issue failed:", entId, setError)
      return null
    }
  }

  return {
    _id: cardDocId,
    ...cardData
  }
}

async function getPartnerCard(event, profile, openid) {
  const fcId = normalizeText(profile && profile.fc_id)
  const guestId = normalizeText(profile && profile.guest_id)
  const entId = normalizeText(event.entId || event.ent_id)
  if (!entId) return fail("INVALID_ENT_ID", "缺少企业主体编号")

  const operator = await findAuthorizedOperator(entId, fcId, openid, guestId)
  if (!operator) return fail("NO_PERMISSION", "暂无该企业卡权限")

  let entity = await readEntityByEntId(entId)
  entity = await ensureTestApprovedLegacyEntity(entity)
  if (entity && isQualificationApproved(entity)) {
    await ensurePartnerCardForApprovedEntity(entity, operator)
  }

  const cardDocId = buildPartnerCardDocId(entId)
  try {
    const cardResult = await db.collection(PARTNER_CARD_COLLECTION).doc(cardDocId).get()
    return {
      ok: true,
      card: cardResult && cardResult.data ? cardResult.data : null
    }
  } catch (error) {
    return {
      ok: true,
      card: null
    }
  }
}

async function updatePartnerCardBack(event, profile, openid) {
  const fcId = normalizeText(profile && profile.fc_id)
  const guestId = normalizeText(profile && profile.guest_id)
  const entId = normalizeText(event.entId || event.ent_id)
  const backImageFileId = normalizeText(event.backImageFileId || event.back_image_file_id)
  const backImageCloudPath = normalizeText(event.backImageCloudPath || event.back_image_cloud_path)

  if (!entId) return fail("INVALID_ENT_ID", "缺少企业主体编号")
  if (!isCloudFileId(backImageFileId)) return fail("INVALID_BACK_IMAGE", "请先上传卡片背面图片")

  const operator = await findAuthorizedOperator(entId, fcId, openid, guestId)
  if (!operator) return fail("NO_PERMISSION", "暂无该企业卡权限")

  let entity = await readEntityByEntId(entId)
  entity = await ensureTestApprovedLegacyEntity(entity)
  if (!entity || normalizeText(entity.status) !== "active") {
    return fail("ENTITY_NOT_FOUND", "企业主体不存在")
  }
  if (!isQualificationApproved(entity)) {
    return fail("QUALIFICATION_NOT_APPROVED", "企业资质审核通过后可设置卡片背面")
  }

  const partnerCard = await ensurePartnerCardForApprovedEntity(entity, operator)
  if (!partnerCard) {
    return fail("PARTNER_CARD_CREATE_FAILED", "企业卡创建失败，请稍后再试")
  }

  const now = db.serverDate()
  const cardDocId = buildPartnerCardDocId(entId)
  const data = {
    back_image_file_id: backImageFileId,
    back_image_cloud_path: backImageCloudPath,
    back_image_status: "uploaded",
    back_image_updated_at: now,
    updated_at: now
  }

  await db.collection(PARTNER_CARD_COLLECTION).doc(cardDocId).update({
    data
  })

  return {
    ok: true,
    card: {
      _id: cardDocId,
      ent_id: entId,
      ...data
    }
  }
}

async function updatePartnerCardDisplaySide(event, profile, openid) {
  const fcId = normalizeText(profile && profile.fc_id)
  const guestId = normalizeText(profile && profile.guest_id)
  const entId = normalizeText(event.entId || event.ent_id)
  const displaySide = normalizeText(event.displaySide || event.display_side).toLowerCase()

  if (!entId) return fail("INVALID_ENT_ID", "缺少企业主体编号")
  if (["front", "back"].indexOf(displaySide) === -1) {
    return fail("INVALID_DISPLAY_SIDE", "卡片展示面不正确")
  }

  const operator = await findAuthorizedOperator(entId, fcId, openid, guestId)
  if (!operator) return fail("NO_PERMISSION", "暂无该企业卡权限")

  let entity = await readEntityByEntId(entId)
  entity = await ensureTestApprovedLegacyEntity(entity)
  if (!entity || normalizeText(entity.status) !== "active") {
    return fail("ENTITY_NOT_FOUND", "企业主体不存在")
  }
  if (!isQualificationApproved(entity)) {
    return fail("QUALIFICATION_NOT_APPROVED", "企业资质审核通过后可设置卡片展示面")
  }

  const partnerCard = await ensurePartnerCardForApprovedEntity(entity, operator)
  if (!partnerCard) {
    return fail("PARTNER_CARD_CREATE_FAILED", "企业卡创建失败，请稍后再试")
  }

  const now = db.serverDate()
  const cardDocId = buildPartnerCardDocId(entId)
  await db.collection(PARTNER_CARD_COLLECTION).doc(cardDocId).update({
    data: {
      display_side: displaySide,
      display_side_updated_at: now,
      updated_at: now
    }
  })

  return {
    ok: true,
    card: {
      _id: cardDocId,
      ent_id: entId,
      display_side: displaySide
    }
  }
}

async function updatePartnerIntro(event, profile, openid) {
  const fcId = normalizeText(profile && profile.fc_id)
  const guestId = normalizeText(profile && profile.guest_id)
  const entId = normalizeText(event.entId || event.ent_id)
  const introTitle = (
    normalizeInlineText(event.introTitle || event.intro_title) ||
    DEFAULT_PARTNER_INTRO_TITLE
  ).slice(0, PARTNER_INTRO_TITLE_MAX_LENGTH)
  const introContent = normalizeText(event.introContent || event.intro_content)
    .slice(0, PARTNER_INTRO_CONTENT_MAX_LENGTH)

  if (!entId) return fail("INVALID_ENT_ID", "缺少企业主体编号")

  const operator = await findAuthorizedOperator(entId, fcId, openid, guestId)
  if (!operator) return fail("NO_PERMISSION", "暂无该企业资料权限")

  const entity = await readEntityByEntId(entId)
  if (!entity || normalizeText(entity.status) !== "active") {
    return fail("ENTITY_NOT_FOUND", "企业主体不存在")
  }

  const now = db.serverDate()
  const data = {
    intro_title: introTitle,
    enterprise_intro: introContent,
    updated_at: now
  }
  const entityDocId = normalizeText(entity._id || entity.ent_id || entId)

  await db.collection(ENTITY_COLLECTION).doc(entityDocId).update({
    data
  })

  return {
    ok: true,
    entity: normalizeEntity(Object.assign({}, entity, data))
  }
}

async function updateProfileBackground(event, profile, openid) {
  const fcId = normalizeText(profile && profile.fc_id)
  const guestId = normalizeText(profile && profile.guest_id)
  const entId = normalizeText(event.entId || event.ent_id)
  const backgroundImageUrl = normalizeText(event.backgroundImageUrl || event.profile_background_image_url)
  const backgroundColor = normalizeText(event.backgroundColor || event.profile_background_color) || "#003C24"
  if (!entId) return fail("INVALID_ENT_ID", "缺少企业主体编号")
  if (backgroundImageUrl && !isCloudFileId(backgroundImageUrl)) {
    return fail("INVALID_BACKGROUND_IMAGE", "主页背景图片无效")
  }
  const operator = await findAuthorizedOperator(entId, fcId, openid, guestId)
  if (!operator) return fail("NO_PERMISSION", "暂无该企业资料权限")
  const entity = await readEntityByEntId(entId)
  if (!entity || normalizeText(entity.status) !== "active") return fail("ENTITY_NOT_FOUND", "企业主体不存在")
  const data = {
    profile_background_type: backgroundImageUrl ? "image" : "color",
    profile_background_image_url: backgroundImageUrl,
    profile_background_color: backgroundColor,
    updated_at: db.serverDate()
  }
  await db.collection(ENTITY_COLLECTION).doc(normalizeText(entity._id || entity.ent_id || entId)).update({ data })
  return { ok: true, background: data }
}

async function findLatestOperator(fcId, openid, guestId = "") {
  const fcIdList = getFcIdVariants(fcId)
  const safeGuestId = normalizeText(guestId)
  const safeOpenid = (fcIdList.length || safeGuestId) ? "" : normalizeText(openid)
  if (!fcIdList.length && !safeGuestId && !safeOpenid) return null

  const _ = db.command
  const queries = []
  if (safeGuestId) {
    queries.push({ operator_guest_id: safeGuestId, status: "active" })
    queries.push({ guest_id: safeGuestId, status: "active" })
  }
  if (safeOpenid) {
    queries.push({ operator_openid: safeOpenid, status: "active" })
  }
  fcIdList.forEach(safeFcId => {
    queries.push({ fc_id: safeFcId, status: "active" })
    queries.push({ operator_fc_id: safeFcId, status: "active" })
    queries.push({ owner_fc_id: safeFcId, status: "active" })
    queries.push({ created_by_fc_id: safeFcId, status: "active" })
  })

  const query = queries.length > 1 ? _.or(queries) : queries[0]
  const operatorsResult = await db.collection(OPERATOR_COLLECTION)
    .where(query)
    .limit(100)
    .get()
  const operators = Array.isArray(operatorsResult.data)
    ? operatorsResult.data.slice().sort((left, right) => {
      return parseEntIdNumber(right.ent_id) - parseEntIdNumber(left.ent_id)
    })
    : []

  return operators[0] || null
}

async function listMyOperators(fcId, openid, options = {}) {
  const fcIdList = getFcIdVariants(fcId)
  const safeGuestId = normalizeText(options.guestId || options.guest_id)
  const allowOpenidOperator = options.allowOpenidOperator !== false
  const safeOpenid = allowOpenidOperator && !safeGuestId && !fcIdList.length ? normalizeText(openid) : ""
  if (!fcIdList.length && !safeGuestId && !safeOpenid) return []

  const _ = db.command
  const queries = []
  if (safeGuestId) {
    queries.push({ operator_guest_id: safeGuestId, status: "active" })
    queries.push({ guest_id: safeGuestId, status: "active" })
  }
  if (safeOpenid) {
    queries.push({ operator_openid: safeOpenid, status: "active" })
  }
  fcIdList.forEach(safeFcId => {
    queries.push({ fc_id: safeFcId, status: "active" })
    queries.push({ operator_fc_id: safeFcId, status: "active" })
    queries.push({ owner_fc_id: safeFcId, status: "active" })
    queries.push({ created_by_fc_id: safeFcId, status: "active" })
  })
  const query = queries.length > 1 ? _.or(queries) : queries[0]
  const operatorsResult = await db.collection(OPERATOR_COLLECTION)
    .where(query)
    .limit(100)
    .get()
  const operators = Array.isArray(operatorsResult.data) ? operatorsResult.data : []
  const operatorMap = {}

  operators.forEach(operator => {
    const entId = normalizeText(operator && operator.ent_id)
    if (!entId || operatorMap[entId]) return
    operatorMap[entId] = operator
  })

  return Object.keys(operatorMap)
    .sort((left, right) => parseEntIdNumber(right) - parseEntIdNumber(left))
    .map(entId => operatorMap[entId])
}

async function readEntityByEntId(entId) {
  const safeEntId = normalizeText(entId)
  if (!safeEntId) return null

  try {
    const entityResult = await db.collection(ENTITY_COLLECTION).doc(safeEntId).get()
    if (entityResult && entityResult.data) return entityResult.data
  } catch (error) {
    // 兼容旧数据：部分历史记录的文档 _id 不一定等于 ent_id。
  }

  const entityResult = await db.collection(ENTITY_COLLECTION)
    .where({ ent_id: safeEntId })
    .limit(1)
    .get()
  const list = Array.isArray(entityResult.data) ? entityResult.data : []
  return list[0] || null
}

async function findAuthorizedOperator(entId, fcId, openid, guestId = "") {
  const safeEntId = normalizeText(entId)
  const fcIdList = getFcIdVariants(fcId)
  const safeGuestId = normalizeText(guestId)
  const safeOpenid = (fcIdList.length || safeGuestId) ? "" : normalizeText(openid)
  if (!safeEntId || (!fcIdList.length && !safeGuestId && !safeOpenid)) return null

  const _ = db.command
  const queries = []
  if (safeGuestId) {
    queries.push({
      ent_id: safeEntId,
      operator_guest_id: safeGuestId,
      status: "active"
    })
    queries.push({
      ent_id: safeEntId,
      guest_id: safeGuestId,
      status: "active"
    })
  }
  if (safeOpenid) {
    queries.push({
      ent_id: safeEntId,
      operator_openid: safeOpenid,
      status: "active"
    })
  }
  fcIdList.forEach(safeFcId => {
    queries.push({
      ent_id: safeEntId,
      fc_id: safeFcId,
      status: "active"
    })
    queries.push({
      ent_id: safeEntId,
      operator_fc_id: safeFcId,
      status: "active"
    })
    queries.push({
      ent_id: safeEntId,
      owner_fc_id: safeFcId,
      status: "active"
    })
    queries.push({
      ent_id: safeEntId,
      created_by_fc_id: safeFcId,
      status: "active"
    })
  })

  const query = queries.length > 1 ? _.or(queries) : queries[0]
  const result = await db.collection(OPERATOR_COLLECTION)
    .where(query)
    .limit(1)
    .get()
  const list = Array.isArray(result.data) ? result.data : []
  return list[0] || null
}

async function updateExistingEntityApplication(params = {}) {
  const {
    existed,
    businessSubjectType,
    enterpriseName,
    unifiedSocialCreditCode,
    legalRepresentativeName,
    legalRepresentativeIdNumber,
    legalRepresentativePhone,
    contactName,
    contactPhone,
    role,
    roleRaw,
    enterpriseLoginPassword,
    legalAuthorizationPassword,
    newLegalAuthorizationPassword,
    businessDirection,
    subjectTypeRaw,
    partnerSubjectType,
    qualificationType,
    qualificationFileId,
    qualificationFileName,
    qualificationFileType,
    qualificationFileCloudPath,
    qualificationUploadedAt,
    authorizationNote,
    cooperationDirection,
    fcId,
    guestId,
    operatorOpenid
  } = params
  const entId = normalizeText(existed && (existed.ent_id || existed._id))
  const entityDocId = normalizeText(existed && (existed._id || existed.ent_id))
  const operator = await findAuthorizedOperator(entId, fcId, operatorOpenid, guestId)

  if (!entId || !entityDocId) {
    return fail("ENTITY_NOT_FOUND", "未找到可更新的经营主体")
  }
  if (!operator) {
    return fail("ENTITY_ALREADY_EXISTS", "该经营主体身份已存在")
  }

  let credential = null
  try {
    const credentialResult = await db.collection(ENTITY_CREDENTIAL_COLLECTION).doc(entId).get()
    credential = credentialResult && credentialResult.data ? credentialResult.data : null
  } catch (error) {
    credential = null
  }
  const legalAuthAlreadySet = !!(credential && credential.legal_authorization_password_set)
  if (legalAuthAlreadySet) {
    const authFailure = await assertLegalAuthorizationPassword(entId, operatorOpenid, legalAuthorizationPassword, credential)
    if (authFailure) return authFailure
    if (newLegalAuthorizationPassword) {
      const newLegalAuthError = validateLegalAuthorizationPassword(newLegalAuthorizationPassword)
      if (newLegalAuthError) return fail("INVALID_NEW_LEGAL_AUTH_PASSWORD", newLegalAuthError)
      if (newLegalAuthorizationPassword === legalAuthorizationPassword) {
        return fail("LEGAL_AUTH_PASSWORD_UNCHANGED", "新法人授权密码不能与当前密码相同")
      }
      if (credential && verifyPassword(newLegalAuthorizationPassword, credential)) {
        return fail("LEGAL_AUTH_EQUALS_LOGIN_PASSWORD", "法人授权密码不能与企业登录密码相同")
      }
    }
  } else {
    const legalAuthError = validateLegalAuthorizationPassword(legalAuthorizationPassword)
    if (legalAuthError) return fail("INVALID_LEGAL_AUTH_PASSWORD", `历史企业请先设置法人授权密码：${legalAuthError}`)
    if (credential && verifyPassword(legalAuthorizationPassword, credential)) {
      return fail("LEGAL_AUTH_EQUALS_LOGIN_PASSWORD", "法人授权密码不能与企业登录密码相同")
    }
  }

  const now = db.serverDate()
  const entityData = {
    business_subject_type: businessSubjectType,
    subject_type_raw: subjectTypeRaw,
    partner_subject_type: partnerSubjectType,
    qualification_type: qualificationType,
    qualification_file_id: qualificationFileId,
    qualification_file_name: qualificationFileName,
    qualification_file_type: qualificationFileType,
    qualification_file_cloud_path: qualificationFileCloudPath,
    qualification_uploaded_at: qualificationUploadedAt,
    authorization_note: authorizationNote,
    cooperation_direction: cooperationDirection,
    enterprise_name: enterpriseName,
    unified_social_credit_code: unifiedSocialCreditCode,
    legal_representative_name: legalRepresentativeName,
    ...(legalRepresentativeIdNumber ? {
      legal_representative_id_hash: hashSensitiveValue(legalRepresentativeIdNumber),
      legal_representative_id_masked: maskIdentityNumber(legalRepresentativeIdNumber)
    } : {}),
    ...(legalRepresentativePhone ? {
      legal_representative_phone_masked: maskPhoneNumber(legalRepresentativePhone)
    } : {}),
    legal_authorization_password_set: true,
    contact_name: contactName,
    contact_phone: contactPhone,
    business_direction: businessDirection,
    ...buildQualificationStatusFields(now),
    status: "active",
    created_by_fc_id: guestId ? "" : fcId,
    created_by_guest_id: guestId,
    operator_guest_id: guestId,
    guest_id: guestId,
    updated_at: now
  }
  const operatorData = {
    fc_id: guestId ? "" : fcId,
    operator_name: contactName,
    operator_nickname: contactName,
    operator_phone: contactPhone,
    role,
    role_raw: roleRaw,
    authorization_note: authorizationNote,
    operator_guest_id: guestId,
    guest_id: guestId,
    created_by_guest_id: guestId,
    status: "active",
    updated_at: now
  }

  await db.collection(ENTITY_COLLECTION)
    .doc(entityDocId)
    .update({
      data: entityData
    })

  if (operator && operator._id) {
    await db.collection(OPERATOR_COLLECTION)
      .doc(operator._id)
      .update({
        data: operatorData
      })
  }

  if (enterpriseLoginPassword || legalRepresentativePhone || !legalAuthAlreadySet || newLegalAuthorizationPassword) {
    const credentialUpdateData = {
      ent_id: entId,
      ...(enterpriseLoginPassword ? buildPasswordUpdateFields(enterpriseLoginPassword, now) : {}),
      ...(!legalAuthAlreadySet ? buildLegalAuthorizationPasswordFields(legalAuthorizationPassword, now) : {}),
      ...(legalAuthAlreadySet && newLegalAuthorizationPassword
        ? buildLegalAuthorizationPasswordFields(newLegalAuthorizationPassword, now)
        : {}),
      ...(legalRepresentativePhone ? {
        recovery_phone: legalRepresentativePhone,
        recovery_phone_hash: hashSensitiveValue(legalRepresentativePhone),
        recovery_phone_masked: maskPhoneNumber(legalRepresentativePhone),
        recovery_phone_updated_at: now
      } : {})
    }
    try {
      await db.collection(ENTITY_CREDENTIAL_COLLECTION)
        .doc(entId)
        .update({
          data: credentialUpdateData
        })
    } catch (error) {
      await db.collection(ENTITY_CREDENTIAL_COLLECTION)
        .doc(entId)
        .set({
          data: {
            ent_id: entId,
            ...(enterpriseLoginPassword ? buildPasswordFields(enterpriseLoginPassword, now) : {}),
            ...buildLegalAuthorizationPasswordFields(legalAuthorizationPassword, now),
            ...(legalRepresentativePhone ? {
              recovery_phone: legalRepresentativePhone,
              recovery_phone_hash: hashSensitiveValue(legalRepresentativePhone),
              recovery_phone_masked: maskPhoneNumber(legalRepresentativePhone),
              recovery_phone_updated_at: now
            } : {})
          }
        })
    }
  }

  if (!legalAuthAlreadySet) {
    const nowMs = Date.now()
    await db.collection(AUTH_ATTEMPT_COLLECTION)
      .doc(buildLegalAuthAttemptDocId(entId, operatorOpenid))
      .set({ data: {
        scope: "entity_legal_authorization",
        ent_id: entId,
        failure_count: 0,
        locked_until_ms: 0,
        authorized_until_ms: nowMs + 10 * 60 * 1000,
        cleared_at: db.serverDate(),
        updated_at: db.serverDate()
      }})
  }

  const normalizedEntity = normalizeEntity(Object.assign({}, existed, entityData, {
    ent_id: entId,
    role,
    role_raw: roleRaw,
    operator_openid: normalizeText(operator && operator.operator_openid) || operatorOpenid,
    fc_id: guestId ? "" : getOperatorFcId(operator, fcId),
    operator_guest_id: normalizeText(operator && (operator.operator_guest_id || operator.guest_id)) || guestId,
    guest_id: normalizeText(operator && (operator.guest_id || operator.operator_guest_id)) || guestId
  }))
  const partnerCard = await ensurePartnerCardForApprovedEntity(
    Object.assign({}, existed, entityData, { ent_id: entId }),
    Object.assign({}, operator || {}, operatorData)
  )

  return {
    ok: true,
    entity: normalizedEntity,
    partnerCard
  }
}

async function createEntity(event, profile, openid) {
  const businessSubjectType = normalizeText(event.businessSubjectType)
  const enterpriseName = normalizeText(event.enterpriseName)
  const unifiedSocialCreditCode = normalizeText(event.unifiedSocialCreditCode).toUpperCase()
  const legalRepresentativeName = normalizeText(event.legalRepresentativeName)
  const legalRepresentativeIdNumber = normalizeText(event.legalRepresentativeIdNumber).toUpperCase()
  const legalRepresentativePhone = normalizeText(event.legalRepresentativePhone)
  const contactName = normalizeText(event.contactNickname || event.contactName)
  const contactPhone = normalizeText(event.contactPhone)
  const role = normalizeText(event.role)
  const enterpriseLoginPassword = String(event.enterpriseLoginPassword || "")
  const legalAuthorizationPassword = String(event.legalAuthorizationPassword || "")
  const newLegalAuthorizationPassword = String(event.newLegalAuthorizationPassword || "")
  const businessDirection = normalizeText(event.businessDirection)
  const subjectTypeRaw = normalizeText(event.subjectTypeRaw || event.partnerSubjectType || businessSubjectType)
  const partnerSubjectType = normalizeText(event.partnerSubjectType || subjectTypeRaw)
  const qualificationType = normalizeText(event.qualificationType)
  const qualificationFileId = normalizeText(event.qualificationFileId)
  const qualificationFileName = normalizeText(event.qualificationFileName)
  const qualificationFileType = normalizeText(event.qualificationFileType)
  const qualificationFileCloudPath = normalizeText(event.qualificationFileCloudPath)
  const qualificationUploadedAt = normalizeText(event.qualificationUploadedAt)
  const authorizationNote = normalizeText(event.authorizationNote)
  const cooperationDirection = normalizeText(event.cooperationDirection || businessDirection)
  const roleRaw = normalizeText(event.roleRaw || role)
  const guestId = normalizeText(profile && profile.guest_id)
  const fcId = guestId ? "" : normalizeText(profile && profile.fc_id)
  const operatorOpenid = normalizeText(openid)
  const existed = await findOne(ENTITY_COLLECTION, {
    unified_social_credit_code: unifiedSocialCreditCode
  })

  if (VALID_SUBJECT_TYPES.indexOf(businessSubjectType) === -1) {
    return fail("INVALID_SUBJECT_TYPE", "请选择主体类型")
  }
  if (!enterpriseName) return fail("INVALID_ENTERPRISE_NAME", "请填写主体名称")
  if (!unifiedSocialCreditCode) return fail("INVALID_CREDIT_CODE", "请填写统一社会信用代码")
  if (!/^[A-Z0-9]{18}$/.test(unifiedSocialCreditCode)) return fail("INVALID_CREDIT_CODE", "统一社会信用代码需为18位字母或数字")
  if (!legalRepresentativeName) return fail("INVALID_LEGAL_REPRESENTATIVE_NAME", "请填写法人或经营者姓名")
  if (!legalRepresentativeIdNumber && !(existed && normalizeText(existed.legal_representative_id_hash))) return fail("INVALID_LEGAL_REPRESENTATIVE_ID", "请填写法人或经营者身份证号")
  if (legalRepresentativeIdNumber && !/^\d{17}[\dX]$/.test(legalRepresentativeIdNumber)) return fail("INVALID_LEGAL_REPRESENTATIVE_ID", "请填写正确的身份证号")
  if (!legalRepresentativePhone && !(existed && normalizeText(existed.legal_representative_phone_masked))) return fail("INVALID_LEGAL_REPRESENTATIVE_PHONE", "请填写法人或经营者手机号")
  if (legalRepresentativePhone && !/^1[3-9]\d{9}$/.test(legalRepresentativePhone)) return fail("INVALID_LEGAL_REPRESENTATIVE_PHONE", "请填写正确的法人或经营者手机号")
  if (!contactName) return fail("INVALID_CONTACT_NICKNAME", "请先登录个人账号")
  if (contactPhone && !/^1[3-9]\d{9}$/.test(contactPhone)) return fail("INVALID_CONTACT_PHONE", "请填写正确的操作人手机号")
  if (VALID_ROLES.indexOf(role) === -1) return fail("INVALID_ROLE", "请选择当前角色")
  if (!qualificationType) return fail("INVALID_QUALIFICATION_TYPE", "请选择资质类型")
  if (!isCloudFileId(qualificationFileId)) return fail("INVALID_QUALIFICATION_FILE", "请先上传主体资质证明")
  const currentNicknameRecord = await findCurrentNicknameRecord(contactName, fcId, guestId, operatorOpenid)
  if (!currentNicknameRecord) return fail("OPERATOR_NICKNAME_MISMATCH", "操作人昵称与当前个人账号不一致，请重新登录")
  const shouldValidatePassword = !existed || enterpriseLoginPassword
  if (shouldValidatePassword) {
    const passwordError = validateLoginPassword(enterpriseLoginPassword)
    if (passwordError) return fail("INVALID_ENTERPRISE_PASSWORD", passwordError)
  }
  if (!existed) {
    const legalAuthError = validateLegalAuthorizationPassword(legalAuthorizationPassword)
    if (legalAuthError) return fail("INVALID_LEGAL_AUTH_PASSWORD", legalAuthError)
    if (legalAuthorizationPassword === enterpriseLoginPassword) {
      return fail("LEGAL_AUTH_EQUALS_LOGIN_PASSWORD", "法人授权密码不能与企业登录密码相同")
    }
  }
  if (existed) {
    return await updateExistingEntityApplication({
      existed,
      businessSubjectType,
      enterpriseName,
      unifiedSocialCreditCode,
      legalRepresentativeName,
      legalRepresentativeIdNumber,
      legalRepresentativePhone,
      contactName,
      contactPhone,
      role,
      roleRaw,
      enterpriseLoginPassword,
      legalAuthorizationPassword,
      newLegalAuthorizationPassword,
      businessDirection,
      subjectTypeRaw,
      partnerSubjectType,
      qualificationType,
      qualificationFileId,
      qualificationFileName,
      qualificationFileType,
      qualificationFileCloudPath,
      qualificationUploadedAt,
      authorizationNote,
      cooperationDirection,
      fcId,
      guestId,
      operatorOpenid
    })
  }

  try {
    const result = await db.runTransaction(async transaction => {
      const creditLockDocId = `ent_credit_${unifiedSocialCreditCode}`.replace(/[^0-9a-zA-Z_-]/g, "_")
      let creditLock = null
      try {
        const creditLockResult = await transaction.collection(SYSTEM_COLLECTION)
          .doc(creditLockDocId)
          .get()
        creditLock = creditLockResult && creditLockResult.data
      } catch (error) {
        creditLock = null
      }
      if (creditLock && normalizeText(creditLock.ent_id)) {
        const duplicateError = new Error("该经营主体身份已存在")
        duplicateError.code = "ENTITY_ALREADY_EXISTS"
        throw duplicateError
      }

      let currentId = 0
      try {
        const counterResult = await transaction.collection(SYSTEM_COLLECTION)
          .doc(COUNTER_DOC_ID)
          .get()
        currentId = Number(counterResult && counterResult.data && counterResult.data.current_id) || 0
      } catch (error) {
        currentId = 0
      }

      const nextId = currentId + 1
      const entId = buildEntId(nextId)
      const now = db.serverDate()
      const operatorDocId = `${entId}_${fcId || guestId || operatorOpenid}`.replace(/[^0-9a-zA-Z_-]/g, "_")
      const passwordFields = buildPasswordFields(enterpriseLoginPassword, now)
      const legalAuthorizationPasswordFields = buildLegalAuthorizationPasswordFields(legalAuthorizationPassword, now)
      const entityData = {
        ent_id: entId,
        business_subject_type: businessSubjectType,
        subject_type_raw: subjectTypeRaw,
        partner_subject_type: partnerSubjectType,
        qualification_type: qualificationType,
        qualification_file_id: qualificationFileId,
        qualification_file_name: qualificationFileName,
        qualification_file_type: qualificationFileType,
        qualification_file_cloud_path: qualificationFileCloudPath,
        qualification_uploaded_at: qualificationUploadedAt,
        authorization_note: authorizationNote,
        cooperation_direction: cooperationDirection,
        enterprise_name: enterpriseName,
        unified_social_credit_code: unifiedSocialCreditCode,
        legal_representative_name: legalRepresentativeName,
        legal_representative_id_hash: hashSensitiveValue(legalRepresentativeIdNumber),
        legal_representative_id_masked: maskIdentityNumber(legalRepresentativeIdNumber),
        legal_representative_phone_masked: maskPhoneNumber(legalRepresentativePhone),
        legal_authorization_password_set: true,
        contact_name: contactName,
        contact_phone: contactPhone,
        business_direction: businessDirection,
        ...buildQualificationStatusFields(now),
        status: "active",
        created_by_fc_id: fcId,
        created_by_guest_id: guestId,
        operator_guest_id: guestId,
        guest_id: guestId,
        created_at: now,
        updated_at: now
      }

      await transaction.collection(SYSTEM_COLLECTION)
        .doc(COUNTER_DOC_ID)
        .set({
          data: {
            current_id: nextId,
            updated_at: now
          }
        })

      await transaction.collection(ENTITY_COLLECTION)
        .doc(entId)
        .set({
          data: entityData
        })

      await transaction.collection(ENTITY_CREDENTIAL_COLLECTION)
        .doc(entId)
        .set({
          data: {
            ent_id: entId,
            recovery_phone: legalRepresentativePhone,
            recovery_phone_hash: hashSensitiveValue(legalRepresentativePhone),
            recovery_phone_masked: maskPhoneNumber(legalRepresentativePhone),
            recovery_phone_updated_at: now,
            ...passwordFields,
            ...legalAuthorizationPasswordFields
          }
        })

      await transaction.collection(SYSTEM_COLLECTION)
        .doc(creditLockDocId)
        .set({
          data: {
            type: "merchant_entity_credit_lock",
            unified_social_credit_code: unifiedSocialCreditCode,
            ent_id: entId,
            created_at: now,
            updated_at: now
          }
        })

      await transaction.collection(OPERATOR_COLLECTION)
        .doc(operatorDocId)
        .set({
          data: {
            ent_id: entId,
            fc_id: fcId,
            operator_guest_id: guestId,
            guest_id: guestId,
            operator_openid: operatorOpenid,
            operator_name: contactName,
            operator_nickname: contactName,
            operator_phone: contactPhone,
            is_primary_operator: true,
            role,
            role_raw: roleRaw,
            authorization_note: authorizationNote,
            status: "active",
            created_at: now,
            updated_at: now
          }
        })

      return entityData
    })

    const partnerCard = await ensurePartnerCardForApprovedEntity(result, {
      fc_id: fcId,
      operator_guest_id: guestId,
      guest_id: guestId,
      operator_openid: operatorOpenid
    })

    return {
      ok: true,
      entity: normalizeEntity(result),
      partnerCard
    }
  } catch (error) {
    console.error("[merchant_entity_service] create failed:", error)
    if (error && error.code === "ENTITY_ALREADY_EXISTS") {
      return fail("ENTITY_ALREADY_EXISTS", "该经营主体身份已存在")
    }
    return fail("CREATE_ENTITY_FAILED", "经营主体身份创建失败，请稍后重试")
  }
}

async function getLatestEntity(profile, openid) {
  const fcId = normalizeText(profile && profile.fc_id)
  const guestId = normalizeText(profile && profile.guest_id)
  const operator = await findLatestOperator(fcId, openid, guestId)
  const entId = normalizeText(operator && operator.ent_id)

  if (!entId) {
    return {
      ok: true,
      entity: null
    }
  }

  const entity = await readEntityByEntId(entId)
  return {
    ok: true,
    entity: entity ? normalizeEntity(Object.assign({}, entity, {
      role: normalizeText(operator.role),
      role_raw: normalizeText(operator.role_raw),
      operator_openid: normalizeText(operator.operator_openid),
      fc_id: getOperatorFcId(operator, fcId)
    })) : null
  }
}

async function listMyEntities(profile, openid, event = {}) {
  const fcId = normalizeText(profile && profile.fc_id)
  const guestId = normalizeText(profile && profile.guest_id)
  const operators = await listMyOperators(fcId, openid, {
    guestId,
    allowOpenidOperator: event.allowOpenidOperator !== false
  })
  const entities = await Promise.all(operators.map(async operator => {
    const entId = normalizeText(operator && operator.ent_id)
    if (!entId) return null

    try {
      const entity = await readEntityByEntId(entId)
      if (!entity || normalizeText(entity.status) !== "active") return null

      return {
        ent_id: entId,
        enterprise_name: normalizeText(entity.enterprise_name),
        unified_social_credit_code: normalizeText(entity.unified_social_credit_code),
        role: normalizeText(operator.role),
        merchant_qualification_status: normalizeText(entity.merchant_qualification_status),
        business_license_status: normalizeText(entity.business_license_status),
        qualification_submitted_at: entity.qualification_submitted_at || null,
        qualification_approved_at: entity.qualification_approved_at || entity.business_license_approved_at || null,
        qualification_reject_reason: normalizeText(entity.qualification_reject_reason),
        status: normalizeText(entity.status) || "active",
        operator_openid: normalizeText(operator.operator_openid),
        fc_id: getOperatorFcId(operator, fcId),
        operator_guest_id: normalizeText(operator.operator_guest_id || operator.guest_id),
        guest_id: normalizeText(operator.guest_id || operator.operator_guest_id),
        created_at: entity.created_at || null,
        updated_at: entity.updated_at || null
      }
    } catch (error) {
      console.warn("[merchant_entity_service] skip missing entity:", entId, error)
      return null
    }
  }))

  return {
    ok: true,
    entities: entities.filter(Boolean)
  }
}

async function loginByCreditCode(event, profile, openid) {
  const unifiedSocialCreditCode = normalizeText(event.unifiedSocialCreditCode).toUpperCase()
  const enterpriseLoginPassword = String(event.enterpriseLoginPassword || "")
  const fcId = normalizeText(profile && profile.fc_id)
  const guestId = normalizeText(profile && profile.guest_id)

  if (!unifiedSocialCreditCode) return fail("INVALID_CREDIT_CODE", "请输入统一社会信用代码")
  if (!/^[A-Z0-9]{18}$/.test(unifiedSocialCreditCode)) {
    return fail("INVALID_CREDIT_CODE", "统一社会信用代码需为18位字母或数字")
  }
  if (!enterpriseLoginPassword) return fail("INVALID_ENTERPRISE_PASSWORD", "请输入企业登录密码")
  if (enterpriseLoginPassword.length < 6 || enterpriseLoginPassword.length > 24) {
    return fail("INVALID_ENTERPRISE_PASSWORD", "企业密码需为6-24位")
  }

  const loginAttempt = await readEnterpriseLoginAttempt(unifiedSocialCreditCode, openid)
  if (Number(loginAttempt.data && loginAttempt.data.locked_until_ms) > Date.now()) {
    return fail("ENTERPRISE_LOGIN_LOCKED", "企业密码错误次数过多，请15分钟后再试")
  }

  const entity = await findOne(ENTITY_COLLECTION, {
    unified_social_credit_code: unifiedSocialCreditCode
  })
  if (!entity || normalizeText(entity.status) !== "active") {
    const lockedUntil = await recordEnterpriseLoginFailure(unifiedSocialCreditCode, openid, loginAttempt)
    if (lockedUntil) return fail("ENTERPRISE_LOGIN_LOCKED", "企业密码错误次数过多，请15分钟后再试")
    return fail("INVALID_CREDENTIALS", "统一社会信用代码或企业密码不正确")
  }

  const entId = normalizeText(entity.ent_id)
  let credential = null
  try {
    const credentialResult = await db.collection(ENTITY_CREDENTIAL_COLLECTION).doc(entId).get()
    credential = credentialResult && credentialResult.data
  } catch (error) {
    credential = null
  }

  if (!credential || !credential.password_set) {
    return fail("PASSWORD_NOT_SET", "该企业暂未设置登录密码，请重新入驻或联系平台处理")
  }

  if (!verifyPassword(enterpriseLoginPassword, credential)) {
    const lockedUntil = await recordEnterpriseLoginFailure(unifiedSocialCreditCode, openid, loginAttempt)
    if (lockedUntil) return fail("ENTERPRISE_LOGIN_LOCKED", "企业密码错误次数过多，请15分钟后再试")
    return fail("INVALID_CREDENTIALS", "统一社会信用代码或企业密码不正确")
  }

  const operator = await findAuthorizedOperator(entId, fcId, openid, guestId)
  if (!operator) {
    return fail("OPERATOR_NOT_AUTHORIZED", "当前微信暂未被授权管理该企业，请联系管理员添加操作人。")
  }

  await clearEnterpriseLoginFailures(loginAttempt)

  return {
    ok: true,
    entity: {
      ent_id: entId,
      enterprise_name: normalizeText(entity.enterprise_name),
      unified_social_credit_code: normalizeText(entity.unified_social_credit_code),
      role: normalizeText(operator.role),
      status: normalizeText(entity.status) || "active",
        operator_openid: normalizeText(operator.operator_openid),
        fc_id: getOperatorFcId(operator, fcId),
        operator_guest_id: normalizeText(operator.operator_guest_id || operator.guest_id),
        guest_id: normalizeText(operator.guest_id || operator.operator_guest_id)
      }
  }
}

async function resetPasswordByCreditCode(event, profile, openid) {
  const unifiedSocialCreditCode = normalizeText(event.unifiedSocialCreditCode).toUpperCase()
  const newPassword = String(event.newPassword || "")
  const legalAuthorizationPassword = String(event.legalAuthorizationPassword || "")
  const fcId = normalizeText(profile && profile.fc_id)
  const guestId = normalizeText(profile && profile.guest_id)

  if (!unifiedSocialCreditCode) return fail("INVALID_CREDIT_CODE", "请输入统一社会信用代码")
  if (!/^[A-Z0-9]{18}$/.test(unifiedSocialCreditCode)) {
    return fail("INVALID_CREDIT_CODE", "统一社会信用代码需为18位字母或数字")
  }

  const passwordError = validateLoginPassword(newPassword)
  if (passwordError) return fail("INVALID_ENTERPRISE_PASSWORD", passwordError)

  const entity = await findOne(ENTITY_COLLECTION, {
    unified_social_credit_code: unifiedSocialCreditCode
  })
  if (!entity || normalizeText(entity.status) !== "active") {
    return fail("ENTITY_NOT_FOUND", "未找到可用经营主体")
  }

  const entId = normalizeText(entity.ent_id)
  const operator = await findAuthorizedOperator(entId, fcId, openid, guestId)
  if (!operator) {
    return fail("OPERATOR_NOT_AUTHORIZED", "当前微信暂未被授权管理该企业，请联系管理员处理。")
  }

  const role = normalizeText(operator.role)
  let credential = null
  try {
    const credentialResult = await db.collection(ENTITY_CREDENTIAL_COLLECTION).doc(entId).get()
    credential = credentialResult && credentialResult.data ? credentialResult.data : null
  } catch (error) {
    credential = null
  }
  if (!credential || !credential.legal_authorization_password_set) {
    return fail("LEGAL_AUTH_NOT_SET", "请先在企业资料中设置法人授权密码")
  }
  const authFailure = await assertLegalAuthorizationPassword(entId, openid, legalAuthorizationPassword, credential)
  if (authFailure) return authFailure
  if (verifyPassword(newPassword, credential)) return fail("PASSWORD_UNCHANGED", "企业新密码不能与原密码相同")
  if (newPassword === legalAuthorizationPassword) {
    return fail("LEGAL_AUTH_EQUALS_LOGIN_PASSWORD", "企业密码不能与法人授权密码相同")
  }

  const now = db.serverDate()
  const resetData = {
    ent_id: entId,
    ...buildPasswordUpdateFields(newPassword, now),
    reset_by_openid: normalizeText(openid),
    reset_by_fc_id: fcId,
    reset_by_role: role,
    password_reset_at: now
  }

  try {
    const updateResult = await db.collection(ENTITY_CREDENTIAL_COLLECTION)
      .doc(entId)
      .update({
        data: resetData
      })

    const updated = updateResult && updateResult.stats && Number(updateResult.stats.updated)
    if (updated > 0) {
      return {
        ok: true,
        entity: {
          ent_id: entId,
          enterprise_name: normalizeText(entity.enterprise_name),
          unified_social_credit_code: normalizeText(entity.unified_social_credit_code),
          role,
          status: normalizeText(entity.status) || "active",
          operator_openid: normalizeText(operator.operator_openid),
          fc_id: getOperatorFcId(operator, fcId),
          operator_guest_id: normalizeText(operator.operator_guest_id || operator.guest_id),
          guest_id: normalizeText(operator.guest_id || operator.operator_guest_id)
        }
      }
    }
  } catch (error) {
    console.warn("[merchant_entity_service] credential update failed, will create:", entId, error)
  }

  await db.collection(ENTITY_CREDENTIAL_COLLECTION)
    .doc(entId)
    .set({
      data: {
        ent_id: entId,
        ...buildPasswordFields(newPassword, now),
        reset_by_openid: normalizeText(openid),
        reset_by_fc_id: fcId,
        reset_by_role: role,
        password_reset_at: now
      }
    })

  return {
    ok: true,
    entity: {
      ent_id: entId,
      enterprise_name: normalizeText(entity.enterprise_name),
      unified_social_credit_code: normalizeText(entity.unified_social_credit_code),
      role,
      status: normalizeText(entity.status) || "active",
      operator_openid: normalizeText(operator.operator_openid),
      fc_id: getOperatorFcId(operator, fcId),
      operator_guest_id: normalizeText(operator.operator_guest_id || operator.guest_id),
      guest_id: normalizeText(operator.guest_id || operator.operator_guest_id)
    }
  }
}

function normalizeOperatorItem(item = {}) {
  return {
    id: normalizeText(item._id),
    entId: normalizeText(item.ent_id),
    nickname: normalizeText(item.operator_nickname),
    name: normalizeText(item.operator_name),
    phoneMasked: maskPhoneNumber(item.operator_phone),
    role: normalizeText(item.role),
    status: normalizeText(item.status) || "active",
    isAdditional: item.is_primary_operator === false || !!normalizeText(item.authorized_by_operator_id),
    isCurrent: false
  }
}

async function listEntityOperators(event, profile, openid) {
  const entId = normalizeText(event.entId || event.ent_id)
  const fcId = normalizeText(profile && profile.fc_id)
  const guestId = normalizeText(profile && profile.guest_id)
  if (!entId) return fail("INVALID_ENT_ID", "缺少企业主体编号")
  const currentOperator = await findAuthorizedOperator(entId, fcId, openid, guestId)
  if (!currentOperator) return fail("NO_PERMISSION", "暂无该企业操作人管理权限")
  const result = await db.collection(OPERATOR_COLLECTION).where({ ent_id: entId }).limit(100).get()
  const list = Array.isArray(result.data) ? result.data : []
  return {
    ok: true,
    operators: list.map(item => Object.assign(normalizeOperatorItem(item), {
      isCurrent: normalizeText(item._id) === normalizeText(currentOperator._id)
    }))
  }
}

async function addEntityOperator(event, profile, openid) {
  const entId = normalizeText(event.entId || event.ent_id)
  const nickname = normalizeText(event.nickname)
  const operatorName = normalizeText(event.operatorName || event.nickname)
  const operatorPhone = normalizeText(event.operatorPhone)
  const role = normalizeText(event.role)
  const legalAuthorizationPassword = String(event.legalAuthorizationPassword || "")
  const fcId = normalizeText(profile && profile.fc_id)
  const guestId = normalizeText(profile && profile.guest_id)
  if (!entId) return fail("INVALID_ENT_ID", "缺少企业主体编号")
  if (!nickname) return fail("INVALID_OPERATOR_NICKNAME", "请输入操作人的个人账号昵称")
  if (!/^1[3-9]\d{9}$/.test(operatorPhone)) return fail("INVALID_OPERATOR_PHONE", "请输入正确的操作人手机号")
  if (["admin", "operator"].indexOf(role) === -1) return fail("INVALID_OPERATOR_ROLE", "请选择操作人角色")

  const currentOperator = await findAuthorizedOperator(entId, fcId, openid, guestId)
  if (!currentOperator) return fail("NO_PERMISSION", "暂无该企业操作人管理权限")
  let credential = null
  try {
    const result = await db.collection(ENTITY_CREDENTIAL_COLLECTION).doc(entId).get()
    credential = result && result.data
  } catch (error) {
    credential = null
  }
  if (!credential || !credential.legal_authorization_password_set) return fail("LEGAL_AUTH_NOT_SET", "请先设置法人授权密码")
  const authFailure = await assertLegalAuthorizationPassword(entId, openid, legalAuthorizationPassword, credential)
  if (authFailure) return authFailure

  const nicknameRecord = await findOne(NICKNAMES_COLLECTION, { nickname })
  if (!nicknameRecord || (!normalizeText(nicknameRecord.guest_id) && !normalizeText(nicknameRecord.fc_id))) {
    return fail("OPERATOR_ACCOUNT_NOT_FOUND", "没有找到这个个人账号，请确认昵称")
  }
  const targetFcId = normalizeText(nicknameRecord.fc_id)
  const targetGuestId = targetFcId ? "" : normalizeText(nicknameRecord.guest_id)
  const targetOpenid = normalizeText(nicknameRecord._openid)
  if (!targetOpenid) return fail("OPERATOR_ACCOUNT_NOT_READY", "该账号需要先登录一次后才能添加")

  const existed = await findOne(OPERATOR_COLLECTION, { ent_id: entId, operator_nickname: nickname })
  if (existed && normalizeText(existed.status) === "active") {
    return {
      ok: true,
      alreadyExisted: true,
      operator: normalizeOperatorItem(existed)
    }
  }
  const activeOperatorsResult = await db.collection(OPERATOR_COLLECTION)
    .where({ ent_id: entId, status: "active" })
    .limit(6)
    .get()
  const activeAdditionalCount = Array.isArray(activeOperatorsResult.data)
    ? activeOperatorsResult.data.filter(item => item.is_primary_operator === false || normalizeText(item.authorized_by_operator_id)).length
    : 0
  if (activeAdditionalCount >= 5) return fail("OPERATOR_LIMIT_REACHED", "每个企业最多添加5个操作人")
  const now = db.serverDate()
  const docId = existed && existed._id
    ? normalizeText(existed._id)
    : `${entId}_${targetFcId || targetGuestId || targetOpenid}`.replace(/[^0-9a-zA-Z_-]/g, "_")
  const data = {
    ent_id: entId,
    fc_id: targetFcId,
    operator_fc_id: targetFcId,
    operator_guest_id: targetGuestId,
    guest_id: targetGuestId,
    operator_openid: targetOpenid,
    operator_nickname: nickname,
    operator_name: operatorName,
    operator_phone: operatorPhone,
    role,
    role_raw: role,
    is_primary_operator: false,
    status: "active",
    authorized_by_openid: openid,
    authorized_by_operator_id: normalizeText(currentOperator._id),
    authorized_at: now,
    updated_at: now,
    ...(existed ? {} : { created_at: now })
  }
  await db.collection(OPERATOR_COLLECTION).doc(docId).set({ data })
  return { ok: true, operator: normalizeOperatorItem(Object.assign({ _id: docId }, data)) }
}

async function deactivateEntityOperator(event, profile, openid) {
  const entId = normalizeText(event.entId || event.ent_id)
  const operatorId = normalizeText(event.operatorId || event.operator_id)
  const legalAuthorizationPassword = String(event.legalAuthorizationPassword || "")
  const fcId = normalizeText(profile && profile.fc_id)
  const guestId = normalizeText(profile && profile.guest_id)
  if (!entId || !operatorId) return fail("INVALID_OPERATOR", "缺少操作人信息")
  const currentOperator = await findAuthorizedOperator(entId, fcId, openid, guestId)
  if (!currentOperator) return fail("NO_PERMISSION", "暂无该企业操作人管理权限")
  if (normalizeText(currentOperator._id) === operatorId) return fail("CANNOT_REMOVE_SELF", "不能停用当前正在操作的账号")
  let target = null
  try {
    const result = await db.collection(OPERATOR_COLLECTION).doc(operatorId).get()
    target = result && result.data
  } catch (error) {
    target = null
  }
  if (!target || normalizeText(target.ent_id) !== entId) return fail("OPERATOR_NOT_FOUND", "未找到该操作人")
  if (normalizeText(target.role) === "legal_person") return fail("CANNOT_REMOVE_LEGAL", "法人／经营者账号不能在此停用")
  let credential = null
  try {
    const result = await db.collection(ENTITY_CREDENTIAL_COLLECTION).doc(entId).get()
    credential = result && result.data
  } catch (error) {
    credential = null
  }
  if (!credential || !credential.legal_authorization_password_set) return fail("LEGAL_AUTH_NOT_SET", "请先设置法人授权密码")
  const authFailure = await assertLegalAuthorizationPassword(entId, openid, legalAuthorizationPassword, credential)
  if (authFailure) return authFailure
  const now = db.serverDate()
  await db.collection(OPERATOR_COLLECTION).doc(operatorId).update({ data: {
    status: "inactive", disabled_by_openid: openid,
    disabled_by_operator_id: normalizeText(currentOperator._id), disabled_at: now, updated_at: now
  }})
  return { ok: true }
}

async function saveQualification(event, profile, openid) {
  const fcId = normalizeText(profile && profile.fc_id)
  const guestId = normalizeText(profile && profile.guest_id)
  const operator = await findLatestOperator(fcId, openid, guestId)
  const entId = normalizeText(operator && operator.ent_id)
  const businessLicenseFileId = normalizeText(event.businessLicenseFileId || event.businessLicenseUrl)
  const unifiedSocialCreditCode = normalizeText(event.unifiedSocialCreditCode).toUpperCase()

  if (!entId) return fail("NO_ENT_ID", "请先创建经营主体身份")
  if (!isCloudFileId(businessLicenseFileId)) return fail("INVALID_LICENSE_FILE", "请先上传营业执照照片")
  if (!/^[A-Z0-9]{18}$/.test(unifiedSocialCreditCode)) return fail("INVALID_CREDIT_CODE", "统一社会信用代码需为18位字母或数字")
  if (!normalizeText(event.businessLicenseType)) return fail("INVALID_LICENSE_TYPE", "请选择营业执照类型")
  if (!normalizeText(event.businessSubjectType)) return fail("INVALID_SUBJECT_TYPE", "请选择标准主体类型")
  if (!normalizeText(event.businessEntityName)) return fail("INVALID_ENTITY_NAME", "请填写营业执照名称")
  if (!normalizeText(event.legalPersonName)) return fail("INVALID_LEGAL_PERSON", "请填写法人或经营者姓名")
  if (!normalizeText(event.businessRegisteredCity)) return fail("INVALID_REGISTERED_CITY", "请填写所在省市")
  if (!normalizeText(event.businessRegisteredAddress)) return fail("INVALID_REGISTERED_ADDRESS", "请填写详细地址")
  if (!normalizeText(event.businessEstablishedDate)) return fail("INVALID_ESTABLISHED_DATE", "请填写成立日期或注册日期")
  if (!normalizeText(event.businessScope)) return fail("INVALID_BUSINESS_SCOPE", "请填写经营范围")
  if (!normalizeText(event.businessLicenseTermType)) return fail("INVALID_LICENSE_TERM", "请选择营业期限类型")
  if (event.businessLicenseTermType === "fixed" && !normalizeText(event.businessLicenseValidFrom)) {
    return fail("INVALID_LICENSE_VALID_FROM", "请选择营业期限开始日期")
  }
  if (event.businessLicenseTermType === "fixed" && !normalizeText(event.businessLicenseValidTo)) {
    return fail("INVALID_LICENSE_VALID_TO", "请选择营业期限结束日期")
  }
  if (!normalizeText(event.qualificationContactName)) return fail("INVALID_QUALIFICATION_CONTACT", "请填写认证联系人姓名")
  if (!/^1[3-9]\d{9}$/.test(normalizeText(event.qualificationContactPhone))) {
    return fail("INVALID_QUALIFICATION_PHONE", "请填写正确的手机号")
  }

  const entity = await readEntityByEntId(entId)
  if (!entity) return fail("ENTITY_NOT_FOUND", "经营主体身份不存在")
  if (normalizeText(entity.unified_social_credit_code).toUpperCase() !== unifiedSocialCreditCode) {
    return fail("CREDIT_CODE_MISMATCH", "统一社会信用代码与经营主体身份不一致")
  }

  const now = db.serverDate()
  const data = {
    business_license_type: normalizeText(event.businessLicenseType),
    business_subject_type: normalizeText(event.businessSubjectType),
    business_license_url: businessLicenseFileId,
    business_license_file_id: businessLicenseFileId,
    business_entity_name: normalizeText(event.businessEntityName),
    legal_person_name: normalizeText(event.legalPersonName),
    business_registered_city: normalizeText(event.businessRegisteredCity),
    business_registered_address: normalizeText(event.businessRegisteredAddress),
    business_established_date: normalizeText(event.businessEstablishedDate),
    business_scope: normalizeText(event.businessScope),
    business_license_term_type: normalizeText(event.businessLicenseTermType),
    business_license_valid_from: normalizeText(event.businessLicenseValidFrom),
    business_license_valid_to: normalizeText(event.businessLicenseValidTo),
    qualification_contact_name: normalizeText(event.qualificationContactName),
    qualification_contact_phone: normalizeText(event.qualificationContactPhone),
    qualification_contact_wechat: normalizeText(event.qualificationContactWechat),
    qualification_submitter_fc_id: fcId,
    business_license_ocr_raw: event.businessLicenseOcrRaw || null,
    business_license_ocr_fields: event.businessLicenseOcrFields || {},
    qualification_source: normalizeText(event.qualificationSource) || "manual",
    ...buildQualificationStatusFields(now),
    updated_at: now
  }

  await db.collection(ENTITY_COLLECTION).doc(entId).update({
    data
  })

  const partnerCard = await ensurePartnerCardForApprovedEntity(
    Object.assign({}, entity, data, { ent_id: entId }),
    operator
  )

  return {
    ok: true,
    entity: normalizeEntity(Object.assign({}, entity, data)),
    partnerCard
  }
}

exports.main = async (event = {}) => {
  const openid = normalizeText(cloud.getWXContext().OPENID)
  if (!openid) return fail("NO_OPENID", "未获取到微信身份")

  try {
    const action = normalizeText(event.action)
    const profile = await findCurrentProfile(openid, event)
    if (action === "create") return await createEntity(event, profile, openid)
    if (action === "getLatest") return await getLatestEntity(profile, openid)
    if (action === "listMine") return await listMyEntities(profile, openid, event)
    if (action === "loginByCreditCode") return await loginByCreditCode(event, profile, openid)
    if (action === "resetPasswordByCreditCode") return await resetPasswordByCreditCode(event, profile, openid)
    if (action === "listOperators") return await listEntityOperators(event, profile, openid)
    if (action === "addOperator") return await addEntityOperator(event, profile, openid)
    if (action === "deactivateOperator") return await deactivateEntityOperator(event, profile, openid)
    if (action === "saveQualification") return await saveQualification(event, profile, openid)
    if (action === "getPartnerCard") return await getPartnerCard(event, profile, openid)
    if (action === "updatePartnerCardBack") return await updatePartnerCardBack(event, profile, openid)
    if (action === "updatePartnerCardDisplaySide") return await updatePartnerCardDisplaySide(event, profile, openid)
    if (action === "updatePartnerIntro") return await updatePartnerIntro(event, profile, openid)
    if (action === "updateProfileBackground") return await updateProfileBackground(event, profile, openid)

    return fail("INVALID_ACTION", "不支持的经营主体身份操作")
  } catch (error) {
    console.error("[merchant_entity_service] failed:", error)
    return fail("DB_ERROR", error && error.message ? error.message : String(error))
  }
}
