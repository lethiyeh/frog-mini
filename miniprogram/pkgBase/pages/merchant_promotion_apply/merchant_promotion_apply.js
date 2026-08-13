const merchantCloudService = require("../../services/merchant-cloud-service")

const COOPERATION_SECTIONS = [
  {
    key: "challenge",
    title: "一人公司挑战赛合作",
    desc: "适合品牌曝光、主题挑战、奖金激励。",
    index: "01",
    accent: "#CFE7F7",
    items: [
      {
        type: "challenge_naming",
        no: "01",
        title: "冠名合作",
        tagline: "成为挑战赛主视觉伙伴",
        desc: "适合愿意提供高额奖金和品牌资源的合作方。",
        customLabel: "计划投入的奖金 / 预算？",
        customPlaceholder: "例如 30000 元奖金池 + 品牌资源"
      },
      {
        type: "challenge_station",
        no: "02",
        title: "分站赛合作",
        tagline: "发起一个城市 / 行业主题挑战",
        desc: "例如云南咖啡、昆明本地生活、AI 自由职业者等主题赛。",
        customLabel: "想发起什么主题？",
        customPlaceholder: "例如 昆明本地生活一人公司挑战"
      },
      {
        type: "challenge_node",
        no: "03",
        title: "节点赛合作",
        tagline: "为你的店发起专属挑战",
        desc: "单个会员店可发起自己的增长挑战，建议 3000 元起。",
        customLabel: "希望达成什么挑战目标？",
        customPlaceholder: "例如 30 天内带来 100 位到店体验用户"
      }
    ]
  },
  {
    key: "marketing",
    title: "营销活动合作",
    desc: "适合拉新、复购、曝光、用户互动。",
    index: "02",
    accent: "#F3D36B",
    items: [
      {
        type: "gold_exchange",
        no: "04",
        title: "金币兑换处合作",
        tagline: "让金币变成到店和复购理由",
        desc: "支持商品、优惠券、体验券或服务权益进入金币兑换。",
        customLabel: "想提供什么兑换权益？",
        customPlaceholder: "例如 30 杯精品咖啡兑换券"
      },
      {
        type: "sponsor_ad",
        no: "05",
        title: "赞助商广告位",
        tagline: "获得明确标注的曝光位",
        desc: "首页、搜索、分类、任务页等广告位必须标注“赞助商广告”。",
        customLabel: "希望出现在哪个位置？",
        customPlaceholder: "例如 首页 Banner / 任务页合作位"
      },
      {
        type: "task_card",
        no: "06",
        title: "任务卡活动合作",
        tagline: "把营销目标变成用户任务",
        desc: "通过任务卡引导用户体验、推荐、评价和互动。",
        customLabel: "希望用户完成什么动作？",
        customPlaceholder: "例如 到店体验后发布真实评价"
      }
    ]
  }
]

const RULE_CARDS = [
  {
    title: "平台审核",
    text: "申请不会自动上线，需平台评估和确认"
  },
  {
    title: "真实曝光",
    text: "进入挑战赛、金币兑换、广告位或任务卡资源"
  },
  {
    title: "用户行动",
    text: "通过推荐、兑换、任务和评价带来真实互动"
  }
]

const BUSINESS_NOTES = [
  "商家提交的是合作意向，不是自动上线。",
  "平台审核通过后，才可能进入首页、挑战赛、金币兑换处或广告位。",
  "自然推荐和赞助广告必须区分，赞助广告必须标注“赞助商广告”。",
  "任务卡合作是互动型营销，不是普通广告。"
]

function flattenCooperationItems() {
  return COOPERATION_SECTIONS.reduce((list, section) => list.concat(section.items), [])
}

function normalizeText(value) {
  return String(value || "").trim()
}

function triggerHaptic() {
  if (typeof wx === "undefined" || typeof wx.vibrateShort !== "function") return
  try {
    wx.vibrateShort({ type: "medium" })
  } catch (error) {
    wx.vibrateShort()
  }
}

Page({
  data: {
    pageTitle: "会员店平台合作",
    shopName: "",
    merchantId: "",
    storeId: "",
    sections: COOPERATION_SECTIONS,
    ruleCards: RULE_CARDS,
    businessNotes: BUSINESS_NOTES,
    activeSectionKey: "",
    selectedType: "",
    selectedItem: null,
    applyDrawerVisible: false,
    form: {
      contactName: "",
      contactPhone: "",
      cooperationGoal: "",
      cooperationNote: "",
      customFieldValue: ""
    },
    submitting: false
  },

  async onLoad() {
    await this.loadMerchantProfile()
  },

  async loadMerchantProfile() {
    try {
      const profile = await merchantCloudService.getMerchantProfile()
      if (!profile) {
        wx.showModal({
          title: "需要会员店身份",
          content: "请先创建或选择会员店，再提交平台合作申请。",
          showCancel: false,
          confirmText: "我知道了",
          success: () => wx.navigateBack()
        })
        return
      }

      this.setData({
        shopName: profile.shopName || "会员店",
        merchantId: profile.merchantId || "",
        storeId: profile.merchantId || ""
      })
    } catch (error) {
      console.error("读取会员店资料失败：", error)
      wx.showToast({
        title: "读取店铺失败",
        icon: "none"
      })
    }
  },

  handleSectionTap(event) {
    const key = normalizeText(event.currentTarget.dataset.key)
    if (!key) return

    triggerHaptic()
    this.setData({
      activeSectionKey: key
    })
  },

  handleOpenApplyDrawer(event) {
    const type = normalizeText(event.currentTarget.dataset.type)
    const selectedItem = flattenCooperationItems().find(item => item.type === type) || null
    if (!selectedItem) return

    triggerHaptic()
    this.setData({
      selectedType: type,
      selectedItem,
      applyDrawerVisible: true,
      "form.customFieldValue": ""
    })
  },

  closeApplyDrawer() {
    if (!this.data.applyDrawerVisible || this.data.submitting) return

    this.setData({
      applyDrawerVisible: false
    })
  },

  stopDrawerTap() {},

  handleInput(event) {
    const field = normalizeText(event.currentTarget.dataset.field)
    if (!field) return

    this.setData({
      [`form.${field}`]: event.detail.value
    })
  },

  validateForm() {
    const form = this.data.form || {}
    const selectedItem = this.data.selectedItem

    if (!selectedItem) return "请选择合作方式"
    if (!normalizeText(form.contactName)) return "请填写联系人"
    if (!normalizeText(form.contactPhone)) return "请填写联系电话"
    if (!normalizeText(form.cooperationGoal)) return "请填写合作目标"
    if (!normalizeText(form.customFieldValue)) return `请填写${selectedItem.customLabel}`
    return ""
  },

  async handleSubmit() {
    if (this.data.submitting) return

    const message = this.validateForm()
    if (message) {
      wx.showToast({
        title: message,
        icon: "none"
      })
      return
    }

    const form = this.data.form || {}
    const selectedItem = this.data.selectedItem

    this.setData({ submitting: true })

    try {
      const result = await merchantCloudService.submitMerchantPromotionApplication({
        merchant_id: this.data.merchantId,
        store_id: this.data.storeId,
        shop_name: this.data.shopName,
        promotion_type: selectedItem.type,
        promotion_title: selectedItem.title,
        contact_name: form.contactName,
        contact_phone: form.contactPhone,
        cooperation_goal: form.cooperationGoal,
        cooperation_note: form.cooperationNote,
        custom_field_label: selectedItem.customLabel,
        custom_field_value: form.customFieldValue
      })

      if (!result || !result.ok) {
        wx.showToast({
          title: result && result.message ? result.message : "提交失败",
          icon: "none"
        })
        return
      }

      this.setData({
        applyDrawerVisible: false
      })

      wx.showModal({
        title: "申请已提交",
        content: "Frog Mini 平台会根据你的店铺、商品和合作目标进行评估，并尽快与你联系。",
        showCancel: false,
        confirmText: "我知道了",
        success: () => wx.navigateBack()
      })
    } catch (error) {
      console.error("提交平台合作申请失败：", error)
      wx.showToast({
        title: "提交失败，请重试",
        icon: "none"
      })
    } finally {
      this.setData({ submitting: false })
    }
  }
})
