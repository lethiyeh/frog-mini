const db = wx.cloud.database()
const TOUCH_LOGS_COLLECTION = "fc_touch_logs"
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const userStateService = require("../../../shared/services/user-state-service")

const PENDING_NODE_STATUS_LIST = [
  "pending",
  "waiting_activate",
  "pending_activate",
  "to_activate",
  "unactivated",
  "unbound",
  "pending_bind",
  "pending_link",
  "pending_activation"
]

Page({
  data: {
    totalCount: 0,
    nodes: [],
    loading: false,
    hasMore: true,
    pageSize: 20
  },

  pageNo: 0,
  allNodes: [],

  onLoad() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return
    this.resetAndLoad()
  },

  onReachBottom() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return
    this.loadMore()
  },

  getPrivateIdentity() {
    const fcId = this.normalizeText(wx.getStorageSync("fc_id"))
    const forceVisitorMode = userStateService.isForceVisitorMode()
    return {
      fcId,
      forceVisitorMode,
      canUseFcIdentity: !!fcId && !forceVisitorMode
    }
  },

  ensurePrivateIdentity(message) {
    const identity = this.getPrivateIdentity()
    if (identity.canUseFcIdentity) return true

    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去登录",
      success: res => {
        if (!res.confirm) {
          wx.navigateBack()
          return
        }
        if (identity.forceVisitorMode && identity.fcId) userStateService.clearForceVisitorMode()
        wx.navigateTo({
          url: identity.forceVisitorMode && identity.fcId
            ? "/pages/register/register" : "/pages/register/register"
        })
      }
    })
    return false
  },

  openNodeProfile(e) {
    const targetFcId = this.normalizeText(e.currentTarget.dataset.fcId)
    if (!targetFcId) {
      wx.showToast({
        title: "节点激活后可查看主页",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: `/pkg/base/hunter_center/hunter_center?targetFcId=${encodeURIComponent(targetFcId)}`
    })
  },

  normalizeText(value) {
    return String(value || "").trim()
  },

  toTimestamp(value) {
    if (!value) return 0
    if (typeof value === "number") return value
    if (value instanceof Date) return value.getTime()
    if (value && typeof value.getTime === "function") return value.getTime()
    if (value && typeof value.seconds === "number") return value.seconds * 1000
    if (value && typeof value._seconds === "number") return value._seconds * 1000

    const time = new Date(value).getTime()
    return Number.isFinite(time) ? time : 0
  },

  getAvatarColor(text) {
    const value = (text || "F").trim() || "F"
    const colors = [
      "#FFD31F",
      "#8C63FF",
      "#59D600",
      "#17A7F2",
      "#FF8FA3",
      "#FFB020",
      "#00C2A8"
    ]

    let hash = value.length * 17
    for (let i = 0; i < value.length; i += 1) {
      hash += value.charCodeAt(i) * (i + 1)
    }

    return colors[Math.abs(hash) % colors.length]
  },

  formatNodeTime(value) {
    const timestamp = this.toTimestamp(value)
    if (!timestamp) return ""

    const date = new Date(timestamp)
    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, "0")
    const d = String(date.getDate()).padStart(2, "0")
    const h = String(date.getHours()).padStart(2, "0")
    const mm = String(date.getMinutes()).padStart(2, "0")

    return `${y}.${m}.${d} ${h}:${mm}`
  },

  resolveNodeStatus(item) {
    const rawStatus = this.normalizeText(
      item && (
        item.bind_status ||
        item.bindStatus
      )
    ).toLowerCase()

    const boundFcId = this.normalizeText(
      item && (
        item.bound_fc_id ||
        item.boundFcId
      )
    )

    if (rawStatus === "bound" || boundFcId) return "bound"
    if (PENDING_NODE_STATUS_LIST.includes(rawStatus)) return "pending"
    if (!boundFcId) return "pending"
    return ""
  },

  isNodeRecord(item) {
    return !!this.resolveNodeStatus(item)
  },

  getNodeSortTime(item) {
    const status = this.resolveNodeStatus(item)

    if (status === "bound") {
      return this.toTimestamp(item.bind_time || item.updated_at || item.created_at)
    }

    return this.toTimestamp(item.updated_at || item.created_at || item.bind_time)
  },

  getNodeNickname(item) {
    return this.normalizeText(
      item.bound_nickname ||
      item.pending_nickname ||
      item.visitor_nickname ||
      item.user_nickname ||
      item.nickname
    )
  },

  getNodeFcId(item) {
    return this.normalizeText(
      item.bound_fc_id ||
      item.pending_fc_id ||
      item.user_fc_id
    )
  },

  async fetchProfileUplineFcId(fcId) {
    const safeFcId = this.normalizeText(fcId)
    if (!safeFcId) return ""

    try {
      const res = await db.collection(USER_PROFILES_COLLECTION)
        .where({ fc_id: safeFcId })
        .limit(1)
        .get()
      const list = Array.isArray(res.data) ? res.data : []
      const profile = list[0] || null

      return this.normalizeText(profile && (
        profile.current_upline_id ||
          profile.upline_level_1_id ||
          profile.currentUplineId ||
          profile.uplineLevel1Id
      ))
    } catch (error) {
      console.error("读取节点当前上级失败：", error)
      return ""
    }
  },

  async isCurrentNodeRecord(item, ownerFcId) {
    const status = this.resolveNodeStatus(item)
    if (status === "pending") return true

    const boundFcId = this.getNodeFcId(item)
    if (!boundFcId) return false

    const currentUpline = await this.fetchProfileUplineFcId(boundFcId)
    return currentUpline === this.normalizeText(ownerFcId)
  },

  async filterCurrentNodeRecords(list, ownerFcId) {
    const checks = await Promise.all(
      (list || []).map(async item => {
        return await this.isCurrentNodeRecord(item, ownerFcId) ? item : null
      })
    )

    return checks.filter(Boolean)
  },

  getNodeDedupeKey(item) {
    const openid = this.normalizeText(item && item._openid)
    const boundFcId = this.getNodeFcId(item)
    const visitorTraceId = this.normalizeText(item && item.visitor_trace_id)
    const rawId = this.normalizeText(item && item._id)

    if (openid) return `openid:${openid}`
    if (boundFcId) return `bound:${boundFcId}`
    if (visitorTraceId) return `trace:${visitorTraceId}`
    return `id:${rawId}`
  },

  mergeDuplicateNodeRecords(list) {
    const map = {}

    ;(list || []).forEach(item => {
      const key = this.getNodeDedupeKey(item)
      if (!key) return

      const current = map[key]
      if (!current) {
        map[key] = item
        return
      }

      const currentStatus = this.resolveNodeStatus(current)
      const nextStatus = this.resolveNodeStatus(item)

      if (currentStatus !== "bound" && nextStatus === "bound") {
        map[key] = item
        return
      }

      if (this.getNodeSortTime(item) > this.getNodeSortTime(current)) {
        map[key] = item
      }
    })

    return Object.keys(map).map(key => map[key])
  },

  buildNodeItem(item) {
    const status = this.resolveNodeStatus(item)
    const nickname = this.getNodeNickname(item) || (status === "pending" ? "待激活节点" : "未命名节点")
    const fcId = this.getNodeFcId(item)

    return {
      id: this.normalizeText(item._id),
      nickname,
      fcId,
      fcIdText: fcId || "待激活中",
      statusText: status === "bound" ? "已连接" : "待激活",
      statusClass: status === "bound" ? "node-row__status--bound" : "node-row__status--pending",
      avatarLetter: nickname.charAt(0) || "F",
      avatarColor: this.getAvatarColor(nickname),
      timeText: this.formatNodeTime(this.getNodeSortTime(item))
    }
  },

  async fetchTouchLogsBatch(fcId, skip, limit) {
    try {
      const res = await db.collection(TOUCH_LOGS_COLLECTION)
        .where({
          inviter_fc_id: fcId
        })
        .orderBy("updated_at", "desc")
        .skip(skip)
        .limit(limit)
        .get()

      return Array.isArray(res.data) ? res.data : []
    } catch (error) {
      const fallbackRes = await db.collection(TOUCH_LOGS_COLLECTION)
        .where({
          inviter_fc_id: fcId
        })
        .orderBy("created_at", "desc")
        .skip(skip)
        .limit(limit)
        .get()

      return Array.isArray(fallbackRes.data) ? fallbackRes.data : []
    }
  },

  async fetchAllNodeRecords(fcId) {
    const safeFcId = this.normalizeText(fcId)
    if (!safeFcId) return []

    const batchSize = 100
    let skip = 0
    let all = []
    let hasMore = true

    while (hasMore) {
      const list = await this.fetchTouchLogsBatch(safeFcId, skip, batchSize)
      all = all.concat(list)

      if (list.length < batchSize) {
        hasMore = false
      } else {
        skip += batchSize
      }
    }

    return all
  },

  async buildAllNodesFromCloud(fcId) {
    const rawList = await this.fetchAllNodeRecords(fcId)
    const dedupedList = this.mergeDuplicateNodeRecords(
      rawList.filter(item => this.isNodeRecord(item))
    )
    const currentList = await this.filterCurrentNodeRecords(dedupedList, fcId)

    return currentList
      .sort((a, b) => this.getNodeSortTime(b) - this.getNodeSortTime(a))
      .map(item => this.buildNodeItem(item))
  },

  async resetAndLoad() {
    const identity = this.getPrivateIdentity()
    const fcId = identity.canUseFcIdentity ? identity.fcId : ""
    if (!fcId) {
      this.allNodes = []
      this.pageNo = 0
      this.setData({
        totalCount: 0,
        nodes: [],
        hasMore: false,
        loading: false
      })
      return
    }

    this.setData({
      loading: true,
      totalCount: 0,
      nodes: [],
      hasMore: true
    })

    try {
      const allNodes = await this.buildAllNodesFromCloud(fcId)

      this.allNodes = Array.isArray(allNodes) ? allNodes : []
      this.pageNo = 0

      const firstPage = this.allNodes.slice(0, this.data.pageSize)
      this.pageNo = firstPage.length

      this.setData({
        totalCount: this.allNodes.length,
        nodes: firstPage,
        hasMore: this.pageNo < this.allNodes.length
      })
    } catch (error) {
      console.error("读取全部节点失败：", error)
      wx.showToast({
        title: "节点读取失败",
        icon: "none"
      })

      this.allNodes = []
      this.pageNo = 0
      this.setData({
        totalCount: 0,
        nodes: [],
        hasMore: false
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  loadMore() {
    if (this.data.loading) return
    if (!this.data.hasMore) return

    const start = this.pageNo
    const end = start + this.data.pageSize
    const nextNodes = this.allNodes.slice(start, end)

    this.pageNo = end

    this.setData({
      nodes: this.data.nodes.concat(nextNodes),
      hasMore: this.pageNo < this.allNodes.length
    })
  }
})
