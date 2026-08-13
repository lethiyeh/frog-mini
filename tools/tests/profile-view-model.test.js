const assert = require("assert")
const viewModel = require("../../miniprogram/pkg/base/services/profile-view-model")

assert.strictEqual(viewModel.formatTreasurePrice("￥19.90元"), "RMB 19.90")
assert.strictEqual(viewModel.formatTreasurePrice("到店咨询"), "到店咨询")
assert.strictEqual(viewModel.formatInitialJoinDate("2026-08-07T00:00:00+08:00"), "2026.08")
assert.strictEqual(viewModel.formatPartnerJoinedDate({ seconds: 1786032000 }), "2026.08")

assert.strictEqual(
  viewModel.resolveProfileIntroSource({ opc_intro: "  个人简介  ", profile_intro: "旧值" }),
  "个人简介"
)
assert.strictEqual(viewModel.buildOpcIntroSummary(""), viewModel.DEFAULT_OPC_INTRO_SUMMARY)
assert.strictEqual(
  viewModel.resolvePartnerIntroSource({ enterprise_intro: "企业简介", company_intro: "旧值" }),
  "企业简介"
)
assert.strictEqual(
  viewModel.resolvePartnerIntroTitleSource({ partner_intro_title: "  关于   Frog  " }),
  "关于 Frog"
)
assert.strictEqual(viewModel.buildPartnerIntroSummary(""), viewModel.DEFAULT_PARTNER_INTRO_SUMMARY)

assert.strictEqual(viewModel.getInitialAvatarColor("Frog"), viewModel.getInitialAvatarColor("Frog"))
assert.strictEqual(viewModel.getPartnerAvatarColor("ENT-1"), viewModel.getPartnerAvatarColor("ENT-1"))
assert.strictEqual(viewModel.getInitialGenderSymbol("男"), "♂")
assert.strictEqual(viewModel.getInitialGenderSymbol("未知"), "")

const bannerColor = viewModel.getStableProfileBannerColor("FC-000001")
assert.strictEqual(viewModel.getStableProfileBannerColor("FC-000001"), bannerColor)
assert.strictEqual(viewModel.normalizeProfileBannerColor("#1FAD83", "other"), "#1FAD83")
assert.strictEqual(viewModel.normalizeProfileBannerColor("#ffffff", "FC-000001"), bannerColor)

const initialSnapshot = viewModel.buildInitialProfileSnapshot({
  cache: { nickname: " 缓存昵称 ", trustValue: "8", avatarType: "image", avatarUrl: " cloud://cached.png " },
  stored: { fcId: "FC-1", joinDate: "2026-08-07", stickerCount: 3, gender: "男" },
  avatarMap: { frog: "/images/frog.png" }
})
assert.strictEqual(initialSnapshot.nickname, "缓存昵称")
assert.strictEqual(initialSnapshot.fcId, "FC-1")
assert.strictEqual(initialSnapshot.joinDate, "2026.08")
assert.strictEqual(initialSnapshot.trustValue, 8)
assert.strictEqual(initialSnapshot.stickerCount, 3)
assert.strictEqual(initialSnapshot.avatarUrl, "cloud://cached.png")
assert.strictEqual(initialSnapshot.profileGender, "男")

const ordinaryInitial = viewModel.buildInitialProfileSnapshot({
  isOrdinaryInitial: true,
  stored: { guestNickname: "普通小蛙", avatarKey: "frog", fcId: "" },
  avatarMap: { frog: "/images/frog.png" }
})
assert.strictEqual(ordinaryInitial.nickname, "普通小蛙")
assert.strictEqual(ordinaryInitial.fcId, "Pending")
assert.strictEqual(ordinaryInitial.avatarType, "letter")
assert.strictEqual(ordinaryInitial.avatarUrl, "")

const personalSubject = { subjectType: "personal", subjectId: "FC-1" }
const entitySubject = { subjectType: "entity", subjectId: "ENT-1" }
const storeSubject = { subjectType: "store", subjectId: "STORE-1", subjectName: "青蛙商店" }
assert.strictEqual(viewModel.resolveCurrentRoleLabel(personalSubject, false), "OPC")
assert.strictEqual(viewModel.resolveCurrentRoleLabel(entitySubject, true), "合作伙伴")
assert.strictEqual(viewModel.resolveCurrentRoleLabel({ subjectType: "guest" }, false), "普通用户")
assert.strictEqual(viewModel.resolveCurrentRoleLabel(null, true), "OPC")
assert.strictEqual(viewModel.resolveCurrentSubjectDisplayName(storeSubject, "操作员"), "青蛙商店")
assert.strictEqual(viewModel.resolveCurrentSubjectDisplayName(personalSubject, "小蛙"), "小蛙")
assert.strictEqual(viewModel.resolveCurrentSubjectDisplayName({ subjectType: "guest", subjectName: "旧称" }, ""), "旧称")
assert.strictEqual(viewModel.resolvePartnerSubjectName({ enterpriseName: "青蛙企业" }), "青蛙企业")
assert.strictEqual(viewModel.resolvePartnerSubjectName({}, "备用企业"), "备用企业")

const partnerAvatarWithLogo = viewModel.buildPartnerAvatarData({
  entId: "ENT-1",
  logo_url: "cloud://logo.png"
})
assert.deepStrictEqual(partnerAvatarWithLogo, {
  avatarType: "image",
  avatarLetter: "店",
  avatarColor: viewModel.getPartnerAvatarColor("ENT-1"),
  avatarUrl: "cloud://logo.png"
})
assert.deepStrictEqual(viewModel.buildPartnerAvatarData({ storeId: "STORE-1" }), {
  avatarType: "letter",
  avatarLetter: "店",
  avatarColor: viewModel.getPartnerAvatarColor("STORE-1"),
  avatarUrl: ""
})

assert.strictEqual(viewModel.normalizePartnerQualificationStatus("verified"), "approved")
assert.strictEqual(viewModel.normalizePartnerQualificationStatus("supplement_required"), "need_more_info")
assert.strictEqual(viewModel.normalizePartnerQualificationStatus("under_review"), "pending")
assert.strictEqual(viewModel.getPartnerQualificationStatusFromRecord({
  qualification_status: "approved",
  audit_status: "rejected",
  review_status: "need_more_info"
}), "need_more_info")
assert.strictEqual(viewModel.getPartnerQualificationStatusFromRecord({ status: "active" }), "approved")
assert.strictEqual(viewModel.getPartnerQualificationStatusFromRecord({ status: "active" }, false), "")
assert.deepStrictEqual(viewModel.getPartnerTopButtonState("pending", personalSubject), {
  visible: true,
  label: "切换到企业版",
  action: "switchToPartner",
  status: "pending"
})
assert.deepStrictEqual(viewModel.getPartnerTopButtonState("", entitySubject), {
  visible: true,
  label: "切换到个人版",
  action: "switchToPersonal",
  status: "approved"
})

const approvedPartnerView = viewModel.buildPartnerViewState({
  subjectType: "entity",
  subjectId: "ENT-1",
  createdAt: "2026-08-07T00:00:00+08:00",
  enterprise_intro: "企业简介"
}, "pending", true)
assert.strictEqual(approvedPartnerView.isPartnerSubject, true)
assert.strictEqual(approvedPartnerView.profileSettingsMode, "partner")
assert.strictEqual(approvedPartnerView.partnerPassportEntId, "ENT-1")
assert.strictEqual(approvedPartnerView.partnerQualificationStatus, "approved")
assert.strictEqual(approvedPartnerView.partnerQualificationStatusText, "已认证")
assert.strictEqual(approvedPartnerView.partnerQualificationBadgeText, "已认证")
assert.strictEqual(approvedPartnerView.partnerTopButtonAction, "switchToPersonal")
assert.strictEqual(approvedPartnerView.partnerIntro, "企业简介")
assert.strictEqual(approvedPartnerView.partnerPassportJoinedDate, "2026.08")

const pendingPartnerView = viewModel.buildPartnerViewState(entitySubject, "", false)
assert.strictEqual(pendingPartnerView.partnerQualificationStatus, "pending")
assert.strictEqual(pendingPartnerView.showPartnerPassportCard, false)
assert.strictEqual(pendingPartnerView.partnerQualificationBadgeText, "审核中")
assert.deepStrictEqual(
  viewModel.getProfileTabListForSubject(personalSubject).map(item => item.key),
  ["sticker", "service", "box", "friends"]
)
assert.deepStrictEqual(
  viewModel.getProfileTabListForSubject(entitySubject).map(item => item.key),
  ["goods", "sticker", "activity", "task", "cooperation"]
)
assert.strictEqual(viewModel.getValidProfileTabForSubject(entitySubject, "task"), "task")
assert.strictEqual(viewModel.getValidProfileTabForSubject(entitySubject, "friends"), "goods")
assert.strictEqual(viewModel.getNextProfileTabForSubject(entitySubject, personalSubject, "sticker"), "goods")
assert.strictEqual(viewModel.getNextProfileTabForSubject(entitySubject, entitySubject, "sticker"), "sticker")

assert.strictEqual(viewModel.formatCompactProfileNumber(999), "999")
assert.strictEqual(viewModel.formatCompactProfileNumber(1234), "1.2k")
assert.strictEqual(viewModel.formatCompactProfileNumber(12345), "1.2w")
assert.deepStrictEqual(viewModel.buildProfileStatDisplay({
  trustValue: 1234,
  contentCollectedCount: 5,
  followingCount: 10000,
  followerCount: 0
}), {
  trustValueDisplay: "1.2k",
  contentCollectedCountDisplay: "5",
  followingCountDisplay: "1w",
  followerCountDisplay: "0"
})

assert.strictEqual(viewModel.pickProfileNumber({ trust_score: "88" }, ["trust_value", "trust_score"], 0), 88)
assert.strictEqual(viewModel.pickProfileNumber({ trust_value: "invalid" }, ["trust_value"], 7), 7)
assert.deepStrictEqual(viewModel.buildProfileStats({
  trustChips: 91,
  sticker_count: 3,
  collectedCount: 4,
  follow_count: 5,
  fansCount: 6
}), {
  trustValue: 91,
  stickerCount: 3,
  contentCollectedCount: 4,
  followingCount: 5,
  followerCount: 6
})

console.log("profile-view-model tests passed")
