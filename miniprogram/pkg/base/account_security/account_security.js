const db = wx.cloud.database()

Page({
  data: {
    verified: false,
    realname: "",

    bankVerified: false,
    bankName: "暂未绑定",
    bankCardMasked: "",

    paymentVerified: false
  },

  onLoad() {
    this.loadPageData()
  },

  onShow() {
    this.loadPageData()
  },

  async loadPageData() {
    const fcId = wx.getStorageSync("fc_id") || ""

    if (!fcId) {
      this.setLocalFallbackData()
      return
    }

    let verified = false
    let realname = ""

    let bankVerified = false
    let bankName = "暂未绑定"
    let bankCardMasked = ""
    let paymentVerified = false

    try {
      const [realnameResult, profileResult] = await Promise.all([
        this.loadRealnameFromCloud(fcId),
        this.loadOrInitUserProfile(fcId)
      ])

      verified = realnameResult.verified
      realname = realnameResult.realname

      bankVerified = !!profileResult.bank_verified
      bankName = profileResult.bank_name || "暂未绑定"
      bankCardMasked = profileResult.bank_card_masked || ""
      paymentVerified = !!profileResult.payment_verified

    } catch (error) {
      console.error("认证与安全页面读取失败：", error)
    }

    this.setData({
      verified,
      realname,
      bankVerified,
      bankName,
      bankCardMasked,
      paymentVerified
    })
  },

  async loadRealnameFromCloud(fcId) {
    const res = await db.collection("fc_realname_verifications").where({
      fc_id: fcId,
      is_active: true
    }).get()

    const record = res.data && res.data.length ? res.data[0] : null

    return {
      verified: !!(record && record.verify_status === "approved"),
      realname: record && record.realname ? record.realname : ""
    }
  },

  async loadOrInitUserProfile(fcId) {
    const res = await db.collection("fc_user_profiles").where({
      fc_id: fcId
    }).get()

    const profile = res.data && res.data.length ? res.data[0] : null

    const defaultFields = {
      bank_verified: false,
      bank_name: "",
      bank_card_masked: "",
      bank_bind_time: null,
      payment_verified: false,
      payment_verify_time: null,
      can_withdraw: false,
      balance: 0,
      frozen_amount: 0
    }

    if (!profile) {
      const createData = {
        fc_id: fcId,
        nickname: "",
        mobile: "",
        email: "",
        gender: "",
        birthday: "",
        region: "",
        created_at: new Date(),
        updated_at: new Date(),
        ...defaultFields
      }

      await db.collection("fc_user_profiles").add({
        data: createData
      })

      return createData
    }

    const missingData = {}
    let hasMissingField = false

    Object.keys(defaultFields).forEach((key) => {
      if (typeof profile[key] === "undefined") {
        missingData[key] = defaultFields[key]
        hasMissingField = true
      }
    })

    if (hasMissingField) {
      missingData.updated_at = new Date()

      await db.collection("fc_user_profiles").doc(profile._id).update({
        data: missingData
      })
    }

    return {
      ...defaultFields,
      ...profile,
      ...missingData
    }
  },

  setLocalFallbackData() {
    this.setData({
      verified: false,
      realname: "",
      bankVerified: false,
      bankName: "暂未绑定",
      bankCardMasked: "",
      paymentVerified: false
    })
  },

  handleRealnameTap() {
    wx.navigateTo({
      url: "/pkg/base/realname_verify/realname_verify"
    })
  },

  handleBankTap() {
    wx.navigateTo({
      url: "/pkg/base/bank_verify/bank_verify"
    })
  },

  handlePaymentTap() {
    wx.navigateTo({
      url: "/pkg/base/payment_verify/payment_verify"
    })
  },

  handleRuleTap(e) {
    const key = e.currentTarget.dataset.key || ""

    const ruleMap = {
      realname_true: "实名信息必须真实有效，提交后请不要借用他人信息。",
      bank_same_name: "银行卡开户姓名必须与实名认证姓名一致，否则后续无法承接提现。",
      payment_required: "支付认证未完成前，暂不能进行提现和相关结算动作。",
      recheck_notice: "重要认证信息修改后，系统可能会重新校验，请以最新结果为准。"
    }

    wx.showModal({
      title: "规则说明",
      content: ruleMap[key] || "规则内容暂未配置",
      showCancel: false,
      confirmText: "知道了"
    })
  }
})
