const ACTIVITY_STATUS_TEXT = {
  published: "报名中",
  enrolling: "报名中",
  upcoming: "即将开始",
  ongoing: "进行中",
  full: "已满员",
  ended: "已结束",
  offline: "已下架",
  closed: "已下架",
  draft: "草稿",
  duplicate: "重复归档",
  deleted: "已删除",
  cancelled: "已取消",
  canceled: "已取消"
}

function safeText(value, fallback = "") {
  const text = String(value || "").trim()
  return text || fallback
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

  return [
    String(hour).padStart(2, "0"),
    String(minute).padStart(2, "0"),
    String(second).padStart(2, "0")
  ].join(":")
}

function parseDateTime(value) {
  if (value === undefined || value === null || value === "") return null

  if (typeof value === "number") {
    const numericDate = new Date(value)
    return Number.isNaN(numericDate.getTime()) ? null : numericDate
  }

  const text = safeText(value)
  if (!text) return null

  const date = new Date(text)
  return Number.isNaN(date.getTime()) ? null : date
}

function parseDateWithClock(dateValue, timeValue, fallbackClock = "23:59:00") {
  const dateText = safeText(dateValue)
  if (!dateText) return null

  const rawTimeText = safeText(timeValue)
  let clockText = normalizeClockText(rawTimeText, fallbackClock)
  if (!clockText && rawTimeText.includes("T")) {
    const timeDate = parseDateTime(rawTimeText)
    if (timeDate) {
      clockText = [
        String(timeDate.getHours()).padStart(2, "0"),
        String(timeDate.getMinutes()).padStart(2, "0"),
        String(timeDate.getSeconds()).padStart(2, "0")
      ].join(":")
    }
  }

  if (!clockText) clockText = normalizeClockText("", fallbackClock)
  return parseDateTime(`${dateText}T${clockText}+08:00`)
}

function getActivityEndTime(activity = {}) {
  const endAt = activity.endAt || activity.end_at
  const endDate = activity.endDate || activity.end_date
  const endTime = activity.endTime || activity.end_time || activity.endTimeValue || activity.end_time_value

  const directEnd = parseDateTime(endAt)
  if (directEnd) return directEnd.getTime()

  if (safeText(endDate)) {
    const combinedEnd = parseDateWithClock(endDate, endTime, "23:59:00")
    return combinedEnd ? combinedEnd.getTime() : NaN
  }

  const timeOnlyEnd = parseDateTime(endTime)
  return timeOnlyEnd ? timeOnlyEnd.getTime() : NaN
}

function getActivityStartTime(activity = {}) {
  const startAt = activity.startAt || activity.start_at
  const startDate = activity.startDate || activity.start_date
  const startTime = activity.startTime || activity.start_time || activity.startTimeValue || activity.start_time_value

  const directStart = parseDateTime(startAt)
  if (directStart) return directStart.getTime()

  if (safeText(startDate)) {
    const combinedStart = parseDateWithClock(startDate, startTime, "00:00:00")
    return combinedStart ? combinedStart.getTime() : NaN
  }

  const timeOnlyStart = parseDateTime(startTime)
  return timeOnlyStart ? timeOnlyStart.getTime() : NaN
}

function isActivityEnded(activity = {}, nowValue = Date.now()) {
  const endTime = getActivityEndTime(activity)
  return Number.isFinite(endTime) && nowValue > endTime
}

function getRawStatusKey(activity = {}) {
  return safeText(activity.status || activity.publishStatus || activity.publish_status).toLowerCase()
}

function getActivityDisplayStatus(activity = {}, nowValue = Date.now()) {
  const rawStatus = getRawStatusKey(activity)

  if (
    rawStatus === "deleted" ||
    rawStatus === "duplicate" ||
    rawStatus === "offline" ||
    rawStatus === "closed" ||
    rawStatus === "cancelled" ||
    rawStatus === "canceled"
  ) {
    return {
      statusKey: rawStatus === "closed" ? "offline" : rawStatus,
      displayStatus: ACTIVITY_STATUS_TEXT[rawStatus] || rawStatus
    }
  }

  if (rawStatus === "draft") {
    return {
      statusKey: "draft",
      displayStatus: ACTIVITY_STATUS_TEXT.draft
    }
  }

  if (isActivityEnded(activity, nowValue)) {
    return {
      statusKey: "ended",
      displayStatus: ACTIVITY_STATUS_TEXT.ended
    }
  }

  const startTime = getActivityStartTime(activity)
  if (Number.isFinite(startTime) && nowValue >= startTime) {
    return {
      statusKey: "ongoing",
      displayStatus: ACTIVITY_STATUS_TEXT.ongoing
    }
  }

  const fallbackKey = rawStatus || "enrolling"
  return {
    statusKey: fallbackKey,
    displayStatus: ACTIVITY_STATUS_TEXT[fallbackKey] || fallbackKey || ACTIVITY_STATUS_TEXT.enrolling
  }
}

function shouldShowActivityAsOpen(activity = {}, nowValue = Date.now()) {
  const status = getActivityDisplayStatus(activity, nowValue).statusKey
  return !["deleted", "duplicate", "offline", "closed", "cancelled", "canceled", "draft", "ended"].includes(status)
}

module.exports = {
  getActivityEndTime,
  getActivityStartTime,
  isActivityEnded,
  getActivityDisplayStatus,
  shouldShowActivityAsOpen
}
