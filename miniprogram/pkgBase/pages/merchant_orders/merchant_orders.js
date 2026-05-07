const demoData = require("../../services/demo-data")

Page({
  data: {
    orders: demoData.getDemoOrderList(),
    totalCount: 0,
    pendingCount: 0,
    finishedCount: 0
  },

  onLoad() {
    this.refreshStats()
  },

  refreshStats() {
    const orders = this.data.orders || []

    this.setData({
      totalCount: orders.length,
      pendingCount: orders.filter(item => item.status === "待处理").length,
      finishedCount: orders.filter(item => item.status === "已完成").length
    })
  },

  handleOrderTap(e) {
    const item = e.currentTarget.dataset.item || {}
    const orderId = item.id || ""

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_order_detail/merchant_order_detail?id=${orderId}`
    })
  }
})
