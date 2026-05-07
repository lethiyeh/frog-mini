const merchantCloudService = require("../../services/merchant-cloud-service")

Page({
  data: {
    merchantTypes: ["个人卖家", "企业商家", "连锁/分店商家"],
    typeIndex: 0,
    form: {
      merchantType: "个人卖家",
      shopName: "",
      contact: "",
      city: "",
      category: "",
      reason: ""
    }
  },

  handleTypeChange(e) {
    const typeIndex = Number(e.detail.value || 0)
    const merchantType = this.data.merchantTypes[typeIndex] || "个人卖家"

    this.setData({
      typeIndex,
      "form.merchantType": merchantType
    })
  },

  handleInput(e) {
    const field = e.currentTarget.dataset.field
    if (!field) return

    this.setData({
      [`form.${field}`]: e.detail.value
    })
  },

  async handleSubmit() {
    try {
      const result = await merchantCloudService.submitMerchantApplication(this.data.form)
      if (!result || !result.ok) throw new Error("submit merchant application failed")

      wx.showToast({
        title: "申请已提交",
        icon: "none"
      })

      wx.navigateTo({
        url: "/pkgBase/pages/merchant_apply_status/merchant_apply_status"
      })
    } catch (error) {
      console.error("提交商户申请失败：", error)
      wx.showToast({
        title: "提交失败，请稍后重试",
        icon: "none"
      })
    }
  },

  handleBackApply() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_apply/merchant_apply"
    })
  }
})
