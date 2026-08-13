const db = wx.cloud.database()
const userStateService = require("../../../shared/services/user-state-service")

function getPrivateIdentity() {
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
    orderId: "",
    goodsTitle: "",
    shopName: "",
    goodsCover: "",
    verifyLocation: "",
    verifyTime: "",
    verifyDesc: "",
    expireText: "",
    verifyCode: "",
    statusText: "待核销",
    statusTone: "green"
  },

  async onLoad(options) {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return

    const orderId = String((options && options.id) || "").trim()

    this.setData({
      orderId
    })

    await this.loadOrder(orderId)
  },

  async onShow() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return

    const orderId = String(this.data.orderId || "").trim()
    if (!orderId) return

    await this.loadOrder(orderId)
  },

  ensurePrivateIdentity(message) {
    const identity = getPrivateIdentity()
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

  async loadOrder(orderId) {
    if (!orderId) {
      this.fillFallbackData()
      return
    }

    wx.showLoading({
      title: "正在读取",
      mask: true
    })

    try {
      const order = await this.fetchOrderById(orderId)

      if (!order) {
        this.fillFallbackData()
        return
      }

      const normalized = this.normalizeOrder(order)

      this.setData({
        goodsTitle: normalized.goodsTitle,
        shopName: normalized.shopName,
        goodsCover: normalized.goodsCover,
        verifyLocation: normalized.verifyLocation,
        verifyTime: normalized.verifyTime,
        verifyDesc: normalized.verifyDesc,
        expireText: normalized.expireText,
        verifyCode: normalized.verifyCode,
        statusText: normalized.statusText,
        statusTone: normalized.statusTone
      })
    } catch (error) {
      console.error("读取核销订单失败：", error)
      this.fillFallbackData()
    } finally {
      wx.hideLoading()
    }
  },

  async fetchOrderById(orderId) {
    try {
      const byDocId = await db.collection("orders").doc(orderId).get()
      if (byDocId && byDocId.data) {
        return byDocId.data
      }
    } catch (error) {
      console.error("按文档 ID 读取订单失败：", error)
    }

    try {
      const byId = await db.collection("orders").where({
        id: orderId
      }).limit(1).get()

      const list = Array.isArray(byId.data) ? byId.data : []
      if (list.length > 0) {
        return list[0]
      }
    } catch (error) {
      console.error("按 id 读取订单失败：", error)
    }

    return null
  },

  normalizeStatusText(order) {
    const verifyStatus = String(order.verify_status || order.verifyStatus || "").trim().toLowerCase()
    const refundStatus = String(order.refund_status || order.refundStatus || "").trim().toLowerCase()
    const orderStatus = String(order.order_status || order.orderStatus || "").trim().toLowerCase()

    if (refundStatus && refundStatus !== "none") {
      return {
        text: "已退款",
        tone: "purple"
      }
    }

    if (verifyStatus === "verified" || (orderStatus === "done" && verifyStatus !== "unused")) {
      return {
        text: "已核销",
        tone: "green"
      }
    }

    if (verifyStatus === "expired") {
      return {
        text: "已过期",
        tone: "orange"
      }
    }

    return {
      text: "待核销",
      tone: "green"
    }
  },

  formatTimeText(value) {
    if (!value) return ""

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

  isSignedTempUrl(src) {
    const text = String(src || "").trim().toLowerCase()
    if (!text) return false
    return /^https?:\/\//.test(text) && (text.includes("sign=") || text.includes("tcb.qcloud.la/"))
  },

  getSafeImage(src) {
    const text = String(src || "").trim()
    if (!text) return ""

    if (text.startsWith("wxfile://")) return ""
    if (text.includes("/__tmp__/")) return ""
    if (text.includes("127.0.0.1")) return ""
    if (this.isSignedTempUrl(text)) return ""

    return text
  },

  normalizeOrder(order) {
    const status = this.normalizeStatusText(order)

    return {
      goodsTitle: String(order.product_title || order.title || "未命名商品").trim(),
      shopName: String(order.shop_name || order.shopName || order.store_name || "店铺").trim(),
      goodsCover: this.getSafeImage(order.product_image || order.image || ""),
      verifyLocation: String(
        order.verify_location ||
        order.verifyLocation ||
        order.store_address ||
        order.address ||
        "到店核销地点待补充"
      ).trim(),
      verifyTime: String(
        order.verify_time ||
        order.verifyTime ||
        order.use_time_desc ||
        "核销时间待补充"
      ).trim(),
      verifyDesc: String(
        order.verify_desc ||
        order.verifyDesc ||
        order.use_desc ||
        "到店后向商家出示核销码即可核销"
      ).trim(),
      expireText: this.formatTimeText(
        order.expire_at ||
        order.expireAt ||
        order.verify_expire_at ||
        order.verifyExpireAt
      ) || "有效期待补充",
      verifyCode: String(order.verify_code || order.verifyCode || "FCV000000").trim(),
      statusText: status.text,
      statusTone: status.tone
    }
  },

  fillFallbackData() {
    this.setData({
      goodsTitle: "核销凭证未找到",
      shopName: "请返回订单重新进入",
      goodsCover: "",
      verifyLocation: "到店核销地点待补充",
      verifyTime: "核销时间待补充",
      verifyDesc: "当前没有读取到有效订单，请返回上一页重试。",
      expireText: "有效期待补充",
      verifyCode: "FCV000000",
      statusText: "待核销",
      statusTone: "green"
    })
  },

  goBack() {
    const pages = getCurrentPages()

    if (pages.length > 1) {
      wx.navigateBack({
        delta: 1
      })
      return
    }

    wx.navigateTo({
      url: "/pkg/base/base_orders/base_orders"
    })
  },

  handleShowCode() {
    wx.showToast({
      title: "请向商家出示核销码",
      icon: "none"
    })
  }
})
