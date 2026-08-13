const assert = require("assert")
const actionModel = require("../../miniprogram/pkg/base/services/profile-settings-action-model")

const expectedRoutes = {
  accountSecurity: "/pkg/base/account_security/account_security",
  personalOrders: "/pkg/base/base_orders/base_orders",
  personalActivityOrders: "/pkgRadar/pages/radar_my_activities/radar_my_activities",
  partnerQualification: "/pkgBase/pages/merchant_apply_form/merchant_apply_form",
  partnerStores: "/pkgBase/pages/merchant_profile/merchant_profile",
  personalPreviewHome: "/pkg/base/hunter_center/hunter_center?previewSelfAsVisitor=1",
  partnerPreviewHome: "/pkg/base/hunter_center/hunter_center?previewSelfAsVisitor=1",
  partnerPublishGoods: "/pkgBase/pages/merchant_goods_publish/merchant_goods_publish",
  partnerGoods: "/pkgBase/pages/merchant_onshelf_goods/merchant_onshelf_goods",
  partnerOrders: "/pkgBase/pages/merchant_orders/merchant_orders",
  partnerMembers: "/pkgBase/pages/merchant_members/merchant_members",
  partnerGuide: "/pkgBase/pages/merchant_sales_guide/merchant_sales_guide",
  partnerIncome: "/pkgBase/pages/merchant_income_center/merchant_income_center"
}

Object.keys(expectedRoutes).forEach(action => {
  const target = actionModel.resolveProfileSettingsAction(action)
  assert.strictEqual(target.type, "navigate")
  assert.strictEqual(target.url, expectedRoutes[action])
})

assert.deepStrictEqual(actionModel.resolveProfileSettingsAction(" personalVault "), {
  action: "personalVault",
  type: "delegate",
  delegate: "vault",
  closeMenu: true
})
assert.strictEqual(actionModel.resolveProfileSettingsAction("invite").delegate, "invite")
assert.strictEqual(actionModel.resolveProfileSettingsAction("switchPersonal").delegate, "switchPersonal")
assert.strictEqual(actionModel.resolveProfileSettingsAction("partnerStores").closeMenu, undefined)
assert.strictEqual(actionModel.resolveProfileSettingsAction("partnerStores").failTitle, "基础设置暂不可用")
assert.strictEqual(actionModel.resolveProfileSettingsAction("partnerGoods").failTitle, "企业功能暂不可用")
assert.strictEqual(actionModel.resolveProfileSettingsAction("accountSecurity").closeMenu, true)
assert.strictEqual(actionModel.resolveProfileSettingsAction("personalPreviewHome").clearPreviewDraft, true)
assert.strictEqual(actionModel.resolveProfileSettingsAction("partnerPreviewHome").closeMenu, true)
assert.strictEqual(actionModel.resolveProfileSettingsAction("unknown"), null)
assert.strictEqual(Object.keys(actionModel.ACTIONS).length, 16)

console.log("profile-settings-action-model tests passed")
