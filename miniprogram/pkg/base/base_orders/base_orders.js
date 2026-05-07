const db = wx.cloud.database()

const ORDER_SOURCE_LIST = [
  {
    id: "order-1",
    shopName: "雨林甄选",
    title: "香茅草烤鱼套餐",
    sub: "2人份 · 微辣",
    price: "¥128",
    timeText: "2026-03-22 18:30",
    orderNo: "FC202603220001",
    orderType: "physical",
    statusKey: "to_ship",
    verifyCode: "",
    productId: "",
    productImage: "",
    reviewCompleted: false
  },
  {
    id: "order-2",
    shopName: "山野咖啡",
    title: "手冲咖啡体验",
    sub: "单人体验",
    price: "¥39",
    timeText: "2026-03-22 19:10",
    orderNo: "FC202603220002",
    orderType: "verify",
    statusKey: "to_verify",
    verifyCode: "FCV202603220002",
    productId: "",
    productImage: "",
    reviewCompleted: false
  },
  {
    id: "order-3",
    shopName: "版纳器物",
    title: "手作木勺",
    sub: "胡桃木 · 单件",
    price: "¥69",
    timeText: "物流更新 运输中",
    orderNo: "FC202603220003",
    orderType: "physical",
    statusKey: "to_receive",
    verifyCode: "",
    productId: "",
    productImage: "",
    reviewCompleted: false
  },
  {
    id: "order-4",
    shopName: "雨林甄选",
    title: "香料礼盒",
    sub: "售后处理中",
    price: "¥88",
    timeText: "申请时间 2026-03-20",
    orderNo: "FC202603220004",
    orderType: "physical",
    statusKey: "aftersale",
    verifyCode: "",
    productId: "",
    productImage: "",
    reviewCompleted: false
  }
]

Page({
  data: {
    currentOrderTab: "all",
    historySearchValue: "",
    orderTabs: [
      { key: "all", text: "全部" },
      { key: "to_ship", text: "待发货" },
      { key: "to_receive", text: "待收货" },
      { key: "to_verify", text: "待核销" },
      { key: "aftersale", text: "售后" },
      { key: "history", text: "历史订单" }
    ],
    orders: [],
    visibleOrders: []
  },

  async onLoad() {
    await this.syncOrderList()
    this.updateVisibleOrders()
  },

  async onShow() {
    await this.syncOrderList()
    this.updateVisibleOrders()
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
    const reviewStatus = String((order && order.review_status) || "").trim()
    return reviewStatus === "done" || reviewStatus === "reviewed"
  },

  async syncOrderList() {
    const cloudOrders = await this.fetchCloudOrders()
    const sourceList = cloudOrders.length > 0 ? cloudOrders : ORDER_SOURCE_LIST
    const orders = sourceList
      .map(item => this.buildOrderCardData(item))
      .filter(Boolean)

    this.setData({
      orders
    })
  },

  async fetchCloudOrders() {
    const fcId = wx.getStorageSync("fc_id") || ""

    if (!fcId) {
      return []
    }

    try {
      const res = await db.collection("orders").where({
        user_fc_id: fcId
      }).limit(200).get()

      const list = Array.isArray(res.data) ? res.data : []
      return list.map(item => this.normalizeCloudOrder(item)).filter(Boolean)
    } catch (error) {
      console.error("读取订单失败：", error)
      return []
    }
  },

  normalizeCloudOrder(order) {
    if (!order) {
      return null
    }

    const id = String(order._id || order.id || "").trim()
    const orderNo = String(order.order_no || order.orderNo || "").trim()
    const title = String(order.product_title || order.title || "").trim()
    const shopName = String(order.shop_name || order.shopName || order.store_name || "店铺").trim()

    if (!id && !orderNo) {
      return null
    }

    const statusKey = this.normalizeStatusKey(order)
    const orderType = this.normalizeOrderType(order)
    const amount = this.normalizePriceText(order.order_amount || order.amount || order.price)

    return {
      id: id || orderNo,
      shopName,
      title: title || "未命名商品",
      sub: String(order.product_subtitle || order.sub || order.spec_text || "规格待补").trim(),
      price: amount,
      timeText: this.normalizeCloudTimeText(order, statusKey),
      orderNo: orderNo || `FC_${id || "ORDER"}`,
      orderType,
      statusKey,
      verifyCode: String(order.verify_code || order.verifyCode || "").trim(),
      productId: String(order.product_id || order.productId || "").trim(),
      productImage: this.getSafeImage(order.product_image || order.image || ""),
      reviewCompleted: this.isReviewDone(order)
    }
  },

  normalizeStatusKey(order) {
    if (!order) {
      return "to_ship"
    }

    const rawOrderStatus = String(order.order_status || "").trim()
    const rawVerifyStatus = String(order.verify_status || "").trim()
    const rawRefundStatus = String(order.refund_status || "").trim()
    const rawShippingStatus = String(order.shipping_status || "").trim()

    if (rawRefundStatus && rawRefundStatus !== "none") {
      return "aftersale"
    }

    if (rawVerifyStatus === "unused") {
      return "to_verify"
    }

    if (rawVerifyStatus === "verified") {
      return "done"
    }

    if (rawOrderStatus === "to_verify" || rawOrderStatus === "to_use") {
      return "to_verify"
    }

    if (rawOrderStatus === "aftersale") {
      return "aftersale"
    }

    if (rawOrderStatus === "done" || rawOrderStatus === "completed") {
      return "done"
    }

    if (rawShippingStatus === "received") {
      return "done"
    }

    if (rawShippingStatus === "shipped" || rawOrderStatus === "to_receive") {
      return "to_receive"
    }

    if (rawOrderStatus === "to_ship" || rawOrderStatus === "paid" || rawOrderStatus === "unused") {
      return "to_ship"
    }

    return "to_ship"
  },

  normalizeOrderType(order) {
    const rawType = String(order.order_type || order.product_type || "").trim()

    if (rawType === "verify" || rawType === "coupon" || rawType === "onsite") {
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

    return {
      id: String(order.id || ""),
      shopName: String(order.shopName || ""),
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
      actionText: this.getOrderActionText(statusKey, orderType),
      actionTone: this.getOrderActionTone(statusKey, orderType),
      reviewActionText: reviewCompleted ? "去修改评价" : "去评价推荐",
      verifyCode: String(order.verifyCode || ""),
      productId: String(order.productId || "")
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
      aftersale: "售后中",
      done: "已完成"
    }

    return map[statusKey] || "处理中"
  },

  getOrderStatusTone(statusKey) {
    const map = {
      to_ship: "orange",
      to_receive: "blue",
      to_verify: "green",
      aftersale: "purple",
      done: "green"
    }

    return map[statusKey] || "orange"
  },

  getOrderActionText(statusKey, orderType) {
    if (orderType === "verify") {
      return statusKey === "done" ? "查看记录" : "出示核销码"
    }

    const map = {
      to_ship: "提醒发货",
      to_receive: "查看物流",
      aftersale: "查看售后",
      done: "再来一单"
    }

    return map[statusKey] || "查看详情"
  },

  getOrderActionTone(statusKey, orderType) {
    if (orderType === "verify" && statusKey !== "done") {
      return "primary"
    }

    return "light"
  },

  isActiveStatus(statusKey) {
    return ["to_ship", "to_receive", "to_verify", "aftersale"].includes(String(statusKey || ""))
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

  updateVisibleOrders() {
    const currentOrderTab = String(this.data.currentOrderTab || "all")
    const orders = this.data.orders || []
    const keyword = String(this.data.historySearchValue || "").trim()

    let visibleOrders = []

    if (currentOrderTab === "all") {
      visibleOrders = orders.filter(item => this.isActiveStatus(item.statusKey))
    } else if (currentOrderTab === "history") {
      visibleOrders = orders.filter(item => {
        return this.isHistoryStatus(item.statusKey) && this.matchHistoryKeyword(item, keyword)
      })
    } else {
      visibleOrders = orders.filter(item => item.statusKey === currentOrderTab)
    }

    this.setData({
      visibleOrders
    })
  },

  openOrderDetail(e) {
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

  openOrderReviewEdit(e) {
    const id = e.currentTarget.dataset.id || ""

    if (!id) {
      wx.showToast({
        title: "订单不存在",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: `/pages/review_task/review_task?orderId=${id}`
    })
  },

  openOrderAction(e) {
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

    if (order.orderType === "verify" && order.statusKey !== "done") {
      wx.navigateTo({
        url: `/pkg/base/order_verify/order_verify?id=${order.id}`
      })
      return
    }

    if (order.statusKey === "done") {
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