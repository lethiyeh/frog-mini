const db = wx.cloud.database()
const userStateService = require("../../shared/services/user-state-service")
const activeSubjectService = require("../../shared/services/active-subject-service")

const AVATAR_CLOUD_MAP = {
  charlie: "/images/npc/charlie.png",
  edison: "/images/npc/edison.png",
  badman: "/images/npc/badman.png",
  guaxixi: "/images/npc/guaxixi.png",
  kedou: "/images/npc/kedou.png"
}

const AVATAR_LETTER_COLORS = [
  "#E95A4F",
  "#E9A23B",
  "#D7B53A",
  "#1FAD83",
  "#3E82D8",
  "#E978A7",
  "#6E5AA6",
  "#3F8F6B"
]

Page({
  data: {
    nickname: "",
    fcId: "",
    joinDateText: "加入于 2026.03",
    roleLabel: "创始节点",
    topStatusText: "IDENTITY READY",
    avatarKey: "default",
    avatarImageSrc: "",
    avatarReady: false,
    firstLetter: "",
    avatarBgColor: "#1FAD83",
    identityStatus: "visitor",
    isVisitor: true,
    isGuestMode: false,
    guestId: "",
    hasFcId: false,
    hasMerchantAccess: false,
    isRealnameVerified: false,

    verifyPendingCount: 0,
    verifyPendingCountText: "",
    verifyPendingDesc: "处理凭证",
    userVerifyPendingCount: 0,
    merchantVerifyPendingCount: 0,
    currentActionIndex: 0,
    touchStartY: 0,
    stageCards: [],

    actionCards: [
      {
        key: "opc",
        type: "function",
        featureTitle: "轻创业挑战",
        detail: "完成一人公司第一小步",
        extraDetail: "3 个任务 · 1 次推荐 · 试着获得第一笔收入",
        buttonText: "开始挑战",
        color: "#E978A7",
        route: "/pkgTask/pages/light_start_challenge/light_start_challenge",
        comingSoonText: ""
      },
      {
        key: "vault",
        type: "function",
        featureTitle: "金库",
        detail: "你的财宝就藏在这里",
        buttonText: "打开金库",
        color: "#D7B53A",
        route: "/pkg/base/vault/vault",
        comingSoonText: ""
      },
      {
        key: "invite",
        type: "empty",
        color: "#E95A4F"
      },
      {
        key: "cobuild",
        type: "function",
        featureTitle: "OPEN ++",
        detail: "这里是一个开放的数字世界",
        buttonText: "加入共创",
        color: "#6E5AA6",
        route: "/pkg/cobuild/cobuild/cobuild",
        comingSoonText: ""
      },
      {
        key: "faq",
        type: "function",
        featureTitle: "FAQ",
        detail: "奇奇怪怪的问题和答案",
        buttonText: "去看一看",
        color: "#3E82D8",
        route: "/pkg/rules/rules_detail/rules_detail",
        comingSoonText: ""
      },
      {
        key: "amber-empty",
        type: "empty",
        color: "#E9A23B"
      },
      {
        key: "green-empty",
        type: "empty",
        color: "#1FAD83"
      },
      {
        key: "leaf-empty",
        type: "empty",
        color: "#3F8F6B"
      }
    ]
  },

  async onLoad() {
    this._skipNextOnShowRefresh = true
    this.syncCustomTabBar()
    await this.refreshBasePageData()
  },

  async onShow() {
    this.syncCustomTabBar()
    if (this._skipNextOnShowRefresh) {
      this._skipNextOnShowRefresh = false
      return
    }
    await this.refreshBasePageData()
  },

  async refreshBasePageData() {
    if (this._basePageLoadPromise) return this._basePageLoadPromise

    this.applyLocalAvatarSnapshot()
    const task = (async () => {
      await this.loadUserInfo()
      this.syncActionCards()
      await this.loadVerifyPendingCount()
    })()
    this._basePageLoadPromise = task.finally(() => {
      this._basePageLoadPromise = null
    })
    return this._basePageLoadPromise
  },

  syncCustomTabBar() {
    if (typeof this.getTabBar !== "function") return

    const tabBar = this.getTabBar()
    if (!tabBar || typeof tabBar.setTabState !== "function") return

    tabBar.setTabState({
      selected: 4,
      theme: "light"
    })
  },

  getAvatarColor(nickname) {
    const text = (nickname || "大").trim() || "大"

    let hash = text.length * 17
    for (let i = 0; i < text.length; i += 1) {
      hash += text.charCodeAt(i) * (i + 1)
    }

    return AVATAR_LETTER_COLORS[Math.abs(hash) % AVATAR_LETTER_COLORS.length]
  },

  getAvatarImageSrc(avatarKey) {
    const key = String(avatarKey || "").trim()
    return AVATAR_CLOUD_MAP[key] || ""
  },

  getLocalAvatarKey() {
    const key = String(wx.getStorageSync("fc_avatar") || "").trim()
    if (key === "default") return key
    if (AVATAR_CLOUD_MAP[key]) return key
    return ""
  },

  buildAvatarState(nickname, avatarKey, avatarUrl) {
    const safeNickname = nickname || "大"
    const safeAvatarKey = avatarKey || "default"
    const firstLetter = safeNickname ? safeNickname.charAt(0) : "大"
    const avatarBgColor = this.getAvatarColor(safeNickname)
    const localCustomAvatarUrl =
      safeAvatarKey === "custom" ? String(wx.getStorageSync("fc_avatar_url") || "").trim() : ""
    const avatarImageSrc =
      localCustomAvatarUrl || this.getAvatarImageSrc(safeAvatarKey) || avatarUrl || ""

    return {
      nickname: safeNickname,
      avatarKey: safeAvatarKey,
      avatarImageSrc,
      avatarReady: true,
      firstLetter,
      avatarBgColor
    }
  },

  applyLocalAvatarSnapshot() {
    if (this.isGuestMode()) {
      const guestId = this.getGuestId()
      this.setData({
        isGuestMode: true,
        guestId,
        fcId: "",
        identityStatus: "guest",
        isVisitor: true,
        hasFcId: false,
        hasMerchantAccess: false,
        ...this.buildAvatarState("普通用户", "default", "")
      })
      return
    }

    const cachedFcId = this.getCachedFcId()

    if (userStateService.isForceVisitorMode() && !cachedFcId) {
      this.setData(this.buildAvatarState("普通用户", "default", ""))
      return
    }

    if (cachedFcId) {
      userStateService.clearForceVisitorMode()
    }

    const nickname = wx.getStorageSync("fc_nickname") || this.data.nickname || "大"
    const localAvatarKey = this.getLocalAvatarKey()
    const avatarKey = localAvatarKey || this.data.avatarKey || "default"

    this.setData(this.buildAvatarState(nickname, avatarKey, ""))
  },

  normalizeBool(value) {
    return value === true || value === "true" || value === 1 || value === "1"
  },

  normalizeText(value) {
    return String(value || "").trim()
  },

  normalizeStatus(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_")
      .replace(/-/g, "_")
  },

  isDeletedStore(record) {
    if (!record) return false

    const merchantStatus = this.normalizeStatus(
      record.merchant_status || record.status
    )

    const isDeleted =
      this.normalizeBool(record.is_deleted) ||
      this.normalizeBool(record.isDeleted)

    return isDeleted || merchantStatus === "deleted"
  },

  pickLatestVerifyRecord(list) {
    if (!list || !list.length) return {}

    const sorted = list.slice().sort((a, b) => {
      const aTime = new Date(a.updated_at || a.created_at || 0).getTime()
      const bTime = new Date(b.updated_at || b.created_at || 0).getTime()
      return bTime - aTime
    })

    return sorted[0] || {}
  },

  async checkVerifiedStatus() {
    const state = await userStateService.refreshUserState()
    return !!(state && state.verified)
  },

  getMerchantRoleLabel(type) {
    if (type === "hunter") return "寻宝猎人"
    if (type === "personal") return "流浪商人"
    if (type === "professional") return "职业商人"
    if (type === "chain") return "连锁商号"
    if (type === "entity") return "职业商人"
    if (type === "wander") return "流浪商人"
    return "宝藏商户"
  },

  normalizeCloudStore(record) {
    if (!record) return null
    if (this.isDeletedStore(record)) return null

    const applyType = record.merchant_type || record.merchant_kind || ""
    const roleLabel = this.getMerchantRoleLabel(applyType)
    const shopName = record.shop_name || ""
    const createdAt = record.created_at ? new Date(record.created_at).getTime() : 0
    const updatedAt = record.updated_at ? new Date(record.updated_at).getTime() : 0
    const merchantStatus =
      this.normalizeStatus(record.merchant_status || "active") || "active"

    if (!shopName && !applyType) {
      return null
    }

    return {
      storeId:
        record.merchant_id ||
        record._id ||
        `cloud_${shopName || roleLabel}_${updatedAt || createdAt || Date.now()}`,
      applyType,
      merchantKind: record.merchant_kind || "",
      roleLabel,
      logoUrl: record.logo_url || "",
      shopName:
        applyType === "hunter"
          ? `${record.nickname || wx.getStorageSync("fc_nickname") || "你"}的宝箱`
          : (shopName || roleLabel),
      industry: record.industry || "",
      city: record.city || "",
      submitTime: updatedAt || createdAt || 0,
      status: merchantStatus,
      visible: record.visible !== false && record.is_visible !== false
    }
  },

  async fetchCloudStores() {
    if (userStateService.isForceVisitorMode()) return []

    const fcId = wx.getStorageSync("fc_id") || ""
    if (!fcId) return []

    try {
      const res = await db.collection("fc_merchants").where({
        fc_id: fcId
      }).get()

      return Array.isArray(res.data) ? res.data : []
    } catch (error) {
      console.error("拉取云端角色失败：", error)
      return []
    }
  },

  sortStores(storeList) {
    const hunterList = []
    const merchantList = []

    ;(storeList || []).forEach(item => {
      if (!item) return

      if ((item.applyType || item.merchantKind) === "hunter") {
        hunterList.push(item)
      } else {
        merchantList.push(item)
      }
    })

    merchantList.sort((a, b) => Number(b.submitTime || 0) - Number(a.submitTime || 0))

    return [...hunterList, ...merchantList]
  },

  buildVisibleStoreList(storeList) {
    return (storeList || []).filter(item => {
      if (!item) return false
      if (this.isDeletedStore(item)) return false
      return true
    })
  },

  async loadUserInfo() {
    if (this.isGuestMode()) {
      const guestId = this.getGuestId()
      this.setData({
        nickname: "普通用户",
        guestId,
        fcId: "",
        identityStatus: "guest",
        isVisitor: true,
        isGuestMode: true,
        hasFcId: false,
        hasMerchantAccess: false,
        isRealnameVerified: false,
        ...this.buildAvatarState("普通用户", "default", "")
      })
      return
    }

    const cachedFcId = this.getCachedFcId()
    if (cachedFcId) {
      userStateService.clearForceVisitorMode()
    }

    const state = await userStateService.refreshUserState()
    const hasFcId = !!((state && state.hasFcId) || cachedFcId)
    const nickname = hasFcId ? ((state && state.nickname) || wx.getStorageSync("fc_nickname") || "大") : "普通用户"
    const fcId = hasFcId ? ((state && state.fcId) || cachedFcId) : "未创建 FC-ID"
    const localAvatarKey = this.getLocalAvatarKey()
    const avatarKey = hasFcId
      ? (localAvatarKey || (state && state.avatarKey) || "default")
      : ((state && state.avatarKey) || "default")

    this.setData({
      fcId,
      identityStatus: hasFcId ? ((state && state.identityStatus) || "hasFcId") : "visitor",
      isVisitor: !hasFcId,
      isGuestMode: false,
      guestId: "",
      hasFcId,
      hasMerchantAccess: !!(state && state.hasMerchantAccess),
      isRealnameVerified: userStateService.isRealnameVerified(state),
      ...this.buildAvatarState(nickname, avatarKey, state.avatarUrl)
    })
  },

  syncActionCards() {
    if (!this.fullActionCards) {
      this.fullActionCards = (this.data.actionCards || []).slice()
    }

    const actionCards = this.buildActionCardsForIdentity(this.fullActionCards)
    this.setData({
      actionCards,
      stageCards: this.buildStageCards(this.data.currentActionIndex, actionCards)
    })
  },

  buildActionCardsForIdentity(sourceCards = []) {
    return sourceCards
  },

  buildStageCards(currentIndex, cards) {
    const list = cards || this.data.actionCards || []
    const total = list.length

    if (!total) return []

    const safeIndex = ((Number(currentIndex || 0) % total) + total) % total

    return list.map((item, index) => {
      let stageState = "hidden"

      if (index === safeIndex) {
        stageState = "current"
      } else if (index === (safeIndex - 1 + total) % total) {
        stageState = "prev"
      } else if (index === (safeIndex + 1) % total) {
        stageState = "next"
      }

      return Object.assign({}, item, {
        stageState
      })
    })
  },

  triggerImpactFeedback() {
    if (typeof wx.vibrateShort !== "function") return

    wx.vibrateShort({
      type: "medium",
      fail() {
        wx.vibrateShort()
      }
    })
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

  isPendingVerifyOrder(order) {
    if (!order) return false

    const verifyStatus = this.normalizeStatus(order.verify_status || order.verifyStatus)
    const refundStatus = this.normalizeStatus(order.refund_status || order.refundStatus)
    const orderStatus = this.normalizeStatus(order.order_status || order.orderStatus)

    if (!this.isVerifyOrder(order)) return false
    if (refundStatus && refundStatus !== "none") return false
    if (verifyStatus === "verified" || verifyStatus === "expired") return false

    return verifyStatus === "unused" || orderStatus === "to_verify" || orderStatus === "to_use"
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

  getVerifyPendingCountText(count) {
    const num = Number(count || 0)
    if (num <= 0) return ""
    if (num > 99) return "99+"
    return String(num)
  },

  buildVerifyPendingDesc(userCount, merchantCount) {
    const userNum = Number(userCount || 0)
    const merchantNum = Number(merchantCount || 0)

    if (userNum > 0 && merchantNum > 0) {
      return `你有 ${this.getVerifyPendingCountText(userNum)} 单，商家 ${this.getVerifyPendingCountText(merchantNum)} 单`
    }

    if (userNum > 0) {
      return `你有 ${this.getVerifyPendingCountText(userNum)} 单待核销`
    }

    if (merchantNum > 0) {
      return `商家还有 ${this.getVerifyPendingCountText(merchantNum)} 单待核销`
    }

    return "处理凭证"
  },

  async loadVerifyPendingCount() {
    if (userStateService.isForceVisitorMode()) {
      this.setData({
        verifyPendingCount: 0,
        verifyPendingCountText: "",
        verifyPendingDesc: "处理凭证",
        userVerifyPendingCount: 0,
        merchantVerifyPendingCount: 0
      })
      return
    }

    const fcId = this.normalizeText(wx.getStorageSync("fc_id"))
    if (!fcId) {
      this.setData({
        verifyPendingCount: 0,
        verifyPendingCountText: "",
        verifyPendingDesc: "处理凭证",
        userVerifyPendingCount: 0,
        merchantVerifyPendingCount: 0
      })
      return
    }

    try {
      let userOrderList = []
      let merchantOrderList = []

      const userOrders = await this.queryOrdersByField("user_fc_id", fcId)
      userOrderList.push(...userOrders)

      const byMerchantFcId = await this.queryOrdersByField("merchant_fc_id_snapshot", fcId)
      merchantOrderList.push(...byMerchantFcId)

      if (!merchantOrderList.length) {
        const cloudStores = await this.fetchCloudStores()
        const normalizedStores = cloudStores
          .map(item => this.normalizeCloudStore(item))
          .filter(Boolean)

        const visibleStores = this.buildVisibleStoreList(normalizedStores)
        const candidateStoreIds = visibleStores
          .map(item => this.normalizeText(item.storeId))
          .filter(Boolean)

        for (let i = 0; i < candidateStoreIds.length; i += 1) {
          const storeId = candidateStoreIds[i]
          const byStoreId = await this.queryOrdersByField("store_id", storeId)
          const byMerchantId = await this.queryOrdersByField("merchant_id", storeId)
          merchantOrderList.push(...byStoreId, ...byMerchantId)
        }
      }

      const mergedUserOrders = this.mergeOrderListById(userOrderList)
      const mergedMerchantOrders = this.mergeOrderListById(merchantOrderList)

      const userPendingCount = mergedUserOrders.filter(item => this.isPendingVerifyOrder(item)).length
      const merchantPendingCount = mergedMerchantOrders.filter(item => this.isPendingVerifyOrder(item)).length
      const totalPendingCount = userPendingCount + merchantPendingCount
      const pendingText = this.getVerifyPendingCountText(totalPendingCount)

      this.setData({
        verifyPendingCount: totalPendingCount,
        verifyPendingCountText: pendingText,
        verifyPendingDesc: this.buildVerifyPendingDesc(userPendingCount, merchantPendingCount),
        userVerifyPendingCount: userPendingCount,
        merchantVerifyPendingCount: merchantPendingCount
      })
    } catch (error) {
      console.error("读取待核销数量失败：", error)
      this.setData({
        verifyPendingCount: 0,
        verifyPendingCountText: "",
        verifyPendingDesc: "处理凭证",
        userVerifyPendingCount: 0,
        merchantVerifyPendingCount: 0
      })
    }
  },

  handleAvatarTap() {
    this.triggerImpactFeedback()

    if (!this.ensureFcIdentity("创建 FC-ID 后，可以进入个人中心。")) {
      return
    }

    wx.navigateTo({
      url: "/pkg/base/hunter_center/hunter_center?scene=self"
    })
  },

  handleSettingsTap() {
    this.triggerImpactFeedback()

    this.handlePortalEnter()
  },

  handleVerifyTap() {
    if (!this.ensureFcIdentity("创建 FC-ID 后，才能查看核销凭证。")) {
      return
    }

    const userCount = Number(this.data.userVerifyPendingCount || 0)
    const merchantCount = Number(this.data.merchantVerifyPendingCount || 0)

    let targetMode = "user"

    if (userCount <= 0 && merchantCount > 0) {
      targetMode = "merchant"
    } else if (userCount > 0) {
      targetMode = "user"
    }

    wx.navigateTo({
      url: `/pkg/base/account_security/account_security?mode=${targetMode}`
    })
  },

  async handleVaultTap() {
    if (!this.ensureFcIdentity("创建 FC-ID 后，才能打开金库。")) {
      return
    }

    const state = await userStateService.refreshUserState()
    if (!userStateService.isRealnameVerified(state)) {
      this.showIncomeRealnameGuideModal()
      return
    }

    wx.navigateTo({
      url: "/pkg/base/vault/vault"
    })
  },

  handleMessageTap() {
    if (!this.ensureFcIdentity("创建 FC-ID 后，才能查看消息。")) {
      return
    }

    wx.navigateTo({
      url: "/pkg/base/base_intel/base_intel"
    })
  },

  handleOrderTap() {
    if (!this.ensureFcIdentity("创建 FC-ID 后，才能查看订单。")) {
      return
    }

    wx.navigateTo({
      url: "/pkg/base/base_orders/base_orders"
    })
  },

  showVerifyGuideModal() {
    wx.showModal({
      title: "还差一步",
      content: "创建新角色前，需要先到“认证与安全”里完成实名认证。",
      confirmText: "去认证",
      cancelText: "稍后",
      success: (res) => {
        if (res.confirm) {
          wx.navigateTo({
            url: "/pkg/base/account_security/account_security"
          })
        }
      }
    })
  },

  async handlePortalEnter() {
    if (!this.ensureFcIdentity("创建 FC-ID 后，才能进入商户后台。")) {
      return
    }

    const state = await userStateService.refreshUserState()
    if (!state || !state.hasMerchantAccess) {
      wx.showToast({
        title: "当前身份还不能进入商户后台",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: "/pkgBase/pages/merchant_store_list/merchant_store_list"
    })
  },

  showIncomeRealnameGuideModal() {
    wx.showModal({
      title: "先完成实名",
      content: "完成实名后，收益、推荐值和提现资格才会正式生效。手机号绑定只是账号安全能力，不等于实名。",
      confirmText: "去实名",
      cancelText: "看说明",
      success: (res) => {
        if (res.confirm) {
          wx.navigateTo({
            url: "/pkg/base/account_security/account_security"
          })
          return
        }

        wx.navigateTo({
          url: "/pkg/base/vault/vault"
        })
      }
    })
  },

  async handleHunterEnter() {
    if (!this.ensureFcIdentity("创建 FC-ID 后，才能申请猎人身份。")) {
      return
    }

    const state = await userStateService.refreshUserState()
    const hasHunter = !!(state && state.hasHunter)

    if (hasHunter) {
      wx.navigateTo({
        url: "/pkg/base/hunter_center/hunter_center?scene=self"
      })
      return
    }

    wx.navigateTo({
      url: "/pkg/base/hunter_apply/hunter_apply"
    })
  },

  handleQuickTap(e) {
    const key = e.currentTarget.dataset.key

    if (key === "portal") {
      this.handlePortalEnter()
      return
    }

    if (key === "verify") {
      this.handleVerifyTap()
    }
  },

  handleStageTouchStart(e) {
    const touch = e && e.touches && e.touches[0]
    this.setData({
      touchStartY: touch ? Number(touch.clientY || 0) : 0
    })
  },

  handleStageTouchEnd(e) {
    const touch = e && e.changedTouches && e.changedTouches[0]
    const startY = Number(this.data.touchStartY || 0)
    const endY = touch ? Number(touch.clientY || 0) : startY
    const deltaY = endY - startY

    if (Math.abs(deltaY) < 36) return

    const total = (this.data.actionCards || []).length
    if (!total) return

    const nextIndex = deltaY < 0
      ? (this.data.currentActionIndex + 1) % total
      : (this.data.currentActionIndex - 1 + total) % total

    this.setData({
      currentActionIndex: nextIndex,
      stageCards: this.buildStageCards(nextIndex)
    })
  },

  getCachedFcId() {
    return this.normalizeText(wx.getStorageSync("fc_id"))
  },

  getGuestId() {
    const savedGuestId = this.normalizeText(wx.getStorageSync(activeSubjectService.GUEST_ID_STORAGE_KEY))
    if (savedGuestId) return savedGuestId

    const subject = activeSubjectService.readActiveSubject()
    if (
      activeSubjectService.isGuestSubject(subject) &&
      subject.subjectId &&
      subject.subjectId !== "guest"
    ) {
      return subject.subjectId
    }

    const activeSubjectId = this.normalizeText(wx.getStorageSync("active_subject_id"))
    if (activeSubjectId && activeSubjectId !== "guest") return activeSubjectId

    return ""
  },

  isGuestMode() {
    const subject = activeSubjectService.readActiveSubject()
    return wx.getStorageSync("guest_mode") === true ||
      activeSubjectService.isGuestSubject(subject)
  },

  clearGuestMode() {
    const subject = activeSubjectService.readActiveSubject()
    if (activeSubjectService.isGuestSubject(subject)) {
      wx.removeStorageSync(activeSubjectService.ACTIVE_SUBJECT_STORAGE_KEY)
    }
    wx.removeStorageSync("guest_mode")
    wx.removeStorageSync("active_subject_type")
    wx.removeStorageSync("active_subject_id")
    wx.removeStorageSync("active_subject_name")
  },

  ensureFcIdentity(message) {
    if (this.data.hasFcId) return true

    if (this.isGuestMode()) {
      const guestId = this.getGuestId()
      this.setData({
        nickname: "普通用户",
        guestId,
        fcId: "",
        identityStatus: "guest",
        isVisitor: true,
        isGuestMode: true,
        hasFcId: false,
        hasMerchantAccess: false,
        isRealnameVerified: false,
        ...this.buildAvatarState("普通用户", "default", "")
      })

      return false
    }

    const cachedFcId = this.getCachedFcId()
    if (cachedFcId) {
      userStateService.clearForceVisitorMode()
      this.setData({
        fcId: cachedFcId,
        identityStatus: "hasFcId",
        isVisitor: false,
        hasFcId: true
      })
      return true
    }

    userStateService.showRegisterGuide({
      content: ""
    })

    return false
  },

  async goCreateIdentity() {
    userStateService.clearForceVisitorMode()
    this.clearGuestMode()

    wx.navigateTo({
      url: "/pages/register/register"
    })
  },

  goCreateOpcFromGuest() {
    this.triggerImpactFeedback()
    userStateService.clearForceVisitorMode()
    this.clearGuestMode()

    wx.navigateTo({
      url: "/pkg/base/opc_create/opc_create"
    })
  },

  goPartnerFromGuest() {
    this.triggerImpactFeedback()
    userStateService.clearForceVisitorMode()
    this.clearGuestMode()

    wx.navigateTo({
      url: "/pkgBase/pages/merchant_apply_form/merchant_apply_form",
      fail: () => {
        wx.showToast({
          title: "合作商家入驻下一步开放",
          icon: "none"
        })
      }
    })
  },

  goBrowseTreasure() {
    wx.switchTab({
      url: "/pages/treasure/treasure"
    })
  },

  handleActionCardTap(e) {
    const detail = (e && e.detail) || {}
    const dataset = (e && e.currentTarget && e.currentTarget.dataset) || {}
    const key = detail.key || dataset.key || ""
    const type = detail.type || dataset.type || ""
    const route = detail.route || dataset.route || ""
    const comingSoonText =
      detail.comingSoonText || dataset.comingSoonText || "这条路还在搭"

    if (type === "empty") return

    this.triggerImpactFeedback()

    if (key === "create_identity") {
      this.goCreateIdentity()
      return
    }

    if (key === "browse_treasure") {
      this.goBrowseTreasure()
      return
    }

    if (!this.data.hasFcId && key !== "faq" && key !== "cobuild") {
      this.ensureFcIdentity("创建 FC-ID 后，才能使用这个功能。")
      return
    }

    if (key === "portal") {
      this.handlePortalEnter()
      return
    }

    if (key === "vault") {
      this.handleVaultTap()
      return
    }

    if (key === "hunter") {
      this.handleHunterEnter()
      return
    }

    if (!route) {
      wx.showToast({
        title: comingSoonText,
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: route
    })
  }
})
