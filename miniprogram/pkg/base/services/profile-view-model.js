const DEFAULT_PROFILE_INTRO = "这个人还没写下自己的第一步。"
const DEFAULT_OPC_INTRO_SUMMARY = "还没有写下自己的第一步"
const DEFAULT_PERSONAL_INTRO_TITLE = "个人简介"
const DEFAULT_OPC_INTRO_TITLE = "OPC简介"
const DEFAULT_PARTNER_INTRO_TITLE = "关于我们"
const DEFAULT_PARTNER_INTRO = "这家企业还没有填写简介。"
const DEFAULT_PARTNER_INTRO_SUMMARY = "介绍一下企业能提供的商品、服务、活动或合作资源"
const OPC_INTRO_TITLE_MAX_LENGTH = 20
const OPC_INTRO_CONTENT_MAX_LENGTH = 500
const PARTNER_INTRO_TITLE_MAX_LENGTH = 20
const PARTNER_INTRO_CONTENT_MAX_LENGTH = 500

const AVATAR_LETTER_COLORS = [
  "#E95A4F",
  "#E9A23B",
  "#D7B53A",
  "#1FAD83",
  "#3E82D8",
  "#E978A7",
  "#6E5AA6",
  "#3F8F6B"
]

const PARTNER_AVATAR_COLORS = [
  "#F6EEDD",
  "#F3D36B",
  "#CFE7F7",
  "#F7D7DA",
  "#E7E0D6"
]

const PROFILE_BANNER_COLORS = [
  "#E95A4F", "#E9A23B", "#D7B53A", "#1FAD83",
  "#3E82D8", "#E978A7", "#6E5AA6", "#3F8F6B"
]

const PERSONAL_PROFILE_TAB_LIST = [
  { key: "sticker", label: "贴纸" },
  { key: "service", label: "服务" },
  { key: "box", label: "宝箱" },
  { key: "friends", label: "好友" }
]

const PARTNER_PROFILE_TAB_LIST = [
  { key: "goods", label: "商品" },
  { key: "sticker", label: "贴纸" },
  { key: "activity", label: "活动" },
  { key: "task", label: "任务" },
  { key: "cooperation", label: "合作" }
]

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeInlineText(value) {
  return String(value || "").replace(/\s+/g, " ").trim()
}

function normalizePartnerQualificationStatus(value) {
  const status = normalizeText(value).toLowerCase()
  if (!status) return ""
  if (["approved", "verified", "passed"].includes(status)) return "approved"
  if (["need_more_info", "needmoreinfo", "supplement", "supplement_required", "requires_more_info"].includes(status)) return "need_more_info"
  if (["rejected", "reject", "failed", "denied"].includes(status)) return "rejected"
  if (["pending", "submitted", "reviewing", "under_review", "in_review", "audit_pending"].includes(status)) return "pending"
  return status
}

function getPartnerQualificationStatusFromRecord(record = {}, autoApproveLegacyActiveEntity = true) {
  const statusList = [
    record.merchant_qualification_status,
    record.merchantQualificationStatus,
    record.qualification_status,
    record.qualificationStatus,
    record.business_license_status,
    record.businessLicenseStatus,
    record.audit_status,
    record.auditStatus,
    record.review_status,
    record.reviewStatus
  ].map(normalizePartnerQualificationStatus).filter(Boolean)

  if (statusList.includes("need_more_info")) return "need_more_info"
  if (statusList.includes("rejected")) return "rejected"
  if (statusList.includes("pending")) return "pending"
  if (statusList.includes("approved")) return "approved"
  if (autoApproveLegacyActiveEntity && normalizeText(record.status).toLowerCase() === "active") return "approved"
  return statusList[0] || ""
}

function getPartnerTopButtonState(status, subject) {
  const normalizedStatus = normalizePartnerQualificationStatus(status)
  if (isPartnerProfileSubject(subject)) {
    return {
      visible: true,
      label: "切换到个人版",
      action: "switchToPersonal",
      status: normalizedStatus || "approved"
    }
  }
  if (["approved", "pending", "need_more_info", "rejected"].includes(normalizedStatus)) {
    return {
      visible: true,
      label: "切换到企业版",
      action: "switchToPartner",
      status: normalizedStatus
    }
  }
  return { visible: false, label: "", action: "", status: "" }
}

function getPartnerQualificationStatusText(status, subject) {
  const normalizedStatus = normalizePartnerQualificationStatus(status)
  if (isPartnerProfileSubject(subject) && !normalizedStatus) return "企业资质审核中"
  if (normalizedStatus === "approved") return "已认证"
  if (normalizedStatus === "need_more_info") return "需补充资料"
  if (normalizedStatus === "rejected") return "认证未通过"
  if (normalizedStatus === "pending") return "企业资质审核中"
  return ""
}

function getPartnerQualificationBadgeText(status, subject) {
  const normalizedStatus = normalizePartnerQualificationStatus(status)
  if (isPartnerProfileSubject(subject) && !normalizedStatus) return "审核中"
  if (normalizedStatus === "approved") return "已认证"
  if (normalizedStatus === "need_more_info") return "需补充"
  if (normalizedStatus === "rejected") return "未通过"
  if (normalizedStatus === "pending") return "审核中"
  return ""
}

function formatTreasurePrice(value) {
  const raw = normalizeText(value)
  if (!raw) return ""
  const amount = raw.replace(/^(?:RMB|CNY|¥|￥)\s*/i, "").replace(/\s*元$/, "").trim()
  return /^\d+(?:\.\d+)?$/.test(amount) ? `RMB ${amount}` : raw
}

function normalizeDateInput(value) {
  if (!value) return ""
  if (value instanceof Date) return value
  if (typeof value === "string" || typeof value === "number") return value
  if (typeof value === "object") {
    if (typeof value.toDate === "function") {
      try {
        return value.toDate()
      } catch (error) {
        return ""
      }
    }
    if (value.$date) return value.$date
    if (value.seconds) return Number(value.seconds) * 1000
    if (value._seconds) return Number(value._seconds) * 1000
  }
  return ""
}

function formatJoinedDate(value) {
  const dateInput = normalizeDateInput(value)
  if (!dateInput) return ""
  const date = new Date(dateInput)
  if (Number.isNaN(date.getTime())) return ""
  const year = date.getFullYear()
  const month = `${date.getMonth() + 1}`.padStart(2, "0")
  return `${year}.${month}`
}

function formatInitialJoinDate(value) {
  return formatJoinedDate(value)
}

function formatPartnerJoinedDate(value) {
  return formatJoinedDate(value)
}

function resolveProfileIntroSource(profile = {}) {
  return normalizeText(
    profile.opc_intro ||
      profile.opcIntro ||
      profile.profile_intro ||
      profile.profileIntro ||
      profile.bio ||
      profile.fc_bio ||
      profile.introduction
  )
}

function buildOpcIntroSummary(value) {
  const text = normalizeText(value)
  if (!text || text === DEFAULT_PROFILE_INTRO) return DEFAULT_OPC_INTRO_SUMMARY
  return text.slice(0, 80)
}

function resolvePartnerIntroSource(profile = {}) {
  return normalizeText(
    profile.enterprise_intro ||
      profile.enterpriseIntro ||
      profile.partner_intro ||
      profile.partnerIntro ||
      profile.company_intro ||
      profile.companyIntro ||
      profile.profile_intro ||
      profile.profileIntro ||
      profile.introduction ||
      profile.cooperation_direction ||
      profile.cooperationDirection ||
      profile.business_direction ||
      profile.businessDirection
  )
}

function resolvePartnerIntroTitleSource(profile = {}) {
  const title = normalizeInlineText(
    profile.intro_title ||
      profile.introTitle ||
      profile.enterprise_intro_title ||
      profile.enterpriseIntroTitle ||
      profile.partner_intro_title ||
      profile.partnerIntroTitle
  )
  return title || DEFAULT_PARTNER_INTRO_TITLE
}

function buildPartnerIntroSummary(value) {
  const text = normalizeText(value)
  if (!text || text === DEFAULT_PARTNER_INTRO) return DEFAULT_PARTNER_INTRO_SUMMARY
  return text.slice(0, 80)
}

function buildPartnerViewState(subject = {}, partnerStatus = "", autoApproveLegacyActiveEntity = true) {
  const partnerSubject = isPartnerProfileSubject(subject)
  let normalizedStatus = normalizePartnerQualificationStatus(partnerStatus) ||
    (partnerSubject ? (subject.subjectType === "store" || autoApproveLegacyActiveEntity ? "approved" : "pending") : "")
  if (autoApproveLegacyActiveEntity && partnerSubject && subject.subjectType === "entity") {
    normalizedStatus = "approved"
  }
  const topButtonState = getPartnerTopButtonState(normalizedStatus, subject)
  const entId = normalizeText(subject.entId || subject.subjectId)
  const joinedDate = formatPartnerJoinedDate(subject.approvedAt || subject.qualificationApprovedAt || subject.createdAt)
  const partnerIntro = resolvePartnerIntroSource(subject)
  const partnerIntroTitle = resolvePartnerIntroTitleSource(subject)

  return {
    isPartnerSubject: partnerSubject,
    profileSettingsMode: partnerSubject ? "partner" : "personal",
    partnerPassportEntId: entId,
    showPartnerPassportCard: partnerSubject && normalizedStatus === "approved",
    partnerPassportJoinedDate: joinedDate,
    partnerQualificationStatus: normalizedStatus,
    partnerQualificationStatusText: getPartnerQualificationStatusText(normalizedStatus, subject),
    partnerQualificationBadgeText: getPartnerQualificationBadgeText(normalizedStatus, subject),
    partnerIntroTitle,
    partnerIntro,
    partnerIntroSummary: buildPartnerIntroSummary(partnerIntro),
    partnerIntroContent: partnerIntro || DEFAULT_PARTNER_INTRO,
    partnerTopButtonAction: topButtonState.action
  }
}

function getInitialAvatarColor(text) {
  const value = (text || "F").trim() || "F"
  let hash = value.length * 17
  for (let index = 0; index < value.length; index += 1) {
    hash += value.charCodeAt(index) * (index + 1)
  }
  return AVATAR_LETTER_COLORS[Math.abs(hash) % AVATAR_LETTER_COLORS.length]
}

function getPartnerAvatarColor(text) {
  const value = (text || "partner").trim() || "partner"
  let hash = value.length * 23
  for (let index = 0; index < value.length; index += 1) {
    hash += value.charCodeAt(index) * (index + 3)
  }
  return PARTNER_AVATAR_COLORS[Math.abs(hash) % PARTNER_AVATAR_COLORS.length]
}

function getInitialGenderSymbol(gender) {
  if (gender === "男") return "♂"
  if (gender === "女") return "♀"
  return ""
}

function getStableProfileBannerColor(seed) {
  const text = String(seed || "Frog Mini").trim() || "Frog Mini"
  let hash = text.length * 19
  for (let index = 0; index < text.length; index += 1) {
    hash += text.charCodeAt(index) * (index + 3)
  }
  return PROFILE_BANNER_COLORS[Math.abs(hash) % PROFILE_BANNER_COLORS.length]
}

function normalizeProfileBannerColor(value, seed = "") {
  const color = String(value || "").trim()
  return PROFILE_BANNER_COLORS.includes(color) ? color : getStableProfileBannerColor(seed)
}

function isPartnerProfileSubject(subject = {}) {
  return subject && (subject.subjectType === "store" || subject.subjectType === "entity")
}

function resolveCurrentRoleLabel(subject = {}, hasFcId = false) {
  if (isPartnerProfileSubject(subject)) return "合作伙伴"
  if (subject && subject.subjectType === "personal") return "OPC"
  if (hasFcId) return "OPC"
  return "普通用户"
}

function resolveCurrentSubjectDisplayName(subject = {}, nickname = "") {
  const normalizedNickname = normalizeText(nickname)
  if (isPartnerProfileSubject(subject)) {
    return normalizeText(subject.subjectName) || normalizedNickname || "合作伙伴"
  }
  return normalizedNickname || normalizeText(subject && subject.subjectName) || "普通用户"
}

function resolvePartnerSubjectName(subject = {}, fallbackName = "") {
  return normalizeText(
    subject.subjectName ||
      subject.enterpriseName ||
      subject.shopName ||
      fallbackName ||
      "合作伙伴"
  )
}

function buildPartnerAvatarData(subject = {}, subjectName = "") {
  const seed = normalizeText(
    subject.entId ||
      subject.storeId ||
      subject.subjectId ||
      subject.enterpriseName ||
      subject.shopName ||
      subject.subjectName ||
      subjectName ||
      "partner"
  )
  const logoUrl = normalizeText(
    subject.logoUrl ||
      subject.logo_url ||
      subject.storeLogoUrl ||
      subject.store_logo_url ||
      subject.shopLogoUrl ||
      subject.shop_logo_url
  )
  return {
    avatarType: logoUrl ? "image" : "letter",
    avatarLetter: "店",
    avatarColor: getPartnerAvatarColor(seed),
    avatarUrl: logoUrl
  }
}

function getProfileTabListForSubject(subject) {
  return isPartnerProfileSubject(subject) ? PARTNER_PROFILE_TAB_LIST : PERSONAL_PROFILE_TAB_LIST
}

function getValidProfileTabForSubject(subject, currentKey = "") {
  const list = getProfileTabListForSubject(subject)
  const targetKey = String(currentKey || "").trim()
  if (list.some(item => item.key === targetKey)) return targetKey
  return list[0] ? list[0].key : "sticker"
}

function getNextProfileTabForSubject(subject, previousSubject, currentKey = "") {
  const subjectTypeChanged = isPartnerProfileSubject(subject) !== isPartnerProfileSubject(previousSubject)
  return getValidProfileTabForSubject(subject, subjectTypeChanged ? "" : currentKey)
}

function formatCompactProfileNumber(value) {
  const num = Number(value || 0)
  if (!Number.isFinite(num) || num <= 0) return "0"
  if (num < 1000) return `${Math.floor(num)}`
  if (num < 10000) {
    const thousand = Math.floor(num / 100) / 10
    return `${thousand}`.replace(/\.0$/, "") + "k"
  }
  const tenThousand = Math.floor(num / 1000) / 10
  return `${tenThousand}`.replace(/\.0$/, "") + "w"
}

function buildProfileStatDisplay(stats = {}) {
  return {
    trustValueDisplay: formatCompactProfileNumber(stats.trustValue),
    contentCollectedCountDisplay: formatCompactProfileNumber(stats.contentCollectedCount),
    followingCountDisplay: formatCompactProfileNumber(stats.followingCount),
    followerCountDisplay: formatCompactProfileNumber(stats.followerCount)
  }
}

function pickProfileNumber(profile = {}, fields = [], fallback = 0) {
  const source = profile && typeof profile === "object" ? profile : {}
  for (let index = 0; index < fields.length; index += 1) {
    const key = fields[index]
    if (!Object.prototype.hasOwnProperty.call(source, key)) continue
    const number = Number(source[key])
    if (Number.isFinite(number)) return number
  }
  return fallback
}

function buildProfileStats(profile = {}) {
  return {
    trustValue: pickProfileNumber(profile, [
      "trust_value", "trustValue", "trust_score", "trustScore", "trust_chips", "trustChips"
    ], 0),
    stickerCount: pickProfileNumber(profile, ["sticker_count", "stickerCount"], 0),
    contentCollectedCount: pickProfileNumber(profile, [
      "content_collected_count", "contentCollectedCount", "collected_count", "collectedCount"
    ], 0),
    followingCount: pickProfileNumber(profile, [
      "following_count", "followingCount", "follow_count", "followCount"
    ], 0),
    followerCount: pickProfileNumber(profile, [
      "follower_count", "followerCount", "fans_count", "fansCount"
    ], 0)
  }
}

function buildInitialProfileSnapshot(options = {}) {
  const cache = options.cache || {}
  const stored = options.stored || {}
  const nickname = normalizeText(cache.nickname || stored.profileNickname || stored.nickname || stored.guestNickname || "普通用户")
  const fcId = normalizeText(cache.fcId || (options.forceVisitor ? "Pending" : (stored.fcId || "Pending")))
  const avatarLetter = normalizeText(cache.avatarLetter || nickname || "大").charAt(0) || "大"
  const avatarColor = normalizeText(cache.avatarColor) || getInitialAvatarColor(nickname)
  const cachedAvatarUrl = normalizeText(cache.avatarUrl)
  const cachedAvatarType = normalizeText(cache.avatarType)
  const avatarKey = normalizeText(stored.avatarKey) || "default"
  const avatarMap = options.avatarMap || {}
  let avatar = { avatarType: "letter", avatarLetter, avatarColor, avatarUrl: "" }
  if (!options.isOrdinaryInitial && cachedAvatarType === "image" && cachedAvatarUrl) {
    avatar = { avatarType: "image", avatarLetter, avatarColor, avatarUrl: cachedAvatarUrl }
  } else if (!options.isOrdinaryInitial && avatarMap[avatarKey]) {
    avatar = { avatarType: "image", avatarLetter, avatarColor, avatarUrl: avatarMap[avatarKey] }
  } else if (!options.isOrdinaryInitial && avatarKey === "custom" && normalizeText(stored.avatarUrl)) {
    avatar = { avatarType: "image", avatarLetter, avatarColor, avatarUrl: normalizeText(stored.avatarUrl) }
  }
  const number = (field, fallback) => Number.isFinite(Number(cache[field])) ? Number(cache[field]) : Number(fallback || 0)
  return {
    nickname,
    fcId,
    joinDate: normalizeText(cache.joinDate || formatInitialJoinDate(stored.joinDate)),
    profileIntro: normalizeText(cache.profileIntro || stored.profileIntro || stored.bio || DEFAULT_PROFILE_INTRO),
    profileBannerColor: normalizeProfileBannerColor(cache.profileBannerColor || stored.bannerColor, fcId || nickname),
    profileRegion: normalizeText(cache.profileRegion || stored.region),
    profileJobTag: normalizeText(cache.profileJobTag || stored.jobTag),
    profileSchool: normalizeText(cache.profileSchool || stored.school),
    profileGender: normalizeText(cache.profileGender || stored.gender || "不显示"),
    profileRole: normalizeText(cache.profileRole || stored.role || stored.opcRole || "轻创业小白"),
    profileBirthday: normalizeText(cache.profileBirthday || stored.birthday),
    trustValue: number("trustValue", stored.trustValue),
    stickerCount: number("stickerCount", stored.stickerCount),
    contentCollectedCount: number("contentCollectedCount", stored.contentCollectedCount),
    followingCount: number("followingCount", stored.followingCount),
    followerCount: number("followerCount", stored.followerCount),
    ...avatar
  }
}

module.exports = {
  DEFAULT_PROFILE_INTRO,
  DEFAULT_OPC_INTRO_SUMMARY,
  DEFAULT_PERSONAL_INTRO_TITLE,
  DEFAULT_OPC_INTRO_TITLE,
  DEFAULT_PARTNER_INTRO_TITLE,
  DEFAULT_PARTNER_INTRO,
  DEFAULT_PARTNER_INTRO_SUMMARY,
  OPC_INTRO_TITLE_MAX_LENGTH,
  OPC_INTRO_CONTENT_MAX_LENGTH,
  PARTNER_INTRO_TITLE_MAX_LENGTH,
  PARTNER_INTRO_CONTENT_MAX_LENGTH,
  normalizePartnerQualificationStatus,
  getPartnerQualificationStatusFromRecord,
  getPartnerTopButtonState,
  getPartnerQualificationStatusText,
  getPartnerQualificationBadgeText,
  formatTreasurePrice,
  normalizeDateInput,
  formatInitialJoinDate,
  formatPartnerJoinedDate,
  resolveProfileIntroSource,
  buildOpcIntroSummary,
  resolvePartnerIntroSource,
  resolvePartnerIntroTitleSource,
  buildPartnerIntroSummary,
  buildPartnerViewState,
  getInitialAvatarColor,
  getPartnerAvatarColor,
  getInitialGenderSymbol,
  getStableProfileBannerColor,
  normalizeProfileBannerColor,
  resolveCurrentRoleLabel,
  resolveCurrentSubjectDisplayName,
  resolvePartnerSubjectName,
  buildPartnerAvatarData,
  getProfileTabListForSubject,
  getValidProfileTabForSubject,
  getNextProfileTabForSubject,
  formatCompactProfileNumber,
  buildProfileStatDisplay,
  pickProfileNumber,
  buildProfileStats,
  buildInitialProfileSnapshot
}
