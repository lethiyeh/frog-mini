const db = wx.cloud.database()

Page({
  data: {
    inputValue: "",
    loading: false
  },

  onLoad(options = {}) {
    const inviterId = wx.getStorageSync("pending_inviter_id") || ""
    const fromAccountLogin = String(options.fromAccountLogin || "") === "1"

    if (inviterId && !fromAccountLogin) {
      wx.redirectTo({
        url: "/pages/account/account"
      })
    }
  },

  onInputChange(e) {
    this.setData({
      inputValue: (e.detail.value || "").trim()
    })
  },

  async confirmIdentity() {
    const value = this.data.inputValue

    if (!value) {
      wx.showToast({
        title: "请输入身份信息",
        icon: "none"
      })
      return
    }

    if (this.data.loading) return
    this.setData({ loading: true })

    try {
      const nicknameRes = await db.collection("fc_nicknames")
        .where({
          nickname: value
        })
        .get()

      let user = null

      if (nicknameRes.data && nicknameRes.data.length > 0) {
        user = nicknameRes.data[0]
      } else {
        const fcIdRes = await db.collection("fc_nicknames")
          .where({
            fc_id: value
          })
          .get()

        if (fcIdRes.data && fcIdRes.data.length > 0) {
          user = fcIdRes.data[0]
        }
      }

      if (!user) {
        wx.showToast({
          title: "你还没有身份，请先返回上一步创建身份",
          icon: "none"
        })
        return
      }

      wx.setStorageSync("fc_nickname", user.nickname || "")
      wx.setStorageSync("fc_id", user.fc_id || "")
      wx.setStorageSync("fc_mid", user._id || "")
      wx.setStorageSync("user_type", user.user_type || "user")
      wx.setStorageSync("is_root", !!user.is_root)

      wx.switchTab({
        url: "/pages/treasure/treasure"
      })
    } catch (err) {
      console.error("身份确认失败：", err)
      wx.showToast({
        title: "确认失败",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  goBack() {
    wx.navigateBack({
      delta: 1
    })
  }
})