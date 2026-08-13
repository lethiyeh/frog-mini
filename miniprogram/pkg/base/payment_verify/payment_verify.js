const db = wx.cloud.database()
const userStateService = require("../../../shared/services/user-state-service")

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: !!fcId && !forceVisitorMode
  }
}

Page({
  data: {
    paymentVerified: false,
    paymentVerifyTime: "",
    agree: false,
    saving: false
  },

  onLoad() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return
    this.loadPageData()
  },

  onShow() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return
    this.loadPageData()
  },

  ensurePrivateIdentity(message) {
    const identity = getPrivateIdentity()
    if (identity.canUseFcIdentity) return true

    this.showPrivateIdentityGuide(message, identity)
    return false
  },

  showPrivateIdentityGuide(message, identity = getPrivateIdentity()) {
    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去登录",
      success: res => {
        if (!res.confirm) {
          wx.navigateBack()
          return
        }

        if (identity.forceVisitorMode && identity.fcId) {
          userStateService.clearForceVisitorMode()
        }

        wx.navigateTo({
          url: identity.forceVisitorMode && identity.fcId
            ? "/pages/register/register" : "/pages/register/register"
        })
      }
    })
  },

  async loadPageData() {
    const identity = getPrivateIdentity()
    const fcId = identity.canUseFcIdentity ? identity.fcId : ""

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
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return

    if (!this.data.agree) {
      wx.showToast({
        title: "请先确认开启支付认证",
        icon: "none"
      })
      return
    }

    const fcId = getPrivateIdentity().fcId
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
