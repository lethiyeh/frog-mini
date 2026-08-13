const userStateService = require("../../../shared/services/user-state-service")
const orderRefundService = require("../services/order-refund-service")
const goodsOrderService = require("../services/goods-order-service")

function getPrivatePageIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const guestId = String(wx.getStorageSync("guest_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()

  return {
    fcId,
    guestId,
    forceVisitorMode,
    canUseFcIdentity: (!!fcId || !!guestId) && !forceVisitorMode
  }
}

Page({
  data: {
    id: "",
    viewer: "user",
    isMerchantView: false,
    shopName: "",
    title: "",
    sub: "",
    price: "",
    unitPriceText: "",
    quantityText: "",
    specLabel: "",
    specNote: "",
    weightText: "",
    salesUnit: "",
    purchaseLimitText: "",
    image: "",
    timeText: "",
    orderNo: "",
    orderType: "physical",
    orderTypeText: "",
    statusKey: "",
    statusText: "",
    statusDesc: "",
    showVerifyCard: false,
    verifyCode: "",
    productId: "",
    reviewCompleted: false,
    canShowReviewAction: false,
    reviewActionText: "",
    canCancelOrder: false,
    canRequestRefund: false,
    isRefunding: false,
    isRefunded: false,
    loading: false
  },

  onLoad(options) {
    if (!this.ensurePrivatePageIdentity("更多功能请先登录")) return

    const id = String((options && options.id) || "").trim()
    const viewer = String((options && options.viewer) || "user").trim() || "user"
    const isMerchantView = viewer === "merchant"

    if (!id) {
      wx.showToast({
        title: "订单不存在",
        icon: "none"
      })
      return
    }

    this.setData({
      id,
      viewer,
      isMerchantView
    })

    this.loadOrderDetail(id)
  },

  onShow() {
    if (!this.ensurePrivatePageIdentity("更多功能请先登录")) return

    if (this.data.id) {
      this.loadOrderDetail(this.data.id)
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

  isReviewDone(order) {
    const reviewStatus = String((order && (order.review_status || order.reviewStatus)) || "").trim().toLowerCase()
    const reviewLevel = String((order && (order.review_level || order.reviewLevel)) || "").trim()
    return !!(order && (
      order.reviewCompleted === true ||
      reviewStatus === "completed" ||
      reviewStatus === "done" ||
      reviewStatus === "reviewed" ||
      !!reviewLevel
    ))
  },

  isSignedTempUrl(src) {
    const text = String(src || "").trim().toLowerCase()
    if (!text) return false
    return /^https?:\/\//.test(text) && (text.includes("sign=") || text.includes("tcb.qcloud.la/"))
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

  getOrderProductId(order) {
    return String(
      (order && (
        order.product_id ||
        order.productId ||
        order.goods_id ||
        order.goodsId ||
        order.goodsCode ||
        order.goods_code ||
        order.product_code ||
        order.productCode ||
        ""
      )) || ""
    ).trim()
  },

  async loadOrderDetail(id) {
    this.setData({
      loading: true
    })

    try {
      const order = await this.fetchOrderById(id)

      if (!order) {
        wx.showToast({
          title: "订单不存在",
          icon: "none"
        })
        return
      }

      const detailData = this.buildDetailData(order)
      this.setData(detailData)
    } catch (error) {
      console.error("读取订单详情失败：", error)

      wx.showToast({
        title: "订单读取失败",
        icon: "none"
      })
    } finally {
      this.setData({
        loading: false
      })
    }
  },

  async fetchOrderById(id) {
    if (!id) return null
    return goodsOrderService.getOrder(id)
  },

  buildDetailData(order) {
    const orderType = this.normalizeOrderType(order)
    const statusKey = this.normalizeStatusKey(order)
    const orderNo = String(order.order_no || order.orderNo || order._id || order.id || "").trim()
    const productId = this.getOrderProductId(order)
    const reviewCompleted = this.isReviewDone(order)
    const canShowReviewAction =
      !this.data.isMerchantView &&
      statusKey === "done" &&
      !!productId &&
      !["aftersale", "refunded", "canceled"].includes(statusKey)
    const verifyCode =
      String(order.verifyCode || order.verify_code || "").trim() ||
      (orderType === "verify" ? this.buildDefaultVerifyCode(orderNo) : "")
    const skuSnapshot = order.sku_snapshot && typeof order.sku_snapshot === "object"
      ? order.sku_snapshot
      : {}
    const quantity = Math.max(1, Math.floor(Number(order.quantity || 1) || 1))
    const salesUnit = String(
      order.sales_unit_snapshot ||
      skuSnapshot.sales_unit ||
      order.sales_unit ||
      order.salesUnit ||
      "件"
    ).trim() || "件"
    const specLabel = String(
      order.sku_label ||
      order.skuLabel ||
      skuSnapshot.label ||
      ""
    ).trim()
    const specNote = String(
      order.spec_note_snapshot ||
      skuSnapshot.spec_note ||
      skuSnapshot.specNote ||
      ""
    ).trim()
    const weight = String(
      order.weight_snapshot ||
      skuSnapshot.weight ||
      ""
    ).trim()
    const weightUnit = String(
      order.weight_unit_snapshot ||
      skuSnapshot.weight_unit ||
      skuSnapshot.weightUnit ||
      ""
    ).trim()
    const purchaseLimitSnapshot = order.purchase_limit_snapshot &&
      typeof order.purchase_limit_snapshot === "object"
      ? order.purchase_limit_snapshot
      : null

    return {
      id: String(order._id || order.id || orderNo),
      shopName: String(
        order.shop_name || order.shopName || order.store_name || "店铺"
      ).trim(),
      title: String(order.product_title || order.title || "未命名商品").trim(),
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
      price: this.normalizePriceText(order.order_amount || order.amount || order.price),
      unitPriceText: this.normalizePriceText(
        order.unit_price || order.unitPrice || skuSnapshot.price || order.price
      ),
      quantityText: `${quantity} ${salesUnit}`,
      specLabel: specLabel || "统一规格",
      specNote,
      weightText: weight ? `${weight}${weightUnit || "kg"}` : "",
      salesUnit,
      purchaseLimitText: this.buildPurchaseLimitText(purchaseLimitSnapshot),
      image: this.getSafeImage(order.product_image || order.image || ""),
      timeText: this.formatTimeText(
        order.created_at || order.createdAt || order.updated_at || order.updatedAt
      ),
      orderNo,
      orderType,
      orderTypeText: this.getOrderTypeText(orderType),
      statusKey,
      statusText: this.getStatusText(statusKey),
      statusDesc: this.getStatusDesc(statusKey, orderType, this.data.isMerchantView),
      showVerifyCard: false,
      verifyCode,
      productId,
      reviewCompleted,
      canShowReviewAction,
      reviewActionText: reviewCompleted ? "修改评价" : "去评价",
      canCancelOrder: statusKey === "pending_payment" && !this.data.isMerchantView,
      canRequestRefund: ["to_ship", "to_verify"].includes(statusKey) && !this.data.isMerchantView,
      isRefunding: statusKey === "aftersale",
      isRefunded: statusKey === "refunded"
    }
  },

  normalizeStatusKey(order) {
    if (!order) {
      return "to_ship"
    }

    const fallbackStatus = String(order.statusKey || "").trim()
    if (fallbackStatus) {
      return fallbackStatus === "to_use" ? "to_verify" : fallbackStatus
    }

    const rawOrderStatus = String(order.order_status || order.orderStatus || "").trim()
    const rawVerifyStatus = String(order.verify_status || order.verifyStatus || "").trim()
    const rawRefundStatus = String(order.refund_status || order.refundStatus || "").trim()
    const rawShippingStatus = String(order.shipping_status || order.shippingStatus || "").trim()

    const orderStatus = rawOrderStatus.toLowerCase()
    const verifyStatus = rawVerifyStatus.toLowerCase()
    const shippingStatus = rawShippingStatus.toLowerCase()
    const refundStatus = rawRefundStatus.toLowerCase()

    if (refundStatus === "approved" || orderStatus === "refunded") return "refunded"
    if (orderStatus === "refunding" || refundStatus === "requested" || refundStatus === "processing") return "aftersale"
    if (refundStatus && refundStatus !== "none" && refundStatus !== "rejected") return "aftersale"
    if (verifyStatus === "unused") return "to_verify"
    if (verifyStatus === "verified") return "done"
    if (orderStatus === "pending_payment" || orderStatus === "unpaid" || orderStatus === "to_pay") return "pending_payment"
    if (orderStatus === "cancelled" || orderStatus === "canceled" || orderStatus === "closed") return "canceled"
    if (orderStatus === "to_verify" || orderStatus === "to_use") return "to_verify"
    if (orderStatus === "aftersale") return "aftersale"
    if (orderStatus === "done" || orderStatus === "completed") return "done"
    if (shippingStatus === "received") return "done"
    if (shippingStatus === "shipped" || orderStatus === "to_receive") return "to_receive"
    if (orderStatus === "to_ship" || orderStatus === "paid" || orderStatus === "unused") return "to_ship"

    return "to_ship"
  },

  normalizeOrderType(order) {
    const rawType = String(
      order.order_type || order.orderType || order.product_type || ""
    ).trim().toLowerCase()
    const deliveryType = String(order.delivery_type || order.deliveryType || "").trim().toLowerCase()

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

  buildPurchaseLimitText(snapshot) {
    if (!snapshot || snapshot.enabled !== true) return ""

    const scopeText = String(snapshot.scope_text || "").trim() || "同一账号"
    const periodMap = {
      daily: "每天",
      monthly: "每月",
      lifetime: "累计"
    }
    const periodText = periodMap[String(snapshot.period || "").trim()] || "累计"
    const total = Math.max(0, Math.floor(Number(snapshot.total_purchase_limit || 0) || 0))
    const perOrder = Math.max(0, Math.floor(Number(snapshot.per_order_limit || 0) || 0))
    const parts = []

    if (total > 0) parts.push(`${scopeText}${periodText}限购 ${total} 件`)
    if (perOrder > 0) parts.push(`每单最多 ${perOrder} 件`)
    return parts.join("，")
  },

  formatTimeText(value) {
    if (!value) {
      return "时间待更新"
    }

    const date = value instanceof Date ? value : new Date(value)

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

  getOrderTypeText(orderType) {
    const map = {
      physical: "实物订单",
      verify: "到店核销订单"
    }

    return map[orderType] || "订单"
  },

  getStatusText(statusKey) {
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

  getStatusDesc(statusKey, orderType, isMerchantView) {
    if (isMerchantView) {
      if (orderType === "verify") {
        const merchantVerifyMap = {
          to_verify: "这笔核销订单还待商户处理，商户侧这里只查看结果。",
          done: "这笔核销订单已经完成，商户侧不处理用户评价。"
        }

        return merchantVerifyMap[statusKey] || "这是商户侧订单详情，只查看订单结果。"
      }

      const merchantPhysicalMap = {
        to_ship: "这笔订单还待商户发货，发货动作请从商户订单页处理。",
        to_receive: "这笔订单已经发出，等待用户确认收货。",
        aftersale: "这笔订单正在售后流程中，后面会继续更新。",
        refunded: "这笔订单已标记退款，当前测试阶段请线下/人工完成退款处理。",
        done: "这笔订单已经完成，商户侧不处理用户评价。"
      }

      return merchantPhysicalMap[statusKey] || "这是商户侧订单详情，只查看订单结果。"
    }

    if (orderType === "verify") {
      const verifyMap = {
        to_verify: "到店后出示核销码，商家扫码后就会完成核销。",
        aftersale: "退款申请已提交，当前测试阶段退款需人工处理。",
      refunded: "这笔订单已退款，订单记录继续保留。",
      canceled: "这笔订单已取消，订单记录继续保留。",
      done: "这笔订单已经完成核销，现在可以继续补充或修改评价。"
      }

      return verifyMap[statusKey] || "这是一笔到店核销订单，后面会继续接使用记录。"
    }

    const physicalMap = {
      to_ship: "商家还在准备中，等发出后你就能看到物流。",
      to_receive: "商家已经发出，确认收货后，这笔订单就会完成。",
      pending_payment: "这笔订单还没有付款，可以直接取消。",
      aftersale: "退款申请已提交，商家会处理这笔订单。当前测试阶段退款需人工处理。",
      refunded: "这笔订单已退款，订单记录继续保留。",
      canceled: "这笔订单已取消，订单记录继续保留。",
      done: "这笔订单已经完成，现在可以补一条真实评价，也可以回来修改。"
    }

    return physicalMap[statusKey] || "这笔订单正在处理中，后面会继续更新。"
  },

  buildDefaultVerifyCode(orderNo) {
    if (!orderNo) {
      return ""
    }

    return `FCV_${orderNo}`
  },

  async refreshPendingReviewCount() {
    try {
      await userStateService.refreshUserState()
    } catch (error) {
      console.error("刷新待评价数量失败：", error)
    }
  },

  playLightFeedback() {
    if (typeof wx === "undefined" || typeof wx.vibrateShort !== "function") return

    try {
      wx.vibrateShort({
        type: "medium"
      })
    } catch (error) {
      wx.vibrateShort()
    }
  },

  async handleConfirmReceive() {
    this.playLightFeedback()

    if (this.data.isMerchantView) {
      wx.showToast({
        title: "商户侧不能确认收货",
        icon: "none"
      })
      return
    }

    const id = String(this.data.id || "").trim()

    if (!id) {
      wx.showToast({
        title: "订单不存在",
        icon: "none"
      })
      return
    }

    if (this.data.statusKey !== "to_receive") {
      wx.showToast({
        title: "当前订单还不能确认收货",
        icon: "none"
      })
      return
    }

    wx.showModal({
      title: "确认收货",
      content: "确认后，这笔订单会进入“已完成”，并进入待评价。",
      confirmText: "确认收货",
      success: async (res) => {
        if (!res.confirm) return

        wx.showLoading({
          title: "正在确认",
          mask: true
        })

        try {
          await goodsOrderService.confirmReceive(id)

          await this.refreshPendingReviewCount()

          wx.showToast({
            title: "已确认收货",
            icon: "success"
          })

          this.loadOrderDetail(id)
        } catch (error) {
          console.error("确认收货失败：", error)

          wx.showToast({
            title: "确认失败",
            icon: "none"
          })
        } finally {
          wx.hideLoading()
        }
      }
    })
  },

  handleCheckLogistics() {
    this.playLightFeedback()

    wx.showToast({
      title: "后面接物流详情",
      icon: "none"
    })
  },

  handleAftersale() {
    this.playLightFeedback()

    wx.showToast({
      title: "后面接售后申请",
      icon: "none"
    })
  },

  handleRequestRefund() {
    this.playLightFeedback()

    if (this.data.isMerchantView) return

    const id = String(this.data.id || "").trim()
    if (!id || !this.data.canRequestRefund) {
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
      success: async res => {
        if (!res.confirm) return
        try {
          await orderRefundService.requestRefund(id, "")
          wx.showToast({
            title: "已申请退款",
            icon: "success"
          })
          this.loadOrderDetail(id)
        } catch (error) {
          console.error("申请退款失败：", error)
          wx.showToast({
            title: "申请失败，请稍后再试",
            icon: "none"
          })
        }
      }
    })
  },

  handleCancelOrder() {
    this.playLightFeedback()

    if (this.data.isMerchantView) return

    const id = String(this.data.id || "").trim()
    if (!id || !this.data.canCancelOrder) {
      wx.showToast({
        title: "当前订单不能取消",
        icon: "none"
      })
      return
    }

    wx.showModal({
      title: "取消订单？",
      content: "取消后订单记录会保留，不需要退款。",
      cancelText: "再想想",
      confirmText: "确认取消",
      success: async res => {
        if (!res.confirm) return
        try {
          await orderRefundService.cancelUnpaidOrder(id)
          wx.showToast({
            title: "订单已取消",
            icon: "success"
          })
          this.loadOrderDetail(id)
        } catch (error) {
          console.error("取消订单失败：", error)
          wx.showToast({
            title: "取消失败，请稍后再试",
            icon: "none"
          })
        }
      }
    })
  },

  handleShowVerify() {
    this.playLightFeedback()

    if (this.data.isMerchantView) {
      wx.showToast({
        title: "商户侧不走用户核销凭证入口",
        icon: "none"
      })
      return
    }

    const id = String(this.data.id || "").trim()

    if (!id) {
      wx.showToast({
        title: "订单不存在",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: `/pkg/base/order_verify/order_verify?id=${id}`
    })
  },

  openProductDetail() {
    this.playLightFeedback()

    const productId = String(this.data.productId || "").trim()
    const orderId = String(this.data.id || "").trim()

    if (!productId) {
      wx.showToast({
        title: "订单缺少商品ID",
        icon: "none"
      })
      return
    }

    const query = [
      `id=${encodeURIComponent(productId)}`,
      `productId=${encodeURIComponent(productId)}`,
      "source=order"
    ]

    if (orderId) {
      query.push(`orderId=${encodeURIComponent(orderId)}`)
    }

    wx.navigateTo({
      url: `/pkgTreasure/pages/product/product?${query.join("&")}`
    })
  },

  openOrderConversation() {
    this.playLightFeedback()
    if (this.data.isMerchantView) return
    const orderId = String(this.data.id || "").trim()
    if (!orderId) {
      wx.showToast({ title: "订单不存在", icon: "none" })
      return
    }
    wx.navigateTo({
      url: `/pkgBubble/pages/private_chat/private_chat?orderId=${encodeURIComponent(orderId)}`
    })
  },

  handleEvaluate() {
    this.playLightFeedback()

    if (this.data.isMerchantView) {
      wx.showToast({
        title: "商户侧不能修改用户评价",
        icon: "none"
      })
      return
    }

    const id = String(this.data.id || "").trim()
    const productId = String(this.data.productId || "").trim()

    if (!id || !productId || !this.data.canShowReviewAction) {
      wx.showToast({
        title: "当前订单不能评价",
        icon: "none"
      })
      return
    }

    const query = [
      `orderId=${encodeURIComponent(id)}`,
      `id=${encodeURIComponent(id)}`,
      `productId=${encodeURIComponent(productId)}`,
      "source=order_detail",
      `mode=${this.data.reviewCompleted ? "edit" : "create"}`
    ]

    wx.navigateTo({
      url: `/pages/review_task/review_task?${query.join("&")}`
    })
  }
})
