const demoData = require("../../services/demo-data")

Page({
  data: {
    order: {
      orderNo: "demo-order-1",
      goodsName: "示例商品",
      status: "待处理",
      amount: "99.00",
      buyerName: "陈小满",
      orderTime: "2026-04-20 10:30"
    }
  },

  onLoad(options) {
    const orderNo = options.id || "demo-order-1"
    const demoOrder = demoData.getDemoOrderById(orderNo)

    if (demoOrder) {
      this.setData({
        order: {
          orderNo: demoOrder.id,
          goodsName: demoOrder.goodsName,
          status: demoOrder.status,
          amount: demoOrder.amount,
          buyerName: demoOrder.buyerName,
          orderTime: demoOrder.orderTime
        }
      })
      return
    }

    this.setData({ "order.orderNo": orderNo })
  },

  handleContactBuyer() {
    wx.showToast({
      title: "联系买家壳已触发",
      icon: "none"
    })
  },

  handleMarkDone() {
    wx.showToast({
      title: "标记处理壳已触发",
      icon: "none"
    })
  },

  handleBackToOrders() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_orders/merchant_orders"
    })
  }
})
