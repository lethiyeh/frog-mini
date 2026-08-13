const radarStore = require("../../services/radar_mock_store")
const offlineActivityOrderService = require("../../services/offline_activity_order_service")
const activityStatus = require("../../services/activity_status")
const userStateService = require("../../../shared/services/user-state-service")

const OFFLINE_ACTIVITY_COLLECTION = "fc_offline_activities"
const OFFLINE_ACTIVITY_ORDER_COLLECTION = "fc_offline_activity_orders"
const OFFLINE_ACTIVITY_PREVIEW_STORAGE_KEY = "fc_offline_activity_preview"
const PAID_VERIFICATION_METHOD = "onsite_qr_verify"
const PAID_VERIFICATION_METHOD_TEXT = "到场扫码核销"
const REFUND_POLICY_TEXT_MAP = {
  refundable: "可退款",
  no_refund: "不支持退款",
  before_24h: "可退款",
  before_48h: "可退款"
}

const PARTICIPATION_TYPE_TEXT = {
  none: "免费",
  presale: "预售"
}

const REGISTRATION_GENDER_OPTIONS = ["男", "女", "不方便说"]

const DETAIL_RICH_IMAGE_STYLE = [
  "max-width:100%",
  "width:100%",
  "height:auto",
  "display:block",
  "margin:18rpx auto",
  "box-sizing:border-box"
].join(";")

function safeText(value, fallback = "") {
  const text = String(value || "").trim()
  return text || fallback
}

function normalizeRefundPolicy(value) {
  const policy = safeText(value)
  if (policy === "before_24h" || policy === "before_48h") return "refundable"
  return REFUND_POLICY_TEXT_MAP[policy] ? policy : "refundable"
}

function getRefundPolicyText(value) {
  const policy = normalizeRefundPolicy(value)
  return REFUND_POLICY_TEXT_MAP[policy] || REFUND_POLICY_TEXT_MAP.refundable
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

function getActivityActionIdentityState() {
  const fcId = safeText(wx.getStorageSync("fc_id"))
  const forceVisitorMode = userStateService.isForceVisitorMode()

  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: !!fcId && !forceVisitorMode
  }
}

function isActivityIdentityError(error) {
  return safeText(error && error.stage) === "identity" ||
    safeText(error && error.code) === "FORCE_VISITOR_MODE" ||
    safeText(error && error.code) === "FC_ID_REQUIRED"
}

function isCollectionNotExists(error) {
  const message = `${safeText(error && error.errMsg)} ${safeText(error && error.message)}`
  return message.includes("collection not exists") ||
    message.includes("Db or Table not exist") ||
    message.includes("DATABASE_COLLECTION_NOT_EXIST") ||
    safeText(error && error.errCode) === "-502005"
}

function isLocalActivityImagePath(value) {
  const text = safeText(value)
  return (
    text.includes("__tmp__") ||
    text.indexOf("wxfile://") === 0 ||
    text.indexOf("http://127.0.0.1") === 0 ||
    text.indexOf("blob:") === 0
  )
}

function isCloudActivityImagePath(value) {
  return safeText(value).indexOf("cloud://") === 0
}

function sanitizeActivityImagePath(value) {
  const text = safeText(value)
  return text && !isLocalActivityImagePath(text) ? text : ""
}

function normalizeActivityImageList(list = []) {
  return (Array.isArray(list) ? list : [])
    .map(sanitizeActivityImagePath)
    .filter(Boolean)
    .slice(0, 5)
}

function getImgSrcFromTag(tag = "") {
  const quotedMatch = String(tag || "").match(/\ssrc\s*=\s*(["'])(.*?)\1/i)
  if (quotedMatch) return safeText(quotedMatch[2])

  const unquotedMatch = String(tag || "").match(/\ssrc\s*=\s*([^\s>]+)/i)
  return unquotedMatch ? safeText(unquotedMatch[1]) : ""
}

function normalizeActivityDetailImageTag(tag = "") {
  const source = getImgSrcFromTag(tag)
  if (isLocalActivityImagePath(source)) return ""

  const cleanTag = String(tag || "")
    .replace(/\sstyle\s*=\s*(["']).*?\1/ig, "")
    .replace(/\swidth\s*=\s*(["']).*?\1/ig, "")
    .replace(/\sheight\s*=\s*(["']).*?\1/ig, "")
    .replace(/\swidth\s*=\s*[^\s>]+/ig, "")
    .replace(/\sheight\s*=\s*[^\s>]+/ig, "")

  return cleanTag.replace(/<img\b/i, `<img style="${DETAIL_RICH_IMAGE_STYLE}"`)
}

function sanitizeActivityDetailHtml(html = "") {
  const safeHtml = String(html || "")
  if (!safeHtml) return ""

  return safeHtml.replace(/<img\b[^>]*>/gi, tag => normalizeActivityDetailImageTag(tag))
}

function replaceAllText(text, fromValue, toValue) {
  if (!fromValue) return text
  return String(text || "").split(fromValue).join(toValue)
}

function extractCloudImageSourcesFromHtml(html = "") {
  const sourceMap = Object.create(null)
  const sources = []
  const tagReg = /<img\b[^>]*>/gi
  let match

  while ((match = tagReg.exec(String(html || "")))) {
    const source = getImgSrcFromTag(match[0])
    if (!source || !isCloudActivityImagePath(source) || sourceMap[source]) continue

    sourceMap[source] = true
    sources.push(source)
  }

  return sources
}

function removeImageTagsBySources(html = "", sources = []) {
  const sourceMap = sources.reduce((map, source) => {
    map[source] = true
    return map
  }, Object.create(null))

  return String(html || "").replace(/<img\b[^>]*>/gi, tag => {
    const source = getImgSrcFromTag(tag)
    return sourceMap[source] ? "" : tag
  })
}

function getCloudTempFileURLs(fileList = []) {
  if (!wx.cloud || typeof wx.cloud.getTempFileURL !== "function") {
    return Promise.resolve([])
  }

  return new Promise(resolve => {
    wx.cloud.getTempFileURL({
      fileList,
      success(res) {
        resolve(Array.isArray(res.fileList) ? res.fileList : [])
      },
      fail() {
        resolve([])
      }
    })
  })
}

async function resolveActivityDetailHtmlImages(html = "") {
  const safeHtml = sanitizeActivityDetailHtml(html)
  const cloudSources = extractCloudImageSourcesFromHtml(safeHtml)
  if (!cloudSources.length) return safeHtml

  const fileList = await getCloudTempFileURLs(cloudSources)
  const unresolvedSources = cloudSources.reduce((map, source) => {
    map[source] = true
    return map
  }, Object.create(null))

  let nextHtml = safeHtml

  fileList.forEach(item => {
    const fileID = safeText(item && item.fileID)
    const tempFileURL = safeText(item && item.tempFileURL)
    if (!fileID || !tempFileURL) return

    delete unresolvedSources[fileID]
    nextHtml = replaceAllText(nextHtml, fileID, tempFileURL)
  })

  return removeImageTagsBySources(nextHtml, Object.keys(unresolvedSources))
}

function formatPrice(activity = {}) {
  const isPaid = activity.isPaid === true || safeText(activity.signalType) === "encrypted" || String(activity.fee || "").includes("元")
  const price = safeText(activity.ticketPrice || activity.activitySkuPrice || activity.price)
  const model = safeText(activity.ticketModel || activity.activitySkuModel)
  const unit = safeText(activity.ticketUnit || activity.activitySkuUnit || activity.unit)
  const adultPrice = safeText(activity.adultPrice)
  const childPrice = safeText(activity.childPrice)

  if (isPaid && price && model) return `${model} ￥${price}${unit ? ` / ${unit}` : ""}`
  if (isPaid && (adultPrice || childPrice)) {
    return [
      adultPrice ? `成人 ￥${adultPrice}` : "",
      childPrice ? `儿童 ￥${childPrice}` : ""
    ].filter(Boolean).join(" / ")
  }
  if (isPaid && price) return `￥${price}`
  if (isPaid && activity.fee) return safeText(activity.fee)
  return "免费"
}

function getPaidTicketItemLabel(index) {
  const map = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"]
  return `收费项${map[index] || index + 1}`
}

function normalizeTicketItems(activity = {}) {
  const source = Array.isArray(activity.ticketItems) && activity.ticketItems.length
    ? activity.ticketItems
    : (Array.isArray(activity.activitySkuList) && activity.activitySkuList.length
      ? activity.activitySkuList
      : (Array.isArray(activity.skuList) ? activity.skuList : []))

  const list = source.map((item, index) => {
    const model = safeText(item && (item.model || item.ticketModel || item.name || item.title))
    const price = safeText(item && (item.price || item.ticketPrice))
    const unit = safeText(item && (item.unit || item.ticketUnit || activity.ticketUnit || activity.activitySkuUnit || activity.unit), "张")
    const stock = safeText(item && (item.stock || item.ticketStock))

    return {
      id: safeText(item && item.id, `ticket_item_${index}`),
      label: getPaidTicketItemLabel(index),
      model,
      price,
      unit,
      stock,
      displayName: model || getPaidTicketItemLabel(index),
      priceText: price ? `￥${price}` : "价格待确认"
    }
  }).filter(item => item.model || item.price || item.stock)

  if (list.length) return list

  const legacyModel = safeText(activity.ticketModel || activity.activitySkuModel || activity.model || activity.specName || activity.spec || "活动票")
  const legacyPrice = safeText(activity.ticketPrice || activity.activitySkuPrice || activity.price || activity.adultPrice)
  const legacyUnit = safeText(activity.ticketUnit || activity.activitySkuUnit || activity.unit, "张")
  const legacyStock = safeText(activity.ticketStock || activity.activitySkuStock || activity.stock)

  if (!legacyPrice && !legacyModel) return []

  return [{
    id: "ticket_item_0",
    label: getPaidTicketItemLabel(0),
    model: legacyModel,
    price: legacyPrice,
    unit: legacyUnit,
    stock: legacyStock,
    displayName: legacyModel,
    priceText: legacyPrice ? `￥${legacyPrice}` : "价格待确认"
  }]
}

function getSelectedTicketItem(ticketItems = [], selectedTicketItemId = "") {
  if (!Array.isArray(ticketItems) || !ticketItems.length) return null
  return ticketItems.find(item => item.id === selectedTicketItemId) || ticketItems[0]
}

function applySelectedTicketItemToDetail(detail = {}, selectedTicketItemId = "") {
  const ticketItems = Array.isArray(detail.ticketItems) ? detail.ticketItems : []
  const selectedTicketItem = getSelectedTicketItem(ticketItems, selectedTicketItemId || detail.selectedTicketItemId)
  if (!selectedTicketItem) return detail

  const feeText = `${selectedTicketItem.displayName} ${selectedTicketItem.priceText}${selectedTicketItem.unit ? ` / ${selectedTicketItem.unit}` : ""}`

  return Object.assign({}, detail, {
    selectedTicketItemId: selectedTicketItem.id,
    selectedTicketItem,
    feeText,
    price: selectedTicketItem.price,
    amount: safeText(selectedTicketItem.price).replace(/[^\d.]/g, "")
  })
}

function getPrimaryPrice(activity = {}) {
  return safeText(activity.ticketPrice || activity.activitySkuPrice || activity.price || activity.adultPrice || activity.fee).replace(/[^\d.]/g, "")
}

function calculateRecommendRewardAmount(priceValue, rewardType, rewardValue) {
  const price = Number(String(priceValue || "").replace(/[^\d.]/g, ""))
  const reward = Number(String(rewardValue || "").replace(/[^\d.]/g, ""))
  if (!Number.isFinite(price) || price <= 0 || !Number.isFinite(reward) || reward <= 0) return 0
  if (rewardType === "percent") return Math.round(price * reward) / 100
  if (rewardType === "fixed") return Math.min(Math.round(reward * 100) / 100, price)
  return 0
}

function getRawActivityPrice(activity = {}) {
  return activity.ticketPrice || activity.activitySkuPrice || activity.price || activity.adultPrice || activity.fee || ""
}

function hasOwnValue(target = {}, key = "") {
  return Object.prototype.hasOwnProperty.call(target, key) && target[key] !== undefined && target[key] !== null && target[key] !== ""
}

function parseMoney(value) {
  if (value === undefined || value === null || value === "") return NaN
  const numberValue = Number(String(value).replace(/[^\d.]/g, ""))
  return Number.isFinite(numberValue) ? numberValue : NaN
}

function hasPositiveMoney(value) {
  const amount = parseMoney(value)
  return Number.isFinite(amount) && amount > 0
}

function hasPositiveTicketItem(activity = {}) {
  const source = Array.isArray(activity.ticketItems) && activity.ticketItems.length
    ? activity.ticketItems
    : (Array.isArray(activity.activitySkuList) && activity.activitySkuList.length
      ? activity.activitySkuList
      : (Array.isArray(activity.skuList) ? activity.skuList : []))

  return source.some(item => hasPositiveMoney(item && (item.price || item.ticketPrice || item.amount)))
}

function hasOtherCharge(activity = {}) {
  return hasPositiveMoney(activity.childPrice) ||
    hasPositiveMoney(activity.ticketPrice) ||
    hasPositiveMoney(activity.activitySkuPrice) ||
    hasPositiveMoney(activity.fee) ||
    hasPositiveTicketItem(activity)
}

function isFreeActivity(activity = {}, detail = {}) {
  const source = Object.assign({}, activity, detail)
  const participationType = safeText(source.participationType)
  const payMode = safeText(source.payMode)
  const payStatus = safeText(source.payStatus)

  if (source.isPaid === false) return true
  if (participationType === "none") return true
  if (payMode === "free") return true
  if (payStatus === "free") return true
  if (hasOwnValue(source, "price") && parseMoney(source.price) === 0) return true
  if (hasOwnValue(source, "adultPrice") && parseMoney(source.adultPrice) === 0 && !hasOtherCharge(source)) return true

  return false
}

function isPaidActivity(activity = {}, detail = {}) {
  if (isFreeActivity(activity, detail)) return false

  const source = Object.assign({}, activity, detail)
  const participationType = safeText(source.participationType)
  const signalType = safeText(source.signalType)

  return source.isPaid === true ||
    participationType === "presale" ||
    signalType === "encrypted" ||
    hasPositiveMoney(source.price) ||
    hasPositiveMoney(source.adultPrice) ||
    hasOtherCharge(source)
}

function isFreeActivityOrderRecord(order = {}) {
  const payStatus = safeText(order.payStatus)
  const joinStatus = safeText(order.joinStatus)
  const orderStatus = safeText(order.orderStatus)
  const amount = parseMoney(order.amount == null || order.amount === "" ? order.price : order.amount)

  return payStatus === "free" ||
    joinStatus === "joined" ||
    orderStatus === "joined" ||
    (Number.isFinite(amount) && amount === 0)
}

function resolveParticipationType(activity = {}) {
  const type = safeText(activity.participationType)
  const signalType = safeText(activity.signalType)
  if (isFreeActivity(activity)) return "none"
  if (type === "presale" || activity.isPaid === true || signalType === "encrypted" || isPaidActivity(activity)) return "presale"
  return "none"
}

function normalizeCompletionMethod(value) {
  const method = safeText(value)
  if (method === "open_experience" || method === "verify_code") return method
  return "open_experience"
}

function getCompletionMethodText(value) {
  const method = normalizeCompletionMethod(value)
  if (method === "verify_code") return "核销码核销"
  return "开放体验"
}

function isOpenExperience(activity = {}, detail = {}) {
  return normalizeCompletionMethod(detail.completionMethod || activity.completionMethod) === "open_experience"
}

function buildParticipationText(participationType = "", feeText = "") {
  if (participationType === "presale") return "加密信号"
  return "开放信号"
}

function resolveConfirmMode(activity = {}, participationType = "") {
  const mode = safeText(activity.confirmMode)
  if (mode === "none" || mode === "checkin" || mode === "verify") return mode
  if (participationType === "presale") return "verify"
  return "none"
}

function buildPrimaryActionText(activity = {}, isPaid = false) {
  const participationType = resolveParticipationType(activity)

  if (participationType === "presale" || isPaid) return "确认参加"
  return "免费参与"
}

function buildConfirmButtonText(participationType, isPaid) {
  if (participationType === "presale" || isPaid) return "确认参加"
  return "确认参加"
}

function buildJoinedActionText(participationType) {
  if (participationType === "presale") return "已参加"
  return "已参加"
}

function applyOrderStateToDetail(detail = {}, order = null, activity = {}) {
  const nextDetail = Object.assign({}, detail, {
    currentOrder: order || null,
    paymentAction: false
  })

  if (hasActivityEnded(activity)) {
    nextDetail.primaryActionText = "活动已结束"
    nextDetail.joinDisabled = true
    nextDetail.joinDisabledReason = "活动已结束，不能继续参与或支付"
    nextDetail.paymentAction = false
    return nextDetail
  }

  if (!order) return nextDetail

  const activityIsFree = isFreeActivity(activity, detail)
  const payStatus = safeText(order.payStatus)
  const joinStatus = safeText(order.joinStatus)
  const participationType = safeText(order.participationType || detail.participationType)
  const confirmMode = safeText(order.confirmMode || detail.confirmMode, detail.confirmMode || "none")
  const confirmStatus = safeText(order.confirmStatus || order.verifyStatus)

  if (activityIsFree) {
    if (!isFreeActivityOrderRecord(order)) return nextDetail

    if (confirmMode === "checkin" && confirmStatus === "pending") {
      nextDetail.primaryActionText = "待签到"
    } else if (confirmMode === "verify" && (confirmStatus === "pending" || safeText(order.verifyStatus) === "pending")) {
      nextDetail.primaryActionText = "待核销"
    } else {
      nextDetail.primaryActionText = buildJoinedActionText("none")
    }
    nextDetail.joinDisabled = true
    nextDetail.joinDisabledReason = nextDetail.primaryActionText
    nextDetail.paymentAction = false
    return nextDetail
  }

  if (payStatus === "free" || joinStatus === "joined" || order.orderStatus === "joined") {
    if (confirmMode === "checkin" && confirmStatus === "pending") {
      nextDetail.primaryActionText = "待签到"
    } else if (confirmMode === "checkin" && (confirmStatus === "done" || confirmStatus === "verified")) {
      nextDetail.primaryActionText = "已签到"
    } else if (confirmMode === "verify" && (confirmStatus === "pending" || safeText(order.verifyStatus) === "pending")) {
      nextDetail.primaryActionText = "待核销"
    } else if (confirmMode === "verify" && (confirmStatus === "done" || confirmStatus === "verified" || safeText(order.verifyStatus) === "verified")) {
      nextDetail.primaryActionText = "已核销"
    } else {
      nextDetail.primaryActionText = buildJoinedActionText(participationType)
    }
    nextDetail.joinDisabled = true
    nextDetail.joinDisabledReason = nextDetail.primaryActionText
    return nextDetail
  }

  if (payStatus === "paid") {
    if (confirmMode === "verify" && (confirmStatus === "done" || confirmStatus === "verified")) {
      nextDetail.primaryActionText = "已核销"
    } else if (confirmMode === "verify") {
      nextDetail.primaryActionText = "待核销"
    } else {
      nextDetail.primaryActionText = "已支付"
    }
    nextDetail.joinDisabled = true
    nextDetail.joinDisabledReason = nextDetail.primaryActionText
    return nextDetail
  }

  if (payStatus === "failed" || payStatus === "cancelled") {
    nextDetail.primaryActionText = "重新支付"
    nextDetail.joinDisabled = false
    nextDetail.paymentAction = isPaidActivity(activity, detail)
    nextDetail.joinDisabledReason = ""
    return nextDetail
  }

  if (payStatus === "pending" && isPaidActivity(activity, detail)) {
    nextDetail.primaryActionText = "继续支付"
    nextDetail.joinDisabled = false
    nextDetail.paymentAction = true
    nextDetail.joinDisabledReason = ""
  }

  return nextDetail
}

function normalizeSignupFields(fields = []) {
  const source = Array.isArray(fields) ? fields : []

  return source.map((item, index) => {
    const id = safeText(item && item.id, `field_${index}`)
    const title = safeText(item && (item.title || item.label), index === 0 ? "姓名" : "联系方式")
    const type = safeText(item && item.type, "text")

    return {
      id,
      title,
      type: type === "textarea" || type === "number" ? type : "text",
      required: item && typeof item.required === "boolean" ? item.required : true,
      value: ""
    }
  })
}

function normalizeRegistrationFields(fields = []) {
  if (!Array.isArray(fields)) return []

  return fields.map((item, index) => {
    const key = safeText(item && item.key)
    const label = safeText(item && item.label)

    if (key === "name") return { id: "name", key, title: "姓名", type: "text", required: true, value: "" }
    if (key === "phone") return { id: "phone", key, title: "联系电话", type: "text", required: true, value: "" }
    if (key === "gender") return { id: "gender", key, title: "性别", type: "gender", required: true, value: "" }
    if (key === "job") return { id: "job", key, title: "职业", type: "text", required: true, value: "" }
    if (key === "custom" && label) {
      const id = safeText(item && item.id) || `custom_${index}`
      return { id, key, title: label, type: "text", required: true, value: "" }
    }

    return null
  }).filter(Boolean)
}

function normalizeCount(value) {
  const count = Number(value || 0)
  return Number.isFinite(count) && count > 0 ? count : 0
}

function getActivityParticipantCount(activity = {}) {
  const localJoinCount = Array.isArray(activity.joins) ? activity.joins.length : 0
  const directCount = Math.max(
    normalizeCount(activity.joinedCount),
    normalizeCount(activity.participantCount),
    normalizeCount(activity.participationCount),
    normalizeCount(localJoinCount)
  )
  if (directCount > 0) return directCount

  return normalizeCount(activity.signupCount) +
    normalizeCount(activity.relayCount) +
    normalizeCount(activity.presaleCount)
}

function parseActivityStartTime(activity = {}) {
  const directStart = safeText(activity.startAt || activity.startTime)
  if (directStart) {
    const directValue = new Date(directStart).getTime()
    if (Number.isFinite(directValue)) return directValue
  }

  const startDate = safeText(activity.startDate)
  const startTime = safeText(activity.startTimeValue || activity.startTime)
  if (!startDate || !startTime) return NaN

  const value = new Date(`${startDate}T${startTime}:00+08:00`).getTime()
  return Number.isFinite(value) ? value : NaN
}

function parseActivityEndTime(activity = {}) {
  return activityStatus.getActivityEndTime(activity)
}

function hasActivityEnded(activity = {}) {
  return activityStatus.isActivityEnded(activity)
}

function isActivityClosedForRecommend(activity = {}) {
  const status = safeText(activity.status || activity.publishStatus).toLowerCase()
  const visibility = safeText(activity.visibility).toLowerCase()
  return status === "deleted" ||
    status === "offline" ||
    status === "draft" ||
    status === "preview" ||
    visibility === "private" ||
    activity.isDeleted === true ||
    activity.is_deleted === true ||
    safeText(activity.deletedAt)
}

function isRecommendPaidActivity(activity = {}, detail = {}) {
  const participationType = safeText(detail.participationType || activity.participationType)
  return detail.isPaid === true ||
    activity.isPaid === true ||
    participationType === "presale"
}

function isReviewSubmitted(order = null) {
  if (!order) return false

  const reviewStatuses = [
    safeText(order.reviewStatus).toLowerCase(),
    safeText(order.review_status).toLowerCase()
  ]
  return reviewStatuses.includes("submitted") ||
    reviewStatuses.includes("done") ||
    reviewStatuses.includes("reviewed") ||
    Boolean(safeText(order.reviewedAt || order.reviewed_at))
}

function isValidPaidRecommendOrder(order = null) {
  if (!order) return false

  const payStatus = safeText(order.payStatus)
  const orderStatus = safeText(order.orderStatus)
  if (payStatus === "failed" || payStatus === "cancelled" || orderStatus === "cancelled") return false

  return payStatus === "paid" && isReviewSubmitted(order)
}

function getRegisterState(activity = {}, myJoin = null) {
  if (!activity) {
    return {
      text: "不可呱呱",
      disabled: true,
      reason: "活动不可用"
    }
  }

  if (myJoin || activity.joined) {
    return {
      text: "已报名",
      disabled: true,
      reason: "你已报名该活动"
    }
  }

  const status = safeText(activity.status).toLowerCase()
  const endValue = parseActivityEndTime(activity)

  if (status === "full") {
    return {
      text: "已满员",
      disabled: true,
      reason: "活动名额已满"
    }
  }

  if (status === "ended") {
    return {
      text: "活动已结束",
      disabled: true,
      reason: "活动已结束"
    }
  }

  if (Number.isFinite(endValue) && Date.now() > endValue) {
    return {
      text: "活动已结束",
      disabled: true,
      reason: "活动已结束，不能再呱呱"
    }
  }

  const capacity = Number(activity.capacity || activity.capacityLimit || 0)
  const joinedCount = Number(activity.joinedCount || 0)
  if (capacity > 0 && joinedCount >= capacity) {
    return {
      text: "已满员",
      disabled: true,
      reason: "活动名额已满"
    }
  }

    return {
      text: "呱呱",
      disabled: false,
      reason: ""
    }
}

function formatStatus(activity = {}) {
  const display = activityStatus.getActivityDisplayStatus(activity)
  return safeText(activity.statusText) === "预览中" ? "预览中" : display.displayStatus
}

function formatTime(activity = {}) {
  const directTime = safeText(activity.timeText || activity.activityTime || activity.time)
  if (directTime) return directTime

  const startDate = safeText(activity.startDate)
  const startTime = safeText(activity.startTime)
  const endDate = safeText(activity.endDate)
  const endTime = safeText(activity.endTime)

  if (startDate && startTime && endDate && endTime) {
    return startDate === endDate
      ? `${startDate} ${startTime}-${endTime}`
      : `${startDate} ${startTime} - ${endDate} ${endTime}`
  }

  if (startDate && startTime) return `${startDate} ${startTime}`
  return "时间待确认"
}

async function fetchCloudActivityDetailFields(activityId = "") {
  const safeActivityId = safeText(activityId)
  if (!safeActivityId || !wx.cloud || typeof wx.cloud.database !== "function") return null

  try {
    const res = await wx.cloud.database()
      .collection(OFFLINE_ACTIVITY_COLLECTION)
      .where({ activityId: safeActivityId })
      .limit(1)
      .get()
    return Array.isArray(res.data) && res.data[0] ? res.data[0] : null
  } catch (error) {
    if (!isCollectionNotExists(error)) {
      console.error("读取活动详情云端字段失败：", error)
    }
    return null
  }
}

async function buildDetailView(activity = {}, bannerImages = []) {
  const coverImage = safeText(
    sanitizeActivityImagePath(activity.coverImage) ||
    sanitizeActivityImagePath(activity.cover) ||
    sanitizeActivityImagePath(activity.image) ||
    sanitizeActivityImagePath(activity.poster) ||
    sanitizeActivityImagePath(activity.banner) ||
    sanitizeActivityImagePath(bannerImages[0])
  )
  const organizerName = safeText(
    activity.organizerName || activity.organizer || activity.hostName || activity.shopName || activity.contactName,
    "活动主办方"
  )
  const contact = safeText(
    activity.contact || activity.contactText || activity.phone || activity.serviceContact || activity.contactInfo,
    "暂无联系方式"
  )
  const contactPhone = safeText(activity.contactPhone || activity.phone)
  const contactWechat = safeText(activity.contactWechat || activity.wechat || activity.wechatId)
  const detailHtml = safeText(await resolveActivityDetailHtmlImages(activity.activityDetailHtml || activity.detailHtml))
  const detailText = safeText(
    activity.activityDetailText || activity.detailText || activity.description || activity.desc || activity.summary,
    "主办方暂未填写更多活动介绍。"
  )
  const categoryLabel = safeText(
    activity.categoryLabel || activity.category || activity.type || activity.activityType
  )
  const participationType = resolveParticipationType(activity)
  const confirmMode = resolveConfirmMode(activity, participationType)
  const ticketItems = normalizeTicketItems(activity)
  const selectedTicketItem = getSelectedTicketItem(ticketItems)
  const feeText = selectedTicketItem
    ? `${selectedTicketItem.displayName} ${selectedTicketItem.priceText}${selectedTicketItem.unit ? ` / ${selectedTicketItem.unit}` : ""}`
    : formatPrice(activity)
  const isPaid = isPaidActivity(activity, {
    participationType,
    price: selectedTicketItem ? selectedTicketItem.price : getRawActivityPrice(activity)
  })
  const refundPolicy = isPaid ? normalizeRefundPolicy(activity.refundPolicy) : ""
  const refundPolicyText = isPaid ? getRefundPolicyText(refundPolicy || activity.refundPolicyText) : ""
  const verificationMethod = isPaid ? PAID_VERIFICATION_METHOD : ""
  const verificationMethodText = isPaid ? safeText(activity.verificationMethodText, PAID_VERIFICATION_METHOD_TEXT) : ""
  const registerState = getRegisterState(activity, null)
  const primaryActionText = buildPrimaryActionText(activity, isPaid)
  const registrationFields = normalizeRegistrationFields(activity.registrationFields)
  const registrationRequired = activity.registrationRequired === true && registrationFields.length > 0
  const participantCount = getActivityParticipantCount(activity)

  return {
    title: safeText(activity.title || activity.name || activity.activityTitle, "未命名活动"),
    coverImage,
    coverText: safeText(activity.title || activity.name || activity.activityTitle, "活动").slice(0, 2),
    feeText,
    participationText: buildParticipationText(participationType, feeText),
    statusText: formatStatus(activity),
    participantCount,
    timeText: formatTime(activity),
    location: safeText(activity.location || activity.address || activity.place || activity.locationText || activity.venueName, "地点待确认"),
    organizerName,
    contact,
    contactPhone,
    contactWechat,
    detailHtml,
    detailText,
    categoryLabel,
    signalType: safeText(activity.signalType, isPaid ? "encrypted" : "open"),
    needRelay: false,
    isPaid,
    ticketItems,
    selectedTicketItemId: selectedTicketItem ? selectedTicketItem.id : "",
    selectedTicketItem,
    price: isPaid ? (selectedTicketItem ? selectedTicketItem.price : getRawActivityPrice(activity)) : 0,
    amount: isPaid ? (selectedTicketItem ? safeText(selectedTicketItem.price).replace(/[^\d.]/g, "") : getPrimaryPrice(activity)) : 0,
    rewardType: isPaid ? safeText(activity.rewardType) : "",
    rewardValue: isPaid ? safeText(activity.rewardValue) : "",
    rewardUnit: isPaid ? safeText(activity.rewardUnit) : "",
    activityProductCode: safeText(activity.activityProductCode),
    completionMethod: isPaid ? "" : normalizeCompletionMethod(activity.completionMethod),
    completionMethodText: isPaid ? "" : getCompletionMethodText(activity.completionMethod),
    verificationMethod,
    verificationMethodText,
    refundPolicy,
    refundPolicyText,
    participationType,
    needCheckin: confirmMode === "checkin",
    confirmMode,
    registrationRequired,
    registrationFields,
    primaryActionText: primaryActionText || registerState.text,
    joinButtonVisible: true,
    joinDisabled: registerState.disabled,
    joinDisabledReason: registerState.reason,
    relayConfirmText: buildConfirmButtonText(participationType, isPaid),
    joinModalTitle: `${PARTICIPATION_TYPE_TEXT[participationType] || "呱呱"}信息`
  }
}

Page({
  data: {
    activity: null,
    detail: null,
    bannerImages: [],
    bannerCurrent: 0,
    myJoin: null,
    userStatusText: "未参与",
    actionText: "呱呱",
    contactPanelVisible: false,
    morePanelVisible: false,
    recommendPanelVisible: false,
    activeRecommendOrder: null,
    recommendContext: null,
    joinPanelVisible: false,
    joinSubmitting: false,
    currentOrder: null,
    signupFields: [],
    detailLoading: true,
    isPreviewMode: false
  },

  onLoad(options = {}) {
    this.activityId = String(options.id || "")
    this.isPreviewMode = String(options.preview || "") === "1"
    const referrerFcId = safeText(options.referrerFcId || options.ref || options.recommenderFcId)
    const recommendOrderId = safeText(options.recommendOrderId || options.recommendSourceOrderId)
    this.setData({
      isPreviewMode: this.isPreviewMode,
      recommendContext: referrerFcId ? {
        referrerFcId,
        recommendOrderId,
        source: "activity_recommend_share"
      } : null
    })
    this.refreshDetail()
  },

  onShow() {
    this.refreshDetail()
  },

  onShareAppMessage() {
    const activity = this.data.activity || {}
    const detail = this.data.detail || {}
    const currentFcId = safeText(wx.getStorageSync("fc_id"))
    const activeOrder = this.data.activeRecommendOrder || {}
    const canAttachReferrer = currentFcId && (!detail.isPaid || activeOrder.orderId)
    const activityId = safeText(activity.activityId || activity.id || this.activityId)
    const pathParams = [
      `id=${encodeURIComponent(activityId)}`,
      canAttachReferrer ? `referrerFcId=${encodeURIComponent(currentFcId)}` : "",
      currentFcId && activeOrder.orderId ? `recommendOrderId=${encodeURIComponent(activeOrder.orderId)}` : ""
    ].filter(Boolean).join("&")

    return {
      title: safeText(detail.title || activity.title, "我推荐你看看这个活动"),
      path: `/pkgRadar/pages/radar_activity_detail/radar_activity_detail?${pathParams}`,
      imageUrl: safeText(detail.coverImage || activity.coverImage)
    }
  },

  async refreshDetail() {
    this.setData({
      detailLoading: true
    })

    let activity = this.isPreviewMode
      ? this.getPreviewActivity()
      : (typeof radarStore.getActivityDetailAsync === "function"
        ? await radarStore.getActivityDetailAsync(this.activityId)
        : radarStore.getActivityDetail(this.activityId))
    if (!activity) {
      this.setData({
        activity: null,
        detail: null,
        bannerImages: [],
        bannerCurrent: 0,
        myJoin: null,
        userStatusText: "活动不可用",
        actionText: "返回列表",
        detailLoading: false,
        currentOrder: null
      })
      return
    }

    if (!this.isPreviewMode) {
      const cloudActivity = await fetchCloudActivityDetailFields(activity.activityId || activity.id || this.activityId)
      if (cloudActivity) {
        activity = Object.assign({}, activity, cloudActivity)
      }
    }

    const myJoin = this.isPreviewMode ? null : radarStore.getMyJoinForActivity(activity.id)
    const bannerImages = normalizeActivityImageList(activity.detailShareImages)
    if (!bannerImages.length) {
      const coverImage = sanitizeActivityImagePath(activity.coverImage)
      if (coverImage) bannerImages.push(coverImage)
    }
    let detail = await buildDetailView(activity, bannerImages)
    detail = applySelectedTicketItemToDetail(detail, this.data.detail && this.data.detail.selectedTicketItemId)
    const registerState = getRegisterState(activity, myJoin)
    detail.primaryActionText = detail.primaryActionText || registerState.text
    detail.joinDisabled = registerState.disabled
    detail.joinDisabledReason = registerState.reason
    let currentOrder = null

    if (this.isPreviewMode) {
      detail.primaryActionText = "预览中，不能呱呱"
      detail.joinButtonVisible = false
      detail.joinDisabled = true
      detail.joinDisabledReason = "预览模式不能呱呱"
      detail.paymentAction = false
    } else {
      currentOrder = await offlineActivityOrderService.getLatestActivityOrderForUser(activity.activityId || activity.id)
      detail = applyOrderStateToDetail(detail, currentOrder, activity)
    }

    this.setData({
      activity,
      detail,
      currentOrder,
      bannerImages,
      bannerCurrent: 0,
      myJoin,
      userStatusText: detail.statusText,
      actionText: "呱呱",
      detailLoading: false
    })
  },

  getPreviewActivity() {
    try {
      const activity = wx.getStorageSync(OFFLINE_ACTIVITY_PREVIEW_STORAGE_KEY)
      return activity && typeof activity === "object" ? activity : null
    } catch (error) {
      console.error("读取活动预览缓存失败：", error)
      return null
    }
  },

  handleBannerChange(event) {
    this.setData({
      bannerCurrent: Number(event.detail.current || 0)
    })
  },

  handleTicketItemSelect(event) {
    const ticketItemId = safeText(event.currentTarget.dataset.id)
    const detail = applySelectedTicketItemToDetail(this.data.detail || {}, ticketItemId)
    if (!detail.selectedTicketItemId) return

    triggerLightHaptic()
    this.setData({ detail })
  },

  handleRegisterTap() {
    if (this.data.isPreviewMode) {
      wx.showToast({
        title: "预览模式不能呱呱",
        icon: "none"
      })
      return
    }

    const activity = this.data.activity
    if (!activity) {
      wx.navigateBack()
      return
    }

    if (!this.ensureFcIdentityForActivityAction()) return

    const detail = this.data.detail || {}
    if (detail.paymentAction) {
      wx.showToast({
        title: "支付功能即将接通",
        icon: "none"
      })
      return
    }

    if (detail.joinDisabled) {
      wx.showToast({
        title: detail.joinDisabledReason || detail.primaryActionText || "暂不可呱呱",
        icon: "none"
      })
      return
    }

    triggerLightHaptic()

    if (detail.registrationRequired) {
      this.setData({
        signupFields: normalizeRegistrationFields(activity.registrationFields),
        joinPanelVisible: true
      })
      return
    }

    if (isFreeActivity(activity, detail) && (isOpenExperience(activity, detail) || detail.participationType === "none")) {
      this.createFreeActivityOrder({ skipForm: true })
      return
    }

    const signupFields = normalizeSignupFields(activity.customSignupFields)
    if (!signupFields.length) {
      if (isPaidActivity(activity, detail)) {
        this.createPaidActivityOrder({ skipForm: true })
      } else {
        this.createFreeActivityOrder({ skipForm: true })
      }
      return
    }

    this.setData({
      signupFields,
      joinPanelVisible: true
    })
  },

  handleLikeActivity() {
    triggerLightHaptic()
    if (!this.ensureFcIdentityForActivityAction()) return

    this.setData({
      morePanelVisible: false
    })
    wx.showToast({
      title: "已喜欢并收藏",
      icon: "none"
    })
  },

  async handleRecommendTap() {
    triggerLightHaptic()

    if (this.data.isPreviewMode) {
      wx.showToast({
        title: "预览模式不能推荐",
        icon: "none"
      })
      return
    }

    if (!this.ensureFcIdentityForActivityAction()) return

    const participantFcId = safeText(wx.getStorageSync("fc_id"))

    const activity = this.data.activity || {}
    const detail = this.data.detail || {}

    if (isActivityClosedForRecommend(activity)) {
      wx.showToast({
        title: "当前活动不能新增推荐",
        icon: "none"
      })
      return
    }

    if (!isRecommendPaidActivity(activity, detail)) {
      this.setData({
        activeRecommendOrder: null,
        recommendPanelVisible: true
      })
      return
    }

    const activityId = safeText(activity.activityId || activity.id || this.activityId)
    if (!activityId || !wx.cloud || typeof wx.cloud.database !== "function") {
      wx.showToast({
        title: "暂时无法确认参与记录",
        icon: "none"
      })
      console.warn("推荐资格确认失败：缺少 activityId 或 wx.cloud.database 不可用")
      return
    }

    let order = null

    try {
      const db = wx.cloud.database()
      const res = await db.collection(OFFLINE_ACTIVITY_ORDER_COLLECTION)
        .where({
          activityId,
          participantFcId
        })
        .orderBy("createdAt", "desc")
        .limit(1)
        .get()

      const list = Array.isArray(res.data) ? res.data : []
      order = list[0] || null
    } catch (error) {
      wx.showToast({
        title: "暂时无法确认参与记录",
        icon: "none"
      })
      if (!isCollectionNotExists(error)) {
        console.warn("推荐资格订单查询失败：", error)
      } else {
        console.warn("推荐资格订单集合不存在：", error)
      }
      return
    }

    if (!isValidPaidRecommendOrder(order)) {
      wx.showToast({
        title: "购买并评价后才可以推荐",
        icon: "none"
      })
      return
    }

    this.setData({
      activeRecommendOrder: order,
      recommendPanelVisible: true
    })
  },

  closeRecommendPanel() {
    this.setData({
      recommendPanelVisible: false,
      activeRecommendOrder: null
    })
  },

  stopRecommendPanelTap() {},

  handlePrimaryTap() {
    if (this.data.isPreviewMode) {
      wx.showToast({
        title: "预览模式不能呱呱",
        icon: "none"
      })
      return
    }

    if (!this.ensureFcIdentityForActivityAction()) return

    const detail = this.data.detail || {}
    const currentOrder = this.data.currentOrder || detail.currentOrder || {}
    if (detail.paymentAction && safeText(currentOrder.orderId)) {
      this.handlePendingPayment(currentOrder)
      return
    }

    this.handleRegisterTap()
  },

  async handlePendingPayment(order = {}) {
    triggerLightHaptic()

    if (!this.ensureFcIdentityForActivityAction()) return

    const modalResult = await new Promise(resolve => {
      wx.showModal({
        title: "确认支付完成",
        content: "当前支付通道还在接入中。确认后会把这笔活动订单标记为已支付。",
        confirmText: "确认已支付",
        cancelText: "取消",
        success: resolve,
        fail: () => resolve({ confirm: false })
      })
    })

    if (!modalResult.confirm) return

    try {
      const result = await offlineActivityOrderService.markActivityOrderPaid(order.orderId)
      if (!result || !result.success) {
        wx.showToast({
          title: "未找到可更新订单",
          icon: "none"
        })
        return
      }

      wx.showToast({
        title: "支付状态已更新",
        icon: "success"
      })
      this.refreshDetail()
    } catch (error) {
      console.error("更新活动订单支付状态失败：", error)
      wx.showToast({
        title: "更新失败，请重试",
        icon: "none"
      })
    }
  },

  closeJoinPanel() {
    if (this.data.joinSubmitting) return

    this.setData({
      joinPanelVisible: false
    })
  },

  stopJoinPanelTap() {},

  ensureFcIdentityForActivityAction() {
    const identity = getActivityActionIdentityState()
    if (identity.canUseFcIdentity) return true

    this.showFcIdentityGuide(identity)
    return false
  },

  showFcIdentityGuide(identity = getActivityActionIdentityState()) {
    userStateService.showRegisterGuide({
      content: ""
    })
  },

  handleSignupFieldInput(event) {
    const fieldId = safeText(event.currentTarget.dataset.id)
    const signupFields = this.data.signupFields.map(item => {
      if (item.id !== fieldId) return item
      return Object.assign({}, item, {
        value: String(event.detail.value || "")
      })
    })

    this.setData({ signupFields })
  },

  handleRegistrationGenderTap(event) {
    const fieldId = safeText(event.currentTarget.dataset.id)
    const value = safeText(event.currentTarget.dataset.value)
    if (!fieldId || !value) return

    triggerLightHaptic()
    this.setData({
      signupFields: this.data.signupFields.map(item =>
        item.id === fieldId ? Object.assign({}, item, { value }) : item
      )
    })
  },

  validateSignupFields() {
    const fields = this.data.signupFields || []

    for (let index = 0; index < fields.length; index += 1) {
      const field = fields[index] || {}
      if (field.required === true && !safeText(field.value)) {
        return `请填写${field.title || "信息"}`
      }
    }

    return ""
  },

  buildSignupFormData() {
    if (this.data.detail && this.data.detail.registrationRequired) return {}

    return (this.data.signupFields || []).reduce((formData, field) => {
      const key = safeText(field.id || field.title)
      if (key) {
        formData[key] = {
          title: safeText(field.title),
          value: safeText(field.value)
        }
      }
      return formData
    }, {})
  },

  buildRegistrationInfo() {
    if (!this.data.detail || !this.data.detail.registrationRequired) return {}

    return (this.data.signupFields || []).reduce((registrationInfo, field) => {
      const key = safeText(field.key === "custom" ? field.id : field.key || field.id || field.title)
      if (key) {
        registrationInfo[key] = {
          key: safeText(field.key),
          label: safeText(field.title),
          value: safeText(field.value)
        }
      }
      return registrationInfo
    }, {})
  },

  buildCommonOrderPayload(formData = {}, registrationInfo = {}) {
    const activity = this.data.activity || {}
    const detail = this.data.detail || {}
    const completionMethod = detail.isPaid ? "" : (detail.completionMethod || normalizeCompletionMethod(activity.completionMethod))
    const currentFcId = safeText(wx.getStorageSync("fc_id"))
    const recommendContext = this.data.recommendContext || {}
    const recommenderFcId = safeText(recommendContext.referrerFcId)
    const recommendSourceOrderId = safeText(recommendContext.recommendOrderId)
    const hasValidRecommender = Boolean(
      recommenderFcId &&
      recommenderFcId !== currentFcId &&
      (!detail.isPaid || recommendSourceOrderId)
    )
    const orderPrice = detail.price || getRawActivityPrice(activity)
    const recommendRewardAmount = hasValidRecommender
      ? calculateRecommendRewardAmount(orderPrice, detail.rewardType || activity.rewardType, detail.rewardValue || activity.rewardValue)
      : 0

    return {
      activityId: activity.activityId || activity.id,
      activityProductCode: detail.activityProductCode || safeText(activity.activityProductCode),
      productType: "offline_activity",
      activityTitle: detail.title,
      participationType: detail.participationType,
      completionMethod,
      confirmMode: detail.isPaid ? "verify" : (completionMethod === "verify_code" ? "verify" : "none"),
      ticketItemId: detail.selectedTicketItem ? safeText(detail.selectedTicketItem.id) : "",
      ticketItemLabel: detail.selectedTicketItem ? safeText(detail.selectedTicketItem.label) : "",
      ticketItemName: detail.selectedTicketItem ? safeText(detail.selectedTicketItem.displayName || detail.selectedTicketItem.model) : "",
      ticketItemUnit: detail.selectedTicketItem ? safeText(detail.selectedTicketItem.unit) : "",
      refundPolicy: detail.isPaid ? normalizeRefundPolicy(detail.refundPolicy || activity.refundPolicy) : "",
      refundPolicyText: detail.isPaid ? getRefundPolicyText(detail.refundPolicy || activity.refundPolicy) : "",
      recommenderFcId: hasValidRecommender ? recommenderFcId : "",
      recommendSourceOrderId: hasValidRecommender ? recommendSourceOrderId : "",
      recommendSource: hasValidRecommender ? safeText(recommendContext.source, "activity_recommend_share") : "",
      recommendRewardType: hasValidRecommender ? safeText(detail.rewardType || activity.rewardType) : "",
      recommendRewardValue: hasValidRecommender ? safeText(detail.rewardValue || activity.rewardValue) : "",
      recommendRewardAmount,
      recommendRewardStatus: recommendRewardAmount > 0 ? "pending_verify" : "",
      formData,
      registrationInfo
    }
  },

  async createFreeActivityOrder(options = {}) {
    if (this.data.joinSubmitting) return

    if (hasActivityEnded(this.data.activity || {})) {
      wx.showToast({
        title: "活动已结束",
        icon: "none"
      })
      return
    }

    if (!this.ensureFcIdentityForActivityAction()) return

    const detail = this.data.detail || {}
    const commonPayload = this.buildCommonOrderPayload(
      options.skipForm ? {} : this.buildSignupFormData(),
      options.skipForm ? {} : this.buildRegistrationInfo()
    )
    const isVerifyCode = commonPayload.completionMethod === "verify_code"

    this.setData({ joinSubmitting: true })

    try {
      const orderResult = await offlineActivityOrderService.createActivityParticipationRecord(Object.assign({}, commonPayload, {
        amount: 0,
        price: 0,
        payStatus: "free",
        joinStatus: "joined",
        orderStatus: "joined",
        confirmStatus: isVerifyCode ? "pending" : "done",
        verifyStatus: isVerifyCode ? "pending" : "verified",
        reviewStatus: "pending",
        reviewLevel: "",
        reviewText: "",
        reviewedAt: null
      }))
      const currentOrder = orderResult && orderResult.order
      const nextDetail = applyOrderStateToDetail(detail, currentOrder, this.data.activity || {})

      wx.showToast({
        title: "呱呱成功",
        icon: "success"
      })

      this.setData({
        detail: nextDetail,
        currentOrder,
        joinPanelVisible: false
      })
    } catch (error) {
      console.error("创建线下活动参与订单失败：", error)
      if (isActivityIdentityError(error)) {
        this.showFcIdentityGuide()
        return
      }

      wx.showToast({
        title: "订单创建失败，请检查集合",
        icon: "none"
      })
    } finally {
      this.setData({ joinSubmitting: false })
    }
  },

  async createPaidActivityOrder(options = {}) {
    if (this.data.joinSubmitting) return

    if (hasActivityEnded(this.data.activity || {})) {
      wx.showToast({
        title: "活动已结束",
        icon: "none"
      })
      return
    }

    if (!this.ensureFcIdentityForActivityAction()) return

    const activity = this.data.activity || {}
    const detail = this.data.detail || {}

    this.setData({ joinSubmitting: true })

    try {
      const commonPayload = this.buildCommonOrderPayload(
        options.skipForm ? {} : this.buildSignupFormData(),
        options.skipForm ? {} : this.buildRegistrationInfo()
      )
      const orderResult = await offlineActivityOrderService.createPendingActivityOrder(Object.assign({}, commonPayload, {
        amount: detail.amount || getPrimaryPrice(activity),
        price: detail.price || getRawActivityPrice(activity),
        ticketItem: detail.selectedTicketItem || null
      }))
      const currentOrder = orderResult && orderResult.order
      const nextDetail = applyOrderStateToDetail(detail, currentOrder, activity)

      wx.showToast({
        title: "支付功能即将接通",
        icon: "none"
      })

      this.setData({
        detail: nextDetail,
        currentOrder,
        joinPanelVisible: false
      })
    } catch (error) {
      console.error("创建线下活动待支付订单失败：", error)
      if (isActivityIdentityError(error)) {
        this.showFcIdentityGuide()
        return
      }

      wx.showToast({
        title: "订单创建失败，请检查集合",
        icon: "none"
      })
    } finally {
      this.setData({ joinSubmitting: false })
    }
  },

  async handleJoinConfirm() {
    if (this.data.joinSubmitting) return
    triggerLightHaptic()

    if (this.data.isPreviewMode) {
      wx.showToast({
        title: "预览模式不能生成呱呱记录",
        icon: "none"
      })
      return
    }

    const activity = this.data.activity || {}
    const detail = this.data.detail || {}
    const participationType = detail.participationType
    const errorText = this.validateSignupFields()

    if (errorText) {
      wx.showToast({
        title: errorText,
        icon: "none"
      })
      return
    }

    if (!this.ensureFcIdentityForActivityAction()) return

    try {
      const commonPayload = this.buildCommonOrderPayload(this.buildSignupFormData(), this.buildRegistrationInfo())

      if (isPaidActivity(activity, detail)) {
        await this.createPaidActivityOrder()
      } else {
        await this.createFreeActivityOrder()
      }

      this.setData({
        joinPanelVisible: false
      })
    } catch (error) {
      console.error("创建线下活动待支付订单失败：", error)
      wx.showToast({
        title: "订单创建失败，请检查集合",
        icon: "none"
      })
    } finally {
      this.setData({ joinSubmitting: false })
    }
  },

  handleContactHost() {
    if (this.data.isPreviewMode) {
      wx.showToast({
        title: "预览模式仅可查看",
        icon: "none"
      })
      return
    }

    if (!this.ensureFcIdentityForActivityAction()) return

    if (!this.data.detail) {
      wx.showToast({
        title: "暂无联系方式",
        icon: "none"
      })
      return
    }

    this.setData({
      contactPanelVisible: true
    })
  },

  closeContactPanel() {
    this.setData({
      contactPanelVisible: false
    })
  },

  stopContactPanelTap() {},

  handleCallPhone() {
    const phoneNumber = safeText(this.data.detail && this.data.detail.contactPhone)
    if (!phoneNumber) return

    wx.makePhoneCall({
      phoneNumber,
      fail() {
        wx.showToast({
          title: "拨号失败",
          icon: "none"
        })
      }
    })
  },

  handleCopyWechat() {
    const wechat = safeText(this.data.detail && this.data.detail.contactWechat)
    if (!wechat) return

    wx.setClipboardData({
      data: wechat,
      success() {
        wx.showToast({
          title: "微信号已复制",
          icon: "none"
        })
      }
    })
  },

  handleMoreTap() {
    if (this.data.isPreviewMode) {
      wx.showToast({
        title: "预览模式仅可查看",
        icon: "none"
      })
      return
    }

    triggerLightHaptic()
    this.setData({
      morePanelVisible: true
    })
  },

  closeMorePanel() {
    this.setData({
      morePanelVisible: false
    })
  },

  stopMorePanelTap() {},

  handleReportActivity() {
    this.setData({
      morePanelVisible: false
    })

    wx.showToast({
      title: "已收到举报入口请求",
      icon: "none"
    })
  },

  handleMyJoinsTap() {
    if (this.data.isPreviewMode) {
      wx.showToast({
        title: "预览模式不能查看参与记录",
        icon: "none"
      })
      return
    }

    if (!this.ensureFcIdentityForActivityAction()) return

    wx.navigateTo({
      url: "/pkgRadar/pages/radar_my_activities/radar_my_activities"
    })
  }
})
