const activityStatus = require("../../shared/services/activity_status")
const userStateService = require("../../shared/services/user-state-service")
const activeSubjectService = require("../../shared/services/active-subject-service")
const informationCenterService = require("../../shared/services/information-center-service")

const CATEGORY_ICON_BASE = "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/radar/category-icons/"
const ACTIVITY_COLLECTION = "fc_offline_activities"

const SIGNAL_FILTERS = [
  { id: "all", name: "全部", iconText: "ALL", tone: "all", icon: `${CATEGORY_ICON_BASE}radar-all.png` },
  { id: "live", name: "LIVE", iconText: "LI", tone: "live", icon: `${CATEGORY_ICON_BASE}radar-live.png` },
  { id: "discount", name: "折扣日", iconText: "ZK", tone: "discount", icon: `${CATEGORY_ICON_BASE}radar-discount.png` },
  { id: "market", name: "市集", iconText: "SJ", tone: "market", icon: `${CATEGORY_ICON_BASE}radar-market.png` },
  { id: "food", name: "美食", iconText: "MS", tone: "food", icon: `${CATEGORY_ICON_BASE}radar-food.png` },
  { id: "festival", name: "节日", iconText: "JR", tone: "festival", icon: `${CATEGORY_ICON_BASE}radar-festival.png` },
  { id: "family", name: "亲子", iconText: "QZ", tone: "family", icon: `${CATEGORY_ICON_BASE}radar-family.png` },
  { id: "exhibit", name: "展览", iconText: "ZL", tone: "exhibit", icon: `${CATEGORY_ICON_BASE}radar-exhibition.png` },
  { id: "show", name: "演出", iconText: "YC", tone: "show", icon: `${CATEGORY_ICON_BASE}radar-performance.png` },
  { id: "leisure", name: "休闲", iconText: "XX", tone: "leisure", icon: `${CATEGORY_ICON_BASE}radar-leisure.png` },
  { id: "sport", name: "运动", iconText: "YD", tone: "sport", icon: `${CATEGORY_ICON_BASE}radar-sports.png` },
  { id: "craft", name: "手作", iconText: "SZ", tone: "craft", icon: `${CATEGORY_ICON_BASE}radar-handmade.png` },
  { id: "community", name: "社群", iconText: "SQ", tone: "community", icon: `${CATEGORY_ICON_BASE}radar-community.png` },
  { id: "charity", name: "公益", iconText: "GY", tone: "charity", icon: `${CATEGORY_ICON_BASE}radar-charity.png` },
  { id: "lecture", name: "讲座", iconText: "JZ", tone: "lecture", icon: `${CATEGORY_ICON_BASE}radar-talk.png` }
]
const WEEKDAY_TEXT = ["星期日", "星期一", "星期二", "星期三", "星期四", "星期五", "星期六"]
const HIDDEN_ACTIVITY_STATUSES = ["ended", "draft", "offline", "deleted"]
const RADAR_CATEGORY_TEXT_MAP = {
  live: "LIVE",
  community: "社群",
  lecture: "讲座",
  show: "演出",
  family: "亲子",
  exhibit: "展览",
  sport: "运动",
  outdoor: "运动",
  leisure: "休闲",
  promotion: "折扣日",
  store: "到店体验",
  social: "社群",
  food: "美食",
  charity: "公益",
  market: "市集",
  festival: "节日活动",
  craft: "手作",
  discount: "折扣日",
  other: "其他"
}

function safeText(value, fallback = "") {
  const text = String(value || "").trim()
  return text || fallback
}

function getPublishIdentityState() {
  const fcId = safeText(wx.getStorageSync("fc_id"))
  const forceVisitorMode = userStateService.isForceVisitorMode()

  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: !!fcId && !forceVisitorMode
  }
}

function isCollectionNotExists(error) {
  const message = `${safeText(error && error.errMsg)} ${safeText(error && error.message)}`
  return message.includes("collection not exists") ||
    message.includes("Db or Table not exist") ||
    message.includes("DATABASE_COLLECTION_NOT_EXIST") ||
    safeText(error && error.errCode) === "-502005"
}

function getRadarCategoryText(value, fallback = "活动") {
  const text = safeText(value)
  if (!text) return fallback
  return RADAR_CATEGORY_TEXT_MAP[text] || text
}

function triggerLightHaptic() {
  if (!wx || typeof wx.vibrateShort !== "function") return

  try {
    wx.vibrateShort({ type: "medium" })
  } catch (error) {
    try {
      wx.vibrateShort()
    } catch (fallbackError) {
      // Ignore haptic failures in unsupported environments.
    }
  }
}

function showPublishIdentityGuide(identity = getPublishIdentityState()) {
  userStateService.showRegisterGuide({
    content: ""
  })
}

function showMerchantRequiredGuide() {
  wx.showModal({
    title: "需要商户身份",
    content: "开通商户身份后，才能发布活动。",
    confirmText: "去开通",
    cancelText: "先返回",
    success: res => {
      if (!res || !res.confirm) return
      wx.navigateTo({
        url: "/pkgBase/pages/merchant_store_list/merchant_store_list"
      })
    }
  })
}

function getLocalMerchantContextId() {
  const activeSubject = activeSubjectService.readActiveSubject()
  if (!activeSubjectService.isStoreSubject(activeSubject)) return ""
  return safeText(activeSubject.merchantId || activeSubject.storeId || activeSubject.subjectId)
}

function hasMerchantPublishAccess() {
  return !!getLocalMerchantContextId()
}

function warnInvalidDateTime(label, value) {
  if (!value || typeof console === "undefined" || typeof console.warn !== "function") return
  console.warn(`Radar 活动时间格式异常：${label}`, value)
}

function parseDateTimeText(value, label = "dateTime") {
  const text = safeText(value)
  if (!text) return null

  const date = new Date(text)
  if (date && !Number.isNaN(date.getTime())) return date

  warnInvalidDateTime(label, text)
  return null
}

function normalizeTimeValue(value, fallback = 0) {
  if (value === undefined || value === null || value === "") return fallback

  const numberValue = Number(value)
  if (Number.isFinite(numberValue) && numberValue > 0) return numberValue

  const date = new Date(value)
  const timeValue = date.getTime()
  return Number.isNaN(timeValue) ? fallback : timeValue
}

function resolvePublishSortValue(activity = {}) {
  return Math.max(
    normalizeTimeValue(activity.updatedAt),
    normalizeTimeValue(activity.createdAt),
    normalizeTimeValue(activity.publishedAt),
    normalizeTimeValue(activity.publishAt)
  )
}

function normalizeClockText(value, fallback = "") {
  const text = safeText(value || fallback)
  if (!text) return ""

  const match = text.match(/^(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?$/)
  if (!match) return ""

  const hour = Number(match[1])
  const minute = Number(match[2])
  const second = match[3] === undefined ? 0 : Number(match[3])

  if (
    !Number.isInteger(hour) ||
    !Number.isInteger(minute) ||
    !Number.isInteger(second) ||
    hour < 0 ||
    hour > 23 ||
    minute < 0 ||
    minute > 59 ||
    second < 0 ||
    second > 59
  ) {
    return ""
  }

  const hourText = String(hour).padStart(2, "0")
  const minuteText = String(minute).padStart(2, "0")
  const secondText = String(second).padStart(2, "0")
  return `${hourText}:${minuteText}:${secondText}`
}

function extractClockFromDateTimeText(value, label) {
  const date = parseDateTimeText(value, label)
  if (!date) return ""

  return [
    String(date.getHours()).padStart(2, "0"),
    String(date.getMinutes()).padStart(2, "0"),
    String(date.getSeconds()).padStart(2, "0")
  ].join(":")
}

function parseDateWithClock(dateValue, timeValue, fallbackClock, label) {
  const dateText = safeText(dateValue)
  if (!dateText) return null

  const rawTimeText = safeText(timeValue)
  const clockText = normalizeClockText(rawTimeText, fallbackClock)
  if (!clockText) {
    warnInvalidDateTime(label, rawTimeText || `${dateText} ${fallbackClock}`)
    return null
  }

  return parseDateTimeText(`${dateText}T${clockText}+08:00`, label)
}

function buildEndDateTime(activity = {}) {
  const endDate = safeText(activity.endDate)
  const endTime = safeText(activity.endTime)
  const endAt = safeText(activity.endAt)

  if (endAt) {
    return parseDateTimeText(endAt, "endAt")
  }

  if (endDate) {
    if (!endTime) {
      return parseDateWithClock(endDate, "", "23:59:00", "endDate")
    }

    if (endTime.includes("T")) {
      const clockText = extractClockFromDateTimeText(endTime, "endTime")
      return clockText
        ? parseDateWithClock(endDate, clockText, "23:59:00", "endDate/endTime")
        : null
    }

    return parseDateWithClock(endDate, endTime, "23:59:00", "endDate/endTime")
  }

  if (endTime) {
    return parseDateTimeText(endTime, "endTime")
  }

  return null
}

async function fetchPublicCloudActivities() {
  if (!wx.cloud || typeof wx.cloud.database !== "function") return []

  try {
    const db = wx.cloud.database()
    const _ = db.command
    const res = await db.collection(ACTIVITY_COLLECTION)
      .where({
        status: _.in(["published", "enrolling", "upcoming", "ongoing", "full"])
      })
      .orderBy("updatedAt", "desc")
      .limit(100)
      .get()
    return Array.isArray(res.data) ? res.data : []
  } catch (error) {
    if (!isCollectionNotExists(error)) {
      console.error("读取 Radar 真实活动失败：", error)
    }
    return []
  }
}

function shouldShowActivityOnRadarHome(activity = {}, now = new Date()) {
  return activityStatus.shouldShowActivityAsOpen(activity, now.getTime())
}

function formatGroupTitle(date) {
  return `${date.getMonth() + 1}月${date.getDate()}日 / ${WEEKDAY_TEXT[date.getDay()] || ""}`
}

function formatDateKey(date) {
  return [
    date.getFullYear(),
    String(date.getMonth() + 1).padStart(2, "0"),
    String(date.getDate()).padStart(2, "0")
  ].join("-")
}

function buildSignalDateFields(date) {
  if (!date || Number.isNaN(date.getTime())) {
    return {
      signalDateValue: Number.MAX_SAFE_INTEGER,
      signalTimeValue: Number.MAX_SAFE_INTEGER,
      signalDateKey: "date_pending",
      signalDateTitle: "日期待确认",
      displayDate: "",
      displayDateLabel: "日期待确认"
    }
  }

  const dayStart = getDayStart(date)
  const title = formatGroupTitle(dayStart)
  const dateKey = formatDateKey(dayStart)

  return {
    signalDateValue: dayStart.getTime(),
    signalTimeValue: date.getTime(),
    signalDateKey: dateKey,
    signalDateTitle: title,
    displayDate: dateKey,
    displayDateLabel: title
  }
}

function getDayStart(date) {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate())
}

function addDays(date, dayCount) {
  const nextDate = new Date(date)
  nextDate.setDate(nextDate.getDate() + dayCount)
  return nextDate
}

function getClockOffset(date) {
  return date.getHours() * 60 * 60 * 1000 +
    date.getMinutes() * 60 * 1000 +
    date.getSeconds() * 1000
}

function buildRadarDisplayOccurrence(activity = {}, fields = {}) {
  return {
    id: safeText(activity.id || activity.activityId || activity._id),
    activityId: safeText(activity.activityId || activity.id || activity._id),
    activityProductCode: safeText(activity.activityProductCode),
    startDate: safeText(activity.startDate),
    startTime: safeText(activity.startTime),
    endDate: safeText(activity.endDate),
    endTime: safeText(activity.endTime),
    startAt: safeText(activity.startAt),
    endAt: safeText(activity.endAt),
    updatedAt: safeText(activity.updatedAt),
    createdAt: safeText(activity.createdAt),
    publishSortValue: normalizeTimeValue(activity.publishSortValue),
    status: safeText(activity.status),
    publishStatus: safeText(activity.publishStatus),
    participationType: safeText(activity.participationType),
    participationText: safeText(activity.participationText),
    signalOrganizer: safeText(activity.signalOrganizer),
    signalTitle: safeText(activity.signalTitle),
    signalImage: safeText(activity.signalImage),
    signalCoverText: safeText(activity.signalCoverText),
    signalTime: safeText(activity.signalTime),
    signalLocation: safeText(activity.signalLocation),
    signalStatus: safeText(activity.signalStatus),
    signalStatusType: safeText(activity.signalStatusType),
    signalType: safeText(activity.signalType),
    signalCategoryText: safeText(activity.signalCategoryText),
    signalCategoryKey: safeText(activity.signalCategoryKey),
    signalAvailable: activity.signalAvailable !== false,
    heatCount: normalizeCount(activity.heatCount),
    favoriteCount: normalizeCount(activity.favoriteCount),
    signupCount: normalizeCount(activity.signupCount),
    relayCount: normalizeCount(activity.relayCount),
    presaleCount: normalizeCount(activity.presaleCount),
    participantLimit: normalizeCount(activity.participantLimit),
    recommendCount: normalizeCount(activity.recommendCount),
    heatDisplay: safeText(activity.heatDisplay),
    participationStatVisible: activity.participationStatVisible === true,
    participationDisplay: safeText(activity.participationDisplay),
    recommendDisplay: safeText(activity.recommendDisplay),
    feeBadgeText: safeText(activity.feeBadgeText),
    feeBadgeTone: safeText(activity.feeBadgeTone),
    signalDateValue: fields.signalDateValue,
    signalTimeValue: fields.signalTimeValue,
    signalDateKey: fields.signalDateKey,
    signalDateTitle: fields.signalDateTitle,
    displayDate: fields.displayDate,
    displayDateLabel: fields.displayDateLabel,
    signalOccurrenceId: fields.signalOccurrenceId
  }
}

function getActivityStartInfo(activity = {}) {
  const startDate = safeText(activity.startDate)
  const startTime = safeText(activity.startTime || activity.startTimeValue)
  const startAt = safeText(activity.startAt)

  if (startDate) {
    if (startTime.includes("T")) {
      const clockText = extractClockFromDateTimeText(startTime, "startTime")
      const date = clockText
        ? parseDateWithClock(startDate, clockText, "00:00:00", "startDate/startTime")
        : null
      return {
        date,
        hasDate: !!date,
        hasTime: !!date
      }
    }

    let date = parseDateWithClock(startDate, startTime, "00:00:00", "startDate/startTime")
    let hasTime = !!date && !!normalizeClockText(startTime)
    if (!date && startTime) {
      date = parseDateWithClock(startDate, "", "00:00:00", "startDate")
      hasTime = false
    }
    return {
      date,
      hasDate: !!date,
      hasTime
    }
  }

  if (startAt) {
    const date = parseDateTimeText(startAt, "startAt")
    return {
      date,
      hasDate: !!date,
      hasTime: !!date
    }
  }

  if (startTime.includes("T")) {
    const date = parseDateTimeText(startTime, "startTime")
    return {
      date,
      hasDate: !!date,
      hasTime: !!date
    }
  }

  return {
    date: null,
    hasDate: false,
    hasTime: false
  }
}

function getActivityEndInfo(activity = {}) {
  const endDate = safeText(activity.endDate)
  const endTime = safeText(activity.endTime)
  const endAt = safeText(activity.endAt)

  if (endDate) {
    if (endTime.includes("T")) {
      const clockText = extractClockFromDateTimeText(endTime, "endTime")
      const date = clockText
        ? parseDateWithClock(endDate, clockText, "23:59:00", "endDate/endTime")
        : null
      return {
        date,
        hasDate: !!date
      }
    }

    let date = parseDateWithClock(endDate, endTime, "23:59:00", "endDate/endTime")
    if (!date && endTime) {
      date = parseDateWithClock(endDate, "", "23:59:00", "endDate")
    }
    return {
      date,
      hasDate: !!date
    }
  }

  if (endAt) {
    const date = parseDateTimeText(endAt, "endAt")
    return {
      date,
      hasDate: !!date
    }
  }

  if (endTime.includes("T")) {
    const date = parseDateTimeText(endTime, "endTime")
    return {
      date,
      hasDate: !!date
    }
  }

  return {
    date: null,
    hasDate: false
  }
}

function expandActivityAcrossDisplayDays(activity = {}, now = new Date()) {
  const startInfo = getActivityStartInfo(activity)
  if (!startInfo.hasDate) {
    const fields = Object.assign({}, buildSignalDateFields(null), {
      signalOccurrenceId: `${activity.id || activity.activityId || "date_pending"}_date_pending`
    })
    return [buildRadarDisplayOccurrence(activity, fields)]
  }

  const endInfo = getActivityEndInfo(activity)
  const endDate = endInfo.hasDate ? endInfo.date : startInfo.date
  const todayStart = getDayStart(now)
  const startDay = getDayStart(startInfo.date)
  const endDay = getDayStart(endDate)

  if (endDay.getTime() < todayStart.getTime()) return []

  let cursor = startDay.getTime() < todayStart.getTime() ? todayStart : startDay
  const items = []
  const maxDisplayDays = 370
  const startClockOffset = startInfo.hasTime ? getClockOffset(startInfo.date) : Number.MAX_SAFE_INTEGER

  for (let index = 0; index < maxDisplayDays && cursor.getTime() <= endDay.getTime(); index += 1) {
    const fields = buildSignalDateFields(cursor)
    const occurrenceFields = Object.assign({}, fields, {
      signalTimeValue: startInfo.hasTime
        ? cursor.getTime() + startClockOffset
        : Number.MAX_SAFE_INTEGER,
      signalOccurrenceId: `${activity.id || activity.activityId || "activity"}_${fields.signalDateKey}`
    })
    items.push(buildRadarDisplayOccurrence(activity, occurrenceFields))
    cursor = addDays(cursor, 1)
  }

  return items
}

function buildFallbackCover(activity = {}) {
  const title = safeText(activity.title || activity.name || activity.activityTitle, "Radar")
  return title.slice(0, 2).toUpperCase()
}

function inferCategoryKey(activity = {}) {
  const values = [
    activity.category,
    activity.categoryKey,
    activity.type,
    activity.activityType,
    activity.signalType,
    activity.activityCategory,
    activity.tags && activity.tags.join(" ")
  ].map(value => safeText(value).toLowerCase()).filter(Boolean)
  const joined = values.join(" ")

  if (!joined) return "leisure"
  if (joined.includes("live") || joined.includes("直播") || joined.includes("现场")) return "live"
  if (joined.includes("社群") || joined.includes("社交") || joined.includes("social")) return "community"
  if (joined.includes("讲座") || joined.includes("课") || joined.includes("lecture")) return "lecture"
  if (joined.includes("演出") || joined.includes("音乐") || joined.includes("show")) return "show"
  if (joined.includes("亲子") || joined.includes("family")) return "family"
  if (joined.includes("展览") || joined.includes("exhibit") || joined.includes("museum")) return "exhibit"
  if (joined.includes("运动") || joined.includes("户外") || joined.includes("outdoor") || joined.includes("sport")) return "sport"
  if (joined.includes("美食") || joined.includes("咖啡") || joined.includes("餐") || joined.includes("food") || joined.includes("store")) return "food"
  if (joined.includes("折扣") || joined.includes("优惠") || joined.includes("discount")) return "discount"
  if (joined.includes("公益") || joined.includes("charity")) return "charity"
  if (joined.includes("市集") || joined.includes("market")) return "market"
  if (joined.includes("节日") || joined.includes("festival")) return "festival"
  if (joined.includes("手作") || joined.includes("手工") || joined.includes("craft")) return "craft"
  if (joined.includes("休闲") || joined.includes("promotion") || joined.includes("限时")) return "leisure"

  return "leisure"
}

function normalizeCount(value, fallback = 0) {
  const numberValue = Number(value)
  return Number.isFinite(numberValue) && numberValue >= 0 ? Math.floor(numberValue) : fallback
}

function formatCompactCount(value) {
  const count = normalizeCount(value)

  if (count <= 999) return String(count)
  if (count < 10000) return "999+"
  if (count >= 990000) return "99万+"

  const wanValue = count / 10000
  const displayValue = wanValue >= 10
    ? Math.floor(wanValue)
    : Math.floor(wanValue * 10) / 10

  return `${displayValue}万`
}

function pickCount(activity = {}, keys = []) {
  for (let index = 0; index < keys.length; index += 1) {
    const key = keys[index]
    if (activity[key] !== undefined && activity[key] !== null && activity[key] !== "") {
      return normalizeCount(activity[key])
    }
  }

  return 0
}

function resolveParticipationType(activity = {}) {
  const type = safeText(activity.participationType).toLowerCase()

  return activity.isPaid === true || type === "presale" ? "presale" : "none"
}

function buildParticipationStat(participationType, counts = {}) {
  const count = normalizeCount(counts.participantCount)
  const limit = normalizeCount(counts.participantLimit)

  return {
    visible: true,
    display: limit > 0 ? `${formatCompactCount(count)}/${formatCompactCount(limit)}` : formatCompactCount(count)
  }
}

function buildParticipationText(participationType, isPaid) {
  return participationType === "presale" || isPaid ? "加密信号" : "开放信号"
}

function resolveFeeBadge(activity = {}) {
  const participationType = resolveParticipationType(activity)
  const price = Number(safeText(activity.price || activity.adultPrice || activity.fee).replace(/[^\d.]/g, ""))
  const isPaid = activity.isPaid === true || participationType === "presale" || (Number.isFinite(price) && price > 0)

  return {
    text: isPaid ? "加密信号" : "开放信号",
    tone: isPaid ? "paid" : "free"
  }
}

function normalizeActivity(activity = {}) {
  const startInfo = getActivityStartInfo(activity)
  const date = startInfo.date
  const organizer = safeText(
    activity.organizer || activity.organizerName || activity.shopName || activity.hostName || activity.venueName,
    "Radar 主办方"
  )
  const title = safeText(activity.title || activity.name || activity.activityTitle, "未命名活动")
  const image = safeText(
    activity.squareImage || activity.cover || activity.image || activity.poster || activity.banner || activity.coverImage,
    ""
  )
  const location = safeText(
    activity.location || activity.address || activity.place || activity.locationText || activity.venueName || activity.district,
    "活动信号点"
  )
  const displayStatus = activityStatus.getActivityDisplayStatus(activity)
  const status = displayStatus.displayStatus || safeText(activity.statusText || activity.tag || activity.badge, "报名中")
  const statusType = displayStatus.statusKey || safeText(activity.status, "enrolling")
  const typeText = getRadarCategoryText(activity.activityType || activity.typeText || activity.categoryText, "活动")
  const categoryText = getRadarCategoryText(
    activity.categoryLabel || activity.signalCategoryText || activity.categoryKey || activity.activityType || typeText,
    "活动"
  )
  const participationType = resolveParticipationType(activity)
  const participationText = buildParticipationText(participationType, activity.isPaid === true)
  const heatCount = pickCount(activity, ["heatCount", "favoriteCount"])
  const favoriteCount = pickCount(activity, ["favoriteCount", "heatCount"])
  const signupCount = pickCount(activity, ["signupCount"])
  const relayCount = pickCount(activity, ["relayCount"])
  const presaleCount = pickCount(activity, ["presaleCount"])
  const participantCount = Math.max(
    pickCount(activity, ["joinedCount", "participantCount", "participationCount"]),
    signupCount + relayCount + presaleCount
  )
  const participantLimit = pickCount(activity, ["participantLimit", "capacityLimit", "capacity"])
  const recommendCount = pickCount(activity, ["recommendCount"])
  const participationStat = buildParticipationStat(participationType, {
    participantCount,
    participantLimit
  })
  const feeBadge = resolveFeeBadge(activity)
  const publishSortValue = resolvePublishSortValue(activity)

  return Object.assign({
    id: safeText(activity.id || activity.activityId || activity._id, `${title}_${date ? date.getTime() : "date_pending"}`),
    activityId: safeText(activity.activityId || activity.id || activity._id),
    activityProductCode: safeText(activity.activityProductCode)
  }, buildSignalDateFields(startInfo.hasDate ? date : null), {
    startDate: safeText(activity.startDate),
    startTime: safeText(activity.startTime),
    endDate: safeText(activity.endDate),
    endTime: safeText(activity.endTime),
    startAt: safeText(activity.startAt),
    endAt: safeText(activity.endAt),
    updatedAt: safeText(activity.updatedAt),
    createdAt: safeText(activity.createdAt),
    publishSortValue,
    status: safeText(activity.status),
    publishStatus: safeText(activity.publishStatus),
    participationType,
    participationText,
    signalOrganizer: organizer,
    signalTitle: title,
    signalImage: image,
    signalCoverText: buildFallbackCover(activity),
    signalTime: safeText(activity.timeText || activity.dateText || activity.startTime || activity.activityTime || activity.time, "时间待确认"),
    signalLocation: location,
    signalStatus: status,
    signalStatusType: statusType,
    signalType: typeText,
    signalCategoryText: categoryText,
    signalCategoryKey: inferCategoryKey(activity),
    signalAvailable: activity.isAvailable !== false && !["full", "ended"].includes(statusType),
    heatCount,
    favoriteCount,
    signupCount,
    relayCount,
    presaleCount,
    participantLimit,
    recommendCount,
    heatDisplay: formatCompactCount(heatCount),
    participationStatVisible: participationStat.visible,
    participationDisplay: participationStat.display,
    recommendDisplay: formatCompactCount(recommendCount),
    feeBadgeText: categoryText,
    feeBadgeTone: feeBadge.tone
  })
}

function groupActivities(activities = []) {
  const groupMap = {}

  activities.forEach(activity => {
    const key = activity.signalDateKey
    if (!groupMap[key]) {
      groupMap[key] = {
        key,
        title: activity.signalDateTitle,
        sortValue: activity.signalDateValue,
        publishSortValue: normalizeTimeValue(activity.publishSortValue),
        items: []
      }
    }
    groupMap[key].publishSortValue = Math.max(
      normalizeTimeValue(groupMap[key].publishSortValue),
      normalizeTimeValue(activity.publishSortValue)
    )
    groupMap[key].items.push(activity)
  })

  return Object.keys(groupMap)
    .map(key => groupMap[key])
    .sort((a, b) => {
      const publishDelta = normalizeTimeValue(b.publishSortValue) - normalizeTimeValue(a.publishSortValue)
      return publishDelta || (a.sortValue - b.sortValue)
    })
    .map(group => Object.assign({}, group, {
      items: group.items.sort((a, b) => {
        const publishDelta = normalizeTimeValue(b.publishSortValue) - normalizeTimeValue(a.publishSortValue)
        return publishDelta || (a.signalTimeValue - b.signalTimeValue)
      })
    }))
}

Page({
  data: {
    radarNavHeaderStyle: "height: 70px;",
    radarMessageCapsuleStyle: "top: 30px; left: 8px; width: 87px; height: 32px;",
    hasInformationSignal: false,
    signalFilters: SIGNAL_FILTERS,
    selectedFilter: "all",
    searchKeyword: "",
    searchInputFocus: false,
    isSearchPanelOpen: false,
    isSearchMode: false,
    isSearchingActivities: false,
    searchResultsCount: 0,
    radarRefreshing: false,
    categoryCollapsed: false,
    groupedActivities: []
  },

  onLoad() {
    this.initRadarNavigationLayout()
    this._skipNextOnShowRefresh = true
    this.syncCustomTabBar()
    this.refreshRadarData()
  },

  onResize() {
    this.initRadarNavigationLayout()
  },

  initRadarNavigationLayout() {
    let statusBarHeight = 24
    let menuTop = 30
    let menuHeight = 32
    let menuWidth = 87
    let menuRightGap = 8
    let navHeight = 70

    try {
      const systemInfo = wx.getSystemInfoSync ? wx.getSystemInfoSync() : {}
      const windowWidth = Number(systemInfo.windowWidth || 375)
      statusBarHeight = Number(systemInfo.statusBarHeight || statusBarHeight)
      if (wx.getMenuButtonBoundingClientRect) {
        const menuRect = wx.getMenuButtonBoundingClientRect()
        if (menuRect && menuRect.top && menuRect.height) {
          menuTop = Number(menuRect.top)
          menuHeight = Number(menuRect.height)
          menuWidth = Number(menuRect.width || menuWidth)
          menuRightGap = Math.max(8, windowWidth - Number(menuRect.right || windowWidth - 8))
          navHeight = Number(menuRect.bottom) + 8
        } else {
          menuTop = statusBarHeight + 6
          navHeight = menuTop + menuHeight + 8
        }
      }
    } catch (error) {
      menuTop = statusBarHeight + 6
      navHeight = menuTop + menuHeight + 8
    }

    this.setData({
      radarNavHeaderStyle: `height: ${navHeight}px;`,
      radarMessageCapsuleStyle: `top: ${menuTop}px; left: ${menuRightGap}px; width: ${menuWidth + menuHeight}px; height: ${menuHeight}px;`
    })
  },

  onShow() {
    this.syncCustomTabBar()
    this.refreshInformationSignal()
    if (this._skipNextOnShowRefresh) {
      this._skipNextOnShowRefresh = false
      return
    }
    this.refreshRadarData()
  },

  openInformationCenter() {
    informationCenterService.openCenter()
  },

  openRadarSearch() {
    triggerLightHaptic()
    if (this.data.isSearchPanelOpen) {
      this.closeRadarSearch()
      return
    }
    this.setData({
      isSearchPanelOpen: true,
      isSearchMode: false,
      searchInputFocus: true,
      searchKeyword: "",
      searchResultsCount: 0,
      isSearchingActivities: false,
      groupedActivities: []
    })
  },

  closeRadarSearch() {
    triggerLightHaptic()
    this.setData({
      isSearchPanelOpen: false,
      isSearchMode: false,
      searchInputFocus: false,
      searchKeyword: "",
      searchResultsCount: 0,
      isSearchingActivities: false,
      categoryCollapsed: false
    })
    this.refreshActivities()
  },

  clearRadarSearch() {
    this.setData({
      searchKeyword: "",
      searchInputFocus: true,
      isSearchMode: false,
      searchResultsCount: 0,
      isSearchingActivities: false,
      groupedActivities: []
    })
  },

  async refreshInformationSignal() {
    const snapshot = await informationCenterService.loadSnapshot()
    this.setData({ hasInformationSignal: !!snapshot.hasSignal })
  },

  onPullDownRefresh() {
    this.refreshByPullDown()
  },

  syncCustomTabBar() {
    if (typeof this.getTabBar !== "function") return

    const tabBar = this.getTabBar()
    if (!tabBar || typeof tabBar.setTabState !== "function") return

    tabBar.setTabState({
      selected: 3,
      theme: "radar"
    })
  },

  refreshRadarData() {
    if (this._radarLoadPromise) return this._radarLoadPromise

    const task = this.refreshActivities()
    this._radarLoadPromise = task.finally(() => {
      this._radarLoadPromise = null
    })
    return this._radarLoadPromise
  },

  async refreshActivities() {
    const requestToken = Number(this._radarActivityRequestToken || 0) + 1
    this._radarActivityRequestToken = requestToken
    const filterId = this.data.selectedFilter
    const isSearchMode = this.data.isSearchPanelOpen && this.data.isSearchMode
    const keyword = isSearchMode ? safeText(this.data.searchKeyword).toLowerCase() : ""
    const now = new Date()
    const listActivities = await fetchPublicCloudActivities()
    if (requestToken !== this._radarActivityRequestToken) return

    const matchedActivities = listActivities
      .filter(activity => {
        if (!shouldShowActivityOnRadarHome(activity, now)) return false
        return true
      })
      .map(normalizeActivity)
      .filter(activity => {
        if (!isSearchMode && filterId !== "all" && activity.signalCategoryKey !== filterId) return false

        if (!keyword) return true

        return [
          activity.signalTitle,
          activity.signalOrganizer,
          activity.signalLocation,
          activity.signalStatus,
          activity.participationText,
          activity.signalType,
          activity.signalCategoryText,
          activity.startDate,
          activity.startTime,
          activity.endDate,
          activity.endTime
        ].join(" ").toLowerCase().includes(keyword)
      })
    const activities = matchedActivities
      .reduce((items, activity) => items.concat(expandActivityAcrossDisplayDays(activity, now)), [])

    this.setData({
      groupedActivities: groupActivities(activities),
      searchResultsCount: isSearchMode ? matchedActivities.length : 0,
      isSearchingActivities: false
    })
  },

  async refreshByPullDown() {
    if (this.data.radarRefreshing) return

    this.setData({ radarRefreshing: true })

    try {
      await this.refreshActivities()
    } catch (error) {
      console.error("Radar 下拉刷新失败：", error)
      wx.showToast({
        title: "刷新失败，请重试",
        icon: "none"
      })
    } finally {
      this.setData({ radarRefreshing: false })
      if (wx && typeof wx.stopPullDownRefresh === "function") {
        wx.stopPullDownRefresh()
      }
    }
  },

  handleRadarRefresherRefresh() {
    this.refreshByPullDown()
  },

  handlePageScroll(event) {
    const scrollTop = Number(event && event.detail && event.detail.scrollTop) || 0
    const categoryCollapsed = this.data.categoryCollapsed
      ? scrollTop > 118
      : scrollTop > 176

    if (categoryCollapsed === this.data.categoryCollapsed) return

    this.setData({ categoryCollapsed })
  },

  handleFilterTap(event) {
    const selectedFilter = String(event.currentTarget.dataset.id || "all")
    triggerLightHaptic()
    this.setData({ selectedFilter })
    this.refreshActivities()
  },

  handleSearchInput(event) {
    this.setData({
      searchKeyword: event.detail.value || ""
    })
  },

  handleTopSearch() {
    const keyword = safeText(this.data.searchKeyword)
    if (!keyword) {
      wx.showToast({ title: "请输入搜索内容", icon: "none" })
      return
    }
    triggerLightHaptic()
    this.setData({
      isSearchMode: true,
      searchInputFocus: false,
      groupedActivities: [],
      searchResultsCount: 0,
      isSearchingActivities: true
    })
    if (wx.hideKeyboard) wx.hideKeyboard()
    this.refreshActivities()
  },

  handleRadarRefresh() {
    triggerLightHaptic()
    this.refreshActivities()
  },

  handleActivityTap(event) {
    const id = String(event.currentTarget.dataset.id || "")
    if (!id) return

    triggerLightHaptic()
    wx.navigateTo({
      url: `/pkgRadar/pages/radar_activity_detail/radar_activity_detail?id=${id}`
    })
  },

  async handlePublishTap() {
    triggerLightHaptic()

    const identity = getPublishIdentityState()
    if (!identity.canUseFcIdentity) {
      showPublishIdentityGuide(identity)
      return
    }

    let canPublish = false
    try {
      canPublish = await hasMerchantPublishAccess()
    } catch (error) {
      console.error("检查活动发布商户权限失败：", error)
    }

    if (!canPublish) {
      showMerchantRequiredGuide()
      return
    }

    wx.navigateTo({
      url: "/pkgBase/pages/merchant_offline_activity_publish/merchant_offline_activity_publish"
    })
  },

})
