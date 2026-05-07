const db = wx.cloud.database()

Page({
  data: {
    paymentVerified: false,
    paymentVerifyTime: "",
    agree: false,
    saving: false
  },

  onLoad() {
    this.loadPageData()
  },

  onShow() {
    this.loadPageData()
  },

  async loadPageData() {
    const fcId = wx.getStorageSync("fc_id") || ""

    let paymentVerified = false
    let paymentVerifyTime = ""

    if (fcId) {
      try {
        const res = await db.collection("fc_user_profiles").where({
          fc_id: fcId
        }).get()

        const profile = res.data && res.data.length ? res.data[0] : null

        if (profile) {
          paymentVerified = !!profile.payment_verified
          paymentVerifyTime = profile.payment_verify_time || paymentVerifyTime
        }
      } catch (error) {
        console.error("支付认证页读取失败：", error)
      }
    }

    this.setData({
      paymentVerified,
      paymentVerifyTime,
      agree: false,
      saving: false
    })
  },

  toggleAgree() {
    this.setData({
      agree: !this.data.agree
    })
  },

  handleResetTap() {
    this.setData({
      paymentVerified: false,
      agree: false
    })
  },

  formatNow() {
    const date = new Date()
    const year = date.getFullYear()
    const month = `${date.getMonth() + 1}`.padStart(2, "0")
    const day = `${date.getDate()}`.padStart(2, "0")
    return `${year}.${month}.${day}`
  },

  async submitPaymentVerify() {
    if (this.data.saving) return

    if (!this.data.agree) {
      wx.showToast({
        title: "请先确认开启支付认证",
        icon: "none"
      })
      return
    }

    const fcId = wx.getStorageSync("fc_id") || ""
    const paymentVerifyTime = this.formatNow()

    this.setData({
      saving: true
    })

    try {
      if (fcId) {
        const res = await db.collection("fc_user_profiles").where({
          fc_id: fcId
        }).get()

        if (res.data && res.data.length) {
          await db.collection("fc_user_profiles").doc(res.data[0]._id).update({
            data: {
              payment_verified: true,
              payment_verify_time: paymentVerifyTime,
              updated_at: new Date()
            }
          })
        } else {
          await db.collection("fc_user_profiles").add({
            data: {
              fc_id: fcId,
              nickname: "",
              mobile: "",
              email: "",
              gender: "未填写",
              birthday: "",
              region: "",
              bank_verified: false,
              bank_name: "",
              bank_card_masked: "",
              payment_verified: true,
              payment_verify_time: paymentVerifyTime,
              created_at: new Date(),
              updated_at: new Date()
            }
          })
        }
      }

      this.setData({
        paymentVerified: true,
        paymentVerifyTime,
        agree: false
      })

      wx.showToast({
        title: "支付认证已完成",
        icon: "success"
      })
    } catch (error) {
      console.error("保存支付认证失败：", error)
      wx.showToast({
        title: "保存失败",
        icon: "none"
      })
    } finally {
      this.setData({
        saving: false
      })
    }
  }
})
