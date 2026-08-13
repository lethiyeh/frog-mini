const memberService = require("../../services/merchant-member-service")
const merchantCloudService = require("../../services/merchant-cloud-service")
const userStateService = require("../../../shared/services/user-state-service")

function normalizeText(value) {
  return String(value || "").trim()
}

function canShowLocalDemoNotice() {
  try {
    const accountInfo = wx.getAccountInfoSync()
    return normalizeText(accountInfo && accountInfo.miniProgram && accountInfo.miniProgram.envVersion) !== "release"
  } catch (error) {
    return true
  }
}

function triggerHaptic() {
  if (!wx || typeof wx.vibrateShort !== "function") return

  try {
    wx.vibrateShort({ type: "medium" })
  } catch (error) {
    try {
      wx.vibrateShort()
    } catch (fallbackError) {
      // Ignore unsupported haptic feedback.
    }
  }
}

function normalizeMemberView(member) {
  const treasureOrderCount = Number(member.treasureOrderCount || member.orderCount || 0)
  const radarActivityCount = Number(member.radarActivityCount || member.activityCount || 0)
  const validActionCount = Number(member.validActionCount || (treasureOrderCount + radarActivityCount) || member.orderCount || 0)

  return Object.assign({}, member, {
    treasureOrderCount,
    radarActivityCount,
    validActionCount,
    lastActionText: member.lastActionText || member.lastOrderText || "暂无记录"
  })
}

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: !!fcId && !forceVisitorMode
  }
}

function buildCustomerSummary(members = []) {
  const now = Date.now()
  const sevenDays = 7 * 24 * 60 * 60 * 1000
  return {
    total: members.length,
    repeat: members.filter(item => Number(item.validActionCount || 0) >= 2).length,
    recent: members.filter(item => item.firstActionTimestamp && now - item.firstActionTimestamp <= sevenDays).length,
    revisit: members.filter(item => Array.isArray(item.tags) && item.tags.includes("可回访")).length
  }
}

Page({
  data: {
    todayCards: [],
    levelCards: [],
    reminders: [],
    members: [],
    hasMembers: false,
    loading: true,
    hasPendingReferrerApplications: false,
    hasPendingPartnerApplications: false,
    activeManageTab: "customers",
    activeCustomerEntry: "analytics",
    customerSummary: buildCustomerSummary(),
    emptyTitle: "暂无客户",
    emptyDesc: "用户完成有效购买或活动后，会进入企业客户档案。"
  },

  async onLoad() {
    if (!await this.ensureMerchantAccess()) return
    this.loadMembers()
  },

  onShow() {
    this.loadReferrerNotice()
  },

  async loadReferrerNotice() {
    const storeId = normalizeText(merchantCloudService.getLocalMerchantId && merchantCloudService.getLocalMerchantId())
    const hasLocalDemoNotice = !!storeId && canShowLocalDemoNotice()
    this.setData({
      hasPendingReferrerApplications: hasLocalDemoNotice,
      hasPendingPartnerApplications: hasLocalDemoNotice
    })
  },

  async ensureMerchantAccess() {
    const identity = getPrivateIdentity()
    if (!identity.canUseFcIdentity) {
      this.showIdentityGuide("更多功能请先登录", identity)
      this.setData({
        loading: false,
        hasMembers: false,
        members: [],
        emptytitle: "更多功能请先登录",
        emptyDesc: "更多功能请先登录"
      })
      return false
    }

    const profile = await merchantCloudService.getMerchantProfile()
    if (profile) return true

    this.showMerchantRequiredGuide()
    this.setData({
      loading: false,
      hasMembers: false,
      members: [],
        emptyTitle: "需要合作伙伴身份",
        emptyDesc: "完成企业主体认证后，才能查看企业客户。"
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
      content: "完成企业主体认证后，才能查看企业客户。",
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

  async loadMembers() {
    if (!await this.ensureMerchantAccess()) return

    this.setData({ loading: true })

    try {
      const archive = await memberService.getMerchantMemberArchive()
      const members = (archive.members || []).map(normalizeMemberView)

      this.setData({
        todayCards: archive.todayCards || [],
        levelCards: archive.levelCards || [],
        reminders: archive.reminders || [],
        members,
        hasMembers: members.length > 0,
        customerSummary: buildCustomerSummary(members),
        loading: false,
        emptyTitle: "暂无客户",
        emptyDesc: "用户完成有效购买或活动后，会进入企业客户档案。"
      })
    } catch (error) {
      console.error("读取客户订单聚合失败：", error)

      this.setData({
        todayCards: [],
        levelCards: [],
        reminders: [],
        members: [],
        hasMembers: false,
        customerSummary: buildCustomerSummary(),
        loading: false,
        emptyTitle: "客户读取失败",
        emptyDesc: "当前没有读到真实会员数据，请稍后重试。"
      })

      wx.showToast({
        title: "客户数据读取失败",
        icon: "none"
      })
    }
  },

  handleMemberTap(event) {
    const { id } = event.currentTarget.dataset

    if (!id) {
      wx.showToast({
        title: "会员资料整理中",
        icon: "none"
      })
      return
    }

    triggerHaptic()
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_member_detail/merchant_member_detail?id=${encodeURIComponent(id)}`
    })
  },

  handleRulesTap() {
    triggerHaptic()
    this.setData({ activeCustomerEntry: "members" })
    wx.showToast({
      title: "功能搭建中",
      icon: "none"
    })
  },

  handleAllCustomersTap(event) {
    const key = String(event.currentTarget.dataset.key || "all").trim()
    triggerHaptic()

    if (key === "analytics") {
      this.setData({ activeCustomerEntry: key })
      wx.showToast({
        title: "客户数据分析正在搭建中",
        icon: "none"
      })
      return
    }

    this.setData({ activeCustomerEntry: "all" }, () => {
      wx.navigateTo({
        url: "/pkgBase/pages/merchant_customer_archive/merchant_customer_archive"
      })
    })
  },

  handleManageTabTap(event) {
    const key = String(event.currentTarget.dataset.key || "").trim()
    if (!["customers", "referrers", "partners"].includes(key) || key === this.data.activeManageTab) return
    triggerHaptic()
    this.setData({ activeManageTab: key })
    wx.setNavigationBarTitle({
      title: key === "referrers" ? "推荐官管理" : key === "partners" ? "合作伙伴管理" : "客户管理"
    })
    wx.pageScrollTo({ scrollTop: 0, duration: 180 })
  },

  handleReferrerApplicationsTap() {
    triggerHaptic()
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_referrer_applications/merchant_referrer_applications"
    })
  },

  handleReferrerGoodsTap() {
    triggerHaptic()
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_referrer_goods/merchant_referrer_goods"
    })
  },

  handleReferrerPeopleTap() {
    triggerHaptic()
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_referrer_people/merchant_referrer_people"
    })
  },

  handlePartnerApplicationsTap() {
    triggerHaptic()
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_partner_applications/merchant_partner_applications"
    })
  },

  handlePartnerCompaniesTap() {
    triggerHaptic()
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_partner_companies/merchant_partner_companies"
    })
  },

  handleTodoTap() {
    triggerHaptic()
    wx.showToast({
      title: "功能正在搭建中",
      icon: "none"
    })
  }
})
