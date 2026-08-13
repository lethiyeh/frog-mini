Page({
  data: {
    channels: [
      {
        key: "order_updates",
        name: "订单动态",
        summary: "物流、核销、退款与售后进展会显示在这里",
        icon: "/images/merchant-menu/product-order.svg",
        unreadCount: 0,
        latestTime: ""
      },
      {
        key: "merchant_chat",
        name: "联系商家",
        summary: "商家围绕商品订单的回复会显示在这里",
        icon: "/images/navigation/message-center.svg",
        unreadCount: 0,
        latestTime: ""
      }
    ]
  },

  onShow() {
    this.refreshMessages()
  },

  refreshMessages() {
    // 未读数只接真实订单事件与真实会话；数据服务接入前保持为 0，不制造红点。
  },

  openChannel(event) {
    const key = String(event.currentTarget.dataset.key || "").trim()
    const channel = this.data.channels.find(item => item.key === key)
    if (!channel) return
    wx.showToast({
      title: channel.key === "order_updates" ? "暂无新的订单动态" : "暂无新的商家回复",
      icon: "none"
    })
  }
})
