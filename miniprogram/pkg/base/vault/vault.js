const db = wx.cloud.database()
const ORDERS_COLLECTION = "orders"
const TOUCH_LOGS_COLLECTION = "fc_touch_logs"
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const COIN_RECORDS_COLLECTION = "fc_coin_records"
const userStateService = require("../../../shared/services/user-state-service")

function getVaultIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()

  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: !!fcId && !forceVisitorMode
  }
}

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
    coinBalance: 0,
    coinBalanceText: "0",
    trustChipBalance: 0,
    trustChipBalanceText: "0",
    todayCoinGain: 0,
    todayCoinGainText: "0",
    reviewCoinCount: 0,
    reviewCoinCountText: "0",
    coinRecords: [],
    totalIncome: "0.00",
    pendingIncome: "0.00",
    arrivedIncome: "0.00",
    nodeCount: 0,
    nodes: [],
    isRealnameVerified: false,
    sourceCards: [
      {
        key: "user",
        title: "普通用户收益",
        amount: "0.00",
        desc: "来自普通用户身份下产生的结果。"
      },
      {
        key: "hunter",
        title: "猎人收益",
        amount: "0.00",
        desc: "来自推荐、带货、绑定链路产生的结果。"
      },
      {
        key: "merchant",
        title: "商人收益",
        amount: "0.00",
        desc: "来自商户经营、商品成交等结果。"
      }
    ],
    records: []
  },

  onLoad() {
    if (!this.ensureVaultIdentity()) return
    this.loadVaultData()
  },

  onShow() {
    if (!this.ensureVaultIdentity()) return
    this.loadVaultData()
  },

  ensureVaultIdentity() {
    const identity = getVaultIdentity()
    if (identity.canUseFcIdentity) return true

    this.showVaultIdentityGuide(identity)
    return false
  },

  showVaultIdentityGuide(identity = getVaultIdentity()) {
    const shouldEnterExisting = identity.forceVisitorMode && !!identity.fcId

    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      confirmText: "去登录",
      cancelText: "先返回",
      success: res => {
        if (!res || !res.confirm) return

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
      }
    })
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

  normalizeText(value) {
    return String(value || "").trim()
  },

  normalizeNumber(value, fallback = 0) {
    const num = Number(value)
    return Number.isFinite(num) ? num : fallback
  },

  formatMoney(value) {
    const num = Number(value || 0)
    if (!Number.isFinite(num)) return "0.00"
    return num.toFixed(2)
  },

  formatCoin(value) {
    const num = Number(value || 0)
    if (!Number.isFinite(num)) return "0"
    if (Math.abs(num - Math.round(num)) < 0.000001) {
      return String(Math.round(num))
    }
    return num.toFixed(1)
  },

  formatChip(value) {
    return this.formatCoin(value)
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

  toDate(value) {
    const timestamp = this.toTimestamp(value)
    if (!timestamp) return null

    const date = new Date(timestamp)
    if (Number.isNaN(date.getTime())) return null
    return date
  },

  formatTimeText(value) {
    if (!value) return ""

    const date = this.toDate(value)
    if (!date) return ""

    const now = Date.now()
    const diff = now - date.getTime()

    const minute = 60 * 1000
    const hour = 60 * minute
    const day = 24 * hour

    if (diff < minute) return "刚刚"
    if (diff < hour) return `${Math.max(1, Math.floor(diff / minute))}分钟前`
    if (diff < day) return `${Math.max(1, Math.floor(diff / hour))}小时前`

    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, "0")
    const d = String(date.getDate()).padStart(2, "0")
    return `${y}.${m}.${d}`
  },

  isSameDay(left, right = Date.now()) {
    const leftDate = this.toDate(left)
    const rightDate = this.toDate(right)
    if (!leftDate || !rightDate) return false

    return leftDate.getFullYear() === rightDate.getFullYear() &&
      leftDate.getMonth() === rightDate.getMonth() &&
      leftDate.getDate() === rightDate.getDate()
  },

  getRecordStatusClass(item) {
    if (item.incomeStatus === "arrived") return "record-status--arrived"
    if (item.incomeStatus === "invalid") return "record-status--invalid"
    return "record-status--pending"
  },

  async fetchAllOrdersByField(field, fcId) {
    const safeFcId = this.normalizeText(fcId)
    if (!safeFcId) return []

    const batchSize = 100
    let skip = 0
    let all = []
    let hasMore = true

    while (hasMore) {
      const res = await db.collection(ORDERS_COLLECTION)
        .where({
          [field]: safeFcId
        })
        .skip(skip)
        .limit(batchSize)
        .get()

      const list = Array.isArray(res.data) ? res.data : []
      all = all.concat(list)

      if (list.length < batchSize) {
        hasMore = false
      } else {
        skip += batchSize
      }
    }

    return all
  },

  mergeOrders(linkOrders, merchantOrders, currentFcId) {
    const safeCurrentFcId = this.normalizeText(currentFcId)
    const map = {}

    const pushOrder = (order) => {
      if (!order) return

      const key = this.normalizeText(order._id || order.order_no || `${Math.random()}`)
      if (!key) return

      if (!map[key]) {
        map[key] = {
          raw: order,
          orderId: key,
          incomeStatus: this.normalizeText(order.income_status).toLowerCase(),
          createdAt: this.toTimestamp(order.created_at),
          updatedAt: this.toTimestamp(order.updated_at),
          arrivedAt: this.toTimestamp(order.income_arrived_at),
          invalidAt: this.toTimestamp(order.income_invalid_at),
          linkOwnerFcId: this.normalizeText(order.link_owner_fc_id_snapshot),
          linkOwnerRole: this.normalizeText(order.link_owner_role_snapshot).toLowerCase(),
          linkOwnerIncome: 0,
          merchantFcId: this.normalizeText(order.merchant_fc_id_snapshot),
          merchantIncome: 0
        }
      }

      if (this.normalizeText(order.link_owner_fc_id_snapshot) === safeCurrentFcId) {
        map[key].linkOwnerIncome = this.normalizeNumber(order.link_owner_income_snapshot, 0)
      }

      if (this.normalizeText(order.merchant_fc_id_snapshot) === safeCurrentFcId) {
        map[key].merchantIncome = this.normalizeNumber(order.merchant_income_snapshot, 0)
      }
    }

    ;(linkOrders || []).forEach(pushOrder)
    ;(merchantOrders || []).forEach(pushOrder)

    return Object.keys(map).map(key => map[key])
  },

  buildSourceTotals(mergedOrders) {
    let totalIncome = 0
    let pendingIncome = 0
    let arrivedIncome = 0

    let userIncome = 0
    let hunterIncome = 0
    let merchantIncome = 0

    ;(mergedOrders || []).forEach(item => {
      const incomeStatus = item.incomeStatus
      const activeStatuses = ["pending", "arrived"]

      const linkIncome = this.normalizeNumber(item.linkOwnerIncome, 0)
      const merchantPart = this.normalizeNumber(item.merchantIncome, 0)
      const orderIncome = linkIncome + merchantPart

      if (activeStatuses.includes(incomeStatus)) {
        totalIncome += orderIncome

        if (incomeStatus === "pending") pendingIncome += orderIncome
        if (incomeStatus === "arrived") arrivedIncome += orderIncome
      }

      if (item.linkOwnerRole === "hunter") {
        hunterIncome += linkIncome
      } else if (item.linkOwnerRole === "user") {
        userIncome += linkIncome
      }

      merchantIncome += merchantPart
    })

    return {
      totalIncome: Number(totalIncome.toFixed(2)),
      pendingIncome: Number(pendingIncome.toFixed(2)),
      arrivedIncome: Number(arrivedIncome.toFixed(2)),
      userIncome: Number(userIncome.toFixed(2)),
      hunterIncome: Number(hunterIncome.toFixed(2)),
      merchantIncome: Number(merchantIncome.toFixed(2))
    }
  },

  buildRecordSourceText(item) {
    const hasLinkIncome = this.normalizeNumber(item.linkOwnerIncome, 0) > 0
    const hasMerchantIncome = this.normalizeNumber(item.merchantIncome, 0) > 0

    if (hasLinkIncome && hasMerchantIncome) return "这笔结果同时进入了你的链接收益和商户收益"
    if (hasMerchantIncome) return "这笔结果进入了你的商人收益"
    if (item.linkOwnerRole === "hunter") return "这笔结果进入了你的猎人收益"
    return "这笔结果进入了你的普通用户收益"
  },

  buildRecordNodeText(item) {
    const order = item.raw || {}
    const userNickname = this.normalizeText(order.user_nickname)
    const userFcId = this.normalizeText(order.user_fc_id)
    const productTitle = this.normalizeText(order.product_title)
    const shopName = this.normalizeText(order.shop_name)

    if (this.normalizeNumber(item.merchantIncome, 0) > 0) {
      if (userNickname || userFcId) {
        return `${userNickname || "某位用户"} · ${userFcId || ""}`.trim()
      }
      if (productTitle) return productTitle
      return shopName || "来自你的店铺"
    }

    if (shopName || productTitle) {
      const left = shopName || "某个店铺"
      const right = productTitle || ""
      return right ? `${left} · ${right}` : left
    }

    return "来自你的链接"
  },

  buildRecordAmountText(item) {
    const amount = this.normalizeNumber(item.linkOwnerIncome, 0) + this.normalizeNumber(item.merchantIncome, 0)
    return `+¥${this.formatMoney(amount)}`
  },

  buildRecordStatusText(item) {
    if (item.incomeStatus === "arrived") return "已到账"
    if (item.incomeStatus === "invalid") return "已失效"
    return "待到账"
  },

  getRecordSortTime(item) {
    if (item.incomeStatus === "arrived") return item.arrivedAt || item.updatedAt || item.createdAt
    if (item.incomeStatus === "invalid") return item.invalidAt || item.updatedAt || item.createdAt
    return item.updatedAt || item.createdAt
  },

  buildRecords(mergedOrders) {
    return (mergedOrders || [])
      .filter(item => {
        const amount = this.normalizeNumber(item.linkOwnerIncome, 0) + this.normalizeNumber(item.merchantIncome, 0)
        return amount > 0
      })
      .sort((a, b) => this.getRecordSortTime(b) - this.getRecordSortTime(a))
      .slice(0, 8)
      .map(item => ({
        id: item.orderId,
        sourceText: this.buildRecordSourceText(item),
        nodeText: this.buildRecordNodeText(item),
        amountText: this.buildRecordAmountText(item),
        statusText: this.buildRecordStatusText(item),
        statusClass: this.getRecordStatusClass(item),
        timeText: this.formatTimeText(this.getRecordSortTime(item))
      }))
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
      timeText: this.formatTimeText(this.getNodeSortTime(item))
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

  async loadNodesFromCloud() {
    const fcId = wx.getStorageSync("fc_id") || ""
    if (!fcId) {
      return {
        nodeCount: 0,
        nodes: []
      }
    }

    try {
      const rawList = await this.fetchAllNodeRecords(fcId)
      const dedupedList = this.mergeDuplicateNodeRecords(
        rawList.filter(item => this.isNodeRecord(item))
      )
      const currentList = await this.filterCurrentNodeRecords(dedupedList, fcId)
      const nodeList = currentList.sort((a, b) => this.getNodeSortTime(b) - this.getNodeSortTime(a))

      return {
        nodeCount: nodeList.length,
        nodes: nodeList.slice(0, 10).map(item => this.buildNodeItem(item))
      }
    } catch (error) {
      console.error("读取金库节点失败：", error)
      return {
        nodeCount: 0,
        nodes: []
      }
    }
  },

  normalizeCoinRecord(record) {
    if (!record) return null

    return {
      id: this.normalizeText(record._id),
      userFcId: this.normalizeText(record.user_fc_id),
      amount: this.normalizeNumber(record.amount, 0),
      changeType: this.normalizeText(record.change_type).toLowerCase() || "add",
      sourceType: this.normalizeText(record.source_type).toLowerCase(),
      title: this.normalizeText(record.title),
      desc: this.normalizeText(record.desc),
      balanceAfter: this.normalizeNumber(record.balance_after, 0),
      createTime: this.toTimestamp(record.create_time || record.created_at || record.update_time)
    }
  },

  async fetchUserProfileByFcId(fcId) {
    const safeFcId = this.normalizeText(fcId)
    if (!safeFcId) return null

    try {
      const res = await db.collection(USER_PROFILES_COLLECTION)
        .where({
          fc_id: safeFcId
        })
        .limit(1)
        .get()

      const list = Array.isArray(res.data) ? res.data : []
      return list[0] || null
    } catch (error) {
      console.error("读取用户资料失败：", error)
      return null
    }
  },

  async fetchAllCoinRecordsByFcId(fcId) {
    const safeFcId = this.normalizeText(fcId)
    if (!safeFcId) return []

    const batchSize = 100
    let skip = 0
    let all = []
    let hasMore = true

    while (hasMore) {
      const res = await db.collection(COIN_RECORDS_COLLECTION)
        .where({
          user_fc_id: safeFcId
        })
        .skip(skip)
        .limit(batchSize)
        .get()

      const list = Array.isArray(res.data) ? res.data : []
      all = all.concat(list)

      if (list.length < batchSize) {
        hasMore = false
      } else {
        skip += batchSize
      }
    }

    return all
  },

  buildCoinSourceTextFromRecord(record) {
    return record.title || "系统金币记录"
  },

  buildCoinNodeTextFromRecord(record) {
    return record.desc || "金库已记录这次金币变化"
  },

  buildCoinAmountTextFromRecord(record) {
    const amount = this.normalizeNumber(record.amount, 0)
    const prefix = record.changeType === "reduce" ? "-" : "+"
    return `${prefix}${this.formatCoin(amount)} 金币`
  },

  buildCoinRecords(records) {
    return (records || [])
      .sort((a, b) => b.createTime - a.createTime)
      .slice(0, 8)
      .map(record => ({
        id: record.id || `${Math.random()}`,
        sourceText: this.buildCoinSourceTextFromRecord(record),
        nodeText: this.buildCoinNodeTextFromRecord(record),
        amountText: this.buildCoinAmountTextFromRecord(record),
        timeText: this.formatTimeText(record.createTime)
      }))
  },

  async loadCoinsFromCloud() {
    const fcId = wx.getStorageSync("fc_id") || ""
    if (!fcId) {
      return {
        coinBalance: 0,
        coinBalanceText: "0",
        todayCoinGain: 0,
        todayCoinGainText: "0",
        reviewCoinCount: 0,
        reviewCoinCountText: "0",
        coinRecords: []
      }
    }

    try {
      const [profile, rawRecords] = await Promise.all([
        this.fetchUserProfileByFcId(fcId),
        this.fetchAllCoinRecordsByFcId(fcId)
      ])

      const coinRecords = (rawRecords || [])
        .map(item => this.normalizeCoinRecord(item))
        .filter(Boolean)

      let fallbackBalance = 0
      let todayCoinGain = 0
      let reviewCoinCount = 0

      ;(coinRecords || []).forEach(record => {
        const amount = this.normalizeNumber(record.amount, 0)

        if (record.changeType === "reduce") {
          fallbackBalance -= amount
        } else {
          fallbackBalance += amount
        }

        if (record.changeType !== "reduce" && this.isSameDay(record.createTime)) {
          todayCoinGain += amount
        }

        if (record.changeType !== "reduce" && record.sourceType === "review_task") {
          reviewCoinCount += 1
        }
      })

      const profileBalance = profile ? this.normalizeNumber(profile.coin_balance, fallbackBalance) : fallbackBalance
      const safeBalance = profileBalance < 0 ? 0 : profileBalance

      return {
        coinBalance: safeBalance,
        coinBalanceText: this.formatCoin(safeBalance),
        todayCoinGain,
        todayCoinGainText: this.formatCoin(todayCoinGain),
        reviewCoinCount,
        reviewCoinCountText: this.formatCoin(reviewCoinCount),
        coinRecords: this.buildCoinRecords(coinRecords)
      }
    } catch (error) {
      console.error("读取金币失败：", error)
      return {
        coinBalance: 0,
        coinBalanceText: "0",
        todayCoinGain: 0,
        todayCoinGainText: "0",
        reviewCoinCount: 0,
        reviewCoinCountText: "0",
        coinRecords: []
      }
    }
  },

  getTrustChipBalance(profile = {}) {
    const candidateFields = [
      "trust_chips",
      "trustChips",
      "trust_score",
      "trustScore"
    ]

    for (let i = 0; i < candidateFields.length; i += 1) {
      const field = candidateFields[i]
      const value = Number(profile[field])
      if (Number.isFinite(value)) {
        return value
      }
    }

    return 0
  },

  async loadTrustChipsFromCloud() {
    const fcId = wx.getStorageSync("fc_id") || ""
    if (!fcId) {
      return {
        trustChipBalance: 0,
        trustChipBalanceText: "0"
      }
    }

    try {
      const profile = await this.fetchUserProfileByFcId(fcId)
      const trustChipBalance = profile ? this.getTrustChipBalance(profile) : 0
      const safeBalance = trustChipBalance < 0 ? 0 : trustChipBalance

      return {
        trustChipBalance: safeBalance,
        trustChipBalanceText: this.formatChip(safeBalance)
      }
    } catch (error) {
      console.error("读取信任筹码失败：", error)
      return {
        trustChipBalance: 0,
        trustChipBalanceText: "0"
      }
    }
  },

  async loadIncomeFromOrders() {
    const fcId = wx.getStorageSync("fc_id") || ""
    if (!fcId) {
      return {
        totalIncome: "0.00",
        pendingIncome: "0.00",
        arrivedIncome: "0.00",
        sourceCards: [
          { key: "user", title: "普通用户收益", amount: "0.00", desc: "来自普通用户身份下产生的结果。" },
          { key: "hunter", title: "猎人收益", amount: "0.00", desc: "来自推荐、带货、绑定链路产生的结果。" },
          { key: "merchant", title: "商人收益", amount: "0.00", desc: "来自商户经营、商品成交等结果。" }
        ],
        records: []
      }
    }

    try {
      const linkOrders = await this.fetchAllOrdersByField("link_owner_fc_id_snapshot", fcId)
      const merchantOrders = await this.fetchAllOrdersByField("merchant_fc_id_snapshot", fcId)
      const mergedOrders = this.mergeOrders(linkOrders, merchantOrders, fcId)
      const totals = this.buildSourceTotals(mergedOrders)
      const records = this.buildRecords(mergedOrders)

      return {
        totalIncome: this.formatMoney(totals.totalIncome),
        pendingIncome: this.formatMoney(totals.pendingIncome),
        arrivedIncome: this.formatMoney(totals.arrivedIncome),
        sourceCards: [
          {
            key: "user",
            title: "普通用户收益",
            amount: this.formatMoney(totals.userIncome),
            desc: "来自普通用户身份下产生的结果。"
          },
          {
            key: "hunter",
            title: "猎人收益",
            amount: this.formatMoney(totals.hunterIncome),
            desc: "来自推荐、带货、绑定链路产生的结果。"
          },
          {
            key: "merchant",
            title: "商人收益",
            amount: this.formatMoney(totals.merchantIncome),
            desc: "来自商户经营、商品成交等结果。"
          }
        ],
        records
      }
    } catch (error) {
      console.error("读取金库收益失败：", error)

      return {
        totalIncome: "0.00",
        pendingIncome: "0.00",
        arrivedIncome: "0.00",
        sourceCards: [
          { key: "user", title: "普通用户收益", amount: "0.00", desc: "来自普通用户身份下产生的结果。" },
          { key: "hunter", title: "猎人收益", amount: "0.00", desc: "来自推荐、带货、绑定链路产生的结果。" },
          { key: "merchant", title: "商人收益", amount: "0.00", desc: "来自商户经营、商品成交等结果。" }
        ],
        records: []
      }
    }
  },

  async loadVaultData() {
    const state = await userStateService.refreshUserState()
    const isRealnameVerified = userStateService.isRealnameVerified(state)

    if (!isRealnameVerified) {
      this.setData({
        isRealnameVerified: false,
        coinBalance: 0,
        coinBalanceText: "0",
        trustChipBalance: 0,
        trustChipBalanceText: "0",
        todayCoinGain: 0,
        todayCoinGainText: "0",
        reviewCoinCount: 0,
        reviewCoinCountText: "0",
        coinRecords: [],
        totalIncome: "0.00",
        pendingIncome: "0.00",
        arrivedIncome: "0.00",
        sourceCards: [],
        records: [],
        nodeCount: 0,
        nodes: []
      })
      return
    }

    const [coinData, trustChipData, nodeData, incomeData] = await Promise.all([
      this.loadCoinsFromCloud(),
      this.loadTrustChipsFromCloud(),
      this.loadNodesFromCloud(),
      this.loadIncomeFromOrders()
    ])

    this.setData({
      isRealnameVerified: true,
      coinBalance: coinData.coinBalance,
      coinBalanceText: coinData.coinBalanceText,
      trustChipBalance: trustChipData.trustChipBalance,
      trustChipBalanceText: trustChipData.trustChipBalanceText,
      todayCoinGain: coinData.todayCoinGain,
      todayCoinGainText: coinData.todayCoinGainText,
      reviewCoinCount: coinData.reviewCoinCount,
      reviewCoinCountText: coinData.reviewCoinCountText,
      coinRecords: coinData.coinRecords,
      totalIncome: incomeData.totalIncome,
      pendingIncome: incomeData.pendingIncome,
      arrivedIncome: incomeData.arrivedIncome,
      sourceCards: incomeData.sourceCards,
      records: incomeData.records,
      nodeCount: nodeData.nodeCount,
      nodes: nodeData.nodes
    })
  },

  goInvite() {
    wx.navigateTo({
      url: "/pkg/base/invite/invite"
    })
  },

  goMessages() {
    wx.navigateTo({
      url: "/pkg/base/base_intel/base_intel"
    })
  },

  goGoldExchange() {
    wx.navigateTo({
      url: "/pages/gold_exchange/gold_exchange"
    })
  },

  viewAllNodes() {
    wx.navigateTo({
      url: "/pkg/base/vault_nodes/vault_nodes"
    })
  },

  viewAllRecords() {
    wx.navigateTo({
      url: "/pkg/base/vault_records/vault_records"
    })
  },

  goRealnameVerify() {
    wx.navigateTo({
      url: "/pkg/base/account_security/account_security"
    })
  }
})
