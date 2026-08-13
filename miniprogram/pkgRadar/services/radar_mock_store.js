const OFFLINE_ACTIVITY_COLLECTION = "fc_offline_activities"
const radarActivitySpec = require("../../shared/services/radar_activity_spec")

const USE_RADAR_MOCK_DATA = false
const PUBLIC_ACTIVITY_STATUSES = ["published", "enrolling", "upcoming", "ongoing"]

const CURRENT_USER_ID = "mock_current_user"
const CURRENT_USER_NAME = "我"

const ACTIVITY_STATUS = {
  ONGOING: "ongoing",
  UPCOMING: "upcoming",
  ENROLLING: "enrolling",
  FULL: "full",
  ENDED: "ended"
}

const ACTIVITY_STATUS_TEXT_MAP = {
  [ACTIVITY_STATUS.ONGOING]: "正在进行",
  [ACTIVITY_STATUS.UPCOMING]: "即将开始",
  [ACTIVITY_STATUS.ENROLLING]: "报名中",
  [ACTIVITY_STATUS.FULL]: "已满员",
  [ACTIVITY_STATUS.ENDED]: "已结束"
}

const JOIN_STATUS = {
  JOINED: "joined"
}

const CATEGORY_FILTERS = [
  { id: "all", name: "全部" }
].concat(
  radarActivitySpec.CATEGORY_OPTIONS.map(item => ({
    id: item.id,
    name: item.text
  }))
)

const FILTERS = [
  { id: "all", name: "全部" },
  { id: "available", name: "可参加" }
]

const SEED_ACTIVITIES = [
  {
    id: "radar_event_001",
    coverImage: "",
    coverTheme: "festival",
    coverLabel: "MALL FEST",
    coverWord: "FEST",
    title: "商场周年灯光巡游夜",
    summary: "商场连廊巡游、互动盖章和夜间抽奖一次串起来，适合周末到店打卡。",
    activityType: "festival",
    activityCategory: "festival",
    joinMode: "free_signup",
    startTime: "2026-05-01T19:00:00+08:00",
    endTime: "2026-05-01T21:30:00+08:00",
    venueName: "天街购物中心",
    district: "东城商圈",
    organizer: "天街购物中心",
    fee: "免费报名",
    capacity: 180,
    joinedCount: 96,
    deadline: "5月1日 17:00",
    reward: "参与完成巡游打卡后可写入活动记录",
    status: ACTIVITY_STATUS.ENROLLING,
    tags: ["商场活动", "夜间", "适合打卡"],
    joins: [
      {
        id: "join_seed_001",
        activityId: "radar_event_001",
        userId: "mock_user_a",
        userName: "安安",
        count: 1,
        contact: "安安",
        phone: "138****0001",
        remark: "",
        status: JOIN_STATUS.JOINED,
        createdAt: "45 分钟前"
      },
      {
        id: "join_seed_002",
        activityId: "radar_event_001",
        userId: "mock_user_b",
        userName: "小周",
        count: 2,
        contact: "小周",
        phone: "138****0002",
        remark: "全家一起到场",
        status: JOIN_STATUS.JOINED,
        createdAt: "18 分钟前"
      }
    ]
  },
  {
    id: "radar_event_002",
    coverImage: "",
    coverTheme: "coffee",
    coverLabel: "COFFEE LAB",
    coverWord: "BREW",
    title: "手冲咖啡新手体验课",
    summary: "店员带着试豆、磨豆和冲煮，新手第一次来也能轻松跟上。",
    activityType: "store",
    activityCategory: "store",
    joinMode: "relay_signup",
    startTime: "2026-05-12T15:00:00+08:00",
    endTime: "2026-05-12T16:30:00+08:00",
    venueName: "街角咖啡实验室",
    district: "青年路附近",
    organizer: "街角咖啡实验室",
    fee: "39 元 / 人",
    capacity: 16,
    joinedCount: 7,
    deadline: "5月12日 12:00",
    reward: "成功邀友接龙后可得店内饮品券",
    status: ACTIVITY_STATUS.ENROLLING,
    tags: ["到店体验", "新手友好", "需付费"],
    joins: [
      {
        id: "join_seed_003",
        activityId: "radar_event_002",
        userId: "mock_user_c",
        userName: "小满",
        count: 1,
        contact: "小满",
        phone: "138****0003",
        remark: "",
        status: JOIN_STATUS.JOINED,
        createdAt: "刚刚"
      }
    ]
  },
  {
    id: "radar_event_003",
    coverImage: "",
    coverTheme: "sale",
    coverLabel: "FLASH SALE",
    coverWord: "SALE",
    title: "门店夜场秒杀专场",
    summary: "限时折扣、到店抽券和整点加码同场进行，适合下班顺路来逛。",
    activityType: "promotion",
    activityCategory: "promotion",
    joinMode: "direct",
    startTime: "2026-05-14T18:00:00+08:00",
    endTime: "2026-05-14T21:00:00+08:00",
    venueName: "好物生活馆",
    district: "滨江广场",
    organizer: "好物生活馆",
    fee: "免费",
    capacity: 300,
    joinedCount: 128,
    deadline: "当天可直接到场",
    reward: "到场核销后自动记入活动记录",
    status: ACTIVITY_STATUS.UPCOMING,
    tags: ["限时", "商场活动", "夜间"],
    joins: [
      {
        id: "join_seed_004",
        activityId: "radar_event_003",
        userId: CURRENT_USER_ID,
        userName: CURRENT_USER_NAME,
        count: 1,
        contact: "我",
        phone: "138****8888",
        remark: "下班后顺路去",
        status: JOIN_STATUS.JOINED,
        createdAt: "2 小时前"
      }
    ]
  },
  {
    id: "radar_event_004",
    coverImage: "",
    coverTheme: "park",
    coverLabel: "OUTDOOR DAY",
    coverWord: "OUT",
    title: "河岸骑行补给站活动",
    summary: "商家在骑行路线设置补给站、小游戏和集章点，适合周末结伴参加。",
    activityType: "outdoor",
    activityCategory: "outdoor",
    joinMode: "direct",
    startTime: "2026-05-18T08:30:00+08:00",
    endTime: "2026-05-18T11:30:00+08:00",
    venueName: "滨河骑行驿站",
    district: "北岸绿道",
    organizer: "滨河骑行驿站",
    fee: "免费到场",
    capacity: 120,
    joinedCount: 42,
    deadline: "当天可直接到场",
    reward: "完成路线打卡后记入户外活动记录",
    status: ACTIVITY_STATUS.ONGOING,
    tags: ["免费", "周末", "户外"],
    joins: []
  },
  {
    id: "radar_event_005",
    coverImage: "",
    coverTheme: "museum",
    coverLabel: "EXHIBITION",
    coverWord: "ART",
    title: "城市影像夜场导览",
    summary: "策展人带看重点展区，适合想慢慢逛展和拍照打卡的人。",
    activityType: "exhibit",
    activityCategory: "exhibit",
    joinMode: "reservation",
    startTime: "2026-05-20T19:00:00+08:00",
    endTime: "2026-05-20T20:30:00+08:00",
    venueName: "城市影像馆",
    district: "天府广场附近",
    organizer: "城市影像馆",
    fee: "免费预约",
    capacity: 40,
    joinedCount: 16,
    deadline: "5月20日 16:00",
    reward: "入场核验后自动归档到 Radar 活动记录",
    status: ACTIVITY_STATUS.ENROLLING,
    tags: ["需预约", "适合打卡", "夜间"],
    joins: []
  },
  {
    id: "radar_event_006",
    coverImage: "",
    coverTheme: "game",
    coverLabel: "SOCIAL CLUB",
    coverWord: "MEET",
    title: "桌游店新客破冰夜",
    summary: "商家组织四人轻桌游和自我介绍轮，让第一次来的用户也能快速融入。",
    activityType: "social",
    activityCategory: "social",
    joinMode: "free_signup",
    startTime: "2026-05-22T19:30:00+08:00",
    endTime: "2026-05-22T21:30:00+08:00",
    venueName: "夜灯桌游社",
    district: "南桥巷",
    organizer: "夜灯桌游社",
    fee: "免费报名",
    capacity: 24,
    joinedCount: 11,
    deadline: "5月22日 17:30",
    reward: "完成到场签到后可生成社交活动记录",
    status: ACTIVITY_STATUS.UPCOMING,
    tags: ["社交友好", "新手友好", "夜间"],
    joins: []
  },
  {
    id: "radar_event_007",
    coverImage: "",
    coverTheme: "family",
    coverLabel: "KIDS BAKERY",
    coverWord: "KIDS",
    title: "亲子烘焙小小主厨课",
    summary: "家长和孩子一起做饼干、打卡拍照，适合周末亲子到店体验。",
    activityType: "family",
    activityCategory: "family",
    joinMode: "reservation",
    startTime: "2026-05-24T10:30:00+08:00",
    endTime: "2026-05-24T12:00:00+08:00",
    venueName: "甜甜烘焙工坊",
    district: "万象城",
    organizer: "甜甜烘焙工坊",
    fee: "98 元 / 组",
    capacity: 12,
    joinedCount: 12,
    deadline: "5月23日 20:00",
    reward: "到场后生成亲子活动记录并可领取合影小卡",
    status: ACTIVITY_STATUS.FULL,
    tags: ["适合亲子", "周末", "需预约"],
    joins: []
  }
]

let memoryState = null

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function isLocalActivityImagePath(value) {
  const text = String(value || "").trim()
  return (
    text.includes("__tmp__") ||
    text.indexOf("wxfile://") === 0 ||
    text.indexOf("http://127.0.0.1") === 0 ||
    text.indexOf("http://tmp/") === 0 ||
    text.indexOf("https://tmp/") === 0 ||
    text.indexOf("tmp/") === 0 ||
    text.indexOf("/tmp/") === 0 ||
    text.indexOf("http://usr/") === 0 ||
    text.indexOf("https://usr/") === 0 ||
    text.indexOf("blob:") === 0
  )
}

function sanitizeActivityImagePath(value) {
  const text = String(value || "").trim()
  return text && !isLocalActivityImagePath(text) ? text : ""
}

function normalizeActivityImageList(list = []) {
  return (Array.isArray(list) ? list : [])
    .map(sanitizeActivityImagePath)
    .filter(Boolean)
    .slice(0, 5)
}

function readMerchantFreeActivities() {
  return []
}

function readMerchantPreviewActivity() {
  return null
}

function normalizeMerchantFreeActivity(record = {}) {
  const joinMode = String(record.joinMode || "").trim()
  const recordSource = String(record.recordSource || "").trim()
  const source = String(record.source || "").trim()
  const activityId = String(record.activityId || record.id || "").trim()

  if (source === "merchant_preview" || activityId.indexOf("offline_activity_preview_") === 0) {
    return null
  }

  if (
    joinMode !== "free_participation" &&
    recordSource !== "merchant_free_activity" &&
    recordSource !== "merchant_offline_activity"
  ) {
    return null
  }

  if (!activityId) return null

  const coverImage = sanitizeActivityImagePath(record.cardCoverImage || record.coverImage)
  const detailShareImages = normalizeActivityImageList(record.detailShareImages)
  const startAt = record.startAt || (record.startDate && record.startTime ? `${record.startDate}T${record.startTime}:00+08:00` : "")
  const endAt = record.endAt || (record.endDate && record.endTime ? `${record.endDate}T${record.endTime}:00+08:00` : "")

  const participationType = String(record.participationType || (joinMode === "relay_signup" ? "relay" : "none")).trim()

  return {
    id: activityId,
    activityId,
    activityProductCode: String(record.activityProductCode || "").trim(),
    recordSource: recordSource || "merchant_free_activity",
    coverImage,
    cardCoverImage: coverImage,
    detailShareImages,
    title: String(record.title || "").trim(),
    summary: String(record.summary || "").trim(),
    description: String(record.summary || "").trim(),
    activityType: String(record.activityType || "").trim(),
    activityCategory: String(record.activityType || "").trim(),
    joinMode: joinMode || (participationType === "relay" ? "relay_signup" : (participationType === "signup" ? "free_signup" : (participationType === "presale" ? "reservation" : "free_participation"))),
    joinModeText: participationType === "relay" ? "接龙报名" : (participationType === "signup" ? "免费报名" : (participationType === "presale" ? "预售购买" : "免费参与")),
    startDate: String(record.startDate || "").trim(),
    startTime: String(record.startTime || "").trim(),
    endDate: String(record.endDate || "").trim(),
    endTime: String(record.endTime || "").trim(),
    startAt: String(startAt || "").trim(),
    endAt: String(endAt || "").trim(),
    venueName: String(record.venueName || "").trim(),
    district: String(record.district || "").trim(),
    contactName: String(record.contactName || "").trim(),
    contactInfo: String(record.contactInfo || "").trim(),
    contactPhone: String(record.contactPhone || "").trim(),
    contactWechat: String(record.contactWechat || "").trim(),
    organizer: String(record.contactName || "").trim() || "活动主办方",
    fee: "免费参与",
    deadline: "直接到场参加",
    reward: "免费线下活动宣传页",
    status: String(record.status || "upcoming").trim() || "upcoming",
    tags: Array.isArray(record.tags) ? record.tags.slice(0, 4) : [],
    joins: [],
    joinedCount: 0,
    capacity: 0,
    isPaid: record.isPaid === true,
    price: String(record.ticketPrice || record.activitySkuPrice || record.price || "").trim(),
    adultPrice: String(record.ticketPrice || record.activitySkuPrice || record.adultPrice || record.price || "").trim(),
    childPrice: String(record.childPrice || "").trim(),
    ticketModel: String(record.ticketModel || record.activitySkuModel || "").trim(),
    ticketPrice: String(record.ticketPrice || record.activitySkuPrice || record.price || "").trim(),
    ticketUnit: String(record.ticketUnit || record.activitySkuUnit || record.unit || "").trim(),
    ticketStock: String(record.ticketStock || record.activitySkuStock || record.stock || "").trim(),
    ticketItems: Array.isArray(record.ticketItems) ? clone(record.ticketItems) : [],
    activitySkuList: Array.isArray(record.activitySkuList) ? clone(record.activitySkuList) : [],
    skuList: Array.isArray(record.skuList) ? clone(record.skuList) : [],
    participationType,
    completionMethod: String(record.completionMethod || "").trim(),
    confirmMode: String(record.confirmMode || "").trim(),
    registrationRequired: record.registrationRequired === true,
    registrationFields: Array.isArray(record.registrationFields) ? clone(record.registrationFields) : [],
    customSignupFields: Array.isArray(record.customSignupFields) ? record.customSignupFields : [],
    updatedAt: Number(record.updatedAt || 0)
  }
}

function normalizeMerchantPreviewActivity(record = {}) {
  const source = String(record.source || "").trim()
  const status = String(record.status || "").trim()
  const activityId = String(record.activityId || record.id || "").trim()

  if (source !== "merchant_preview" && status !== "preview") return null
  if (!activityId) return null

  return normalizeCloudOfflineActivity(Object.assign({}, record, {
    _id: "",
    status: "preview"
  }))
}

function buildDateTime(dateValue, timeValue) {
  const dateText = String(dateValue || "").trim()
  const timeText = String(timeValue || "").trim()
  if (!dateText || !timeText) return ""
  return `${dateText}T${timeText}:00+08:00`
}

function normalizeCloudOfflineActivity(record = {}) {
  const activityId = String(record.activityId || record._id || "").trim()
  if (!activityId) return null

  const startAt = String(record.startAt || "").trim() || buildDateTime(record.startDate, record.startTime)
  const endAt = String(record.endAt || "").trim() || buildDateTime(record.endDate, record.endTime)
  const categoryKey = String(record.categoryKey || record.activityCategory || record.activityType || "").trim()
  const categoryLabel = String(record.categoryLabel || "").trim()
  const needRelay = record.needRelay === true
  const isPaid = record.isPaid === true
  const participationType = String(record.participationType || (needRelay ? "relay" : "none")).trim()
  const price = String(record.ticketPrice || record.activitySkuPrice || record.price || "").trim()
  const adultPrice = String(record.ticketPrice || record.activitySkuPrice || record.adultPrice || price || "").trim()
  const childPrice = String(record.childPrice || "").trim()
  const ticketModel = String(record.ticketModel || record.activitySkuModel || "").trim()
  const ticketUnit = String(record.ticketUnit || record.activitySkuUnit || record.unit || "").trim()
  const ticketStock = String(record.ticketStock || record.activitySkuStock || record.stock || "").trim()
  const ticketTypes = Array.isArray(record.ticketTypes) ? record.ticketTypes : []
  const detailText = String(record.activityDetailText || record.summary || "").trim()
  const coverImage = sanitizeActivityImagePath(record.coverImage)
  const detailShareImages = normalizeActivityImageList(record.detailShareImages || [coverImage])
  const fee = isPaid
    ? (ticketModel && price ? `${ticketModel} ${price} 元${ticketUnit ? ` / ${ticketUnit}` : ""}` : [
      adultPrice ? `成人 ${adultPrice} 元` : "",
      childPrice ? `儿童 ${childPrice} 元` : ""
    ].filter(Boolean).join(" / ") || (price ? `${price} 元` : "收费"))
    : "免费"

  return {
    id: activityId,
    activityId,
    activityProductCode: String(record.activityProductCode || "").trim(),
    _id: String(record._id || "").trim(),
    recordSource: "cloud_offline_activity",
    coverImage,
    cardCoverImage: coverImage,
    detailShareImages,
    title: String(record.title || "").trim(),
    summary: detailText.slice(0, 32) || "一条新的线下活动信号。",
    description: detailText,
    activityDetailHtml: String(record.activityDetailHtml || "").trim(),
    activityDetailText: detailText,
    activityType: categoryLabel || categoryKey,
    activityCategory: categoryKey,
    categoryKey,
    joinMode: participationType === "relay"
      ? "relay_signup"
      : (participationType === "signup" ? "free_signup" : (participationType === "presale" ? "reservation" : "direct")),
    joinModeText: participationType === "relay"
      ? "接龙报名"
      : (participationType === "signup" ? "免费报名" : (participationType === "presale" ? "预售购买" : "直接参加")),
    startDate: String(record.startDate || "").trim(),
    startTime: String(record.startTime || "").trim(),
    endDate: String(record.endDate || "").trim(),
    endTime: String(record.endTime || "").trim(),
    startAt,
    endAt,
    startTime: startAt,
    endTime: endAt,
    venueName: String(record.location || "").trim(),
    district: "",
    contactName: String(record.organizerName || "").trim(),
    contactInfo: String(record.contact || "").trim(),
    contactPhone: String(record.contactPhone || "").trim(),
    contactWechat: String(record.contactWechat || "").trim(),
    organizer: String(record.organizerName || "").trim() || "活动主办方",
    fee,
    deadline: needRelay ? "需确认参与" : "看完详情即可离开",
    reward: needRelay ? "用户确认后商家可在后台查看名单" : "免费线下活动",
    status: ACTIVITY_STATUS.ENROLLING,
    publishStatus: String(record.status || "").trim(),
    tags: [
      isPaid ? "需付费" : "免费",
      needRelay ? "需预约" : ""
    ].filter(Boolean),
    joins: [],
    joinedCount: 0,
    capacity: Number(record.capacityLimit || record.capacity || 0),
    isPaid,
    price,
    adultPrice,
    childPrice,
    ticketModel,
    ticketPrice: price,
    ticketUnit,
    ticketStock,
    ticketItems: Array.isArray(record.ticketItems) ? clone(record.ticketItems) : [],
    activitySkuList: Array.isArray(record.activitySkuList) ? clone(record.activitySkuList) : [],
    skuList: Array.isArray(record.skuList) ? clone(record.skuList) : [],
    ticketTypes,
    participationType,
    needRelay,
    completionMethod: String(record.completionMethod || "").trim(),
    confirmMode: String(record.confirmMode || "").trim(),
    registrationRequired: record.registrationRequired === true,
    registrationFields: Array.isArray(record.registrationFields) ? clone(record.registrationFields) : [],
    relayFields: Array.isArray(record.relayFields) ? record.relayFields : [],
    customSignupFields: Array.isArray(record.customSignupFields) ? record.customSignupFields : [],
    updatedAt: record.updatedAt || record.createdAt || ""
  }
}

async function fetchCloudOfflineActivities() {
  if (!wx.cloud || typeof wx.cloud.database !== "function") return []

  try {
    const db = wx.cloud.database()
    const _ = db.command
    const res = await db
      .collection(OFFLINE_ACTIVITY_COLLECTION)
      .where({
        status: _.in(PUBLIC_ACTIVITY_STATUSES)
      })
      .orderBy("updatedAt", "desc")
      .limit(100)
      .get()

    return Array.isArray(res.data)
      ? res.data.map(normalizeCloudOfflineActivity).filter(Boolean)
      : []
  } catch (error) {
    console.error("读取 Radar 云端线下活动失败：", error)
    return []
  }
}

function mergeActivityWithSeed(seedActivity = {}, storedActivity = {}) {
  const dynamicFields = {
    joinedCount: Number(storedActivity.joinedCount),
    status: String(storedActivity.status || "").trim(),
    joins: Array.isArray(storedActivity.joins) ? clone(storedActivity.joins) : null
  }

  return Object.assign({}, seedActivity, storedActivity, {
    joinedCount: Number.isFinite(dynamicFields.joinedCount)
      ? dynamicFields.joinedCount
      : Number(seedActivity.joinedCount || 0),
    status: dynamicFields.status || seedActivity.status,
    joins: dynamicFields.joins || clone(seedActivity.joins || [])
  })
}

function normalizeState(state) {
  const storedActivities = state && Array.isArray(state.activities) ? state.activities : []
  const storedMap = storedActivities.reduce((map, item) => {
    const id = String(item && item.id || "").trim()
    if (id) map[id] = item
    return map
  }, {})

  return {
    activities: SEED_ACTIVITIES.map(seedActivity =>
      mergeActivityWithSeed(seedActivity, storedMap[seedActivity.id] || {})
    )
  }
}

function readState() {
  return null
}

function writeState(state) {
  return state
}

function ensureState() {
  if (memoryState) return memoryState

  memoryState = readState() || normalizeState({
    activities: clone(SEED_ACTIVITIES)
  })
  writeState(memoryState)
  return memoryState
}

function getStatusText(status) {
  return ACTIVITY_STATUS_TEXT_MAP[status] || ACTIVITY_STATUS_TEXT_MAP[ACTIVITY_STATUS.ENROLLING]
}

function isJoinedByCurrentUser(activity) {
  return Boolean((activity.joins || []).find(join =>
    join.userId === CURRENT_USER_ID && join.status === JOIN_STATUS.JOINED
  ))
}

function isActivityAvailable(activity) {
  return [
    ACTIVITY_STATUS.ONGOING,
    ACTIVITY_STATUS.UPCOMING,
    ACTIVITY_STATUS.ENROLLING
  ].includes(activity.status)
}

function decorateActivity(activity) {
  const cardRecord = radarActivitySpec.normalizeRadarActivityCardRecord(activity)
  const isFreeActivity = String(activity.recordSource || "").trim() === "merchant_free_activity"
  const joined = isJoinedByCurrentUser(activity)
  const available = isActivityAvailable(activity)
  const canJoin =
    !isFreeActivity &&
    !joined &&
    available &&
    Number(activity.joinedCount || 0) < Number(activity.capacity || 0)

  return Object.assign({}, activity, cardRecord, {
    activityProductCode: String(activity.activityProductCode || "").trim(),
    activityType: cardRecord.activityType,
    activityCategory: String(activity.activityCategory || "").trim(),
    joinMode: cardRecord.joinMode,
    detailShareImages: Array.isArray(activity.detailShareImages) ? activity.detailShareImages.slice(0, 5) : [],
    isFreeActivity,
    canJoin,
    isAvailable: available,
    joined,
    statusText: getStatusText(activity.status),
    description: cardRecord.summary,
    time: cardRecord.timeText,
    location: cardRecord.locationText,
    poster: cardRecord.coverImage,
    remainCount: Math.max(0, Number(activity.capacity || 0) - Number(activity.joinedCount || 0))
  })
}

function listActivities(categoryId = "all", filterId = "all") {
  if (!USE_RADAR_MOCK_DATA) return []

  const state = ensureState()
  const merchantFreeActivities = readMerchantFreeActivities()
    .map(normalizeMerchantFreeActivity)
    .filter(Boolean)
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))
  const activities = merchantFreeActivities
    .concat(state.activities)
    .map(decorateActivity)
    .filter(activity => {
      if (categoryId !== "all" && activity.activityCategory !== categoryId) return false
      if (filterId === "available") return activity.isAvailable
      if (filterId === "joined") return activity.joined
      return true
    })

  return clone(activities)
}

async function listActivitiesAsync(categoryId = "all", filterId = "all") {
  if (!USE_RADAR_MOCK_DATA) {
    const cloudActivities = await fetchCloudOfflineActivities()
    const activities = cloudActivities
      .map(decorateActivity)
      .filter(activity => {
        if (categoryId !== "all" && activity.activityCategory !== categoryId) return false
        if (filterId === "available") return activity.isAvailable
        if (filterId === "joined") return activity.joined
        return true
      })

    return clone(activities)
  }

  const state = ensureState()
  const cloudActivities = await fetchCloudOfflineActivities()
  const merchantFreeActivities = readMerchantFreeActivities()
    .map(normalizeMerchantFreeActivity)
    .filter(Boolean)
    .sort((a, b) => Number(b.updatedAt || 0) - Number(a.updatedAt || 0))

  const cloudIds = cloudActivities.reduce((map, item) => {
    if (item.id) map[item.id] = true
    return map
  }, {})
  const localActivities = merchantFreeActivities.filter(item => !cloudIds[item.id])

  const activities = cloudActivities
    .concat(localActivities)
    .concat(state.activities)
    .map(decorateActivity)
    .filter(activity => {
      if (categoryId !== "all" && activity.activityCategory !== categoryId) return false
      if (filterId === "available") return activity.isAvailable
      if (filterId === "joined") return activity.joined
      return true
    })

  return clone(activities)
}

function getActivityDetail(activityId) {
  const previewActivity = normalizeMerchantPreviewActivity(readMerchantPreviewActivity() || {})
  if (previewActivity && previewActivity.id === activityId) {
    return clone(decorateActivity(previewActivity))
  }

  const merchantFreeActivity = readMerchantFreeActivities()
    .map(normalizeMerchantFreeActivity)
    .filter(Boolean)
    .find(item => item.id === activityId)
  if (merchantFreeActivity) {
    return clone(decorateActivity(merchantFreeActivity))
  }

  const state = ensureState()
  const activity = state.activities.find(item => item.id === activityId)
  return activity ? clone(decorateActivity(activity)) : null
}

async function getActivityDetailAsync(activityId) {
  const safeId = String(activityId || "").trim()
  if (!safeId) return null

  const cloudActivities = await fetchCloudOfflineActivities()
  const cloudActivity = cloudActivities.find(item => item.id === safeId)
  if (cloudActivity) return clone(decorateActivity(cloudActivity))

  if (!USE_RADAR_MOCK_DATA) return null

  return getActivityDetail(safeId)
}

function getMyJoinForActivity(activityId) {
  if (!USE_RADAR_MOCK_DATA) return null

  const activity = getActivityDetail(activityId)
  if (!activity) return null

  const join = (activity.joins || []).find(item =>
    item.userId === CURRENT_USER_ID && item.status === JOIN_STATUS.JOINED
  )
  return join ? clone(join) : null
}

function listMyJoins() {
  if (!USE_RADAR_MOCK_DATA) return []

  const state = ensureState()
  const records = []

  state.activities.forEach(activity => {
    ;(activity.joins || []).forEach(join => {
      if (join.userId !== CURRENT_USER_ID || join.status !== JOIN_STATUS.JOINED) return

      records.push({
        id: join.id,
        activityId: activity.id,
        title: activity.title,
        time: radarActivitySpec.formatRadarActivityTime(activity.startTime, activity.endTime),
        statusText: "我已参与",
        count: join.count
      })
    })
  })

  return clone(records)
}

function joinActivity(activityId, payload = {}) {
  const state = ensureState()
  const activity = state.activities.find(item => item.id === activityId)
  if (!activity) return { ok: false, message: "活动不存在" }

  const decorated = decorateActivity(activity)
  if (decorated.joined) return { ok: false, message: "你已报名该活动" }
  if (!decorated.canJoin) return { ok: false, message: "当前活动暂不可参加" }

  const count = Math.max(1, Number(payload.count || 1))
  if (activity.joinedCount + count > activity.capacity) {
    return { ok: false, message: "剩余名额不足" }
  }

  const contact = String(payload.contact || "").trim()
  const phone = String(payload.phone || "").trim()
  if (!contact || !phone) return { ok: false, message: "请补全联系人和联系电话" }

  const now = Date.now()
  const join = {
    id: `join_local_${now}`,
    activityId,
    userId: CURRENT_USER_ID,
    userName: CURRENT_USER_NAME,
    count,
    contact,
    phone,
    remark: String(payload.remark || "").trim(),
    status: JOIN_STATUS.JOINED,
    createdAt: "刚刚"
  }

  activity.joins = activity.joins || []
  activity.joins.unshift(join)
  activity.joinedCount += count
  if (activity.joinedCount >= activity.capacity) {
    activity.status = ACTIVITY_STATUS.FULL
  }

  writeState(state)
  return { ok: true, join: clone(join) }
}

module.exports = {
  USE_RADAR_MOCK_DATA,
  ACTIVITY_STATUS,
  CATEGORY_FILTERS,
  FILTERS,
  RADAR_ACTIVITY_CARD_FIELDS: radarActivitySpec.RADAR_CARD_FIELDS.concat(["activityType", "joinMode"]),
  getActivityDetail,
  getActivityDetailAsync,
  getMyJoinForActivity,
  joinActivity,
  listActivities,
  listActivitiesAsync,
  listMyJoins
}
