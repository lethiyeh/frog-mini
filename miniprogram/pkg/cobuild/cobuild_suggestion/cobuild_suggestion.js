const db = wx.cloud.database()

Page({
  data: {
    nickname: "",
    userId: "",
    contact: "",
    title: "",
    content: "",
    loading: false
  },

  onLoad() {
    this.setData({
      nickname: wx.getStorageSync("fc_nickname") || "",
      userId: wx.getStorageSync("fc_id") || ""
    })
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

  onContactInput(e) {
    this.setData({
      contact: (e.detail.value || "").trim()
    })
  },

  onTitleInput(e) {
    this.setData({
      title: (e.detail.value || "").trim()
    })
  },

  onContentInput(e) {
    this.setData({
      content: (e.detail.value || "").trim()
    })
  },

  async submitSuggestion() {
    const { nickname, userId, contact, title, content, loading } = this.data

    if (loading) return

    if (!title) {
      wx.showToast({
        title: "请填写建议主题",
        icon: "none"
      })
      return
    }

    if (!content) {
      wx.showToast({
        title: "请填写建议内容",
        icon: "none"
      })
      return
    }

    if (!contact) {
      wx.showToast({
        title: "请填写联系方式",
        icon: "none"
      })
      return
    }

    this.setData({ loading: true })

    try {
      await db.collection("fc_cobuild_suggestions").add({
        data: {
          nickname: nickname || "",
          fc_id: userId || "",
          contact: contact,
          title: title,
          content: content,
          status: "待查看",
          source: "提交建议",
          createTime: new Date()
        }
      })

      wx.showToast({
        title: "提交成功",
        icon: "success"
      })

      this.setData({
        contact: "",
        title: "",
        content: ""
      })

      setTimeout(() => {
        wx.navigateBack({
          delta: 1
        })
      }, 800)
    } catch (err) {
      console.error("提交建议失败：", err)
      wx.showToast({
        title: "提交失败",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  }
})