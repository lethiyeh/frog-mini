const db = wx.cloud.database()

Page({
  data: {
    modeTabs: [
      { key: "user", text: "我的待核销" },
      { key: "merchant", text: "商家核销" }
    ],
    currentMode: "user",

    userPendingCount: 0,
    userPendingCountText: "",
    userPendingList: [],

    merchantPendingCount: 0,
    merchantPendingCountText: "",
    merchantPendingList: [],

    lastCode: "",
    resultVisible: false,
    resultTone: "default",
    resultTitle: "",
    resultDesc: "",
    resultOrderNo: "",
    resultGoodsTitle: "",
    resultShopName: ""
  },

  async onLoad(options) {
    const lastCode = wx.getStorageSync("fc_last_verify_code") || ""
    const mode = this.normalizeText(options && options.mode) || ""

    this.setData({
      lastCode
    })

    if (mode === "user" || mode === "merchant") {
      this.setData({
        currentMode: mode
      })
    }

    await this.loadVerifyCenterData()
  },

  async onShow() {
    const lastCode = wx.getStorageSync("fc_last_verify_code") || ""
    this.setData({
      lastCode
    })

    await this.loadVerifyCenterData()
  },

  normalizeText(value) {
    return String(value || "").trim()
  },

  normalizeStatus(value) {
    return this.normalizeText(value).toLowerCase()
  },

  getCurrentStoreId() {
    return this.normalizeText(wx.getStorageSync("fc_current_store_id"))
  },

  getCurrentFcId() {
    return this.normalizeText(wx.getStorageSync("fc_id"))
  },

  getCountText(count) {
    const num = Number(count || 0)
    if (num <= 0) return ""
    if (num > 99) return "99+"
    return String(num)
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

  isVerifyOrder(order) {
    const orderType = this.normalizeStatus(
      order.order_type ||
      order.orderType ||
      order.product_type ||
      order.productType
    )

    return orderType === "verify" || orderType === "coupon" || orderType === "onsite"
  },

  getVerifyState(order) {
    const verifyStatus = this.normalizeStatus(order.verify_status || order.verifyStatus)
    const refundStatus = this.normalizeStatus(order.refund_status || order.refundStatus)
    const orderStatus = this.normalizeStatus(order.order_status || order.orderStatus)

    if (refundStatus && refundStatus !== "none") return "refunded"
    if (verifyStatus === "verified") return "verified"
    if (verifyStatus === "expired") return "expired"
    if (orderStatus === "done" && verifyStatus !== "unused") return "verified"
    if (verifyStatus === "unused" || orderStatus === "to_verify" || orderStatus === "to_use") return "pending"

    return "unknown"
  },

  isPendingVerifyOrder(order) {
    return this.getVerifyState(order) === "pending" && this.isVerifyOrder(order)
  },

  isCurrentStoreOrder(order) {
    const currentStoreId = this.getCurrentStoreId()
    if (!currentStoreId) return true

    const orderStoreId = this.normalizeText(order.store_id || order.storeId)
    const orderMerchantId = this.normalizeText(order.merchant_id || order.merchantId)

    return orderStoreId === currentStoreId || orderMerchantId === currentStoreId
  },

  async queryOrdersByField(field, value) {
    const safeValue = this.normalizeText(value)
    if (!field || !safeValue) return []

    try {
      const res = await db.collection("orders").where({
        [field]: safeValue
      }).limit(200).get()

      return Array.isArray(res.data) ? res.data : []
    } catch (error) {
      console.error(`按 ${field} 查询订单失败：`, error)
      return []
    }
  },

  mergeOrderListById(list) {
    const map = {}

    ;(list || []).forEach(item => {
      if (!item) return
      const key = this.normalizeText(item._id || item.order_no || item.orderNo)
      if (!key) return
      map[key] = item
    })

    return Object.keys(map).map(key => map[key])
  },

  getExpireText(order) {
    return this.formatTimeText(
      order.expire_at ||
      order.expireAt ||
      order.verify_expire_at ||
      order.verifyExpireAt
    ) || "有效期待补充"
  },

  buildUserPendingCard(order) {
    const id = this.normalizeText(order._id || order.id || order.order_no || order.orderNo)

    return {
      id,
      title: this.normalizeText(order.product_title || order.title || "未命名商品"),
      shopName: this.normalizeText(order.shop_name || order.shopName || order.store_name || "店铺"),
      orderNo: this.normalizeText(order.order_no || order.orderNo),
      expireText: this.getExpireText(order)
    }
  },

  buildMerchantPendingCard(order) {
    const id = this.normalizeText(order._id || order.id || order.order_no || order.orderNo)

    return {
      id,
      title: this.normalizeText(order.product_title || order.title || "未命名商品"),
      shopName: this.normalizeText(order.shop_name || order.shopName || order.store_name || "店铺"),
      orderNo: this.normalizeText(order.order_no || order.orderNo || "订单号待补充"),
      expireText: this.getExpireText(order)
    }
  },

  async loadUserPendingOrders() {
    const fcId = this.getCurrentFcId()
    if (!fcId) {
      this.setData({
        userPendingCount: 0,
        userPendingCountText: "",
        userPendingList: []
      })
      return
    }

    try {
      const res = await db.collection("orders").where({
        user_fc_id: fcId
      }).limit(200).get()

      const list = Array.isArray(res.data) ? res.data : []
      const pendingList = list
        .filter(item => this.isPendingVerifyOrder(item))
        .sort((a, b) => {
          const aTime = new Date(a.updated_at || a.created_at || 0).getTime()
          const bTime = new Date(b.updated_at || b.created_at || 0).getTime()
          return bTime - aTime
        })

      const count = pendingList.length
      this.setData({
        userPendingCount: count,
        userPendingCountText: this.getCountText(count),
        userPendingList: pendingList.map(item => this.buildUserPendingCard(item))
      })
    } catch (error) {
      console.error("读取用户待核销列表失败：", error)
      this.setData({
        userPendingCount: 0,
        userPendingCountText: "",
        userPendingList: []
      })
    }
  },

  async loadMerchantPendingOrders() {
    const currentStoreId = this.getCurrentStoreId()
    const currentFcId = this.getCurrentFcId()
    let orderList = []

    if (currentStoreId) {
      const byStoreId = await this.queryOrdersByField("store_id", currentStoreId)
      const byMerchantId = await this.queryOrdersByField("merchant_id", currentStoreId)
      orderList.push(...byStoreId, ...byMerchantId)
    }

    if (!orderList.length && currentFcId) {
      const byMerchantFcId = await this.queryOrdersByField("merchant_fc_id_snapshot", currentFcId)
      orderList.push(...byMerchantFcId)
    }

    const merged = this.mergeOrderListById(orderList)
    const pendingList = merged
      .filter(item => {
        if (!this.isVerifyOrder(item)) return false
        if (!this.isCurrentStoreOrder(item)) return false
        return this.isPendingVerifyOrder(item)
      })
      .sort((a, b) => {
        const aTime = new Date(a.updated_at || a.created_at || 0).getTime()
        const bTime = new Date(b.updated_at || b.created_at || 0).getTime()
        return bTime - aTime
      })

    const pendingCount = pendingList.length
    const pendingText = this.getCountText(pendingCount)

    wx.setStorageSync("fc_verify_pending_count_snapshot", pendingCount)
    wx.setStorageSync("fc_verify_pending_count_text_snapshot", pendingText)
    wx.setStorageSync("fc_verify_pending_count_updated_at", Date.now())

    this.setData({
      merchantPendingCount: pendingCount,
      merchantPendingCountText: pendingText,
      merchantPendingList: pendingList.map(item => this.buildMerchantPendingCard(item))
    })
  },

  async loadVerifyCenterData() {
    await Promise.all([
      this.loadUserPendingOrders(),
      this.loadMerchantPendingOrders()
    ])

    const { currentMode, userPendingCount, merchantPendingCount } = this.data

    if (currentMode === "user" && userPendingCount === 0 && merchantPendingCount > 0) {
      this.setData({
        currentMode: "merchant"
      })
    }
  },

  switchMode(e) {
    const mode = this.normalizeText(e.currentTarget.dataset.mode)
    if (!mode) return

    this.setData({
      currentMode: mode
    })
  },

  openUserVerifyVoucher(e) {
    const id = this.normalizeText(e.currentTarget.dataset.id)
    if (!id) {
      wx.showToast({
        title: "订单不存在",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: `/pages/order_verify/order_verify?id=${id}`
    })
  },

  openMerchantVerifyOrder(e) {
    const id = this.normalizeText(e.currentTarget.dataset.id)
    if (!id) {
      wx.showToast({
        title: "订单不存在",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: `/pages/order_detail/order_detail?id=${id}&viewer=merchant`
    })
  },

  async fetchOrderByVerifyCode(code) {
    if (!code) return null

    try {
      const byVerifyCode = await db.collection("orders").where({
        verify_code: code
      }).limit(1).get()

      const list = Array.isArray(byVerifyCode.data) ? byVerifyCode.data : []
      if (list.length > 0) return list[0]
    } catch (error) {
      console.error("按 verify_code 读取订单失败：", error)
    }

    try {
      const byVerifyCodeLegacy = await db.collection("orders").where({
        verifyCode: code
      }).limit(1).get()

      const list = Array.isArray(byVerifyCodeLegacy.data) ? byVerifyCodeLegacy.data : []
      if (list.length > 0) return list[0]
    } catch (error) {
      console.error("按 verifyCode 读取订单失败：", error)
    }

    return null
  },

  buildResultCard(payload = {}) {
    this.setData({
      resultVisible: true,
      resultTone: payload.tone || "default",
      resultTitle: payload.title || "",
      resultDesc: payload.desc || "",
      resultOrderNo: payload.orderNo || "",
      resultGoodsTitle: payload.goodsTitle || "",
      resultShopName: payload.shopName || ""
    })
  },

  async markOrderVerified(order) {
    const orderId = this.normalizeText(order._id || order.id)
    if (!orderId) {
      throw new Error("订单ID不存在")
    }

    await db.collection("orders").doc(orderId).update({
      data: {
        verify_status: "verified",
        order_status: "done",
        verified_at: new Date(),
        updated_at: new Date()
      }
    })
  },

  async handleScanTap() {
    wx.scanCode({
      onlyFromCamera: true,
      success: async (res) => {
        const code = this.normalizeText(res.result)

        if (!code) {
          wx.showToast({
            title: "无效核销码",
            icon: "none"
          })
          return
        }

        wx.setStorageSync("fc_last_verify_code", code)
        this.setData({
          lastCode: code
        })

        wx.showLoading({
          title: "校验中...",
          mask: true
        })

        try {
          const order = await this.fetchOrderByVerifyCode(code)

          if (!order) {
            this.buildResultCard({
              tone: "error",
              title: "未找到订单",
              desc: "这个核销码没有对应订单，请让顾客重新出示正确凭证。"
            })
            return
          }

          if (!this.isVerifyOrder(order)) {
            this.buildResultCard({
              tone: "error",
              title: "不是核销订单",
              desc: "这笔订单不是到店核销商品，不能在这里核销。",
              orderNo: this.normalizeText(order.order_no || order.orderNo),
              goodsTitle: this.normalizeText(order.product_title || order.title),
              shopName: this.normalizeText(order.shop_name || order.shopName || order.store_name)
            })
            return
          }

          if (!this.isCurrentStoreOrder(order)) {
            this.buildResultCard({
              tone: "error",
              title: "不是本店订单",
              desc: "这个核销码对应的不是当前店铺订单，不能在这里核销。",
              orderNo: this.normalizeText(order.order_no || order.orderNo),
              goodsTitle: this.normalizeText(order.product_title || order.title),
              shopName: this.normalizeText(order.shop_name || order.shopName || order.store_name)
            })
            return
          }

          const verifyState = this.getVerifyState(order)

          if (verifyState === "verified") {
            this.buildResultCard({
              tone: "warn",
              title: "这单已经核销过了",
              desc: "系统检测到这笔订单已经完成核销，不可重复核销。",
              orderNo: this.normalizeText(order.order_no || order.orderNo),
              goodsTitle: this.normalizeText(order.product_title || order.title),
              shopName: this.normalizeText(order.shop_name || order.shopName || order.store_name)
            })
            return
          }

          if (verifyState === "refunded") {
            this.buildResultCard({
              tone: "error",
              title: "这单已经退款",
              desc: "退款订单不能继续核销，请让顾客联系商家处理。",
              orderNo: this.normalizeText(order.order_no || order.orderNo),
              goodsTitle: this.normalizeText(order.product_title || order.title),
              shopName: this.normalizeText(order.shop_name || order.shopName || order.store_name)
            })
            return
          }

          if (verifyState === "expired") {
            this.buildResultCard({
              tone: "error",
              title: "这单已经过期",
              desc: "这笔订单已经超过可核销时间，不能继续核销。",
              orderNo: this.normalizeText(order.order_no || order.orderNo),
              goodsTitle: this.normalizeText(order.product_title || order.title),
              shopName: this.normalizeText(order.shop_name || order.shopName || order.store_name)
            })
            return
          }

          if (verifyState !== "pending") {
            this.buildResultCard({
              tone: "error",
              title: "当前状态不能核销",
              desc: "这笔订单当前不在待核销状态，请先核对订单状态。",
              orderNo: this.normalizeText(order.order_no || order.orderNo),
              goodsTitle: this.normalizeText(order.product_title || order.title),
              shopName: this.normalizeText(order.shop_name || order.shopName || order.store_name)
            })
            return
          }

          await this.markOrderVerified(order)
          await this.loadVerifyCenterData()

          const remainCount = this.data.merchantPendingCount
          const remainText = this.getCountText(remainCount)

          this.buildResultCard({
            tone: "success",
            title: "核销成功",
            desc: remainCount > 0
              ? `这笔订单已经完成核销，当前还剩 ${remainText} 单待核销。`
              : "这笔订单已经完成核销，当前没有待核销订单了。",
            orderNo: this.normalizeText(order.order_no || order.orderNo),
            goodsTitle: this.normalizeText(order.product_title || order.title),
            shopName: this.normalizeText(order.shop_name || order.shopName || order.store_name)
          })

          wx.showToast({
            title: "核销成功",
            icon: "success"
          })
        } catch (error) {
          console.error("核销失败：", error)
          wx.showToast({
            title: "核销失败",
            icon: "none"
          })
        } finally {
          wx.hideLoading()
        }
      },
      fail: (err) => {
        const errMsg = String((err && err.errMsg) || "")
        if (errMsg.includes("cancel")) {
          return
        }

        wx.showToast({
          title: "扫码失败",
          icon: "none"
        })
      }
    })
  }
})