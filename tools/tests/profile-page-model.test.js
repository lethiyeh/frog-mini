const assert = require("assert")
const model = require("../../miniprogram/pkg/base/services/profile-page-model")

assert.deepStrictEqual(model.buildCustomNavigationPatch({}, null), {
  navBarHeight: 92,
  navMenuTop: 52,
  navMenuHeight: 32,
  navMenuWidth: 87,
  navMenuLeft: 8,
  navActionCapsuleWidth: 119
})
assert.deepStrictEqual(model.buildCustomNavigationPatch(
  { statusBarHeight: 48, windowWidth: 390 },
  { top: 52, height: 32, width: 88, right: 374, bottom: 84 }
), {
  navBarHeight: 92,
  navMenuTop: 52,
  navMenuHeight: 32,
  navMenuWidth: 88,
  navMenuLeft: 16,
  navActionCapsuleWidth: 120
})
assert.strictEqual(model.decodeQueryText("Frog+Mini%20OPC"), "Frog Mini OPC")
assert.strictEqual(model.decodeQueryText("%E0%A4%A"), "%E0%A4%A")
assert.deepStrictEqual(model.buildNavigationTheme({ backgroundColor: " #eaf8e2 " }), {
  frontColor: "#000000",
  backgroundColor: "#EAF8E2",
  animation: { duration: 0, timingFunc: "linear" }
})
assert.strictEqual(model.buildNavigationTheme({
  backgroundColor: "#ffffff",
  backgroundImageUrl: "cloud://background.png"
}).backgroundColor, "#003C24")
assert.strictEqual(model.buildNavigationTheme({ isPartnerSubject: true }).frontColor, "#ffffff")

const ordinarySelf = model.resolveProfileLoadState({}, {
  canUseFcIdentity: false,
  canViewSelfProfile: true,
  ordinaryUser: true,
  partnerSubject: false
})
assert.strictEqual(ordinarySelf.patch.isSelf, true)
assert.strictEqual(ordinarySelf.patch.isOrdinaryUser, true)
assert.strictEqual(ordinarySelf.patch.showOpcPassport, false)
assert.strictEqual(ordinarySelf.patch.activeSubjectReady, true)
assert.strictEqual(ordinarySelf.shouldGuidePrivateIdentity, false)

const publicTarget = model.resolveProfileLoadState({
  targetFcId: " FC-2 ",
  targetPublisherIdType: " guest ",
  targetNickname: "小蛙+朋友",
  openMenu: "1"
}, {
  canUseFcIdentity: true,
  fcId: "FC-1",
  canViewSelfProfile: true,
  ordinaryUser: false
})
assert.strictEqual(publicTarget.patch.isSelf, false)
assert.strictEqual(publicTarget.patch.targetFcId, "FC-2")
assert.strictEqual(publicTarget.patch.targetNickname, "小蛙 朋友")
assert.strictEqual(publicTarget.patch.profileMenuOpen, false)
assert.strictEqual(publicTarget.patch.activeSubjectReady, true)

const matchingFc = model.resolveProfileLoadState({ fcId: "FC-1", openBackground: "1" }, {
  canUseFcIdentity: true,
  fcId: "FC-1",
  canViewSelfProfile: true,
  ordinaryUser: false,
  partnerSubject: false
})
assert.strictEqual(matchingFc.patch.isSelf, true)
assert.strictEqual(matchingFc.patch.targetFcId, "")
assert.strictEqual(matchingFc.openBackground, true)

const previewBlocked = model.resolveProfileLoadState({ previewPublic: "1" }, {
  canViewSelfProfile: false,
  ordinaryUser: false
})
assert.strictEqual(previewBlocked.patch.isSelf, false)
assert.strictEqual(previewBlocked.patch.previewSelfAsVisitor, true)
assert.strictEqual(previewBlocked.shouldGuidePrivateIdentity, true)

assert.strictEqual(model.buildProfileSnapshot({}, { fcId: "Pending" }), null)
const snapshot = model.buildProfileSnapshot({
  fcId: "FC-DATA",
  nickname: " 小蛙 ",
  profileIntro: " 自我介绍 ",
  trustValue: "12",
  stickerCount: "invalid",
  avatarUrl: " cloud://avatar.png "
}, {
  fcId: " FC-1 ",
  guestId: " GUEST-1 "
}, 123456)
assert.strictEqual(snapshot.fcId, "FC-1")
assert.strictEqual(snapshot.guestId, "GUEST-1")
assert.strictEqual(snapshot.nickname, "小蛙")
assert.strictEqual(snapshot.profileIntro, "自我介绍")
assert.strictEqual(snapshot.trustValue, 12)
assert.strictEqual(snapshot.stickerCount, 0)
assert.strictEqual(snapshot.avatarUrl, "cloud://avatar.png")
assert.strictEqual(snapshot.updatedAt, 123456)

const cache = { fcId: "FC-1", guestId: "GUEST-1" }
assert.strictEqual(model.resolveInitialProfileCache(cache, "FC-1", ""), cache)
assert.deepStrictEqual(model.resolveInitialProfileCache(cache, "FC-2", ""), {})
assert.strictEqual(model.resolveInitialProfileCache(cache, "", "GUEST-1"), cache)
assert.deepStrictEqual(model.resolveInitialProfileCache(cache, "", "GUEST-2"), {})

console.log("profile-page-model tests passed")
