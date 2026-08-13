const ruleService = require("../../services/merchant-member-rule-service")
const merchantAccessGuard = require("../../services/merchant-access-guard")

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value) {
  const num = Number(value || 0)
  return Number.isFinite(num) ? num : 0
}

function triggerHaptic() {
  if (!wx || typeof wx.vibrateShort !== "function") return

  try {
    wx.vibrateShort({ type: "medium" })
  } catch (error) {
    try {
      wx.vibrateShort()
    } catch (fallbackError) {
      // Ignore unsupported haptic feedback.
    }
  }
}

function buildEditableLevel(level, index) {
  const fixedIndex = index + 1
  const discountRate = normalizeNumber(level && level.discount_rate) || 10
  return {
    level_index: fixedIndex,
    level_key: `v${fixedIndex}`,
    level_name: normalizeText(level && level.level_name),
    min_valid_actions: 0,
    min_paid_orders: normalizeNumber(level && level.min_paid_orders),
    min_activity_count: normalizeNumber(level && level.min_activity_count),
    min_total_paid_amount: normalizeNumber(level && level.min_total_paid_amount),
    benefits_text: normalizeText(level && level.benefits_text),
    discount_enabled: !!(level && level.discount_enabled) && discountRate > 0 && discountRate < 10,
    discount_rate: discountRate,
    discount_scope: "self_operated_goods"
  }
}

Page({
  data: {
    loading: true,
    saving: false,
    hasStoreContext: true,
    hasCloudRule: false,
    autoUpgradeEnabled: true,
    levels: []
  },

  async onLoad() {
    if (!(await this.ensureMerchantAccess())) return
    await this.loadRules()
  },

  ensureMerchantAccess(options = {}) {
    return merchantAccessGuard.ensureMerchantAccess(this, Object.assign({
      identityMessage: "更多功能请先登录",
      merchantMessage: "开通商户身份后，才能设置会员等级规则。"
    }, options))
  },

  async loadRules() {
    this.setData({ loading: true })

    try {
      const rule = await ruleService.getStoreMemberRules()
      const levels = (rule.levels || ruleService.DEFAULT_MEMBER_RULE_LEVELS)
        .slice(0, 5)
        .map(buildEditableLevel)
      if (levels[0] && levels[0].level_name === "新客") {
        levels[0].level_name = ""
      }

      this.setData({
        levels,
        autoUpgradeEnabled: rule.auto_upgrade_enabled !== false,
        hasStoreContext: !!rule.hasStoreContext,
        hasCloudRule: !!rule.hasCloudRule,
        loading: false
      })
    } catch (error) {
      console.error("读取会员等级规则失败：", error)
      this.setData({
        levels: ruleService.DEFAULT_MEMBER_RULE_LEVELS.map(buildEditableLevel).map((level, index) => {
          return index === 0 ? Object.assign({}, level, { level_name: "" }) : level
        }),
        autoUpgradeEnabled: true,
        hasStoreContext: true,
        hasCloudRule: false,
        loading: false
      })
      wx.showToast({
        title: "已使用默认规则",
        icon: "none"
      })
    }
  },

  handleAutoUpgradeChange(event) {
    this.setData({
      autoUpgradeEnabled: !!event.detail.value
    })
  },

  handleLevelInput(event) {
    const index = Number(event.currentTarget.dataset.index)
    const field = normalizeText(event.currentTarget.dataset.field)
    const value = event.detail.value
    const levels = (this.data.levels || []).map(item => Object.assign({}, item))

    if (!levels[index] || !field) return

    if (field === "level_name" || field === "benefits_text" || field === "discount_rate") {
      levels[index][field] = value
    } else {
      levels[index][field] = normalizeNumber(value)
    }

    this.setData({ levels })
  },

  handleDiscountChange(event) {
    const index = Number(event.currentTarget.dataset.index)
    const levels = (this.data.levels || []).map(item => Object.assign({}, item))
    if (!levels[index]) return

    levels[index].discount_enabled = !!event.detail.value
    if (!levels[index].discount_rate || levels[index].discount_rate >= 10) {
      levels[index].discount_rate = 9.9
    }
    this.setData({ levels })
  },

  handleAddLevel() {
    const levels = (this.data.levels || []).map(item => Object.assign({}, item))
    if (levels.length >= 5) {
      wx.showToast({ title: "最多设置 5 个等级", icon: "none" })
      return
    }

    triggerHaptic()
    const nextIndex = levels.length + 1
    levels.push(buildEditableLevel({
      level_name: `等级${nextIndex}`,
      min_valid_actions: 0,
      min_paid_orders: 0,
      min_activity_count: 0,
      min_total_paid_amount: 0,
      benefits_text: "",
      discount_enabled: false,
      discount_rate: 10
    }, levels.length))
    this.setData({ levels })
  },

  handleRemoveLevel(event) {
    const index = Number(event.currentTarget.dataset.index)
    if (!Number.isFinite(index) || index <= 0) return

    wx.showModal({
      title: "删除这个等级？",
      content: "删除后，客户会按现有规则重新计算等级。",
      confirmText: "删除",
      confirmColor: "#C8161D",
      success: result => {
        if (!result.confirm) return
        triggerHaptic()
        const levels = (this.data.levels || [])
          .filter((item, itemIndex) => itemIndex !== index)
          .map(buildEditableLevel)
        this.setData({ levels })
      }
    })
  },

  buildPayloadLevels() {
    return (this.data.levels || []).slice(0, 5).map((level, index) => {
      const fixedIndex = index + 1
      const fallback = ruleService.DEFAULT_MEMBER_RULE_LEVELS[index] || {}
      return {
        level_index: fixedIndex,
        level_key: `v${fixedIndex}`,
        level_name: normalizeText(level.level_name) || normalizeText(fallback.level_name) || `等级${fixedIndex}`,
        min_valid_actions: 0,
        min_paid_orders: normalizeNumber(level.min_paid_orders),
        min_activity_count: normalizeNumber(level.min_activity_count),
        min_total_paid_amount: normalizeNumber(level.min_total_paid_amount),
        benefits_text: normalizeText(level.benefits_text),
        discount_enabled: level.discount_enabled === true,
        discount_rate: level.discount_enabled === true ? normalizeNumber(level.discount_rate) : 10,
        discount_scope: "self_operated_goods"
      }
    })
  },

  hasEmptyUpgradeCondition(levels) {
    return (levels || []).slice(0, 5).some(level => {
      return normalizeNumber(level.min_valid_actions) <= 0 &&
        normalizeNumber(level.min_paid_orders) <= 0 &&
        normalizeNumber(level.min_activity_count) <= 0 &&
        normalizeNumber(level.min_total_paid_amount) <= 0
    })
  },

  hasInvalidDiscount(levels) {
    return (levels || []).some(level => {
      if (level.discount_enabled !== true) return false
      const rate = normalizeNumber(level.discount_rate)
      return rate <= 0 || rate >= 10
    })
  },

  async handleSaveTap() {
    if (!(await this.ensureMerchantAccess())) return
    if (this.data.saving) return
    triggerHaptic()

    const levels = this.buildPayloadLevels()
    if (this.data.autoUpgradeEnabled && this.hasEmptyUpgradeCondition(levels)) {
      wx.showToast({
        title: "请至少设置一个升级条件",
        icon: "none"
      })
      return
    }
    if (this.hasInvalidDiscount(levels)) {
      wx.showToast({
        title: "折扣请输入 0.1 至 9.9",
        icon: "none"
      })
      return
    }

    this.setData({ saving: true })

    try {
      const result = await ruleService.saveStoreMemberRules({
        auto_upgrade_enabled: this.data.autoUpgradeEnabled,
        levels
      })

      if (!result || !result.ok) throw new Error("save failed")

      wx.showToast({
        title: "等级规则已保存",
        icon: "success"
      })
      this.setData({
        hasCloudRule: true,
        saving: false
      })
    } catch (error) {
      console.error("保存会员等级规则失败：", error)
      this.setData({ saving: false })
      wx.showToast({
        title: "保存失败，请稍后再试",
        icon: "none"
      })
    }
  }
})
