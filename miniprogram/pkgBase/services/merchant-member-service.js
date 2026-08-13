const merchantCloudService = require("./merchant-cloud-service")
const memberRuleService = require("./merchant-member-rule-service")
const activeSubjectService = require("../../shared/services/active-subject-service")

const TREASURE_ORDER_COLLECTION = "orders"
const RADAR_ORDER_COLLECTION = "fc_offline_activity_orders"
const RADAR_ACTIVITY_COLLECTION = "fc_offline_activities"
const ROLE_COLORS = ["#E95A4F", "#E9A23B", "#D7B53A", "#1FAD83", "#3E82D8", "#E978A7", "#6E5AA6", "#3F8F6B"]
const LEVEL_TAG_BLACKLIST = ["新客", "回头客", "老会员", "核心会员", "超级会员", "v1", "v2", "v3", "v4", "v5", "V1", "V2", "V3", "V4", "V5"]

const DEFAULT_MEMBER_LEVEL_RULES = [
  {
    levelIndex: 1,
    levelKey: "v1",
    levelName: "新客",
    minActionCount: 0,
    minPaidOrderCount: 0,
    minActivityCount: 0,
    minPaidAmount: 0,
    benefitsText: "",
    discountEnabled: false,
    discountRate: 10,
    discountPercent: 100,
    discountScope: "self_operated_goods",
    color: "#1FAD83"
  }
]

const db = wx.cloud.database()

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeStatus(value) {
  return normalizeText(value).toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_")
}

function normalizeNumber(value) {
  if (value === null || value === undefined) return 0
  const text = String(value).replace(/[^\d.-]/g, "")
  const num = Number(text)
  return Number.isFinite(num) ? num : 0
}

function toTimestamp(value) {
  if (!value) return 0
  if (typeof value === "number") return value
  if (value instanceof Date) return value.getTime()
  if (value && typeof value.getTime === "function") return value.getTime()
  if (value && typeof value.seconds === "number") return value.seconds * 1000
  if (value && typeof value._seconds === "number") return value._seconds * 1000

  const time = new Date(value).getTime()
  return Number.isFinite(time) ? time : 0
}

function getNowTime() {
  return Date.now()
}

function formatTimeText(value) {
  const time = toTimestamp(value)
  if (!time) return "暂无记录"

  const diff = getNowTime() - time
  const day = 24 * 60 * 60 * 1000
  if (diff >= 0 && diff < day) return "今天"
  if (diff >= day && diff < day * 2) return "昨天"
  if (diff >= day && diff < day * 31) return `${Math.floor(diff / day)} 天前`

  const date = new Date(time)
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const dayText = String(date.getDate()).padStart(2, "0")
  return `${date.getFullYear()}-${month}-${dayText}`
}

function getCurrentFcId() {
  return normalizeText(merchantCloudService.getCurrentFcId && merchantCloudService.getCurrentFcId())
}

function isStrictPartnerSubject() {
  const subject = activeSubjectService.readActiveSubject()
  return activeSubjectService.isEntitySubject(subject) || activeSubjectService.isStoreSubject(subject)
}

function getLockedStoreId(inputStoreId) {
  return (
    normalizeText(inputStoreId) ||
    normalizeText(merchantCloudService.getLocalMerchantId && merchantCloudService.getLocalMerchantId())
  )
}

function isCollectionNotExists(error) {
  const message = `${normalizeText(error && error.errMsg)} ${normalizeText(error && error.message)}`
  return message.includes("collection not exists") ||
    message.includes("Db or Table not exist") ||
    message.includes("DATABASE_COLLECTION_NOT_EXIST") ||
    normalizeText(error && error.errCode) === "-502005"
}

function getRecordId(record) {
  return normalizeText(record && (record._id || record.id || record.order_id || record.orderId || record.order_no || record.orderNo))
}

function dedupeRecords(list) {
  const map = {}
  ;(list || []).forEach(item => {
    const key = getRecordId(item)
    if (!key) return
    map[key] = item
  })
  return Object.keys(map).map(key => map[key])
}

async function queryCollectionByField(collection, field, value, limit = 200) {
  const safeValue = normalizeText(value)
  if (!safeValue) return []

  try {
    const res = await db.collection(collection).where({ [field]: safeValue }).limit(limit).get()
    return Array.isArray(res.data) ? res.data : []
  } catch (error) {
    if (!isCollectionNotExists(error)) {
      console.error(`读取会员来源失败：${collection}.${field}`, error)
    }
    return []
  }
}

function isForCurrentStore(record, storeId) {
  const safeStoreId = normalizeText(storeId)
  if (!record || !safeStoreId) return false

  const fields = [
    record.store_id,
    record.storeId,
    record.merchant_store_id,
    record.merchantStoreId,
    record.merchant_id,
    record.merchantId
  ]

  return fields.some(value => normalizeText(value) === safeStoreId)
}

function getTreasureOrderTime(order) {
  return order.paid_at ||
    order.pay_time ||
    order.payTime ||
    order.order_time ||
    order.orderTime ||
    order.created_at ||
    order.createdAt ||
    order.updated_at ||
    order.updatedAt ||
    order.updateTime
}

function getTreasureAmount(order) {
  return normalizeNumber(
    order.paid_amount ||
    order.paidAmount ||
    order.order_amount ||
    order.orderAmount ||
    order.total_amount ||
    order.totalAmount ||
    order.pay_amount ||
    order.payAmount ||
    order.amount ||
    order.price ||
    order.product_price ||
    order.productPrice
  )
}

function getTreasureTitle(order) {
  return normalizeText(
    order.product_title ||
    order.productTitle ||
    order.goods_name ||
    order.goodsName ||
    order.product_name ||
    order.productName ||
    order.title ||
    order.name
  ) || "未命名商品"
}

function getTreasureUserFcId(order) {
  return normalizeText(order.user_fc_id || order.userFcId || order.buyer_fc_id || order.buyerFcId || order.fc_id || order.fcId)
}

function getTreasureUserOpenid(order) {
  return normalizeText(order.user_openid || order.userOpenid || order.openid || order.open_id || order._openid)
}

function getTreasureUserId(order) {
  return normalizeText(order.user_id || order.userId || order.buyer_id || order.buyerId)
}

function getTreasureNickname(order) {
  return normalizeText(
    order.nickname ||
    order.user_nickname ||
    order.userNickname ||
    order.buyer_nickname ||
    order.buyerNickname ||
    order.buyer_name ||
    order.buyerName ||
    order.contact_name ||
    order.contactName
  )
}

function getTreasureAvatarUrl(order) {
  return normalizeText(
    order.avatar_url ||
    order.avatarUrl ||
    order.user_avatar_url ||
    order.userAvatarUrl ||
    order.avatar ||
    order.buyer_avatar_url ||
    order.buyerAvatarUrl
  )
}

function isOnlineGoodsOrder(order) {
  const orderType = normalizeStatus(order.order_type || order.orderType || order.product_type || order.productType || order.source_type || order.sourceType)
  const sourcePage = normalizeStatus(order.source_page || order.sourcePage)
  const sourceType = normalizeStatus(order.source_type || order.sourceType)
  const hasGoodsSnapshot = !!normalizeText(order.product_id || order.productId || order.goods_id || order.goodsId || order.product_title || order.goods_name)

  if (orderType.indexOf("activity") !== -1 || orderType.indexOf("ticket") !== -1 || orderType.indexOf("event") !== -1) return false
  if (sourcePage.indexOf("activity") !== -1 || sourceType.indexOf("activity") !== -1 || sourceType.indexOf("ticket") !== -1) return false
  return hasGoodsSnapshot || sourcePage === "product" || sourceType === "buy_now"
}

function isExcludedTreasureOrder(order) {
  const statuses = [
    order.order_status,
    order.orderStatus,
    order.status,
    order.pay_status,
    order.payStatus,
    order.payment_status,
    order.paymentStatus,
    order.refund_status,
    order.refundStatus,
    order.after_sale_status,
    order.afterSaleStatus,
    order.is_deleted === true ? "deleted" : "",
    order.isDeleted === true ? "deleted" : ""
  ].map(normalizeStatus)

  const excluded = ["canceled", "cancelled", "closed", "refunded", "refunding", "deleted", "failed", "已取消", "已关闭", "已退款"]
  return statuses.some(status => excluded.indexOf(status) !== -1)
}

function isCompletedTreasureOrder(order) {
  const orderStatus = normalizeStatus(order.order_status || order.orderStatus || order.status)
  const verifyStatus = normalizeStatus(order.verify_status || order.verifyStatus)
  const shippingStatus = normalizeStatus(order.shipping_status || order.shippingStatus)
  return orderStatus === "done" ||
    orderStatus === "completed" ||
    orderStatus === "finished" ||
    orderStatus === "已完成" ||
    verifyStatus === "verified" ||
    shippingStatus === "received"
}

function isPaidTreasureOrder(order) {
  const payStatus = normalizeStatus(order.pay_status || order.payStatus || order.payment_status || order.paymentStatus)
  return isCompletedTreasureOrder(order) || payStatus === "paid" || payStatus === "success" || payStatus === "paid_success"
}

async function fetchTreasureOrders(storeId) {
  const fields = ["store_id", "storeId", "merchant_store_id", "merchantStoreId", "merchant_id", "merchantId"]
  const results = await Promise.all(fields.map(field => queryCollectionByField(TREASURE_ORDER_COLLECTION, field, storeId)))

  return dedupeRecords([].concat(...results))
    .filter(item => isForCurrentStore(item, storeId))
    .filter(isOnlineGoodsOrder)
    .filter(item => !isExcludedTreasureOrder(item))
}

function getRadarActivityId(record) {
  return normalizeText(record.activityId || record.activity_id || record.id || record._id)
}

function isRadarActivityForStore(activity, storeId, currentFcId) {
  const safeStoreId = normalizeText(storeId)
  const safeFcId = normalizeText(currentFcId)

  const storeFields = [
    activity.merchantId,
    activity.merchant_id,
    activity.storeId,
    activity.store_id,
    activity.merchantStoreId,
    activity.merchant_store_id
  ]
  const fcFields = [
    activity.merchantFcId,
    activity.merchant_fc_id,
    activity.creatorFcId,
    activity.creator_fc_id,
    activity.fc_id,
    activity.fcId
  ]

  return storeFields.some(value => normalizeText(value) === safeStoreId) ||
    (!isStrictPartnerSubject() && !!safeFcId && fcFields.some(value => normalizeText(value) === safeFcId))
}

async function fetchStoreRadarActivityIds(storeId) {
  const currentFcId = getCurrentFcId()
  const storeFields = ["merchantId", "merchant_id", "storeId", "store_id", "merchantStoreId", "merchant_store_id"]
  const fcFields = !isStrictPartnerSubject() && currentFcId
    ? ["merchantFcId", "merchant_fc_id", "creatorFcId", "creator_fc_id", "fc_id", "fcId"]
    : []
  const fieldTasks = storeFields
    .map(field => queryCollectionByField(RADAR_ACTIVITY_COLLECTION, field, storeId, 100))
    .concat(fcFields.map(field => queryCollectionByField(RADAR_ACTIVITY_COLLECTION, field, currentFcId, 100)))
  const results = await Promise.all(fieldTasks)
  const activities = dedupeRecords([].concat(...results)).filter(item => isRadarActivityForStore(item, storeId, currentFcId))

  return activities.map(getRadarActivityId).filter(Boolean)
}

function getRadarUserFcId(order) {
  return normalizeText(order.participantFcId || order.participant_fc_id || order.user_fc_id || order.userFcId || order.fc_id || order.fcId)
}

function getRadarUserOpenid(order) {
  return normalizeText(order.participantOpenid || order.participant_openid || order.user_openid || order.userOpenid || order.openid || order.open_id || order._openid)
}

function getRadarUserId(order) {
  return normalizeText(order.participantUserId || order.participant_user_id || order.user_id || order.userId || order.buyer_id || order.buyerId)
}

function getRadarNickname(order) {
  return normalizeText(
    order.participantNickname ||
    order.participantName ||
    order.nickname ||
    order.nickName ||
    order.userName ||
    order.user_nickname ||
    order.userNickname
  )
}

function getRadarAvatarUrl(order) {
  return normalizeText(
    order.participantAvatarUrl ||
    order.participantAvatar ||
    order.avatarUrl ||
    order.avatar_url ||
    order.userAvatar ||
    order.userAvatarUrl
  )
}

function getRadarOrderTime(order) {
  return order.verifiedAt ||
    order.confirmedAt ||
    order.checkedInAt ||
    order.usedAt ||
    order.paidAt ||
    order.joinedAt ||
    order.createdAt ||
    order.created_at ||
    order.updatedAt ||
    order.updated_at
}

function getRadarAmount(order) {
  return normalizeNumber(order.amount == null || order.amount === "" ? order.price : order.amount)
}

function getRadarTitle(order) {
  return normalizeText(order.activityTitle || order.title || order.name) || "未命名活动"
}

function isExcludedRadarOrder(order) {
  const statuses = [
    order.payStatus,
    order.paymentStatus,
    order.orderStatus,
    order.joinStatus,
    order.confirmStatus,
    order.verifyStatus,
    order.refundStatus,
    order.status,
    order.orderDeletedAt ? "deleted" : "",
    order.isDeleted === true ? "deleted" : "",
    order.is_deleted === true ? "deleted" : ""
  ].map(normalizeStatus)

  const excluded = ["canceled", "cancelled", "closed", "refunded", "refunding", "failed", "deleted", "pending", "unpaid", "pending_payment", "已取消", "已退款", "待支付"]
  return statuses.some(status => excluded.indexOf(status) !== -1)
}

function hasRadarDoneSignal(order) {
  const statuses = [
    order.joinStatus,
    order.orderStatus,
    order.confirmStatus,
    order.verifyStatus,
    order.completionStatus,
    order.checkinStatus,
    order.status
  ].map(normalizeStatus)

  const done = ["joined", "completed", "verified", "done", "success", "open_pending", "已完成", "已到场", "已核销", "主办方确认"]
  return statuses.some(status => done.indexOf(status) !== -1) ||
    !!normalizeText(order.verifiedAt || order.confirmedAt || order.checkedInAt || order.usedAt)
}

function isValidRadarOrder(order) {
  if (!order || isExcludedRadarOrder(order)) return false

  const payStatus = normalizeStatus(order.payStatus || order.paymentStatus)
  const amount = getRadarAmount(order)
  const isPaidActivity = amount > 0 || normalizeStatus(order.participationType) === "presale"

  if (isPaidActivity) {
    return (payStatus === "paid" || payStatus === "success" || payStatus === "paid_success") && hasRadarDoneSignal(order)
  }

  return (payStatus === "free" || !payStatus) && hasRadarDoneSignal(order)
}

async function fetchRadarOrders(storeId) {
  const directFields = ["merchantId", "merchant_id", "storeId", "store_id", "merchantStoreId", "merchant_store_id"]
  const directResults = await Promise.all(directFields.map(field => queryCollectionByField(RADAR_ORDER_COLLECTION, field, storeId, 100)))
  const directOrders = [].concat(...directResults)
  const activityIds = await fetchStoreRadarActivityIds(storeId)
  const activityOrderTasks = []
  activityIds.forEach(activityId => {
    activityOrderTasks.push(queryCollectionByField(RADAR_ORDER_COLLECTION, "activityId", activityId, 100))
    activityOrderTasks.push(queryCollectionByField(RADAR_ORDER_COLLECTION, "activity_id", activityId, 100))
  })
  const activityOrderResults = await Promise.all(activityOrderTasks)
  const activityOrders = [].concat(...activityOrderResults)

  return dedupeRecords(directOrders.concat(activityOrders)).filter(isValidRadarOrder)
}

function getAvatarText(source) {
  const text = normalizeText(source || "客")
  return text.charAt(0) || "客"
}

function getAvatarColor(seed) {
  const text = normalizeText(seed || "客")
  let hash = 0
  for (let index = 0; index < text.length; index += 1) {
    hash = (hash * 31 + text.charCodeAt(index)) % ROLE_COLORS.length
  }
  return ROLE_COLORS[hash]
}

function getMemberKey(seed) {
  return seed.userFcId || seed.userOpenid || seed.userId || seed.fallbackKey || seed.nickname
}

function getMemberIdentityKeys(seed) {
  return [
    seed.userFcId,
    seed.userOpenid,
    seed.userId
  ].map(normalizeText).filter(Boolean)
}

function findExistingMemberKey(map, seed) {
  const preferredKey = getMemberKey(seed)
  if (preferredKey && map[preferredKey]) return preferredKey

  const identityKeys = getMemberIdentityKeys(seed)
  if (!identityKeys.length) return ""

  return Object.keys(map).find(key => {
    const member = map[key]
    if (!member) return false

    const memberKeys = getMemberIdentityKeys(member)
    return identityKeys.some(identityKey => memberKeys.indexOf(identityKey) !== -1)
  }) || ""
}

function getOrCreateMember(map, seed) {
  const existingKey = findExistingMemberKey(map, seed)
  if (existingKey) return map[existingKey]

  const key = getMemberKey(seed)
  if (!key) return null

  map[key] = createEmptyMember(seed)
  return map[key]
}

function pickLevel(member, rules = DEFAULT_MEMBER_LEVEL_RULES) {
  const sortedRules = rules.slice().sort((a, b) => b.levelIndex - a.levelIndex)
  return sortedRules.find(rule => {
    return (Number(rule.minActionCount || 0) > 0 && member.validActionCount >= Number(rule.minActionCount || 0)) ||
      (Number(rule.minPaidOrderCount || 0) > 0 && member.paidOrderCount >= Number(rule.minPaidOrderCount || 0)) ||
      (Number(rule.minActivityCount || 0) > 0 && member.radarActivityCount >= Number(rule.minActivityCount || 0)) ||
      (Number(rule.minPaidAmount || 0) > 0 && member.totalPaidAmount >= Number(rule.minPaidAmount || 0))
  }) || rules[0]
}

function getLevelCards(members, rules = DEFAULT_MEMBER_LEVEL_RULES) {
  return rules.map(rule => ({
    levelIndex: rule.levelIndex,
    levelKey: rule.levelKey,
    levelName: rule.levelName,
    levelDisplayName: `V${rule.levelIndex} ${rule.levelName}`,
    desc: [
      Number(rule.minPaidOrderCount || 0) > 0 ? `购买 ${rule.minPaidOrderCount} 次` : "",
      Number(rule.minActivityCount || 0) > 0 ? `活动 ${rule.minActivityCount} 次` : "",
      Number(rule.minPaidAmount || 0) > 0 ? `消费满 ${rule.minPaidAmount}` : ""
    ].filter(Boolean).join(" / "),
    color: rule.color,
    count: members.filter(member => member.levelIndex === rule.levelIndex).length
  }))
}

function isLevelTag(tag) {
  const text = normalizeText(tag)
  if (!text) return true
  return LEVEL_TAG_BLACKLIST.indexOf(text) !== -1
}

function filterBusinessTags(tags) {
  const seen = {}
  return (tags || []).map(normalizeText).filter(tag => {
    if (!tag || isLevelTag(tag) || seen[tag]) return false
    seen[tag] = true
    return true
  })
}

function buildTags(member) {
  const tags = []
  if (member.lastActionTimestamp && getNowTime() - member.lastActionTimestamp <= 7 * 24 * 60 * 60 * 1000) tags.push("最近活跃")
  if (member.lastActionTimestamp && getNowTime() - member.lastActionTimestamp > 30 * 24 * 60 * 60 * 1000) tags.push("可回访")
  if (member.treasureOrderCount >= 2) tags.push("常买商品")
  if (member.radarActivityCount >= 2) tags.push("常来活动")
  if (member.totalPaidAmount >= 500) tags.push("高价值")
  return filterBusinessTags(tags)
}

function createEmptyMember(seed) {
  return {
    userId: seed.userId,
    userFcId: seed.userFcId,
    userOpenid: seed.userOpenid,
    nickname: seed.nickname,
    avatarUrl: seed.avatarUrl,
    orderCount: 0,
    paidOrderCount: 0,
    activityCount: 0,
    validActionCount: 0,
    totalPaidAmount: 0,
    treasureOrderCount: 0,
    radarActivityCount: 0,
    lastActionAt: "",
    lastActionTimestamp: 0,
    lastActionTitle: "",
    lastActionType: "",
    firstActionTimestamp: 0,
    manualLevelOverride: false,
    manualLevelKey: "",
    manualLevelName: "",
    recentOrders: [],
    recentActivities: []
  }
}

function touchMember(member, action) {
  const timestamp = toTimestamp(action.time)

  member.validActionCount += 1
  if (!member.firstActionTimestamp || (timestamp && timestamp < member.firstActionTimestamp)) {
    member.firstActionTimestamp = timestamp
  }

  if (timestamp >= member.lastActionTimestamp) {
    member.lastActionTimestamp = timestamp
    member.lastActionAt = action.time || ""
    member.lastActionTitle = action.title
    member.lastActionType = action.type
  }
}

function pushTreasureOrder(map, order) {
  const seed = {
    userFcId: getTreasureUserFcId(order),
    userOpenid: getTreasureUserOpenid(order),
    userId: getTreasureUserId(order),
    nickname: getTreasureNickname(order),
    avatarUrl: getTreasureAvatarUrl(order),
    fallbackKey: `treasure_${getRecordId(order)}`
  }
  const key = getMemberKey(seed)
  if (!key) return

  const member = getOrCreateMember(map, seed)
  if (!member) return
  const orderTime = getTreasureOrderTime(order)
  const amount = getTreasureAmount(order)
  const isPaid = isPaidTreasureOrder(order)

  member.userFcId = member.userFcId || seed.userFcId
  member.userOpenid = member.userOpenid || seed.userOpenid
  member.userId = member.userId || seed.userId
  member.nickname = member.nickname || seed.nickname
  member.avatarUrl = member.avatarUrl || seed.avatarUrl
  member.orderCount += 1
  member.treasureOrderCount += 1
  if (isPaid) {
    member.paidOrderCount += 1
    member.totalPaidAmount += amount
  }

  member.recentOrders.push({
    id: getRecordId(order),
    title: getTreasureTitle(order),
    amount,
    timeText: formatTimeText(orderTime),
    timestamp: toTimestamp(orderTime),
    isPaid
  })
  touchMember(member, {
    type: "treasure",
    title: getTreasureTitle(order),
    time: orderTime
  })
}

function pushRadarOrder(map, order) {
  const seed = {
    userFcId: getRadarUserFcId(order),
    userOpenid: getRadarUserOpenid(order),
    userId: getRadarUserId(order),
    nickname: getRadarNickname(order),
    avatarUrl: getRadarAvatarUrl(order),
    fallbackKey: `radar_${getRecordId(order)}`
  }
  const key = getMemberKey(seed)
  if (!key) return

  const member = getOrCreateMember(map, seed)
  if (!member) return
  const activityTime = getRadarOrderTime(order)
  const amount = getRadarAmount(order)

  member.userFcId = member.userFcId || seed.userFcId
  member.userOpenid = member.userOpenid || seed.userOpenid
  member.userId = member.userId || seed.userId
  member.nickname = member.nickname || seed.nickname
  member.avatarUrl = member.avatarUrl || seed.avatarUrl
  member.activityCount += 1
  member.radarActivityCount += 1
  member.totalPaidAmount += amount
  if (amount > 0) member.paidOrderCount += 1

  member.recentActivities.push({
    id: getRecordId(order),
    title: getRadarTitle(order),
    amount,
    timeText: formatTimeText(activityTime),
    timestamp: toTimestamp(activityTime),
    statusText: normalizeText(order.verifyStatus || order.confirmStatus || order.joinStatus || order.orderStatus) || "已参与"
  })
  touchMember(member, {
    type: "radar",
    title: getRadarTitle(order),
    time: activityTime
  })
}

function normalizeMember(key, raw, levelRules = DEFAULT_MEMBER_LEVEL_RULES) {
  const totalPaidAmount = Number(raw.totalPaidAmount.toFixed(2))
  const autoLevel = pickLevel(Object.assign({}, raw, { totalPaidAmount }), levelRules)
  const manualLevelOverride = raw.manualLevelOverride === true
  const manualLevelKey = normalizeText(raw.manualLevelKey)
  const manualLevelName = normalizeText(raw.manualLevelName)
  const manualLevel = manualLevelOverride
    ? (levelRules.find(rule => normalizeText(rule.levelKey) === manualLevelKey) || null)
    : null
  const level = manualLevel || autoLevel
  const nickname = normalizeText(raw.nickname) || "匿名买家"
  const lastActionText = formatTimeText(raw.lastActionAt)
  const sourceSummary = {
    treasureText: `线上购买 ${raw.treasureOrderCount} 次`,
    radarText: `线下活动 ${raw.radarActivityCount} 次`,
    actionText: `有效互动 ${raw.validActionCount} 次`
  }
  const member = Object.assign({}, raw, {
    id: key,
    nickname,
    avatarText: getAvatarText(nickname || raw.userFcId || raw.userOpenid),
    avatarColor: getAvatarColor(nickname || raw.userFcId || raw.userOpenid),
    levelIndex: level.levelIndex,
    levelKey: level.levelKey,
    levelName: manualLevelOverride && manualLevelName ? manualLevelName : level.levelName,
    levelDisplayName: `V${level.levelIndex} ${manualLevelOverride && manualLevelName ? manualLevelName : level.levelName}`,
    autoLevelIndex: autoLevel.levelIndex,
    autoLevelKey: autoLevel.levelKey,
    autoLevelName: autoLevel.levelName,
    manualLevelOverride,
    manualLevelKey,
    manualLevelName,
    totalPaidAmount,
    repurchaseCount: Math.max(0, raw.validActionCount - 1),
    lastActionText,
    lastOrderText: lastActionText,
    lastOrderAt: raw.lastActionAt,
    lastOrderId: "",
    lastOrderTitle: raw.lastActionTitle,
    sourceSummary,
    isCoreMember: level.levelIndex >= 4 || level.levelKey === "v4" || level.levelKey === "v5",
    isPotentialLost: !!(raw.lastActionTimestamp && getNowTime() - raw.lastActionTimestamp > 30 * 24 * 60 * 60 * 1000),
    benefitLogs: [],
    note: "真实订单和活动记录自动汇总，手动备注下一步接入。"
  })

  const latestOrder = raw.recentOrders.slice().sort((a, b) => b.timestamp - a.timestamp)[0]
  if (latestOrder) {
    member.lastOrderId = latestOrder.id
    member.lastOrderTitle = latestOrder.title
  }

  member.recentOrders = raw.recentOrders.sort((a, b) => b.timestamp - a.timestamp).slice(0, 5)
  member.recentActivities = raw.recentActivities.sort((a, b) => b.timestamp - a.timestamp).slice(0, 5)
  member.tags = buildTags(member)
  return member
}

function aggregateMembers(treasureOrders, radarOrders, levelRules = DEFAULT_MEMBER_LEVEL_RULES) {
  const map = {}
  ;(treasureOrders || []).forEach(order => pushTreasureOrder(map, order))
  ;(radarOrders || []).forEach(order => pushRadarOrder(map, order))

  return Object.keys(map).map(key => normalizeMember(key, map[key], levelRules)).sort((a, b) => {
    if (b.levelIndex !== a.levelIndex) return b.levelIndex - a.levelIndex
    return b.lastActionTimestamp - a.lastActionTimestamp
  })
}

function buildTodayCards(members) {
  const sevenDays = 7 * 24 * 60 * 60 * 1000
  const thirtyDays = 30 * 24 * 60 * 60 * 1000
  const now = getNowTime()

  return [
    {
      key: "newMembers",
      label: "新增会员",
      value: members.filter(member => member.firstActionTimestamp && now - member.firstActionTimestamp <= sevenDays).length,
      tone: "blue"
    },
    {
      key: "repeatOrders",
      label: "回头客下单/参与",
      value: members.filter(member => member.levelIndex >= 2).length,
      tone: "green"
    },
    {
      key: "potentialLost",
      label: "可能流失",
      value: members.filter(member => member.lastActionTimestamp && now - member.lastActionTimestamp > thirtyDays).length,
      tone: "red"
    },
    {
      key: "coreMembers",
      label: "核心会员",
      value: members.filter(member => member.levelIndex >= 4 || member.levelKey === "v4" || member.levelKey === "v5").length,
      tone: "purple"
    }
  ]
}

function buildReminders(members) {
  const lostCount = members.filter(member => member.isPotentialLost && member.levelIndex >= 3).length
  const coreRecentCount = members.filter(member => member.isCoreMember && member.lastActionTimestamp && getNowTime() - member.lastActionTimestamp <= 7 * 24 * 60 * 60 * 1000).length
  const followCount = members.filter(member => member.tags.indexOf("可回访") !== -1).length

  return [
    {
      id: "reminder_lost",
      title: `${lostCount} 位老会员 30 天没回来`,
      desc: lostCount ? "适合做一次温和回访。" : "暂时没有明显流失提醒。",
      tone: "red"
    },
    {
      id: "reminder_core",
      title: `${coreRecentCount} 位核心会员最近活跃`,
      desc: coreRecentCount ? "可以记下偏好，准备下次服务。" : "核心会员最近暂无新行为。",
      tone: "green"
    },
    {
      id: "reminder_follow",
      title: `${followCount} 位会员需要回访`,
      desc: followCount ? "先处理体验，再谈复购。" : "当前回访压力不高。",
      tone: "yellow"
    }
  ]
}

function buildEmptyArchive(storeId, hasStoreContext) {
  return {
    source: "treasure_radar",
    hasStoreContext,
    storeId: normalizeText(storeId),
    todayCards: buildTodayCards([]),
    levelCards: getLevelCards([]),
    reminders: buildReminders([]),
    members: []
  }
}

async function getMerchantMemberArchive(params = {}) {
  const storeId = getLockedStoreId(params.storeId)
  if (!storeId) return buildEmptyArchive("", false)

  let levelRules = Array.isArray(params.levelRules) && params.levelRules.length
    ? params.levelRules
    : null

  if (!levelRules) {
    try {
      const ruleConfig = await memberRuleService.getStoreMemberRules({ storeId })
      levelRules = ruleConfig &&
        ruleConfig.auto_upgrade_enabled !== false &&
        Array.isArray(ruleConfig.levelRules) &&
        ruleConfig.levelRules.length
        ? ruleConfig.levelRules
        : DEFAULT_MEMBER_LEVEL_RULES
    } catch (error) {
      console.error("读取会员等级自定义规则失败，已使用默认规则：", error)
      levelRules = DEFAULT_MEMBER_LEVEL_RULES
    }
  }

  const [treasureOrders, radarOrders] = await Promise.all([
    fetchTreasureOrders(storeId),
    fetchRadarOrders(storeId)
  ])
  const members = aggregateMembers(treasureOrders, radarOrders, levelRules)

  return {
    source: "treasure_radar",
    hasStoreContext: true,
    storeId,
    todayCards: buildTodayCards(members),
    levelCards: getLevelCards(members, levelRules),
    reminders: buildReminders(members),
    members
  }
}

async function getMerchantMemberById(id, params = {}) {
  const safeId = normalizeText(id)
  if (!safeId) return null

  const archive = await getMerchantMemberArchive(params)
  const decodedId = decodeURIComponent(safeId)
  return (archive.members || []).find(member => {
    return member.id === safeId ||
      member.id === decodedId ||
      member.userFcId === decodedId ||
      member.userOpenid === decodedId ||
      member.userId === decodedId
  }) || null
}

module.exports = {
  DEFAULT_MEMBER_LEVEL_RULES,
  getMerchantMemberArchive,
  getMerchantMemberById
}
