const USER_PROFILES_COLLECTION = "fc_user_profiles"
const REALNAME_COLLECTION = "fc_realname_verifications"
const MERCHANT_COLLECTION = "fc_merchants"
const ORDERS_COLLECTION = "orders"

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

function getLocalIdentity() {
  const app = typeof getApp === "function" ? getApp() : null
  const appOpenid = normalizeText(app && app.globalData && app.globalData.openid)

  return {
    fcId: normalizeText(wx.getStorageSync("fc_id")),
    openid: normalizeText(wx.getStorageSync("fc_openid") || wx.getStorageSync("openid") || appOpenid)
  }
}

function buildEmptyState(seed = {}) {
  return {
    fcId: normalizeText(seed.fcId),
    openid: normalizeText(seed.openid),
    nickname: "",
    avatarKey: "default",
    avatarUrl: "",
    userType: "user",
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

function isHunterRecord(record) {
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
  return {
    id: normalizeText(record._id),
    merchantId: normalizeText(record.merchant_id || record.store_id || record.merchantId),
    fcId: normalizeText(record.fc_id || record.fcId),
    shopName: normalizeText(record.shop_name || record.shopName),
    merchantType: normalizeText(record.merchant_type || record.merchantType),
    merchantKind: normalizeText(record.merchant_kind || record.merchantKind),
    status: normalizeText(record.merchant_status || record.status || record.application_status),
    isHunter: isHunterRecord(record),
    isActive: isActiveMerchantRecord(record)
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

  if (identity.openid) {
    return queryFirst(db, USER_PROFILES_COLLECTION, { _openid: identity.openid })
  }

  return null
}

async function fetchVerifyRecord(db, identity) {
  const query = { is_active: true, verify_status: "approved" }
  if (identity.fcId) {
    query.fc_id = identity.fcId
  } else if (identity.openid) {
    query._openid = identity.openid
  } else {
    return null
  }

  const res = await db.collection(REALNAME_COLLECTION).where(query).limit(20).get()
  const list = Array.isArray(res.data) ? res.data : []
  return pickLatest(list)
}

async function fetchMerchantList(db, identity) {
  const query = {}
  if (identity.fcId) {
    query.fc_id = identity.fcId
  } else if (identity.openid) {
    query._openid = identity.openid
  } else {
    return []
  }

  const res = await db.collection(MERCHANT_COLLECTION).where(query).limit(100).get()
  const list = Array.isArray(res.data) ? res.data : []
  return list.map(normalizeMerchantRecord)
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
  if (!identity.fcId) return []

  const [snakeList, camelList] = await Promise.all([
    fetchOrdersByField(db, "user_fc_id", identity.fcId),
    fetchOrdersByField(db, "userFcId", identity.fcId)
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
  const orders = await fetchUserOrders(db, identity)
  const purchaseCount = orders.length
  const pendingReviewCount = orders.filter(item => isOrderDone(item) && !isReviewDone(item)).length
  const completedReviewCount = orders.filter(item => isReviewDone(item)).length
  const recommendSuccessCount = orders.filter(item => isReviewDone(item) && hasRecommendReview(item)).length
  const inviteSuccessCount = await fetchInviteSuccessCount(db, identity)

  return {
    pendingReviewCount,
    completedReviewCount,
    purchaseCount,
    inviteSuccessCount,
    recommendSuccessCount
  }
}

function mergeCloudState(identity, profile, verifyRecord, merchantList, taskStats) {
  const activeMerchants = merchantList.filter(item => item.isActive)
  const activeHunter = activeMerchants.find(item => item.isHunter) || null
  const activeMerchant = activeMerchants.find(item => !item.isHunter) || null
  const verified = !!verifyRecord

  return {
    fcId: normalizeText((profile && profile.fc_id) || identity.fcId),
    openid: normalizeText(identity.openid),
    nickname: normalizeText(profile && profile.nickname),
    avatarKey: normalizeText(profile && (profile.avatar || profile.avatar_key)) || "default",
    avatarUrl: normalizeText(profile && (profile.avatar_url || profile.avatarUrl)),
    userType: normalizeText(profile && profile.user_type) || "user",
    isRoot: normalizeBool(profile && profile.is_root),
    verified,
    verifyStatus: verified ? "approved" : "",
    realname: normalizeText(verifyRecord && verifyRecord.realname),
    idNumber: normalizeText(verifyRecord && verifyRecord.id_number_raw),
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
  return cachedState || buildEmptyState(getLocalIdentity())
}

function getCachedAt() {
  return cachedAt
}

module.exports = {
  getLocalIdentity,
  refreshUserState,
  getCachedUserState,
  getCachedAt
}
