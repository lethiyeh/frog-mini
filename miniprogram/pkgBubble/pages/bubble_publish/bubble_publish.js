const BUBBLE_COLLECTION = "fc_bubbles"
const JUST_PUBLISHED_KEY = "fc_bubble_just_published"
const PUBLISH_DRAFT_KEY_PREFIX = "fc_bubble_publish_draft_"
const BUBBLE_COVER_CLOUD_DIR = "bubble-covers"
const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")

const STICKY_NOTE_COLORS = [
  "#FFF176",
  "#BFE8F8",
  "#CFF3B2",
  "#F7C7D1"
]

const PIN_COLORS = [
  "#FFFFFF",
  "#D8DEE6",
  "#D8B7A2",
  "#F7D45A",
  "#1686E3",
  "#25B95A",
  "#F2A51A",
  "#EB5D9A",
  "#8A6A45",
  "#B26BB8",
  "#1E2732",
  "#D91E18"
]

const HELP_TAGS = ["好吃的", "好玩的", "好用的", "好看的", "好帮手"]
const CONTENT_TYPES = [
  { key: "idea", label: "贴纸" },
  { key: "need", label: "发机会" },
  { key: "result", label: "发现" },
  { key: "cooperation", label: "合作机会" },
]
const OPPORTUNITY_FIELDS = [
  {
    key: "needWhat",
    label: "这是一个什么机会",
    placeholder: "例如：找人帮忙 / 寻求合作 / 商户招募 / 资源互换 / 项目共创"
  },
  {
    key: "needWho",
    label: "适合谁来",
    placeholder: "例如：内容创作者 / 学生 / 设计师 / 推荐官 / 会拍视频的人"
  },
  {
    key: "budgetOrExchange",
    label: "合作方式",
    placeholder: "例如：佣金 / 分成 / 免费体验 / 资源互换 / 长期合作"
  },
  {
    key: "timeRequirement",
    label: "时间与地点",
    placeholder: "例如：昆明 / 线上 / 长期 / 本周末"
  },
]
const CONTENT_CARD_FIELD_CONFIG = {
  need: OPPORTUNITY_FIELDS,
  result: [],
  cooperation: OPPORTUNITY_FIELDS,
}
const STICKER_CONTENT_LIMIT = 144
const GENERATED_BASE_LINE_WEIGHT = 16
const GENERATED_MAX_LINE_COUNT = 9
const GENERATED_MAX_LINE_WEIGHT = 16
const GENERATED_LAYOUTS = {
  16: { fontSize: 52, lineHeight: 60 }
}
const DEFAULT_INPUT_CARD_HEIGHT_RPX = 850
const MIN_INPUT_CARD_HEIGHT_RPX = 640
const WRITE_STEP_TOP_PADDING_RPX = 28
const WRITE_STEP_KEYBOARD_GAP_RPX = 0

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

Page({
  data: {
    helpTags: [],
    cardColors: [],
    colorOptions: [],
    pinColors: [],
    pinColorOptions: [],
    selectedHelpTagIndex: -1,
    selectedHelpTagId: "",
    selectedHelpTagName: "",
    selectedHelpTagText: "请选择帮助标签",
    contentTypes: [],
    selectedContentType: "idea",
    selectedContentTypeLabel: "贴纸",
    publishNavTitle: "贴纸",
    isStickerType: true,
    contentPlaceholder: "写下你的贴纸内容",
    titlePlaceholder: "写一个让人一眼明白的标题",
    coverPickerTitle: "添加图片",
    coverPickerTip: "最多 1 张，可不上传",
    publishStep: "write",
    content: "",
    title: "",
    coverImage: "",
    contentFormFields: [],
    contentFormValues: {},
    displayContent: "",
    displayLines: [],
    inputActive: true,
    inputFocused: true,
    publisherNickname: "",
    contentCount: 0,
    limit: STICKER_CONTENT_LIMIT,
    inputCardHeightRpx: DEFAULT_INPUT_CARD_HEIGHT_RPX,
    inputCardHeightStyle: `height: ${DEFAULT_INPUT_CARD_HEIGHT_RPX}rpx;`,
    inputCardCompactClass: "",
    acceptMerchantHelp: false,
    cardColor: "#FFF176",
    pinColor: "#25B95A",
    noteTextColor: "#2E2E34",
    showWriteStep: true,
    submitButtonClass: "primary-button",
    submitButtonText: "发布",
    errorText: "",
    isSubmitting: false
  },

  onLoad(options = {}) {
    this.baseWindowHeightPx = this.getWindowHeightPx()
    const draftData = this.readPublishDraft(options.draftKey)
    const initialType = this.normalizeContentType(
      draftData.selectedContentType || options.type || options.category || options.bubbleType || options.bubble_type
    )
    const helpTags = this.buildHelpTagOptions()
    const cardColors = STICKY_NOTE_COLORS
    const pinColors = PIN_COLORS
    const defaultColor = cardColors[0]
    const defaultPinColor = pinColors[5]
    const publisherNickname = this.getCurrentPublisherNickname()
    const selectedContentTypeLabel = this.getContentTypeLabel(initialType)
    const publishNavTitle = this.getPublishNavTitle(initialType)
    const initialContent = String(draftData.content || "")
    const initialTitle = this.normalizeText(draftData.title || "")
    const initialCoverImage = this.normalizeText(draftData.coverImage || "")
    const initialFormValues = draftData.contentFormValues || {}
    const initialCardColor = draftData.cardColor || defaultColor
    const initialPinColor = draftData.pinColor || defaultPinColor
    const isStickerType = this.isStickerContentType(initialType)
    const initialPublishStep = isStickerType && options.step === "style" && initialContent ? "style" : "write"

    wx.setNavigationBarTitle({
      title: publishNavTitle
    })

    this.setData({
      helpTags,
      contentTypes: this.buildContentTypeOptions(initialType),
      selectedContentType: initialType,
      selectedContentTypeLabel,
      publishNavTitle,
      isStickerType,
      contentPlaceholder: this.getContentPlaceholder(initialType),
      titlePlaceholder: this.getTitlePlaceholder(initialType),
      coverPickerTitle: this.getCoverPickerTitle(initialType),
      coverPickerTip: this.getCoverPickerTip(initialType),
      publishStep: initialPublishStep,
      content: initialContent,
      title: initialTitle,
      coverImage: initialCoverImage,
      contentFormValues: initialFormValues,
      contentFormFields: this.buildContentFormFields(initialType, initialFormValues),
      displayContent: this.formatCardContent(initialContent),
      displayLines: this.buildDisplayLines(initialContent),
      inputActive: initialPublishStep === "write" || !!initialContent,
      inputFocused: initialPublishStep === "write",
      contentCount: this.getWeightedContentLength(initialContent),
      cardColors,
      colorOptions: this.buildColorOptions(cardColors, initialCardColor),
      pinColors,
      pinColorOptions: this.buildPinColorOptions(pinColors, initialPinColor),
      cardColor: initialCardColor,
      pinColor: initialPinColor,
      noteTextColor: this.getNoteTextColor(initialCardColor),
      publisherNickname: draftData.publisherNickname || publisherNickname,
      submitButtonText: isStickerType && initialPublishStep === "style" ? "发布" : "发布"
    })

    userStateService
      .refreshUserState()
      .then(() => {
        this.setData({
          publisherNickname: this.getCurrentPublisherNickname()
        })
      })
      .catch(() => {})
  },

  readPublishDraft(draftKey) {
    const key = this.normalizeText(draftKey)
    if (!key) return {}

    try {
      const draft = wx.getStorageSync(key)
      return draft && typeof draft === "object" ? draft : {}
    } catch (error) {
      return {}
    }
  },

  savePublishDraft(content) {
    const key = `${PUBLISH_DRAFT_KEY_PREFIX}${Date.now()}`
    const draft = {
      content,
      selectedContentType: this.data.selectedContentType,
      title: this.data.title,
      coverImage: this.data.coverImage,
      contentFormValues: this.data.contentFormValues,
      cardColor: this.data.cardColor,
      pinColor: this.data.pinColor,
      publisherNickname: this.data.publisherNickname
    }

    try {
      wx.setStorageSync(key, draft)
    } catch (error) {
      console.warn("写入 Bubble 发布草稿失败：", error)
    }

    return key
  },

  getWindowHeightPx() {
    try {
      if (wx.getWindowInfo) {
        const info = wx.getWindowInfo()
        return Number(info.windowHeight || 0)
      }

      const info = wx.getSystemInfoSync()
      return Number(info.windowHeight || 0)
    } catch (error) {
      return 0
    }
  },

  pxToRpx(px) {
    try {
      const info = wx.getWindowInfo ? wx.getWindowInfo() : wx.getSystemInfoSync()
      const windowWidth = Number(info.windowWidth || 375)
      return Math.round(Number(px || 0) * 750 / windowWidth)
    } catch (error) {
      return Math.round(Number(px || 0) * 2)
    }
  },

  updateInputCardHeight(keyboardHeightPx = 0) {
    const keyboardHeight = Number(keyboardHeightPx || 0)
    let nextHeight = DEFAULT_INPUT_CARD_HEIGHT_RPX

    if (keyboardHeight > 0) {
      const baseWindowHeightPx = this.baseWindowHeightPx || this.getWindowHeightPx()
      const visibleHeightRpx = this.pxToRpx(Math.max(0, baseWindowHeightPx - keyboardHeight))
      const availableHeight = visibleHeightRpx - WRITE_STEP_TOP_PADDING_RPX - WRITE_STEP_KEYBOARD_GAP_RPX
      nextHeight = Math.max(
        MIN_INPUT_CARD_HEIGHT_RPX,
        Math.min(DEFAULT_INPUT_CARD_HEIGHT_RPX, Math.floor(availableHeight))
      )
    }

    if (nextHeight === this.data.inputCardHeightRpx) return

    this.setData({
      inputCardHeightRpx: nextHeight,
      inputCardHeightStyle: `height: ${nextHeight}rpx;`,
      inputCardCompactClass: nextHeight < 760 ? "write-card--keyboard-compact" : ""
    })
  },

  getCurrentPublisherNickname() {
    try {
      const subject = activeSubjectService.readActiveSubject()
      if (activeSubjectService.isStoreSubject(subject)) {
        return this.normalizeText(subject.subjectName) || "会员店"
      }
      if (activeSubjectService.isEntitySubject(subject)) {
        return this.normalizeText(subject.subjectName) || "合作伙伴"
      }
      return this.getPersonalPublisherNickname()
    } catch (error) {
      return this.getPersonalPublisherNickname()
    }
  },

  getPersonalPublisherNickname() {
    const state = userStateService.getCachedUserState ? userStateService.getCachedUserState() : {}
    return this.normalizeText(
      (state && (state.nickname || state.nickName || state.name || state.displayName || state.fcName)) ||
        this.getStoredPersonalNickname()
    )
  },

  getStoredPersonalNickname() {
    const keys = [
      "fc_profile_nickname",
      "fc_nickname",
      "guest_nickname",
      "nickname",
      "user_nickname",
      "current_nickname"
    ]

    try {
      for (let index = 0; index < keys.length; index += 1) {
        const value = this.normalizeText(wx.getStorageSync(keys[index]))
        if (value && !this.isGenericPublisherNickname(value)) return value
      }

      const snapshot = wx.getStorageSync("hunter_center_profile_snapshot_v1")
      if (snapshot && typeof snapshot === "object") {
        return this.normalizeText(
          snapshot.nickname ||
            snapshot.profileNickname ||
            snapshot.profile_nickname ||
            snapshot.name
        )
      }
    } catch (error) {
      return ""
    }

    return ""
  },

  isGenericPublisherNickname(value) {
    const text = this.normalizeText(value)
    return !text ||
      text === "我" ||
      text === "一人公司伙伴" ||
      text === "普通用户" ||
      text === "个人身份" ||
      text === "OPC" ||
      text === "合作伙伴" ||
      text === "合作商家"
  },

  getPublishPublisherNickname() {
    const current = this.getCurrentPublisherNickname()
    if (current && !this.isGenericPublisherNickname(current)) return current

    const cached = this.normalizeText(this.data.publisherNickname)
    if (cached && !this.isGenericPublisherNickname(cached)) return cached

    return ""
  },

  normalizeText(value) {
    return String(value || "").trim()
  },

  normalizeContentType(value) {
    const type = this.normalizeText(value) || "idea"
    if (type === "sticker") return "idea"
    return CONTENT_TYPES.some((item) => item.key === type) ? type : "idea"
  },

  isStickerContentType(type = this.data.selectedContentType) {
    return this.normalizeContentType(type) === "idea"
  },

  getContentTypeLabel(type) {
    const normalizedType = this.normalizeContentType(type)
    const matched = CONTENT_TYPES.find((item) => item.key === normalizedType)
    return matched ? matched.label : "贴纸"
  },

  getPublishNavTitle(type) {
    const normalizedType = this.normalizeContentType(type)
    if (normalizedType === "need" || normalizedType === "cooperation") return "机会"
    if (normalizedType === "result") return "发现"
    return "贴纸"
  },

  getContentPlaceholder(type) {
    const normalizedType = this.normalizeContentType(type)
    const placeholderMap = {
      idea: "写下你的贴纸内容",
      need: "把背景、合作方式、要求和注意事项说清楚",
      result: "写下你想分享的项目、作品、经历或生活片段",
      cooperation: "把背景、合作方式、要求和注意事项说清楚",
    }
    return placeholderMap[normalizedType] || placeholderMap.idea
  },

  getTitlePlaceholder(type) {
    const normalizedType = this.normalizeContentType(type)
    if (normalizedType === "need" || normalizedType === "cooperation") {
      return "一句话说清楚这个机会"
    }
    if (normalizedType === "result") return "给这次发现起个标题"
    return "写一个让人一眼明白的标题"
  },

  getCoverPickerTitle(type) {
    const normalizedType = this.normalizeContentType(type)
    if (normalizedType === "need" || normalizedType === "cooperation") {
      return "添加一张机会图片"
    }
    return "添加图片"
  },

  getCoverPickerTip(type) {
    const normalizedType = this.normalizeContentType(type)
    if (normalizedType === "need" || normalizedType === "cooperation") {
      return "可以是门店、商品、项目、活动、作品或现场照片"
    }
    return "最多 1 张，可不上传"
  },

  buildContentFormFields(type, values = this.data.contentFormValues || {}) {
    const normalizedType = this.normalizeContentType(type)
    return (CONTENT_CARD_FIELD_CONFIG[normalizedType] || []).map((item) => ({
      key: item.key,
      label: item.label,
      placeholder: item.placeholder,
      value: this.normalizeText(values[item.key])
    }))
  },

  getPublishTypeMeta(type = this.data.selectedContentType) {
    const normalizedType = this.normalizeContentType(type)
    if (normalizedType === "need") {
      return { category: "need", type: "need", bubbleType: "content_card" }
    }
    if (normalizedType === "result") {
      return { category: "result", type: "result", bubbleType: "content_card" }
    }
    if (normalizedType === "cooperation") {
      return { category: "cooperation", type: "cooperation", bubbleType: "content_card" }
    }
    return { category: "idea", type: "sticker", bubbleType: "sticker" }
  },

  getContentCardExtraPayload() {
    const values = this.data.contentFormValues || {}
    const payload = {
      coverImage: this.normalizeText(this.data.coverImage),
      cover_image: this.normalizeText(this.data.coverImage),
      title: this.normalizeText(this.data.title),
    }

    Object.keys(values).forEach((key) => {
      const value = this.normalizeText(values[key])
      if (!value) return
      payload[key] = value
      payload[this.camelToSnake(key)] = value
    })

    return payload
  },

  isRemoteImagePath(value) {
    const text = this.normalizeText(value)
    return text.indexOf("cloud://") === 0 || text.indexOf("https://") === 0 || text.indexOf("http://") === 0
  },

  getImageFileExt(filePath) {
    const cleanPath = this.normalizeText(filePath).split("?")[0]
    const ext = cleanPath.split(".").pop()
    const safeExt = this.normalizeText(ext).toLowerCase()
    if (["jpg", "jpeg", "png", "webp", "gif"].indexOf(safeExt) >= 0) return safeExt
    return "jpg"
  },

  uploadCoverImageToCloud(filePath, publishMeta = {}) {
    const safeFilePath = this.normalizeText(filePath)
    if (!safeFilePath) return Promise.resolve("")
    if (this.isRemoteImagePath(safeFilePath)) return Promise.resolve(safeFilePath)

    if (!wx.cloud || typeof wx.cloud.uploadFile !== "function") {
      return Promise.reject(new Error("图片上传能力暂不可用"))
    }

    const publisherId = this.normalizeText(publishMeta.publisherId || "unknown").replace(/[^a-zA-Z0-9_-]/g, "_")
    const dateKey = this.normalizeText(publishMeta.publishDateKey || this.getTodayDateKey()).replace(/[^0-9-]/g, "")
    const ext = this.getImageFileExt(safeFilePath)
    const random = Math.floor(Math.random() * 100000)
    const cloudPath = `${BUBBLE_COVER_CLOUD_DIR}/${dateKey}/${publisherId}-${Date.now()}-${random}.${ext}`

    return new Promise((resolve, reject) => {
      wx.cloud.uploadFile({
        cloudPath,
        filePath: safeFilePath,
        success: (res) => {
          const fileID = this.normalizeText(res && res.fileID)
          if (!fileID) {
            reject(new Error("图片上传失败，请重新选择图片"))
            return
          }
          resolve(fileID)
        },
        fail: (error) => {
          console.error("Bubble 封面图片上传失败：", error)
          reject(new Error("图片上传失败，请稍后重试"))
        }
      })
    })
  },

  camelToSnake(value) {
    return String(value || "").replace(/[A-Z]/g, (match) => `_${match.toLowerCase()}`)
  },

  isForceVisitorMode() {
    const value = wx.getStorageSync("fc_force_visitor_mode")
    return value === true || value === "true" || value === 1 || value === "1"
  },

  getCurrentFcId() {
    if (this.isForceVisitorMode()) return ""

    const state = userStateService.getCachedUserState()
    return this.normalizeText(state.fcId || wx.getStorageSync("fc_id"))
  },

  getStoredFcId() {
    return this.normalizeText(wx.getStorageSync("fc_id"))
  },

  enterExistingFcId() {
    userStateService.clearForceVisitorMode()
    userStateService
      .refreshUserState()
      .then(() => {
        this.setData({
          publisherNickname: this.getCurrentPublisherNickname()
        })
        wx.showToast({
          title: "已进入我的 FC-ID",
          icon: "none"
        })
      })
      .catch(() => {
        wx.showToast({
          title: "身份刷新失败，请重试",
          icon: "none"
        })
      })
  },

  showIdentityGuide(message = "更多功能请先登录") {
    userStateService.showRegisterGuide({
      content: ""
    })
  },

  getCurrentGuestId() {
    if (this.isForceVisitorMode()) return ""

    const state = userStateService.getCachedUserState()
    return this.normalizeText(state.guestId || wx.getStorageSync("guest_id"))
  },

  getCurrentPublisherIdentity() {
    const subject = activeSubjectService.readActiveSubject()
    if (subject && subject.subjectId) {
      const subjectType = this.normalizeText(subject.subjectType)
      const publisherType = subjectType === "guest"
        ? "guest_id"
        : subjectType === "personal"
          ? "fc_id"
          : subjectType || "subject"
      return {
        id: this.normalizeText(subject.subjectId),
        type: publisherType,
        name: this.normalizeText(subject.subjectName)
      }
    }

    const fcId = this.getCurrentFcId()
    if (fcId) {
      return {
        id: fcId,
        type: "fc_id",
        name: this.getCurrentPublisherNickname()
      }
    }

    const guestId = this.getCurrentGuestId()
    if (guestId) {
      return {
        id: guestId,
        type: "guest_id",
        name: this.getCurrentPublisherNickname()
      }
    }

    return {
      id: "",
      type: "",
      name: ""
    }
  },

  ensurePublisherIdentity(message) {
    const identity = this.getCurrentPublisherIdentity()
    if (identity.id) return identity

    this.showIdentityGuide(message)
    return null
  },

  getTodayDateKey(date = new Date()) {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, "0")
    const day = String(date.getDate()).padStart(2, "0")

    return `${year}-${month}-${day}`
  },

  async getCloudDailyWishCount(identity, dateKey) {
    if (!wx.cloud || !identity.id) return null

    try {
      const db = wx.cloud.database()
      const result = await db.collection(BUBBLE_COLLECTION)
        .where({
          publisherId: identity.id,
          publishDateKey: dateKey
        })
        .count()

      return Number(result.total || 0)
    } catch (error) {
      console.error("fc_bubbles 每日发布次数读取失败：", error)
      return null
    }
  },

  async getDailyWishQuota() {
    const identity = this.getCurrentPublisherIdentity()
    const dateKey = this.getTodayDateKey()
    if (!identity.id) {
      return {
        identity,
        dateKey,
        usedCount: 0,
        allowed: false,
        needIdentity: true
      }
    }

    return {
      identity,
      dateKey,
      usedCount: 0,
      allowed: true
    }
  },

  buildHelpTagOptions(selectedIndex = this.data.selectedHelpTagIndex) {
    return HELP_TAGS.map((name, index) => ({
      id: `bubble_help_${index}`,
      name,
      activeClass: index === selectedIndex ? "help-tag--active" : ""
    }))
  },

  buildContentTypeOptions(selectedType = this.data.selectedContentType || "idea") {
    return CONTENT_TYPES.map((item) => Object.assign({}, item, {
      activeClass: item.key === selectedType ? "content-type--active" : ""
    }))
  },

  selectContentType(e) {
    const selectedContentType = this.normalizeContentType(e.currentTarget.dataset.type)
    const selectedContentTypeLabel = this.getContentTypeLabel(selectedContentType)
    const publishNavTitle = this.getPublishNavTitle(selectedContentType)

    wx.setNavigationBarTitle({
      title: publishNavTitle
    })

    this.setData({
      selectedContentType,
      selectedContentTypeLabel,
      publishNavTitle,
      isStickerType: this.isStickerContentType(selectedContentType),
      contentPlaceholder: this.getContentPlaceholder(selectedContentType),
      titlePlaceholder: this.getTitlePlaceholder(selectedContentType),
      coverPickerTitle: this.getCoverPickerTitle(selectedContentType),
      coverPickerTip: this.getCoverPickerTip(selectedContentType),
      contentTypes: this.buildContentTypeOptions(selectedContentType),
      contentFormFields: this.buildContentFormFields(selectedContentType),
      contentFormValues: {},
      title: "",
      coverImage: "",
      errorText: ""
    })
  },

  buildColorOptions(colors, selectedColor) {
    return (Array.isArray(colors) ? colors : []).map(color => ({
      color,
      activeClass: color === selectedColor ? "pixel-swatch--active" : ""
    }))
  },

  buildPinColorOptions(colors, selectedColor) {
    return (Array.isArray(colors) ? colors : []).map(color => ({
      color,
      activeClass: color === selectedColor ? "pin-swatch--active" : ""
    }))
  },

  getNoteTextColor(color) {
    const value = String(color || "").replace("#", "")
    if (value.length !== 6) return "#2E2E34"

    const red = parseInt(value.slice(0, 2), 16)
    const green = parseInt(value.slice(2, 4), 16)
    const blue = parseInt(value.slice(4, 6), 16)
    const brightness = (red * 299 + green * 587 + blue * 114) / 1000

    return brightness < 126 ? "#F6EEDD" : "#2E2E34"
  },

  formatCardContent(content) {
    return String(content || "")
      .replace(/\r\n/g, "\n")
  },

  getInputCharWeight(char) {
    if (!char) return 0
    return /^[\x00-\x7F]$/.test(char) ? 1 : 2
  },

  getWeightedContentLength(content) {
    return Array.from(String(content || "")).reduce((total, char) => {
      return total + this.getInputCharWeight(char)
    }, 0)
  },

  trimContentByWeightedLimit(content, limit = this.data.limit) {
    let total = 0
    const result = []

    Array.from(String(content || "")).some((char) => {
      const weight = this.getInputCharWeight(char)
      if (total + weight > limit) return true

      total += weight
      result.push(char)
      return false
    })

    return result.join("")
  },

  getGeneratedLineWeightLimit(content) {
    return Math.min(GENERATED_MAX_LINE_WEIGHT, GENERATED_BASE_LINE_WEIGHT)
  },

  splitLineByWeightedLimit(line, lineWeightLimit) {
    const chunks = []
    let currentText = ""
    let currentWeight = 0

    Array.from(String(line || "")).forEach((char) => {
      const weight = this.getInputCharWeight(char)
      if (currentText && currentWeight + weight > lineWeightLimit) {
        chunks.push(currentText)
        currentText = ""
        currentWeight = 0
      }

      currentText += char
      currentWeight += weight
    })

    if (currentText) chunks.push(currentText)
    return chunks
  },

  buildDisplayLines(content) {
    const normalizedContent = this.formatCardContent(content)
    const lineWeightLimit = this.getGeneratedLineWeightLimit(normalizedContent)
    const layout = GENERATED_LAYOUTS[lineWeightLimit] || GENERATED_LAYOUTS[GENERATED_MAX_LINE_WEIGHT]
    const displayLines = []

    normalizedContent.split("\n").forEach((line, physicalIndex) => {
      const chunks = this.splitLineByWeightedLimit(line, lineWeightLimit)

      if (!chunks.length) {
        displayLines.push({
          id: `line_${physicalIndex}_blank`,
          text: "　",
          fontSize: layout.fontSize,
          lineHeight: layout.lineHeight
        })
        return
      }

      chunks.forEach((text, index) => {
        displayLines.push({
          id: `line_${physicalIndex}_${index}`,
          text,
          fontSize: layout.fontSize,
          lineHeight: layout.lineHeight
        })
      })
    })

    return displayLines.slice(0, GENERATED_MAX_LINE_COUNT)
  },

  focusWishInput() {
    this.setData({
      inputActive: true,
      inputFocused: true
    })
  },

  onInputFocus() {
    this.setData({
      inputActive: true,
      inputFocused: true
    })
  },

  onInputBlur() {
    this.setData({
      inputActive: !!this.data.content,
      inputFocused: false
    })
    this.updateInputCardHeight(0)
  },

  onKeyboardHeightChange(e) {
    const height = e && e.detail ? Number(e.detail.height || 0) : 0
    this.updateInputCardHeight(height)
  },

  onInput(e) {
    const rawContent = String(e.detail.value || "")
    const content = this.trimContentByWeightedLimit(rawContent)

    this.setData({
      content,
      displayContent: this.formatCardContent(content),
      displayLines: this.buildDisplayLines(content),
      contentCount: this.getWeightedContentLength(content),
      errorText: ""
    })
  },

  onTitleInput(e) {
    this.setData({
      title: String(e.detail.value || "").slice(0, 40),
      errorText: ""
    })
  },

  onContentFieldInput(e) {
    const key = this.normalizeText(e.currentTarget.dataset.key)
    if (!key) return

    const value = String(e.detail.value || "").slice(0, 80)
    const contentFormValues = Object.assign({}, this.data.contentFormValues, {
      [key]: value
    })

    this.setData({
      contentFormValues,
      contentFormFields: this.buildContentFormFields(this.data.selectedContentType, contentFormValues),
      errorText: ""
    })
  },

  chooseCoverImage() {
    const onSuccess = (path) => {
      if (!path) return
      this.setData({
        coverImage: path,
        errorText: ""
      })
    }

    if (wx.chooseMedia) {
      wx.chooseMedia({
        count: 1,
        mediaType: ["image"],
        sourceType: ["album", "camera"],
        sizeType: ["compressed"],
        success: (res) => {
          const file = res && res.tempFiles && res.tempFiles[0]
          onSuccess(file && file.tempFilePath)
        }
      })
      return
    }

    wx.chooseImage({
      count: 1,
      sourceType: ["album", "camera"],
      sizeType: ["compressed"],
      success: (res) => {
        const path = res && res.tempFilePaths && res.tempFilePaths[0]
        onSuccess(path)
      }
    })
  },

  removeCoverImage() {
    this.setData({
      coverImage: ""
    })
  },

  goStyleStep() {
    const content = String(this.data.content || "").trim()
    if (!content) {
      this.setData({ errorText: "先写下你的内容。" })
      return
    }

    this.setData({
      publishStep: "style",
      inputActive: false,
      inputFocused: false,
      displayContent: this.formatCardContent(content),
      displayLines: this.buildDisplayLines(content),
      submitButtonText: "发布",
      errorText: ""
    })
  },

  handlePrimaryAction() {
    if (this.data.isStickerType && this.data.publishStep === "write") {
      this.goStyleStep()
      return
    }

    this.submitWish()
  },

  goBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 })
      return
    }

    wx.switchTab({
      url: "/pages/bubble/bubble"
    })
  },

  handleNavBack() {
    if (this.data.isStickerType && this.data.publishStep === "style") {
      this.setData({
        publishStep: "write",
        inputActive: true,
        inputFocused: false,
        errorText: "",
        isSubmitting: false,
        submitButtonClass: "primary-button",
        submitButtonText: "发布"
      })
      return
    }

    this.goBack()
  },

  onHelpSwitchChange(e) {
    const acceptMerchantHelp = !!e.detail.value
    this.setData({
      acceptMerchantHelp,
      selectedHelpTagIndex: acceptMerchantHelp ? this.data.selectedHelpTagIndex : -1,
      selectedHelpTagId: acceptMerchantHelp ? this.data.selectedHelpTagId : "",
      selectedHelpTagName: acceptMerchantHelp ? this.data.selectedHelpTagName : "",
      selectedHelpTagText: acceptMerchantHelp ? this.data.selectedHelpTagText : "请选择帮助标签",
      errorText: ""
    })
  },

  selectHelpTag(e) {
    const selectedHelpTagIndex = Number(e.currentTarget.dataset.index)
    const selected = this.data.helpTags[selectedHelpTagIndex] || {}

    this.setData({
      selectedHelpTagIndex,
      selectedHelpTagId: selected.id || "",
      selectedHelpTagName: selected.name || "",
      selectedHelpTagText: selected.name || "请选择帮助标签",
      helpTags: this.buildHelpTagOptions(selectedHelpTagIndex),
      errorText: ""
    })
  },

  selectCardColor(e) {
    const color = String(e.currentTarget.dataset.color || "")
    if (!color) return

    this.setData({
      cardColor: color,
      noteTextColor: this.getNoteTextColor(color),
      colorOptions: this.buildColorOptions(this.data.cardColors, color)
    })
  },

  selectPinColor(e) {
    const color = String(e.currentTarget.dataset.color || "")
    if (!color) return

    this.setData({
      pinColor: color,
      pinColorOptions: this.buildPinColorOptions(this.data.pinColors, color)
    })
  },

  async createCloudBubble(content, publishMeta = {}) {
    if (!wx.cloud || typeof wx.cloud.callFunction !== "function") {
      console.error("fc_bubbles 发布失败：云开发未初始化")
      return this.createDirectBubbleForTest(content, publishMeta)
    }

    try {
      const result = await wx.cloud.callFunction({
        name: "bubble_publish_service",
        data: Object.assign({
          content,
          displayContent: this.formatCardContent(content),
          displayLines: this.data.displayLines,
          display_lines: this.data.displayLines,
          colorKey: this.data.cardColor,
          color_key: this.data.cardColor,
          textColor: this.data.noteTextColor,
          text_color: this.data.noteTextColor,
          pinColor: this.data.pinColor,
          pin_color: this.data.pinColor,
          publisherId: publishMeta.publisherId || "",
          publisherIdType: publishMeta.publisherIdType || "",
          publishDateKey: publishMeta.publishDateKey || "",
          publisherNickname: this.getPublishPublisherNickname(),
          category: publishMeta.category || "idea",
          type: publishMeta.type || "sticker",
          bubbleType: publishMeta.bubbleType || "sticker"
        }, publishMeta.extraPayload || {})
      })
      const response = result && result.result ? result.result : null

      if (!response || response.ok !== true) {
        const message = response && response.message ? response.message : "云端发布失败，请稍后重试。"
        console.error("fc_bubbles 发布失败：", response || result)
        return this.createDirectBubbleForTest(content, publishMeta, message)
      }

      console.log("fc_bubbles 发布成功：", response)
      return response
    } catch (error) {
      console.error("fc_bubbles 发布失败：", error)
      return this.createDirectBubbleForTest(content, publishMeta)
    }
  },

  async createDirectBubbleForTest(content, publishMeta = {}, cloudErrorMessage = "") {
    if (!wx.cloud || typeof wx.cloud.database !== "function") {
      return {
        ok: false,
        message: cloudErrorMessage || "云端发布失败，请稍后重试。"
      }
    }

    try {
      const db = wx.cloud.database()
      const now = db.serverDate()
      const result = await db.collection(BUBBLE_COLLECTION).add({
        data: Object.assign({
          content,
          displayContent: this.formatCardContent(content),
          displayLines: this.data.displayLines,
          display_lines: this.data.displayLines,
          colorKey: this.data.cardColor,
          color_key: this.data.cardColor,
          textColor: this.data.noteTextColor,
          text_color: this.data.noteTextColor,
          pinColor: this.data.pinColor,
          pin_color: this.data.pinColor,
          publisherId: publishMeta.publisherId || "",
          publisherIdType: publishMeta.publisherIdType || "",
          publishDateKey: publishMeta.publishDateKey || this.getTodayDateKey(),
          publisherNickname: this.getPublishPublisherNickname(),
          category: publishMeta.category || "idea",
          type: publishMeta.type || "sticker",
          bubbleType: publishMeta.bubbleType || "sticker",
          powerCount: 0,
          viewCount: 0,
          status: "active",
          createdAt: now,
          updatedAt: now
        }, publishMeta.extraPayload || {})
      })

      console.warn("fc_bubbles 使用测试兜底直写发布成功：", result)
      return {
        ok: true,
        id: this.normalizeText(result._id || result.id),
        _id: this.normalizeText(result._id || result.id)
      }
    } catch (error) {
      console.error("fc_bubbles 测试兜底直写失败：", error)
      return {
        ok: false,
        message: cloudErrorMessage || "云端发布失败，请稍后重试。"
      }
    }
  },

  goBubbleHomeAfterSubmit(createdId) {
    const bubbleId = this.normalizeText(createdId)
    const onFail = () => {
      this.setData({
        isSubmitting: false,
        submitButtonClass: "primary-button",
        submitButtonText: "发布",
        errorText: "内容已发布，但跳转共创广场失败，请稍后再试。"
      })
    }

    try {
      wx.setStorageSync(JUST_PUBLISHED_KEY, {
        bubbleId,
        time: Date.now()
      })
    } catch (error) {
      console.warn("写入 Bubble 发布成功标记失败：", error)
    }

    wx.showToast({
      title: "发布成功",
      icon: "success"
    })

    wx.switchTab({
      url: "/pages/bubble/bubble",
      fail: onFail
    })
  },

  async submitWish() {
    if (this.data.isSubmitting) return
    triggerLightHaptic()

    const content = String(this.data.content || "").trim()
    const isStickerType = this.data.isStickerType

    if (!content) {
      this.setData({ errorText: isStickerType ? "先写下你的贴纸内容。" : "请填写具体内容。" })
      return
    }

    if (!isStickerType && !this.normalizeText(this.data.title)) {
      this.setData({ errorText: "请先填写标题。" })
      return
    }

    if (!isStickerType && !this.normalizeText(this.data.coverImage)) {
      this.setData({ errorText: "请先添加一张图片。" })
      return
    }

    if (this.data.acceptMerchantHelp && !this.data.selectedHelpTagId) {
      this.setData({ errorText: "请选择一个帮助标签。" })
      return
    }

    if (!this.ensurePublisherIdentity("更多功能请先登录")) return

    this.setData({
      isSubmitting: true,
      submitButtonClass: "primary-button button--disabled",
      submitButtonText: "收集中"
    })

    const quota = await this.getDailyWishQuota()
    if (quota.needIdentity || !quota.identity.id) {
      this.setData({
        isSubmitting: false,
      submitButtonClass: "primary-button",
      submitButtonText: "发布"
      })
      this.showIdentityGuide("更多功能请先登录")
      return
    }

    const publishTypeMeta = this.getPublishTypeMeta()
    const publishMeta = {
      publisherId: quota.identity.id,
      publisherIdType: quota.identity.type,
      publishDateKey: quota.dateKey,
      category: publishTypeMeta.category,
      type: publishTypeMeta.type,
      bubbleType: publishTypeMeta.bubbleType
    }

    if (!isStickerType && this.data.coverImage) {
      try {
        const uploadedCoverImage = await this.uploadCoverImageToCloud(this.data.coverImage, publishMeta)
        if (uploadedCoverImage && uploadedCoverImage !== this.data.coverImage) {
          this.setData({ coverImage: uploadedCoverImage })
        }
      } catch (error) {
        this.setData({
          isSubmitting: false,
          submitButtonClass: "primary-button",
          submitButtonText: "发布",
          errorText: this.normalizeText(error && error.message) || "图片上传失败，请稍后重试。"
        })
        return
      }
    }

    const cloudResult = await this.createCloudBubble(content, {
      publisherId: publishMeta.publisherId,
      publisherIdType: publishMeta.publisherIdType,
      publishDateKey: publishMeta.publishDateKey,
      category: publishMeta.category,
      type: publishMeta.type,
      bubbleType: publishMeta.bubbleType,
      extraPayload: isStickerType ? {} : this.getContentCardExtraPayload()
    })

    const createdId = this.normalizeText(cloudResult && (cloudResult._id || cloudResult.id))
    if (!createdId) {
      this.setData({
        isSubmitting: false,
        submitButtonClass: "primary-button",
        submitButtonText: "发布",
        errorText: this.normalizeText(cloudResult && cloudResult.message) || "云端发布失败，请稍后重试。"
      })
      return
    }

    this.goBubbleHomeAfterSubmit(createdId)
  }
})
