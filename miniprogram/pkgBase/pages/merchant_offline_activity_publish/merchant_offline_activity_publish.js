
const merchantCloudService = require("../../services/merchant-cloud-service")
const offlineActivityService = require("../../services/offline_activity_service")
const userStateService = require("../../../shared/services/user-state-service")
const imageUploadUtils = require("../../../shared/utils/image-upload-utils")

const ORDER_COLLECTION = "fc_offline_activity_orders"
const OFFLINE_ACTIVITY_PREVIEW_STORAGE_KEY = "fc_offline_activity_preview"

const ACTIVITY_CATEGORIES = [
  { id: "live", text: "LIVE" },
  { id: "community", text: "社群" },
  { id: "lecture", text: "讲座" },
  { id: "show", text: "演出" },
  { id: "family", text: "亲子" },
  { id: "exhibit", text: "展览" },
  { id: "sport", text: "运动" },
  { id: "leisure", text: "休闲" },
  { id: "food", text: "美食" },
  { id: "charity", text: "公益" },
  { id: "market", text: "市集" },
  { id: "festival", text: "节日" },
  { id: "craft", text: "手作" },
  { id: "discount", text: "折扣日" },
  { id: "other", text: "其他" }
]

const CUSTOM_SIGNUP_FIELD_TYPES = [
  { id: "text", text: "单行文本" },
  { id: "textarea", text: "多行文本" },
  { id: "number", text: "数字" }
]

const PARTICIPATION_TYPE_OPTIONS = [
  { id: "none", text: "免费活动", tone: "free" },
  { id: "presale", text: "收费活动", tone: "paid" }
]

const PARTICIPATION_TYPE_HINTS = {
  none: "注意：免费活动不得收取任何费用，违规会被扣除信任值",
  presale: "收费活动会作为活动票商品发布，用户支付后获得核销凭证，到现场后扫码核销使用。"
}

const PAID_VERIFICATION_METHOD = "onsite_qr_verify"
const PAID_VERIFICATION_METHOD_TEXT = "到场扫码核销"
const DEFAULT_TICKET_UNIT = "人"

const REFUND_POLICY_OPTIONS = [
  {
    id: "refundable",
    text: "可退款",
    desc: "未参与、未核销前可申请退款。"
  },
  {
    id: "no_refund",
    text: "不支持退款",
    desc: "特殊活动才选择，支付前会明确提示用户。"
  }
]

const COMPLETION_METHOD_OPTIONS = [
  {
    id: "open_experience",
    text: "开放体验",
    desc: "适合商场节日、市集、展览、公益开放活动。不逐人核销，活动结束后符合条件的用户可评价。"
  },
  {
    id: "verify_code",
    text: "核销码核销",
    desc: "适合报名课、小型活动。用户到场出示核销码，主办方核销后可评价。"
  }
]

const REGISTRATION_FIELD_OPTIONS = [
  { key: "name", label: "姓名" },
  { key: "phone", label: "联系电话" },
  { key: "gender", label: "性别" },
  { key: "job", label: "职业" }
]

const CUSTOM_SIGNUP_FIELD_MAX_COUNT = 8
const CUSTOM_SIGNUP_FIELD_TITLE_MAX_LENGTH = 12
const CUSTOM_SIGNUP_FIELD_DESC_MAX_LENGTH = 40
const REGISTRATION_CUSTOM_FIELD_MAX_COUNT = 3
const REGISTRATION_CUSTOM_FIELD_LABEL_MAX_LENGTH = 12
const CUSTOM_SIGNUP_FIELD_SENSITIVE_WORDS = ["身份证", "银行卡", "密码", "验证码", "病历", "住址", "家庭住址"]
const DRAFT_FIELDS = [
  "activityId",
  "coverImage",
  "activityProductCode",
  "title",
  "organizerName",
  "contactPhone",
  "contactWechat",
  "selectedCategory",
  "startDate",
  "startTimeValue",
  "endDate",
  "endTimeValue",
  "location",
  "activityDetailHtml",
  "activityDetailText",
  "detailImages",
  "participationType",
  "ticketItems",
  "ticketModel",
  "ticketPrice",
  "ticketUnit",
  "ticketStock",
  "rewardType",
  "rewardValue",
  "refundPolicy",
  "refundPolicyText",
  "visibility",
  "status",
  "hasCapacityLimit",
  "capacityLimit",
  "completionMethod",
  "completionMethodText",
  "registrationRequired",
  "registrationFields",
  "registrationStatusText",
  "registrationFieldSelected",
  "registrationCustomFields",
  "customSignupFields",
  "needCheckin",
  "participantsVisibleToAll"
]

function safeText(value, fallback = "") {
  const text = String(value || "").trim()
  return text || fallback
}

function sanitizeDecimalInput(value) {
  let text = String(value || "").replace(/[^\d.]/g, "")
  const firstDotIndex = text.indexOf(".")
  if (firstDotIndex >= 0) {
    text = text.slice(0, firstDotIndex + 1) + text.slice(firstDotIndex + 1).replace(/\./g, "")
  }
  return text
}

function sanitizeIntegerInput(value) {
  return String(value || "").replace(/\D/g, "")
}

function sanitizePublishInputValue(field = "", value = "") {
  if (["ticketPrice", "rewardValue"].includes(field)) return sanitizeDecimalInput(value)
  if (["ticketStock", "capacityLimit"].includes(field)) return sanitizeIntegerInput(value)
  return value
}

function sanitizeTicketItemInputValue(key = "", value = "") {
  if (key === "price") return sanitizeDecimalInput(value)
  if (key === "stock") return sanitizeIntegerInput(value)
  return value
}

function toPositiveNumber(value) {
  const numberValue = Number(String(value || "").replace(/[^\d.]/g, ""))
  return Number.isFinite(numberValue) && numberValue > 0 ? numberValue : 0
}

function getMinTicketPrice(ticketItems = []) {
  return (Array.isArray(ticketItems) ? ticketItems : [])
    .map(item => toPositiveNumber(item && item.price))
    .filter(price => price > 0)
    .reduce((minPrice, price) => (minPrice === 0 || price < minPrice ? price : minPrice), 0)
}

function buildDateParts(offsetDays = 0) {
  const date = new Date()
  date.setDate(date.getDate() + offsetDays)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}-${month}-${day}`
}

function padNumber(value) {
  return String(value).padStart(2, "0")
}

function formatDateValue(date = new Date()) {
  return `${date.getFullYear()}-${padNumber(date.getMonth() + 1)}-${padNumber(date.getDate())}`
}

function formatTimeValue(date = new Date()) {
  return `${padNumber(date.getHours())}:${padNumber(date.getMinutes())}`
}

function buildDateTimeText(dateValue = "", timeValue = "") {
  return `${safeText(dateValue)} ${safeText(timeValue)}`
}

function parseLocalDateTime(dateValue = "", timeValue = "") {
  const dateText = safeText(dateValue)
  const timeText = safeText(timeValue)
  if (!dateText || !timeText) return null

  const match = `${dateText} ${timeText}`.match(/^(\d{4})-(\d{2})-(\d{2})\s+(\d{2}):(\d{2})$/)
  if (!match) return null

  const date = new Date(
    Number(match[1]),
    Number(match[2]) - 1,
    Number(match[3]),
    Number(match[4]),
    Number(match[5]),
    0,
    0
  )

  return Number.isFinite(date.getTime()) ? date : null
}

function getCurrentMinuteDate() {
  const now = new Date()
  now.setSeconds(0, 0)
  return now
}

function addMinutes(date, minutes) {
  const nextDate = new Date(date.getTime())
  nextDate.setMinutes(nextDate.getMinutes() + minutes)
  return nextDate
}

function buildNumberRange(start, end) {
  const safeStart = Math.max(0, Number(start) || 0)
  const safeEnd = Math.max(safeStart, Number(end) || safeStart)
  return Array.from({ length: safeEnd - safeStart + 1 }).map((_, index) => padNumber(safeStart + index))
}

function buildDateTimeDateOptions(days = 90, startDate = new Date()) {
  const weekdayMap = ["周日", "周一", "周二", "周三", "周四", "周五", "周六"]
  const baseDate = new Date(startDate.getTime())
  baseDate.setHours(0, 0, 0, 0)

  return Array.from({ length: days }).map((_, index) => {
    const date = new Date(baseDate)
    date.setDate(baseDate.getDate() + index)
    const month = padNumber(date.getMonth() + 1)
    const day = padNumber(date.getDate())
    const value = formatDateValue(date)
    return {
      value,
      label: `${month}/${day} ${weekdayMap[date.getDay()]}`
    }
  })
}

function buildNumberOptions(length) {
  return Array.from({ length }).map((_, index) => String(index).padStart(2, "0"))
}

function makeId(prefix) {
  return `${prefix}_${Date.now()}_${Math.floor(Math.random() * 100000)}`
}

function makeActivityProductCode() {
  return makeId("offline_activity_product")
}

function getPaidTicketItemLabel(index) {
  const map = ["一", "二", "三", "四", "五", "六", "七", "八", "九", "十"]
  return `收费项${map[index] || index + 1}`
}

function makePaidTicketItem(index = 0, seed = {}) {
  const model = safeText(seed.model || seed.ticketModel || seed.name || seed.title)
  const price = safeText(seed.price || seed.ticketPrice)
  const stock = safeText(seed.stock || seed.ticketStock)
  const seedUnit = safeText(seed.unit || seed.ticketUnit)
  const unit = seedUnit === "张" && !model && !price && !stock
    ? DEFAULT_TICKET_UNIT
    : safeText(seedUnit, DEFAULT_TICKET_UNIT)

  return {
    id: safeText(seed.id) || makeId("ticket_item"),
    label: getPaidTicketItemLabel(index),
    model,
    price,
    unit,
    stock
  }
}

function normalizePaidTicketItems(list = [], fallback = {}) {
  const source = Array.isArray(list) ? list : []
  const fallbackModel = fallback.ticketModel || fallback.activitySkuModel || fallback.model || fallback.specName || fallback.spec
  const fallbackPrice = fallback.ticketPrice || fallback.activitySkuPrice || fallback.adultPrice || fallback.price
  const fallbackUnit = fallback.ticketUnit || fallback.activitySkuUnit || fallback.unit || DEFAULT_TICKET_UNIT
  const fallbackStock = fallback.ticketStock || fallback.activitySkuStock || fallback.stock
  const normalized = source
    .map((item, index) => makePaidTicketItem(index, item || {}))
    .filter(item => item.model || item.price || item.stock || item.unit)

  if (normalized.length) {
    return normalized.map((item, index) => Object.assign({}, item, {
      label: getPaidTicketItemLabel(index)
    }))
  }

  return [
    makePaidTicketItem(0, {
      model: fallbackModel || (fallbackPrice ? "活动票" : ""),
      price: fallbackPrice,
      unit: fallbackUnit,
      stock: fallbackStock
    })
  ]
}

function getPrimaryPaidTicketItem(list = []) {
  const normalized = normalizePaidTicketItems(list)
  return normalized[0] || makePaidTicketItem(0)
}

function getCurrentActivityOwnerFields() {
  const currentFcId = safeText(wx.getStorageSync("fc_id"))
  const currentOpenid = safeText(wx.getStorageSync("fc_openid"))
  const currentMerchantId = safeText(
    merchantCloudService.getLocalMerchantId && merchantCloudService.getLocalMerchantId()
  )
  const currentStoreId = safeText(
    currentMerchantId
  )
  const currentMerchantFcId = safeText(
    wx.getStorageSync("pkgbase_current_merchant_fc_id") ||
    wx.getStorageSync("fc_merchant_id") ||
    wx.getStorageSync("merchantFcId") ||
    currentFcId
  )

  return {
    creatorFcId: currentFcId,
    creatorOpenid: currentOpenid,
    merchantId: currentMerchantId,
    storeId: currentStoreId,
    merchantFcId: currentMerchantFcId
  }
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

function leavePublishPage() {
  wx.navigateBack({
    fail: () => {
      wx.redirectTo({
        url: "/pkgRadar/pages/radar_home/radar_home"
      })
    }
  })
}

function triggerImpactFeedback() {
  if (!wx || typeof wx.vibrateShort !== "function") return

  try {
    wx.vibrateShort({ type: "medium" })
  } catch (error) {
    try {
      wx.vibrateShort()
    } catch (fallbackError) {
      // Ignore unsupported haptic feedback.
    }
  }
}

function normalizeBoolean(value) {
  return value === true || value === "true"
}

function cloneDraftValue(value) {
  if (value === undefined) return undefined
  try {
    return JSON.parse(JSON.stringify(value))
  } catch (error) {
    return value
  }
}

function isCollectionNotExists(error) {
  const message = `${String((error && error.errMsg) || "").trim()} ${String((error && error.message) || "").trim()}`
  return message.includes("collection not exists") ||
    message.includes("Db or Table not exist") ||
    message.includes("DATABASE_COLLECTION_NOT_EXIST") ||
    String((error && error.errCode) || "").trim() === "-502005"
}

function getCategoryLabel(categoryKey) {
  const match = ACTIVITY_CATEGORIES.find(item => item.id === categoryKey)
  return match ? match.text : ""
}

function normalizeCompletionMethod(value) {
  const method = safeText(value)
  return COMPLETION_METHOD_OPTIONS.find(item => item.id === method) ? method : "open_experience"
}

function normalizeTwoTypeParticipation(value, lockedIsPaid = false) {
  return lockedIsPaid === true || safeText(value) === "presale" ? "presale" : "none"
}

function getCompletionMethodText(value) {
  const method = normalizeCompletionMethod(value)
  const match = COMPLETION_METHOD_OPTIONS.find(item => item.id === method)
  return match ? match.text : "开放体验"
}

function normalizeRefundPolicy(value) {
  const policy = safeText(value)
  if (policy === "before_24h" || policy === "before_48h") return "refundable"
  return REFUND_POLICY_OPTIONS.find(item => item.id === policy) ? policy : "refundable"
}

function getRefundPolicyText(value) {
  const policy = normalizeRefundPolicy(value)
  const match = REFUND_POLICY_OPTIONS.find(item => item.id === policy)
  return match ? match.text : "可退款"
}

function normalizeCustomSignupFields(fields = []) {
  if (!Array.isArray(fields)) return []

  return fields.map((item, index) => ({
    id: safeText(item && item.id) || makeId(`custom_signup_${index + 1}`),
    title: safeText(item && item.title).slice(0, CUSTOM_SIGNUP_FIELD_TITLE_MAX_LENGTH),
    description: safeText(item && item.description).slice(0, CUSTOM_SIGNUP_FIELD_DESC_MAX_LENGTH),
    type: safeText(item && item.type, "text"),
    required: (item && item.required) === true
  })).filter(item => item.title)
}

function normalizeRegistrationFields(fields = []) {
  if (!Array.isArray(fields)) return []

  return fields.map((item, index) => {
    const key = safeText(item && item.key)
    const label = safeText(item && item.label).slice(0, REGISTRATION_CUSTOM_FIELD_LABEL_MAX_LENGTH)

    if (key === "name" || key === "phone" || key === "gender" || key === "job") {
      const match = REGISTRATION_FIELD_OPTIONS.find(option => option.key === key)
      return {
        key,
        label: match ? match.label : label,
        type: key === "gender" ? "select" : "text",
        required: true
      }
    }

    if (key === "custom" && label) {
      return {
        key,
        id: safeText(item && item.id) || makeId(`registration_custom_${index + 1}`),
        label,
        type: "text",
        required: true
      }
    }

    return null
  }).filter(Boolean).slice(0, REGISTRATION_FIELD_OPTIONS.length + REGISTRATION_CUSTOM_FIELD_MAX_COUNT)
}

function buildRegistrationFieldState(fields = []) {
  const normalized = normalizeRegistrationFields(fields)
  const selectedMap = normalized.reduce((map, item) => {
    if (item.key !== "custom") map[item.key] = true
    return map
  }, {})
  const customFields = normalized
    .filter(item => item.key === "custom")
    .map(item => ({
      id: safeText(item.id) || makeId("registration_custom"),
      label: safeText(item.label).slice(0, REGISTRATION_CUSTOM_FIELD_LABEL_MAX_LENGTH)
    }))

  return {
    registrationFieldSelected: selectedMap,
    registrationCustomFields: customFields
  }
}

function getRegistrationFieldOptionsView(selectedMap = {}) {
  return REGISTRATION_FIELD_OPTIONS.map(item => Object.assign({}, item, {
    selected: selectedMap[item.key] === true
  }))
}

function buildRegistrationFieldsFromState(selectedMap = {}, customFields = []) {
  const baseFields = REGISTRATION_FIELD_OPTIONS
    .filter(item => selectedMap[item.key])
    .map(item => ({
      key: item.key,
      label: item.label,
      type: item.key === "gender" ? "select" : "text",
      required: true
    }))
  const customList = Array.isArray(customFields) ? customFields : []
  const nextCustomFields = customList.map(item => ({
    key: "custom",
    id: safeText(item && item.id) || makeId("registration_custom"),
    label: safeText(item && item.label).slice(0, REGISTRATION_CUSTOM_FIELD_LABEL_MAX_LENGTH),
    type: "text",
    required: true
  })).filter(item => item.label).slice(0, REGISTRATION_CUSTOM_FIELD_MAX_COUNT)

  return baseFields.concat(nextCustomFields)
}

function normalizeActivityToForm(activity = {}) {
  const rawParticipationType = safeText(activity.participationType)
  const participationType = activity.isPaid === true || rawParticipationType === "presale" ? "presale" : "none"
  const status = safeText(activity.status, "published")
  const registrationFields = normalizeRegistrationFields(activity.registrationFields)
  const registrationRequired = activity.registrationRequired === true && registrationFields.length > 0
  const registrationState = buildRegistrationFieldState(registrationFields)

  return {
    activityId: safeText(activity.activityId || activity.id || activity._id),
    activityProductCode: safeText(activity.activityProductCode),
    originalParticipationType: participationType,
    originalIsPaid: participationType === "presale" || activity.isPaid === true,
    originalActivityType: safeText(activity.categoryKey || activity.activityCategory || activity.activityType, "community"),
    title: safeText(activity.title),
    organizerName: safeText(activity.organizerName || activity.contactName || activity.shopName),
    contactPhone: safeText(activity.contactPhone || activity.phone),
    contactWechat: safeText(activity.contactWechat || activity.wechat || activity.wechatId),
    coverImage: safeText(activity.coverImage || activity.cardCoverImage || activity.poster),
    selectedCategory: safeText(activity.categoryKey || activity.activityCategory || activity.activityType, "community"),
    startDate: safeText(activity.startDate, buildDateParts()),
    startTimeValue: safeText(activity.startTime, "09:00"),
    endDate: safeText(activity.endDate, buildDateParts(1)),
    endTimeValue: safeText(activity.endTime, "18:00"),
    location: safeText(activity.location || activity.venueName || activity.address),
    activityDetailHtml: safeText(activity.activityDetailHtml || activity.detailHtml),
    activityDetailText: safeText(activity.activityDetailText || activity.detailText || activity.description || activity.summary),
    participationType,
    ticketItems: normalizePaidTicketItems(activity.ticketItems || activity.activitySkuList || activity.skuList, activity),
    ticketModel: safeText(activity.ticketModel || activity.activitySkuModel || activity.model || activity.specName || activity.spec, "活动票"),
    ticketPrice: safeText(activity.ticketPrice || activity.activitySkuPrice || activity.adultPrice || activity.price),
    ticketUnit: safeText(activity.ticketUnit || activity.activitySkuUnit || activity.unit, DEFAULT_TICKET_UNIT),
    ticketStock: safeText(activity.ticketStock || activity.activitySkuStock || activity.stock),
    rewardType: safeText(activity.rewardType, "percent"),
    rewardValue: safeText(activity.rewardValue),
    refundPolicy: normalizeRefundPolicy(activity.refundPolicy),
    refundPolicyText: getRefundPolicyText(activity.refundPolicy),
    visibility: safeText(activity.visibility, "public"),
    status: status === "published" ? "enrolling" : status,
    hasCapacityLimit: Boolean(activity.capacityLimit || activity.participantLimit),
    capacityLimit: safeText(activity.capacityLimit || activity.participantLimit),
    completionMethod: normalizeCompletionMethod(activity.completionMethod),
    completionMethodText: getCompletionMethodText(activity.completionMethod),
    registrationRequired,
    registrationFields: registrationRequired ? registrationFields : [],
    registrationStatusText: registrationRequired ? "需要" : "不需要",
    registrationFieldSelected: registrationState.registrationFieldSelected,
    registrationFieldOptions: getRegistrationFieldOptionsView(registrationState.registrationFieldSelected),
    registrationCustomFields: registrationState.registrationCustomFields,
    needCheckin: activity.needCheckin === true,
    participantsVisibleToAll: activity.participantsVisibleToAll === true,
    customSignupFields: normalizeCustomSignupFields(activity.customSignupFields)
  }
}

Page({
  data: {
    pageTitle: "发布活动",
    submitButtonText: "发布活动",
    isSubmitting: false,
    isEditMode: false,
    isDraftEdit: false,
    isCloneMode: false,
    editHasOrders: false,
    isActivityNatureLocked: false,
    originalParticipationType: "",
    originalIsPaid: false,
    originalActivityType: "",
    activityId: "",
    sourceActivityId: "",

    categoryOptions: ACTIVITY_CATEGORIES,
    customSignupFieldTypes: CUSTOM_SIGNUP_FIELD_TYPES,
    participationTypeOptions: PARTICIPATION_TYPE_OPTIONS,
    completionMethodOptions: COMPLETION_METHOD_OPTIONS,
    refundPolicyOptions: REFUND_POLICY_OPTIONS,
    registrationFieldOptions: getRegistrationFieldOptionsView(),

    coverImage: "",
    activityProductCode: "",
    title: "",
    organizerName: "",
    contactPhone: "",
    contactWechat: "",
    selectedCategory: "community",
    startDate: buildDateParts(),
    startTimeValue: "09:00",
    endDate: buildDateParts(1),
    endTimeValue: "18:00",
    location: "",
    editorHeight: 360,
    activityDetailHtml: "",
    activityDetailText: "",
    detailImages: [],

    participationType: "none",
    participationTypeHintText: PARTICIPATION_TYPE_HINTS.none,
    ticketItems: normalizePaidTicketItems(),
    ticketModel: "",
    ticketPrice: "",
    ticketUnit: DEFAULT_TICKET_UNIT,
    ticketStock: "",
    rewardType: "percent",
    rewardValue: "",
    refundPolicy: "refundable",
    refundPolicyText: getRefundPolicyText("refundable"),
    visibility: "public",
    status: "enrolling",
    hasCapacityLimit: false,
    capacityLimit: "",
    completionMethod: "open_experience",
    completionMethodText: "开放体验",
    registrationRequired: false,
    registrationFields: [],
    registrationStatusText: "不需要",
    registrationFieldSelected: {},
    registrationCustomFields: [],
    customSignupFields: [],
    needCheckin: false,
    participantsVisibleToAll: false,

    dateTimePickerVisible: false,
    dateTimePickerTarget: "",
    dateTimePickerTitle: "选择时间",
    dateTimePickerPreview: "",
    dateTimePickerValue: [0, 9, 0],
    dateTimeDateOptions: buildDateTimeDateOptions(),
    dateTimeHourOptions: buildNumberOptions(24),
    dateTimeMinuteOptions: buildNumberOptions(60),
    invalidFieldMap: {},
    invalidTicketItemIndex: -1,

    optionDrawerVisible: false,
    optionDrawerType: "",
    optionDrawerTitle: "",
    participationSettingDrawerVisible: false,
    publishAccessGranted: false,
    publishAccessChecking: true
  },

  async onLoad(options = {}) {
    const sourceActivityId = safeText(options.relistFrom || options.relaunchId || options.duplicateId)
    const activityId = safeText(options.activityId || options.id || sourceActivityId)
    const isCloneMode = Boolean(sourceActivityId)
    const isEditMode = !isCloneMode && (safeText(options.mode) === "edit" || Boolean(options.id || options.activityId))
    const isDraftEdit = safeText(options.mode) === "draft"

    this.setData({
      activityId,
      sourceActivityId,
      isEditMode,
      isDraftEdit,
      isCloneMode,
      pageTitle: isEditMode ? "编辑活动" : "发布活动",
      submitButtonText: isEditMode ? "保存修改" : "发布活动"
    })

    const canAccess = await this.ensurePublishPageAccess()
    if (!canAccess) return

    if (!isEditMode && !isCloneMode && !isDraftEdit) {
      this.restoreCloudDraft()
    }
    this.initMerchantProfile()
    if (activityId) this.loadActivity(activityId)
  },

  async onShow() {
    if (this.data.publishAccessGranted) {
      await this.ensurePublishPageAccess()
    }
  },

  onHide() {
    if (!this.data.publishAccessGranted) return
    this.saveCloudDraft({ silent: true })
  },

  onUnload() {
    if (!this.data.publishAccessGranted) return
    this.saveCloudDraft({ silent: true })
  },

  async ensurePublishPageAccess() {
    const identity = getPublishIdentityState()
    if (!identity.canUseFcIdentity) {
      this.setData({
        publishAccessGranted: false,
        publishAccessChecking: false
      })
      this.showPublishIdentityGuide(identity)
      return false
    }

    let profile = null
    try {
      profile = await merchantCloudService.getMerchantProfile()
    } catch (error) {
      console.error("检查活动发布商户身份失败：", error)
    }

    if (!profile || !profile.merchantId) {
      this.setData({
        publishAccessGranted: false,
        publishAccessChecking: false
      })
      this.showMerchantRequiredGuide()
      return false
    }

    this.setData({
      publishAccessGranted: true,
      publishAccessChecking: false
    })
    return true
  },

  showPublishIdentityGuide(identity = getPublishIdentityState()) {
    const shouldEnterExisting = identity.forceVisitorMode && !!identity.fcId

    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      confirmText: "去登录",
      cancelText: "先继续逛逛",
      success: res => {
        if (res && res.confirm) {
          if (shouldEnterExisting) {
            userStateService.clearForceVisitorMode()
            wx.navigateTo({
              url: "/pages/register/register"
            })
            return
          }

          wx.navigateTo({
            url: "/pages/register/register"
          })
          return
        }

        leavePublishPage()
      },
      fail: leavePublishPage
    })
  },

  showMerchantRequiredGuide() {
    wx.showModal({
      title: "需要商户身份",
      content: "开通商户身份后，才能发布活动。",
      confirmText: "去开通",
      cancelText: "先返回",
      success: res => {
        if (res && res.confirm) {
          wx.redirectTo({
            url: "/pkgBase/pages/merchant_store_list/merchant_store_list"
          })
          return
        }

        leavePublishPage()
      },
      fail: leavePublishPage
    })
  },

  async initMerchantProfile() {
    try {
      const profile = await merchantCloudService.getMerchantProfile()
      if (!profile) return

      this.setData({
        contactPhone: this.data.contactPhone || safeText(profile.contact)
      })
    } catch (error) {
      console.error("读取商家资料失败：", error)
    }
  },

  async loadActivity(activityId) {
    let activity = null

    if (!activity && wx.cloud && typeof wx.cloud.database === "function") {
      try {
        const db = wx.cloud.database()
        const byActivityId = await db.collection(offlineActivityService.OFFLINE_ACTIVITY_COLLECTION)
          .where({ activityId })
          .limit(1)
          .get()
        activity = Array.isArray(byActivityId.data) && byActivityId.data[0] ? byActivityId.data[0] : null

        if (!activity) {
          const byDoc = await db.collection(offlineActivityService.OFFLINE_ACTIVITY_COLLECTION).doc(activityId).get()
          activity = byDoc && byDoc.data ? byDoc.data : null
        }
      } catch (error) {
        if (!isCollectionNotExists(error)) console.error("读取活动失败：", error)
      }
    }

    if (!activity) return

    const nextData = normalizeActivityToForm(activity)
    const isCloneMode = this.data.isCloneMode
    const isActivityNatureLocked = this.data.isEditMode && !this.data.isDraftEdit && !isCloneMode
    const nextActivityId = isCloneMode ? makeId("offline_activity") : (nextData.activityId || activityId)
    const nextActivityProductCode = isCloneMode
      ? makeActivityProductCode()
      : (nextData.activityProductCode || makeActivityProductCode())
    this.setData(Object.assign({}, nextData, {
      activityId: nextActivityId,
      activityProductCode: nextActivityProductCode,
      isEditMode: isCloneMode ? false : this.data.isEditMode,
      isActivityNatureLocked,
      editHasOrders: isCloneMode ? false : this.data.editHasOrders,
      participationTypeHintText: PARTICIPATION_TYPE_HINTS[nextData.participationType] || PARTICIPATION_TYPE_HINTS.none
    }))

    this.setEditorContent(nextData.activityDetailHtml)
    if (!isCloneMode) {
      this.checkEditOrders(nextData.activityId || activityId)
    }
  },

  async checkEditOrders(activityId) {
    if (!activityId || !wx.cloud || typeof wx.cloud.database !== "function") return

    try {
      const db = wx.cloud.database()
      const res = await db.collection(ORDER_COLLECTION).where({ activityId }).limit(1).get()
      const editHasOrders = Array.isArray(res.data) && res.data.length > 0
      this.setData({ editHasOrders })
    } catch (error) {
      if (!isCollectionNotExists(error)) console.error("检查活动参与记录失败：", error)
    }
  },

  isDraftMode() {
    return !this.data.isEditMode && !this.data.isCloneMode && !this.data.isDraftEdit
  },

  hasDraftContent() {
    return Boolean(
      safeText(this.data.coverImage) ||
      safeText(this.data.title) ||
      safeText(this.data.organizerName) ||
      safeText(this.data.contactPhone) ||
      safeText(this.data.contactWechat) ||
      safeText(this.data.location) ||
      safeText(this.data.activityDetailHtml) ||
      safeText(this.data.activityDetailText) ||
      (Array.isArray(this.data.ticketItems) && this.data.ticketItems.some(item => item && (safeText(item.model) || safeText(item.price) || safeText(item.stock)))) ||
      safeText(this.data.ticketModel) ||
      safeText(this.data.ticketPrice) ||
      safeText(this.data.ticketUnit) ||
      safeText(this.data.ticketStock) ||
      safeText(this.data.rewardValue) ||
      safeText(this.data.capacityLimit) ||
      (Array.isArray(this.data.detailImages) && this.data.detailImages.length > 0) ||
      (Array.isArray(this.data.registrationCustomFields) && this.data.registrationCustomFields.length > 0)
    )
  },

  ensureDraftActivityId() {
    if (safeText(this.data.activityId)) return this.data.activityId

    const activityId = makeId("offline_activity")
    this.setData({ activityId })
    return activityId
  },

  buildCloudDraft() {
    const activityId = this.ensureDraftActivityId()
    const draft = {
      version: 1,
      updatedAt: Date.now(),
      activityId,
      fields: {}
    }

    DRAFT_FIELDS.forEach(field => {
      draft.fields[field] = cloneDraftValue(this.data[field])
    })

    return draft
  },

  async restoreCloudDraft() {
    try {
      const draft = await offlineActivityService.getOfflineActivityDraft()
      if (!draft || !draft.fields || typeof draft.fields !== "object") return

      const nextData = {}
      DRAFT_FIELDS.forEach(field => {
        if (draft.fields[field] !== undefined) {
          nextData[field] = cloneDraftValue(draft.fields[field])
        }
      })
      if (!Object.keys(nextData).length && draft.fields.adultPrice === undefined && draft.fields.activitySkuModel === undefined) return
      if (!nextData.ticketPrice && draft.fields.adultPrice !== undefined) {
        nextData.ticketPrice = cloneDraftValue(draft.fields.adultPrice)
      }
      nextData.ticketItems = normalizePaidTicketItems(nextData.ticketItems, nextData)
      if (!nextData.ticketModel && draft.fields.ticketModel === undefined && draft.fields.activitySkuModel !== undefined) {
        nextData.ticketModel = cloneDraftValue(draft.fields.activitySkuModel)
      }
      if (!nextData.ticketUnit || (
        nextData.ticketUnit === "张" &&
        !nextData.ticketModel &&
        !nextData.ticketPrice &&
        !nextData.ticketStock
      )) {
        nextData.ticketUnit = DEFAULT_TICKET_UNIT
      }
      this.setData(nextData)
      this.setEditorContent(nextData.activityDetailHtml)
    } catch (error) {
      console.error("读取云端活动草稿失败：", error)
    }
  },

  async prepareCloudDraftForSave() {
    const draft = this.buildCloudDraft()
    const fields = draft.fields

    if (fields.coverImage && offlineActivityService.hasLocalActivityImagePath(fields.coverImage)) {
      fields.coverImage = await offlineActivityService.uploadActivityImage(fields.coverImage, draft.activityId, "draft-cover")
      this.setData({ coverImage: fields.coverImage })
    }

    if (fields.activityDetailHtml && offlineActivityService.hasLocalActivityImagePath(fields.activityDetailHtml)) {
      fields.activityDetailHtml = await offlineActivityService.uploadActivityDetailImagesInHtml(fields.activityDetailHtml, draft.activityId)
      this.setData({ activityDetailHtml: fields.activityDetailHtml })
      this.setEditorContent(fields.activityDetailHtml)
    }

    return draft
  },

  async saveCloudDraft(options = {}) {
    if (!this.data.publishAccessGranted) return false
    if (!this.isDraftMode()) return false
    if (!this.hasDraftContent()) return false
    if (this.draftSaving) return false

    this.draftSaving = true
    try {
      const draft = await this.prepareCloudDraftForSave()
      await offlineActivityService.saveOfflineActivityDraft(draft)
      if (!options.silent) this.showFastToast("草稿已保存到云端")
      return true
    } catch (error) {
      console.error("保存云端活动草稿失败：", error)
      if (!options.silent) this.showFastToast("云端草稿保存失败")
      return false
    } finally {
      this.draftSaving = false
    }
  },

  scheduleCloudDraftSave() {
    if (!this.data.publishAccessGranted) return
    if (!this.isDraftMode()) return
    if (this.draftSaveTimer) clearTimeout(this.draftSaveTimer)

    this.draftSaveTimer = setTimeout(() => {
      this.saveCloudDraft({ silent: true })
    }, 1000)
  },

  async clearCloudDraft() {
    if (this.draftSaveTimer) {
      clearTimeout(this.draftSaveTimer)
      this.draftSaveTimer = null
    }

    try {
      await offlineActivityService.clearOfflineActivityDraft()
    } catch (error) {
      console.error("清理云端活动草稿失败：", error)
    }
  },

  handleBackTap() {
    triggerImpactFeedback()
    wx.navigateBack({
      fail() {
        wx.switchTab({ url: "/pages/base/base" })
      }
    })
  },

  handleTextInput(event) {
    const field = safeText(event.currentTarget.dataset.field)
    if (!field) return
    if (this.data.isActivityNatureLocked && ["ticketModel", "ticketPrice", "ticketUnit", "ticketStock", "rewardValue"].includes(field)) {
      this.showFastToast("活动票商品信息发布后不可修改")
      return
    }

    const value = sanitizePublishInputValue(field, event.detail.value)
    const invalidFieldMap = Object.assign({}, this.data.invalidFieldMap)
    delete invalidFieldMap[field]
    this.setData({ [field]: value, invalidFieldMap })
    this.scheduleCloudDraftSave()
    return value
  },

  handleTicketItemInput(event) {
    const index = Number(event.currentTarget.dataset.index)
    const key = safeText(event.currentTarget.dataset.key)
    if (!Number.isFinite(index) || index < 0 || !key) return
    if (this.data.isActivityNatureLocked) {
      this.showFastToast("活动票商品信息发布后不可修改")
      return
    }

    const value = sanitizeTicketItemInputValue(key, event.detail.value)
    const ticketItems = normalizePaidTicketItems(this.data.ticketItems)
      .map((item, itemIndex) => itemIndex === index ? Object.assign({}, item, { [key]: value }) : item)

    const primary = getPrimaryPaidTicketItem(ticketItems)
    const invalidFieldMap = Object.assign({}, this.data.invalidFieldMap)
    delete invalidFieldMap.ticketItems
    this.setData({
      ticketItems,
      ticketModel: primary.model,
      ticketPrice: primary.price,
      ticketUnit: primary.unit,
      ticketStock: primary.stock,
      invalidFieldMap,
      invalidTicketItemIndex: this.data.invalidTicketItemIndex === index ? -1 : this.data.invalidTicketItemIndex
    })
    this.scheduleCloudDraftSave()
    return value
  },

  handleAddTicketItem() {
    if (this.data.isActivityNatureLocked) {
      this.showFastToast("活动票商品信息发布后不可修改")
      return
    }

    const current = normalizePaidTicketItems(this.data.ticketItems)
    if (current.length >= 10) {
      this.showFastToast("最多添加10个收费项")
      return
    }

    triggerImpactFeedback()
    this.setData({
      ticketItems: current.concat(makePaidTicketItem(current.length))
    })
    this.scheduleCloudDraftSave()
  },

  handleRemoveTicketItem(event) {
    if (this.data.isActivityNatureLocked) {
      this.showFastToast("活动票商品信息发布后不可修改")
      return
    }

    const id = safeText(event.currentTarget.dataset.id)
    const current = normalizePaidTicketItems(this.data.ticketItems)
    if (!id || current.length <= 1) return

    triggerImpactFeedback()
    const ticketItems = current
      .filter(item => item.id !== id)
      .map((item, index) => Object.assign({}, item, {
        label: getPaidTicketItemLabel(index)
      }))
    const primary = getPrimaryPaidTicketItem(ticketItems)

    this.setData({
      ticketItems,
      ticketModel: primary.model,
      ticketPrice: primary.price,
      ticketUnit: primary.unit,
      ticketStock: primary.stock
    })
    this.scheduleCloudDraftSave()
  },

  handleCategoryTap(event) {
    if (this.data.isActivityNatureLocked) {
      this.showFastToast("活动类型发布后不可修改")
      return
    }

    const selectedCategory = safeText(event.currentTarget.dataset.id)
    if (!selectedCategory) return
    triggerImpactFeedback()
    this.setData({ selectedCategory })
    this.scheduleCloudDraftSave()
  },

  handleParticipationTypeTap(event) {
    if (this.data.isActivityNatureLocked) {
      this.showFastToast("免费/收费类型发布后不可修改")
      return
    }

    if (this.data.editHasOrders) {
      this.showFastToast("已有参与记录，不能修改价格和参与方式")
      return
    }

    const participationType = safeText(event.currentTarget.dataset.value)
    if (!PARTICIPATION_TYPE_OPTIONS.find(item => item.id === participationType)) return

    triggerImpactFeedback()
    const nextTicketItems = participationType === "presale"
      ? normalizePaidTicketItems(this.data.ticketItems)
      : this.data.ticketItems
    this.setData({
      participationType,
      ticketItems: nextTicketItems,
      participationTypeHintText: PARTICIPATION_TYPE_HINTS[participationType] || PARTICIPATION_TYPE_HINTS.none,
      customSignupFields: [],
      optionDrawerVisible: participationType === "presale" && this.data.optionDrawerType === "completion" ? false : this.data.optionDrawerVisible
    })
    this.scheduleCloudDraftSave()
  },

  handleRewardTypeTap(event) {
    if (this.data.isActivityNatureLocked) {
      this.showFastToast("推荐奖励发布后不可修改")
      return
    }

    const rewardType = safeText(event.currentTarget.dataset.value)
    if (rewardType !== "percent" && rewardType !== "fixed") return
    triggerImpactFeedback()
    this.setData({ rewardType })
    this.scheduleCloudDraftSave()
  },

  openOptionDrawer(event) {
    const optionDrawerType = safeText(event.currentTarget.dataset.type)
    const optionDrawerTitle = optionDrawerType === "completion"
      ? "选择完成确认方式"
      : (optionDrawerType === "refund" ? "退款规则" : (optionDrawerType === "capacity" ? "人数限制" : (optionDrawerType === "registration" ? "报名信息" : "展示范围")))
    triggerImpactFeedback()
    this.setData({
      optionDrawerVisible: true,
      optionDrawerType,
      optionDrawerTitle
    })
  },

  closeOptionDrawer() {
    this.setData({ optionDrawerVisible: false })
  },

  stopOptionDrawerTap() {},

  handleOptionDrawerSelect(event) {
    const value = safeText(event.currentTarget.dataset.value)
    triggerImpactFeedback()

    if (this.data.optionDrawerType === "visibility") {
      this.setData({
        visibility: value === "private" ? "private" : "public",
        optionDrawerVisible: false
      })
      this.scheduleCloudDraftSave()
      return
    }

    if (this.data.optionDrawerType === "completion") {
      const completionMethod = normalizeCompletionMethod(value)
      this.setData({
        completionMethod,
        completionMethodText: getCompletionMethodText(completionMethod),
        optionDrawerVisible: false
      })
      this.scheduleCloudDraftSave()
      return
    }

    if (this.data.optionDrawerType === "refund") {
      const refundPolicy = normalizeRefundPolicy(value)
      this.setData({
        refundPolicy,
        refundPolicyText: getRefundPolicyText(refundPolicy),
        optionDrawerVisible: false
      })
      this.scheduleCloudDraftSave()
      return
    }

    if (this.data.optionDrawerType === "registration") {
      const registrationRequired = value === "required"
      const hasSelectedField = Object.keys(this.data.registrationFieldSelected).some(key => this.data.registrationFieldSelected[key])
      const hasCustomField = this.data.registrationCustomFields.some(item => safeText(item && item.label))
      const registrationFieldSelected = registrationRequired && !hasSelectedField && !hasCustomField
        ? Object.assign({}, this.data.registrationFieldSelected, { name: true, phone: true })
        : this.data.registrationFieldSelected
      const registrationFields = registrationRequired
        ? buildRegistrationFieldsFromState(registrationFieldSelected, this.data.registrationCustomFields)
        : []
      this.setData({
        registrationRequired,
        registrationFields,
        registrationFieldSelected,
        registrationFieldOptions: getRegistrationFieldOptionsView(registrationFieldSelected),
        registrationStatusText: registrationRequired ? "需要" : "不需要"
      })
      this.scheduleCloudDraftSave()
      return
    }

    this.setData({
      hasCapacityLimit: value === "limited",
      capacityLimit: value === "limited" ? this.data.capacityLimit : "",
      optionDrawerVisible: value === "limited"
    })
    this.scheduleCloudDraftSave()
  },

  handleRegistrationFieldToggle(event) {
    const key = safeText(event.currentTarget.dataset.key)
    if (!key) return

    triggerImpactFeedback()
    const nextSelected = Object.assign({}, this.data.registrationFieldSelected, {
      [key]: !this.data.registrationFieldSelected[key]
    })
    const registrationFields = this.data.registrationRequired
      ? buildRegistrationFieldsFromState(nextSelected, this.data.registrationCustomFields)
      : []

    this.setData({
      registrationFieldSelected: nextSelected,
      registrationFieldOptions: getRegistrationFieldOptionsView(nextSelected),
      registrationFields
    })
    this.scheduleCloudDraftSave()
  },

  handleAddRegistrationCustomField() {
    if (this.data.registrationCustomFields.length >= REGISTRATION_CUSTOM_FIELD_MAX_COUNT) {
      this.showFastToast(`最多添加 ${REGISTRATION_CUSTOM_FIELD_MAX_COUNT} 个自定义字段`)
      return
    }

    triggerImpactFeedback()
    const registrationCustomFields = this.data.registrationCustomFields.concat({
      id: makeId("registration_custom"),
      label: ""
    })
    this.setData({
      registrationCustomFields,
      registrationFields: this.data.registrationRequired
        ? buildRegistrationFieldsFromState(this.data.registrationFieldSelected, registrationCustomFields)
        : this.data.registrationFields
    })
    this.scheduleCloudDraftSave()
  },

  handleRegistrationCustomInput(event) {
    const id = safeText(event.currentTarget.dataset.id)
    if (!id) return

    const label = safeText(event.detail.value).slice(0, REGISTRATION_CUSTOM_FIELD_LABEL_MAX_LENGTH)
    const registrationCustomFields = this.data.registrationCustomFields.map(item =>
      item.id === id ? Object.assign({}, item, { label }) : item
    )

    this.setData({
      registrationCustomFields,
      registrationFields: this.data.registrationRequired
        ? buildRegistrationFieldsFromState(this.data.registrationFieldSelected, registrationCustomFields)
        : this.data.registrationFields
    })
    this.scheduleCloudDraftSave()
  },

  handleRemoveRegistrationCustomField(event) {
    const id = safeText(event.currentTarget.dataset.id)
    if (!id) return

    triggerImpactFeedback()
    const registrationCustomFields = this.data.registrationCustomFields.filter(item => item.id !== id)
    this.setData({
      registrationCustomFields,
      registrationFields: this.data.registrationRequired
        ? buildRegistrationFieldsFromState(this.data.registrationFieldSelected, registrationCustomFields)
        : this.data.registrationFields
    })
    this.scheduleCloudDraftSave()
  },

  getDateTimePickerMinDate(target = "") {
    const nowDate = getCurrentMinuteDate()
    if (target !== "end") return nowDate

    const startDate = parseLocalDateTime(this.data.startDate, this.data.startTimeValue)
    if (!startDate) return nowDate

    const minEndDate = addMinutes(startDate, 1)
    return minEndDate.getTime() > nowDate.getTime() ? minEndDate : nowDate
  },

  buildDateTimePickerState(target = "start", selectedDateValue = "", selectedTimeValue = "") {
    const minDate = this.getDateTimePickerMinDate(target)
    const minDateValue = formatDateValue(minDate)
    const minTimeValue = formatTimeValue(minDate)
    const dateOptions = buildDateTimeDateOptions(90, minDate)
    let selectedDate = parseLocalDateTime(selectedDateValue || minDateValue, selectedTimeValue || minTimeValue) || minDate

    if (selectedDate.getTime() < minDate.getTime()) {
      selectedDate = minDate
    }

    const selectedDateText = formatDateValue(selectedDate)
    const sameMinDate = selectedDateText === minDateValue
    const hourOptions = buildNumberRange(sameMinDate ? minDate.getHours() : 0, 23)
    const selectedHourText = padNumber(selectedDate.getHours())
    const hourIndex = Math.max(hourOptions.findIndex(item => item === selectedHourText), 0)
    const selectedHour = Number(hourOptions[hourIndex] || selectedHourText)
    const sameMinHour = sameMinDate && selectedHour === minDate.getHours()
    const minuteOptions = buildNumberRange(sameMinHour ? minDate.getMinutes() : 0, 59)
    const selectedMinuteText = padNumber(selectedDate.getMinutes())
    const minuteIndex = Math.max(minuteOptions.findIndex(item => item === selectedMinuteText), 0)
    const dateIndex = Math.max(dateOptions.findIndex(item => item.value === selectedDateText), 0)
    const value = [dateIndex, hourIndex, minuteIndex]
    const dateOption = dateOptions[dateIndex] || dateOptions[0]
    const hour = hourOptions[hourIndex] || "00"
    const minute = minuteOptions[minuteIndex] || "00"

    return {
      dateTimeDateOptions: dateOptions,
      dateTimeHourOptions: hourOptions,
      dateTimeMinuteOptions: minuteOptions,
      dateTimePickerValue: value,
      dateTimePickerPreview: `${dateOption.label} ${hour}:${minute}`
    }
  },

  getSelectedDateTimeFromPicker() {
    const value = this.data.dateTimePickerValue || [0, 0, 0]
    const date = this.data.dateTimeDateOptions[value[0]] || this.data.dateTimeDateOptions[0]
    const hour = this.data.dateTimeHourOptions[value[1]] || this.data.dateTimeHourOptions[0] || "00"
    const minute = this.data.dateTimeMinuteOptions[value[2]] || this.data.dateTimeMinuteOptions[0] || "00"

    return {
      date,
      hour,
      minute,
      time: `${hour}:${minute}`,
      dateTime: parseLocalDateTime(date && date.value, `${hour}:${minute}`)
    }
  },

  openDateTimePicker(event) {
    const target = safeText(event.currentTarget.dataset.target)
    const currentDate = target === "end" ? this.data.endDate : this.data.startDate
    const currentTime = target === "end" ? this.data.endTimeValue : this.data.startTimeValue
    const pickerState = this.buildDateTimePickerState(target, currentDate, currentTime)

    triggerImpactFeedback()
    this.setData({
      dateTimePickerVisible: true,
      dateTimePickerTarget: target,
      dateTimePickerTitle: target === "end" ? "结束时间" : "开始时间",
      ...pickerState
    })
  },

  buildDateTimePickerPreview(value = this.data.dateTimePickerValue) {
    const date = this.data.dateTimeDateOptions[value[0]] || this.data.dateTimeDateOptions[0]
    const hour = this.data.dateTimeHourOptions[value[1]] || this.data.dateTimeHourOptions[0] || "00"
    const minute = this.data.dateTimeMinuteOptions[value[2]] || this.data.dateTimeMinuteOptions[0] || "00"
    return `${date.label} ${hour}:${minute}`
  },

  handleDateTimePickerChange(event) {
    const dateTimePickerValue = event.detail.value || [0, 9, 0]
    const date = this.data.dateTimeDateOptions[dateTimePickerValue[0]] || this.data.dateTimeDateOptions[0]
    const hour = this.data.dateTimeHourOptions[dateTimePickerValue[1]] || this.data.dateTimeHourOptions[0] || "00"
    const minute = this.data.dateTimeMinuteOptions[dateTimePickerValue[2]] || this.data.dateTimeMinuteOptions[0] || "00"
    const pickerState = this.buildDateTimePickerState(
      this.data.dateTimePickerTarget,
      date && date.value,
      `${hour}:${minute}`
    )

    this.setData(pickerState)
  },

  confirmDateTimePicker() {
    const selected = this.getSelectedDateTimeFromPicker()
    const minDate = this.getDateTimePickerMinDate(this.data.dateTimePickerTarget)

    if (!selected.dateTime || selected.dateTime.getTime() < minDate.getTime()) {
      this.showFastToast(this.data.dateTimePickerTarget === "end" ? "结束时间必须晚于开始时间" : "开始时间不能早于当前时间")
      const pickerState = this.buildDateTimePickerState(this.data.dateTimePickerTarget)
      this.setData(pickerState)
      return
    }

    triggerImpactFeedback()
    if (this.data.dateTimePickerTarget === "end") {
      const invalidFieldMap = Object.assign({}, this.data.invalidFieldMap)
      delete invalidFieldMap.endTime
      this.setData({
        endDate: selected.date.value,
        endTimeValue: selected.time,
        dateTimePickerVisible: false,
        invalidFieldMap
      })
      this.scheduleCloudDraftSave()
      return
    }

    const invalidFieldMap = Object.assign({}, this.data.invalidFieldMap)
    delete invalidFieldMap.startTime
    const nextData = {
      startDate: selected.date.value,
      startTimeValue: selected.time,
      dateTimePickerVisible: false,
      invalidFieldMap
    }
    const currentEndDate = parseLocalDateTime(this.data.endDate, this.data.endTimeValue)
    const minEndDate = addMinutes(selected.dateTime, 1)
    if (!currentEndDate || currentEndDate.getTime() <= selected.dateTime.getTime()) {
      nextData.endDate = formatDateValue(minEndDate)
      nextData.endTimeValue = formatTimeValue(minEndDate)
      this.showFastToast("结束时间已调整到开始之后")
    }

    this.setData({
      ...nextData
    })
    this.scheduleCloudDraftSave()
  },

  closeDateTimePicker() {
    this.setData({ dateTimePickerVisible: false })
  },

  stopDateTimePickerTap() {},

  onEditorReady() {
    wx.createSelectorQuery()
      .in(this)
      .select("#activityDetailEditor")
      .context(res => {
        this.editorCtx = res && res.context
        this.setEditorContent(this.data.activityDetailHtml)
      })
      .exec()
  },

  setEditorContent(html = "") {
    if (!this.editorCtx || !html) return
    this.editorCtx.setContents({ html })
  },

  handleEditorInput(event) {
    this.setData({
      activityDetailHtml: event.detail.html || "",
      activityDetailText: event.detail.text || ""
    })
    this.scheduleCloudDraftSave()
  },

  handleEditorFocus() {
    this.setData({ editorHeight: 460 })
  },

  handleChooseCover() {
    triggerImpactFeedback()
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: res => {
        const tempFilePath = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath
        if (!tempFilePath) return
        this.openSquareCropper(tempFilePath, croppedPath => {
          this.setData({ coverImage: croppedPath })
          this.scheduleCloudDraftSave()
        })
      }
    })
  },

  openSquareCropper(tempFilePath, callback) {
    wx.setStorageSync("pkgbase_image_crop_payload", {
      sourcePath: tempFilePath,
      cropWidth: 1,
      cropHeight: 1,
      exportWidth: 1080,
      exportHeight: 1080,
      title: "裁剪活动封面",
      desc: "裁剪框固定为 1:1，确认后会导出正方形图片。"
    })

    wx.navigateTo({
      url: "/pkgBase/pages/image_cropper/image_cropper",
      events: {
        cropdone: data => {
          const croppedPath = data && (data.tempFilePath || data.path)
          if (croppedPath && typeof callback === "function") callback(croppedPath)
        }
      }
    })
  },

  handleChooseDetailImage() {
    triggerImpactFeedback()
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: async res => {
        const tempFilePath = res.tempFiles && res.tempFiles[0] && res.tempFiles[0].tempFilePath
        if (!tempFilePath) return

        const displayPath = await imageUploadUtils.optimizeImageForDisplay(tempFilePath, {
          maxLongEdge: 1600,
          quality: 0.82
        })

        const item = { id: makeId("detail_image"), src: displayPath }
        this.setData({ detailImages: this.data.detailImages.concat(item) })
        this.scheduleCloudDraftSave()

        if (this.editorCtx) {
          this.editorCtx.insertImage({
            src: displayPath,
            alt: "活动图片",
            success: () => {
              this.editorCtx.insertText({ text: "\n\n" })
            }
          })
        }
      }
    })
  },

  handleRemoveDetailImage(event) {
    const id = safeText(event.currentTarget.dataset.id)
    if (!id) return
    triggerImpactFeedback()
    this.setData({
      detailImages: this.data.detailImages.filter(item => item.id !== id)
    })
    this.scheduleCloudDraftSave()
  },

  handleAddCustomSignupField() {
    if (this.data.isActivityNatureLocked) {
      this.showFastToast("填写项发布后不可修改")
      return
    }

    if (this.data.editHasOrders) {
      this.showFastToast("已有参与记录，不能修改填写项")
      return
    }
    if (this.data.customSignupFields.length >= CUSTOM_SIGNUP_FIELD_MAX_COUNT) {
      this.showFastToast(`最多添加 ${CUSTOM_SIGNUP_FIELD_MAX_COUNT} 个填写项`)
      return
    }

    triggerImpactFeedback()
    this.setData({
      customSignupFields: this.data.customSignupFields.concat({
        id: makeId("custom_signup_field"),
        title: "",
        description: "",
        type: "text",
        required: true
      })
    })
    this.scheduleCloudDraftSave()
  },

  handleRemoveCustomSignupField(event) {
    if (this.data.isActivityNatureLocked) {
      this.showFastToast("填写项发布后不可修改")
      return
    }

    const id = safeText(event.currentTarget.dataset.id)
    if (!id) return
    triggerImpactFeedback()
    this.setData({
      customSignupFields: this.data.customSignupFields.filter(item => item.id !== id)
    })
    this.scheduleCloudDraftSave()
  },

  handleCustomSignupFieldInput(event) {
    if (this.data.isActivityNatureLocked) {
      this.showFastToast("填写项发布后不可修改")
      return
    }

    const id = safeText(event.currentTarget.dataset.id)
    const key = safeText(event.currentTarget.dataset.key)
    if (!id || !key) return

    const value = key === "title"
      ? safeText(event.detail.value).slice(0, CUSTOM_SIGNUP_FIELD_TITLE_MAX_LENGTH)
      : safeText(event.detail.value).slice(0, CUSTOM_SIGNUP_FIELD_DESC_MAX_LENGTH)

    this.setData({
      customSignupFields: this.data.customSignupFields.map(item =>
        item.id === id ? Object.assign({}, item, { [key]: value }) : item
      )
    })
    this.scheduleCloudDraftSave()
  },

  handleCustomSignupTypeTap(event) {
    if (this.data.isActivityNatureLocked) {
      this.showFastToast("填写项发布后不可修改")
      return
    }

    const id = safeText(event.currentTarget.dataset.id)
    const type = safeText(event.currentTarget.dataset.type, "text")
    if (!id) return
    triggerImpactFeedback()
    this.setData({
      customSignupFields: this.data.customSignupFields.map(item =>
        item.id === id ? Object.assign({}, item, { type }) : item
      )
    })
    this.scheduleCloudDraftSave()
  },

  handleCustomSignupRequiredTap(event) {
    if (this.data.isActivityNatureLocked) {
      this.showFastToast("填写项发布后不可修改")
      return
    }

    const id = safeText(event.currentTarget.dataset.id)
    const required = normalizeBoolean(event.currentTarget.dataset.required)
    if (!id) return
    triggerImpactFeedback()
    this.setData({
      customSignupFields: this.data.customSignupFields.map(item =>
        item.id === id ? Object.assign({}, item, { required }) : item
      )
    })
    this.scheduleCloudDraftSave()
  },

  closeParticipationSettingDrawer() {
    this.setData({ participationSettingDrawerVisible: false })
  },

  stopParticipationSettingDrawerTap() {},

  handleNeedCheckinTap() {
    triggerImpactFeedback()
    this.setData({ needCheckin: !this.data.needCheckin })
    this.scheduleCloudDraftSave()
  },

  handleParticipantsVisibleTap() {
    triggerImpactFeedback()
    this.setData({ participantsVisibleToAll: !this.data.participantsVisibleToAll })
    this.scheduleCloudDraftSave()
  },

  buildPayload(statusOverride = "") {
    const participationType = this.data.isActivityNatureLocked
      ? safeText(this.data.originalParticipationType, this.data.participationType)
      : this.data.participationType
    const isPaid = participationType === "presale"
    const selectedCategory = this.data.isActivityNatureLocked
      ? safeText(this.data.originalActivityType, this.data.selectedCategory)
      : this.data.selectedCategory
    const categoryLabel = getCategoryLabel(selectedCategory)
    const activityId = this.data.activityId || makeId("offline_activity")
    const activityProductCode = safeText(this.data.activityProductCode) || makeActivityProductCode()
    const ticketItems = normalizePaidTicketItems(this.data.ticketItems)
    const primaryTicketItem = getPrimaryPaidTicketItem(ticketItems)
    const ticketModel = safeText(primaryTicketItem.model)
    const ticketPrice = safeText(primaryTicketItem.price)
    const ticketUnit = safeText(primaryTicketItem.unit, DEFAULT_TICKET_UNIT)
    const ticketStock = safeText(primaryTicketItem.stock)
    const registrationFields = this.data.registrationRequired
      ? buildRegistrationFieldsFromState(this.data.registrationFieldSelected, this.data.registrationCustomFields)
      : []
    const detailText = safeText(this.data.activityDetailText)
    const contact = [this.data.contactPhone, this.data.contactWechat].map(safeText).filter(Boolean).join(" / ")
    const ownerFields = getCurrentActivityOwnerFields()

    const payload = {
      activityId,
      id: activityId,
      activityProductCode,
      creatorFcId: ownerFields.creatorFcId,
      creatorOpenid: ownerFields.creatorOpenid,
      merchantId: ownerFields.merchantId,
      storeId: ownerFields.storeId,
      merchantFcId: ownerFields.merchantFcId,
      title: safeText(this.data.title),
      organizerName: safeText(this.data.organizerName),
      contact,
      contactPhone: safeText(this.data.contactPhone),
      contactWechat: safeText(this.data.contactWechat),
      categoryKey: selectedCategory,
      categoryLabel,
      activityType: selectedCategory,
      activityCategory: selectedCategory,
      coverImage: safeText(this.data.coverImage),
      cardCoverImage: safeText(this.data.coverImage),
      startDate: this.data.startDate,
      startTime: this.data.startTimeValue,
      endDate: this.data.endDate,
      endTime: this.data.endTimeValue,
      location: safeText(this.data.location),
      venueName: safeText(this.data.location),
      activityDetailHtml: this.data.activityDetailHtml,
      activityDetailText: detailText,
      summary: detailText.slice(0, 32) || "一条新的线下活动。",
      participationType,
      isPaid,
      price: isPaid ? ticketPrice : "",
      adultPrice: isPaid ? ticketPrice : "",
      childPrice: "",
      ticketItems: isPaid ? ticketItems : [],
      ticketModel: isPaid ? ticketModel : "",
      ticketPrice: isPaid ? ticketPrice : "",
      ticketUnit: isPaid ? ticketUnit : "",
      ticketStock: isPaid ? ticketStock : "",
      activitySkuList: isPaid ? ticketItems : [],
      skuList: isPaid ? ticketItems : [],
      activitySkuModel: isPaid ? ticketModel : "",
      activitySkuPrice: isPaid ? ticketPrice : "",
      activitySkuUnit: isPaid ? ticketUnit : "",
      activitySkuStock: isPaid ? ticketStock : "",
      stock: isPaid ? ticketStock : "",
      unit: isPaid ? ticketUnit : "",
      rewardType: isPaid ? this.data.rewardType : "",
      rewardValue: isPaid ? safeText(this.data.rewardValue) : "",
      refundPolicy: isPaid ? normalizeRefundPolicy(this.data.refundPolicy) : "",
      refundPolicyText: isPaid ? getRefundPolicyText(this.data.refundPolicy) : "",
      verificationMethod: isPaid ? PAID_VERIFICATION_METHOD : "",
      verificationMethodText: isPaid ? PAID_VERIFICATION_METHOD_TEXT : "",
      visibility: this.data.visibility,
      status: statusOverride || this.data.status || "published",
      capacityLimit: this.data.hasCapacityLimit ? safeText(this.data.capacityLimit) : "",
      participantLimit: this.data.hasCapacityLimit ? safeText(this.data.capacityLimit) : "",
      needRelay: false,
      needCheckin: false,
      participantsVisibleToAll: false,
      confirmMode: participationType === "presale" ? "verify" : "none",
      registrationRequired: this.data.registrationRequired === true,
      registrationFields,
      customSignupFields: []
    }

    if (!isPaid) {
      payload.completionMethod = normalizeCompletionMethod(this.data.completionMethod)
    }

    return payload
  },

  validateForm(payload) {
    return this.getFormValidationResult(payload).message
  },

  getFormValidationResult(payload) {
    const invalidFieldMap = {}
    let invalidTicketItemIndex = -1

    if (!payload.title) return { message: "请填写活动名称", invalidFieldMap: { title: true }, invalidTicketItemIndex }
    if (!payload.organizerName) return { message: "请填写发布者名称", invalidFieldMap: { organizerName: true }, invalidTicketItemIndex }
    if (!payload.startDate || !payload.startTime) return { message: "请选择开始时间", invalidFieldMap: { startTime: true }, invalidTicketItemIndex }
    if (!payload.endDate || !payload.endTime) return { message: "请选择结束时间", invalidFieldMap: { endTime: true }, invalidTicketItemIndex }
    if (!payload.location) return { message: "请填写活动地点", invalidFieldMap: { location: true }, invalidTicketItemIndex }
    const startDateTime = parseLocalDateTime(payload.startDate, payload.startTime)
    const endDateTime = parseLocalDateTime(payload.endDate, payload.endTime)
    if (!startDateTime) return { message: "开始时间无效", invalidFieldMap: { startTime: true }, invalidTicketItemIndex }
    if (!endDateTime) return { message: "结束时间无效", invalidFieldMap: { endTime: true }, invalidTicketItemIndex }
    if (startDateTime.getTime() < getCurrentMinuteDate().getTime()) return { message: "开始时间不能早于当前时间", invalidFieldMap: { startTime: true }, invalidTicketItemIndex }
    if (endDateTime.getTime() <= startDateTime.getTime()) return { message: "结束时间必须晚于开始时间", invalidFieldMap: { endTime: true }, invalidTicketItemIndex }

    if (payload.participationType === "presale") {
      const ticketItems = Array.isArray(payload.ticketItems) ? payload.ticketItems : []
      if (!ticketItems.length) return { message: "请添加收费项", invalidFieldMap: { ticketItems: true }, invalidTicketItemIndex }
      invalidTicketItemIndex = ticketItems.findIndex(item =>
        !safeText(item.model) ||
        !safeText(item.price) ||
        !safeText(item.unit) ||
        !safeText(item.stock)
      )
      if (invalidTicketItemIndex >= 0) return { message: `请补全${getPaidTicketItemLabel(invalidTicketItemIndex)}`, invalidFieldMap: { ticketItems: true }, invalidTicketItemIndex }
      if (!payload.rewardValue) return { message: "请填写推荐奖励", invalidFieldMap: { rewardValue: true }, invalidTicketItemIndex }
      const rewardValue = toPositiveNumber(payload.rewardValue)
      if (!rewardValue) return { message: "推荐奖励必须大于0", invalidFieldMap: { rewardValue: true }, invalidTicketItemIndex }
      if (payload.rewardType === "percent" && rewardValue > 100) return { message: "推荐奖励比例不能超过100%", invalidFieldMap: { rewardValue: true }, invalidTicketItemIndex }
      const minTicketPrice = getMinTicketPrice(ticketItems)
      if (payload.rewardType === "fixed" && minTicketPrice && rewardValue > minTicketPrice) {
        return { message: "推荐奖励不能高于最低收费项价格", invalidFieldMap: { rewardValue: true }, invalidTicketItemIndex }
      }
    }

    if (this.data.hasCapacityLimit && !payload.capacityLimit) return { message: "请填写最大人数限制", invalidFieldMap: { capacityLimit: true }, invalidTicketItemIndex }

    if (payload.registrationRequired && !payload.registrationFields.length) return { message: "请选择报名字段", invalidFieldMap: { registrationFields: true }, invalidTicketItemIndex }

    const invalidField = payload.customSignupFields.find(item => !item.title)
    if (invalidField) return { message: "请补全自定义填写项标题", invalidFieldMap, invalidTicketItemIndex }

    const sensitiveField = payload.customSignupFields.find(item =>
      CUSTOM_SIGNUP_FIELD_SENSITIVE_WORDS.some(word => item.title.includes(word) || item.description.includes(word))
    )
    if (sensitiveField) return { message: "自定义填写项不能收集敏感信息", invalidFieldMap, invalidTicketItemIndex }

    return { message: "", invalidFieldMap, invalidTicketItemIndex }
  },

  async preparePayloadForSave(statusOverride = "") {
    const payload = this.buildPayload(statusOverride)
    if (this.data.isActivityNatureLocked) {
      payload.activityProductCode = safeText(this.data.activityProductCode)
      payload.participationType = safeText(this.data.originalParticipationType, payload.participationType)
      payload.isPaid = this.data.originalIsPaid === true
      payload.categoryKey = safeText(this.data.originalActivityType, payload.categoryKey)
      payload.activityType = payload.categoryKey
      payload.activityCategory = payload.categoryKey
      const lockedTicketItems = normalizePaidTicketItems(this.data.ticketItems)
      const lockedPrimaryTicketItem = getPrimaryPaidTicketItem(lockedTicketItems)
      payload.price = payload.isPaid ? safeText(lockedPrimaryTicketItem.price) : ""
      payload.adultPrice = payload.isPaid ? safeText(lockedPrimaryTicketItem.price) : ""
      payload.childPrice = ""
      payload.ticketItems = payload.isPaid ? lockedTicketItems : []
      payload.ticketModel = payload.isPaid ? safeText(lockedPrimaryTicketItem.model) : ""
      payload.ticketPrice = payload.isPaid ? safeText(lockedPrimaryTicketItem.price) : ""
      payload.ticketUnit = payload.isPaid ? safeText(lockedPrimaryTicketItem.unit, DEFAULT_TICKET_UNIT) : ""
      payload.ticketStock = payload.isPaid ? safeText(lockedPrimaryTicketItem.stock) : ""
      payload.activitySkuList = payload.ticketItems
      payload.skuList = payload.ticketItems
      payload.activitySkuModel = payload.ticketModel
      payload.activitySkuPrice = payload.ticketPrice
      payload.activitySkuUnit = payload.ticketUnit
      payload.activitySkuStock = payload.ticketStock
      payload.stock = payload.ticketStock
      payload.unit = payload.ticketUnit
      payload.rewardType = payload.isPaid ? this.data.rewardType : ""
      payload.rewardValue = payload.isPaid ? safeText(this.data.rewardValue) : ""
      payload.refundPolicy = payload.isPaid ? normalizeRefundPolicy(this.data.refundPolicy) : ""
      payload.refundPolicyText = payload.isPaid ? getRefundPolicyText(this.data.refundPolicy) : ""
      payload.verificationMethod = payload.isPaid ? PAID_VERIFICATION_METHOD : ""
      payload.verificationMethodText = payload.isPaid ? PAID_VERIFICATION_METHOD_TEXT : ""
      payload.customSignupFields = []
    }

    const validation = this.getFormValidationResult(payload)
    if (validation.message) {
      this.setData({
        invalidFieldMap: validation.invalidFieldMap || {},
        invalidTicketItemIndex: validation.invalidTicketItemIndex == null ? -1 : validation.invalidTicketItemIndex
      })
      this.showFastToast(validation.message)
      return null
    }
    this.setData({
      invalidFieldMap: {},
      invalidTicketItemIndex: -1
    })

    if (payload.coverImage && offlineActivityService.hasLocalActivityImagePath(payload.coverImage)) {
      try {
        payload.coverImage = await offlineActivityService.uploadActivityImage(payload.coverImage, payload.activityId, "cover")
        payload.cardCoverImage = payload.coverImage
      } catch (uploadError) {
        console.error("上传活动封面失败：", uploadError)
        this.showFastToast("封面上传云端失败")
        return null
      }
    }

    if (payload.activityDetailHtml && offlineActivityService.hasLocalActivityImagePath(payload.activityDetailHtml)) {
      try {
        payload.activityDetailHtml = await offlineActivityService.uploadActivityDetailImagesInHtml(payload.activityDetailHtml, payload.activityId)
      } catch (uploadError) {
        console.error("上传活动详情图片失败：", uploadError)
        this.showFastToast("详情图片上传云端失败")
        return null
      }
    }

    return payload
  },

  async handlePreviewTap() {
    triggerImpactFeedback()
    if (!this.data.publishAccessGranted) {
      await this.ensurePublishPageAccess()
      return
    }

    const previewActivity = this.buildPreviewActivity()

    try {
      wx.setStorageSync(OFFLINE_ACTIVITY_PREVIEW_STORAGE_KEY, previewActivity)
    } catch (error) {
      const compactPreviewActivity = Object.assign({}, previewActivity, {
        activityDetailHtml: "",
        detailShareImages: previewActivity.coverImage ? [previewActivity.coverImage] : []
      })

      try {
        wx.setStorageSync(OFFLINE_ACTIVITY_PREVIEW_STORAGE_KEY, compactPreviewActivity)
      } catch (fallbackError) {
        console.error("写入活动预览缓存失败：", fallbackError)
        this.showFastToast("预览生成失败")
        return
      }
    }

    wx.navigateTo({
      url: "/pkgRadar/pages/radar_activity_detail/radar_activity_detail?preview=1"
    })
  },

  buildPreviewActivity() {
    const participationType = this.data.isActivityNatureLocked
      ? normalizeTwoTypeParticipation(this.data.originalParticipationType, this.data.originalIsPaid)
      : normalizeTwoTypeParticipation(this.data.participationType)
    const isPaid = participationType === "presale"
    const signalType = isPaid ? "encrypted" : "open"
    const selectedCategory = this.data.isActivityNatureLocked
      ? safeText(this.data.originalActivityType, this.data.selectedCategory)
      : this.data.selectedCategory
    const detailImages = Array.isArray(this.data.detailImages) ? this.data.detailImages : []
    const detailImage = detailImages[0] && detailImages[0].src ? detailImages[0].src : this.data.coverImage
    const contact = [this.data.contactPhone, this.data.contactWechat].map(safeText).filter(Boolean).join(" / ")
    const activityId = this.data.activityId || makeId("offline_activity_preview")
    const detailText = safeText(this.data.activityDetailText, "待补充活动说明")
    const coverImage = safeText(this.data.coverImage)
    const detailShareImages = [safeText(detailImage), coverImage].filter(Boolean)
    const startText = [safeText(this.data.startDate), safeText(this.data.startTimeValue)].filter(Boolean).join(" ")
    const endText = [safeText(this.data.endDate), safeText(this.data.endTimeValue)].filter(Boolean).join(" ")
    const timeText = startText && endText ? `${startText} - ${endText}` : (startText || endText || "待补充活动时间")
    const registrationFields = this.data.registrationRequired
      ? buildRegistrationFieldsFromState(this.data.registrationFieldSelected, this.data.registrationCustomFields)
      : []
    const confirmMode = isPaid ? "verify" : "none"
    const ticketItems = normalizePaidTicketItems(this.data.ticketItems)
    const primaryTicketItem = getPrimaryPaidTicketItem(ticketItems)
    const ticketModel = safeText(primaryTicketItem.model)
    const ticketPrice = safeText(primaryTicketItem.price)
    const ticketUnit = safeText(primaryTicketItem.unit, DEFAULT_TICKET_UNIT)
    const ticketStock = safeText(primaryTicketItem.stock)

    return {
      id: activityId,
      activityId,
      activityProductCode: safeText(this.data.activityProductCode) || makeActivityProductCode(),
      source: "merchant_preview",
      status: "preview",
      statusText: "预览中",
      title: safeText(this.data.title, "未填写活动标题"),
      organizerName: safeText(this.data.organizerName, "待补充发布者"),
      contact: safeText(contact, "待补充联系方式"),
      contactPhone: safeText(this.data.contactPhone),
      contactWechat: safeText(this.data.contactWechat),
      categoryKey: selectedCategory,
      categoryLabel: getCategoryLabel(selectedCategory),
      activityType: selectedCategory,
      activityCategory: selectedCategory,
      coverImage,
      cardCoverImage: coverImage,
      detailShareImages,
      startDate: safeText(this.data.startDate, "待补充"),
      startTime: safeText(this.data.startTimeValue, "待补充"),
      endDate: safeText(this.data.endDate, "待补充"),
      endTime: safeText(this.data.endTimeValue, "待补充"),
      timeText,
      location: safeText(this.data.location, "待补充活动地点"),
      venueName: safeText(this.data.location, "待补充活动地点"),
      activityDetailHtml: this.data.activityDetailHtml,
      activityDetailText: detailText,
      summary: detailText.slice(0, 32) || "待补充活动说明",
      participationType,
      isPaid,
      signalType,
      price: isPaid ? ticketPrice : "",
      adultPrice: isPaid ? ticketPrice : "",
      childPrice: "",
      ticketItems: isPaid ? ticketItems : [],
      ticketModel: isPaid ? ticketModel : "",
      ticketPrice: isPaid ? ticketPrice : "",
      ticketUnit: isPaid ? ticketUnit : "",
      ticketStock: isPaid ? ticketStock : "",
      activitySkuList: isPaid ? ticketItems : [],
      skuList: isPaid ? ticketItems : [],
      activitySkuModel: isPaid ? ticketModel : "",
      activitySkuPrice: isPaid ? ticketPrice : "",
      activitySkuUnit: isPaid ? ticketUnit : "",
      activitySkuStock: isPaid ? ticketStock : "",
      stock: isPaid ? ticketStock : "",
      unit: isPaid ? ticketUnit : "",
      rewardType: isPaid ? this.data.rewardType : "",
      rewardValue: isPaid ? safeText(this.data.rewardValue) : "",
      refundPolicy: isPaid ? normalizeRefundPolicy(this.data.refundPolicy) : "",
      refundPolicyText: isPaid ? getRefundPolicyText(this.data.refundPolicy) : "",
      verificationMethod: isPaid ? PAID_VERIFICATION_METHOD : "",
      verificationMethodText: isPaid ? PAID_VERIFICATION_METHOD_TEXT : "",
      capacityLimit: this.data.hasCapacityLimit ? safeText(this.data.capacityLimit, "待填写") : "",
      participantLimit: this.data.hasCapacityLimit ? safeText(this.data.capacityLimit, "待填写") : "",
      needRelay: false,
      needCheckin: false,
      confirmMode,
      completionMethod: isPaid ? "" : normalizeCompletionMethod(this.data.completionMethod),
      registrationRequired: this.data.registrationRequired === true,
      registrationFields,
      customSignupFields: [],
      previewOnly: true
    }
  },

  async handleSaveDraftTap() {
    triggerImpactFeedback()
    if (!this.data.publishAccessGranted) {
      await this.ensurePublishPageAccess()
      return
    }

    if (!this.hasDraftContent()) {
      this.showFastToast("请先填写活动内容")
      return
    }

    this.saveCloudDraft({ silent: false })
  },

  async handleSubmit() {
    if (this.data.isSubmitting) return

    triggerImpactFeedback()
    const canAccess = await this.ensurePublishPageAccess()
    if (!canAccess) return

    const wasEditMode = this.data.isEditMode
    const idleSubmitButtonText = wasEditMode ? "保存修改" : "发布活动"

    this.setData({
      isSubmitting: true,
      submitButtonText: wasEditMode ? "保存中" : "发布中"
    })

    let payload = null

    try {
      payload = await this.preparePayloadForSave(wasEditMode ? this.data.status : "published")
    } catch (error) {
      console.error("准备线下活动发布数据失败：", error)
      this.setData({
        isSubmitting: false,
        submitButtonText: idleSubmitButtonText
      })
      this.showFastToast("发布准备失败，请重试")
      return
    }

    if (!payload) {
      this.setData({
        isSubmitting: false,
        submitButtonText: idleSubmitButtonText
      })
      return
    }

    wx.showLoading({ title: wasEditMode ? "保存中" : "发布中", mask: true })

    try {
      const result = wasEditMode
        ? await offlineActivityService.updateOfflineActivity(payload.activityId, payload)
        : await offlineActivityService.createOfflineActivity(payload)

      wx.hideLoading()
      this.setData({
        activityId: result.activityId || payload.activityId,
        activityProductCode: safeText(result && result.record && result.record.activityProductCode) || payload.activityProductCode,
        isEditMode: true,
        isSubmitting: false,
        pageTitle: "编辑活动",
        submitButtonText: "保存修改"
      })
      this.clearCloudDraft()

      wx.showToast({
        title: wasEditMode ? "已保存" : "已发布",
        icon: "success"
      })
    } catch (error) {
      wx.hideLoading()
      console.error("保存线下活动失败：", error)
      this.setData({
        isSubmitting: false,
        submitButtonText: idleSubmitButtonText
      })

      if (error && error.code === "DUPLICATE_ACTIVITY") {
        wx.showToast({
          title: error.message || "发现重复活动，请先检查已发布内容。",
          icon: "none",
          duration: 2200
        })
        return
      }

      const cloudErrorMessage = safeText(
        (error && error.result && error.result.message) ||
        (error && error.message) ||
        (error && error.errMsg)
      )
      const cloudErrorCode = safeText(
        (error && error.code) ||
        (error && error.errCode) ||
        (error && error.result && error.result.errCode)
      )
      const detail = [cloudErrorMessage, cloudErrorCode].filter(Boolean).join(" / ")

      wx.showModal({
        title: "云端保存失败",
        content: detail ? `活动没有写入云端：${detail}` : "活动没有写入云端。请确认 offlineActivityService 云函数已上传部署，并检查云数据库、网络和图片上传配置。",
        showCancel: false,
        confirmText: "我知道了"
      })
    }
  },

  showFastToast(title) {
    wx.showToast({
      title,
      icon: "none",
      duration: 1400
    })
  }
})
