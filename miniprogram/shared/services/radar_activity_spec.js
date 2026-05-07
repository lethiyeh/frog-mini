const SPEC_NAME = "Radar 商家线下活动发布规范 1.0"
const RADAR_PRODUCT_DEFINITION = "帮助商家做线下活动发布、活动展示、用户参与和活动记录"

const CARD_COVER_SPEC = {
  aspectRatio: "3:2",
  recommendedWidth: 1500,
  recommendedHeight: 1000,
  minWidth: 900,
  minHeight: 600,
  formats: ["jpg", "png"],
  subjectRule: "重要主体尽量放中间，不要把关键文字或人物贴边。"
}

const DETAIL_SHARE_IMAGE_SPEC = {
  aspectRatio: "手机全屏竖图优先",
  recommendedSize: "1242 × 2208",
  minCount: 1,
  maxCount: 5,
  formats: ["jpg", "png"],
  subjectRule: "优先使用竖版全屏图，便于活动详情页顶部展示和后续转发。"
}

const COVER_SPEC = CARD_COVER_SPEC

const CATEGORY_OPTIONS = [
  { id: "festival", text: "节日活动" },
  { id: "store", text: "到店体验" },
  { id: "promotion", text: "限时促销" },
  { id: "outdoor", text: "户外活动" },
  { id: "exhibit", text: "展览活动" },
  { id: "social", text: "社交活动" },
  { id: "family", text: "亲子活动" }
]

const TAG_OPTIONS = [
  "免费",
  "限时",
  "周末",
  "夜间",
  "新手友好",
  "宠物友好",
  "适合亲子",
  "社交友好",
  "适合打卡",
  "商场活动",
  "到店体验",
  "需预约",
  "需付费"
]

const JOIN_MODE_OPTIONS = [
  { id: "direct", text: "直接参加" },
  { id: "free_signup", text: "免费报名" },
  { id: "reservation", text: "预约报名" },
  { id: "relay_signup", text: "接龙报名" }
]

const STATUS_OPTIONS = [
  { id: "ongoing", text: "正在进行" },
  { id: "upcoming", text: "即将开始" },
  { id: "enrolling", text: "报名中" },
  { id: "full", text: "已满员" },
  { id: "ended", text: "已结束" }
]

const MERCHANT_FIELD_RULES = {
  cardCoverImage: {
    required: true,
    aspectRatio: CARD_COVER_SPEC.aspectRatio,
    recommendedSize: `${CARD_COVER_SPEC.recommendedWidth} × ${CARD_COVER_SPEC.recommendedHeight}`,
    minSize: `${CARD_COVER_SPEC.minWidth} × ${CARD_COVER_SPEC.minHeight}`,
    formats: CARD_COVER_SPEC.formats
  },
  detailShareImages: {
    required: true,
    type: "image_array",
    minCount: DETAIL_SHARE_IMAGE_SPEC.minCount,
    maxCount: DETAIL_SHARE_IMAGE_SPEC.maxCount,
    aspectRatio: DETAIL_SHARE_IMAGE_SPEC.aspectRatio,
    recommendedSize: DETAIL_SHARE_IMAGE_SPEC.recommendedSize,
    formats: DETAIL_SHARE_IMAGE_SPEC.formats
  },
  coverImage: {
    required: false,
    legacy: true,
    aspectRatio: CARD_COVER_SPEC.aspectRatio,
    recommendedSize: `${CARD_COVER_SPEC.recommendedWidth} × ${CARD_COVER_SPEC.recommendedHeight}`,
    minSize: `${CARD_COVER_SPEC.minWidth} × ${CARD_COVER_SPEC.minHeight}`,
    formats: CARD_COVER_SPEC.formats
  },
  title: {
    required: true,
    minLength: 8,
    maxLength: 18,
    rule: "一眼看懂是什么活动，不要写广告口号、表情堆砌和夸张词。"
  },
  summary: {
    required: true,
    minLength: 16,
    maxLength: 32,
    rule: "写清楚亮点和适合谁参加，不要写长段和广告腔。"
  },
  activityType: {
    required: true,
    type: "single_select",
    options: CATEGORY_OPTIONS.map(item => item.id),
    optionTexts: CATEGORY_OPTIONS.map(item => item.text),
    rule: "主分类单选，用来决定 Radar 首页第一层活动分类归属。"
  },
  tags: {
    required: false,
    type: "multi_select",
    options: TAG_OPTIONS,
    rule: "活动标签多选，用来补充活动亮点、适合人群和参与提醒。"
  },
  joinMode: {
    required: true,
    type: "single_select",
    options: JOIN_MODE_OPTIONS.map(item => item.id),
    optionTexts: JOIN_MODE_OPTIONS.map(item => item.text),
    rule: "参与方式单选，接龙只是其中一种参与方式，不是 Radar 总定义。"
  },
  startTime: {
    required: true,
    type: "datetime"
  },
  endTime: {
    required: true,
    type: "datetime"
  },
  venueName: {
    required: true,
    maxLength: 18,
    rule: "填写店名或场地名。"
  },
  district: {
    required: true,
    maxLength: 18,
    rule: "填写区域信息，不要把超长详细地址直接塞进卡片。"
  },
  contactName: {
    required: true,
    maxLength: 18,
    rule: "填写活动联系人，便于参与者线下对接。"
  },
  contactInfo: {
    required: true,
    maxLength: 32,
    rule: "填写电话或微信号，作为免费线下活动的联系信息。"
  },
  status: {
    required: true,
    type: "system_controlled",
    editable: false,
    options: STATUS_OPTIONS.map(item => item.id),
    optionTexts: STATUS_OPTIONS.map(item => item.text),
    rule: "活动状态由系统控制，不允许商家自由填写。"
  }
}

const RADAR_CARD_FIELDS = [
  "coverImage",
  "title",
  "summary",
  "timeText",
  "locationText",
  "statusText",
  "activityType",
  "joinMode"
]

function padNumber(value) {
  return String(value || "").padStart(2, "0")
}

function parseDate(value) {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) {
    return null
  }
  return date
}

function formatWeekday(date) {
  const weekdayMap = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"]
  return weekdayMap[date.getDay()] || ""
}

function isSameDay(startDate, endDate) {
  return (
    startDate.getFullYear() === endDate.getFullYear() &&
    startDate.getMonth() === endDate.getMonth() &&
    startDate.getDate() === endDate.getDate()
  )
}

function findTextById(options, value) {
  const safeValue = String(value || "").trim()
  const matched = options.find(item => item.id === safeValue || item.text === safeValue)
  return matched ? matched.text : safeValue
}

function getRadarCategoryText(value) {
  return findTextById(CATEGORY_OPTIONS, value)
}

function getRadarJoinModeText(value) {
  if (String(value || "").trim() === "free_participation") {
    return "免费参与"
  }
  return findTextById(JOIN_MODE_OPTIONS, value)
}

function getRadarStatusText(value) {
  const text = findTextById(STATUS_OPTIONS, value)
  return text || "报名中"
}

function formatRadarActivityTime(startTime, endTime) {
  const startDate = parseDate(startTime)
  const endDate = parseDate(endTime)

  if (!startDate) return ""

  const now = new Date()
  const isToday =
    startDate.getFullYear() === now.getFullYear() &&
    startDate.getMonth() === now.getMonth() &&
    startDate.getDate() === now.getDate()

  const startClock = `${padNumber(startDate.getHours())}:${padNumber(startDate.getMinutes())}`

  if (!endDate) {
    return isToday
      ? `今天 ${startClock}`
      : `${startDate.getMonth() + 1}月${startDate.getDate()}日 ${formatWeekday(startDate)} ${startClock}`
  }

  const endClock = `${padNumber(endDate.getHours())}:${padNumber(endDate.getMinutes())}`

  if (isToday && isSameDay(startDate, endDate)) {
    return `今天 ${startClock}-${endClock}`
  }

  if (isSameDay(startDate, endDate)) {
    return `${startDate.getMonth() + 1}月${startDate.getDate()}日 ${formatWeekday(startDate)} ${startClock}-${endClock}`
  }

  return `${startDate.getMonth() + 1}月${startDate.getDate()}日 ${startClock} - ${endDate.getMonth() + 1}月${endDate.getDate()}日 ${endClock}`
}

function buildRadarActivityLocation(venueName, district) {
  const safeVenue = String(venueName || "").trim()
  const safeDistrict = String(district || "").trim()

  if (safeDistrict && safeVenue) {
    return `${safeDistrict} · ${safeVenue}`
  }

  return safeDistrict || safeVenue
}

function normalizeRadarActivityCardRecord(activity = {}) {
  const title = String(activity.title || "").trim()
  const summary = String(activity.summary || activity.description || "").trim()
  const startTime = String(activity.startAt || activity.startTime || "").trim()
  const endTime = String(activity.endAt || activity.endTime || "").trim()
  const venueName = String(activity.venueName || "").trim()
  const district = String(activity.district || "").trim()
  const activityType = getRadarCategoryText(activity.activityType || activity.activityTypeId || "")
  const joinMode = String(activity.joinModeText || "").trim() || getRadarJoinModeText(activity.joinMode || activity.joinModeId || "")
  const status = String(activity.status || "enrolling").trim() || "enrolling"

  return {
    coverImage: String(activity.cardCoverImage || activity.coverImage || activity.poster || "").trim(),
    coverAspectRatio: CARD_COVER_SPEC.aspectRatio,
    title,
    summary,
    startTime,
    endTime,
    timeText: formatRadarActivityTime(startTime, endTime),
    venueName,
    district,
    locationText: buildRadarActivityLocation(venueName, district),
    activityType,
    joinMode,
    status,
    statusText: getRadarStatusText(status),
    tags: Array.isArray(activity.tags) ? activity.tags.slice(0, 4) : []
  }
}

module.exports = {
  SPEC_NAME,
  RADAR_PRODUCT_DEFINITION,
  CARD_COVER_SPEC,
  DETAIL_SHARE_IMAGE_SPEC,
  COVER_SPEC,
  CATEGORY_OPTIONS,
  TAG_OPTIONS,
  JOIN_MODE_OPTIONS,
  STATUS_OPTIONS,
  MERCHANT_FIELD_RULES,
  RADAR_CARD_FIELDS,
  getRadarCategoryText,
  getRadarJoinModeText,
  getRadarStatusText,
  formatRadarActivityTime,
  buildRadarActivityLocation,
  normalizeRadarActivityCardRecord
}
