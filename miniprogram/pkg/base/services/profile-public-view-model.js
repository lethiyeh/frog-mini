const viewModel = require("./profile-view-model")
const identityModel = require("./profile-identity-model")

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeShortText(value, maxLength) {
  return normalizeText(value).slice(0, maxLength)
}

function normalizeProfileIntro(value) {
  return normalizeText(value).slice(0, viewModel.OPC_INTRO_CONTENT_MAX_LENGTH)
}

function normalizeProfileRole(value) {
  return normalizeShortText(value, 24) || "轻创业小白"
}

function buildRoleTags(profile = {}, includeBase = true) {
  const tags = includeBase ? ["宝藏猎人"] : []
  const nickname = normalizeShortText(profile.nickname, 24)
  const gender = normalizeShortText(profile.profileGender, 8)
  const jobTag = normalizeShortText(profile.profileJobTag, 24)
  if (nickname) tags.push(nickname)
  const genderText = gender && gender !== "不显示" ? gender : ""
  const identityText = [genderText, jobTag].filter(Boolean).join(" · ")
  if (identityText) tags.push(identityText)
  return tags
}

function getPublicAvatarData(profile = {}, nickname = "", avatarMap = {}) {
  const avatarLetter = normalizeText(profile.avatarText) || (nickname || "节").trim().charAt(0) || "节"
  const avatarColor = normalizeText(profile.avatarColor) || viewModel.getInitialAvatarColor(nickname)
  const avatarKey = normalizeText(profile.avatarKey)
  const avatarUrl = normalizeText(profile.avatarUrl)
  if (avatarUrl) return { avatarType: "image", avatarLetter, avatarColor, avatarUrl }
  if (avatarMap[avatarKey]) {
    return { avatarType: "image", avatarLetter, avatarColor, avatarUrl: avatarMap[avatarKey] }
  }
  return { avatarType: "letter", avatarLetter, avatarColor, avatarUrl: "" }
}

function withStats(stats = {}) {
  const normalized = {
    trustValue: Number(stats.trustValue || 0),
    stickerCount: Number(stats.stickerCount || 0),
    contentCollectedCount: Number(stats.contentCollectedCount || 0),
    followingCount: Number(stats.followingCount || 0),
    followerCount: Number(stats.followerCount || 0)
  }
  return { ...normalized, ...viewModel.buildProfileStatDisplay(normalized) }
}

function buildMockPublicProfilePatch(options = {}) {
  const targetFcId = normalizeText(options.targetFcId)
  const nickname = normalizeShortText(options.targetNickname, 24) || "未命名节点"
  const profileIntro = viewModel.DEFAULT_PROFILE_INTRO
  const stats = withStats({})
  const avatar = getPublicAvatarData({ avatarKey: "default" }, nickname, options.avatarMap)
  return {
    pageTitle: nickname,
    currentRoleLabel: "OPC",
    currentSubjectDisplayName: nickname,
    showOpcPassport: false,
    nickname,
    fcId: targetFcId,
    joinDate: "",
    profileBannerColor: viewModel.normalizeProfileBannerColor("", targetFcId || nickname),
    profileIntro,
    opcIntroSummary: viewModel.buildOpcIntroSummary(profileIntro),
    profileRegion: "",
    profileJobTag: "",
    profileSchool: "",
    profileGender: "不显示",
    profileGenderSymbol: "",
    profileRole: "轻创业小白",
    profileBirthday: "",
    roleTags: buildRoleTags({ nickname }),
    ...stats,
    ...avatar,
    publicSubject: null
  }
}

function buildPublisherPublicProfilePatch(options = {}) {
  const publisherId = normalizeText(options.publisherId)
  const nickname = normalizeShortText(options.nickname || "普通用户", 24)
  const stats = withStats({ stickerCount: options.stickerCount })
  const avatar = {
    avatarType: "letter",
    avatarLetter: (nickname || "普").trim().charAt(0) || "普",
    avatarColor: viewModel.getInitialAvatarColor(nickname),
    avatarUrl: ""
  }
  return {
    pageTitle: nickname,
    currentRoleLabel: "普通用户",
    currentSubjectDisplayName: nickname,
    showOpcPassport: false,
    nickname,
    fcId: publisherId,
    joinDate: "Pending",
    profileBannerColor: "#EAF8E2",
    profileIntro: "",
    opcIntroSummary: viewModel.DEFAULT_OPC_INTRO_SUMMARY,
    profileRegion: "",
    profileJobTag: "",
    profileSchool: "",
    profileGender: "不显示",
    profileGenderSymbol: "",
    profileRole: "普通用户",
    profileBirthday: "",
    roleTags: [],
    ...stats,
    ...avatar,
    publicSubject: null
  }
}

function buildCloudPublicProfilePatch(options = {}) {
  const profile = options.profile && typeof options.profile === "object" ? options.profile : {}
  const targetFcId = normalizeText(options.targetFcId)
  const nickname = normalizeShortText(profile.nickname || profile.nickName || profile.name || "未命名节点", 24)
  const profileRegion = normalizeShortText(profile.profile_region || profile.region, 24)
  const profileJobTag = normalizeShortText(profile.profile_job_tag || profile.jobTag, 24)
  const profileSchool = normalizeShortText(profile.profile_school || profile.school, 32)
  const profileGender = normalizeShortText(profile.profile_gender || profile.profileGender || "不显示", 8)
  const profileRole = normalizeProfileRole(profile.profile_role || profile.profileRole || profile.opc_role || profile.opcRole)
  const avatar = getPublicAvatarData({
    avatarKey: profile.avatar_key || profile.avatarKey,
    avatarUrl: profile.avatar_url || profile.avatarUrl,
    avatarColor: profile.avatar_color || profile.avatarColor,
    avatarText: profile.avatar_text || profile.avatarText
  }, nickname, options.avatarMap)
  const showOpcPassport = options.showOpcPassport === true
  const fcId = normalizeText(profile.fc_id || targetFcId)
  const introSource = viewModel.resolveProfileIntroSource(profile)
  return {
    pageTitle: nickname,
    currentRoleLabel: showOpcPassport ? "OPC" : "普通用户",
    currentSubjectDisplayName: nickname,
    showOpcPassport,
    nickname,
    fcId,
    joinDate: viewModel.formatInitialJoinDate(profile.created_at || profile.createdAt || profile.join_date),
    profileBannerColor: viewModel.normalizeProfileBannerColor(
      profile.profile_banner_color || profile.profileBannerColor,
      fcId || nickname
    ),
    profileBackgroundImageUrl: normalizeText(profile.profile_background_image_url || profile.profileBackgroundImageUrl),
    profileBackgroundColor: "#003C24",
    profileIntro: normalizeProfileIntro(introSource || viewModel.DEFAULT_PROFILE_INTRO),
    opcIntroSummary: viewModel.buildOpcIntroSummary(introSource),
    profileRegion,
    profileJobTag,
    profileSchool,
    profileGender,
    profileGenderSymbol: viewModel.getInitialGenderSymbol(profileGender),
    profileRole,
    profileBirthday: "",
    roleTags: buildRoleTags({ nickname, profileGender, profileRegion, profileJobTag, profileSchool }),
    ...withStats(options.profileStats),
    ...avatar
  }
}

function resolvePartnerSelfProfileContext(activeSubject = {}, previewDraft = null) {
  const previewForm = previewDraft && previewDraft.form ? previewDraft.form : {}
  return {
    subjectName: normalizeShortText(
      normalizeText(previewForm.shopName) || activeSubject.subjectName || activeSubject.enterpriseName || activeSubject.shopName || "合作伙伴",
      24
    ),
    subjectId: normalizeText(activeSubject.entId || activeSubject.storeId || activeSubject.subjectId)
  }
}

function buildPartnerProfileSource(activeSubject = {}, entityRecord = null, storeRecord = null, previewDraft = null) {
  const source = Object.assign({}, activeSubject, entityRecord || {})
  const storeLogoUrl = normalizeText(storeRecord && (
    storeRecord.logoUrl || storeRecord.logo_url || storeRecord.storeLogoUrl ||
    storeRecord.store_logo_url || storeRecord.shopLogoUrl || storeRecord.shop_logo_url
  ))
  const entityLogoUrl = normalizeText(
    source.logoUrl || source.logo_url || source.storeLogoUrl || source.store_logo_url || source.shopLogoUrl || source.shop_logo_url
  )
  const previewForm = previewDraft && previewDraft.form ? previewDraft.form : {}
  const previewLogoUrl = normalizeText(previewDraft && (
    previewDraft.logoDisplayUrl || previewDraft.logoPreviewUrl || previewForm.logoUrl
  ))
  const logoUrl = previewLogoUrl || entityLogoUrl || storeLogoUrl
  if (logoUrl) {
    source.logoUrl = logoUrl
    source.logo_url = logoUrl
    source.storeLogoUrl = logoUrl
    source.store_logo_url = logoUrl
    source.shopLogoUrl = logoUrl
    source.shop_logo_url = logoUrl
  }
  return source
}

function buildPartnerSelfProfilePatch(options = {}) {
  const activeSubject = options.activeSubject || {}
  const context = resolvePartnerSelfProfileContext(activeSubject, options.previewDraft)
  const subjectName = context.subjectName
  const subjectId = context.subjectId
  const source = buildPartnerProfileSource(
    activeSubject,
    options.entityRecord,
    options.storeRecord,
    options.previewDraft
  )
  const partnerIntro = viewModel.resolvePartnerIntroSource(options.entityRecord || activeSubject)
  const partnerIntroTitle = viewModel.resolvePartnerIntroTitleSource(options.entityRecord || activeSubject)
  const avatar = viewModel.buildPartnerAvatarData(source, subjectName)
  const stats = withStats({ trustValue: 100 })
  const identitySwitchState = options.identitySwitchState || {}
  return {
    pageTitle: subjectName,
    currentRoleLabel: "合作伙伴",
    currentSubjectDisplayName: subjectName,
    showOpcPassport: false,
    nickname: subjectName,
    fcId: subjectId,
    joinDate: "Pending",
    profileBannerColor: "#EAF8E2",
    profileBackgroundImageUrl: normalizeText(source.profile_background_image_url || source.profileBackgroundImageUrl),
    profileBackgroundColor: normalizeText(source.profile_background_color || source.profileBackgroundColor) || "#003C24",
    profileIntro: "",
    opcIntroSummary: viewModel.DEFAULT_OPC_INTRO_SUMMARY,
    partnerIntroTitle,
    partnerIntro,
    partnerIntroSummary: viewModel.buildPartnerIntroSummary(partnerIntro),
    partnerIntroContent: partnerIntro || viewModel.DEFAULT_PARTNER_INTRO,
    profileRegion: "",
    profileJobTag: "",
    profileSchool: "",
    profileGender: "不显示",
    profileGenderSymbol: "",
    profileRole: "合作伙伴",
    profileBirthday: "",
    roleTags: [],
    ...stats,
    ...avatar,
    publicSubject: null,
    activeSubject,
    activeSubjectReady: true,
    subjectOptions: [activeSubject],
    ...identityModel.buildIdentitySwitchPatch(identitySwitchState),
    profileTabList: viewModel.getProfileTabListForSubject(activeSubject),
    activeProfileTab: viewModel.getNextProfileTabForSubject(
      activeSubject,
      options.previousActiveSubject,
      options.previousActiveProfileTab
    ),
    ...viewModel.buildPartnerViewState(activeSubject, options.partnerStatus, true),
    partnerIntroTitle,
    partnerIntro,
    partnerIntroSummary: viewModel.buildPartnerIntroSummary(partnerIntro),
    partnerIntroContent: partnerIntro || viewModel.DEFAULT_PARTNER_INTRO
  }
}

function buildOrdinarySelfProfilePatch(options = {}) {
  const nickname = normalizeShortText(options.nickname || "普通用户", 24)
  const guestId = normalizeText(options.guestId) || "GUEST-ID"
  const activeSubject = options.activeSubject || null
  const stats = withStats({ trustValue: options.trustValue, stickerCount: options.stickerCount })
  return {
    pageTitle: nickname,
    currentRoleLabel: "普通用户",
    currentSubjectDisplayName: nickname,
    showOpcPassport: false,
    nickname,
    fcId: guestId,
    joinDate: "Pending",
    profileBannerColor: "#EAF8E2",
    profileIntro: "",
    opcIntroSummary: viewModel.DEFAULT_OPC_INTRO_SUMMARY,
    profileRegion: "",
    profileJobTag: "",
    profileSchool: "",
    profileGender: "不显示",
    profileGenderSymbol: "",
    profileRole: "普通用户",
    profileBirthday: "",
    roleTags: [],
    ...stats,
    avatarType: "letter",
    avatarLetter: (nickname || "普").charAt(0) || "普",
    avatarColor: viewModel.getInitialAvatarColor(nickname),
    avatarUrl: "",
    publicSubject: null,
    activeSubject,
    activeSubjectReady: true,
    subjectOptions: [activeSubject],
    ...identityModel.buildIdentitySwitchPatch(options.identitySwitchState || {})
  }
}

function getSelfAvatarData(profile = {}, nickname = "", stored = {}, avatarMap = {}) {
  const avatarKey = normalizeText(profile.avatar_key || profile.avatarKey || stored.avatarKey || "default")
  const avatarLetter = (nickname || "大").trim().charAt(0) || "大"
  const avatarColor = viewModel.getInitialAvatarColor(nickname)
  const profileAvatarUrl = normalizeText(profile.avatar_url || profile.avatarUrl)
  if (avatarMap[avatarKey]) {
    return { avatarType: "image", avatarLetter, avatarColor, avatarUrl: avatarMap[avatarKey] }
  }
  const customUrl = profileAvatarUrl || normalizeText(stored.avatarUrl)
  if (avatarKey === "custom" && customUrl) {
    return { avatarType: "image", avatarLetter, avatarColor, avatarUrl: customUrl }
  }
  return { avatarType: "letter", avatarLetter, avatarColor, avatarUrl: "" }
}

function buildOpcSelfProfilePatch(options = {}) {
  const profile = options.profile && typeof options.profile === "object" ? options.profile : {}
  const userState = options.userState && typeof options.userState === "object" ? options.userState : {}
  const stored = options.stored && typeof options.stored === "object" ? options.stored : {}
  const fcId = normalizeText(options.fcId)
  const nickname = normalizeShortText(
    profile.profile_nickname || profile.profileNickname || profile.nickname || userState.nickname || "未命名节点",
    24
  )
  const profileIntro = normalizeProfileIntro(
    viewModel.resolveProfileIntroSource(profile) || stored.profileIntro || stored.bio || viewModel.DEFAULT_PROFILE_INTRO
  )
  const profileRegion = normalizeShortText(profile.profile_region || profile.profileRegion || profile.region || stored.region, 24)
  const profileJobTag = normalizeShortText(
    profile.profile_job_tag || profile.profileJobTag || profile.job_tag || profile.jobTag || stored.jobTag,
    24
  )
  const profileSchool = normalizeShortText(profile.profile_school || profile.profileSchool || profile.school || stored.school, 32)
  const profileGender = normalizeShortText(profile.profile_gender || profile.profileGender || stored.gender || "不显示", 8)
  const profileBirthday = normalizeShortText(profile.profile_birthday || profile.profileBirthday || stored.birthday, 16)
  const profileRole = normalizeProfileRole(
    profile.profile_role || profile.profileRole || profile.opc_role || profile.opcRole || stored.role || stored.opcRole
  )
  const activeSubject = options.activeSubject || null
  const isSelf = options.isSelf !== false
  return {
    pageTitle: nickname,
    currentRoleLabel: isSelf ? viewModel.resolveCurrentRoleLabel(activeSubject, true) : "OPC",
    currentSubjectDisplayName: isSelf
      ? viewModel.resolveCurrentSubjectDisplayName(activeSubject, nickname)
      : nickname,
    showOpcPassport: true,
    nickname,
    fcId,
    joinDate: viewModel.formatInitialJoinDate(stored.joinDate),
    profileBannerColor: viewModel.normalizeProfileBannerColor(profile.profile_banner_color || profile.profileBannerColor || stored.bannerColor, fcId || nickname),
    profileBackgroundImageUrl: normalizeText(profile.profile_background_image_url || profile.profileBackgroundImageUrl),
    profileBackgroundColor: "#003C24",
    profileIntro,
    opcIntroSummary: viewModel.buildOpcIntroSummary(profileIntro),
    profileRegion,
    profileJobTag,
    profileSchool,
    profileGender,
    profileGenderSymbol: viewModel.getInitialGenderSymbol(profileGender),
    profileRole,
    profileBirthday,
    roleTags: buildRoleTags({ nickname, profileGender, profileJobTag, profileRegion, profileSchool }, false),
    ...withStats(options.profileStats),
    ...getSelfAvatarData(profile, nickname, stored, options.avatarMap),
    publicSubject: null
  }
}

module.exports = {
  normalizeText,
  normalizeShortText,
  normalizeProfileIntro,
  normalizeProfileRole,
  buildRoleTags,
  getPublicAvatarData,
  withStats,
  buildMockPublicProfilePatch,
  buildPublisherPublicProfilePatch,
  buildCloudPublicProfilePatch,
  resolvePartnerSelfProfileContext,
  buildPartnerProfileSource,
  buildPartnerSelfProfilePatch,
  buildOrdinarySelfProfilePatch,
  getSelfAvatarData,
  buildOpcSelfProfilePatch
}
