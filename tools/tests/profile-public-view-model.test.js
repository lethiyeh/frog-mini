const assert = require("assert")
const publicView = require("../../miniprogram/pkg/base/services/profile-public-view-model")

const avatarMap = { charlie: "cloud://charlie.png" }

const mock = publicView.buildMockPublicProfilePatch({
  targetFcId: "FC-MOCK",
  targetNickname: "模拟用户",
  avatarMap
})
assert.strictEqual(mock.currentRoleLabel, "OPC")
assert.strictEqual(mock.showOpcPassport, false)
assert.strictEqual(mock.fcId, "FC-MOCK")
assert.strictEqual(mock.profileIntro, "这个人还没写下自己的第一步。")
assert.deepStrictEqual(mock.roleTags, ["宝藏猎人", "模拟用户"])
assert.strictEqual(mock.publicSubject, null)
assert.strictEqual(mock.stickerCount, 0)

const publisher = publicView.buildPublisherPublicProfilePatch({
  publisherId: "GUEST-1",
  nickname: "普通发布者",
  stickerCount: 12
})
assert.strictEqual(publisher.currentRoleLabel, "普通用户")
assert.strictEqual(publisher.profileRole, "普通用户")
assert.strictEqual(publisher.joinDate, "Pending")
assert.strictEqual(publisher.stickerCount, 12)
assert.strictEqual(publisher.stickerCount, 12)
assert.deepStrictEqual(publisher.roleTags, [])

const cloud = publicView.buildCloudPublicProfilePatch({
  targetFcId: "FC-FALLBACK",
  showOpcPassport: true,
  avatarMap,
  profileStats: {
    trustValue: 1234,
    stickerCount: 3,
    contentCollectedCount: 4,
    followingCount: 5,
    followerCount: 6
  },
  profile: {
    fc_id: "FC-1",
    nickName: "云用户",
    profile_region: "上海",
    profile_job_tag: "设计师",
    profile_school: "青蛙大学",
    profile_gender: "女",
    profile_role: "创作者",
    opc_intro: "云端简介",
    avatar_key: "charlie",
    created_at: "2026-08-08T00:00:00+08:00",
    profile_background_image_url: "cloud://background.png"
  }
})
assert.strictEqual(cloud.currentRoleLabel, "OPC")
assert.strictEqual(cloud.fcId, "FC-1")
assert.strictEqual(cloud.nickname, "云用户")
assert.strictEqual(cloud.profileGenderSymbol, "♀")
assert.strictEqual(cloud.profileIntro, "云端简介")
assert.strictEqual(cloud.opcIntroSummary, "云端简介")
assert.deepStrictEqual(cloud.roleTags, ["宝藏猎人", "云用户", "女 · 设计师"])
assert.strictEqual(cloud.avatarType, "image")
assert.strictEqual(cloud.avatarUrl, "cloud://charlie.png")
assert.strictEqual(cloud.trustValueDisplay, "1.2k")
assert.strictEqual(cloud.profileBackgroundColor, "#003C24")
assert.strictEqual(cloud.joinDate, "2026.08")

const ordinaryCloud = publicView.buildCloudPublicProfilePatch({
  targetFcId: "GUEST-2",
  showOpcPassport: false,
  profile: { name: "普通云用户", display_side: "ignored" }
})
assert.strictEqual(ordinaryCloud.currentRoleLabel, "普通用户")
assert.strictEqual(ordinaryCloud.profileRole, "轻创业小白")
assert.strictEqual(ordinaryCloud.profileGender, "不显示")
assert.strictEqual(ordinaryCloud.avatarType, "letter")

const partnerSubject = {
  subjectType: "entity",
  subjectId: "ENT-1",
  entId: "ENT-1",
  subjectName: "主体名称",
  profileBackgroundColor: "#00755A"
}
assert.deepStrictEqual(publicView.resolvePartnerSelfProfileContext(partnerSubject, {
  form: { shopName: "  预览店铺  " }
}), {
  subjectName: "预览店铺",
  subjectId: "ENT-1"
})
const partnerSource = publicView.buildPartnerProfileSource(
  partnerSubject,
  { logoUrl: "cloud://entity-logo.png" },
  { logoUrl: "cloud://store-logo.png" },
  { logoDisplayUrl: "cloud://preview-logo.png" }
)
assert.strictEqual(partnerSource.logoUrl, "cloud://preview-logo.png")
assert.strictEqual(partnerSource.store_logo_url, "cloud://preview-logo.png")

const partnerSelf = publicView.buildPartnerSelfProfilePatch({
  activeSubject: partnerSubject,
  entityRecord: {
    enterprise_intro: "企业介绍",
    partner_intro_title: "关于企业",
    profile_background_image_url: "cloud://partner-background.png",
    profile_background_color: "#003C24"
  },
  storeRecord: { logoUrl: "cloud://store-logo.png" },
  previewDraft: {
    form: { shopName: "预览店铺" },
    logoPreviewUrl: "cloud://preview-logo.png"
  },
  partnerStatus: "approved",
  identitySwitchState: {
    label: "切换到个人版",
    visible: true,
    action: "switchToPersonal",
    status: "approved"
  },
  previousActiveSubject: { subjectType: "personal", subjectId: "FC-1" },
  previousActiveProfileTab: "treasure"
})
assert.strictEqual(partnerSelf.pageTitle, "预览店铺")
assert.strictEqual(partnerSelf.fcId, "ENT-1")
assert.strictEqual(partnerSelf.avatarUrl, "cloud://preview-logo.png")
assert.strictEqual(partnerSelf.profileBackgroundImageUrl, "cloud://partner-background.png")
assert.strictEqual(partnerSelf.partnerIntroTitle, "关于企业")
assert.strictEqual(partnerSelf.partnerIntro, "企业介绍")
assert.strictEqual(partnerSelf.trustValue, 100)
assert.strictEqual(partnerSelf.showPartnerPassportCard, true)
assert.strictEqual(partnerSelf.partnerTopButtonAction, "switchToPersonal")
assert.strictEqual(partnerSelf.activeProfileTab, "goods")

const ordinarySelf = publicView.buildOrdinarySelfProfilePatch({
  nickname: " 小蛙 ",
  guestId: " GUEST-1 ",
  trustValue: 100,
  stickerCount: 8,
  activeSubject: { subjectType: "guest", subjectId: "GUEST-1" },
  identitySwitchState: {
    label: "切换到企业版",
    visible: true,
    action: "switchToPartner",
    status: "pending"
  }
})
assert.strictEqual(ordinarySelf.nickname, "小蛙")
assert.strictEqual(ordinarySelf.fcId, "GUEST-1")
assert.strictEqual(ordinarySelf.avatarLetter, "小")
assert.strictEqual(ordinarySelf.trustValue, 100)
assert.strictEqual(ordinarySelf.stickerCount, 8)
assert.strictEqual(ordinarySelf.partnerTopButtonAction, "switchToPartner")

assert.deepStrictEqual(publicView.getSelfAvatarData({
  avatar_key: "custom",
  avatar_url: " cloud://custom.png "
}, "猎人", {}, avatarMap), {
  avatarType: "image",
  avatarLetter: "猎",
  avatarColor: publicView.getSelfAvatarData({}, "猎人", {}, avatarMap).avatarColor,
  avatarUrl: "cloud://custom.png"
})

const opcSelf = publicView.buildOpcSelfProfilePatch({
  profile: {
    profile_nickname: " 云端猎人 ",
    profile_banner_color: "#3E82D8",
    profile_intro: "云端简介",
    profile_region: "上海",
    profile_job_tag: "设计师",
    profile_school: "青蛙大学",
    profile_gender: "女",
    profile_birthday: "2000-01-01",
    profile_role: "创作者",
    avatar_key: "charlie",
    profile_background_image_url: "cloud://self-background.png"
  },
  userState: { nickname: "缓存昵称" },
  fcId: " FC-SELF ",
  profileStats: {
    trustValue: 1000,
    stickerCount: 9,
    contentCollectedCount: 8,
    followingCount: 7,
    followerCount: 6
  },
  stored: {
    joinDate: "2026-08-08",
    bannerColor: "#E95A4F",
    profileIntro: "本地简介",
    region: "北京",
    avatarKey: "default"
  },
  avatarMap,
  isSelf: true,
  activeSubject: { subjectType: "personal", subjectId: "FC-SELF" }
})
assert.strictEqual(opcSelf.nickname, "云端猎人")
assert.strictEqual(opcSelf.fcId, "FC-SELF")
assert.strictEqual(opcSelf.currentRoleLabel, "OPC")
assert.strictEqual(opcSelf.currentSubjectDisplayName, "云端猎人")
assert.strictEqual(opcSelf.joinDate, "2026.08")
assert.strictEqual(opcSelf.profileBannerColor, "#3E82D8")
assert.strictEqual(opcSelf.profileIntro, "云端简介")
assert.strictEqual(opcSelf.profileRegion, "上海")
assert.strictEqual(opcSelf.profileGenderSymbol, "♀")
assert.deepStrictEqual(opcSelf.roleTags, ["云端猎人", "女 · 设计师"])
assert.strictEqual(opcSelf.avatarUrl, "cloud://charlie.png")
assert.strictEqual(opcSelf.trustValueDisplay, "1k")
assert.strictEqual(opcSelf.publicSubject, null)

const opcStoredFallback = publicView.buildOpcSelfProfilePatch({
  profile: {},
  userState: { nickname: "本地猎人" },
  fcId: "FC-2",
  stored: {
    profileIntro: "本地简介",
    role: "服务者",
    avatarKey: "custom",
    avatarUrl: "cloud://stored-avatar.png"
  },
  isSelf: false
})
assert.strictEqual(opcStoredFallback.currentRoleLabel, "OPC")
assert.strictEqual(opcStoredFallback.profileIntro, "本地简介")
assert.strictEqual(opcStoredFallback.profileRole, "服务者")
assert.strictEqual(opcStoredFallback.avatarUrl, "cloud://stored-avatar.png")

console.log("profile-public-view-model tests passed")
