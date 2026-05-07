const BUBBLE_COLLECTION = "fc_bubbles"
const BLESS_LOG_COLLECTION = "fc_bubble_bless_logs"
const userStateService = require("../../../shared/services/user-state-service")
const CARD_LINE_CHAR_LIMIT = 9
const ROOT_FC_ID = "FC-000001"
const PIN_COLORS = [
  { color: "#58cc02", shadow: "rgba(88, 204, 2, 0.32)" },
  { color: "#ff595e", shadow: "rgba(255, 89, 94, 0.3)" },
  { color: "#ffd166", shadow: "rgba(255, 209, 102, 0.34)" },
  { color: "#4cc9f0", shadow: "rgba(76, 201, 240, 0.32)" },
  { color: "#c77dff", shadow: "rgba(199, 125, 255, 0.3)" },
  { color: "#2ec4b6", shadow: "rgba(46, 196, 182, 0.3)" },
  { color: "#ff9f1c", shadow: "rgba(255, 159, 28, 0.32)" }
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
  blessSubmitting: false,
  blessLogCollectionReady: true,

  data: {
    scopes: [
      { id: "all", name: "大家", className: "scope-option scope-option--active" },
      { id: "mine", name: "我的", className: "scope-option" }
    ],
    pageClass: "bubble-home",
    selectedScope: "all",
    isLoadingCards: true,
    hasLoadedCards: false,
    visibleCards: [],
    selectedCard: null,
    selectedCardId: "",
    activeWishIndex: 0,
    createdId: "",
    publishHintVisible: false,
    emptyTitle: "许愿池还很安静",
    emptyDesc: "贴出一张泡泡贴后，它会漂到这里。",
    errorText: ""
  },

  onLoad(options = {}) {
    const createdId = String(options.createdId || "")

    this.setData({
      createdId,
      publishHintVisible: !!createdId
    })
  },

  onShow() {
    userStateService.refreshUserState()
    this.refreshCards()
  },

  selectScope(e) {
    const selectedScope = String(e.currentTarget.dataset.scope || "all")

    this.setData({
      selectedScope,
      scopes: this.buildScopes(selectedScope),
      isLoadingCards: true,
      hasLoadedCards: false,
      visibleCards: [],
      selectedCard: null,
      selectedCardId: "",
      activeWishIndex: 0,
      pageClass: "bubble-home"
    })

    this.refreshCards(selectedScope)
  },

  buildScopes(selectedScope) {
    return [
      {
        id: "all",
        name: "大家",
        className: selectedScope === "all"
          ? "scope-option scope-option--active"
          : "scope-option"
      },
      {
        id: "mine",
        name: "我的",
        className: selectedScope === "mine"
          ? "scope-option scope-option--active"
          : "scope-option"
      }
    ]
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

  getCardDisplayContent(card = {}) {
    const displayContent = String(
      card.displayContent ||
      card.display_content ||
      card.cardDisplayContent ||
      ""
    )

    return displayContent || this.formatCardContent(card.content)
  },

  getNoteTextColor(color) {
    const value = String(color || "").replace("#", "")
    if (value.length !== 6) return "#111111"

    const red = parseInt(value.slice(0, 2), 16)
    const green = parseInt(value.slice(2, 4), 16)
    const blue = parseInt(value.slice(4, 6), 16)
    const brightness = (red * 299 + green * 587 + blue * 114) / 1000

    return brightness < 126 ? "#ffffff" : "#111111"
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

  normalizeDocId(value) {
    return this.normalizeText(value).replace(/[^A-Za-z0-9_-]/g, "_")
  },

  getBlessLogId(bubbleId, userId) {
    return `bless_${this.normalizeDocId(userId)}_${this.normalizeDocId(bubbleId)}`.slice(0, 128)
  },

  isBlessLogCollectionMissing(error) {
    const errCode = Number(error && (error.errCode || error.errcode))
    const message = String(
      (error && (error.errMsg || error.message)) ||
      error ||
      ""
    )

    return errCode === -502005 ||
      /DATABASE_COLLECTION_NOT_EXIST|collection not exists|Db or Table not exist|ResourceNotFound/i.test(message)
  },

  isDuplicateBlessLog(error) {
    const message = String(
      (error && (error.errMsg || error.message)) ||
      error ||
      ""
    )

    return /duplicate|E11000|already exists|already exist|document.*exist/i.test(message)
  },

  async ensureBlessLogCollection(db) {
    if (!db || typeof db.createCollection !== "function") {
      this.blessLogCollectionReady = false
      return false
    }

    try {
      await db.createCollection(BLESS_LOG_COLLECTION)
      console.log("fc_bubble_bless_logs 集合创建成功")
      this.blessLogCollectionReady = true
      return true
    } catch (error) {
      if (this.isDuplicateBlessLog(error)) {
        console.log("fc_bubble_bless_logs 集合已存在")
        this.blessLogCollectionReady = true
        return true
      }

      this.blessLogCollectionReady = false
      return false
    }
  },

  getCurrentBlessIdentity() {
    const state = userStateService.getCachedUserState()
    const fcId = this.normalizeText(state.fcId || wx.getStorageSync("fc_id"))
    const verified = !!state.verified
    const userId = verified ? fcId : ""

    return {
      fcId,
      verified,
      userId
    }
  },

  getCardPublisherNickname(card = {}) {
    const nickname = String(
      card.publisherNickname ||
      card.publisher_nickname ||
      card.nickname ||
      ""
    ).trim()

    if (nickname) return nickname
    if (card.createdBy === "mock_current_user") return this.getCurrentPublisherNickname()
    return String(card.createdBy || "匿名").trim() || "匿名"
  },

  getCardPublisherFcId(card = {}) {
    const publisherId = this.normalizeText(
      card.publisherId ||
      card.publisher_id ||
      card.publisherFcId ||
      card.publisher_fc_id ||
      card.userFcId ||
      card.user_fc_id ||
      card.fcId ||
      card.fc_id ||
      ""
    )
    const publisherIdType = this.normalizeText(
      card.publisherIdType ||
      card.publisher_id_type ||
      ""
    )

    if (publisherId && (!publisherIdType || publisherIdType === "fc_id" || /^FC-\d+/i.test(publisherId))) {
      return publisherId
    }

    const createdBy = this.normalizeText(card.createdBy)
    const mockMap = {
      mock_user_001: "FC-000002",
      mock_user_002: "FC-000003",
      mock_user_003: "FC-000004"
    }

    if (mockMap[createdBy]) return mockMap[createdBy]
    if (createdBy === "mock_current_user") {
      return this.normalizeText(wx.getStorageSync("fc_id")) || ROOT_FC_ID
    }

    return this.getRootPublisherFallbackFcId(card)
  },

  getCurrentRootFallbackFcId() {
    return ROOT_FC_ID
  },

  getRootPublisherFallbackFcId(card = {}) {
    const nickname = this.getCardPublisherNickname(card)
    const currentNickname = this.getCurrentPublisherNickname()
    const rootNicknames = [
      currentNickname,
      this.normalizeText(wx.getStorageSync("fc_profile_nickname")),
      this.normalizeText(wx.getStorageSync("fc_nickname")),
      "大叔",
      "根节点",
      "创始节点"
    ].filter(Boolean)

    if (rootNicknames.includes(nickname)) {
      return this.getCurrentRootFallbackFcId()
    }

    return ""
  },

  getCardPowerText(card = {}) {
    return `${this.getCardPowerCount(card)} 念力`
  },

  getCardPowerCount(card = {}) {
    const rawPower = card.powerCount ?? card.power_count ?? card.power ?? 0
    const powerCount = Number(rawPower)
    return Number.isFinite(powerCount) ? Math.max(0, Math.floor(powerCount)) : 0
  },

  getCardPinTheme(card = {}) {
    const seed = String(card.id || card.content || "")
    const hash = Array.from(seed).reduce((total, char) => total + char.charCodeAt(0), 0)
    return PIN_COLORS[hash % PIN_COLORS.length]
  },

  async fetchCloudCards() {
    if (!wx.cloud) {
      console.error("fc_bubbles 读取失败：云开发未初始化")
      return []
    }

    try {
      const db = wx.cloud.database()
      const result = await db.collection(BUBBLE_COLLECTION)
        .where({ status: "active" })
        .orderBy("createdAt", "desc")
        .get()
      const records = Array.isArray(result.data) ? result.data : []

      console.log("fc_bubbles 读取成功：", result)
      return records.map(record => ({
        id: String(record._id || record.id || ""),
        content: String(record.content || ""),
        displayContent: this.getCardDisplayContent(record),
        cardColor: String(record.colorKey || record.cardColor || "#ffffff"),
        textColor: String(record.textColor || ""),
        publisherId: String(
          record.publisherId ||
          record.publisher_id ||
          record.publisherFcId ||
          record.publisher_fc_id ||
          record.userFcId ||
          record.user_fc_id ||
          record.fcId ||
          record.fc_id ||
          ""
        ),
        publisherIdType: String(record.publisherIdType || record.publisher_id_type || ""),
        publisherNickname: String(record.publisherNickname || ""),
        powerCount: Number(record.powerCount || 0),
        status: String(record.status || "active"),
        acceptMerchantHelp: false,
        helpTagId: "",
        helpTagName: ""
      }))
    } catch (error) {
      console.error("fc_bubbles 读取失败：", error)
      return []
    }
  },

  isCloudCard(card = {}) {
    return /^wish_/.test(String(card.id || "")) === false
  },

  filterCardsByScope(cards = [], scope = "all") {
    if (scope !== "mine") return cards

    const fcId = this.normalizeText(wx.getStorageSync("fc_id"))
    if (!fcId) return []

    return cards.filter(card => this.normalizeText(card.publisherId) === fcId)
  },

  async fetchBlessedBubbleIdMap(cards = []) {
    const cloudCards = cards.filter(card => this.isCloudCard(card))
    const bubbleIds = cloudCards
      .map(card => String(card.id || ""))
      .filter(Boolean)

    if (!bubbleIds.length || !wx.cloud) return {}

    const { userId, verified } = this.getCurrentBlessIdentity()
    if (!verified || !userId) return {}

    if (!this.blessLogCollectionReady) {
      return {}
    }

    try {
      const db = wx.cloud.database()
      const _ = db.command
      const result = await db.collection(BLESS_LOG_COLLECTION)
        .where({
          bubbleId: _.in(bubbleIds),
          userId
        })
        .get()
      const records = Array.isArray(result.data) ? result.data : []

      console.log("fc_bubble_bless_logs 读取成功：", result)
      this.blessLogCollectionReady = true
      return records.reduce((map, record) => {
        const bubbleId = String(record.bubbleId || "")
        if (bubbleId) map[bubbleId] = true
        return map
      }, {})
    } catch (error) {
      if (this.isBlessLogCollectionMissing(error)) {
        const db = wx.cloud.database()
        await this.ensureBlessLogCollection(db)
        return {}
      }

      console.error("fc_bubble_bless_logs 读取失败：", error)
      return {}
    }
  },

  async refreshCards(scope = this.data.selectedScope) {
    this.setData({
      isLoadingCards: true,
      hasLoadedCards: false,
      errorText: ""
    })

    try {
      const cloudCards = await this.fetchCloudCards()
      const sourceCards = this.filterCardsByScope(cloudCards, scope)
      const blessedBubbleIdMap = await this.fetchBlessedBubbleIdMap(sourceCards)

      const visibleCards = sourceCards
        .map((card, index) => this.decorateCard(Object.assign({}, card, {
          indexMod: index % 6
        }), blessedBubbleIdMap))

      const selectedCard = this.data.selectedCardId
        ? visibleCards.find(card => card.id === this.data.selectedCardId) || null
        : null
      const activeWishIndex = selectedCard
        ? Math.max(0, visibleCards.findIndex(card => card.id === selectedCard.id))
        : 0

      this.setData({
        visibleCards,
        selectedCard,
        activeWishIndex,
        isLoadingCards: false,
        hasLoadedCards: true,
        errorText: "",
        emptyTitle: scope === "mine" ? "你还没有贴出泡泡" : "许愿池还很安静",
        emptyDesc: scope === "mine"
          ? "写一张泡泡贴后，会先出现在这里。"
          : "贴出一张泡泡贴后，它会漂到这里。"
      })
    } catch (error) {
      this.setData({
        visibleCards: [],
        selectedCard: null,
        activeWishIndex: 0,
        isLoadingCards: false,
        hasLoadedCards: true,
        errorText: "许愿池暂时读取失败，请稍后再试。",
        emptyTitle: "许愿池暂时不可用",
        emptyDesc: "请检查云数据库 fc_bubbles 和网络状态。"
      })
    }
  },

  decorateCard(card, blessedBubbleIdMap = {}) {
    const isNew = !!this.data.createdId && card.id === this.data.createdId
    const hasPowered = !!blessedBubbleIdMap[String(card.id || "")]
    const pinTheme = this.getCardPinTheme(card)

    return Object.assign({}, card, {
      indexMod: Number(card.indexMod || 0),
      noteClass: isNew ? "pool-note--new" : "",
      displayContent: this.getCardDisplayContent(card),
      publisherNickname: this.getCardPublisherNickname(card),
      publisherFcId: this.getCardPublisherFcId(card),
      powerText: this.getCardPowerText(card),
      powerCountText: String(this.getCardPowerCount(card)),
      textColor: card.textColor || this.getNoteTextColor(card.cardColor),
      pinColor: pinTheme.color,
      pinShadowColor: pinTheme.shadow,
      isNew,
      hasPowered
    })
  },

  retryLoad() {
    this.refreshCards()
  },

  goPublish() {
    triggerLightHaptic()
    wx.navigateTo({
      url: "/pkgBubble/pages/bubble_publish/bubble_publish"
    })
  },

  openBubble(e) {
    const id = String(e.currentTarget.dataset.id || "")
    const fallbackIndex = Number(e.currentTarget.dataset.index)
    const index = this.data.visibleCards.findIndex(item => item.id === id)
    const activeWishIndex = index >= 0
      ? index
      : Number.isFinite(fallbackIndex)
        ? fallbackIndex
        : 0

    this.openWishViewerAt(activeWishIndex)
  },

  openWishViewerAt(index = 0) {
    const visibleCards = this.data.visibleCards || []
    if (!visibleCards.length) {
      wx.showToast({
        title: "还没有可以漂流的愿望",
        icon: "none"
      })
      return
    }

    const safeIndex = Math.min(Math.max(Number(index) || 0, 0), visibleCards.length - 1)
    const selectedCard = visibleCards[safeIndex]
    if (!selectedCard) return

    this.setData({
      selectedCard,
      selectedCardId: selectedCard.id,
      activeWishIndex: safeIndex,
      pageClass: "bubble-home bubble-home--dimmed"
    })
  },

  closeBubble() {
    this.setData({
      selectedCard: null,
      selectedCardId: "",
      activeWishIndex: 0,
      pageClass: "bubble-home"
    })
  },

  handleWishViewerChange(e) {
    const activeWishIndex = Number(e.detail && e.detail.current) || 0
    const selectedCard = this.data.visibleCards[activeWishIndex] || null

    if (!selectedCard) return

    this.setData({
      activeWishIndex,
      selectedCard,
      selectedCardId: selectedCard.id
    })
  },

  handleRandomDrift() {
    const visibleCards = this.data.visibleCards || []

    if (!visibleCards.length) {
      wx.showToast({
        title: "还没有可以漂流的愿望",
        icon: "none"
      })
      return
    }

    triggerLightHaptic()
    const randomIndex = Math.floor(Math.random() * visibleCards.length)
    this.openWishViewerAt(randomIndex)
  },

  stopTap() {},

  openPublisherProfile(e) {
    const publisherFcId = this.normalizeText(
      e.currentTarget.dataset.publisherFcId ||
      e.currentTarget.dataset.targetFcId
    )
    if (!publisherFcId) {
      wx.showToast({
        title: "主页整理中",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: `/pkg/base/hunter_center/hunter_center?targetFcId=${encodeURIComponent(publisherFcId)}`
    })
  },

  updatePowerLocally(cardId, powerCount) {
    const visibleCards = this.data.visibleCards.map(card => {
      if (String(card.id || "") !== String(cardId || "")) return card

      return Object.assign({}, card, {
        powerCount,
        powerText: this.getCardPowerText({ powerCount }),
        powerCountText: String(this.getCardPowerCount({ powerCount })),
        hasPowered: true
      })
    })
    const selectedCard = this.data.selectedCard && String(this.data.selectedCard.id || "") === String(cardId || "")
      ? Object.assign({}, this.data.selectedCard, {
        powerCount,
        powerText: this.getCardPowerText({ powerCount }),
        powerCountText: String(this.getCardPowerCount({ powerCount })),
        hasPowered: true
      })
      : this.data.selectedCard

    this.setData({
      visibleCards,
      selectedCard
    })
  },

  async injectPower() {
    const selectedCard = this.data.selectedCard
    if (!selectedCard) return
    triggerLightHaptic()

    const identity = this.getCurrentBlessIdentity()
    if (!identity.verified || !identity.userId) {
      wx.showToast({
        title: "实名后才能加念力",
        icon: "none"
      })
      return
    }

    if (!wx.cloud) {
      console.error("fc_bubbles 念力更新失败：云开发未初始化")
      return
    }

    const cardId = String(selectedCard.id || "")
    const { fcId, userId } = identity
    if (!userId) {
      console.error("fc_bubble_bless_logs 写入失败：缺少当前用户")
      return
    }

    if (this.blessSubmitting) return

    if (selectedCard.hasPowered) {
      console.log("fc_bubble_bless_logs 已存在：", { bubbleId: cardId, userId })
      wx.showToast({
        title: "已经祈福过",
        icon: "none"
      })
      return
    }

    const nextPowerCount = Number(selectedCard.powerCount || 0) + 1

    this.blessSubmitting = true
    try {
      const db = wx.cloud.database()
      const _ = db.command
      const blessLogId = this.getBlessLogId(cardId, userId)
      let existingLog = { data: [] }

        if (this.blessLogCollectionReady) {
          try {
            existingLog = await db.collection(BLESS_LOG_COLLECTION)
              .where({
                bubbleId: cardId,
                userId
              })
              .limit(1)
              .get()
          } catch (error) {
            if (!this.isBlessLogCollectionMissing(error)) throw error

            const created = await this.ensureBlessLogCollection(db)
            if (created) {
              existingLog = await db.collection(BLESS_LOG_COLLECTION)
                .where({
                  bubbleId: cardId,
                  userId
                })
                .limit(1)
                .get()
            }
          }
        }
        const existingRecords = Array.isArray(existingLog.data) ? existingLog.data : []

        if (existingRecords.length) {
          console.log("fc_bubble_bless_logs 已存在：", existingLog)
          wx.showToast({
            title: "已经祈福过",
            icon: "none"
          })
          this.updatePowerLocally(cardId, Number(selectedCard.powerCount || 0))
          return
        }

        let logResult = null
        if (this.blessLogCollectionReady) {
          try {
            logResult = await db.collection(BLESS_LOG_COLLECTION).add({
              data: {
                _id: blessLogId,
                bubbleId: cardId,
                userId,
                fcId,
                createdAt: db.serverDate()
              }
            })
          } catch (error) {
            if (this.isBlessLogCollectionMissing(error)) {
              const created = await this.ensureBlessLogCollection(db)
              if (created) {
                logResult = await db.collection(BLESS_LOG_COLLECTION).add({
                  data: {
                    _id: blessLogId,
                    bubbleId: cardId,
                    userId,
                    fcId,
                    createdAt: db.serverDate()
                  }
                })
              }
            } else if (!this.isDuplicateBlessLog(error)) {
              throw error
            } else {
              console.log("fc_bubble_bless_logs 已存在：", { bubbleId: cardId, userId })
              wx.showToast({
                title: "已经祈福过",
                icon: "none"
              })
              this.updatePowerLocally(cardId, Number(selectedCard.powerCount || 0))
              return
            }
          }
        }

        if (logResult) {
          console.log("fc_bubble_bless_logs 写入成功：", logResult)
        }

        const result = await db.collection(BUBBLE_COLLECTION).doc(cardId).update({
          data: {
            powerCount: _.inc(1),
            updatedAt: db.serverDate()
          }
        })

        console.log("fc_bubbles 念力更新成功：", result)
        this.updatePowerLocally(cardId, nextPowerCount)
      } catch (error) {
        console.error("fc_bubbles 念力更新失败：", error)
      } finally {
        this.blessSubmitting = false
      }
      return
  }
})
