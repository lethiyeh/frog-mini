const activeSubjectService = require("../../../shared/services/active-subject-service")
const privateChatService = require("../../../shared/services/private-chat-service")

const ENTRY_STORAGE_KEY = "private_chat_entry_payload"
const REFRESH_INTERVAL_MS = 20000

function normalizeText(value) {
  return String(value || "").trim()
}

function toTimestamp(value) {
  if (!value) return 0
  if (typeof value === "number") return value
  if (typeof value.seconds === "number") return value.seconds * 1000
  if (typeof value._seconds === "number") return value._seconds * 1000
  if (typeof value.getTime === "function") return value.getTime()
  const parsed = new Date(value).getTime()
  return Number.isFinite(parsed) ? parsed : 0
}

function formatMessageTime(value) {
  const timestamp = toTimestamp(value)
  if (!timestamp) return "发送时间待同步"
  const date = new Date(timestamp)
  const now = new Date()
  const pad = number => String(number).padStart(2, "0")
  const time = `${pad(date.getHours())}:${pad(date.getMinutes())}`
  if (date.toDateString() === now.toDateString()) return time
  return `${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${time}`
}

Page({
  data: {
    loading: true,
    loadingOlder: false,
    refreshing: false,
    sending: false,
    conversationId: "",
    orderId: "",
    actor: null,
    target: null,
    targetAvatarText: "聊",
    context: null,
    messages: [],
    inputValue: "",
    scrollTarget: "",
    nextCursor: "",
    hasMore: false,
    loadError: ""
  },

  onLoad(options = {}) {
    this._routeOptions = options
    this.openConversation(options)
  },

  onShow() {
    if (this.data.conversationId && !this.data.loading) this.refreshMessages()
    this.startMessagePolling()
  },

  onHide() {
    this.stopMessagePolling()
  },

  onUnload() {
    this.stopMessagePolling()
  },

  getActor() {
    const subject = activeSubjectService.getActiveSubject()
    const subjectType = normalizeText(subject && subject.subjectType || "guest")
    if (subjectType === "store") {
      const entId = normalizeText(subject && (
        subject.entId || subject.ent_id || subject.merchantEntityId || subject.merchant_entity_id
      ))
      if (entId) {
        return {
          subjectType: "entity",
          subjectId: entId,
          subjectName: normalizeText(subject && subject.subjectName)
        }
      }
    }
    return {
      subjectType,
      subjectId: normalizeText(subject && subject.subjectId),
      subjectName: normalizeText(subject && subject.subjectName)
    }
  },

  readEntryPayload() {
    try {
      const payload = wx.getStorageSync(ENTRY_STORAGE_KEY)
      return payload && typeof payload === "object" ? payload : {}
    } catch (error) {
      return {}
    }
  },

  async openConversation(options = {}) {
    const actor = this.getActor()
    if (!actor.subjectId) {
      this.setData({ loading: false, loadError: "请先登录账号后再查看会话" })
      return
    }
    const orderId = normalizeText(options.orderId || options.order_id)
    const conversationId = normalizeText(options.conversationId || options.conversation_id)
    this.setData({ actor, orderId, loadError: "" })
    try {
      if (orderId) {
        const response = await privateChatService.openOrderConversation({ orderId, actor })
        this.applyConversationResponse(response)
      } else if (conversationId) {
        this.setData({ conversationId })
      } else {
        await this.openLegacyConversation(actor)
      }
      await this.loadMessages({ reset: true, showLoading: true })
      this.startMessagePolling()
    } catch (error) {
      this.setData({
        loading: false,
        loadError: error.message || "暂时无法打开会话"
      })
    }
  },

  async openLegacyConversation(actor) {
    const payload = this.readEntryPayload()
    const response = await privateChatService.openConversation({
      actor,
      targetEntId: payload.targetEntId,
      targetStoreId: payload.targetStoreId,
      targetMerchantId: payload.targetMerchantId,
      targetFcId: payload.targetFcId,
      targetName: payload.targetName,
      product: payload.product
    })
    this.applyConversationResponse(response)
    if (payload.product) {
      this.setData({
        context: {
          context_type: "product",
          title: normalizeText(payload.product.title) || "商品咨询",
          image: normalizeText(payload.product.image),
          subtitle: "商品咨询"
        }
      })
    }
  },

  applyConversationResponse(response = {}) {
    const target = response.target || null
    const conversation = response.conversation || {}
    this.setData({
      conversationId: normalizeText(response.conversationId || conversation._id),
      actor: response.actor || this.data.actor,
      target,
      targetAvatarText: normalizeText(target && target.subjectName || "聊").slice(0, 1),
      context: conversation.context_snapshot || this.data.context
    })
    this.updateNavigationTitle(target)
  },

  updateNavigationTitle(target) {
    const title = normalizeText(target && target.subjectName) || "订单聊天"
    wx.setNavigationBarTitle({ title })
  },

  normalizeMessage(item, actor) {
    const messageId = normalizeText(item.message_id || item._id)
    const legacyProductTitle = normalizeText(item.product && item.product.title)
    const content = normalizeText(item.content) || (legacyProductTitle ? `[商品] ${legacyProductTitle}` : "消息内容不可用")
    return Object.assign({}, item, {
      _id: messageId,
      messageId,
      content,
      clientMessageId: normalizeText(item.client_message_id || item.clientMessageId),
      isMine: item.sender_participant_key === actor.participantKey,
      deliveryStatus: item.deliveryStatus || "sent",
      timeText: formatMessageTime(item.created_at_ms || item.created_at)
    })
  },

  mergeLatestMessages(serverMessages) {
    const pending = (this.data.messages || []).filter(item =>
      item.deliveryStatus === "sending" || item.deliveryStatus === "failed"
    )
    const serverClientIds = {}
    serverMessages.forEach(item => {
      if (item.clientMessageId) serverClientIds[item.clientMessageId] = true
    })
    return serverMessages.concat(pending.filter(item => !serverClientIds[item.clientMessageId]))
  },

  async loadMessages(options = {}) {
    if (!this.data.conversationId || !this.data.actor) return
    const reset = options.reset !== false
    if (options.showLoading) this.setData({ loading: true, loadError: "" })
    try {
      const response = await privateChatService.listMessages({
        conversationId: this.data.conversationId,
        actor: this.data.actor,
        pageSize: 30,
        cursor: reset ? "" : this.data.nextCursor
      })
      const actor = response.actor || this.data.actor
      const normalized = (response.messages || []).map(item => this.normalizeMessage(item, actor))
      const conversation = response.conversation || {}
      const messages = reset
        ? this.mergeLatestMessages(normalized)
        : normalized.concat(this.data.messages || [])
      const target = this.data.target || getCounterpartFromConversation(conversation, actor.participantKey)
      const lastServerMessage = normalized.length ? normalized[normalized.length - 1] : null
      this.setData({
        loading: false,
        refreshing: false,
        loadingOlder: false,
        loadError: "",
        orderId: normalizeText(conversation.order_id) || this.data.orderId,
        actor,
        target,
        targetAvatarText: normalizeText(target && target.subjectName || target && target.subjectNameSnapshot || "聊").slice(0, 1),
        context: conversation.context_snapshot || this.data.context,
        messages,
        nextCursor: normalizeText(response.nextCursor),
        hasMore: !!response.hasMore,
        scrollTarget: reset && messages.length ? `message-${messages[messages.length - 1]._id}` : this.data.scrollTarget
      })
      this.updateNavigationTitle(target)
      if (reset) await this.markRead(lastServerMessage && lastServerMessage.messageId)
    } catch (error) {
      this.setData({
        loading: false,
        refreshing: false,
        loadingOlder: false,
        loadError: options.showLoading ? (error.message || "消息读取失败") : this.data.loadError
      })
    }
  },

  async markRead(lastReadMessageId) {
    if (!this.data.conversationId || !this.data.actor || !lastReadMessageId) return
    try {
      const response = await privateChatService.markConversationRead({
        conversationId: this.data.conversationId,
        actor: this.data.actor,
        lastReadMessageId
      })
      if (response && response.cleared === false) this.scheduleRefresh(800)
    } catch (error) {
      console.warn("标记会话已读失败：", error)
    }
  },

  async loadOlderMessages() {
    if (!this.data.hasMore || this.data.loadingOlder || !this.data.nextCursor) return
    this.setData({ loadingOlder: true })
    await this.loadMessages({ reset: false })
  },

  refreshMessages() {
    if (this.data.refreshing || this.data.loading || !this.data.conversationId) return
    this.setData({ refreshing: true })
    this.loadMessages({ reset: true })
  },

  retryOpenConversation() {
    if (this.data.loading) return
    this.setData({ loading: true, loadError: "" })
    this.openConversation(this._routeOptions || {})
  },

  startMessagePolling() {
    this.stopMessagePolling()
    if (!this.data.conversationId) return
    this._messageTimer = setInterval(() => this.refreshMessages(), REFRESH_INTERVAL_MS)
  },

  stopMessagePolling() {
    if (this._messageTimer) clearInterval(this._messageTimer)
    this._messageTimer = null
    if (this._refreshTimer) clearTimeout(this._refreshTimer)
    this._refreshTimer = null
  },

  scheduleRefresh(delay) {
    if (this._refreshTimer) clearTimeout(this._refreshTimer)
    this._refreshTimer = setTimeout(() => this.refreshMessages(), delay)
  },

  handleInput(e) {
    this.setData({ inputValue: String(e.detail.value || "").slice(0, 500) })
  },

  createClientMessageId() {
    return `${Date.now()}_${Math.random().toString(16).slice(2)}`
  },

  async sendTextMessage() {
    const content = normalizeText(this.data.inputValue)
    if (!content || this.data.sending || !this.data.conversationId) return
    const clientMessageId = this.createClientMessageId()
    const localMessage = {
      _id: `local-${clientMessageId}`,
      messageId: `local-${clientMessageId}`,
      clientMessageId,
      client_message_id: clientMessageId,
      content,
      message_type: "text",
      isMine: true,
      deliveryStatus: "sending",
      timeText: "发送中"
    }
    const messages = (this.data.messages || []).concat(localMessage)
    this.setData({
      inputValue: "",
      sending: true,
      messages,
      scrollTarget: `message-${localMessage._id}`
    })
    await this.submitLocalMessage(localMessage)
  },

  async submitLocalMessage(localMessage) {
    try {
      const response = await privateChatService.sendTextMessage({
        conversationId: this.data.conversationId,
        actor: this.data.actor,
        clientMessageId: localMessage.clientMessageId,
        content: localMessage.content
      })
      const sent = this.normalizeMessage(response.message || {}, this.data.actor)
      const messages = (this.data.messages || []).map(item =>
        item.clientMessageId === localMessage.clientMessageId ? sent : item
      )
      this.setData({ messages, sending: false, scrollTarget: `message-${sent._id}` })
    } catch (error) {
      const messages = (this.data.messages || []).map(item =>
        item.clientMessageId === localMessage.clientMessageId
          ? Object.assign({}, item, {
              deliveryStatus: "failed",
              timeText: "发送失败",
              errorText: error.message || "发送失败"
            })
          : item
      )
      this.setData({ messages, sending: false })
    }
  },

  retryMessage(e) {
    if (this.data.sending) return
    const clientMessageId = normalizeText(e.currentTarget.dataset.clientid)
    const localMessage = (this.data.messages || []).find(item =>
      item.clientMessageId === clientMessageId && item.deliveryStatus === "failed"
    )
    if (!localMessage) return
    const messages = (this.data.messages || []).map(item =>
      item.clientMessageId === clientMessageId
        ? Object.assign({}, item, { deliveryStatus: "sending", timeText: "发送中" })
        : item
    )
    this.setData({ messages, sending: true })
    this.submitLocalMessage(Object.assign({}, localMessage, { deliveryStatus: "sending" }))
  },

  openContext() {
    const context = this.data.context || {}
    const orderId = this.data.orderId || normalizeText(this._routeOptions && this._routeOptions.orderId)
    if (normalizeText(context.context_type) === "order" && orderId) {
      wx.navigateTo({ url: `/pkg/base/order_detail/order_detail?id=${encodeURIComponent(orderId)}` })
      return
    }
    const payload = this.readEntryPayload()
    const productId = normalizeText(payload.product && payload.product.id)
    if (productId) {
      wx.navigateTo({ url: `/pkgTreasure/pages/product/product?id=${encodeURIComponent(productId)}` })
    }
  }
})

function getCounterpartFromConversation(conversation, actorKey) {
  const participants = Array.isArray(conversation && conversation.participants)
    ? conversation.participants
    : []
  return participants.find(item => normalizeText(item && item.participantKey) !== actorKey) || null
}
