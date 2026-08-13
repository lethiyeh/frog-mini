const assert = require("assert")
const model = require("../../miniprogram/pkg/base/services/profile-intro-model")
const viewModel = require("../../miniprogram/pkg/base/services/profile-view-model")

assert.deepStrictEqual(model.buildOpcIntroEditorPatch(viewModel.DEFAULT_PROFILE_INTRO, "OPC"), {
  opcIntroEditorVisible: true,
  opcIntroDraftTitle: "OPC简介",
  opcIntroDraftContent: "",
  opcIntroDraftContentLength: 0
})
const ordinaryEditor = model.buildOpcIntroEditorPatch("  我的介绍  ", "普通用户")
assert.strictEqual(ordinaryEditor.opcIntroDraftTitle, "个人简介")
assert.strictEqual(ordinaryEditor.opcIntroDraftContent, "我的介绍")

assert.deepStrictEqual(model.buildPartnerIntroEditorPatch("  关于   Frog  ", " 企业内容 "), {
  partnerIntroEditorVisible: true,
  partnerIntroDraftTitle: "关于 Frog",
  partnerIntroDraftContent: "企业内容",
  partnerIntroDraftContentLength: 4
})

assert.deepStrictEqual(model.buildIntroTitleInputPatch("opc", "  A   B  "), {
  opcIntroDraftTitle: "A B"
})
const longContent = "x".repeat(550)
const contentPatch = model.buildIntroContentInputPatch("partner", longContent)
assert.strictEqual(contentPatch.partnerIntroDraftContent.length, 500)
assert.strictEqual(contentPatch.partnerIntroDraftContentLength, 500)

assert.deepStrictEqual(model.resolveIntroSubmission("opc", {
  title: "",
  content: "  第一步  ",
  currentRoleLabel: "OPC"
}), {
  introTitle: "OPC简介",
  introContent: "第一步"
})
assert.deepStrictEqual(model.resolveIntroSubmission("partner", {
  title: "",
  content: ""
}), {
  introTitle: "关于我们",
  introContent: ""
})

const opcSaved = model.buildIntroSavedPatch("opc", { introContent: "" })
assert.strictEqual(opcSaved.profileIntro, viewModel.DEFAULT_PROFILE_INTRO)
assert.strictEqual(opcSaved.opcIntroSummary, viewModel.DEFAULT_OPC_INTRO_SUMMARY)
assert.strictEqual(opcSaved.opcIntroEditorVisible, false)

const partnerSaved = model.buildIntroSavedPatch("partner", {
  introTitle: "关于团队",
  introContent: "提供服务"
})
assert.strictEqual(partnerSaved.partnerIntroTitle, "关于团队")
assert.strictEqual(partnerSaved.partnerIntro, "提供服务")
assert.strictEqual(partnerSaved.partnerIntroContent, "提供服务")
assert.strictEqual(partnerSaved.partnerIntroEditorVisible, false)

const serverDate = { server: true }
assert.deepStrictEqual(model.buildOpcIntroUpdateData({
  introTitle: " OPC简介 ",
  introContent: " 内容 "
}, serverDate), {
  opc_intro_title: "OPC简介",
  opc_intro: "内容",
  profile_intro: "内容",
  updated_at: serverDate
})

console.log("profile-intro-model tests passed")
