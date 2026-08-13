const db = wx.cloud.database()
const orderRefundService = require("../services/order-refund-service")
const goodsOrderService = require("../services/goods-order-service")
const userStateService = require("../../../shared/services/user-state-service")
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const GOODS_COLLECTION = "fc_goods"
const TREASURE_SHOWCASE_LIMIT = 12
const TREASURE_STORAGE_LIMIT = 100
const DEFAULT_STORAGE_UNLOCKED = 10
const ORDER_PAGE_SIZE = 20

function getPrivatePageIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()

  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: !!fcId && !forceVisitorMode
  }
}

Page({
  data: {
    currentOrderTab: "recommendable",
    orderSearchValue: "",
    historySearchValue: "",
    source: "",
    targetSlotIndex: -1,
    orderTabs: [
      { key: "recommendable", text: "可推荐", tone: "mint" },
      { key: "to_review", text: "待评价", tone: "yellow" },
      { key: "pending_payment", text: "待付款", tone: "pink" },
      { key: "to_ship", text: "待发货", tone: "cream" },
      { key: "to_receive", text: "待收货", tone: "blue" },
      { key: "to_verify", text: "待核销", tone: "purple" },
      { key: "aftersale", text: "退款/售后", tone: "peach" }
    ],
    orderSummary: {
      total: 0,
      active: 0,
      done: 0,
      toReview: 0,
      recommendable: 0
    },
    treasureBoxFull: false,
    treasureProductIds: [],
    orders: [],
    visibleOrders: [],
    matchedOrderCount: 0,
    hasMoreOrders: false,
    isOrderLoading: false,
    isOrderAutoFilling: false,
    orderCursor: "",
    cloudHasMoreOrders: false
  },

  async onLoad(options = {}) {
    const slotIndex = Number(options.slotIndex)

    this.setData({
      source: String(options.source || ""),
      targetSlotIndex: Number.isFinite(slotIndex) ? slotIndex : -1
    })

    if (!this.ensurePrivatePageIdentity("更多功能请先登录")) return

    await this.syncOrderList()
    this.updateVisibleOrders()
    await this.ensureCurrentViewCoverage()
  },

  async onShow() {
    if (!this.ensurePrivatePageIdentity("更多功能请先登录")) return

    await this.syncOrderList()
    this.updateVisibleOrders()
    await this.ensureCurrentViewCoverage()
  },

  onUnload() {
    if (this.orderSearchTimer) {
      clearTimeout(this.orderSearchTimer)
      this.orderSearchTimer = null
    }
  },

  ensurePrivatePageIdentity(message) {
    const identity = getPrivatePageIdentity()
    if (identity.canUseFcIdentity) return true

    this.showPrivatePageIdentityGuide(message, identity)
    return false
  },

  showPrivatePageIdentityGuide(message = "更多功能请先登录", identity = getPrivatePageIdentity()) {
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

  isSignedTempUrl(src) {
    const text = String(src || "").trim().toLowerCase()
    if (!text) return false

    return (
      /^https?:\/\//.test(text) &&
      (
        text.includes("sign=") ||
        text.includes("&t=") ||
        text.includes("?t=") ||
        text.includes("tcb.qcloud.la/") ||
        text.includes("cloud1-") ||
        text.includes("cloudbase") ||
        text.includes("qcloud.la/")
      )
    )
  },

  getSafeImage(src) {
    const text = String(src || "").trim()
    const fallback = "https://dummyimage.com/240x240/e8f3ef/7aa79a.png&text=FC"

    if (!text) return fallback
    if (text.startsWith("wxfile://")) return fallback
    if (text.includes("/__tmp__/")) return fallback
    if (text.includes("127.0.0.1")) return fallback
    if (this.isSignedTempUrl(text)) return fallback

    return text
  },

  isReviewDone(order) {
    const reviewStatus = String((order && (order.review_status || order.reviewStatus)) || "").trim().toLowerCase()
    const reviewLevel = String((order && (order.review_level || order.reviewLevel)) || "").trim()
    return reviewStatus === "completed" ||
      reviewStatus === "done" ||
      reviewStatus === "reviewed" ||
      !!reviewLevel
  },

  async syncOrderList() {
    if (this.data.isOrderLoading) return
    this.setData({ isOrderLoading: true })

    try {
      const [orderPage, treasureState] = await Promise.all([
        this.fetchCloudOrders(),
        this.fetchTreasureBoxState()
      ])
      const cloudOrders = orderPage.orders
      const orders = cloudOrders
        .map(item => this.buildOrderCardData(item))
        .filter(Boolean)
      const productStatusMap = await this.fetchGoodsPublicStatusMap(orders.map(item => item.productId))
      this.attachProductCurrentStatus(orders, productStatusMap)
      this.attachPurchaseCounts(orders)
      this.attachTreasureBoxState(orders, treasureState)

      this.setData({
        treasureBoxFull: treasureState.full,
        treasureProductIds: treasureState.productIds,
        orders,
        orderSummary: this.buildOrderSummary(orders),
        orderCursor: orderPage.nextCursor,
        cloudHasMoreOrders: orderPage.hasMore
      })
    } finally {
      this.setData({ isOrderLoading: false })
    }
  },

  normalizeText(value) {
    return String(value || "").trim()
  },

  getOrderProductId(order) {
    return this.normalizeText(
      order && (
        order.product_id ||
        order.productId ||
        order.goods_id ||
        order.goodsId ||
        order.goodsCode ||
        order.goods_code ||
        order.product_code ||
        order.productCode ||
        ""
      )
    )
  },

  normalizeLower(value) {
    return this.normalizeText(value).toLowerCase()
  },

  getDefaultGoodsPublicStatus(productId) {
    return {
      exists: false,
      id: this.normalizeText(productId),
      status: "",
      visibility: "",
      isDeleted: false,
      lifecycleStatus: "",
      canPublicRecommend: false,
      unavailableReason: "missing"
    }
  },

  normalizeGoodsPublicStatus(record, fallbackId) {
    if (!record) {
      return this.getDefaultGoodsPublicStatus(fallbackId)
    }

    const status = this.normalizeLower(record.status || record.lifecycle_status || record.lifecycleStatus)
    const visibility = this.normalizeLower(record.visibility)
    const lifecycleStatus = this.normalizeLower(record.lifecycle_status || record.lifecycleStatus)
    const isDeleted = record.is_deleted === true ||
      record.isDeleted === true ||
      status === "deleted" ||
      lifecycleStatus === "deleted"
    const canPublicRecommend = status === "onshelf" && visibility === "public" && !isDeleted

    return {
      exists: true,
      id: this.normalizeText(record.goods_id || record.id || record._id || fallbackId),
      _id: this.normalizeText(record._id),
      goodsId: this.normalizeText(record.goods_id || record.id),
      status,
      visibility,
      isDeleted,
      lifecycleStatus,
      canPublicRecommend,
      unavailableReason: canPublicRecommend ? "" : (isDeleted ? "deleted" : "offshelf")
    }
  },

  async fetchGoodsPublicStatusMap(productIds) {
    const ids = Array.from(new Set((Array.isArray(productIds) ? productIds : [])
      .map(id => this.normalizeText(id))
      .filter(Boolean)))
    const map = {}

    ids.forEach(id => {
      map[id] = this.getDefaultGoodsPublicStatus(id)
    })

    if (!ids.length) {
      return map
    }

    const _ = db.command
    const queries = [
      { goods_id: _.in(ids) },
      { id: _.in(ids) },
      { _id: _.in(ids) }
    ]

    try {
      const results = await Promise.all(queries.map(query => {
        return db.collection(GOODS_COLLECTION).where(query).limit(200).get()
      }))
      const rawList = [].concat(...results.map(res => Array.isArray(res.data) ? res.data : []))
      const used = {}

      rawList.forEach(item => {
        const keys = [
          this.normalizeText(item && item._id),
          this.normalizeText(item && item.goods_id),
          this.normalizeText(item && item.id)
        ].filter(Boolean)
        const firstKey = keys[0]
        if (!firstKey || used[firstKey]) return
        used[firstKey] = true

        const status = this.normalizeGoodsPublicStatus(item)
        keys.concat([status.id, status.goodsId]).filter(Boolean).forEach(key => {
          if (map[key] !== undefined) {
            map[key] = status
          }
        })
      })
    } catch (error) {
      console.error("读取商品当前状态失败：", error)
    }

    return map
  },

  getProductUnavailableText(productStatus) {
    const reason = this.normalizeText(productStatus && productStatus.unavailableReason)

    if (reason === "deleted") {
      return "商品已进入历史记录，仅保留购买凭证"
    }

    if (reason === "missing") {
      return "商品状态异常，暂不可推荐"
    }

    return "商品已下架，暂不可推荐"
  },

  getProductUnavailableLabel(productStatus) {
    const reason = this.normalizeText(productStatus && productStatus.unavailableReason)

    if (reason === "deleted") return "历史记录"
    if (reason === "missing") return "商品异常"
    return "已下架"
  },

  attachProductCurrentStatus(orders, statusMap) {
    const list = Array.isArray(orders) ? orders : []

    list.forEach(item => {
      const productId = this.normalizeText(item && item.productId)
      const productStatus = productId
        ? (statusMap && statusMap[productId]) || this.getDefaultGoodsPublicStatus(productId)
        : null
      const productCanRecommend = !!(productStatus && productStatus.canPublicRecommend)
      const productUnavailableReason = productStatus && !productCanRecommend
        ? productStatus.unavailableReason
        : ""
      const productUnavailableText = productUnavailableReason
        ? this.getProductUnavailableText(productStatus)
        : ""

      item.productCurrentStatus = productStatus
      item.productCanRecommend = productCanRecommend
      item.productUnavailableReason = productUnavailableReason
      item.productUnavailableText = productUnavailableText
      item.productUnavailableLabel = productUnavailableReason
        ? this.getProductUnavailableLabel(productStatus)
        : ""
      item.canRecommend = this.canRecommendOrder(
        item.statusKey,
        item.reviewCompleted,
        productId,
        productStatus
      )
      item.recommendHint = this.getRecommendHint(
        item.statusKey,
        item.reviewCompleted,
        productId,
        productStatus
      )

      if (item.statusKey === "done" && productUnavailableReason) {
        item.actionText = "查看凭证"
        item.actionTone = "light"
      }
    })
  },

  getSlotProductId(slot) {
    if (!slot) {
      return ""
    }

    return this.normalizeText(slot.goodsId || slot.goods_id || slot.productId || slot.product_id)
  },

  async fetchTreasureBoxState() {
    const fcId = wx.getStorageSync("fc_id") || ""

    if (!fcId) {
      return {
        productIds: [],
        orderIds: [],
        full: false
      }
    }

    try {
      const res = await db.collection(USER_PROFILES_COLLECTION).where({
        fc_id: fcId
      }).limit(1).get()
      const profile = Array.isArray(res.data) ? res.data[0] : null
      const rawShowcaseSlots = Array.isArray(profile && profile.treasure_showcase_slots)
        ? profile.treasure_showcase_slots
        : []
      const rawStorageSlots = Array.isArray(profile && profile.treasure_storage_slots)
        ? profile.treasure_storage_slots
        : []
      const storageLimit = this.normalizeSlotLimit(
        profile && profile.treasure_storage_limit,
        DEFAULT_STORAGE_UNLOCKED,
        TREASURE_STORAGE_LIMIT
      )
      const showcaseSlots = Array.from({ length: TREASURE_SHOWCASE_LIMIT }).map((_, index) => rawShowcaseSlots[index] || null)
      const storageSlots = Array.from({ length: TREASURE_STORAGE_LIMIT }).map((_, index) => rawStorageSlots[index] || null)
      const productIds = showcaseSlots.concat(storageSlots)
        .map(slot => this.getSlotProductId(slot))
        .filter(Boolean)
      const orderIds = showcaseSlots.concat(storageSlots)
        .map(slot => this.normalizeText(slot && (slot.orderId || slot.order_id)))
        .filter(Boolean)
      const openedStorageSlots = storageSlots.slice(0, storageLimit)

      return {
        profile,
        productIds,
        orderIds,
        full: openedStorageSlots.length > 0 && openedStorageSlots.every(slot => !!this.getSlotProductId(slot)),
        storageSlots,
        storageLimit
      }
    } catch (error) {
      console.error("读取藏宝箱状态失败：", error)
      return {
        productIds: [],
        orderIds: [],
        full: false
      }
    }
  },

  normalizeSlotLimit(value, fallback, max) {
    const count = Number(value)
    if (!Number.isFinite(count) || count < 0) {
      return fallback
    }

    return Math.min(Math.floor(count), max)
  },

  async fetchCloudOrders(cursor = "", keyword = this.data.orderSearchValue) {
    try {
      const page = await goodsOrderService.listOrders(cursor, 50, keyword)
      return {
        orders: page.orders
          .sort((a, b) => this.getOrderTimestamp(b) - this.getOrderTimestamp(a))
          .map(item => this.normalizeCloudOrder(item))
          .filter(Boolean),
        nextCursor: page.nextCursor,
        hasMore: page.hasMore
      }
    } catch (error) {
      console.error("读取订单失败：", error)
      return {
        orders: [],
        nextCursor: "",
        hasMore: false
      }
    }
  },

  getOrderTimestamp(order) {
    const value = order && (
      order.created_at ||
      order.createdAt ||
      order.updated_at ||
      order.updatedAt ||
      order.order_time ||
      order.orderTime
    )

    if (!value) return 0
    if (typeof value === "number") return value
    if (value && typeof value.seconds === "number") return value.seconds * 1000
    if (value && typeof value._seconds === "number") return value._seconds * 1000
    if (value && typeof value.getTime === "function") return value.getTime()

    const time = new Date(value).getTime()
    return Number.isFinite(time) ? time : 0
  },

  normalizeCloudOrder(order) {
    if (!order) {
      return null
    }

    const id = String(order._id || order.id || "").trim()
    const orderNo = String(order.order_no || order.orderNo || "").trim()
    const title = String(order.product_title || order.title || "").trim()
    const shopName = String(order.shop_name || order.shopName || order.store_name || "店铺").trim()
    const shopId = String(
      order.store_id ||
      order.storeId ||
      order.merchant_id ||
      order.merchantId ||
      order.shop_id ||
      order.shopId ||
      ""
    ).trim()

    if (!id && !orderNo) {
      return null
    }

    const statusKey = this.normalizeStatusKey(order)
    const orderType = this.normalizeOrderType(order)
    const amount = this.normalizePriceText(order.order_amount || order.amount || order.price)
    const productId = this.getOrderProductId(order)

    return {
      id: id || orderNo,
      shopName,
      shopId,
      title: title || "未命名商品",
      sub: String(
        order.product_subtitle ||
        order.productSubtitle ||
        order.spec_text ||
        order.sku_name ||
        order.skuName ||
        order.spec ||
        order.specText ||
        order.goods_spec ||
        order.sub ||
        "单规格"
      ).trim(),
      price: amount,
      timeText: this.normalizeCloudTimeText(order, statusKey),
      orderNo: orderNo || `FC_${id || "ORDER"}`,
      orderType,
      statusKey,
      verifyCode: String(order.verify_code || order.verifyCode || "").trim(),
      productId,
      productImage: this.getSafeImage(order.product_image || order.image || ""),
      reviewCompleted: this.isReviewDone(order),
      purchaseCount: this.normalizePurchaseCount(order.purchase_count || order.purchaseCount || order.buy_count || order.buyCount),
      recommendCount: this.normalizeRecommendCount(
        order.recommend_count ||
        order.recommendCount ||
        order.share_count ||
        order.shareCount
      )
    }
  },

  normalizeStatusKey(order) {
    if (!order) {
      return "to_ship"
    }

    const rawOrderStatus = String(order.order_status || order.orderStatus || "").trim()
    const rawVerifyStatus = String(order.verify_status || order.verifyStatus || "").trim()
    const rawRefundStatus = String(order.refund_status || order.refundStatus || "").trim()
    const rawShippingStatus = String(order.shipping_status || order.shippingStatus || "").trim()
    const rawDeliveryType = String(order.delivery_type || order.deliveryType || "").trim()
    const rawOrderType = String(order.order_type || order.orderType || order.product_type || "").trim()
    const orderStatus = rawOrderStatus.toLowerCase()
    const verifyStatus = rawVerifyStatus.toLowerCase()
    const refundStatus = rawRefundStatus.toLowerCase()
    const shippingStatus = rawShippingStatus.toLowerCase()
    const deliveryType = rawDeliveryType.toLowerCase()
    const orderType = rawOrderType.toLowerCase()

    if (refundStatus === "approved" || orderStatus === "refunded") {
      return "refunded"
    }

    if (
      orderStatus === "refunding" ||
      refundStatus === "requested" ||
      refundStatus === "processing"
    ) {
      return "aftersale"
    }

    if (refundStatus && refundStatus !== "none" && refundStatus !== "rejected") {
      return "aftersale"
    }

    if (orderStatus === "pending_payment" || orderStatus === "unpaid" || orderStatus === "to_pay") {
      return "pending_payment"
    }

    if (orderStatus === "cancelled" || orderStatus === "canceled" || orderStatus === "closed") {
      return "canceled"
    }

    if (verifyStatus === "verified") {
      return "done"
    }

    if (orderStatus === "done" || orderStatus === "completed" || orderStatus === "finished") {
      return "done"
    }

    if (shippingStatus === "received") {
      return "done"
    }

    if (
      verifyStatus === "unused" ||
      orderStatus === "to_verify" ||
      orderStatus === "to_use" ||
      deliveryType === "pickup" ||
      deliveryType === "self_pickup" ||
      orderType === "verify" ||
      orderType === "coupon" ||
      orderType === "onsite"
    ) {
      return "to_verify"
    }

    if (orderStatus === "aftersale") {
      return "aftersale"
    }

    if (shippingStatus === "shipped" || orderStatus === "to_receive") {
      return "to_receive"
    }

    if (orderStatus === "to_ship" || orderStatus === "paid" || orderStatus === "unused") {
      return "to_ship"
    }

    return "to_ship"
  },

  normalizeOrderType(order) {
    const rawType = String(
      order.order_type ||
      order.orderType ||
      order.product_type ||
      order.productType ||
      ""
    ).trim().toLowerCase()
    const deliveryType = String(
      order.delivery_type ||
      order.deliveryType ||
      ""
    ).trim().toLowerCase()

    if (
      deliveryType === "pickup" ||
      deliveryType === "self_pickup" ||
      rawType === "verify" ||
      rawType === "coupon" ||
      rawType === "onsite"
    ) {
      return "verify"
    }

    return "physical"
  },

  normalizePriceText(value) {
    if (typeof value === "number") {
      return `¥${value}`
    }

    const text = String(value || "").trim()
    if (!text) {
      return "¥0"
    }

    return text.includes("¥") ? text : `¥${text}`
  },

  normalizeCloudTimeText(order, statusKey) {
    const rawUpdatedAt = order.updated_at || order.updatedAt || ""
    const rawCreatedAt = order.created_at || order.createdAt || ""
    const source = rawUpdatedAt || rawCreatedAt
    const text = this.formatTimeText(source)

    if (statusKey === "to_verify") {
      return text ? `有效期至 ${text}` : "有效期待补"
    }

    if (statusKey === "to_receive") {
      return text ? `物流更新 ${text}` : "物流更新待补"
    }

    if (statusKey === "aftersale") {
      return text ? `申请时间 ${text}` : "申请时间待补"
    }

    return text ? `下单时间 ${text}` : "下单时间待补"
  },

  formatTimeText(value) {
    if (!value) {
      return ""
    }

    const date = new Date(value)

    if (Number.isNaN(date.getTime())) {
      return String(value)
    }

    const year = date.getFullYear()
    const month = `${date.getMonth() + 1}`.padStart(2, "0")
    const day = `${date.getDate()}`.padStart(2, "0")
    const hour = `${date.getHours()}`.padStart(2, "0")
    const minute = `${date.getMinutes()}`.padStart(2, "0")

    return `${year}-${month}-${day} ${hour}:${minute}`
  },

  buildOrderCardData(order) {
    const statusKey = String(order.statusKey || "")
    const orderType = String(order.orderType || "physical")
    const reviewCompleted = order.reviewCompleted === true
    const productId = this.getOrderProductId(order)

    const orderCard = {
      id: String(order.id || ""),
      shopName: String(order.shopName || ""),
      shopId: String(order.shopId || ""),
      title: String(order.title || ""),
      sub: String(order.sub || ""),
      price: String(order.price || ""),
      image: this.getSafeImage(order.productImage || order.image || ""),
      timeText: this.getOrderTimeText(order),
      orderNo: String(order.orderNo || ""),
      orderType,
      statusKey,
      reviewCompleted,
      statusText: this.getOrderStatusText(statusKey),
      statusTone: this.getOrderStatusTone(statusKey),
      canRecommend: false,
      recommendHint: this.getRecommendHint(statusKey, reviewCompleted, productId),
      actionText: this.getOrderActionText(statusKey, orderType),
      actionTone: this.getOrderActionTone(statusKey, orderType),
      reviewActionText: reviewCompleted ? "去修改评价" : "去评价",
      verifyCode: String(order.verifyCode || ""),
      productId,
      purchaseCount: this.normalizePurchaseCount(order.purchaseCount),
      recommendCount: this.normalizeRecommendCount(order.recommendCount)
    }

    orderCard.needsReview = this.needsReviewOrder(orderCard)
    return orderCard
  },

  normalizePurchaseCount(value) {
    const count = Number(value)
    if (!Number.isFinite(count) || count <= 0) {
      return 1
    }

    return Math.floor(count)
  },

  normalizeRecommendCount(value) {
    const count = Number(value)
    if (!Number.isFinite(count) || count < 0) {
      return 0
    }

    return Math.floor(count)
  },

  getPurchaseCountKey(order) {
    if (!order) {
      return ""
    }

    return String(order.productId || `${order.shopName}_${order.title}` || "").trim()
  },

  attachPurchaseCounts(orders) {
    const list = Array.isArray(orders) ? orders : []
    const countMap = {}

    list.forEach(item => {
      const key = this.getPurchaseCountKey(item)
      if (!key) return
      countMap[key] = (countMap[key] || 0) + 1
    })

    list.forEach(item => {
      const key = this.getPurchaseCountKey(item)
      const sourceCount = this.normalizePurchaseCount(item.purchaseCount)
      item.purchaseCount = Math.max(sourceCount, countMap[key] || 1)
    })
  },

  attachTreasureBoxState(orders, treasureState) {
    const list = Array.isArray(orders) ? orders : []
    const productIdMap = {}
    const orderIdMap = {}

    ;((treasureState && treasureState.productIds) || []).forEach(id => {
      productIdMap[this.normalizeText(id)] = true
    })

    ;((treasureState && treasureState.orderIds) || []).forEach(id => {
      orderIdMap[this.normalizeText(id)] = true
    })

    list.forEach(item => {
      const productId = this.normalizeText(item && item.productId)
      const orderId = this.normalizeText(item && item.id)
      const inTreasureBox = !!(
        (productId && productIdMap[productId]) ||
        (orderId && orderIdMap[orderId])
      )
      item.inTreasureBox = inTreasureBox

      if (inTreasureBox) {
        item.recommendHint = item.productUnavailableText || "已加入藏宝箱"
      }
    })
  },

  buildOrderSummary(orders) {
    const list = Array.isArray(orders) ? orders : []
    return {
      total: list.length,
      active: list.filter(item => this.isActiveStatus(item.statusKey)).length,
      done: list.filter(item => item.statusKey === "done").length,
      toReview: list.filter(item => item.needsReview).length,
      recommendable: list.filter(item => item.canRecommend).length
    }
  },

  getOrderTimeText(order) {
    const statusKey = String(order.statusKey || "")
    const rawTime = String(order.timeText || "")

    if (!rawTime) {
      return "时间待更新"
    }

    if (statusKey === "to_verify") {
      return rawTime.includes("有效期") ? rawTime : `有效期至 ${rawTime}`
    }

    if (statusKey === "to_receive" || statusKey === "aftersale") {
      return rawTime
    }

    return rawTime.includes("下单时间") ? rawTime : `下单时间 ${rawTime}`
  },

  getOrderStatusText(statusKey) {
    const map = {
      to_ship: "待发货",
      to_receive: "待收货",
      to_verify: "待核销",
      pending_payment: "待付款",
      aftersale: "退款处理中",
      refunded: "已退款",
      canceled: "已取消",
      done: "已完成"
    }

    return map[statusKey] || "处理中"
  },

  getOrderStatusTone(statusKey) {
    const map = {
      to_ship: "orange",
      to_receive: "blue",
      to_verify: "green",
      pending_payment: "orange",
      aftersale: "purple",
      refunded: "purple",
      canceled: "purple",
      done: "green"
    }

    return map[statusKey] || "orange"
  },

  canRecommendOrder(statusKey, reviewCompleted, productId, productStatus) {
    return statusKey === "done" &&
      !!productId &&
      reviewCompleted === true &&
      !!(productStatus && productStatus.canPublicRecommend)
  },

  getRecommendHint(statusKey, reviewCompleted, productId, productStatus) {
    if (productId && productStatus && productStatus.canPublicRecommend === false) {
      return this.getProductUnavailableText(productStatus)
    }

    if (this.canRecommendOrder(statusKey, reviewCompleted, productId, productStatus)) {
      return "可推荐"
    }

    if (statusKey === "done" && productId) {
      return "评价后可推荐"
    }

    if (statusKey === "done") {
      return "缺少商品入口"
    }

    return "完成后可推荐"
  },

  needsReviewOrder(order) {
    return !!(
      order &&
      order.statusKey === "done" &&
      order.productId &&
      order.reviewCompleted !== true
    )
  },

  getOrderActionText(statusKey, orderType) {
    if (statusKey === "pending_payment") {
      return "取消订单"
    }

    if (statusKey === "aftersale") {
      return "查看进度"
    }

    if (statusKey === "refunded") {
      return "已退款"
    }

    if (statusKey === "canceled") {
      return "查看详情"
    }

    if (orderType === "verify") {
      return statusKey === "done" ? "查看记录" : "出示核销码"
    }

    const map = {
      to_ship: "提醒发货",
      pending_payment: "去付款",
      to_receive: "查看物流",
      aftersale: "查看售后",
      done: "再来一单"
    }

    return map[statusKey] || "查看详情"
  },

  getOrderActionTone(statusKey, orderType) {
    if (statusKey === "aftersale" || statusKey === "refunded") {
      return "light"
    }

    if (orderType === "verify" && statusKey !== "done") {
      return "primary"
    }

    return "light"
  },

  isActiveStatus(statusKey) {
    return ["pending_payment", "to_ship", "to_receive", "to_verify", "aftersale"].includes(String(statusKey || ""))
  },

  isHistoryStatus(statusKey) {
    return ["done"].includes(String(statusKey || ""))
  },

  switchOrderTab(e) {
    const key = e.currentTarget.dataset.key || "all"
    const nextData = {
      currentOrderTab: key
    }

    if (key !== "history") {
      nextData.historySearchValue = ""
    }

    this.setData(nextData, () => {
      this.updateVisibleOrders()
      this.ensureCurrentViewCoverage(key)
    })
  },

  onHistorySearchInput(e) {
    this.setData(
      {
        historySearchValue: String((e.detail && e.detail.value) || "")
      },
      () => {
        this.updateVisibleOrders()
      }
    )
  },

  onOrderSearchInput(e) {
    const keyword = String((e.detail && e.detail.value) || "")
    this.setData(
      {
        orderSearchValue: keyword
      },
      () => {
        this.updateVisibleOrders()
        this.scheduleCloudOrderSearch(keyword)
      }
    )
  },

  scheduleCloudOrderSearch(keyword) {
    if (this.orderSearchTimer) {
      clearTimeout(this.orderSearchTimer)
    }

    this.orderSearchTimer = setTimeout(() => {
      this.orderSearchTimer = null
      if (String(this.data.orderSearchValue || "") !== String(keyword || "")) return
      this.refreshCloudOrderSearch(keyword)
    }, 350)
  },

  async refreshCloudOrderSearch(keyword) {
    if (String(this.data.orderSearchValue || "") !== String(keyword || "")) return
    if (this.data.isOrderLoading) {
      this.scheduleCloudOrderSearch(keyword)
      return
    }

    await this.syncOrderList()
    if (String(this.data.orderSearchValue || "") !== String(keyword || "")) return
    this.updateVisibleOrders()
    await this.ensureCurrentViewCoverage()
  },

  clearOrderSearch() {
    this.setData(
      {
        orderSearchValue: ""
      },
      () => {
        this.updateVisibleOrders()
        this.scheduleCloudOrderSearch("")
      }
    )
  },

  clearHistorySearch() {
    this.setData(
      {
        historySearchValue: ""
      },
      () => {
        this.updateVisibleOrders()
      }
    )
  },

  matchHistoryKeyword(item, keyword) {
    const text = String(keyword || "").trim().toLowerCase()

    if (!text) {
      return true
    }

    const haystack = [item.title, item.shopName, item.orderNo, item.sub]
      .map(v => String(v || "").toLowerCase())
      .join(" ")

    return haystack.includes(text)
  },

  updateVisibleOrders(append = false) {
    const currentOrderTab = String(this.data.currentOrderTab || "all")
    const orders = this.data.orders || []
    const keyword = String(this.data.orderSearchValue || this.data.historySearchValue || "").trim()

    let visibleOrders = []

    if (currentOrderTab === "recommendable") {
      visibleOrders = orders.filter(item => {
        return item.inTreasureBox ||
          item.canRecommend ||
          (
            item.statusKey === "done" &&
            item.reviewCompleted === true &&
            !!item.productId &&
            !!item.productUnavailableReason
          )
      })
    } else if (currentOrderTab === "to_review") {
      visibleOrders = orders.filter(item => item.needsReview)
    } else if (currentOrderTab === "history") {
      visibleOrders = orders.filter(item => {
        return this.isHistoryStatus(item.statusKey) && this.matchHistoryKeyword(item, keyword)
      })
    } else {
      visibleOrders = orders.filter(item => {
        if (currentOrderTab === "aftersale") {
          return item.statusKey === "aftersale" || item.statusKey === "refunded" || item.statusKey === "canceled"
        }
        return item.statusKey === currentOrderTab
      })
    }

    visibleOrders = visibleOrders.filter(item => this.matchHistoryKeyword(item, keyword))

    const currentCount = append
      ? Math.min((this.data.visibleOrders || []).length + ORDER_PAGE_SIZE, visibleOrders.length)
      : Math.min(ORDER_PAGE_SIZE, visibleOrders.length)

    this.setData({
      visibleOrders: visibleOrders.slice(0, currentCount),
      matchedOrderCount: visibleOrders.length,
      hasMoreOrders: currentCount < visibleOrders.length || this.data.cloudHasMoreOrders
    })
  },

  async ensureCurrentViewCoverage(expectedTab = "") {
    const tab = String(expectedTab || this.data.currentOrderTab || "")
    if (!tab || this.data.isOrderAutoFilling) return
    if (this.data.matchedOrderCount >= ORDER_PAGE_SIZE || !this.data.cloudHasMoreOrders) return

    this.setData({ isOrderAutoFilling: true })
    try {
      let previousCursor = ""
      while (
        String(this.data.currentOrderTab || "") === tab &&
        this.data.matchedOrderCount < ORDER_PAGE_SIZE &&
        this.data.cloudHasMoreOrders
      ) {
        const currentCursor = String(this.data.orderCursor || "")
        if (!currentCursor || currentCursor === previousCursor) break
        previousCursor = currentCursor
        await this.loadMoreOrders()
      }
    } finally {
      this.setData({ isOrderAutoFilling: false })
    }
  },

  async loadMoreOrders() {
    if (this.data.isOrderLoading || !this.data.hasMoreOrders) return
    const hasBufferedOrders = (this.data.visibleOrders || []).length < this.data.matchedOrderCount
    if (hasBufferedOrders) {
      this.updateVisibleOrders(true)
      return
    }
    if (!this.data.cloudHasMoreOrders) return

    this.setData({ isOrderLoading: true })
    try {
      const [orderPage, treasureState] = await Promise.all([
        this.fetchCloudOrders(this.data.orderCursor, this.data.orderSearchValue),
        this.fetchTreasureBoxState()
      ])
      const incomingOrders = orderPage.orders
        .map(item => this.buildOrderCardData(item))
        .filter(Boolean)
      const productStatusMap = await this.fetchGoodsPublicStatusMap(incomingOrders.map(item => item.productId))
      this.attachProductCurrentStatus(incomingOrders, productStatusMap)
      this.attachPurchaseCounts(incomingOrders)
      this.attachTreasureBoxState(incomingOrders, treasureState)

      const orderMap = {}
      ;(this.data.orders || []).concat(incomingOrders).forEach(order => {
        if (order && order.id) orderMap[order.id] = order
      })
      const orders = Object.keys(orderMap)
        .map(key => orderMap[key])
        .sort((a, b) => this.getOrderTimestamp(b) - this.getOrderTimestamp(a))

      this.setData({
        orders,
        orderSummary: this.buildOrderSummary(orders),
        orderCursor: orderPage.nextCursor,
        cloudHasMoreOrders: orderPage.hasMore
      })
      this.updateVisibleOrders(true)
    } finally {
      this.setData({ isOrderLoading: false })
    }
  },

  handleMessageTap() {
    wx.navigateTo({
      url: "/pkg/base/goods_messages/goods_messages",
      fail: () => wx.showToast({ title: "商品消息暂时无法打开", icon: "none" })
    })
  },

  openOrderDetail(e) {
    this.playLightFeedback()

    const id = e.currentTarget.dataset.id || ""

    if (!id) {
      wx.showToast({
        title: "订单不存在",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: `/pkg/base/order_detail/order_detail?id=${id}`
    })
  },

  playLightFeedback() {
    if (!wx.vibrateShort) return

    try {
      wx.vibrateShort({ type: "medium" })
    } catch (error) {
      wx.vibrateShort()
    }
  },

  confirmRequestRefund(e) {
    this.playLightFeedback()

    const id = e.currentTarget.dataset.id || ""
    const order = (this.data.orders || []).find(item => item && item.id === id)

    if (!order) {
      wx.showToast({
        title: "订单不存在",
        icon: "none"
      })
      return
    }

    if (!["to_ship", "to_verify"].includes(order.statusKey)) {
      wx.showToast({
        title: "当前订单暂不支持退款",
        icon: "none"
      })
      return
    }

    wx.showModal({
      title: "申请退款？",
      content: "申请后，商家会处理这笔订单。当前测试阶段退款需人工处理，订单记录会继续保留。",
      cancelText: "取消",
      confirmText: "确认申请",
      success: res => {
        if (!res.confirm) return
        this.requestOrderRefund(order.id)
      }
    })
  },

  async requestOrderRefund(orderId) {
    try {
      await orderRefundService.requestRefund(orderId, "")
      wx.showToast({
        title: "已申请退款",
        icon: "success"
      })
      await this.syncOrderList()
      this.updateVisibleOrders()
    } catch (error) {
      console.error("申请退款失败：", error)
      wx.showToast({
        title: "申请失败，请稍后再试",
        icon: "none"
      })
    }
  },

  confirmCancelUnpaidOrder(e) {
    this.playLightFeedback()

    const id = e.currentTarget.dataset.id || ""
    const order = (this.data.orders || []).find(item => item && item.id === id)

    if (!order || order.statusKey !== "pending_payment") {
      wx.showToast({
        title: "当前订单不能取消",
        icon: "none"
      })
      return
    }

    wx.showModal({
      title: "取消订单？",
      content: "取消后订单记录会保留，不会发起退款。",
      cancelText: "再想想",
      confirmText: "确认取消",
      success: res => {
        if (!res.confirm) return
        this.cancelUnpaidOrder(order.id)
      }
    })
  },

  async cancelUnpaidOrder(orderId) {
    try {
      await orderRefundService.cancelUnpaidOrder(orderId)
      wx.showToast({
        title: "订单已取消",
        icon: "success"
      })
      await this.syncOrderList()
      this.updateVisibleOrders()
    } catch (error) {
      console.error("取消订单失败：", error)
      wx.showToast({
        title: "取消失败，请稍后再试",
        icon: "none"
      })
    }
  },

  openShopProfile(e) {
    this.playLightFeedback()

    const storeId = String(e.currentTarget.dataset.storeid || "").trim()

    if (!storeId) {
      wx.showToast({
        title: "店铺入口待补",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_profile/merchant_profile?public=1&storeId=${encodeURIComponent(storeId)}`
    })
  },

  openOrderReviewEdit(e) {
    this.playLightFeedback()

    const id = e.currentTarget.dataset.id || ""
    const order = this.findOrderById(id)

    if (!id) {
      wx.showToast({
        title: "订单不存在",
        icon: "none"
      })
      return
    }

    const query = [`orderId=${encodeURIComponent(id)}`]
    if (order && order.productId) {
      query.push(`productId=${encodeURIComponent(order.productId)}`)
    }

    wx.navigateTo({
      url: `/pages/review_task/review_task?${query.join("&")}`
    })
  },

  findOrderById(id) {
    const safeId = this.normalizeText(id)
    if (!safeId) return null

    const orders = this.data.orders || []
    const visibleOrders = this.data.visibleOrders || []
    return orders.find(item => item && this.normalizeText(item.id) === safeId) ||
      visibleOrders.find(item => item && this.normalizeText(item.id) === safeId) ||
      null
  },

  confirmRemoveTreasureBoxByTap(e) {
    console.log("[treasure remove tap]", e.currentTarget.dataset)
    this.playLightFeedback()

    const id = e.currentTarget.dataset.id || ""
    const order = this.findOrderById(id)
    console.log("[treasure remove order]", order)

    if (!order) {
      wx.showToast({
        title: "订单不存在",
        icon: "none"
      })
      return
    }

    this.confirmRemoveFromTreasureBox(order)
  },

  putIntoTreasureBox(e) {
    this.playLightFeedback()

    const id = e.currentTarget.dataset.id || ""
    const order = this.findOrderById(id)

    if (order && order.inTreasureBox) {
      this.confirmRemoveFromTreasureBox(order)
      return
    }

    if (order && order.productUnavailableText) {
      wx.showToast({
        title: order.productUnavailableText,
        icon: "none"
      })
      return
    }

    if (this.data.treasureBoxFull) {
      wx.showToast({
        title: "你的藏宝箱已经装不下了",
        icon: "none"
      })
      return
    }

    if (!order || !order.canRecommend) {
      wx.showToast({
        title: "还不能放入藏宝箱",
        icon: "none"
      })
      return
    }

    this.addOrderToTreasureStorage(order)
  },

  confirmRemoveFromTreasureBox(order) {
    console.log("[treasure remove modal]")

    const showRemoveModal = () => {
      wx.showModal({
        title: "移出藏宝箱？",
        content: "移出后，这个商品不会继续展示在你的藏宝箱里。订单和评价记录会保留，你以后也可以重新选择想推荐的商品。",
        cancelText: "取消",
        confirmText: "确认移出",
        success: res => {
          console.log("[treasure remove confirm]", res)
          if (!res.confirm) return
          this.removeOrderFromTreasureBox(order)
        },
        fail: error => {
          console.error("移出藏宝箱弹窗失败：", error)
        }
      })
    }

    if (wx.nextTick) {
      wx.nextTick(showRemoveModal)
    } else {
      setTimeout(showRemoveModal, 0)
    }
  },

  getTreasureOrderMatchKeys(order) {
    return [
      order && order.productId,
      order && order.goodsId,
      order && order.goods_id,
      order && order.id,
      order && order.orderId,
      order && order.order_id,
      order && order.orderNo,
      order && order.order_no
    ].map(value => this.normalizeText(value)).filter(Boolean)
  },

  getTreasureSlotMatchKeys(slot) {
    return [
      slot && slot.productId,
      slot && slot.product_id,
      slot && slot.goodsId,
      slot && slot.goods_id,
      slot && slot.id,
      slot && slot.orderId,
      slot && slot.order_id,
      slot && slot.orderNo,
      slot && slot.order_no
    ].map(value => this.normalizeText(value)).filter(Boolean)
  },

  isSameTreasureGoodsSlot(slot, order) {
    const orderKeys = this.getTreasureOrderMatchKeys(order)
    const slotKeys = this.getTreasureSlotMatchKeys(slot)

    return orderKeys.some(key => slotKeys.includes(key))
  },

  removeTreasureSlotsByOrder(rawSlots, total, order) {
    let removed = false
    const slots = Array.from({ length: total }).map((_, index) => {
      const slot = rawSlots[index] || {}
      if (this.isSameTreasureGoodsSlot(slot, order)) {
        removed = true
        return {}
      }
      return slot
    })

    return {
      slots,
      removed
    }
  },

  async removeOrderFromTreasureBox(order) {
    const fcId = wx.getStorageSync("fc_id") || ""
    if (!fcId) {
      wx.showModal({
        title: "更多功能请先登录",
        content: "",
        confirmText: "去登录",
        cancelText: "先返回",
        success: res => {
          if (!res || !res.confirm) return
          wx.navigateTo({
            url: "/pages/register/register"
          })
        }
      })
      return
    }

    try {
      const res = await db.collection(USER_PROFILES_COLLECTION).where({
        fc_id: fcId
      }).limit(1).get()
      const profile = Array.isArray(res.data) ? res.data[0] : null

      if (!profile || !profile._id) {
        throw new Error("profile not found")
      }

      const rawShowcaseSlots = Array.isArray(profile.treasure_showcase_slots)
        ? profile.treasure_showcase_slots
        : []
      const rawStorageSlots = Array.isArray(profile.treasure_storage_slots)
        ? profile.treasure_storage_slots
        : []
      console.log("[treasure remove before slots]", profile)
      const showcaseResult = this.removeTreasureSlotsByOrder(rawShowcaseSlots, TREASURE_SHOWCASE_LIMIT, order)
      const storageResult = this.removeTreasureSlotsByOrder(rawStorageSlots, TREASURE_STORAGE_LIMIT, order)
      console.log("[treasure remove after slots]", {
        treasure_showcase_slots: showcaseResult.slots,
        treasure_storage_slots: storageResult.slots
      })

      if (!showcaseResult.removed && !storageResult.removed) {
        await this.syncOrderList()
        this.updateVisibleOrders()
        wx.showToast({
          title: "已移出藏宝箱",
          icon: "success"
        })
        return
      }

      await db.collection(USER_PROFILES_COLLECTION).doc(profile._id).update({
        data: {
          treasure_showcase_slots: showcaseResult.slots,
          treasure_storage_slots: storageResult.slots,
          updated_at: new Date()
        }
      })

      wx.showToast({
        title: "已移出藏宝箱",
        icon: "success"
      })

      this.markOrderTreasureBoxState(order, false)
      console.log("[treasure remove success]")

      await this.syncOrderList()
      this.updateVisibleOrders()
    } catch (error) {
      console.error("移出藏宝箱失败：", error)
      wx.showToast({
        title: "移出失败，请稍后再试",
        icon: "none"
      })
    }
  },

  markOrderTreasureBoxState(order, inTreasureBox) {
    const targetKeys = this.getTreasureOrderMatchKeys(order)
    const updateItem = item => {
      const itemKeys = this.getTreasureOrderMatchKeys(item)
      const matched = itemKeys.some(key => targetKeys.includes(key))
      if (!matched) return item
      return Object.assign({}, item, {
        inTreasureBox,
        treasureBoxActionText: inTreasureBox ? "已加入" : "加入藏宝箱",
        recommendHint: inTreasureBox ? (item.productUnavailableText || "已加入藏宝箱") : this.getRecommendHint(
          item.statusKey,
          item.reviewCompleted,
          item.productId,
          item.productCurrentStatus
        )
      })
    }

    this.setData({
      orders: (this.data.orders || []).map(updateItem),
      visibleOrders: (this.data.visibleOrders || []).map(updateItem),
      treasureProductIds: inTreasureBox
        ? this.data.treasureProductIds
        : (this.data.treasureProductIds || []).filter(id => !targetKeys.includes(this.normalizeText(id)))
    })
  },

  buildStorageItemFromOrder(order) {
    return {
      goodsId: order.productId || "",
      title: order.title || "已收藏宝贝",
      image: order.image || "",
      orderId: order.id || "",
      price: order.price || "",
      recommendCount: this.normalizeRecommendCount(order.recommendCount),
      goodsStatus: order.productCurrentStatus && order.productCurrentStatus.status || "",
      goodsVisibility: order.productCurrentStatus && order.productCurrentStatus.visibility || ""
    }
  },

  async addOrderToTreasureStorage(order) {
    const fcId = wx.getStorageSync("fc_id") || ""
    if (!fcId) {
      wx.showModal({
        title: "更多功能请先登录",
        content: "",
        confirmText: "去登录",
        cancelText: "先返回",
        success: res => {
          if (!res || !res.confirm) return
          wx.navigateTo({
            url: "/pages/register/register"
          })
        }
      })
      return
    }

    try {
      const statusMap = await this.fetchGoodsPublicStatusMap([order.productId])
      const productStatus = statusMap[this.normalizeText(order.productId)] || null

      if (!this.canRecommendOrder(order.statusKey, order.reviewCompleted, order.productId, productStatus)) {
        wx.showToast({
          title: this.getProductUnavailableText(productStatus),
          icon: "none"
        })
        return
      }

      const res = await db.collection(USER_PROFILES_COLLECTION).where({
        fc_id: fcId
      }).limit(1).get()
      const profile = Array.isArray(res.data) ? res.data[0] : null
      const storageLimit = this.normalizeSlotLimit(
        profile && profile.treasure_storage_limit,
        DEFAULT_STORAGE_UNLOCKED,
        TREASURE_STORAGE_LIMIT
      )
      const rawStorageSlots = Array.isArray(profile && profile.treasure_storage_slots)
        ? profile.treasure_storage_slots
        : []
      const storageSlots = Array.from({ length: TREASURE_STORAGE_LIMIT }).map((_, index) => rawStorageSlots[index] || {})
      const targetIndex = storageSlots
        .slice(0, storageLimit)
        .findIndex(slot => !this.getSlotProductId(slot))

      if (targetIndex < 0) {
        wx.showToast({
          title: "你的藏宝箱已经装不下了",
          icon: "none"
        })
        return
      }

      storageSlots[targetIndex] = this.buildStorageItemFromOrder(order)

      const data = {
        fc_id: fcId,
        treasure_storage_limit: storageLimit,
        treasure_showcase_limit: this.normalizeSlotLimit(
          profile && profile.treasure_showcase_limit,
          0,
          TREASURE_SHOWCASE_LIMIT
        ),
        treasure_storage_slots: storageSlots,
        updated_at: new Date()
      }

      if (profile && profile._id) {
        await db.collection(USER_PROFILES_COLLECTION).doc(profile._id).update({
          data
        })
      } else {
        await db.collection(USER_PROFILES_COLLECTION).add({
          data
        })
      }

      wx.showToast({
        title: "已放入藏宝箱仓库",
        icon: "success"
      })

      await this.syncOrderList()
      this.updateVisibleOrders()
    } catch (error) {
      console.error("放入藏宝箱失败：", error)
      wx.showToast({
        title: "放入失败",
        icon: "none"
      })
    }
  },

  openOrderAction(e) {
    this.playLightFeedback()

    const id = e.currentTarget.dataset.id || ""

    if (!id) {
      wx.showToast({
        title: "订单不存在",
        icon: "none"
      })
      return
    }

    const order = (this.data.orders || []).find(item => item && item.id === id)

    if (!order) {
      wx.showToast({
        title: "订单不存在",
        icon: "none"
      })
      return
    }

    if (order.statusKey === "pending_payment") {
      this.confirmCancelUnpaidOrder(e)
      return
    }

    if (order.statusKey === "aftersale" || order.statusKey === "refunded") {
      wx.navigateTo({
        url: `/pkg/base/order_detail/order_detail?id=${order.id}`
      })
      return
    }

    if (order.orderType === "verify" && order.statusKey !== "done") {
      wx.navigateTo({
        url: `/pkg/base/order_verify/order_verify?id=${order.id}`
      })
      return
    }

    if (order.statusKey === "done") {
      if (order.productUnavailableText) {
        wx.navigateTo({
          url: `/pkg/base/order_detail/order_detail?id=${order.id}`
        })
        return
      }

      if (order.productId) {
        wx.navigateTo({
          url: `/pages/product/product?id=${order.productId}`
        })
        return
      }

      wx.navigateTo({
        url: `/pkg/base/order_detail/order_detail?id=${order.id}`
      })
      return
    }

    wx.navigateTo({
      url: `/pkg/base/order_detail/order_detail?id=${order.id}`
    })
  }
})
