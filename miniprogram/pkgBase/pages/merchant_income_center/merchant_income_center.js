const incomeService = require("../../services/merchant-income-service")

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
    await this.loadIncome(options || {})
  },

  async onShow() {
    await this.loadIncome()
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
      url: "/pkgBase/pages/merchant_home/merchant_home"
    })
  },

  handleGoStoreList() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_store_list/merchant_store_list"
    })
  }
})
