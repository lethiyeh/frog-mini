const merchantCloudService = require("../../services/merchant-cloud-service")
const orderRefundService = require("../../services/order-refund-service")
const orderVerifyService = require("../../services/order-verify-service")
const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")

const db = wx.cloud.database()
const ORDERS_COLLECTION = "orders"

const STATUS_TABS = [
  { key: "all", label: "全部" },
  { key: "pending_pay", label: "待付款" },
  { key: "pending_process", label: "待处理" },
  { key: "pending_ship", label: "待发货" },
  { key: "pending_pickup", label: "待自提" },
  { key: "refunding", label: "退款中" },
  { key: "refunded", label: "已退款" },
  { key: "finished", label: "已完成" },
  { key: "canceled", label: "已取消" }
]

function normalizeText(value) {
  return String(value || "").trim()
}

function getPrivateIdentity() {
  const fcId = normalizeText(wx.getStorageSync("fc_id"))
  const forceVisitorMode = userStateService.isForceVisitorMode()
  const activeSubject = activeSubjectService.readActiveSubject()
  const isPartnerSubject = activeSubjectService.isEntitySubject(activeSubject) ||
    activeSubjectService.isStoreSubject(activeSubject)
  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: (!!fcId || isPartnerSubject) && !forceVisitorMode
  }
}

function normalizeNumber(value) {
  if (value === null || value === undefined) return 0
  const text = String(value).replace(/[^\d.-]/g, "")
  const num = Number(text)
  return Number.isFinite(num) ? num : 0
}

function formatMoney(value) {
  return normalizeNumber(value).toFixed(2)
}

function toTimestamp(value) {
  if (!value) return 0
  if (typeof value === "number") return value
  if (value && typeof value.seconds === "number") return value.seconds * 1000
  if (value && typeof value._seconds === "number") return value._seconds * 1000
  if (value && typeof value.getTime === "function") return value.getTime()
  const time = new Date(value).getTime()
  return Number.isFinite(time) ? time : 0
}

function formatDateTime(value) {
  const time = toTimestamp(value)
  if (!time) return "时间未记录"

  const date = new Date(time)
  const pad = num => String(num).padStart(2, "0")
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
}

function isToday(value) {
  const time = toTimestamp(value)
  if (!time) return false

  const now = new Date()
  const target = new Date(time)
  return now.getFullYear() === target.getFullYear() &&
    now.getMonth() === target.getMonth() &&
    now.getDate() === target.getDate()
}

function getOrderId(order) {
  return normalizeText(order && (order._id || order.id || order.order_id || order.orderId || order.order_no || order.orderNo))
}

function getOrderTime(order) {
  return order.order_time || order.orderTime || order.created_at || order.createdAt || order.paid_at || order.payTime || order.updateTime || order.updated_at
}

function getProductName(order) {
  return normalizeText(
    order.goods_name ||
    order.goodsName ||
    order.product_name ||
    order.productName ||
    order.title ||
    order.name
  ) || "未命名商品"
}

function getProductImage(order) {
  const imageUrls = Array.isArray(order.image_urls)
    ? order.image_urls
    : (Array.isArray(order.imageUrls) ? order.imageUrls : [])
  return normalizeText(
    imageUrls[0] ||
    order.goods_image ||
    order.goodsImage ||
    order.product_image ||
    order.productImage ||
    order.cover_url ||
    order.coverUrl
  )
}

function getBuyerName(order) {
  return normalizeText(
    order.buyer_name ||
    order.buyerName ||
    order.user_nickname ||
    order.userNickname ||
    order.nickname ||
    order.contact_name ||
    order.contactName
  ) || "匿名买家"
}

function getBuyerFcId(order) {
  return normalizeText(order.user_fc_id || order.userFcId || order.buyer_fc_id || order.buyerFcId || order.fc_id || order.fcId)
}

function getDeliveryLabel(order) {
  const type = normalizeText(order.delivery_type || order.deliveryType || order.fulfillment_type || order.fulfillmentType || order.shipping_type || order.shippingType)
  const orderType = normalizeText(order.order_type || order.orderType || order.product_type || order.productType).toLowerCase()
  const verifyStatus = normalizeText(order.verify_status || order.verifyStatus).toLowerCase()
  const orderStatus = normalizeText(order.order_status || order.orderStatus || order.status).toLowerCase()
  if (type === "pickup" || type === "self_pickup" || type === "到店自提") return "到店自提"
  if (orderType === "verify" || verifyStatus === "unused" || orderStatus === "to_verify") return "到店自提"
  if (type === "express" || type === "shipping" || type === "快递") return "快递发货"
  if (type === "offline" || type === "verify" || type === "核销") return "线下核销"
  return "履约待确认"
}

function getStatusKey(order) {
  const refundStatus = normalizeText(order.refund_status || order.refundStatus || order.after_sale_status || order.afterSaleStatus).toLowerCase()
  const status = normalizeText(order.order_status || order.orderStatus || order.status).toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_")
  const orderType = normalizeText(order.order_type || order.orderType || order.product_type || order.productType).toLowerCase()
  const shippingStatus = normalizeText(order.shipping_status || order.shippingStatus).toLowerCase()
  const verifyStatus = normalizeText(order.verify_status || order.verifyStatus).toLowerCase()
  if (refundStatus === "approved" || status === "refunded") return "refunded"
  if (status === "refunding" || refundStatus === "requested" || refundStatus === "processing") return "refunding"
  if (status === "canceled" || status === "cancelled" || status === "closed" || status === "已取消" || status === "已关闭") return "canceled"
  if (refundStatus && refundStatus !== "none" && refundStatus !== "rejected") return "refunding"

  const payStatus = normalizeText(order.pay_status || order.payStatus || order.payment_status || order.paymentStatus).toLowerCase()
  const delivery = getDeliveryLabel(order)

  if (status === "pending_pay" || status === "unpaid" || payStatus === "unpaid" || status === "待付款") return "pending_pay"
  if (status === "finished" || status === "completed" || status === "done" || status === "已完成") return "finished"
  if (
    delivery === "到店自提" ||
    orderType === "verify" ||
    status === "to_verify" ||
    status === "pending_pickup" ||
    verifyStatus === "unused" ||
    status === "待自提"
  ) return "pending_pickup"
  if (
    (status === "pending_ship" || status === "to_ship" || status === "paid" || status === "待发货") &&
    orderType !== "verify" &&
    delivery !== "到店自提" &&
    (shippingStatus === "pending" || !shippingStatus)
  ) return "pending_ship"
  return "pending_process"
}

function getStatusLabel(key) {
  const map = {
    pending_pay: "待付款",
    pending_process: "待处理",
    pending_ship: "待发货",
    pending_pickup: "待自提",
    refunding: "退款申请",
    refunded: "已退款",
    finished: "已完成",
    canceled: "已取消"
  }
  return map[key] || "待处理"
}

function getPrimaryAction(statusKey) {
  if (statusKey === "refunding") return "同意退款"
  const map = {
    pending_pay: "提醒付款",
    pending_process: "处理订单",
    pending_ship: "发货",
    pending_pickup: "核销订单",
    refunded: "查看详情",
    finished: "查看详情",
    canceled: "查看详情"
  }
  return map[statusKey] || "查看详情"
}

function normalizeOrder(order) {
  const statusKey = getStatusKey(order)
  const hasPrimaryOperation = !["refunded", "finished", "canceled"].includes(statusKey)
  const amount = order.pay_amount || order.payAmount || order.total_amount || order.totalAmount || order.order_amount || order.orderAmount || order.amount || order.price
  const orderTime = getOrderTime(order)
  const orderId = getOrderId(order) || `order_${Date.now()}`
  const shortNo = normalizeText(order.order_no || order.orderNo || orderId).slice(-10)

  return {
    id: orderId,
    shortNo: shortNo ? `#${shortNo}` : "#未编号",
    statusKey,
    statusLabel: getStatusLabel(statusKey),
    statusClass: `status-${statusKey}`,
    primaryAction: getPrimaryAction(statusKey),
    hasPrimaryOperation,
    canApproveRefund: statusKey === "refunding",
    goodsName: getProductName(order),
    goodsImage: getProductImage(order),
    specText: normalizeText(order.product_subtitle || order.productSubtitle || order.spec_text || order.sku_name || order.skuName || order.spec || order.specText || order.goods_spec) || "单规格",
    quantity: normalizeNumber(order.quantity || order.count || order.num) || 1,
    amountText: formatMoney(amount),
    buyerName: getBuyerName(order),
    buyerFcId: getBuyerFcId(order),
    deliveryLabel: getDeliveryLabel(order),
    orderTimeText: formatDateTime(orderTime),
    timestamp: toTimestamp(orderTime),
    imageText: getProductName(order).slice(0, 1),
    note: normalizeText(order.buyer_note || order.buyerNote || order.remark || order.note),
    rewardText: normalizeText(order.reward_text || order.rewardText || order.recommend_reward_text || order.recommendRewardText) || "",
    isDemo: order.isDemo === true
  }
}

function buildDemoCustomerOrders(options = {}) {
  const count = Math.max(1, Math.min(3, Number(options.count || 1)))
  const buyerFcId = normalizeText(options.buyerFcId)
  const buyerName = normalizeText(options.buyerName) || "演示申请人"
  const productName = normalizeText(options.productName) || "演示商品"
  const statusList = ["finished", "pending_ship", "finished"]
  const priceList = [68, 136, 99]

  return Array.from({ length: count }).map((_, index) => normalizeOrder({
    _id: `demo-referrer-order-${buyerFcId}-${index + 1}`,
    order_no: `DEMO-${String(index + 1).padStart(2, "0")}-${buyerFcId.slice(-3) || "001"}`,
    order_status: statusList[index],
    pay_status: "paid",
    goods_name: index === 0 ? productName : `${productName} · 第${index + 1}次购买`,
    sku_name: "标准规格",
    quantity: index + 1,
    pay_amount: priceList[index],
    buyer_name: buyerName,
    buyer_fc_id: buyerFcId,
    delivery_type: index === 1 ? "express" : "pickup",
    order_time: Date.now() - (index + 1) * 24 * 60 * 60 * 1000,
    isDemo: true
  }))
}

function dedupeOrders(list) {
  const map = {}
  ;(list || []).forEach(item => {
    const id = getOrderId(item)
    if (!id) return
    map[id] = item
  })
  return Object.keys(map).map(key => map[key])
}

async function queryOrdersByField(field, storeId) {
  try {
    const res = await db.collection(ORDERS_COLLECTION).where({ [field]: storeId }).limit(200).get()
    return {
      data: Array.isArray(res.data) ? res.data : [],
      failed: false
    }
  } catch (error) {
    console.error(`读取商家订单失败：${field}`, error)
    return {
      data: [],
      failed: true
    }
  }
}

Page({
  data: {
    statusTabs: STATUS_TABS,
    activeStatus: "pending_process",
    searchKeyword: "",
    orders: [],
    filteredOrders: [],
    stats: {
      todayCount: 0,
      pendingProcessCount: 0,
      pendingShipCount: 0,
      pendingPickupCount: 0,
      refundingCount: 0,
      todayIncome: "0.00"
    },
    tabCounts: {},
    hasStoreContext: false,
    emptyTitle: "暂无订单",
    emptyDesc: "有买家下单后，会在这里处理发货、自提和售后。",
    loading: true,
    verifyDialogVisible: false,
    verifyingOrderId: "",
    verifyCodeInput: "",
    buyerFilterActive: false,
    buyerFilterFcId: "",
    buyerFilterName: "",
    usingDemoCustomerOrders: false
  },

  async onLoad(options = {}) {
    const buyerFilterFcId = normalizeText(options.buyerFcId)
    const buyerFilterName = normalizeText(decodeURIComponent(options.buyerName || ""))
    const usingDemoCustomerOrders = normalizeText(options.demo) === "1"
    this.setData({
      activeStatus: buyerFilterFcId ? "all" : this.data.activeStatus,
      buyerFilterActive: !!buyerFilterFcId,
      buyerFilterFcId,
      buyerFilterName,
      usingDemoCustomerOrders
    })

    if (!await this.ensureMerchantAccess()) return

    if (usingDemoCustomerOrders && buyerFilterFcId) {
      const orders = buildDemoCustomerOrders({
        count: options.demoOrderCount,
        buyerFcId: buyerFilterFcId,
        buyerName: buyerFilterName,
        productName: decodeURIComponent(options.demoProductName || "")
      })
      this.setData({
        orders,
        hasStoreContext: true,
        loading: false
      }, () => {
        this.refreshStats()
        this.applyFilters()
      })
      return
    }

    this.loadOrders()
  },

  async loadOrders() {
    if (!await this.ensureMerchantAccess()) return

    this.setData({ loading: true })
    const storeId = merchantCloudService.getLocalMerchantId()

    if (!storeId) {
      this.showEmptyOrders({
        hasStoreContext: false,
        title: "暂无订单",
        desc: "还没有锁定当前店铺，请先进入店铺后再查看订单。"
      })
      return
    }

    const fields = ["store_id", "merchant_id", "storeId", "merchantId", "merchant_store_id", "merchantStoreId"]
    const results = await Promise.all(fields.map(field => queryOrdersByField(field, storeId)))
    const hasReadError = results.some(item => item && item.failed)
    const buyerFilterFcId = normalizeText(this.data.buyerFilterFcId)
    const cloudOrders = dedupeOrders([].concat(...results.map(item => item.data || [])))
      .map(normalizeOrder)
      .filter(order => !buyerFilterFcId || normalizeText(order.buyerFcId) === buyerFilterFcId)
      .sort((a, b) => b.timestamp - a.timestamp)

    if (!cloudOrders.length) {
      this.showEmptyOrders({
        hasStoreContext: true,
        title: hasReadError ? "订单读取失败" : "暂无订单",
        desc: hasReadError
          ? "当前没有读到订单，请稍后重试。"
          : "有买家下单后，会在这里处理发货、自提和售后。"
      })
      return
    }

    this.setData({
      orders: cloudOrders,
      hasStoreContext: true,
      loading: false
    }, () => {
      this.refreshStats()
      this.applyFilters()
    })
  },

  async ensureMerchantAccess() {
    const identity = getPrivateIdentity()
    if (!identity.canUseFcIdentity) {
      this.showIdentityGuide("更多功能请先登录", identity)
      this.showEmptyOrders({
        hasStoreContext: false,
        title: "更多功能请先登录",
        desc: "更多功能请先登录"
      })
      return false
    }

    const profile = await merchantCloudService.getMerchantProfile()
    if (profile) return true

    this.showMerchantRequiredGuide()
    this.showEmptyOrders({
      hasStoreContext: false,
      title: "需要商户身份",
      desc: "开通商户身份后，才能查看商户订单。"
    })
    return false
  },

  showIdentityGuide(message, identity = getPrivateIdentity()) {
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
  },

  showMerchantRequiredGuide() {
    wx.showModal({
      title: "需要商户身份",
      content: "开通商户身份后，才能查看商户订单。",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去开通",
      success: res => {
        if (res.confirm) {
          wx.navigateTo({ url: "/pkgBase/pages/merchant_store_create/merchant_store_create" })
          return
        }
        wx.navigateBack()
      }
    })
  },

  showEmptyOrders(options = {}) {
    this.setData({
      orders: [],
      filteredOrders: [],
      hasStoreContext: options.hasStoreContext === true,
      emptyTitle: options.title || "暂无订单",
      emptyDesc: options.desc || "有买家下单后，会在这里处理发货、自提和售后。",
      loading: false,
      stats: {
        todayCount: 0,
        pendingProcessCount: 0,
        pendingShipCount: 0,
        pendingPickupCount: 0,
        refundingCount: 0,
        todayIncome: "0.00"
      }
    }, () => {
      this.refreshStats()
    })
  },

  refreshStats() {
    const orders = this.data.orders || []
    const tabCounts = { all: orders.length }
    let todayCount = 0
    let todayIncome = 0

    STATUS_TABS.forEach(tab => {
      if (tab.key !== "all") tabCounts[tab.key] = 0
    })

    orders.forEach(order => {
      tabCounts[order.statusKey] = (tabCounts[order.statusKey] || 0) + 1
      if (isToday(order.timestamp)) {
        todayCount += 1
        todayIncome += normalizeNumber(order.amountText)
      }
    })

    this.setData({
      tabCounts,
      statusTabs: STATUS_TABS.map(tab => Object.assign({}, tab, {
        count: tabCounts[tab.key] || 0
      })),
      stats: {
        todayCount,
        pendingProcessCount: tabCounts.pending_process || 0,
        pendingShipCount: tabCounts.pending_ship || 0,
        pendingPickupCount: tabCounts.pending_pickup || 0,
        refundingCount: tabCounts.refunding || 0,
        todayIncome: formatMoney(todayIncome)
      }
    })
  },

  applyFilters() {
    const keyword = normalizeText(this.data.searchKeyword).toLowerCase()
    const activeStatus = this.data.activeStatus
    const filteredOrders = (this.data.orders || []).filter(order => {
      const matchStatus = activeStatus === "all" || order.statusKey === activeStatus
      const haystack = [
        order.shortNo,
        order.goodsName,
        order.buyerName,
        order.buyerFcId,
        order.deliveryLabel
      ].join(" ").toLowerCase()
      return matchStatus && (!keyword || haystack.indexOf(keyword) !== -1)
    })

    this.setData({ filteredOrders })
  },

  handleSearchInput(e) {
    this.setData({ searchKeyword: e.detail.value || "" }, () => this.applyFilters())
  },

  handleStatusTap(e) {
    const key = normalizeText(e.currentTarget.dataset.key)
    if (!key) return
    this.setData({ activeStatus: key }, () => this.applyFilters())
  },

  handleFilterTap() {
    wx.showToast({
      title: "筛选面板下一步接入",
      icon: "none"
    })
  },

  handleManageTap() {
    wx.showToast({
      title: "批量处理下一步接入",
      icon: "none"
    })
  },

  openOrderConversations() {
    if (!getPrivateIdentity().canUseFcIdentity) {
      this.showIdentityGuide("请先进入已授权的合作伙伴身份")
      return
    }
    wx.navigateTo({
      url: "/pkgBubble/pages/order_conversations/order_conversations"
    })
  },

  noop() {},

  handleOrderTap(e) {
    if (!getPrivateIdentity().canUseFcIdentity) {
      this.showIdentityGuide("更多功能请先登录")
      return
    }

    const orderId = normalizeText(e.currentTarget.dataset.id)
    if (!orderId) return
    const order = (this.data.orders || []).find(item => item.id === orderId)
    if (order && order.isDemo) {
      wx.showModal({
        title: order.shortNo,
        content: `${order.goodsName}\n数量：${order.quantity} 件\n实付：¥${order.amountText}\n状态：${order.statusLabel}\n本条为本地演示订单，不写入云数据库。`,
        showCancel: false,
        confirmText: "知道了"
      })
      return
    }
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_order_detail/merchant_order_detail?id=${encodeURIComponent(orderId)}`
    })
  },

  handlePrimaryAction(e) {
    if (!getPrivateIdentity().canUseFcIdentity) {
      this.showIdentityGuide("更多功能请先登录")
      return
    }

    const action = normalizeText(e.currentTarget.dataset.action)
    const orderId = normalizeText(e.currentTarget.dataset.id)

    if (action === "同意退款" && orderId) {
      this.confirmApproveRefund(orderId)
      return
    }

    if (action.indexOf("核销") !== -1 && orderId) {
      this.openVerifyDialog(orderId)
      return
    }

    wx.showToast({
      title: `${action || "操作"}下一步接入`,
      icon: "none"
    })
  },

  openVerifyDialog(orderId) {
    this.setData({
      verifyDialogVisible: true,
      verifyingOrderId: orderId,
      verifyCodeInput: ""
    })
  },

  closeVerifyDialog() {
    this.setData({
      verifyDialogVisible: false,
      verifyingOrderId: "",
      verifyCodeInput: ""
    })
  },

  handleVerifyCodeInput(e) {
    this.setData({
      verifyCodeInput: e.detail.value || ""
    })
  },

  async confirmVerifyOrder() {
    const orderId = normalizeText(this.data.verifyingOrderId)
    const verifyCode = normalizeText(this.data.verifyCodeInput)

    if (!orderId) {
      wx.showToast({
        title: "订单不存在",
        icon: "none"
      })
      return
    }

    if (!verifyCode) {
      wx.showToast({
        title: "请输入核销码",
        icon: "none"
      })
      return
    }

    wx.showLoading({
      title: "核销中...",
      mask: true
    })

    try {
      await orderVerifyService.verifyOrder(orderId, verifyCode)
      wx.showToast({
        title: "核销成功",
        icon: "success"
      })
      this.closeVerifyDialog()
      this.loadOrders()
    } catch (error) {
      console.error("商品订单核销失败：", error)
      wx.showToast({
        title: error && error.message ? error.message : "核销失败，请稍后再试",
        icon: "none"
      })
    } finally {
      wx.hideLoading()
    }
  },

  confirmApproveRefund(orderId) {
    wx.showModal({
      title: "同意退款？",
      content: "同意后订单会标记为已退款。当前测试阶段请线下/人工完成退款处理。",
      cancelText: "取消",
      confirmText: "同意退款",
      success: async res => {
        if (!res.confirm) return
        try {
          await orderRefundService.approveRefund(orderId)
          wx.showToast({
            title: "退款已标记",
            icon: "success"
          })
          this.loadOrders()
        } catch (error) {
          console.error("同意退款失败：", error)
          wx.showToast({
            title: "处理失败，请稍后再试",
            icon: "none"
          })
        }
      }
    })
  }
})
