const db = wx.cloud.database()

Page({
  data: {
    loading: true,
    type: "",
    title: "",
    status: "",
    statusClass: "waiting",
    time: "",
    tipText: "",
    detailRows: []
  },

  onLoad(options) {
    const source = options.source || ""
    const id = options.id || ""

    if (!source || !id) {
      wx.showToast({
        title: "记录参数缺失",
        icon: "none"
      })
      return
    }

    this.loadDetail(source, id)
  },

  goBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack({
        delta: 1
      })
    } else {
      wx.navigateTo({
        url: "/pkg/cobuild/cobuild_record/cobuild_record"
      })
    }
  },

  async loadDetail(source, id) {
    this.setData({ loading: true })

    try {
      let collectionName = ""

      if (source === "suggestion") {
        collectionName = "fc_cobuild_suggestions"
      } else if (source === "feedback") {
        collectionName = "fc_cobuild_feedbacks"
      } else if (source === "join") {
        collectionName = "fc_cobuild_joins"
      }

      if (!collectionName) {
        wx.showToast({
          title: "记录类型错误",
          icon: "none"
        })
        return
      }

      const res = await db.collection(collectionName).doc(id).get()
      const item = res.data || {}

      const normalized = this.normalizeStatus(item.status, item.reply_text || "")
      const detailRows = this.buildDetailRows(source, item)

      this.setData({
        loading: false,
        type: source === "suggestion" ? "建议" : source === "feedback" ? "反馈" : "申请",
        title: this.getTitle(source, item),
        status: normalized.label,
        statusClass: normalized.className,
        time: this.formatTime(item.createTime),
        tipText: normalized.tip,
        detailRows
      })
    } catch (err) {
      console.error("读取共建详情失败：", err)
      this.setData({ loading: false })

      wx.showToast({
        title: "读取失败",
        icon: "none"
      })
    }
  },

  getTitle(source, item) {
    if (source === "suggestion") {
      return item.title || "未命名建议"
    }

    if (source === "feedback") {
      return (item.page_name || "未命名页面") + " / " + (item.problem_type || "未分类问题")
    }

    return (item.city || "未填城市") + " / " + (item.direction || "未填方向")
  },

  buildDetailRows(source, item) {
    if (source === "suggestion") {
      return [
        { label: "提交人", value: (item.nickname || "") + " / " + (item.fc_id || "") },
        { label: "联系方式", value: item.contact || "未填写" },
        { label: "建议主题", value: item.title || "未填写" },
        { label: "建议内容", value: item.content || "未填写" }
      ]
    }

    if (source === "feedback") {
      return [
        { label: "反馈人", value: (item.nickname || "") + " / " + (item.fc_id || "") },
        { label: "联系方式", value: item.contact || "未填写" },
        { label: "问题页面", value: item.page_name || "未填写" },
        { label: "问题类型", value: item.problem_type || "未填写" },
        { label: "问题描述", value: item.content || "未填写" }
      ]
    }

    return [
      { label: "申请人", value: (item.nickname || "") + " / " + (item.fc_id || "") },
      { label: "联系方式", value: item.contact || "未填写" },
      { label: "所在城市", value: item.city || "未填写" },
      { label: "共建方向", value: item.direction || "未填写" },
      { label: "可提供资源", value: item.resource || "未填写" },
      { label: "补充说明", value: item.content || "未填写" }
    ]
  },

  normalizeStatus(status, replyText) {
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

    const current = statusMap[status] || statusMap["待查看"]

    return {
      label: current.label,
      className: current.className,
      tip: replyText || current.tip
    }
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