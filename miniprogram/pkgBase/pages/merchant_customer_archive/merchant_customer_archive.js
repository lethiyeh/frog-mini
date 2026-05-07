const customerService = require("../../services/merchant-customer-service")

Page({
  data: {
    loading: false,
    pageStoreId: "",
    hasStoreContext: true,
    storeId: "",
    storeName: "当前会员店",
    customerTotal: 0,
    oldCustomerTotal: 0,
    repurchaseCustomerTotal: 0,
    hasCustomerData: false,
    statCards: [],
    customers: []
  },

  async onLoad(options) {
    const pageStoreId = (options && (options.storeId || options.id)) || ""
    this.setData({ pageStoreId })
    await this.loadCustomerArchive(options || {})
  },

  async onShow() {
    await this.loadCustomerArchive()
  },

  buildViewData(archive) {
    const data = archive || {}
    const hasStoreContext = data.hasStoreContext !== false
    const customerTotal = Number(data.customerTotal || 0)
    const oldCustomerTotal = Number(data.oldCustomerTotal || 0)
    const repurchaseCustomerTotal = Number(data.repurchaseCustomerTotal || 0)

    return {
      hasStoreContext,
      storeId: data.storeId || "",
      storeName: data.storeName || "当前会员店",
      customerTotal,
      oldCustomerTotal,
      repurchaseCustomerTotal,
      hasCustomerData: customerTotal > 0,
      customers: data.customers || [],
      statCards: [
        {
          key: "customerTotal",
          label: "客户总数",
          value: customerTotal
        },
        {
          key: "oldCustomerTotal",
          label: "老客户数",
          value: oldCustomerTotal
        },
        {
          key: "repurchaseCustomerTotal",
          label: "复购客户数",
          value: repurchaseCustomerTotal
        }
      ]
    }
  },

  async loadCustomerArchive(options = {}) {
    this.setData({ loading: true })

    try {
      const archive = await customerService.getMerchantCustomerArchive({
        storeId: options.storeId || options.id || this.data.pageStoreId
      })
      this.setData(this.buildViewData(archive))
    } catch (error) {
      console.error("读取老客户资料失败：", error)
      wx.showToast({
        title: "客户资料读取失败",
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
  },

  openCustomerProfile(e) {
    const targetFcId = String((e.currentTarget.dataset.fcId || "")).trim()
    if (!targetFcId) {
      wx.showToast({
        title: "客户主页整理中",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: `/pkg/base/hunter_center/hunter_center?targetFcId=${encodeURIComponent(targetFcId)}`
    })
  }
})
