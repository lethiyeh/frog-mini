const userStateService = require("../../../shared/services/user-state-service")

const db = wx.cloud.database()

Page({
  data: {
    id: "",
    viewer: "user",
    isMerchantView: false,
    shopName: "",
    title: "",
    sub: "",
    price: "",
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
    reviewCompleted: false,
    loading: false
  },

  onLoad(options) {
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
    if (this.data.id) {
      this.loadOrderDetail(this.data.id)
    }
  },

  isReviewDone(order) {
    const reviewStatus = String((order && order.review_status) || "").trim()
    return reviewStatus === "done" || reviewStatus === "reviewed"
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
    if (!id) {
      return null
    }

    try {
      const docRes = await db.collection("orders").doc(id).get()
      if (docRes && docRes.data) {
        return docRes.data
      }
    } catch (error) {}

    try {
      const orderNoRes = await db.collection("orders").where({
        order_no: id
      }).limit(1).get()

      const list = Array.isArray(orderNoRes.data) ? orderNoRes.data : []
      if (list.length > 0) {
        return list[0]
      }
    } catch (error) {
      console.error("按 order_no 查询失败：", error)
    }

    try {
      const legacyRes = await db.collection("orders").where({
        orderNo: id
      }).limit(1).get()

      const list = Array.isArray(legacyRes.data) ? legacyRes.data : []
      if (list.length > 0) {
        return list[0]
      }
    } catch (error) {
      console.error("按 orderNo 查询失败：", error)
    }

    return null
  },

  buildDetailData(order) {
    const orderType = this.normalizeOrderType(order)
    const statusKey = this.normalizeStatusKey(order)
    const orderNo = String(order.order_no || order.orderNo || order._id || order.id || "").trim()
    const verifyCode =
      String(order.verifyCode || order.verify_code || "").trim() ||
      (orderType === "verify" ? this.buildDefaultVerifyCode(orderNo) : "")

    return {
      id: String(order._id || order.id || orderNo),
      shopName: String(
        order.shop_name || order.shopName || order.store_name || "店铺"
      ).trim(),
      title: String(order.product_title || order.title || "未命名商品").trim(),
      sub: String(
        order.product_subtitle || order.sub || order.spec_text || "规格待补"
      ).trim(),
      price: this.normalizePriceText(order.order_amount || order.amount || order.price),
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
      reviewCompleted: this.isReviewDone(order)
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
    const rawVerifyStatus = String(order.verify_status || "").trim()
    const rawRefundStatus = String(order.refund_status || "").trim()
    const rawShippingStatus = String(order.shipping_status || "").trim()

    if (rawRefundStatus && rawRefundStatus !== "none") return "aftersale"
    if (rawVerifyStatus === "unused") return "to_verify"
    if (rawVerifyStatus === "verified") return "done"
    if (rawOrderStatus === "to_verify" || rawOrderStatus === "to_use") return "to_verify"
    if (rawOrderStatus === "aftersale") return "aftersale"
    if (rawOrderStatus === "done" || rawOrderStatus === "completed") return "done"
    if (rawShippingStatus === "received") return "done"
    if (rawShippingStatus === "shipped" || rawOrderStatus === "to_receive") return "to_receive"
    if (rawOrderStatus === "to_ship" || rawOrderStatus === "paid" || rawOrderStatus === "unused") return "to_ship"

    return "to_ship"
  },

  normalizeOrderType(order) {
    const rawType = String(
      order.order_type || order.orderType || order.product_type || ""
    ).trim()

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
      aftersale: "售后中",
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
        done: "这笔订单已经完成，商户侧不处理用户评价。"
      }

      return merchantPhysicalMap[statusKey] || "这是商户侧订单详情，只查看订单结果。"
    }

    if (orderType === "verify") {
      const verifyMap = {
        to_verify: "到店后出示核销码，商家扫码后就会完成核销。",
        done: "这笔订单已经完成核销，现在可以继续补充或修改评价。"
      }

      return verifyMap[statusKey] || "这是一笔到店核销订单，后面会继续接使用记录。"
    }

    const physicalMap = {
      to_ship: "商家还在准备中，等发出后你就能看到物流。",
      to_receive: "商家已经发出，确认收货后，这笔订单就会完成。",
      aftersale: "你的售后申请已经提交，后面会在这里继续更新。",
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

  async handleConfirmReceive() {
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
          await db.collection("orders").doc(id).update({
            data: {
              order_status: "done",
              shipping_status: "received",
              review_status: "pending",
              updated_at: new Date(),
              received_at: new Date()
            }
          })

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
    wx.showToast({
      title: "后面接物流详情",
      icon: "none"
    })
  },

  handleAftersale() {
    wx.showToast({
      title: "后面接售后申请",
      icon: "none"
    })
  },

  handleShowVerify() {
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

  handleRuleTap() {
    wx.showToast({
      title: "后面接使用规则",
      icon: "none"
    })
  },

  handleEvaluate() {
    if (this.data.isMerchantView) {
      wx.showToast({
        title: "商户侧不能修改用户评价",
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
      url: `/pages/review_task/review_task?id=${id}`
    })
  }
})
