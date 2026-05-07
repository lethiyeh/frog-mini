const db = wx.cloud.database()

Page({
  data: {
    nickname: "",
    userId: "",
    contact: "",
    pageName: "",
    problemType: "",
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

  onPageInput(e) {
    this.setData({
      pageName: (e.detail.value || "").trim()
    })
  },

  onTypeInput(e) {
    this.setData({
      problemType: (e.detail.value || "").trim()
    })
  },

  onContentInput(e) {
    this.setData({
      content: (e.detail.value || "").trim()
    })
  },

  async submitFeedback() {
    const { nickname, userId, contact, pageName, problemType, content, loading } = this.data

    if (loading) return

    if (!contact) {
      wx.showToast({
        title: "请填写联系方式",
        icon: "none"
      })
      return
    }

    if (!pageName) {
      wx.showToast({
        title: "请填写问题页面",
        icon: "none"
      })
      return
    }

    if (!problemType) {
      wx.showToast({
        title: "请填写问题类型",
        icon: "none"
      })
      return
    }

    if (!content) {
      wx.showToast({
        title: "请填写问题描述",
        icon: "none"
      })
      return
    }

    this.setData({ loading: true })

    try {
      await db.collection("fc_cobuild_feedbacks").add({
        data: {
          nickname: nickname || "",
          fc_id: userId || "",
          contact: contact,
          page_name: pageName,
          problem_type: problemType,
          content: content,
          status: "待查看",
          source: "问题反馈",
          createTime: new Date()
        }
      })

      wx.showToast({
        title: "提交成功",
        icon: "success"
      })

      this.setData({
        contact: "",
        pageName: "",
        problemType: "",
        content: ""
      })

      setTimeout(() => {
        wx.navigateBack({
          delta: 1
        })
      }, 800)
    } catch (err) {
      console.error("提交反馈失败：", err)
      wx.showToast({
        title: "提交失败",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  }
})