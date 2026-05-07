const db = wx.cloud.database()

Page({
  data: {
    loading: true,
    records: []
  },

  onLoad() {
    this.loadRecords()
  },

  onShow() {
    this.loadRecords()
  },

  goBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack({
        delta: 1
      })
    } else {
      wx.navigateTo({
        url: "/pkg/cobuild/cobuild/cobuild"
      })
    }
  },

  openRecord(e) {
    const id = e.currentTarget.dataset.id
    const source = e.currentTarget.dataset.source

    wx.navigateTo({
      url: `/pkg/cobuild/cobuild_record_detail/cobuild_record_detail?id=${id}&source=${source}`
    })
  },

  async loadRecords() {
    const fcId = wx.getStorageSync("fc_id") || ""

    if (!fcId) {
      this.setData({
        loading: false,
        records: []
      })
      return
    }

    this.setData({
      loading: true
    })

    try {
      const [suggestionRes, feedbackRes, joinRes] = await Promise.all([
        db.collection("fc_cobuild_suggestions")
          .where({ fc_id: fcId })
          .orderBy("createTime", "desc")
          .get(),
        db.collection("fc_cobuild_feedbacks")
          .where({ fc_id: fcId })
          .orderBy("createTime", "desc")
          .get(),
        db.collection("fc_cobuild_joins")
          .where({ fc_id: fcId })
          .orderBy("createTime", "desc")
          .get()
      ])

      const suggestions = (suggestionRes.data || []).map(item => this.normalizeRecord({
        id: item._id,
        source: "suggestion",
        type: "建议",
        title: item.title || "未命名建议",
        status: item.status || "待查看",
        replyText: item.reply_text || "",
        createTime: item.createTime
      }))

      const feedbacks = (feedbackRes.data || []).map(item => this.normalizeRecord({
        id: item._id,
        source: "feedback",
        type: "反馈",
        title: (item.page_name || "未命名页面") + " / " + (item.problem_type || "未分类问题"),
        status: item.status || "待查看",
        replyText: item.reply_text || "",
        createTime: item.createTime
      }))

      const joins = (joinRes.data || []).map(item => this.normalizeRecord({
        id: item._id,
        source: "join",
        type: "申请",
        title: (item.city || "未填城市") + " / " + (item.direction || "未填方向"),
        status: item.status || "待查看",
        replyText: item.reply_text || "",
        createTime: item.createTime
      }))

      const records = [...suggestions, ...feedbacks, ...joins].sort((a, b) => {
        return b.timestamp - a.timestamp
      })

      this.setData({
        loading: false,
        records
      })
    } catch (err) {
      console.error("读取共建记录失败：", err)
      this.setData({
        loading: false,
        records: []
      })

      wx.showToast({
        title: "读取失败",
        icon: "none"
      })
    }
  },

  normalizeRecord(item) {
    const statusMap = {
      "待查看": {
        label: "待查看",
        className: "waiting",
        tip: "我们还没有看到这条内容，请稍等。"
      },
      "已收到": {
        label: "已收到",
        className: "received",
        tip: "感谢你的参与和配合，我们已经查看这条内容。如有必要，后续会再联系你。"
      },
      "跟进中": {
        label: "跟进中",
        className: "processing",
        tip: "这条内容正在评估或处理中，请耐心等待。"
      },
      "已归档": {
        label: "已归档",
        className: "archived",
        tip: "这条内容已经记录归档，如后续需要进一步沟通，我们会再联系你。"
      }
    }

    const current = statusMap[item.status] || statusMap["待查看"]
    const timestamp = this.toTimestamp(item.createTime)

    return {
      id: item.id,
      source: item.source,
      type: item.type,
      title: item.title,
      status: current.label,
      statusClass: current.className,
      tipText: item.replyText || current.tip,
      time: this.formatTime(item.createTime),
      timestamp
    }
  },

  toTimestamp(timeValue) {
    if (!timeValue) return 0

    const date = new Date(timeValue)
    const time = date.getTime()

    if (isNaN(time)) return 0
    return time
  },

  formatTime(timeValue) {
    if (!timeValue) return ""

    const date = new Date(timeValue)
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, "0")
    const day = String(date.getDate()).padStart(2, "0")

    return `${year}.${month}.${day}`
  }
})