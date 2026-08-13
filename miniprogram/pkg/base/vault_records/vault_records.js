const db = wx.cloud.database()
const ORDERS_COLLECTION = "orders"
const userStateService = require("../../../shared/services/user-state-service")

Page({
  data: {
    totalCount: 0,
    totalIncome: "0.00",
    pendingIncome: "0.00",
    arrivedIncome: "0.00",
    records: [],
    loading: false,
    hasMore: true,
    pageSize: 20
  },

  pageNo: 0,
  allMergedOrders: [],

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
    const date = this.toDate(value)
    if (!date) return ""

    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, "0")
    const d = String(date.getDate()).padStart(2, "0")
    const h = String(date.getHours()).padStart(2, "0")
    const mm = String(date.getMinutes()).padStart(2, "0")

    return `${y}.${m}.${d} ${h}:${mm}`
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

  buildTotals(mergedOrders) {
    let totalIncome = 0
    let pendingIncome = 0
    let arrivedIncome = 0

    ;(mergedOrders || []).forEach(item => {
      const incomeStatus = item.incomeStatus
      const activeStatuses = ["pending", "arrived"]
      const amount = this.normalizeNumber(item.linkOwnerIncome, 0) + this.normalizeNumber(item.merchantIncome, 0)

      if (activeStatuses.includes(incomeStatus)) {
        totalIncome += amount
        if (incomeStatus === "pending") pendingIncome += amount
        if (incomeStatus === "arrived") arrivedIncome += amount
      }
    })

    return {
      totalIncome: this.formatMoney(totalIncome),
      pendingIncome: this.formatMoney(pendingIncome),
      arrivedIncome: this.formatMoney(arrivedIncome)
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

  buildAllRecords(mergedOrders) {
    return (mergedOrders || [])
      .filter(item => {
        const amount = this.normalizeNumber(item.linkOwnerIncome, 0) + this.normalizeNumber(item.merchantIncome, 0)
        return amount > 0
      })
      .sort((a, b) => this.getRecordSortTime(b) - this.getRecordSortTime(a))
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

  async resetAndLoad() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return

    this.pageNo = 0
    this.allMergedOrders = []
    this.setData({
      records: [],
      hasMore: true
    })
    await this.loadAllData()
    this.loadMore(true)
  },

  async loadAllData() {
    const identity = this.getPrivateIdentity()
    const fcId = identity.canUseFcIdentity ? identity.fcId : ""
    if (!fcId) {
      this.setData({
        totalCount: 0,
        totalIncome: "0.00",
        pendingIncome: "0.00",
        arrivedIncome: "0.00",
        records: [],
        hasMore: false
      })
      return
    }

    this.setData({ loading: true })

    try {
      const linkOrders = await this.fetchAllOrdersByField("link_owner_fc_id_snapshot", fcId)
      const merchantOrders = await this.fetchAllOrdersByField("merchant_fc_id_snapshot", fcId)
      const mergedOrders = this.mergeOrders(linkOrders, merchantOrders, fcId)
      const totals = this.buildTotals(mergedOrders)

      this.allMergedOrders = this.buildAllRecords(mergedOrders)

      this.setData({
        totalCount: this.allMergedOrders.length,
        totalIncome: totals.totalIncome,
        pendingIncome: totals.pendingIncome,
        arrivedIncome: totals.arrivedIncome
      })
    } catch (error) {
      console.error("读取全部记录失败：", error)
      wx.showToast({
        title: "记录读取失败",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  loadMore(isReset = false) {
    if (this.data.loading && !isReset) return
    if (!this.data.hasMore && !isReset) return

    const start = this.pageNo * this.data.pageSize
    const end = start + this.data.pageSize
    const nextChunk = this.allMergedOrders.slice(start, end)

    this.setData({
      records: isReset ? nextChunk : this.data.records.concat(nextChunk),
      hasMore: end < this.allMergedOrders.length
    })

    if (nextChunk.length > 0) {
      this.pageNo += 1
    }
  }
})
