const orderRefundService = require("../../services/order-refund-service")
const orderVerifyService = require("../../services/order-verify-service")
const merchantCloudService = require("../../services/merchant-cloud-service")
const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")

const db = wx.cloud.database()
const ORDERS_COLLECTION = "orders"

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

function getOrderId(order) {
  return normalizeText(order && (order._id || order.id || order.order_id || order.orderId || order.order_no || order.orderNo))
}

function getOrderTime(order) {
  return order.order_time || order.orderTime || order.created_at || order.createdAt || order.paid_at || order.payTime || order.updateTime || order.updated_at
}

function getProductName(order) {
  return normalizeText(order.goods_name || order.goodsName || order.product_name || order.productName || order.title || order.name) || "未命名商品"
}

function getProductImage(order) {
  const imageUrls = Array.isArray(order.image_urls)
    ? order.image_urls
    : (Array.isArray(order.imageUrls) ? order.imageUrls : [])
  return normalizeText(imageUrls[0] || order.goods_image || order.goodsImage || order.product_image || order.productImage || order.cover_url || order.coverUrl)
}

function getBuyerName(order) {
  return normalizeText(order.buyer_name || order.buyerName || order.user_nickname || order.userNickname || order.nickname || order.contact_name || order.contactName) || "匿名买家"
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
  if (delivery === "到店自提" || orderType === "verify" || status === "to_verify" || status === "pending_pickup" || verifyStatus === "unused" || status === "待自提") return "pending_pickup"
  if (
    (status === "pending_ship" || status === "to_ship" || status === "paid" || status === "待发货") &&
    orderType !== "verify" &&
    delivery !== "到店自提" &&
    (shippingStatus === "pending" || !shippingStatus)
  ) return "pending_ship"
  if (delivery === "到店自提" && (status === "pending_process" || status === "待处理")) return "pending_pickup"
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

function getPrimaryAction(statusKey, deliveryLabel) {
  if (statusKey === "refunding") return "同意退款"
  if (statusKey === "pending_process" && deliveryLabel === "到店自提") return "核销订单"
  const map = {
    pending_pay: "提醒付款",
    pending_process: "处理订单",
    pending_ship: "填写发货",
    pending_pickup: "核销订单",
    refunded: "查看记录",
    finished: "查看完成记录",
    canceled: "查看记录"
  }
  return map[statusKey] || "处理订单"
}

function normalizeOrder(order) {
  const statusKey = getStatusKey(order)
  const deliveryLabel = getDeliveryLabel(order)
  const orderId = getOrderId(order)
  const productName = getProductName(order)
  const amount = order.pay_amount || order.payAmount || order.total_amount || order.totalAmount || order.order_amount || order.orderAmount || order.amount || order.price

  return {
    id: orderId,
    orderNo: normalizeText(order.order_no || order.orderNo || orderId),
    shortNo: `#${normalizeText(order.order_no || order.orderNo || orderId).slice(-10)}`,
    statusKey,
    statusLabel: getStatusLabel(statusKey),
    statusClass: `status-${statusKey}`,
    primaryAction: getPrimaryAction(statusKey, deliveryLabel),
    canApproveRefund: statusKey === "refunding",
    goodsName: productName,
    goodsImage: getProductImage(order),
    imageText: productName.slice(0, 1),
    specText: normalizeText(order.product_subtitle || order.productSubtitle || order.spec_text || order.sku_name || order.skuName || order.spec || order.specText || order.goods_spec) || "单规格",
    quantity: normalizeNumber(order.quantity || order.count || order.num) || 1,
    amountText: formatMoney(amount),
    buyerName: getBuyerName(order),
    buyerFcId: getBuyerFcId(order) || "FC-ID 未记录",
    contactPhone: normalizeText(order.phone || order.mobile || order.contact_phone || order.contactPhone) || "未记录",
    deliveryLabel,
    addressText: normalizeText(order.address || order.shipping_address || order.shippingAddress || order.pickup_address || order.pickupAddress) || "地址/核销点未记录",
    orderTimeText: formatDateTime(getOrderTime(order)),
    payTimeText: formatDateTime(order.paid_at || order.pay_time || order.payTime),
    note: normalizeText(order.buyer_note || order.buyerNote || order.remark || order.note) || "买家没有备注",
    merchantNote: normalizeText(order.merchant_note || order.merchantNote) || "",
    rewardText: normalizeText(order.reward_text || order.rewardText || order.recommend_reward_text || order.recommendRewardText) || "推荐奖励待确认"
  }
}

async function queryOrderById(orderId) {
  const safeId = normalizeText(orderId)
  if (!safeId) return null

  try {
    const docRes = await db.collection(ORDERS_COLLECTION).doc(safeId).get()
    if (docRes && docRes.data) return docRes.data
  } catch (error) {
  }

  const fields = ["id", "order_id", "orderId", "order_no", "orderNo"]
  for (let index = 0; index < fields.length; index += 1) {
    try {
      const res = await db.collection(ORDERS_COLLECTION).where({ [fields[index]]: safeId }).limit(1).get()
      const list = Array.isArray(res.data) ? res.data : []
      if (list.length) return list[0]
    } catch (error) {
      console.error(`读取订单详情失败：${fields[index]}`, error)
    }
  }

  return null
}

Page({
  data: {
    order: null,
    orderId: "",
    hasOrder: false,
    emptyTitle: "订单不存在",
    emptyDesc: "没有找到对应的真实订单，请返回订单列表重新进入。",
    loading: true,
    verifyDialogVisible: false,
    verifyCodeInput: ""
  },

  async onLoad(options) {
    if (!await this.ensureMerchantAccess()) return

    const orderId = normalizeText(options && options.id)
    this.setData({ orderId })
    if (!orderId) {
      this.setData({
        order: null,
        hasOrder: false,
        emptyTitle: "订单不存在",
        emptyDesc: "没有找到对应的真实订单，请返回订单列表重新进入。",
        loading: false
      })
      return
    }

    const cloudOrder = await queryOrderById(orderId)

    if (cloudOrder) {
      this.setData({
        order: normalizeOrder(cloudOrder),
        hasOrder: true,
        loading: false
      })
      return
    }

    this.setData({
      order: null,
      hasOrder: false,
      emptyTitle: "订单不存在",
      emptyDesc: "没有找到对应的真实订单，请返回订单列表重新进入。",
      loading: false
    })
  },

  async ensureMerchantAccess() {
    const identity = getPrivateIdentity()
    if (!identity.canUseFcIdentity) {
      this.showIdentityGuide("更多功能请先登录", identity)
      this.setData({
        order: null,
        hasOrder: false,
        emptytitle: "更多功能请先登录",
        emptyDesc: "更多功能请先登录",
        loading: false
      })
      return false
    }

    const profile = await merchantCloudService.getMerchantProfile()
    if (profile) return true

    this.showMerchantRequiredGuide()
    this.setData({
      order: null,
      hasOrder: false,
      emptyTitle: "需要商户身份",
      emptyDesc: "开通商户身份后，才能查看商户订单详情。",
      loading: false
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
      content: "开通商户身份后，才能查看商户订单详情。",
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

  handleContactBuyer() {
    if (!getPrivateIdentity().canUseFcIdentity) {
      this.showIdentityGuide("请先进入已授权的合作伙伴身份")
      return
    }
    const orderId = normalizeText(this.data.orderId || this.data.order && this.data.order.id)
    if (!orderId || !this.data.hasOrder) {
      wx.showToast({ title: "订单不存在", icon: "none" })
      return
    }
    wx.navigateTo({
      url: `/pkgBubble/pages/private_chat/private_chat?orderId=${encodeURIComponent(orderId)}`
    })
  },

  handlePrimaryAction() {
    if (!getPrivateIdentity().canUseFcIdentity) {
      this.showIdentityGuide("更多功能请先登录")
      return
    }

    if (!this.data.hasOrder || !this.data.order) return

    if (this.data.order && this.data.order.canApproveRefund) {
      this.confirmApproveRefund()
      return
    }

    if (this.data.order && this.data.order.statusKey === "pending_pickup") {
      this.openVerifyDialog()
      return
    }

    wx.showToast({
      title: `${this.data.order.primaryAction}下一步接入`,
      icon: "none"
    })
  },

  openVerifyDialog() {
    this.setData({
      verifyDialogVisible: true,
      verifyCodeInput: ""
    })
  },

  closeVerifyDialog() {
    this.setData({
      verifyDialogVisible: false,
      verifyCodeInput: ""
    })
  },

  handleVerifyCodeInput(e) {
    this.setData({
      verifyCodeInput: e.detail.value || ""
    })
  },

  noop() {},

  async confirmVerifyOrder() {
    if (!await this.ensureMerchantAccess()) return

    const orderId = normalizeText(this.data.orderId || (this.data.order && this.data.order.id))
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
      const cloudOrder = await queryOrderById(orderId)
      if (cloudOrder) {
        this.setData({
          order: normalizeOrder(cloudOrder),
          hasOrder: true
        })
      }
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

  confirmApproveRefund() {
    if (!getPrivateIdentity().canUseFcIdentity) {
      this.showIdentityGuide("更多功能请先登录")
      return
    }

    const orderId = normalizeText(this.data.orderId || (this.data.order && this.data.order.id))
    if (!orderId || !this.data.hasOrder) {
      wx.showToast({
        title: "当前订单不能处理",
        icon: "none"
      })
      return
    }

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
          const cloudOrder = await queryOrderById(orderId)
          if (cloudOrder) {
            this.setData({
              order: normalizeOrder(cloudOrder),
              hasOrder: true
            })
          }
        } catch (error) {
          console.error("同意退款失败：", error)
          wx.showToast({
            title: "处理失败，请稍后再试",
            icon: "none"
          })
        }
      }
    })
  },

  handleCopyOrderNo() {
    if (!this.data.hasOrder || !this.data.order) return

    wx.setClipboardData({
      data: this.data.order.orderNo
    })
  }
})
