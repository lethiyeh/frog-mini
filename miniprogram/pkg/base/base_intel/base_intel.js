Page({
  data: {
    currentTab: "merchant",
    tabs: [
      { key: "merchant", text: "商家", unread: 1 },
      { key: "social", text: "互动", unread: 1 },
      { key: "group", text: "社群", unread: 0 },
      { key: "system", text: "系统", unread: 1 }
    ],
    messages: [
      {
        id: "merchant-1",
        type: "merchant",
        badge: "商家",
        title: "你关注的店刚有新动静",
        desc: "有商家上了新宝物，也有新的活动入口正在挂出。",
        time: "今天",
        unread: true
      },
      {
        id: "merchant-2",
        type: "merchant",
        badge: "商家",
        title: "一间店刚把优惠挂出来了",
        desc: "你之前留意过的那家店，刚放出新的优惠信息。",
        time: "昨天",
        unread: false
      },
      {
        id: "social-1",
        type: "social",
        badge: "互动",
        title: "有人回应了你的线索",
        desc: "你之前留下的一条内容，刚收到新的回应。",
        time: "刚刚",
        unread: true
      },
      {
        id: "social-2",
        type: "social",
        badge: "互动",
        title: "有人提到了你",
        desc: "有一条新的互动和你有关，进去看看在说什么。",
        time: "今天",
        unread: false
      },
      {
        id: "group-1",
        type: "group",
        badge: "社群",
        title: "你所在的群有新动静",
        desc: "群里刚冒出一条新的讨论线索，可以进去看看。",
        time: "今天",
        unread: false
      },
      {
        id: "system-1",
        type: "system",
        badge: "系统",
        title: "系统有一条新提醒",
        desc: "部分链路刚完成更新，你能用到的东西更多了。",
        time: "今天",
        unread: true
      }
    ],
    visibleMessages: []
  },

  onLoad() {
    this.updateVisibleMessages()
  },

  onShow() {
    this.updateVisibleMessages()
  },

  switchTab(e) {
    const key = e.currentTarget.dataset.key || "merchant"
    this.setData(
      {
        currentTab: key
      },
      () => {
        this.updateVisibleMessages()
      }
    )
  },

  updateVisibleMessages() {
    const currentTab = this.data.currentTab
    const messages = this.data.messages || []
    const visibleMessages = messages.filter(item => item.type === currentTab)

    this.setData({
      visibleMessages
    })
  },

  openMessage(e) {
    const id = e.currentTarget.dataset.id
    const type = e.currentTarget.dataset.type

    wx.navigateTo({
      url: "/pkg/base/intel_detail/intel_detail?type=" + type + "&id=" + id
    })
  }
})