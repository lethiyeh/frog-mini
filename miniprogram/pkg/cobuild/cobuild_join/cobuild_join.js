const db = wx.cloud.database()

Page({
  data: {
    nickname: "",
    userId: "",
    contact: "",
    city: "",
    direction: "",
    resource: "",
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

  onCityInput(e) {
    this.setData({
      city: (e.detail.value || "").trim()
    })
  },

  onDirectionInput(e) {
    this.setData({
      direction: (e.detail.value || "").trim()
    })
  },

  onResourceInput(e) {
    this.setData({
      resource: (e.detail.value || "").trim()
    })
  },

  onContentInput(e) {
    this.setData({
      content: (e.detail.value || "").trim()
    })
  },

  async submitJoin() {
    const {
      nickname,
      userId,
      contact,
      city,
      direction,
      resource,
      content,
      loading
    } = this.data

    if (loading) return

    if (!contact) {
      wx.showToast({
        title: "请填写联系方式",
        icon: "none"
      })
      return
    }

    if (!city) {
      wx.showToast({
        title: "请填写所在城市",
        icon: "none"
      })
      return
    }

    if (!direction) {
      wx.showToast({
        title: "请填写共建方向",
        icon: "none"
      })
      return
    }

    if (!resource) {
      wx.showToast({
        title: "请填写你能提供什么",
        icon: "none"
      })
      return
    }

    if (!content) {
      wx.showToast({
        title: "请填写补充说明",
        icon: "none"
      })
      return
    }

    this.setData({ loading: true })

    try {
      await db.collection("fc_cobuild_joins").add({
        data: {
          nickname: nickname || "",
          fc_id: userId || "",
          contact: contact,
          city: city,
          direction: direction,
          resource: resource,
          content: content,
          status: "待查看",
          source: "共建申请",
          createTime: new Date()
        }
      })

      wx.showToast({
        title: "提交成功",
        icon: "success"
      })

      this.setData({
        contact: "",
        city: "",
        direction: "",
        resource: "",
        content: ""
      })

      setTimeout(() => {
        wx.navigateBack({
          delta: 1
        })
      }, 800)
    } catch (err) {
      console.error("提交共建申请失败：", err)
      wx.showToast({
        title: "提交失败",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  }
})