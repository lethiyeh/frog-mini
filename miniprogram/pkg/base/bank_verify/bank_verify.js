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
    bankVerified: false,
    editing: false,
    saving: false,

    bankName: "",
    bankCardNo: "",
    bankCardMasked: ""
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

    let bankVerified = false
    let bankName = ""
    let bankCardMasked = ""

    if (fcId) {
      try {
        const res = await db.collection("fc_user_profiles").where({
          fc_id: fcId
        }).get()

        const profile = res.data && res.data.length ? res.data[0] : null

        if (profile) {
          bankVerified = !!profile.bank_verified
          bankName = profile.bank_name || bankName
          bankCardMasked = profile.bank_card_masked || bankCardMasked
        }
      } catch (error) {
        console.error("银行卡认证页读取失败：", error)
      }
    }

    this.setData({
      bankVerified,
      editing: false,
      bankName,
      bankCardNo: "",
      bankCardMasked
    })
  },

  onBankNameInput(e) {
    this.setData({
      bankName: (e.detail.value || "").trim()
    })
  },

  onBankCardInput(e) {
    const value = String(e.detail.value || "").replace(/\D/g, "")
    this.setData({
      bankCardNo: value
    })
  },

  handleEditTap() {
    this.setData({
      editing: true,
      bankCardNo: ""
    })
  },

  maskBankCard(cardNo) {
    const value = String(cardNo || "").replace(/\s/g, "")
    if (!value) return ""

    if (value.length <= 8) {
      return value
    }

    const start = value.slice(0, 4)
    const end = value.slice(-4)
    return `${start} **** **** ${end}`
  },

  async submitBankVerify() {
    if (this.data.saving) return
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return

    const fcId = getPrivateIdentity().fcId
    const bankName = (this.data.bankName || "").trim()
    const bankCardNo = String(this.data.bankCardNo || "").replace(/\D/g, "")

    if (!bankName) {
      wx.showToast({
        title: "请输入开户银行",
        icon: "none"
      })
      return
    }

    if (!bankCardNo || bankCardNo.length < 8) {
      wx.showToast({
        title: "请输入正确的银行卡号",
        icon: "none"
      })
      return
    }

    const bankCardMasked = this.maskBankCard(bankCardNo)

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
              bank_verified: true,
              bank_name: bankName,
              bank_card_masked: bankCardMasked,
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
              bank_verified: true,
              bank_name: bankName,
              bank_card_masked: bankCardMasked,
              payment_verified: false,
              created_at: new Date(),
              updated_at: new Date()
            }
          })
        }
      }

      this.setData({
        bankVerified: true,
        editing: false,
        bankName,
        bankCardNo: "",
        bankCardMasked
      })

      wx.showToast({
        title: "银行卡已保存",
        icon: "success"
      })
    } catch (error) {
      console.error("保存银行卡失败：", error)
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
