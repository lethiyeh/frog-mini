const incomeService = require("../../services/merchant-income-service")
const merchantCloudService = require("../../services/merchant-cloud-service")
const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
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

Page({
  data: {
    loading: false,
    pageStoreId: "",
    hasStoreContext: true,
    storeId: "",
    storeName: "当前会员店",
    orderCount: 0,
    hasIncomeData: false,
    coreCards: [],
    settleRows: [],
    costRows: []
  },

  async onLoad(options) {
    const pageStoreId = (options && (options.storeId || options.id)) || ""
    this.setData({ pageStoreId })
    if (!await this.ensureMerchantAccess()) return
    await this.loadIncome(options || {})
  },

  async onShow() {
    if (!await this.ensureMerchantAccess()) return
    await this.loadIncome()
  },

  async ensureMerchantAccess() {
    const identity = getPrivateIdentity()
    if (!identity.canUseFcIdentity) {
      this.showIdentityGuide("更多功能请先登录", identity)
      this.setData({
        hasStoreContext: false,
        hasIncomeData: false,
        storeName: "更多功能请先登录"
      })
      return false
    }

    const profile = await merchantCloudService.getMerchantProfile()
    if (profile) return true

    this.showMerchantRequiredGuide()
    this.setData({
      hasStoreContext: false,
      hasIncomeData: false,
      storeName: "需要商户身份"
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
      content: "开通商户身份后，才能查看商户收益。",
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

  moneyText(value) {
    return `¥${incomeService.formatMoney(value)}`
  },

  buildViewData(summary) {
    const data = summary || {}
    const hasStoreContext = data.hasStoreContext !== false
    const hasIncomeData = Number(data.orderCount || 0) > 0

    return {
      hasStoreContext,
      storeId: data.storeId || "",
      storeName: data.storeName || "当前会员店",
      orderCount: data.orderCount || 0,
      hasIncomeData,
      coreCards: [
        {
          key: "today",
          label: "今日收入",
          value: this.moneyText(data.todayIncomeAmount),
          desc: "按当前店铺今日订单汇总"
        },
        {
          key: "total",
          label: "累计收入",
          value: this.moneyText(data.totalIncomeAmount),
          desc: "当前店铺历史收入结果"
        }
      ],
      settleRows: [
        {
          key: "pending",
          label: "待结算",
          value: this.moneyText(data.pendingSettleAmount)
        },
        {
          key: "available",
          label: "可结算",
          value: this.moneyText(data.availableSettleAmount)
        },
        {
          key: "settled",
          label: "已结算",
          value: this.moneyText(data.settledAmount)
        }
      ],
      costRows: [
        {
          key: "serviceFee",
          label: "平台服务费",
          value: this.moneyText(data.platformServiceFeeAmount)
        },
        {
          key: "rewardCost",
          label: "奖励支出 / 推广支出",
          value: this.moneyText(data.rewardCostAmount)
        }
      ]
    }
  },

  async loadIncome(options = {}) {
    if (!await this.ensureMerchantAccess()) return

    this.setData({ loading: true })

    try {
      const summary = await incomeService.getMerchantIncomeSummary({
        storeId: options.storeId || options.id || this.data.pageStoreId
      })
      this.setData(this.buildViewData(summary))
    } catch (error) {
      console.error("读取会员店收入失败：", error)
      wx.showToast({
        title: "收入读取失败",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  handleBackHome() {
    wx.navigateTo({
      url: "/pkg/base/hunter_center/hunter_center?scene=self"
    })
  },

  handleGoStoreList() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_store_list/merchant_store_list"
    })
  }
})
