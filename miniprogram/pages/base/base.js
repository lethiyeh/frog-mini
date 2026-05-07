const db = wx.cloud.database()
const userStateService = require("../../shared/services/user-state-service")

const AVATAR_CLOUD_MAP = {
  charlie:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/charlie.png",
  edison:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/edison.png",
  badman:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/badman.png",
  guaxixi:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/guaxixi.png",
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
    firstLetter: "",
    avatarBgColor: "#1FAD83",

    verifyPendingCount: 0,
    verifyPendingCountText: "",
    verifyPendingDesc: "处理凭证",
    userVerifyPendingCount: 0,
    merchantVerifyPendingCount: 0,
    currentActionIndex: 0,

    actionCards: [
      {
        key: "invite",
        type: "function",
        featureTitle: "新成员",
        detail: "这个世界需要邀请才能进入",
        buttonText: "发出邀请",
        color: "#E95A4F",
        route: "/pkg/base/invite/invite",
        comingSoonText: ""
      },
      {
        key: "amber-empty",
        type: "empty",
        color: "#E9A23B"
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
        key: "green-empty",
        type: "empty",
        color: "#1FAD83"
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
        key: "opc",
        type: "function",
        featureTitle: "OPC",
        detail: "一人公司实操挑战赛",
        buttonText: "入口",
        color: "#E978A7",
        route: "",
        comingSoonText: "OPC 入口还在搭"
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
        key: "leaf-empty",
        type: "empty",
        color: "#3F8F6B"
      }
    ]
  },

  async onLoad() {
    this.syncCustomTabBar()
    await this.loadUserInfo()
    this.syncActionCards()
    await this.loadVerifyPendingCount()
  },

  async onShow() {
    this.syncCustomTabBar()
    await this.loadUserInfo()
    this.syncActionCards()
    await this.loadVerifyPendingCount()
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
    const state = await userStateService.refreshUserState()
    const nickname = state.nickname || "大"
    const fcId = state.fcId || "FC-000001"
    const avatarKey = state.avatarKey || "default"
    const firstLetter = nickname ? nickname.charAt(0) : "大"
    const avatarBgColor = this.getAvatarColor(nickname)
    const avatarImageSrc = state.avatarUrl || this.getAvatarImageSrc(avatarKey)

    this.setData({
      nickname,
      fcId,
      avatarKey,
      avatarImageSrc,
      firstLetter,
      avatarBgColor
    })
  },

  syncActionCards() {
    this.setData({
      actionCards: this.data.actionCards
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

    wx.navigateTo({
      url: "/pkg/base/hunter_center/hunter_center?scene=self"
    })
  },

  handleSettingsTap() {
    this.triggerImpactFeedback()

    wx.navigateTo({
      url: "/pkgBase/pages/merchant_store_list/merchant_store_list"
    })
  },

  handleInviteTap() {
    wx.navigateTo({
      url: "/pkg/base/invite/invite"
    })
  },

  handleVerifyTap() {
    const userCount = Number(this.data.userVerifyPendingCount || 0)
    const merchantCount = Number(this.data.merchantVerifyPendingCount || 0)

    let targetMode = "user"

    if (userCount <= 0 && merchantCount > 0) {
      targetMode = "merchant"
    } else if (userCount > 0) {
      targetMode = "user"
    }

    wx.navigateTo({
      url: `/pkg/base/verify_center/verify_center?mode=${targetMode}`
    })
  },

  handleVaultTap() {
    wx.navigateTo({
      url: "/pkg/base/vault/vault"
    })
  },

  handleMessageTap() {
    wx.navigateTo({
      url: "/pkg/base/base_intel/base_intel"
    })
  },

  handleOrderTap() {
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
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_store_list/merchant_store_list"
    })
  },

  async handleHunterEnter() {
    const state = await userStateService.refreshUserState()
    const hasHunter = !!(state && state.hasHunter)

    if (hasHunter) {
      wx.navigateTo({
        url: "/pkg/base/hunter_center/hunter_center"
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

  handleActionSwiperChange(e) {
    const current = e && e.detail ? Number(e.detail.current || 0) : 0
    this.setData({
      currentActionIndex: current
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

    if (key === "portal") {
      this.handlePortalEnter()
      return
    }

    if (key === "invite") {
      this.handleInviteTap()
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
