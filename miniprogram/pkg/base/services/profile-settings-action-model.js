const ACTIONS = {
  accountSecurity: {
    type: "navigate",
    url: "/pkg/base/account_security/account_security",
    closeMenu: true
  },
  personalOrders: {
    type: "navigate",
    url: "/pkg/base/base_orders/base_orders",
    closeMenu: true
  },
  personalActivityOrders: {
    type: "navigate",
    url: "/pkgRadar/pages/radar_my_activities/radar_my_activities",
    closeMenu: true
  },
  personalVault: { type: "delegate", delegate: "vault", closeMenu: true },
  invite: { type: "delegate", delegate: "invite", closeMenu: true },
  partnerQualification: {
    type: "navigate",
    url: "/pkgBase/pages/merchant_apply_form/merchant_apply_form",
    closeMenu: true
  },
  partnerStores: {
    type: "navigate",
    url: "/pkgBase/pages/merchant_profile/merchant_profile",
    failTitle: "基础设置暂不可用"
  },
  personalPreviewHome: {
    type: "navigate",
    url: "/pkg/base/hunter_center/hunter_center?previewSelfAsVisitor=1",
    closeMenu: true,
    clearPreviewDraft: true,
    failTitle: "主页预览暂不可用"
  },
  partnerPreviewHome: {
    type: "navigate",
    url: "/pkg/base/hunter_center/hunter_center?previewSelfAsVisitor=1",
    closeMenu: true,
    clearPreviewDraft: true,
    failTitle: "主页预览暂不可用"
  },
  partnerPublishGoods: {
    type: "navigate",
    url: "/pkgBase/pages/merchant_goods_publish/merchant_goods_publish",
    failTitle: "企业功能暂不可用",
    lockedTitle: "企业资质审核通过后可发布商品"
  },
  partnerGoods: {
    type: "navigate",
    url: "/pkgBase/pages/merchant_onshelf_goods/merchant_onshelf_goods",
    failTitle: "企业功能暂不可用",
    lockedTitle: "企业资质审核通过后可管理商品"
  },
  partnerOrders: {
    type: "navigate",
    url: "/pkgBase/pages/merchant_orders/merchant_orders",
    failTitle: "企业功能暂不可用",
    lockedTitle: "企业资质审核通过后可查看订单"
  },
  partnerMembers: {
    type: "navigate",
    url: "/pkgBase/pages/merchant_members/merchant_members",
    failTitle: "企业功能暂不可用",
    lockedTitle: "企业资质审核通过后可管理客户"
  },
  partnerGuide: {
    type: "navigate",
    url: "/pkgBase/pages/merchant_sales_guide/merchant_sales_guide",
    failTitle: "企业功能暂不可用",
    lockedTitle: "企业资质审核通过后可查看商务合作"
  },
  partnerIncome: {
    type: "navigate",
    url: "/pkgBase/pages/merchant_income_center/merchant_income_center",
    failTitle: "企业功能暂不可用",
    lockedTitle: "企业资质审核通过后可查看收入"
  },
  switchPersonal: { type: "delegate", delegate: "switchPersonal", closeMenu: true }
}

function normalizeText(value) {
  return String(value || "").trim()
}

function resolveProfileSettingsAction(action) {
  const key = normalizeText(action)
  const target = ACTIONS[key]
  return target ? { action: key, ...target } : null
}

module.exports = {
  ACTIONS,
  normalizeText,
  resolveProfileSettingsAction
}
