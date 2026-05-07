const BUBBLE_COLLECTION = "fc_bubbles"
const DAILY_WISH_LIMIT = 3
const ROOT_FC_ID = "FC-000001"

const CRAYON_COLORS = [
  "#F7D7DA",
  "#F6EEDD",
  "#C9E38A",
  "#AFCF6D",
  "#CFE7F7",
  "#8FC9F0",
  "#D8C8EA",
  "#D9DFE5",
  "#F8C9A8",
  "#F3D36B",
  "#A8D5C2",
  "#E7E0D6",
  "#E95A4F",
  "#E9A23B",
  "#D7B53A",
  "#1FAD83",
  "#3E82D8",
  "#E978A7",
  "#6E5AA6",
  "#3F8F6B",
  "#243A5A",
  "#2E2E34",
  "#7B5341",
  "#6E3442"
]

const HELP_TAGS = ["好吃的", "好玩的", "好用的", "好看的", "好帮手"]
const CARD_LINE_CHAR_LIMIT = 9

const BLOCK_RULES = [
  {
    reason: "sale",
    message: "这里不收卖货内容，请改成你想实现的愿望。",
    pattern: /(出售|转让|现货|批发|低价卖|甩卖|清仓|包邮|接单|代购|开团|团购|拿货|供货|上新|本店有|我这里有)/
  },
  {
    reason: "ad",
    message: "这里不收广告或推广，请只写一句愿望。",
    pattern: /(优惠|促销|活动价|限时|福利|爆款|招商|加盟|推广|广告|品牌合作|课程报名|欢迎购买)/
  },
  {
    reason: "traffic",
    message: "这里不能引导用户去外部平台、群聊、直播间或私域渠道。",
    pattern: /(扫码|进群|加群|私域|主页|直播间|小店|橱窗|公众号|外链|复制链接)/
  },
  {
    reason: "contact",
    message: "泡泡贴不能包含联系方式或私聊引导，请删除后再贴出去。",
    pattern: /(微信|vx|v信|加我|私聊|电话|手机号|QQ|邮箱|联系我|私信我|1[3-9]\d{9})/i
  }
]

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
  transitionTimer: null,

  data: {
    helpTags: [],
    cardColors: [],
    colorOptions: [],
    selectedHelpTagIndex: -1,
    selectedHelpTagId: "",
    selectedHelpTagName: "",
    selectedHelpTagText: "请选择帮助标签",
    content: "",
    displayContent: "",
    inputActive: false,
    inputFocused: false,
    publisherNickname: "",
    contentCount: 0,
    limit: 54,
    acceptMerchantHelp: false,
    cardColor: "#F7D7DA",
    noteTextColor: "#2E2E34",
    showWriteStep: true,
    showFinishStep: false,
    transitionVisible: false,
    submitButtonClass: "primary-button",
    submitButtonText: "贴出去",
    errorText: "",
    isSubmitting: false
  },

  onLoad() {
    const helpTags = this.buildHelpTagOptions()
    const cardColors = CRAYON_COLORS
    const defaultColor = cardColors[0]
    const publisherNickname = this.getCurrentPublisherNickname()

    this.setData({
      helpTags,
      cardColors,
      colorOptions: this.buildColorOptions(cardColors, defaultColor),
      cardColor: defaultColor,
      noteTextColor: this.getNoteTextColor(defaultColor),
      publisherNickname
    })
  },

  getCurrentPublisherNickname() {
    try {
      return String(wx.getStorageSync("fc_nickname") || "").trim() || "我"
    } catch (error) {
      return "我"
    }
  },

  normalizeText(value) {
    return String(value || "").trim()
  },

  getTodayDateKey(date = new Date()) {
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, "0")
    const day = String(date.getDate()).padStart(2, "0")

    return `${year}-${month}-${day}`
  },

  getCurrentPublisherIdentity() {
    const app = typeof getApp === "function" ? getApp() : null
    const fcId = this.normalizeText(wx.getStorageSync("fc_id"))
    const userType = this.normalizeText(wx.getStorageSync("user_type"))
    const isRoot = wx.getStorageSync("is_root") === true || userType === "founder"
    const localOpenid = this.normalizeText(
      wx.getStorageSync("fc_openid") ||
      wx.getStorageSync("openid")
    )
    const appOpenid = this.normalizeText(app && app.globalData && app.globalData.openid)
    const openid = localOpenid || appOpenid

    if (fcId) {
      return {
        id: fcId,
        type: "fc_id"
      }
    }

    if (isRoot) {
      return {
        id: ROOT_FC_ID,
        type: "fc_id"
      }
    }

    if (openid) {
      return {
        id: openid,
        type: "openid"
      }
    }

    return {
      id: "",
      type: ""
    }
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
    const cloudCount = await this.getCloudDailyWishCount(identity, dateKey)
    const usedCount = Number.isFinite(cloudCount) ? cloudCount : DAILY_WISH_LIMIT

    return {
      identity,
      dateKey,
      usedCount,
      allowed: usedCount < DAILY_WISH_LIMIT
    }
  },

  buildHelpTagOptions(selectedIndex = this.data.selectedHelpTagIndex) {
    return HELP_TAGS.map((name, index) => ({
      id: `bubble_help_${index}`,
      name,
      activeClass: index === selectedIndex ? "help-tag--active" : ""
    }))
  },

  onUnload() {
    if (this.transitionTimer) {
      clearTimeout(this.transitionTimer)
      this.transitionTimer = null
    }
  },

  buildColorOptions(colors, selectedColor) {
    return (Array.isArray(colors) ? colors : []).map(color => ({
      color,
      activeClass: color === selectedColor ? "pixel-swatch--active" : ""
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
    return Array.from(String(content || "").replace(/\r?\n/g, ""))
      .reduce((lines, char, index) => {
        const lineIndex = Math.floor(index / CARD_LINE_CHAR_LIMIT)
        lines[lineIndex] = `${lines[lineIndex] || ""}${char}`
        return lines
      }, [])
      .join("\n")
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
  },

  onInput(e) {
    const content = String(e.detail.value || "")

    this.setData({
      content,
      displayContent: this.formatCardContent(content),
      contentCount: Array.from(content).length,
      errorText: ""
    })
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
    if (this.data.showFinishStep) {
      this.backToWrite()
      return
    }

    this.goBack()
  },

  checkBlocked(content) {
    return BLOCK_RULES.find(rule => rule.pattern.test(content)) || null
  },

  goNextStep() {
    triggerLightHaptic()
    const content = String(this.data.content || "").trim()

    if (!content) {
      this.setData({ errorText: "先写下你的愿望。" })
      return
    }

    const blocked = this.checkBlocked(content)
    if (blocked) {
      this.setData({ errorText: blocked.message })
      return
    }

    this.setData({
      errorText: "",
      transitionVisible: true
    })

    this.transitionTimer = setTimeout(() => {
      this.transitionTimer = null
      this.setData({
        transitionVisible: false,
        showWriteStep: false,
        showFinishStep: true
      })
    }, 680)
  },

  backToWrite() {
    this.setData({
      showWriteStep: true,
      showFinishStep: false,
      transitionVisible: false,
      contentCount: Array.from(String(this.data.content || "")).length,
      inputActive: !!this.data.content,
      inputFocused: false,
      errorText: "",
      isSubmitting: false,
      submitButtonClass: "primary-button",
      submitButtonText: "贴出去"
    })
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

  async createCloudBubble(content, publishMeta = {}) {
    if (!wx.cloud) {
      console.error("fc_bubbles 写入失败：云开发未初始化")
      return null
    }

    try {
      const db = wx.cloud.database()
      const now = db.serverDate()
      const payload = {
        content,
        colorKey: this.data.cardColor,
        textColor: this.data.noteTextColor,
        publisherId: publishMeta.publisherId || "",
        publisherIdType: publishMeta.publisherIdType || "",
        publishDateKey: publishMeta.publishDateKey || "",
        publisherNickname: this.data.publisherNickname || this.getCurrentPublisherNickname(),
        powerCount: 0,
        status: "active",
        createdAt: now,
        updatedAt: now
      }
      const result = await db.collection(BUBBLE_COLLECTION).add({
        data: payload
      })

      console.log("fc_bubbles 写入成功：", result)
      return result
    } catch (error) {
      console.error("fc_bubbles 写入失败：", error)
      return null
    }
  },

  goBubbleHomeAfterSubmit(createdId) {
    const safeCreatedId = encodeURIComponent(String(createdId || ""))
    const url = `/pkgBubble/pages/bubble_home/bubble_home?createdId=${safeCreatedId}`
    const onFail = () => {
      this.setData({
        isSubmitting: false,
        submitButtonClass: "primary-button",
        submitButtonText: "贴出去",
        errorText: "泡泡贴已生成，但跳转许愿池失败，请稍后再试。"
      })
    }

    wx.redirectTo({
      url,
      fail: () => {
        wx.navigateTo({
          url,
          fail: () => {
            wx.reLaunch({
              url,
              fail: onFail
            })
          }
        })
      }
    })
  },

  async submitWish() {
    if (this.data.isSubmitting) return
    triggerLightHaptic()

    const content = String(this.data.content || "").trim()

    if (!content) {
      this.backToWrite()
      return
    }

    const blocked = this.checkBlocked(content)
    if (blocked) {
      this.setData({ errorText: blocked.message })
      return
    }

    if (this.data.acceptMerchantHelp && !this.data.selectedHelpTagId) {
      this.setData({ errorText: "请选择一个帮助标签。" })
      return
    }

    this.setData({
      isSubmitting: true,
      submitButtonClass: "primary-button button--disabled",
      submitButtonText: "收集中"
    })

    const quota = await this.getDailyWishQuota()
    if (!quota.allowed) {
      this.setData({
        isSubmitting: false,
        submitButtonClass: "primary-button",
        submitButtonText: "贴出去",
        errorText: "你今天已经写满 3 个愿望，明天 0 点后再来。"
      })
      return
    }

    if (!quota.identity.id) {
      this.setData({
        isSubmitting: false,
        submitButtonClass: "primary-button",
        submitButtonText: "贴出去",
        errorText: "请先完成登录或实名后再发布。"
      })
      return
    }

    const cloudResult = await this.createCloudBubble(content, {
      publisherId: quota.identity.id,
      publisherIdType: quota.identity.type,
      publishDateKey: quota.dateKey
    })

    const createdId = this.normalizeText(cloudResult && (cloudResult._id || cloudResult.id))
    if (!createdId) {
      this.setData({
        isSubmitting: false,
        submitButtonClass: "primary-button",
        submitButtonText: "贴出去",
        errorText: "云端发布失败，请稍后重试。"
      })
      return
    }

    this.goBubbleHomeAfterSubmit(createdId)
  }
})
