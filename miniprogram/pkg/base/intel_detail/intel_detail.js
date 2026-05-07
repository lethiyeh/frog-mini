Page({
  data: {
    id: "",
    type: "merchant",
    detail: null
  },

  onLoad(options) {
    const id = String((options && options.id) || "").trim()
    const type = String((options && options.type) || "merchant").trim()

    this.setData({
      id,
      type
    })

    this.loadDetail(id, type)
  },

  loadDetail(id, type) {
    const sourceMap = {
      merchant: {
        badge: "商家",
        title: "你关注的店刚有新动静",
        desc: "有商家上了新宝物，也有新的活动入口正在挂出。",
        time: "今天"
      },
      social: {
        badge: "互动",
        title: "有人回应了你的线索",
        desc: "你之前留下的一条内容，刚收到新的回应。",
        time: "刚刚"
      },
      group: {
        badge: "社群",
        title: "你所在的群有新动静",
        desc: "群里刚冒出一条新的讨论线索，可以进去看看。",
        time: "今天"
      },
      system: {
        badge: "系统",
        title: "系统有一条新提醒",
        desc: "部分链路刚完成更新，你能用到的东西更多了。",
        time: "今天"
      }
    }

    const detail = sourceMap[type] || sourceMap.merchant

    this.setData({
      detail: {
        id,
        type,
        ...detail
      }
    })
  }
})