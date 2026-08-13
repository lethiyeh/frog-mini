const ACTIVE_SUBJECT_STORAGE_KEY = "current_active_subject"
const LAST_PERSONAL_SUBJECT_STORAGE_KEY = "last_personal_active_subject"
const LAST_ENTITY_SUBJECT_STORAGE_KEY = "last_entity_active_subject"
const GUEST_ID_STORAGE_KEY = "guest_id"
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const SUBJECT_ACCOUNT_KEY_FIELD = "subjectAccountKey"

function normalizeText(value) {
  return String(value || "").trim()
}

function getCurrentGuestId() {
  return normalizeText(wx.getStorageSync(GUEST_ID_STORAGE_KEY)).toUpperCase()
}

function getCurrentFcId() {
  return normalizeText(wx.getStorageSync("fc_id")).toUpperCase()
}

function getRawActiveSubject() {
  try {
    const value = wx.getStorageSync(ACTIVE_SUBJECT_STORAGE_KEY)
    return value && typeof value === "object" ? value : null
  } catch (error) {
    return null
  }
}

function isCurrentActivePersonalFc() {
  const fcId = getCurrentFcId()
  const subject = getRawActiveSubject()
  if (!fcId || !subject || subject.subjectType !== "personal") return false

  return normalizeText(subject.subjectId || subject.operatorFcId).toUpperCase() === fcId
}

function getPreferredCurrentFcId() {
  return isCurrentActivePersonalFc() ? getCurrentFcId() : ""
}

function getPreferredCurrentGuestId() {
  return getPreferredCurrentFcId() ? "" : getCurrentGuestId()
}

function sanitizeCurrentAccountStorage() {
  return false
}

function getCurrentAccountKey() {
  const fcId = getPreferredCurrentFcId() || (!getCurrentGuestId() ? getCurrentFcId() : "")
  if (fcId) return `FC:${fcId}`

  const guestId = getCurrentGuestId()
  if (guestId) return `GUEST:${guestId}`

  return ""
}

function getDb() {
  return wx.cloud.database()
}

function normalizeSubject(value = {}) {
  if (!value || typeof value !== "object") return null

  const subjectType = normalizeText(value.subjectType)
  const subjectId = normalizeText(value.subjectId)
  const subjectName = normalizeText(value.subjectName)
  const operatorFcId = normalizeText(value.operatorFcId)
  const operatorGuestId = normalizeText(value.operatorGuestId || value.operator_guest_id || value.guestId || value.guest_id)
  const operatorRole = normalizeText(value.operatorRole)
  const operatorOpenid = normalizeText(value.operatorOpenid)
  const ownerFcId = normalizeText(value.ownerFcId)
  const subjectAccountKey = normalizeText(value[SUBJECT_ACCOUNT_KEY_FIELD] || value.accountKey)
  const logoUrl = normalizeText(
    value.logoUrl ||
      value.logo_url ||
      value.storeLogoUrl ||
      value.store_logo_url ||
      value.shopLogoUrl ||
      value.shop_logo_url ||
      value.activeLogoUrl ||
      value.active_logo_url
  )
  const createdAt = value.createdAt || value.created_at || ""
  const approvedAt = value.approvedAt || value.approved_at || value.qualificationApprovedAt || value.qualification_approved_at || ""

  if (
    subjectType !== "personal" &&
    subjectType !== "store" &&
    subjectType !== "entity" &&
    subjectType !== "guest"
  ) return null
  if (!subjectId || !subjectName) return null

  const normalized = {
    subjectType,
    subjectId,
    subjectName,
    operatorFcId
  }
  if (operatorGuestId) normalized.operatorGuestId = operatorGuestId
  if (operatorGuestId) normalized.guestId = operatorGuestId
  if (ownerFcId) normalized.ownerFcId = ownerFcId
  if (subjectAccountKey) normalized[SUBJECT_ACCOUNT_KEY_FIELD] = subjectAccountKey
  if (logoUrl) {
    normalized.logoUrl = logoUrl
    normalized.logo_url = logoUrl
  }
  if (createdAt) normalized.createdAt = createdAt
  if (approvedAt) normalized.approvedAt = approvedAt

  if (subjectType === "store") {
    normalized.storeId = normalizeText(value.storeId) || subjectId
    normalized.merchantId = normalizeText(value.merchantId) || subjectId
    normalized.ownerFcId = ownerFcId
  }

  if (subjectType === "entity") {
    normalized.entId = normalizeText(value.entId) || subjectId
    normalized.operatorRole = operatorRole
    normalized.operatorOpenid = operatorOpenid
  }

  return normalized
}

function attachCurrentAccountKey(subject) {
  const normalized = normalizeSubject(subject)
  if (!normalized) return null

  const accountKey = getCurrentAccountKey()
  if (accountKey) normalized[SUBJECT_ACCOUNT_KEY_FIELD] = accountKey
  return normalized
}

function subjectMatchesCurrentAccount(subject) {
  const normalized = normalizeSubject(subject)
  if (!normalized) return false

  const fcId = getPreferredCurrentFcId() || (!getCurrentGuestId() ? getCurrentFcId() : "")
  const guestId = getPreferredCurrentGuestId()
  if (normalized.subjectType === "entity" || normalized.subjectType === "store") {
    const subjectGuestIds = [
      normalized.operatorGuestId,
      normalized.guestId
    ].map(item => normalizeText(item).toUpperCase()).filter(Boolean)
    if (subjectGuestIds.length) {
      return !!guestId && subjectGuestIds.includes(guestId)
    }
    if (guestId) return false
  }

  const accountKey = getCurrentAccountKey()
  const subjectAccountKey = normalizeText(normalized[SUBJECT_ACCOUNT_KEY_FIELD])
  if (accountKey && subjectAccountKey) {
    return subjectAccountKey === accountKey
  }

  if (normalized.subjectType === "personal") {
    return !!fcId && normalizeText(normalized.subjectId).toUpperCase() === fcId
  }
  if (normalized.subjectType === "guest") {
    return !!guestId && normalizeText(normalized.subjectId).toUpperCase() === guestId
  }
  if (normalized.subjectType === "entity" || normalized.subjectType === "store") {
    const fcMatched = !!fcId && [
      normalized.operatorFcId,
      normalized.ownerFcId
    ].some(item => normalizeText(item).toUpperCase() === fcId)
    if (fcMatched) return true

    return !!guestId && [
      normalized.operatorGuestId,
      normalized.guestId
    ].some(item => normalizeText(item).toUpperCase() === guestId)
  }

  return false
}

function buildGuestSubject(seed = {}) {
  const guestId = normalizeText(
    seed.guestId ||
    seed.guest_id ||
    seed.subjectId ||
    wx.getStorageSync(GUEST_ID_STORAGE_KEY) ||
    wx.getStorageSync("active_subject_id")
  )

  return {
    subjectType: "guest",
    subjectId: guestId || "guest",
    subjectName: normalizeText(seed.subjectName) || "普通用户",
    operatorFcId: ""
  }
}

function buildPersonalSubject(seed = {}) {
  const fcId = normalizeText(seed.fcId || getCurrentFcId())
  const nickname = normalizeText(seed.nickname || wx.getStorageSync("fc_nickname"))

  return {
    subjectType: "personal",
    subjectId: fcId,
    subjectName: nickname || "个人身份",
    operatorFcId: fcId
  }
}

function buildStoreSubject(record = {}, operatorFcId = "") {
  const subjectId = normalizeText(record.merchantId || record.storeId || record.id)
  const subjectName = normalizeText(record.shopName) || "我的店铺"
  const operatorGuestId = normalizeText(record.operatorGuestId || record.operator_guest_id || record.guestId || record.guest_id)
  const logoUrl = normalizeText(record.logoUrl || record.logo_url || record.storeLogoUrl || record.store_logo_url || record.shopLogoUrl || record.shop_logo_url)

  if (!subjectId) return null

  const subject = {
    subjectType: "store",
    subjectId,
    subjectName,
    storeId: normalizeText(record.storeId) || subjectId,
    merchantId: normalizeText(record.merchantId) || subjectId,
    ownerFcId: normalizeText(record.ownerFcId || record.fcId),
    operatorFcId: normalizeText(operatorFcId) || normalizeText(record.operatorFcId)
  }
  if (operatorGuestId) {
    subject.operatorGuestId = operatorGuestId
    subject.guestId = operatorGuestId
  }
  if (logoUrl) {
    subject.logoUrl = logoUrl
    subject.logo_url = logoUrl
  }
  return subject
}

function buildEntitySubject(record = {}) {
  const subjectId = normalizeText(record.entId || record.ent_id || record.subjectId)
  const subjectName = normalizeText(record.enterpriseName || record.enterprise_name || record.subjectName)
  const logoUrl = normalizeText(record.logoUrl || record.logo_url || record.storeLogoUrl || record.store_logo_url || record.shopLogoUrl || record.shop_logo_url)
  const operatorGuestId = normalizeText(
    record.guestId ||
      record.guest_id ||
      record.operatorGuestId ||
      record.operator_guest_id ||
      record.createdByGuestId ||
      record.created_by_guest_id
  )

  if (!subjectId || !subjectName) return null

  const subject = {
    subjectType: "entity",
    subjectId,
    subjectName,
    entId: subjectId,
    operatorRole: normalizeText(record.role || record.operatorRole),
    operatorFcId: normalizeText(record.fcId || record.fc_id || record.operatorFcId),
    operatorGuestId,
    operatorOpenid: normalizeText(record.operatorOpenid || record.operator_openid),
    approvedAt: record.qualificationApprovedAt || record.qualification_approved_at || record.approvedAt || record.approved_at || "",
    createdAt: record.createdAt || record.created_at || ""
  }
  if (logoUrl) {
    subject.logoUrl = logoUrl
    subject.logo_url = logoUrl
  }
  return subject
}

function buildSubjectOptions(userState = {}) {
  const operatorFcId = normalizeText(userState.fcId || getCurrentFcId())
  const merchantList = Array.isArray(userState.merchantList) ? userState.merchantList : []
  const personalSubject = normalizeSubject(buildPersonalSubject({
    fcId: operatorFcId,
    nickname: userState.nickname
  }))
  const lastEntitySubject = readLastEntitySubject()
  const storeSubjects = merchantList
    .filter(item => item && item.isActive && !item.isHunter)
    .map(item => buildStoreSubject(item, operatorFcId))
    .filter(Boolean)
  const options = [personalSubject].concat(storeSubjects).filter(Boolean)

  const lastEntityOwnerMatched = lastEntitySubject && operatorFcId && [
    lastEntitySubject.operatorFcId,
    lastEntitySubject.ownerFcId
  ].some(item => normalizeText(item).toUpperCase() === operatorFcId.toUpperCase())

  if (lastEntityOwnerMatched && !options.some(item => {
    return item.subjectType === lastEntitySubject.subjectType &&
      item.subjectId === lastEntitySubject.subjectId
  })) {
    options.push(lastEntitySubject)
  }

  return options
}

function readActiveSubject() {
  try {
    const subject = normalizeSubject(wx.getStorageSync(ACTIVE_SUBJECT_STORAGE_KEY))
    return subjectMatchesCurrentAccount(subject) ? subject : null
  } catch (error) {
    return null
  }
}

function writeActiveSubject(subject) {
  const normalized = attachCurrentAccountKey(subject)
  if (!normalized) return null

  wx.setStorageSync(ACTIVE_SUBJECT_STORAGE_KEY, normalized)
  if (normalized.subjectType === "entity" || normalized.subjectType === "store") {
    wx.setStorageSync(LAST_ENTITY_SUBJECT_STORAGE_KEY, normalized)
  } else if (normalized.subjectType === "personal") {
    wx.setStorageSync(LAST_PERSONAL_SUBJECT_STORAGE_KEY, normalized)
  }
  return normalized
}

function readLastPersonalSubject() {
  try {
    const subject = normalizeSubject(wx.getStorageSync(LAST_PERSONAL_SUBJECT_STORAGE_KEY))
    return subjectMatchesCurrentAccount(subject) ? subject : null
  } catch (error) {
    return null
  }
}

function readLastEntitySubject() {
  try {
    const subject = normalizeSubject(wx.getStorageSync(LAST_ENTITY_SUBJECT_STORAGE_KEY))
    return subjectMatchesCurrentAccount(subject) ? subject : null
  } catch (error) {
    return null
  }
}

function writeLastEntitySubject(subject) {
  const normalized = attachCurrentAccountKey(subject)
  if (!normalized) return null

  if (normalized.subjectType === "entity" || normalized.subjectType === "store") {
    wx.setStorageSync(LAST_ENTITY_SUBJECT_STORAGE_KEY, normalized)
    return normalized
  }

  return null
}

function buildSubjectCloudData(subject) {
  const normalized = normalizeSubject(subject)
  if (!normalized) return null

  return {
    current_active_subject: normalized,
    currentActiveSubject: normalized,
    active_subject_type: normalized.subjectType,
    activeSubjectType: normalized.subjectType,
    active_subject_id: normalized.subjectId,
    activeSubjectId: normalized.subjectId,
    active_subject_name: normalized.subjectName,
    activeSubjectName: normalized.subjectName,
    active_operator_fc_id: normalized.operatorFcId,
    activeOperatorFcId: normalized.operatorFcId,
    active_operator_guest_id: normalized.operatorGuestId || "",
    activeOperatorGuestId: normalized.operatorGuestId || "",
    active_store_id: normalized.storeId || "",
    activeStoreId: normalized.storeId || "",
    active_merchant_id: normalized.merchantId || "",
    activeMerchantId: normalized.merchantId || "",
    active_owner_fc_id: normalized.ownerFcId || "",
    activeOwnerFcId: normalized.ownerFcId || "",
    active_ent_id: normalized.entId || "",
    activeEntId: normalized.entId || "",
    active_operator_role: normalized.operatorRole || "",
    activeOperatorRole: normalized.operatorRole || "",
    active_operator_openid: normalized.operatorOpenid || "",
    activeOperatorOpenid: normalized.operatorOpenid || "",
    active_logo_url: normalized.logoUrl || "",
    activeLogoUrl: normalized.logoUrl || "",
    updated_at: new Date()
  }
}

function buildIdentityProfileQuery(fcId = "", guestId = "") {
  const identityId = normalizeText(fcId)
  const explicitGuestId = normalizeText(guestId)
  const safeFcId = !explicitGuestId && /^FC[-A-Z0-9]*$/i.test(identityId)
    ? identityId
    : (!explicitGuestId ? getCurrentFcId() : "")
  const safeGuestId = explicitGuestId ||
    (/^GUEST[-A-Z0-9]*$/i.test(identityId) ? identityId : "") ||
    getCurrentGuestId()

  if (safeFcId) return { fc_id: safeFcId }
  if (safeGuestId) return { guest_id: safeGuestId }
  return null
}

function buildIdentityProfileBaseData(query = {}) {
  if (query.fc_id) return { fc_id: query.fc_id }
  if (query.guest_id) return { guest_id: query.guest_id }
  return {}
}

function readSubjectFromProfile(profile = {}) {
  const embedded = normalizeSubject(profile.current_active_subject || profile.currentActiveSubject)
  if (embedded) return embedded

  return normalizeSubject({
    subjectType: profile.active_subject_type || profile.activeSubjectType,
    subjectId: profile.active_subject_id || profile.activeSubjectId,
    subjectName: profile.active_subject_name || profile.activeSubjectName,
    operatorFcId: profile.active_operator_fc_id || profile.activeOperatorFcId,
    operatorGuestId: profile.active_operator_guest_id || profile.activeOperatorGuestId,
    storeId: profile.active_store_id || profile.activeStoreId,
    merchantId: profile.active_merchant_id || profile.activeMerchantId,
    ownerFcId: profile.active_owner_fc_id || profile.activeOwnerFcId,
    entId: profile.active_ent_id || profile.activeEntId,
    operatorRole: profile.active_operator_role || profile.activeOperatorRole,
    operatorOpenid: profile.active_operator_openid || profile.activeOperatorOpenid,
    logoUrl: profile.active_logo_url || profile.activeLogoUrl
  })
}

async function readCloudActiveSubject(fcId = "", guestId = "") {
  const query = buildIdentityProfileQuery(fcId, guestId)
  if (!query) return null

  try {
    const res = await getDb().collection(USER_PROFILES_COLLECTION).where(query).limit(1).get()
    const list = Array.isArray(res.data) ? res.data : []
    return readSubjectFromProfile(list[0] || {})
  } catch (error) {
    console.error("读取云端当前身份失败：", error)
    return null
  }
}

async function writeCloudActiveSubject(subject, fcId = "", guestId = "") {
  const normalized = writeActiveSubject(subject)
  const data = buildSubjectCloudData(normalized)
  const explicitFcId = normalizeText(fcId)
  const explicitGuestId = normalizeText(guestId)
  const currentFcId = getCurrentFcId()
  const currentGuestId = getCurrentGuestId()
  const queryFcId = explicitFcId ||
    (!explicitGuestId && !currentGuestId ? currentFcId : "")
  const queryGuestId = explicitGuestId ||
    (!queryFcId ? currentGuestId : "")
  const query = buildIdentityProfileQuery(queryFcId, queryGuestId)

  if (!normalized || !query || !data) return normalized

  try {
    const collection = getDb().collection(USER_PROFILES_COLLECTION)
    const res = await collection.where(query).limit(1).get()
    const list = Array.isArray(res.data) ? res.data : []

    if (list.length) {
      await collection.doc(list[0]._id).update({ data })
      return normalized
    }

    await collection.add({
      data: Object.assign({
        created_at: new Date()
      }, buildIdentityProfileBaseData(query), data)
    })
  } catch (error) {
    console.error("保存云端当前身份失败：", error)
    throw error
  }

  return normalized
}

function findValidActiveSubject(savedSubject, subjectOptions) {
  const options = Array.isArray(subjectOptions) ? subjectOptions : []
  const fallback = options[0] || buildPersonalSubject()
  const normalizedSaved = normalizeSubject(savedSubject)

  if (!normalizedSaved) return fallback

  return options.find(item => {
    return item.subjectType === normalizedSaved.subjectType &&
      item.subjectId === normalizedSaved.subjectId
  }) || fallback
}

function getActiveSubject() {
  return readActiveSubject() || buildPersonalSubject()
}

function isStoreSubject(subject) {
  const normalized = normalizeSubject(subject)
  return !!normalized && normalized.subjectType === "store"
}

function isEntitySubject(subject) {
  const normalized = normalizeSubject(subject)
  return !!normalized && normalized.subjectType === "entity"
}

function isGuestSubject(subject) {
  const normalized = normalizeSubject(subject)
  return !!normalized && normalized.subjectType === "guest"
}

function buildStoreShareQuery(subject, scene) {
  const normalized = normalizeSubject(subject)
  if (!normalized || normalized.subjectType !== "store") return ""

  const storeId = normalizeText(normalized.storeId) || normalized.subjectId
  const merchantId = normalizeText(normalized.merchantId) || storeId
  const operatorFcId = normalizeText(normalized.operatorFcId || getCurrentFcId())
  const inviteScene = normalizeText(scene) || "merchant_store_share"

  return [
    "inviteOwnerType=store",
    `inviteOwnerId=${encodeURIComponent(storeId)}`,
    `storeId=${encodeURIComponent(storeId)}`,
    `merchantId=${encodeURIComponent(merchantId)}`,
    operatorFcId ? `operatorFcId=${encodeURIComponent(operatorFcId)}` : "",
    `inviteScene=${encodeURIComponent(inviteScene)}`
  ].filter(Boolean).join("&")
}

module.exports = {
  ACTIVE_SUBJECT_STORAGE_KEY,
  GUEST_ID_STORAGE_KEY,
  sanitizeCurrentAccountStorage,
  getCurrentAccountKey,
  normalizeSubject,
  buildGuestSubject,
  buildPersonalSubject,
  buildStoreSubject,
  buildEntitySubject,
  buildSubjectOptions,
  readActiveSubject,
  writeActiveSubject,
  readLastPersonalSubject,
  readLastEntitySubject,
  writeLastEntitySubject,
  readCloudActiveSubject,
  writeCloudActiveSubject,
  findValidActiveSubject,
  getActiveSubject,
  isStoreSubject,
  isEntitySubject,
  isGuestSubject,
  buildStoreShareQuery
}
