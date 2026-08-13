const activeSubjectService = require("../../../shared/services/active-subject-service")
const privateChatService = require("../../../shared/services/private-chat-service")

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

function formatConversationTime(value) {
  const timestamp = toTimestamp(value)
  if (!timestamp) return "暂无消息"
  const date = new Date(timestamp)
  const now = new Date()
  const pad = number => String(number).padStart(2, "0")
  if (date.toDateString() === now.toDateString()) {
    return `${pad(date.getHours())}:${pad(date.getMinutes())}`
  }
  if (date.getFullYear() === now.getFullYear()) {
    return `${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
  }
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`
}

Page({
  data: {
    loading: true,
    loadingMore: false,
    refreshing: false,
    actor: null,
    conversations: [],
    nextCursor: "",
    hasMore: false,
    loadError: ""
  },

  onLoad() {
    const actor = this.getActor()
    this.setData({ actor })
    this.loadConversations({ reset: true })
  },

  onShow() {
    if (this._hasLoaded) this.refreshConversations()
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

  normalizeConversation(item) {
    const context = item.context && typeof item.context === "object" ? item.context : {}
    const unreadCount = Math.max(0, Number(item.unreadCount) || 0)
    return Object.assign({}, item, {
      counterpartName: normalizeText(item.counterpartName) || "对话对象",
      counterpartAvatarText: normalizeText(item.counterpartName || "聊").slice(0, 1),
      counterpartAvatar: normalizeText(item.counterpartAvatar),
      contextTitle: normalizeText(context.title) || "商品订单",
      contextSubtitle: normalizeText(context.subtitle) || (item.orderNo ? `订单 ${String(item.orderNo).slice(-10)}` : "订单会话"),
      lastMessageText: normalizeText(item.lastMessageText) || "还没有消息，点击开始沟通",
      timeText: formatConversationTime(item.lastMessageAtMs || item.lastMessageAt),
      unreadCount,
      unreadText: unreadCount > 99 ? "99+" : String(unreadCount)
    })
  },

  mergeConversations(nextItems, reset) {
    if (reset) return nextItems
    const map = {}
    ;(this.data.conversations || []).concat(nextItems).forEach(item => {
      if (item.conversationId) map[item.conversationId] = item
    })
    return Object.keys(map).map(key => map[key])
  },

  async loadConversations(options = {}) {
    const reset = options.reset !== false
    const actor = reset ? this.getActor() : this.data.actor
    if (!actor.subjectId) {
      this.setData({
        loading: false,
        loadingMore: false,
        refreshing: false,
        loadError: "请先登录账号后再查看订单消息"
      })
      return
    }
    if (reset) {
      this.setData({ actor, loadError: "" })
    } else if (this.data.loadingMore || !this.data.hasMore || !this.data.nextCursor) {
      return
    }
    try {
      const response = await privateChatService.listConversations({
        actor,
        pageSize: 20,
        cursor: reset ? "" : this.data.nextCursor
      })
      const nextItems = (response.conversations || []).map(item => this.normalizeConversation(item))
      this.setData({
        loading: false,
        loadingMore: false,
        refreshing: false,
        actor: response.actor || actor,
        conversations: this.mergeConversations(nextItems, reset),
        nextCursor: normalizeText(response.nextCursor),
        hasMore: !!response.hasMore,
        loadError: ""
      })
      this._hasLoaded = true
    } catch (error) {
      this.setData({
        loading: false,
        loadingMore: false,
        refreshing: false,
        loadError: error.message || "订单消息读取失败"
      })
    }
  },

  loadMore() {
    if (!this.data.hasMore || this.data.loadingMore) return
    this.setData({ loadingMore: true })
    this.loadConversations({ reset: false })
  },

  refreshConversations() {
    if (this.data.loading || this.data.refreshing) return
    this.setData({ refreshing: true })
    this.loadConversations({ reset: true })
  },

  retryLoad() {
    if (this.data.loading) return
    this.setData({ loading: true, loadError: "" })
    this.loadConversations({ reset: true })
  },

  openConversation(e) {
    const conversationId = normalizeText(e.currentTarget.dataset.id)
    if (!conversationId) return
    wx.navigateTo({
      url: `/pkgBubble/pages/private_chat/private_chat?conversationId=${encodeURIComponent(conversationId)}`
    })
  }
})
