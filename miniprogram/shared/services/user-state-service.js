const USER_PROFILES_COLLECTION = "fc_user_profiles"
const REALNAME_COLLECTION = "fc_realname_verifications"
const MERCHANT_COLLECTION = "fc_merchants"
const ORDERS_COLLECTION = "orders"
const FORCE_VISITOR_MODE_KEY = "fc_force_visitor_mode"
const LOGIN_URL = "/pages/register/register"
const LAST_PERSONAL_LOGIN_NICKNAME_KEY = "last_personal_login_nickname"

let cachedState = null
let cachedAt = 0
let refreshPromise = null

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeStatus(value) {
  return normalizeText(value).toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_")
}

function normalizeBool(value) {
  return value === true || value === "true" || value === 1 || value === "1"
}

function isRealnameVerified(state = {}) {
  const status = normalizeStatus(state.verifyStatus || state.verify_status)
  return state.verified === true || status === "approved" || status === "verified"
}

function hasAccountSecurityFields(record = {}) {
  return !!(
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
      normalizeText(record.phone_hash) ||
      normalizeText(record.mobile_masked) ||
      normalizeText(record.phone_masked)
    )
  )
}

function isAccountSecurityCompleted(state = {}) {
  if (state.accountSecurityCompleted === true || state.account_security_completed === true) return true
  return isRealnameVerified(state) && !!(
    normalizeText(state.realname) &&
    (normalizeText(state.idNumber) || normalizeText(state.id_number_raw) || normalizeText(state.idNumberMasked)) &&
    (normalizeText(state.mobile) || normalizeText(state.phone) || normalizeText(state.mobileMasked) || normalizeText(state.phoneMasked))
  )
}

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

function buildFallbackAvatar(profile = {}, fcId = "") {
  const nickname = normalizeText(profile.nickname)
  const safeFcId = normalizeText(profile.fc_id || profile.fcId || fcId)
  const explicitText = normalizeText(profile.avatarText || profile.avatar_text)
  const nicknameChar = getFirstVisibleChar(nickname)
  const fcTail = safeFcId ? safeFcId.replace(/^FC-/i, "").slice(-2) : ""
  const avatarText = explicitText || nicknameChar || fcTail || "F"
  const colorSeed = nickname || safeFcId || avatarText
  const avatarColor = normalizeText(profile.avatarColor || profile.avatar_color) ||
    AVATAR_COLORS[hashText(colorSeed) % AVATAR_COLORS.length] ||
    "#1FAD83"

  return {
    avatarType: normalizeText(profile.avatarType || profile.avatar_type) || "letter",
    avatarText: avatarText.length === 1 ? avatarText.toUpperCase() : avatarText,
    avatarColor,
    avatarUrl: normalizeText(profile.avatarUrl || profile.avatar_url)
  }
}

function getLocalIdentity() {
  const app = typeof getApp === "function" ? getApp() : null
  const appOpenid = normalizeText(app && app.globalData && app.globalData.openid)
  const guestId = normalizeText(wx.getStorageSync("guest_id"))
  const fcId = guestId ? "" : normalizeText(wx.getStorageSync("fc_id"))

  return {
    fcId,
    guestId,
    openid: normalizeText(wx.getStorageSync("fc_openid") || wx.getStorageSync("openid") || appOpenid),
    identityType: normalizeText(wx.getStorageSync("identityType")),
    inviteStatus: normalizeText(wx.getStorageSync("inviteStatus")),
    bindStatus: normalizeText(wx.getStorageSync("bind_status"))
  }
}

function isForceVisitorMode() {
  if (wx.getStorageSync(FORCE_VISITOR_MODE_KEY) === true) {
    wx.removeStorageSync(FORCE_VISITOR_MODE_KEY)
  }
  return false
}

function clearForceVisitorMode() {
  wx.removeStorageSync(FORCE_VISITOR_MODE_KEY)
  clearCachedUserState()
}

function clearCachedUserState() {
  cachedState = null
  cachedAt = 0
  refreshPromise = null
}

function clearLocalIdentityState() {
  const nickname = normalizeText(
    wx.getStorageSync("fc_nickname") ||
    wx.getStorageSync("guest_nickname") ||
    wx.getStorageSync("fc_profile_nickname")
  )
  if (nickname) wx.setStorageSync(LAST_PERSONAL_LOGIN_NICKNAME_KEY, nickname)

  const identityKeys = [
    "guest_id",
    "fc_id",
    "fc_mid",
    "fc_openid",
    "fc_nickname",
    "guest_nickname",
    "fc_profile_nickname",
    "user_type",
    "is_root",
    "password_set",
    "current_upline_id",
    "upline_level_1_id",
    "upline_level_2_id",
    "fc_coin_balance",
    "guest_mode",
    "identityType",
    "inviteStatus",
    "bind_status",
    "current_active_subject",
    "last_personal_active_subject",
    "last_entity_active_subject",
    "active_subject_type",
    "active_subject_id",
    "active_subject_name",
    "current_ent_id",
    "pkgbase_current_merchant_id",
    "fc_current_store_id",
    "hunter_center_profile_snapshot_v1"
  ]
  identityKeys.forEach(key => wx.removeStorageSync(key))
  const storedKeys = (wx.getStorageInfoSync().keys || [])
  storedKeys
    .filter(key => /^fc_(profile|avatar)_/.test(key))
    .forEach(key => wx.removeStorageSync(key))
  clearCachedUserState()
}

function showRegisterGuide(options = {}) {
  const title = normalizeText(options.title) || "更多功能请先登录"
  const rawContent = normalizeText(options.content)
  const content = rawContent && rawContent !== title ? rawContent : ""
  const confirmText = normalizeText(options.confirmText) || "去登录"
  const cancelText = normalizeText(options.cancelText) || "先逛逛"

  const modalOptions = {
    title,
    showCancel: options.showCancel !== false,
    cancelText,
    confirmText,
    success(res) {
      if (!res || !res.confirm) return
      clearForceVisitorMode()
      wx.navigateTo({
        url: LOGIN_URL,
        fail() {
          wx.redirectTo({ url: LOGIN_URL })
        }
      })
    },
    fail() {
      wx.showToast({
        title,
        icon: "none"
      })
    }
  }

  if (content) {
    modalOptions.content = content
  }

  wx.showModal(modalOptions)
}

function buildEmptyState(seed = {}) {
  const fcId = normalizeText(seed.fcId)
  const guestId = normalizeText(seed.guestId)
  const openid = normalizeText(seed.openid)

  return {
    identityStatus: fcId ? "hasFcId" : (guestId ? "hasGuestId" : (openid ? "hasOpenid" : "visitor")),
    isVisitor: !openid && !fcId && !guestId,
    hasOpenid: !!openid,
    hasFcId: !!fcId,
    hasGuestId: !!guestId,
    hasMerchantAccess: false,
    hasMerchantApplication: false,
    fcId,
    guestId,
    openid,
    nickname: "",
    avatarKey: "default",
    avatarType: "letter",
    avatarText: fcId ? fcId.replace(/^FC-/i, "").slice(-2) : (guestId ? guestId.slice(-2) : "F"),
    avatarColor: "#1FAD83",
    avatarUrl: "",
    userType: "user",
    identityType: fcId ? normalizeText(seed.identityType) || "legacy" : "",
    inviteStatus: normalizeText(seed.inviteStatus),
    bindStatus: normalizeText(seed.bindStatus),
    isBasicIdentity: normalizeText(seed.identityType) === "basic",
    isRoot: false,
    verified: false,
    verifyStatus: "",
    realname: "",
    idNumber: "",
    hasHunter: false,
    hasMerchant: false,
    currentMerchantId: "",
    merchantList: [],
    taskStats: {
      pendingReviewCount: 0,
      completedReviewCount: 0,
      purchaseCount: 0,
      inviteSuccessCount: 0,
      recommendSuccessCount: 0
    }
  }
}

function pickLatest(list = []) {
  return list.slice().sort((a, b) => {
    const aTime = new Date(a.updated_at || a.created_at || 0).getTime()
    const bTime = new Date(b.updated_at || b.created_at || 0).getTime()
    return bTime - aTime
  })[0] || null
}

function hasStoreFeature(record) {
  if (!record || typeof record !== "object") return false

  const type = normalizeStatus(record.merchant_type || record.merchantType)
  const storeTypes = ["个人店", "单店", "连锁店_分店"]

  return !!(
    normalizeText(record.store_id || record.storeId) ||
    normalizeText(record.merchant_id || record.merchantId) ||
    normalizeText(record.shop_name || record.shopName) ||
    storeTypes.indexOf(type) !== -1
  )
}

function isHunterRecord(record) {
  if (hasStoreFeature(record)) return false

  const kind = normalizeStatus(record && record.merchant_kind)
  const type = normalizeStatus(record && record.merchant_type)
  return kind === "hunter" || type === "hunter"
}

function isActiveMerchantRecord(record) {
  if (!record || typeof record !== "object") return false
  if (normalizeBool(record.is_deleted || record.isDeleted)) return false
  if (record.is_active === true) return true

  const status = normalizeStatus(record.merchant_status || record.status || record.application_status)
  return status === "active" || status === "approved"
}

function normalizeMerchantRecord(record = {}) {
  const ownerFcId = normalizeText(record.owner_fc_id || record.ownerFcId)
  const operatorFcId = normalizeText(record.operator_fc_id || record.operatorFcId)

  return {
    id: normalizeText(record._id),
    merchantId: normalizeText(record.merchant_id || record.store_id || record.merchantId),
    fcId: normalizeText(record.fc_id || record.fcId),
    ownerFcId,
    operatorFcId,
    shopName: normalizeText(record.shop_name || record.shopName),
    merchantType: normalizeText(record.merchant_type || record.merchantType),
    merchantKind: normalizeText(record.merchant_kind || record.merchantKind),
    status: normalizeText(record.merchant_status || record.status || record.application_status),
    role: normalizeText(record.role),
    isHunter: isHunterRecord(record),
    isActive: isActiveMerchantRecord(record)
  }
}

function getMerchantDedupKey(record = {}) {
  return normalizeText(
    record.store_id ||
    record.storeId ||
    record.merchant_id ||
    record.merchantId ||
    record._id ||
    record.id
  )
}

function getMerchantRole(record = {}, fcId = "") {
  const safeFcId = normalizeText(fcId)
  if (!safeFcId) return ""

  if (normalizeText(record.owner_fc_id || record.ownerFcId) === safeFcId) return "owner"
  if (normalizeText(record.fc_id || record.fcId) === safeFcId) return "owner"
  if (normalizeText(record.operator_fc_id || record.operatorFcId) === safeFcId) return "operator"

  return ""
}

function getMerchantRank(record = {}) {
  if (!record || typeof record !== "object") return 0
  if (normalizeBool(record.is_deleted || record.isDeleted)) return 0
  if (isActiveMerchantRecord(record)) return 3

  const status = normalizeStatus(record.merchant_status || record.status || record.application_status)
  if (status === "pending" || status === "draft") return 1

  return 2
}

function mergeMerchantRecords(records = [], fcId = "") {
  const map = {}
  const order = []

  records.forEach(record => {
    const key = getMerchantDedupKey(record)
    if (!key) return

    const next = Object.assign({}, record, {
      role: getMerchantRole(record, fcId)
    })

    if (!map[key]) {
      map[key] = next
      order.push(key)
      return
    }

    if (getMerchantRank(next) > getMerchantRank(map[key])) {
      map[key] = next
    }
  })

  return order.map(key => map[key])
}

async function fetchMerchantsByField(db, field, value) {
  const safeValue = normalizeText(value)
  if (!safeValue) return []

  try {
    const res = await db.collection(MERCHANT_COLLECTION).where({
      [field]: safeValue
    }).limit(100).get()

    return Array.isArray(res.data) ? res.data : []
  } catch (error) {
    console.error(`按 ${field} 读取云端店铺失败：`, error)
    return []
  }
}

async function queryFirst(db, collectionName, query) {
  const res = await db.collection(collectionName).where(query).limit(1).get()
  const list = Array.isArray(res.data) ? res.data : []
  return list[0] || null
}

async function fetchUserProfile(db, identity) {
  if (identity.fcId) {
    const byFcId = await queryFirst(db, USER_PROFILES_COLLECTION, { fc_id: identity.fcId })
    if (byFcId) return byFcId
  }

  return null
}

async function fetchVerifyRecord(db, identity) {
  const query = { is_active: true, verify_status: "approved" }
  if (identity.fcId) {
    query.fc_id = identity.fcId
  } else if (identity.guestId) {
    query.guest_id = identity.guestId
  } else {
    return null
  }

  const res = await db.collection(REALNAME_COLLECTION).where(query).limit(20).get()
  const list = Array.isArray(res.data) ? res.data : []
  return pickLatest(list)
}

async function fetchMerchantList(db, identity) {
  if (identity.fcId) {
    const [byFcId, byOwnerFcId, byOperatorFcId] = await Promise.all([
      fetchMerchantsByField(db, "fc_id", identity.fcId),
      fetchMerchantsByField(db, "owner_fc_id", identity.fcId),
      fetchMerchantsByField(db, "operator_fc_id", identity.fcId)
    ])

    return mergeMerchantRecords(
      [].concat(byFcId, byOwnerFcId, byOperatorFcId),
      identity.fcId
    ).map(normalizeMerchantRecord)
  }

  return []
}

function isReviewDone(order) {
  const status = normalizeStatus(order && order.review_status)
  return status === "done" || status === "reviewed"
}

function isOrderDone(order) {
  const orderStatus = normalizeStatus(order && (order.order_status || order.orderStatus || order.statusKey))
  const shippingStatus = normalizeStatus(order && order.shipping_status)
  const verifyStatus = normalizeStatus(order && order.verify_status)
  return orderStatus === "done" ||
    orderStatus === "completed" ||
    shippingStatus === "received" ||
    verifyStatus === "verified"
}

function hasRecommendReview(order) {
  return normalizeStatus(order && order.review_level) === "recommend"
}

async function fetchOrdersByField(db, field, value) {
  const safeValue = normalizeText(value)
  if (!safeValue) return []

  const res = await db.collection(ORDERS_COLLECTION).where({
    [field]: safeValue
  }).limit(200).get()

  return Array.isArray(res.data) ? res.data : []
}

function dedupeById(list) {
  const map = {}

  ;(list || []).forEach(item => {
    const id = normalizeText(item && (item._id || item.id || item.order_no || item.orderNo))
    if (!id) return
    map[id] = item
  })

  return Object.keys(map).map(key => map[key])
}

async function fetchUserOrders(db, identity) {
  const identityId = identity.guestId || identity.fcId
  if (!identityId) return []
  const fields = identity.guestId
    ? ["user_guest_id", "userGuestId"]
    : ["user_fc_id", "userFcId"]

  const [snakeList, camelList] = await Promise.all([
    fetchOrdersByField(db, fields[0], identityId),
    fetchOrdersByField(db, fields[1], identityId)
  ])

  return dedupeById([].concat(snakeList, camelList))
}

async function fetchInviteSuccessCount(db, identity) {
  if (!identity.fcId) return 0

  try {
    const res = await db.collection(USER_PROFILES_COLLECTION).where({
      upline_level_1_id: identity.fcId
    }).limit(200).get()

    return Array.isArray(res.data) ? res.data.length : 0
  } catch (error) {
    console.error("读取云端邀请成功数失败：", error)
    return 0
  }
}

async function fetchTaskStats(db, identity) {
  const [orders, inviteSuccessCount] = await Promise.all([
    fetchUserOrders(db, identity),
    fetchInviteSuccessCount(db, identity)
  ])
  const purchaseCount = orders.length
  const pendingReviewCount = orders.filter(item => isOrderDone(item) && !isReviewDone(item)).length
  const completedReviewCount = orders.filter(item => isReviewDone(item)).length
  const recommendSuccessCount = orders.filter(item => isReviewDone(item) && hasRecommendReview(item)).length

  return {
    pendingReviewCount,
    completedReviewCount,
    purchaseCount,
    inviteSuccessCount,
    recommendSuccessCount
  }
}

function mergeCloudState(identity, profile, verifyRecord, merchantList, taskStats) {
  const fcId = normalizeText((profile && profile.fc_id) || identity.fcId)
  const guestId = normalizeText(identity.guestId)
  const openid = normalizeText(identity.openid)
  const identityType = normalizeText(profile && (profile.identityType || profile.identity_type)) ||
    normalizeText(wx.getStorageSync("identityType")) ||
    (fcId ? "legacy" : "")
  const inviteStatus = normalizeText(profile && (profile.inviteStatus || profile.invite_status)) ||
    normalizeText(wx.getStorageSync("inviteStatus"))
  const bindStatus = normalizeText(profile && (profile.bind_status || profile.bindStatus)) ||
    normalizeText(wx.getStorageSync("bind_status"))
  const avatarState = buildFallbackAvatar(profile || {}, fcId)
  const activeMerchants = merchantList.filter(item => item.isActive)
  const merchantAccessList = merchantList.filter(item => {
    return item &&
      !item.isHunter &&
      normalizeStatus(item.status) !== "rejected" &&
      normalizeStatus(item.status) !== "deleted"
  })
  const activeHunter = activeMerchants.find(item => item.isHunter) || null
  const activeMerchant = activeMerchants.find(item => !item.isHunter) || null
  const accountSecurityCompleted = !!verifyRecord && (
    verifyRecord.account_security_completed === true ||
    verifyRecord.accountSecurityCompleted === true ||
    hasAccountSecurityFields(verifyRecord)
  )
  const verified = !!verifyRecord

  return {
    identityStatus: fcId ? "hasFcId" : (guestId ? "hasGuestId" : (openid ? "hasOpenid" : "visitor")),
    isVisitor: !openid && !fcId && !guestId,
    hasOpenid: !!openid,
    hasFcId: !!fcId,
    hasGuestId: !!guestId,
    hasMerchantAccess: !!(fcId && merchantAccessList.length > 0),
    hasMerchantApplication: merchantAccessList.length > 0,
    fcId,
    guestId,
    openid,
    nickname: normalizeText(profile && profile.nickname),
    avatarKey: normalizeText(profile && (profile.avatar || profile.avatar_key)) || "default",
    avatarType: avatarState.avatarType,
    avatarText: avatarState.avatarText,
    avatarColor: avatarState.avatarColor,
    avatarUrl: avatarState.avatarUrl,
    userType: normalizeText(profile && profile.user_type) || "user",
    identityType,
    inviteStatus,
    bindStatus,
    isBasicIdentity: identityType === "basic",
    isRoot: normalizeBool(profile && profile.is_root),
    verified,
    accountSecurityCompleted,
    verifyStatus: verified ? "approved" : "",
    realname: normalizeText(verifyRecord && verifyRecord.realname),
    idNumber: normalizeText(verifyRecord && verifyRecord.id_number_raw),
    idNumberMasked: normalizeText(verifyRecord && verifyRecord.id_number_masked),
    mobile: normalizeText(verifyRecord && (verifyRecord.mobile || verifyRecord.phone)),
    mobileMasked: normalizeText(verifyRecord && (verifyRecord.mobile_masked || verifyRecord.phone_masked)),
    hasHunter: !!activeHunter,
    hasMerchant: !!activeMerchant,
    currentMerchantId: normalizeText(activeMerchant && activeMerchant.merchantId),
    merchantList,
    taskStats: Object.assign(buildEmptyState(identity).taskStats, taskStats || {})
  }
}

async function refreshUserState(options = {}) {
  if (refreshPromise) return refreshPromise

  refreshPromise = (async () => {
    const identity = Object.assign({}, getLocalIdentity(), options.identity || {})
    const emptyState = buildEmptyState(identity)

    if (!wx.cloud || typeof wx.cloud.database !== "function") {
      cachedState = emptyState
      cachedAt = Date.now()
      return cachedState
    }

    try {
      const db = wx.cloud.database()
      const profile = await fetchUserProfile(db, identity)
      const nextIdentity = {
        fcId: normalizeText((profile && profile.fc_id) || identity.fcId),
        guestId: normalizeText(identity.guestId),
        openid: identity.openid
      }
      const verifyRecord = await fetchVerifyRecord(db, nextIdentity)
      const [merchantList, taskStats] = await Promise.all([
        fetchMerchantList(db, nextIdentity),
        fetchTaskStats(db, nextIdentity)
      ])
      cachedState = Object.assign(emptyState, mergeCloudState(nextIdentity, profile, verifyRecord, merchantList, taskStats))
      cachedAt = Date.now()
      return cachedState
    } catch (error) {
      console.error("刷新云端用户状态失败：", error)
      cachedState = cachedState || emptyState
      cachedAt = Date.now()
      return cachedState
    }
  })().finally(() => {
    refreshPromise = null
  })

  return refreshPromise
}

function getCachedUserState() {
  if (isForceVisitorMode()) {
    return buildEmptyState({})
  }

  return cachedState || buildEmptyState(getLocalIdentity())
}

function getCachedAt() {
  return cachedAt
}

module.exports = {
  getLocalIdentity,
  refreshUserState,
  getCachedUserState,
  getCachedAt,
  clearCachedUserState,
  clearLocalIdentityState,
  isRealnameVerified,
  isAccountSecurityCompleted,
  isForceVisitorMode,
  clearForceVisitorMode,
  showRegisterGuide
}
