const userStateService = require("../../../shared/services/user-state-service")

const activeSubjectService = require("../../../shared/services/active-subject-service")

const db = wx.cloud.database()

Page({
  data: {
    currentStoreId: "",
    shopName: "",
    logoUrl: "",
    merchantKind: "personal",
    kindLabel: "流浪商人",
    statusText: "营业中",
    isPaused: false,
    isVisible: true,
    isClosed: false,
    fcId: "",
    verifiedText: "未认证",
    openTimeText: "暂未记录",
    intro: "",
    contact: "",
    editorVisible: false,
    editorTitle: "",
    editorKey: "",
    editorValue: "",
    editorPlaceholder: "",
    editorMaxLength: 80,
    deleteChecking: false
  },

  onLoad(options) {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return

    const activeSubject = activeSubjectService.readActiveSubject()
    const activeStoreId = activeSubjectService.isStoreSubject(activeSubject)
      ? (activeSubject.storeId || activeSubject.merchantId || activeSubject.subjectId)
      : ""
    const storeId = options.storeId || activeStoreId || ""
    this.loadStore(storeId)
  },

  getPrivateIdentity() {
    const fcId = String(wx.getStorageSync("fc_id") || "").trim()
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

  async loadStore(storeId = "") {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return

    const userState = await userStateService.refreshUserState()
    const list = (userState.merchantList || []).map(item => ({
      storeId: item.merchantId || item.id,
      applyType: item.merchantType,
      merchantKind: item.merchantKind,
      shopName: item.shopName,
      status: item.status || "active",
      visible: true
    }))
    let current = null

    if (storeId && Array.isArray(list) && list.length) {
      current = list.find(item => item && item.storeId === storeId) || null
    }

    if (!current && Array.isArray(list) && list.length) {
      current = list[list.length - 1]
    }

    const verified = !!userState.verified
    const fcId = userState.fcId || wx.getStorageSync("fc_id") || ""

    const kindMap = {
      hunter: "寻宝猎人",
      personal: "流浪商人",
      professional: "职业商人",
      chain: "连锁商号",
      entity: "职业商人",
      wander: "流浪商人"
    }

    const merchantKind = current?.applyType || current?.merchantKind || "personal"
    const status = String(current?.status || "active")
    const isPaused = status === "paused"
    const isClosed = status === "closed" || status === "deleted"
    const isVisible = current?.visible !== false && current?.isVisible !== false

    this.setData({
      currentStoreId: String(current?.storeId || storeId || ""),
      shopName: String(current?.shopName || "未命名店铺"),
      logoUrl: String(current?.logoUrl || ""),
      merchantKind,
      kindLabel: kindMap[merchantKind] || "宝藏商户",
      statusText: status === "deleted" ? "已删除" : (isClosed ? "已关闭" : (isPaused ? "暂停营业" : "营业中")),
      isPaused,
      isVisible,
      isClosed,
      fcId,
      verifiedText: verified ? "已认证" : "未认证",
      openTimeText: this.formatTime(current?.submitTime),
      intro: String(current?.intro || ""),
      contact: String(current?.phone || current?.contact || "")
    })
  },

  formatTime(timestamp) {
    if (!timestamp) return "暂未记录"

    const date = new Date(timestamp)
    if (Number.isNaN(date.getTime())) return "暂未记录"

    const y = date.getFullYear()
    const m = String(date.getMonth() + 1).padStart(2, "0")
    const d = String(date.getDate()).padStart(2, "0")
    return `${y}.${m}.${d}`
  },

  getAllowedImageExtSet() {
    return new Set(["jpg", "jpeg", "png", "webp"])
  },

  getFileExt(filePath) {
    const text = String(filePath || "").trim()
    const match = text.match(/\.([a-zA-Z0-9]+)(?:\?|$)/)
    return match ? match[1].toLowerCase() : ""
  },

  async getImageInfo(filePath) {
    return await new Promise((resolve, reject) => {
      wx.getImageInfo({
        src: filePath,
        success: resolve,
        fail: reject
      })
    })
  },

  getImageTypeFromInfo(info, filePath) {
    const fromInfo = String((info && info.type) || "").trim().toLowerCase()
    if (fromInfo) return fromInfo
    return this.getFileExt(filePath)
  },

  validateLogoShape(width, height) {
    if (!width || !height) return false
    const maxSide = Math.max(width, height)
    const diff = Math.abs(width - height)
    return diff <= maxSide * 0.12
  },

  async validateChosenLogo(file) {
    const filePath = String((file && file.tempFilePath) || "").trim()
    if (!filePath) {
      throw new Error("这张图片读取失败，请重新选择")
    }

    const size = Number((file && file.size) || 0)
    const maxSize = 5 * 1024 * 1024

    if (size > maxSize) {
      throw new Error("这张 LOGO 超过 5MB，不能使用")
    }

    const info = await this.getImageInfo(filePath)
    const width = Number(info.width || 0)
    const height = Number(info.height || 0)
    const type = this.getImageTypeFromInfo(info, filePath)
    const allowedExtSet = this.getAllowedImageExtSet()

    if (!allowedExtSet.has(type)) {
      throw new Error("这张 LOGO 格式不支持，只能用 JPG、PNG 或 WEBP")
    }

    if (width < 512 || height < 512) {
      throw new Error("这张 LOGO 太小了，至少要 512×512")
    }

    if (!this.validateLogoShape(width, height)) {
      throw new Error("这张 LOGO 不是接近 1:1 的方图，不能使用")
    }

    return {
      filePath,
      width,
      height,
      type
    }
  },

  goBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 })
      return
    }

    wx.switchTab({
      url: "/pages/base/base"
    })
  },

  openProfileBackgroundEditor() {
    wx.navigateTo({ url: "/pkg/base/hunter_center/hunter_center?scene=self&openBackground=1" })
  },

  openEditor(e) {
    const key = e.currentTarget.dataset.key
    const title = e.currentTarget.dataset.title

    const configMap = {
      shopName: {
        placeholder: "请输入店铺名称",
        maxLength: 24
      },
      intro: {
        placeholder: "写一句简单的店铺介绍",
        maxLength: 120
      },
      contact: {
        placeholder: "请输入微信号或手机号",
        maxLength: 40
      }
    }

    const config = configMap[key] || {
      placeholder: "请输入内容",
      maxLength: 80
    }

    this.setData({
      editorVisible: true,
      editorTitle: title || "编辑",
      editorKey: key || "",
      editorValue: String(this.data[key] || ""),
      editorPlaceholder: config.placeholder,
      editorMaxLength: config.maxLength
    })
  },

  closeEditor() {
    this.setData({
      editorVisible: false,
      editorTitle: "",
      editorKey: "",
      editorValue: "",
      editorPlaceholder: "",
      editorMaxLength: 80
    })
  },

  handleEditorInput(e) {
    this.setData({
      editorValue: e.detail.value || ""
    })
  },

  async saveEditor() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return

    const key = this.data.editorKey
    const value = String(this.data.editorValue || "").trim()

    if (!key) {
      this.closeEditor()
      return
    }

    if (key === "shopName" && !value) {
      wx.showToast({
        title: "店铺名称不能为空",
        icon: "none"
      })
      return
    }

    this.setData({
      [key]: value
    })

    await this.persistStorePatch({
      [key]: value
    })

    wx.showToast({
      title: "已保存",
      icon: "success"
    })

    this.closeEditor()
  },

  async handleChooseLogo() {
    try {
      const res = await wx.chooseMedia({
        count: 1,
        mediaType: ["image"],
        sourceType: ["album", "camera"]
      })

      const file = res.tempFiles && res.tempFiles[0]
      if (!file || !file.tempFilePath) {
        return
      }

      const checked = await this.validateChosenLogo(file)
      const fcId = wx.getStorageSync("fc_id") || "guest"
      const ext = this.getFileExt(checked.filePath) || "png"
      const cloudPath = `merchant-logos/${fcId}/${Date.now()}.${ext}`

      wx.showLoading({
        title: "上传中..."
      })

      const uploadRes = await wx.cloud.uploadFile({
        cloudPath,
        filePath: checked.filePath
      })

      const fileID = String((uploadRes && uploadRes.fileID) || "").trim()

      if (!fileID || !fileID.startsWith("cloud://")) {
        throw new Error("LOGO 上传失败，请重试")
      }

      this.setData({
        logoUrl: fileID
      })

      await this.persistStorePatch({
        logoUrl: fileID
      })

      wx.hideLoading()
      wx.showToast({
        title: "LOGO已更新",
        icon: "success"
      })
    } catch (err) {
      wx.hideLoading()

      const errMsg = String(err?.errMsg || err?.message || "")
      if (errMsg.includes("cancel")) {
        return
      }

      console.error("选择 LOGO 失败：", err)
      wx.showToast({
        title: errMsg || "这张 LOGO 不能使用",
        icon: "none"
      })
    }
  },

  async handlePauseChange(e) {
    const checked = !!e.detail.value
    const nextStatus = checked ? "paused" : "active"

    this.setData({
      isPaused: checked,
      isClosed: false,
      statusText: checked ? "暂停营业" : "营业中"
    })

    await this.persistStorePatch({
      status: nextStatus
    })
  },

  async handleVisibleChange(e) {
    const checked = !!e.detail.value

    this.setData({
      isVisible: checked
    })

    await this.persistStorePatch({
      visible: checked,
      isVisible: checked
    })
  },

  handleCloseStore() {
    wx.showModal({
      title: "关闭店铺",
      content: "关闭后，店铺将不再对外展示，也不会继续接单，但历史数据会保留。确定继续吗？",
      confirmText: "确认关闭",
      cancelText: "再想想",
      success: async (res) => {
        if (!res.confirm) return

        this.setData({
          isClosed: true,
          isPaused: true,
          isVisible: false,
          statusText: "已关闭"
        })

        await this.persistStorePatch({
          status: "closed",
          visible: false,
          isVisible: false
        })

        wx.showToast({
          title: "店铺已关闭",
          icon: "success"
        })
      }
    })
  },

  normalizeStatus(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_")
      .replace(/-/g, "_")
  },

  toNumber(value) {
    const num = Number(value)
    return Number.isFinite(num) ? num : 0
  },

  isPositiveMoney(...values) {
    return values.some(item => this.toNumber(item) > 0)
  },

  isNonEmptyStatus(status) {
    return !!this.normalizeStatus(status)
  },

  isOpenLikeStatus(status) {
    const value = this.normalizeStatus(status)
    if (!value) return false

    const openSet = new Set([
      "paid",
      "to_ship",
      "pending_ship",
      "wait_ship",
      "waiting_ship",
      "shipped",
      "delivering",
      "in_transit",
      "waiting_receive",
      "to_verify",
      "pending_verify",
      "verifying",
      "processing",
      "aftersale",
      "after_sale",
      "refund",
      "refunding",
      "disputing",
      "dispute",
      "open"
    ])

    return openSet.has(value)
  },

  isPaidLikeOrder(order) {
    const payStatus = this.normalizeStatus(order.pay_status || order.payment_status)
    const orderStatus = this.normalizeStatus(order.order_status || order.status)

    if (this.isPositiveMoney(
      order.pay_amount,
      order.paid_amount,
      order.actual_paid_amount,
      order.total_paid_amount,
      order.amount_paid
    )) {
      return true
    }

    if (order.paid_at || order.pay_at || order.payment_time || order.pay_time) {
      return true
    }

    const paidSet = new Set([
      "paid",
      "success",
      "succeeded",
      "done",
      "completed",
      "complete",
      "to_ship",
      "pending_ship",
      "wait_ship",
      "waiting_ship",
      "shipped",
      "delivering",
      "waiting_receive",
      "received",
      "to_verify",
      "pending_verify",
      "verified",
      "aftersale",
      "after_sale",
      "refund",
      "refunding"
    ])

    return paidSet.has(payStatus) || paidSet.has(orderStatus)
  },

  hasRefundRisk(order) {
    const refundStatus = this.normalizeStatus(
      order.refund_status ||
      order.aftersale_status ||
      order.after_sale_status ||
      order.aftersaleStatus
    )

    const orderStatus = this.normalizeStatus(order.order_status || order.status)

    const safeSet = new Set([
      "",
      "none",
      "no_refund",
      "closed",
      "cancelled",
      "canceled",
      "rejected",
      "finished",
      "finish"
    ])

    if (refundStatus && !safeSet.has(refundStatus)) {
      return true
    }

    return orderStatus === "refund" || orderStatus === "refunding" || orderStatus === "aftersale" || orderStatus === "after_sale"
  },

  hasSettlementRisk(order) {
    const settlementStatus = this.normalizeStatus(
      order.settlement_status ||
      order.commission_status ||
      order.reward_status ||
      order.profit_status
    )

    if (this.isPositiveMoney(
      order.settlement_amount,
      order.settled_amount,
      order.commission_amount,
      order.reward_amount,
      order.profit_amount
    )) {
      return true
    }

    const safeSet = new Set([
      "",
      "none",
      "unsettled",
      "pending_zero",
      "init",
      "draft",
      "not_started"
    ])

    return settlementStatus && !safeSet.has(settlementStatus)
  },

  hasWithdrawRisk(order) {
    const withdrawStatus = this.normalizeStatus(order.withdraw_status)

    if (this.isPositiveMoney(
      order.withdraw_amount,
      order.withdrawn_amount,
      order.cashout_amount
    )) {
      return true
    }

    if (order.withdraw_at || order.withdrawn_at || order.cashout_at) {
      return true
    }

    const safeSet = new Set([
      "",
      "none",
      "unapplied",
      "pending_zero",
      "init",
      "draft"
    ])

    return withdrawStatus && !safeSet.has(withdrawStatus)
  },

  hasDisputeRisk(order) {
    const disputeStatus = this.normalizeStatus(order.dispute_status)
    const safeSet = new Set([
      "",
      "none",
      "closed",
      "finished",
      "finish",
      "rejected",
      "cancelled",
      "canceled"
    ])
    return disputeStatus && !safeSet.has(disputeStatus)
  },

  hasInProgressRisk(order) {
    const orderStatus = this.normalizeStatus(order.order_status || order.status)
    const deliveryStatus = this.normalizeStatus(
      order.delivery_status ||
      order.shipping_status ||
      order.logistics_status
    )
    const verifyStatus = this.normalizeStatus(
      order.verify_status ||
      order.writeoff_status
    )

    return this.isOpenLikeStatus(orderStatus) || this.isOpenLikeStatus(deliveryStatus) || this.isOpenLikeStatus(verifyStatus)
  },

  async fetchMerchantDocByStoreId(storeId) {
    if (!storeId) return null

    try {
      const byMerchantId = await db.collection("fc_merchants").where({
        merchant_id: storeId
      }).get()

      if (byMerchantId.data && byMerchantId.data.length) {
        return byMerchantId.data[0]
      }
    } catch (error) {
      console.error("按 merchant_id 读取店铺失败：", error)
    }

    try {
      const byDocId = await db.collection("fc_merchants").doc(storeId).get()
      if (byDocId && byDocId.data) {
        return byDocId.data
      }
    } catch (error) {
      console.error("按文档 ID 读取店铺失败：", error)
    }

    return null
  },

  async queryOrdersByField(field, value) {
    if (!field || !value) return []

    try {
      const res = await db.collection("orders").where({
        [field]: value
      }).get()

      return Array.isArray(res.data) ? res.data : []
    } catch (error) {
      console.error(`按 ${field} 查询订单失败：`, error)
      return []
    }
  },

  mergeListById(list) {
    const map = {}

    ;(list || []).forEach(item => {
      if (!item) return
      const key = item._id || `${item.order_no || ""}_${item.merchant_id || ""}_${item.store_id || ""}_${Math.random()}`
      map[key] = item
    })

    return Object.keys(map).map(key => map[key])
  },

  async fetchRelatedOrdersForDelete(targetMerchant) {
    if (!targetMerchant) return []

    const candidateValues = [
      this.data.currentStoreId,
      targetMerchant.merchant_id,
      targetMerchant.store_id
    ].filter(Boolean)

    const allResults = []

    for (let i = 0; i < candidateValues.length; i += 1) {
      const value = candidateValues[i]
      const byMerchantId = await this.queryOrdersByField("merchant_id", value)
      const byStoreId = await this.queryOrdersByField("store_id", value)

      allResults.push(...byMerchantId, ...byStoreId)
    }

    return this.mergeListById(allResults)
  },

  buildDeleteCheckResult(targetMerchant, orders) {
    const result = {
      orderCount: Array.isArray(orders) ? orders.length : 0,
      paidOrderCount: 0,
      refundRiskCount: 0,
      settlementRiskCount: 0,
      withdrawRiskCount: 0,
      inProgressRiskCount: 0,
      disputeRiskCount: 0,
      hasPaidOrder: false,
      hasRefundRisk: false,
      hasSettlementRisk: false,
      hasWithdrawRisk: false,
      hasInProgressRisk: false,
      hasDisputeRisk: false,
      canAutoDelete: true
    }

    ;(orders || []).forEach(order => {
      if (this.isPaidLikeOrder(order)) {
        result.hasPaidOrder = true
        result.paidOrderCount += 1
      }

      if (this.hasRefundRisk(order)) {
        result.hasRefundRisk = true
        result.refundRiskCount += 1
      }

      if (this.hasSettlementRisk(order)) {
        result.hasSettlementRisk = true
        result.settlementRiskCount += 1
      }

      if (this.hasWithdrawRisk(order)) {
        result.hasWithdrawRisk = true
        result.withdrawRiskCount += 1
      }

      if (this.hasInProgressRisk(order)) {
        result.hasInProgressRisk = true
        result.inProgressRiskCount += 1
      }

      if (this.hasDisputeRisk(order)) {
        result.hasDisputeRisk = true
        result.disputeRiskCount += 1
      }
    })

    if (targetMerchant) {
      const merchantSettlementStatus = this.normalizeStatus(
        targetMerchant.settlement_status ||
        targetMerchant.commission_status ||
        targetMerchant.reward_status ||
        targetMerchant.profit_status
      )

      const merchantWithdrawStatus = this.normalizeStatus(targetMerchant.withdraw_status)

      if (
        this.isPositiveMoney(
          targetMerchant.settlement_amount,
          targetMerchant.settled_amount,
          targetMerchant.commission_amount,
          targetMerchant.reward_amount,
          targetMerchant.profit_amount
        ) ||
        (merchantSettlementStatus && !["", "none", "unsettled", "pending_zero", "init", "draft", "not_started"].includes(merchantSettlementStatus))
      ) {
        result.hasSettlementRisk = true
      }

      if (
        this.isPositiveMoney(
          targetMerchant.withdraw_amount,
          targetMerchant.withdrawn_amount,
          targetMerchant.cashout_amount
        ) ||
        targetMerchant.withdraw_at ||
        targetMerchant.withdrawn_at ||
        (merchantWithdrawStatus && !["", "none", "unapplied", "pending_zero", "init", "draft"].includes(merchantWithdrawStatus))
      ) {
        result.hasWithdrawRisk = true
      }
    }

    result.canAutoDelete = !(
      result.hasPaidOrder ||
      result.hasRefundRisk ||
      result.hasSettlementRisk ||
      result.hasWithdrawRisk ||
      result.hasInProgressRisk ||
      result.hasDisputeRisk
    )

    return result
  },

  buildDeleteCheckSummary(check) {
    return {
      checked_at: new Date().toISOString(),
      order_count: check.orderCount || 0,
      paid_order_count: check.paidOrderCount || 0,
      refund_risk_count: check.refundRiskCount || 0,
      settlement_risk_count: check.settlementRiskCount || 0,
      withdraw_risk_count: check.withdrawRiskCount || 0,
      in_progress_risk_count: check.inProgressRiskCount || 0,
      dispute_risk_count: check.disputeRiskCount || 0,
      can_auto_delete: !!check.canAutoDelete
    }
  },

  getDeleteBlockMessage(check) {
    const reasons = []

    if (check.hasPaidOrder) {
      reasons.push(`已有已付款订单 ${check.paidOrderCount || 0} 笔`)
    }

    if (check.hasInProgressRisk) {
      reasons.push(`存在进行中订单 / 发货 / 核销状态 ${check.inProgressRiskCount || 0} 笔`)
    }

    if (check.hasRefundRisk) {
      reasons.push(`存在售后 / 退款记录 ${check.refundRiskCount || 0} 笔`)
    }

    if (check.hasSettlementRisk) {
      reasons.push("存在佣金 / 结算痕迹")
    }

    if (check.hasWithdrawRisk) {
      reasons.push("存在提现痕迹")
    }

    if (check.hasDisputeRisk) {
      reasons.push(`存在纠纷状态 ${check.disputeRiskCount || 0} 笔`)
    }

    if (!reasons.length) {
      reasons.push("系统检测到需要保留的历史业务痕迹")
    }

    return `这家店暂时不能直接删除。\n\n${reasons.join("\n")}\n\n现在可以先为你记录删除申请，后续再复核。`
  },

  removeStoreFromLocal(storeId) {
    const storeList = wx.getStorageSync("fc_merchant_store_list") || []
    const nextList = Array.isArray(storeList)
      ? storeList.filter(item => item && item.storeId !== storeId)
      : []

    wx.setStorageSync("fc_merchant_store_list", nextList)

    wx.removeStorageSync("fc_current_store_id")
  },

  async recordDeleteRequest(check) {
    await this.persistStorePatch({
      deleteRequested: true,
      deleteRequestedAt: new Date().toISOString(),
      deleteCheckSummary: this.buildDeleteCheckSummary(check),
      deleteMode: "manual_review",
      deleteReason: "risk_detected_need_review"
    })

    wx.showToast({
      title: "已记录申请",
      icon: "success"
    })
  },

  async executeAutoDelete() {
    const now = new Date().toISOString()

    await this.persistStorePatch({
      status: "deleted",
      visible: false,
      isVisible: false,
      isDeleted: true,
      deleteRequested: false,
      deletedAt: now,
      deleteMode: "auto",
      deleteReason: "no_risk_auto_delete",
      deletedByFcId: this.data.fcId || wx.getStorageSync("fc_id") || ""
    })

    this.removeStoreFromLocal(this.data.currentStoreId)

    wx.showToast({
      title: "店铺已删除",
      icon: "success"
    })

    setTimeout(() => {
      wx.redirectTo({
        url: "/pkgBase/pages/merchant_store_list/merchant_store_list",
        fail: () => {
          wx.navigateTo({
            url: "/pkgBase/pages/merchant_store_list/merchant_store_list"
          })
        }
      })
    }, 500)
  },

  async handleRequestDelete() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return

    if (this.data.deleteChecking) return

    const storeId = this.data.currentStoreId
    if (!storeId) {
      wx.showToast({
        title: "没有找到店铺",
        icon: "none"
      })
      return
    }

    this.setData({
      deleteChecking: true
    })

    wx.showLoading({
      title: "检测中..."
    })

    try {
      const targetMerchant = await this.fetchMerchantDocByStoreId(storeId)

      if (!targetMerchant) {
        wx.hideLoading()
        wx.showToast({
          title: "店铺数据不存在",
          icon: "none"
        })
        return
      }

      const relatedOrders = await this.fetchRelatedOrdersForDelete(targetMerchant)
      const check = this.buildDeleteCheckResult(targetMerchant, relatedOrders)

      wx.hideLoading()

      if (check.canAutoDelete) {
        wx.showModal({
          title: "可直接删除店铺",
          content: "系统检测到这家店目前没有订单、售后、结算、提现等风险痕迹，可以直接删除。\n\n删除后店铺会从当前入口消失，但后台仍保留软删除记录。",
          confirmText: "直接删除",
          cancelText: "取消",
          success: async (res) => {
            if (!res.confirm) return
            await this.executeAutoDelete()
          }
        })
        return
      }

      wx.showModal({
        title: "暂不能直接删除",
        content: this.getDeleteBlockMessage(check),
        confirmText: "记录申请",
        cancelText: "取消",
        success: async (res) => {
          if (!res.confirm) return
          await this.recordDeleteRequest(check)
        }
      })
    } catch (error) {
      console.error("检测删除条件失败：", error)
      wx.hideLoading()
      wx.showToast({
        title: "检测失败，请稍后再试",
        icon: "none"
      })
    } finally {
      this.setData({
        deleteChecking: false
      })
    }
  },

  async persistStorePatch(patch) {
    const storeId = this.data.currentStoreId
    if (!storeId) return

    const storeList = wx.getStorageSync("fc_merchant_store_list") || []
    const nextList = Array.isArray(storeList)
      ? storeList.map(item => {
          if (!item || item.storeId !== storeId) return item
          return { ...item, ...patch }
        })
      : []

    wx.setStorageSync("fc_merchant_store_list", nextList)

    try {
      const target = await this.fetchMerchantDocByStoreId(storeId)
      if (!target || !target._id) return

      const cloudPatch = {}

      if (Object.prototype.hasOwnProperty.call(patch, "shopName")) {
        cloudPatch.shop_name = patch.shopName
      }
      if (Object.prototype.hasOwnProperty.call(patch, "intro")) {
        cloudPatch.intro = patch.intro
      }
      if (Object.prototype.hasOwnProperty.call(patch, "contact")) {
        cloudPatch.phone = patch.contact
      }
      if (Object.prototype.hasOwnProperty.call(patch, "logoUrl")) {
        cloudPatch.logo_url = patch.logoUrl
      }
      if (Object.prototype.hasOwnProperty.call(patch, "status")) {
        cloudPatch.merchant_status = patch.status
      }
      if (Object.prototype.hasOwnProperty.call(patch, "visible")) {
        cloudPatch.visible = patch.visible
      }
      if (Object.prototype.hasOwnProperty.call(patch, "isVisible")) {
        cloudPatch.is_visible = patch.isVisible
      }
      if (Object.prototype.hasOwnProperty.call(patch, "deleteRequested")) {
        cloudPatch.delete_requested = patch.deleteRequested
      }
      if (Object.prototype.hasOwnProperty.call(patch, "deleteRequestedAt")) {
        cloudPatch.delete_requested_at = patch.deleteRequestedAt
      }
      if (Object.prototype.hasOwnProperty.call(patch, "deleteCheckSummary")) {
        cloudPatch.delete_check_summary = patch.deleteCheckSummary
      }
      if (Object.prototype.hasOwnProperty.call(patch, "deleteMode")) {
        cloudPatch.delete_mode = patch.deleteMode
      }
      if (Object.prototype.hasOwnProperty.call(patch, "deleteReason")) {
        cloudPatch.delete_reason = patch.deleteReason
      }
      if (Object.prototype.hasOwnProperty.call(patch, "isDeleted")) {
        cloudPatch.is_deleted = patch.isDeleted
      }
      if (Object.prototype.hasOwnProperty.call(patch, "deletedAt")) {
        cloudPatch.deleted_at = patch.deletedAt
      }
      if (Object.prototype.hasOwnProperty.call(patch, "deletedByFcId")) {
        cloudPatch.deleted_by_fc_id = patch.deletedByFcId
      }

      if (Object.keys(cloudPatch).length === 0) return

      cloudPatch.updated_at = new Date()

      await db.collection("fc_merchants").doc(target._id).update({
        data: cloudPatch
      })
    } catch (error) {
      console.error("同步店铺设置到云端失败：", error)
    }
  }
})
