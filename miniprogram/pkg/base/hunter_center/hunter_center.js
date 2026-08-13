const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")
const bubbleNoteService = require("../../../shared/services/bubble-note-service")
const profileSocialService = require("../../../shared/services/profile-social-service")
const merchantTodoService = require("../../../shared/services/merchant-todo-service")
const informationCenterService = require("../../../shared/services/information-center-service")
const { createProfileRelationshipService } = require("../services/profile-relationship-service")
const { createProfilePublicStoreService } = require("../services/profile-public-store-service")
const {
  createProfileStickerService,
  buildStickerViewPatch,
  buildStickerDeletePatch
} = require("../services/profile-sticker-service")
const {
  buildTreasureShelfItems,
  resolveFreshTreasureShowcaseCache,
  buildTreasureShowcaseState,
  resolveTreasureSlotAction,
  resolveTreasureBoxUrl,
  resolveTreasureShelfAction
} = require("../services/profile-treasure-model")
const {
  buildCardStatePatch,
  buildCardResetPatch,
  resolveCardFlipPatch
} = require("../services/profile-card-model")
const { createProfilePartnerGoodsService } = require("../services/profile-partner-goods-service")
const { createProfileCardUploadService } = require("../services/profile-card-upload-service")
const { createProfileCardCloudService } = require("../services/profile-card-cloud-service")
const {
  resolveIntroSubmission,
  buildOpcIntroEditorPatch,
  buildPartnerIntroEditorPatch,
  buildIntroTitleInputPatch,
  buildIntroContentInputPatch,
  buildIntroSavedPatch,
  buildOpcIntroUpdateData
} = require("../services/profile-intro-model")
const {
  buildCustomNavigationPatch,
  buildNavigationTheme,
  resolveProfileLoadState,
  buildProfileSnapshot,
  resolveInitialProfileCache
} = require("../services/profile-page-model")
const { createProfileBackgroundService } = require("../services/profile-background-service")
const { createProfileMediaService } = require("../services/profile-media-service")
const { createProfileEntitySwitchService } = require("../services/profile-entity-switch-service")
const {
  buildBubbleNoteListPatch,
  buildBubbleNoteEmptyPatch,
  buildBubbleNoteLoadingPatch,
  resolveBubbleNoteLoadState,
  buildBubbleNoteFailurePatch
} = require("../services/profile-note-model")
const { resolveProfileSettingsAction } = require("../services/profile-settings-action-model")
const {
  resolveSelfProfileIdentity: resolveSelfProfileIdentityMode,
  resolveIdentitySwitchState,
  buildIdentitySwitchPatch,
  buildEntitySwitchAvailabilityPatch,
  buildActiveSubjectViewPatch,
  resolveOrdinaryActiveSubject,
  resolveFcSubjectCandidate,
  resolvePersonalSubjectFallback,
  resolveIdentitySwitchIntent,
  resolveVerifiedPartnerSwitchIntent,
  isEntitySubjectOwnedByIdentity
} = require("../services/profile-identity-model")
const {
  buildMockPublicProfilePatch,
  buildPublisherPublicProfilePatch,
  buildCloudPublicProfilePatch,
  resolvePartnerSelfProfileContext,
  buildPartnerSelfProfilePatch,
  buildOrdinarySelfProfilePatch,
  buildOpcSelfProfilePatch
} = require("../services/profile-public-view-model")
const {
  DEFAULT_OPC_INTRO_SUMMARY,
  DEFAULT_OPC_INTRO_TITLE,
  DEFAULT_PARTNER_INTRO_TITLE,
  DEFAULT_PARTNER_INTRO,
  DEFAULT_PARTNER_INTRO_SUMMARY,
  normalizePartnerQualificationStatus,
  getPartnerQualificationStatusFromRecord,
  buildPartnerViewState: buildPartnerViewStatePatch,
  formatTreasurePrice,
  formatPartnerJoinedDate,
  buildOpcIntroSummary,
  getPartnerAvatarColor,
  getInitialGenderSymbol,
  normalizeProfileBannerColor,
  resolveCurrentRoleLabel,
  resolveCurrentSubjectDisplayName,
  resolvePartnerSubjectName,
  buildPartnerAvatarData: buildPartnerAvatarViewData,
  getProfileTabListForSubject,
  getValidProfileTabForSubject,
  getNextProfileTabForSubject,
  formatCompactProfileNumber,
  buildProfileStatDisplay,
  buildProfileStats,
  buildInitialProfileSnapshot
} = require("../services/profile-view-model")

const db = wx.cloud.database()
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const TOUCH_LOGS_COLLECTION = "fc_touch_logs"
const MERCHANTS_COLLECTION = "fc_merchants"
const BUBBLE_COLLECTION = "fc_bubbles"
const ENTITY_COLLECTION = "fc_merchant_entities"
const GOODS_COLLECTION = "fc_goods"
const OPERATOR_COLLECTION = "fc_entity_operators"
const MERCHANT_ENTITY_SERVICE = "merchant_entity_service"
const LAST_PARTNER_QUALIFICATION_STATUS_KEY = "last_partner_qualification_status"
const PROFILE_PUBLIC_PREVIEW_DRAFT_KEY = "merchant_profile_public_home_preview_draft"
const TREASURE_SHOWCASE_SYNC_CACHE_KEY = "fc_treasure_showcase_sync_cache_v2"
const AUTO_APPROVE_LEGACY_ACTIVE_ENTITY_FOR_TEST = true
const profileRelationshipService = createProfileRelationshipService({
  db,
  userProfilesCollection: USER_PROFILES_COLLECTION,
  touchLogsCollection: TOUCH_LOGS_COLLECTION
})
const profilePublicStoreService = createProfilePublicStoreService({
  db,
  merchantsCollection: MERCHANTS_COLLECTION
})
const profileStickerService = createProfileStickerService({
  db,
  bubbleCollection: BUBBLE_COLLECTION,
  wxApi: wx
})
const profilePartnerGoodsService = createProfilePartnerGoodsService({
  db,
  goodsCollection: GOODS_COLLECTION
})
const profileCardUploadService = createProfileCardUploadService({ wxApi: wx })
const profileCardCloudService = createProfileCardCloudService({ wxApi: wx })
const profileBackgroundService = createProfileBackgroundService({
  wxApi: wx,
  db,
  userProfilesCollection: USER_PROFILES_COLLECTION,
  merchantServiceName: MERCHANT_ENTITY_SERVICE
})
const profileMediaService = createProfileMediaService({ wxApi: wx })

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeInlineText(value) {
  return String(value || "").replace(/\s+/g, " ").trim()
}

function readStoredPartnerQualificationStatus() {
  try {
    return normalizePartnerQualificationStatus(wx.getStorageSync(LAST_PARTNER_QUALIFICATION_STATUS_KEY))
  } catch (error) {
    return ""
  }
}

function writeStoredPartnerQualificationStatus(status) {
  const normalizedStatus = normalizePartnerQualificationStatus(status)
  try {
    if (normalizedStatus) {
      wx.setStorageSync(LAST_PARTNER_QUALIFICATION_STATUS_KEY, normalizedStatus)
    } else {
      wx.removeStorageSync(LAST_PARTNER_QUALIFICATION_STATUS_KEY)
    }
  } catch (error) {
    // Local status is only used to keep the identity shell readable after switching.
  }
  return normalizedStatus
}

function readProfilePublicPreviewDraft() {
  try {
    const value = wx.getStorageSync(PROFILE_PUBLIC_PREVIEW_DRAFT_KEY)
    return value && typeof value === "object" ? value : null
  } catch (error) {
    return null
  }
}

function clearStoredPartnerSwitchState() {
  try {
    wx.removeStorageSync("last_entity_active_subject")
    wx.removeStorageSync(LAST_PARTNER_QUALIFICATION_STATUS_KEY)
  } catch (error) {
    // Ignore local cleanup failures.
  }
}

const AVATAR_MAP = {
  charlie:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/charlie.png",
  edison:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/edison.png",
  badman:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/badman.png",
  guaxixi:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/guaxixi.png",
  kedou: "/images/npc/kedou.png"
}

const HUNTER_CENTER_PROFILE_CACHE_KEY = "hunter_center_profile_snapshot_v1"

function getStoredText(key) {
  try {
    return String(wx.getStorageSync(key) || "").trim()
  } catch (error) {
    return ""
  }
}

function getStoredNumber(key, fallback = 0) {
  try {
    const num = Number(wx.getStorageSync(key))
    return Number.isFinite(num) ? num : fallback
  } catch (error) {
    return fallback
  }
}

function getCurrentRoleLabel(subject = activeSubjectService.readActiveSubject()) {
  const normalizedSubject = activeSubjectService.normalizeSubject(subject)
  return resolveCurrentRoleLabel(normalizedSubject, !!getStoredText("fc_id"))
}

function getCurrentSubjectDisplayName(subject = activeSubjectService.readActiveSubject(), fallbackName = "") {
  const normalizedSubject = activeSubjectService.normalizeSubject(subject)
  const nickname = String(fallbackName || getStoredText("fc_nickname") || getStoredText("guest_nickname") || "").trim()
  return resolveCurrentSubjectDisplayName(normalizedSubject, nickname)
}

function isPartnerActiveSubject(subject = activeSubjectService.readActiveSubject()) {
  const normalizedSubject = activeSubjectService.normalizeSubject(subject)
  return activeSubjectService.isEntitySubject(normalizedSubject) ||
    activeSubjectService.isStoreSubject(normalizedSubject)
}

function isCurrentOrdinaryUser(subject = activeSubjectService.readActiveSubject()) {
  const normalizedSubject = activeSubjectService.normalizeSubject(subject)

  if (
    normalizedSubject &&
    (normalizedSubject.subjectType === "store" || normalizedSubject.subjectType === "entity")
  ) return false
  if (normalizedSubject && normalizedSubject.subjectType === "guest") return true
  if (getCurrentFcIdForSubjectSwitch()) return false
  if (getStoredText("guest_id") || wx.getStorageSync("guest_mode") === true) return true

  return false
}

function getCurrentFcIdForSubjectSwitch() {
  const fcId = normalizeText(getStoredText("fc_id")).toUpperCase()
  const guestId = normalizeText(getStoredText("guest_id")).toUpperCase()
  const activeSubject = activeSubjectService.normalizeSubject(wx.getStorageSync("current_active_subject"))
  const activePersonalFcId = activeSubject && activeSubject.subjectType === "personal"
    ? normalizeText(activeSubject.subjectId || activeSubject.operatorFcId).toUpperCase()
    : ""

  if (fcId && activePersonalFcId === fcId) return fcId
  if (guestId) return ""
  return fcId
}

function getCurrentGuestIdForSubjectSwitch() {
  return getCurrentFcIdForSubjectSwitch()
    ? ""
    : normalizeText(getStoredText("guest_id")).toUpperCase()
}

const profileEntitySwitchService = createProfileEntitySwitchService({
  wxApi: wx,
  db,
  activeSubjectService,
  entityCollection: ENTITY_COLLECTION,
  merchantCollection: MERCHANTS_COLLECTION,
  operatorCollection: OPERATOR_COLLECTION,
  serviceName: MERCHANT_ENTITY_SERVICE,
  getCurrentFcId: getCurrentFcIdForSubjectSwitch,
  getCurrentGuestId: getCurrentGuestIdForSubjectSwitch
})

function isEntitySubjectAvailableForSwitch(subject) {
  const normalizedSubject = activeSubjectService.normalizeSubject(subject)
  return isEntitySubjectOwnedByIdentity(normalizedSubject, {
    fcId: getCurrentFcIdForSubjectSwitch(),
    guestId: getCurrentGuestIdForSubjectSwitch(),
    accountKey: activeSubjectService.getCurrentAccountKey()
  })
}

function getIdentitySwitchState(subject = activeSubjectService.readActiveSubject(), partnerStatus = "") {
  const normalizedSubject = activeSubjectService.normalizeSubject(subject)
  const fallbackEntitySubject = activeSubjectService.readLastEntitySubject()
  return resolveIdentitySwitchState({
    subject: normalizedSubject,
    partnerStatus,
    canSwitchToEntity: isEntitySubjectAvailableForSwitch(fallbackEntitySubject)
  })
}

function isExplicitOpcProfile(profile = {}) {
  const identityType = String(
    profile.identity_type ||
      profile.identityType ||
      profile.subject_type ||
      profile.subjectType ||
      ""
  ).trim().toLowerCase()
  const identityStage = String(
    profile.identity_stage ||
      profile.identityStage ||
      profile.stage ||
      ""
  ).trim().toLowerCase()
  const userType = String(
    profile.user_type ||
      profile.userType ||
      ""
  ).trim().toLowerCase()

  if (["personal", "opc", "fc"].includes(identityType)) return true
  if (["personal", "opc", "fc"].includes(identityStage)) return true
  if (["opc", "fc"].includes(userType)) return true

  return profile.opc_enabled === true ||
    profile.opcEnabled === true ||
    profile.has_opc_passport === true ||
    profile.hasOpcPassport === true
}

function readInitialProfileCache() {
  try {
    const cache = wx.getStorageSync(HUNTER_CENTER_PROFILE_CACHE_KEY)
    return resolveInitialProfileCache(cache, getCurrentFcIdForSubjectSwitch(), getStoredText("guest_id"))
  } catch (error) {
    return {}
  }
}

function getInitialProfileSnapshot() {
  return buildInitialProfileSnapshot({
    cache: readInitialProfileCache(),
    forceVisitor: userStateService.isForceVisitorMode(),
    isOrdinaryInitial: !getCurrentFcIdForSubjectSwitch() && !!getStoredText("guest_id"),
    avatarMap: AVATAR_MAP,
    stored: {
      profileNickname: getStoredText("fc_profile_nickname"), nickname: getStoredText("fc_nickname"),
      guestNickname: getStoredText("guest_nickname"), fcId: getStoredText("fc_id"), joinDate: getStoredText("fc_join_date"),
      profileIntro: getStoredText("fc_profile_intro"), bio: getStoredText("fc_bio"), bannerColor: getStoredText("fc_profile_banner_color"),
      region: getStoredText("fc_profile_region"), jobTag: getStoredText("fc_profile_job_tag"), school: getStoredText("fc_profile_school"),
      gender: getStoredText("fc_profile_gender"), role: getStoredText("fc_profile_role"), opcRole: getStoredText("fc_opc_role"),
      birthday: getStoredText("fc_profile_birthday"), avatarKey: getStoredText("fc_avatar"), avatarUrl: getStoredText("fc_avatar_url"),
      trustValue: getStoredNumber("fc_profile_trust_value", 0), stickerCount: getStoredNumber("fc_profile_sticker_count", 0),
      contentCollectedCount: getStoredNumber("fc_profile_collected_count", 0), followingCount: getStoredNumber("fc_profile_following_count", 0),
      followerCount: getStoredNumber("fc_profile_follower_count", 0)
    }
  })
}

const INITIAL_PROFILE_SNAPSHOT = getInitialProfileSnapshot()
function buildPartnerViewState(subject, partnerStatus = "") {
  const normalizedSubject = activeSubjectService.normalizeSubject(subject)
  return buildPartnerViewStatePatch(
    normalizedSubject || {},
    partnerStatus,
    AUTO_APPROVE_LEGACY_ACTIVE_ENTITY_FOR_TEST
  )
}

function buildPartnerAvatarData(subject = {}, subjectName = "") {
  const normalizedSubject = activeSubjectService.normalizeSubject(subject)
  return buildPartnerAvatarViewData(normalizedSubject || {}, subjectName)
}

const INITIAL_IDENTITY_SWITCH_STATE = getIdentitySwitchState()
const INITIAL_ACTIVE_SUBJECT = activeSubjectService.readActiveSubject()
const INITIAL_IS_PARTNER_SUBJECT = isPartnerActiveSubject(INITIAL_ACTIVE_SUBJECT)
const INITIAL_PARTNER_STATUS = INITIAL_IS_PARTNER_SUBJECT
  ? (readStoredPartnerQualificationStatus() || (INITIAL_ACTIVE_SUBJECT.subjectType === "store" ? "approved" : "pending"))
  : ""
const INITIAL_SUBJECT_NAME = INITIAL_IS_PARTNER_SUBJECT
  ? resolvePartnerSubjectName(INITIAL_ACTIVE_SUBJECT)
  : INITIAL_PROFILE_SNAPSHOT.nickname
const INITIAL_PARTNER_AVATAR = INITIAL_IS_PARTNER_SUBJECT
  ? buildPartnerAvatarData(INITIAL_ACTIVE_SUBJECT, INITIAL_SUBJECT_NAME)
  : null
const INITIAL_ACTIVE_SUBJECT_DATA = INITIAL_ACTIVE_SUBJECT || {
  subjectType: "personal",
  subjectId: "",
  subjectName: "宝藏猎人"
}
const INITIAL_PROFILE_TAB_LIST = getProfileTabListForSubject(INITIAL_ACTIVE_SUBJECT_DATA)

function isRelationshipInviteVisible() {
  try {
    const accountInfo = wx.getAccountInfoSync()
    const envVersion = normalizeText(accountInfo && accountInfo.miniProgram && accountInfo.miniProgram.envVersion)
    return envVersion !== "release"
  } catch (error) {
    return true
  }
}

Page({
  data: {
    isSelf: true,
    identityTransitioning: false,
    previewSelfAsVisitor: false,
    isOrdinaryUser: isCurrentOrdinaryUser(),
    isPartnerSubject: INITIAL_IS_PARTNER_SUBJECT,
    profileSettingsMode: INITIAL_IS_PARTNER_SUBJECT ? "partner" : "personal",
    relationshipInviteVisible: isRelationshipInviteVisible(),
    partnerPassportEntId: "",
    showPartnerPassportCard: false,
    partnerPassportJoinedDate: "",
    partnerPassportFlipped: false,
    partnerPassportDisplaySide: "front",
    partnerPassportBackImageUrl: "",
    partnerPassportBackUploading: false,
    partnerQualificationStatus: "",
    partnerQualificationStatusText: "",
    partnerQualificationBadgeText: "",
    partnerIntroTitle: DEFAULT_PARTNER_INTRO_TITLE,
    partnerIntroDraftTitle: DEFAULT_PARTNER_INTRO_TITLE,
    partnerIntroDraftContent: "",
    partnerIntroDraftContentLength: 0,
    partnerIntroEditorVisible: false,
    partnerIntroReaderVisible: false,
    partnerIntroSaving: false,
    partnerIntro: "",
    partnerIntroSummary: DEFAULT_PARTNER_INTRO_SUMMARY,
    partnerIntroContent: DEFAULT_PARTNER_INTRO,
    partnerTopButtonAction: INITIAL_IS_PARTNER_SUBJECT
      ? getIdentitySwitchState(INITIAL_ACTIVE_SUBJECT, INITIAL_PARTNER_STATUS).action
      : INITIAL_IDENTITY_SWITCH_STATE.action,
    showOpcPassport: !isCurrentOrdinaryUser() && !INITIAL_IS_PARTNER_SUBJECT,
    opcPassportFlipped: false,
    opcPassportDisplaySide: "front",
    opcPassportBackImageUrl: "",
    opcPassportBackUploading: false,
    targetFcId: "",
    targetPublisherId: "",
    targetPublisherIdType: "",
    targetNickname: "",
    pageTitle: INITIAL_SUBJECT_NAME,
    navBarHeight: 88,
    navMenuTop: 44,
    navMenuHeight: 32,
    navMenuWidth: 87,
    navMenuLeft: 8,
    navActionCapsuleWidth: 120,
    identitySwitchLabel: INITIAL_IS_PARTNER_SUBJECT
      ? getIdentitySwitchState(INITIAL_ACTIVE_SUBJECT, INITIAL_PARTNER_STATUS).label
      : INITIAL_IDENTITY_SWITCH_STATE.label,
    showIdentitySwitch: INITIAL_IS_PARTNER_SUBJECT
      ? getIdentitySwitchState(INITIAL_ACTIVE_SUBJECT, INITIAL_PARTNER_STATUS).visible
      : INITIAL_IDENTITY_SWITCH_STATE.visible,
    currentRoleLabel: INITIAL_IS_PARTNER_SUBJECT ? "合作伙伴" : getCurrentRoleLabel(),
    currentSubjectDisplayName: INITIAL_IS_PARTNER_SUBJECT
      ? INITIAL_SUBJECT_NAME
      : getCurrentSubjectDisplayName(null, INITIAL_PROFILE_SNAPSHOT.nickname),
    nickname: INITIAL_SUBJECT_NAME,
    fcId: INITIAL_IS_PARTNER_SUBJECT
      ? normalizeText(INITIAL_ACTIVE_SUBJECT.entId || INITIAL_ACTIVE_SUBJECT.storeId || INITIAL_ACTIVE_SUBJECT.subjectId)
      : INITIAL_PROFILE_SNAPSHOT.fcId,
    joinDate: INITIAL_PROFILE_SNAPSHOT.joinDate,
    profileIntro: INITIAL_PROFILE_SNAPSHOT.profileIntro,
    opcIntroSummary: buildOpcIntroSummary(INITIAL_PROFILE_SNAPSHOT.profileIntro),
    opcIntroEditorVisible: false,
    opcIntroDraftTitle: DEFAULT_OPC_INTRO_TITLE,
    opcIntroDraftContent: "",
    opcIntroDraftContentLength: 0,
    opcIntroSaving: false,
    profileBannerColor: INITIAL_PROFILE_SNAPSHOT.profileBannerColor,
    profileBackgroundColor: "#003C24",
    profileBackgroundImageUrl: "",
    profileBackgroundUploading: false,
    profileRegion: INITIAL_PROFILE_SNAPSHOT.profileRegion,
    profileJobTag: INITIAL_PROFILE_SNAPSHOT.profileJobTag,
    profileSchool: INITIAL_PROFILE_SNAPSHOT.profileSchool,
    profileGender: INITIAL_PROFILE_SNAPSHOT.profileGender,
    profileGenderSymbol: getInitialGenderSymbol(INITIAL_PROFILE_SNAPSHOT.profileGender),
    profileRole: INITIAL_PROFILE_SNAPSHOT.profileRole,
    profileBirthday: INITIAL_PROFILE_SNAPSHOT.profileBirthday,
    roleTags: ["宝藏猎人", "公开主页"],
    activeSubject: INITIAL_ACTIVE_SUBJECT_DATA,
    publicSubject: null,
    activeSubjectReady: INITIAL_IS_PARTNER_SUBJECT,
    subjectOptions: INITIAL_IS_PARTNER_SUBJECT ? [INITIAL_ACTIVE_SUBJECT_DATA] : [],
    trustValue: INITIAL_PROFILE_SNAPSHOT.trustValue,
    stickerCount: INITIAL_PROFILE_SNAPSHOT.stickerCount,
    contentCollectedCount: INITIAL_PROFILE_SNAPSHOT.contentCollectedCount,
    followingCount: INITIAL_PROFILE_SNAPSHOT.followingCount,
    followerCount: INITIAL_PROFILE_SNAPSHOT.followerCount,
    ...buildProfileStatDisplay(INITIAL_PROFILE_SNAPSHOT),
    isFollowing: false,
    followActionLoading: false,
    profileNotePanelVisible: false,
    profileNoteMessage: "",
    profileNoteSending: false,
    avatarType: INITIAL_PARTNER_AVATAR ? INITIAL_PARTNER_AVATAR.avatarType : INITIAL_PROFILE_SNAPSHOT.avatarType,
    avatarLetter: INITIAL_PARTNER_AVATAR ? INITIAL_PARTNER_AVATAR.avatarLetter : INITIAL_PROFILE_SNAPSHOT.avatarLetter,
    avatarColor: INITIAL_PARTNER_AVATAR ? INITIAL_PARTNER_AVATAR.avatarColor : INITIAL_PROFILE_SNAPSHOT.avatarColor,
    avatarUrl: INITIAL_PARTNER_AVATAR ? INITIAL_PARTNER_AVATAR.avatarUrl : INITIAL_PROFILE_SNAPSHOT.avatarUrl,
    avatarDisplayUrl: "",
    topTreasureSlots: [],
    treasureSlots: [],
    treasureShelfItems: [],
    stickerPreviewList: [],
    partnerGoodsList: [],
    nodePreviewList: [],
    friendPreviewList: [],
    friendCount: 0,
    bubbleNoteList: [],
    bubbleNoteOffset: 0,
    bubbleNoteHasMore: false,
    bubbleNoteLoading: false,
    selectedProfileSticker: null,
    selectedProfileStickerDeleting: false,
    activeProfileTab: getValidProfileTabForSubject(INITIAL_ACTIVE_SUBJECT_DATA, ""),
    activeFriendsTab: "notes",
    profileTabList: INITIAL_PROFILE_TAB_LIST,
    profileTabsPinned: false,
    profileTabsFixedTop: 0,
    profileTabsStickyStart: 0,
    profileMenuOpen: false,
    hasMerchantTodo: false,
    hasInformationSignal: false,
    hasCustomerManagementTodo: false,
    ...buildPartnerViewState(INITIAL_ACTIVE_SUBJECT, INITIAL_PARTNER_STATUS)
  },

  getPrivateIdentity() {
    const fcId = String(wx.getStorageSync("fc_id") || "").trim()
    const forceVisitorMode = userStateService.isForceVisitorMode()
    const activeSubject = activeSubjectService.readActiveSubject()
    const partnerSubject = isPartnerActiveSubject(activeSubject)
    const ordinaryUser = isCurrentOrdinaryUser()
    return {
      fcId,
      forceVisitorMode,
      partnerSubject,
      ordinaryUser,
      canUseFcIdentity: !!fcId && !forceVisitorMode,
      canViewSelfProfile: (!!fcId && !forceVisitorMode) || ordinaryUser || partnerSubject
    }
  },

  ensurePrivateIdentity(message) {
    const identity = this.getPrivateIdentity()
    if (identity.canUseFcIdentity) return true
    if (identity.ordinaryUser) {
      wx.showToast({
        title: message || "创建 OPC 后可使用",
        icon: "none"
      })
      return false
    }

    this.showPrivateIdentityGuide(message, identity)
    return false
  },

  showPrivateIdentityGuide(message, identity = this.getPrivateIdentity()) {
    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去登录",
      success: res => {
        if (!res.confirm) {
          wx.navigateBack()
          return
        }

        if (identity.forceVisitorMode && identity.fcId) {
          userStateService.clearForceVisitorMode()
        }

        wx.navigateTo({
          url: identity.forceVisitorMode && identity.fcId
            ? "/pages/register/register" : "/pages/register/register"
        })
      }
    })
  },

  triggerBaseNavHaptic() {
    if (typeof wx === "undefined" || typeof wx.vibrateShort !== "function") return

    try {
      wx.vibrateShort({ type: "medium" })
    } catch (error) {
      try {
        wx.vibrateShort()
      } catch (fallbackError) {
        // Ignore haptic failures in unsupported environments.
      }
    }
  },

  setupCustomNavigation() {
    let windowInfo = {}
    let menuRect = null

    try {
      if (typeof wx.getWindowInfo === "function") {
        windowInfo = wx.getWindowInfo() || {}
      } else {
        windowInfo = wx.getSystemInfoSync() || {}
      }
    } catch (error) {
      // Keep the default nav height when system info is unavailable.
    }

    try {
      menuRect = wx.getMenuButtonBoundingClientRect()
    } catch (error) {
      menuRect = null
    }

    this.setData(buildCustomNavigationPatch(windowInfo, menuRect))
  },

  syncTopNavigationTheme(isPartnerSubject = this.data.isPartnerSubject) {
    if (typeof wx === "undefined" || typeof wx.setNavigationBarColor !== "function") return
    wx.setNavigationBarColor(buildNavigationTheme({
      isPartnerSubject,
      backgroundColor: this.data.profileBackgroundColor,
      backgroundImageUrl: this.data.profileBackgroundImageUrl
    }))
  },

  handleProfileBackgroundTap() {
    if (!this.data.isSelf || this.data.profileBackgroundUploading) return
    wx.showActionSheet({
      itemList: ["更换背景图", "恢复默认背景"],
      success: res => {
        if (res.tapIndex === 0) this.chooseProfileBackgroundImage()
        if (res.tapIndex === 1) this.saveProfileBackground("")
      }
    })
  },

  chooseProfileBackgroundImage() {
    profileBackgroundService.chooseImage(filePath => {
      this.uploadProfileBackgroundImage(filePath)
    })
  },

  uploadProfileBackgroundImage(filePath) {
    const subjectId = this.normalizeText(this.data.isPartnerSubject
      ? this.data.partnerPassportEntId
      : (this.data.fcId || wx.getStorageSync("fc_id")))
    if (!subjectId || !filePath) return
    profileBackgroundService.uploadImage({
      kind: this.data.isPartnerSubject ? "partner" : "personal",
      subjectId,
      filePath,
      setUploading: profileBackgroundUploading => this.setData({ profileBackgroundUploading }),
      onUploaded: fileID => this.saveProfileBackground(fileID)
    })
  },

  async saveProfileBackground(imageUrl) {
    const safeImageUrl = this.normalizeText(imageUrl)
    const backgroundColor = "#003C24"
    try {
      if (this.data.isPartnerSubject) {
        await profileBackgroundService.savePartnerBackground({
          entId: this.data.partnerPassportEntId,
          imageUrl: safeImageUrl,
          guestId: wx.getStorageSync("guest_id")
        })
      } else {
        const fcId = this.normalizeText(this.data.fcId || wx.getStorageSync("fc_id"))
        await profileBackgroundService.savePersonalBackground({ fcId, imageUrl: safeImageUrl })
      }
      this.setData({
        profileBackgroundImageUrl: safeImageUrl,
        profileBackgroundColor: backgroundColor
      }, () => this.syncTopNavigationTheme())
      wx.showToast({ title: safeImageUrl ? "背景已更新" : "已恢复默认", icon: "success" })
    } catch (error) {
      console.error("保存主页背景失败：", error)
      wx.showToast({ title: error.message || "保存失败", icon: "none" })
    }
  },

  handleProfileMenuTap() {
    this.triggerBaseNavHaptic()
    if (!this.data.isSelf) return

    const activeSubject = activeSubjectService.readActiveSubject()
    const partnerStatus = this.data.partnerQualificationStatus ||
      readStoredPartnerQualificationStatus() ||
      (isPartnerActiveSubject(activeSubject) ? "pending" : "")

    this.setData({
      profileMenuOpen: !this.data.profileMenuOpen,
      ...buildPartnerViewState(activeSubject, partnerStatus)
    })
    this.loadMerchantTodoSummary()
  },

  handleProfileScanTap() {
    this.triggerBaseNavHaptic()
    if (!this.data.isSelf) return

    if (typeof wx === "undefined" || typeof wx.scanCode !== "function") {
      wx.showToast({ title: "当前环境不支持扫码", icon: "none" })
      return
    }

    wx.scanCode({
      onlyFromCamera: false,
      scanType: ["qrCode", "barCode", "datamatrix", "pdf417"],
      success: result => this.handleProfileScanResult(result || {}),
      fail: error => {
        const message = String((error && error.errMsg) || "")
        if (/cancel/i.test(message)) return
        wx.showToast({ title: "扫码失败，请重试", icon: "none" })
      }
    })
  },

  handleProfileScanResult(scanResult = {}) {
    const path = this.normalizeText(scanResult.path)
    const result = this.normalizeText(scanResult.result)
    const value = path || result

    if (!value) {
      wx.showToast({ title: "没有识别到内容", icon: "none" })
      return
    }

    if (path && this.openProfileScannedMiniProgramPath(path)) return

    if (/^https?:\/\//i.test(value)) {
      try {
        const parsed = new URL(value)
        const miniProgramPath = parsed.searchParams.get("path") || parsed.searchParams.get("page")
        if (miniProgramPath && this.openProfileScannedMiniProgramPath(miniProgramPath)) return
      } catch (error) {
        // Use the scanned URL as a Treasure search keyword.
      }
    }

    this.sendProfileScanToTreasure(value)
  },

  openProfileScannedMiniProgramPath(rawPath = "") {
    const path = this.normalizeText(rawPath).replace(/^\//, "")
    if (!path) return false

    const route = path.split("?")[0]
    const tabPages = [
      "pages/treasure/treasure",
      "pages/radar/radar",
      "pages/bubble/bubble",
      "pages/task/task",
      "pages/base/base"
    ]

    if (tabPages.includes(route)) {
      wx.switchTab({
        url: `/${route}`,
        fail: () => wx.navigateTo({ url: `/${path}` })
      })
      return true
    }

    wx.navigateTo({
      url: `/${path}`,
      fail: () => wx.showToast({ title: "暂时无法打开这个码", icon: "none" })
    })
    return true
  },

  sendProfileScanToTreasure(value = "") {
    const keyword = this.normalizeText(value)
    if (!keyword) return

    try {
      wx.setStorageSync("treasure_pending_scan_search_v1", keyword)
    } catch (error) {
      wx.showToast({ title: "扫码结果暂时无法处理", icon: "none" })
      return
    }

    wx.switchTab({
      url: "/pages/treasure/treasure",
      fail: () => wx.showToast({ title: "暂时无法打开找商品", icon: "none" })
    })
  },

  async loadMerchantTodoSummary() {
    const activeSubject = activeSubjectService.readActiveSubject()
    if (!this.data.isSelf || !isPartnerActiveSubject(activeSubject)) {
      this.setData({
        hasMerchantTodo: false,
        hasCustomerManagementTodo: false
      })
      return
    }

    const summary = await merchantTodoService.loadMerchantTodoSummary()
    this.setData({
      hasMerchantTodo: !!summary.hasAny,
      hasCustomerManagementTodo: !!summary.customerManagement
    })
  },

  closeProfileMenu() {
    if (!this.data.profileMenuOpen) return

    this.setData({
      profileMenuOpen: false
    })
  },

  handlePublicBackTap() {
    this.triggerBaseNavHaptic()
    wx.navigateBack({
      fail: () => {
        wx.switchTab({
          url: "/pages/base/base"
        })
      }
    })
  },

  clearLocalLoginState() {
    try {
      wx.setStorageSync("fc_logged_out", true)
      userStateService.clearLocalIdentityState()
    } catch (error) {
      // Ignore storage flag failures; navigation below still returns to login.
    }
  },

  handleLogoutTap() {
    if (!this.data.isSelf) return

    this.triggerBaseNavHaptic()
    this.clearLocalLoginState()
    this.setData({
      profileMenuOpen: false
    })

    wx.reLaunch({
      url: "/pages/register/register?mode=existing"
    })
  },

  handleProfileSettingsActionTap(e) {
    if (!this.data.isSelf) return

    const action = this.normalizeText(
      (e && e.detail && e.detail.action) ||
      (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.action)
    )
    this.triggerBaseNavHaptic()
    const target = resolveProfileSettingsAction(action)
    if (!target) return
    if (target.clearPreviewDraft) {
      try {
        wx.removeStorageSync(PROFILE_PUBLIC_PREVIEW_DRAFT_KEY)
      } catch (error) {
        console.warn("清理主页预览草稿失败：", error)
      }
    }
    if (target.closeMenu) this.setData({ profileMenuOpen: false })
    if (target.type === "delegate") {
      if (target.delegate === "vault") this.handleVaultTap()
      if (target.delegate === "invite") this.handleInviteTap()
      if (target.delegate === "switchPersonal") this.handleIdentitySwitchTap()
      return
    }
    const navigation = { url: target.url }
    if (target.failTitle) {
      navigation.fail = () => wx.showToast({ title: target.failTitle, icon: "none" })
    }
    wx.navigateTo(navigation)
  },

  refreshIdentitySwitchLabel(subject, partnerStatus = this.data.partnerQualificationStatus) {
    const state = getIdentitySwitchState(subject, partnerStatus)
    this.setData({
      ...buildIdentitySwitchPatch(state, "refreshIdentitySwitchLabel"),
      ...buildPartnerViewState(subject, state.status || partnerStatus)
    })
  },

  async restoreEntitySwitchStateForCurrentAccount(currentSubject) {
    const fcId = this.normalizeText(wx.getStorageSync("fc_id"))
    const guestId = this.normalizeText(wx.getStorageSync("guest_id"))
    const cloudSubject = await activeSubjectService.readCloudActiveSubject(fcId, guestId)

    if (
      isEntitySubjectAvailableForSwitch(cloudSubject) &&
      await profileEntitySwitchService.verifySubject(cloudSubject)
    ) {
      activeSubjectService.writeLastEntitySubject(cloudSubject)
      const status = readStoredPartnerQualificationStatus() ||
        (activeSubjectService.isStoreSubject(cloudSubject) ? "approved" : "pending")
      writeStoredPartnerQualificationStatus(status)
      return getIdentitySwitchState(currentSubject, status)
    }

    const entityList = await profileEntitySwitchService.listMine()
    const entity = (Array.isArray(entityList) ? entityList : [])
      .find(item => item && (!item.status || item.status === "active"))
    const entitySubject = activeSubjectService.buildEntitySubject(entity || {})

    if (!entitySubject) return getIdentitySwitchState(currentSubject)

    activeSubjectService.writeLastEntitySubject(entitySubject)
    const partnerStatus = getPartnerQualificationStatusFromRecord(entity || {}) || "pending"
    writeStoredPartnerQualificationStatus(partnerStatus)
    return getIdentitySwitchState(currentSubject, partnerStatus)
  },

  async refreshEntitySwitchAvailability() {
    if (!this.data.isSelf) return
    if (this._entitySwitchChecking) return

    const currentSubject = activeSubjectService.readActiveSubject()
    if (activeSubjectService.isEntitySubject(currentSubject) || activeSubjectService.isStoreSubject(currentSubject)) {
      return
    }
    this._entitySwitchChecking = true
    try {
      const entityList = await profileEntitySwitchService.listMine()
      const entity = (Array.isArray(entityList) ? entityList : [])
        .find(item => item && (!item.status || item.status === "active"))
      const entitySubject = activeSubjectService.buildEntitySubject(entity || {})
      const partnerStatus = getPartnerQualificationStatusFromRecord(entity || {}) || "pending"
      const identitySwitchState = getIdentitySwitchState(currentSubject, partnerStatus)

      if (!entitySubject) {
        const fallbackEntitySubject = activeSubjectService.readLastEntitySubject()
        if (
          isEntitySubjectAvailableForSwitch(fallbackEntitySubject) &&
          await profileEntitySwitchService.verifySubject(fallbackEntitySubject)
        ) {
          const fallbackStatus = readStoredPartnerQualificationStatus() ||
            (activeSubjectService.isStoreSubject(fallbackEntitySubject) ? "approved" : "pending")
          const fallbackState = getIdentitySwitchState(currentSubject, fallbackStatus)
          this.setData(buildEntitySwitchAvailabilityPatch({
            mode: "fallback",
            state: fallbackState,
            status: fallbackStatus
          }))
          return
        }

        if (
          this.data.showIdentitySwitch &&
          (
            this.data.partnerTopButtonAction === "switchToPartner" ||
            this.data.identitySwitchLabel === "切换到企业版"
          )
        ) {
          return
        }

        clearStoredPartnerSwitchState()
        this.setData(buildEntitySwitchAvailabilityPatch({ mode: "empty" }))
        return
      }

      activeSubjectService.writeLastEntitySubject(entitySubject)
      writeStoredPartnerQualificationStatus(partnerStatus)
      this.setData(buildEntitySwitchAvailabilityPatch({
        mode: "entity",
        state: identitySwitchState,
        status: partnerStatus
      }))
    } catch (error) {
      console.warn("检查合作伙伴身份失败：", error)
    } finally {
      this._entitySwitchChecking = false
    }
  },

  async handleIdentitySwitchTap() {
    if (!this.data.isSelf) return

    this.triggerBaseNavHaptic()
    if (this.data.profileMenuOpen) {
      this.setData({ profileMenuOpen: false })
    }
    const buttonAction = this.normalizeText(this.data.partnerTopButtonAction)
    const currentSubject = activeSubjectService.readActiveSubject()
    const initialIntent = resolveIdentitySwitchIntent({ currentSubject, buttonAction })
    if (initialIntent === "switchPersonal") {
      this.setData({ identityTransitioning: true })
      const storedFcId = getCurrentFcIdForSubjectSwitch()
      const personalSubject = activeSubjectService.readLastPersonalSubject() ||
        (storedFcId ? this.buildPersonalSubject() : activeSubjectService.buildGuestSubject({
          guestId: this.normalizeText(wx.getStorageSync("guest_id")) || "guest",
          subjectName: this.data.nickname || "普通用户"
      }))
      activeSubjectService.writeActiveSubject(personalSubject)
      try {
        await activeSubjectService.writeCloudActiveSubject(personalSubject)
      } catch (error) {
        console.warn("同步个人版当前身份失败：", error)
      }
      this.refreshIdentitySwitchLabel(personalSubject)
      wx.reLaunch({
        url: "/pkg/base/hunter_center/hunter_center?scene=self&identityTransitioning=1",
        fail: () => {
          this.setData({ identityTransitioning: false })
          wx.showToast({ title: "切换失败，请重试", icon: "none" })
        }
      })
      return
    }

    if (initialIntent === "openPartnerApply") {
      wx.navigateTo({
        url: "/pkgBase/pages/merchant_apply_form/merchant_apply_form"
      })
      return
    }

    if (initialIntent === "ignore") return

    const entitySubject = activeSubjectService.readLastEntitySubject()
    const entityAvailable = initialIntent === "verifyPartner" &&
      isEntitySubjectAvailableForSwitch(entitySubject)
    const entityVerified = entityAvailable &&
      await profileEntitySwitchService.verifySubject(entitySubject)
    const verifiedIntent = resolveVerifiedPartnerSwitchIntent({ entityAvailable, entityVerified })
    if (verifiedIntent === "switchPartner") {
      this.setData({ identityTransitioning: true })
      const storedFcId = getCurrentFcIdForSubjectSwitch()
      const personalSubject = storedFcId
        ? activeSubjectService.buildPersonalSubject({
          fcId: storedFcId,
          nickname: this.normalizeText(wx.getStorageSync("fc_nickname") || this.data.nickname)
        })
        : activeSubjectService.buildGuestSubject({
          guestId: this.normalizeText(wx.getStorageSync("guest_id")) || "guest",
          subjectName: this.normalizeText(wx.getStorageSync("guest_nickname") || this.data.nickname) || "普通用户"
        })
      activeSubjectService.writeActiveSubject(personalSubject)
      activeSubjectService.writeActiveSubject(entitySubject)
      try {
        await activeSubjectService.writeCloudActiveSubject(entitySubject)
      } catch (error) {
        console.warn("同步企业版当前身份失败：", error)
      }
      this.refreshIdentitySwitchLabel(entitySubject)
      const partnerHomeUrl = "/pkg/base/hunter_center/hunter_center?scene=self"
      wx.reLaunch({
        url: `${partnerHomeUrl}${partnerHomeUrl.includes("?") ? "&" : "?"}identityTransitioning=1`,
        fail: () => {
          this.setData({ identityTransitioning: false })
          wx.showToast({ title: "切换失败，请重试", icon: "none" })
        }
      })
      return
    }

    wx.navigateTo({
      url: "/pages/register/register?mode=existing",
      fail: () => {
        wx.showToast({
          title: "请先登录合作伙伴身份",
          icon: "none"
        })
      }
    })
  },

  onLoad(options = {}) {
    this._skipNextOnShowRefresh = true
    this.setupCustomNavigation()

    const identity = this.getPrivateIdentity()
    const loadState = resolveProfileLoadState(options, identity)
    const { isSelf } = loadState.patch

    if (loadState.shouldGuidePrivateIdentity) {
      this.showPrivateIdentityGuide("更多功能请先登录", identity)
      return
    }

    this.setData(loadState.patch)
    this.syncTopNavigationTheme()
    this.updateNavigationTitle(isSelf)

    const profileLoadTask = this.refreshProfilePageData()
    if (loadState.identityTransitioning) {
      Promise.resolve(profileLoadTask).finally(() => {
        this.setData({ identityTransitioning: false })
      })
    }
    this.loadMerchantTodoSummary()
    this.scheduleProfileTabsStickyRefresh(180)
    if (loadState.openBackground && isSelf) {
      setTimeout(() => this.handleProfileBackgroundTap(), 420)
    }
  },

  onShow() {
    this.refreshInformationSignal()
    if (this.data.isSelf) {
      const identity = this.getPrivateIdentity()
      if (!identity.canViewSelfProfile) {
        this.showPrivateIdentityGuide("更多功能请先登录", identity)
        return
      }

      this.setData({
        isOrdinaryUser: identity.ordinaryUser,
        showOpcPassport: !identity.ordinaryUser && !identity.partnerSubject,
        activeSubjectReady: identity.ordinaryUser || identity.partnerSubject || this.data.activeSubjectReady
      })
    }

    this.syncTopNavigationTheme()
    this.updateNavigationTitle(this.data.isSelf)
    if (this._skipNextOnShowRefresh) {
      this._skipNextOnShowRefresh = false
      return
    }
    this.refreshProfilePageData()
    this.scheduleProfileTabsStickyRefresh(180)
  },

  openInformationCenter() {
    if (!this.data.isSelf) return
    informationCenterService.openCenter()
  },

  async refreshInformationSignal() {
    if (!this.data.isSelf) return
    const snapshot = await informationCenterService.loadSnapshot()
    this.setData({ hasInformationSignal: !!snapshot.hasSignal })
  },

  refreshProfilePageData() {
    const profileTask = this.loadPublicProfile()
    this.initPlaceholderData()
    this.loadTreasureShowcaseSlots()
    this.loadPublishedStickers()
    this.loadPartnerGoods()
    this.loadRelationshipNodes()
    this.loadBubbleNotes()
    this.loadFollowStatus()
    this.refreshEntitySwitchAvailability()
    return profileTask
  },

  onUnload() {
    clearTimeout(this._profileTabsMeasureTimer)
    clearTimeout(this._profileTabsLateMeasureTimer)
    clearTimeout(this._profileTabsScrollMeasureTimer)
  },

  scheduleProfileTabsStickyRefresh(delay = 80) {
    clearTimeout(this._profileTabsMeasureTimer)
    clearTimeout(this._profileTabsLateMeasureTimer)

    this._profileTabsMeasureTimer = setTimeout(() => {
      this.refreshProfileTabsStickyAnchor()
    }, delay)

    this._profileTabsLateMeasureTimer = setTimeout(() => {
      this.refreshProfileTabsStickyAnchor()
    }, Math.max(delay + 650, 760))
  },

  refreshProfileTabsStickyAnchor() {
    const query = wx.createSelectorQuery().in(this)

    query.select("#profileScroll").boundingClientRect()
    query.select("#profileContentTabsAnchor").boundingClientRect()
    query.exec((res = []) => {
      const scrollRect = res[0]
      const anchorRect = res[1]

      if (!scrollRect || !anchorRect) return

      const scrollTop = this._profileScrollTop || 0
      const navHeight = Number(this.data.navBarHeight) || 0
      const scrollTopEdge = Number(scrollRect.top) || 0
      const stickyBoundary = Math.max(navHeight, scrollTopEdge)
      const profileTabsStickyStart = Math.max(0, scrollTop + anchorRect.top - stickyBoundary)
      const profileTabsPinned = profileTabsStickyStart > 0 && scrollTop >= profileTabsStickyStart

      this.setData({
        profileTabsStickyStart,
        profileTabsFixedTop: stickyBoundary,
        profileTabsPinned
      })
    })
  },

  handleProfileScroll(e) {
    const scrollTop = Number(e && e.detail && e.detail.scrollTop) || 0
    const stickyStart = Number(this.data.profileTabsStickyStart) || 0
    const profileTabsPinned = stickyStart > 0 && scrollTop >= stickyStart

    this._profileScrollTop = scrollTop

    const scrollState = {}
    if (profileTabsPinned !== this.data.profileTabsPinned) {
      scrollState.profileTabsPinned = profileTabsPinned
    }
    if (Object.keys(scrollState).length) {
      this.setData(scrollState)
    }

    clearTimeout(this._profileTabsScrollMeasureTimer)
    this._profileTabsScrollMeasureTimer = setTimeout(() => {
      this.syncProfileTabsPinnedByPosition()
    }, 24)
  },

  syncProfileTabsPinnedByPosition() {
    const query = wx.createSelectorQuery().in(this)

    query.select("#profileScroll").boundingClientRect()
    query.select("#profileContentTabsAnchor").boundingClientRect()
    query.exec((res = []) => {
      const scrollRect = res[0]
      const anchorRect = res[1]
      if (!scrollRect || !anchorRect) return

      const scrollTop = this._profileScrollTop || 0
      const navHeight = Number(this.data.navBarHeight) || 0
      const scrollTopEdge = Number(scrollRect.top) || 0
      const stickyBoundary = Math.max(navHeight, scrollTopEdge)
      const profileTabsStickyStart = Math.max(0, scrollTop + anchorRect.top - stickyBoundary)
      const profileTabsPinned = anchorRect.top <= stickyBoundary + 1
      const nextData = {}

      if (profileTabsStickyStart !== this.data.profileTabsStickyStart) {
        nextData.profileTabsStickyStart = profileTabsStickyStart
      }
      if (stickyBoundary !== this.data.profileTabsFixedTop) {
        nextData.profileTabsFixedTop = stickyBoundary
      }
      if (profileTabsPinned !== this.data.profileTabsPinned) {
        nextData.profileTabsPinned = profileTabsPinned
      }

      if (Object.keys(nextData).length) {
        this.setData(nextData)
      }
    })
  },

  onShareAppMessage() {
    const shareInfo = this.buildProfileShareInfo()

    return {
      title: shareInfo.title,
      path: shareInfo.path,
      imageUrl: shareInfo.imageUrl
    }
  },

  buildProfileShareInfo() {
    const nickname = this.normalizeText(this.data.nickname) || "我"
    const fcId = this.normalizeText(this.data.fcId || wx.getStorageSync("fc_id"))
    const path = fcId
      ? `/pkg/base/hunter_center/hunter_center?targetFcId=${encodeURIComponent(fcId)}`
      : "/pages/base/base"

    return {
      title: `看看${nickname}发现了什么宝藏`,
      path,
      imageUrl: "/images/share/profile-card.png"
    }
  },

  updateNavigationTitle(isSelf) {
    this.setData({
      pageTitle: isSelf ? "我的 OPC" : "TA 的 OPC"
    })
  },

  writeProfileSnapshot() {
    if (!this.data.isSelf) return
    const snapshot = buildProfileSnapshot(this.data, {
      fcId: wx.getStorageSync("fc_id"),
      guestId: wx.getStorageSync("guest_id")
    })
    if (!snapshot) return
    try {
      wx.setStorageSync(HUNTER_CENTER_PROFILE_CACHE_KEY, snapshot)
    } catch (error) {
      // 本地快照只用于首帧兜底，失败不影响真实资料加载。
    }
  },

  shouldLoadOwnProfileData() {
    return this.data.isSelf || this.data.previewSelfAsVisitor
  },

  resolveSelfProfileIdentity() {
    const activeSubject = activeSubjectService.readActiveSubject()
    const fcId = this.normalizeText(wx.getStorageSync("fc_id"))
    const guestId = this.normalizeText(wx.getStorageSync("guest_id"))
    const guestName = this.normalizeShortText(
      wx.getStorageSync("guest_nickname") ||
        wx.getStorageSync("fc_nickname") ||
        "普通用户",
      24
    )
    const guestSubject = guestId ? activeSubjectService.buildGuestSubject({
      guestId,
      subjectName: guestName
    }) : null
    const identity = resolveSelfProfileIdentityMode({
      activeSubject,
      fcId,
      guestId,
      guestName,
      guestSubject
    })
    const { shouldPersistGuestSubject, ...profileIdentity } = identity
    if (shouldPersistGuestSubject) {
      activeSubjectService.writeActiveSubject(identity.activeSubject)
    }
    return profileIdentity
  },

  loadPublicProfile() {
    if (this._profileLoadPromise) return this._profileLoadPromise

    const task = this.doLoadPublicProfile()
    this._profileLoadPromise = Promise.resolve(task).finally(() => {
      this._profileLoadPromise = null
    })
    return this._profileLoadPromise
  },

  async doLoadPublicProfile() {
    const loadSeq = (this._profileLoadSeq || 0) + 1
    this._profileLoadSeq = loadSeq
    const isLatestProfileLoad = () => this._profileLoadSeq === loadSeq

    if (!this.data.isSelf && this.data.targetFcId) {
      const cloudProfile = await this.fetchProfileByFcId(this.data.targetFcId)
      if (!isLatestProfileLoad()) return
      if (cloudProfile) {
        await this.loadCloudPublicProfile(cloudProfile, this.data.targetFcId)
        if (!isLatestProfileLoad()) return
        this.loadPublicSubject(this.data.targetFcId)
        return
      }

      if (this.data.targetPublisherId) {
        await this.loadPublicPublisherProfile()
        if (!isLatestProfileLoad()) return
        return
      }

      this.loadMockPublicProfile(this.data.targetFcId)
      this.loadPublicSubject(this.data.targetFcId)
      return
    }

    if (!this.data.isSelf && this.data.targetPublisherId) {
      await this.loadPublicPublisherProfile()
      if (!isLatestProfileLoad()) return
      return
    }

    const selfIdentity = this.resolveSelfProfileIdentity()
    const activeSubjectForProfile = selfIdentity.activeSubject
    if ((this.data.isSelf || this.data.previewSelfAsVisitor) && selfIdentity.mode === "partner") {
      const partnerVerified = await profileEntitySwitchService.verifySubject(activeSubjectForProfile)
      if (!partnerVerified) {
        clearStoredPartnerSwitchState()
        const personalSubject = selfIdentity.fcId
          ? activeSubjectService.buildPersonalSubject({
            fcId: selfIdentity.fcId,
            nickname: this.normalizeText(wx.getStorageSync("fc_nickname") || selfIdentity.guestName) || "个人身份"
          })
          : activeSubjectService.buildGuestSubject({
            guestId: selfIdentity.guestId || "guest",
            subjectName: selfIdentity.guestName || "普通用户"
          })
        activeSubjectService.writeActiveSubject(personalSubject)
        if (!isLatestProfileLoad()) return
        return this.doLoadPublicProfile()
      }

      const partnerStatus = this.data.partnerQualificationStatus ||
        readStoredPartnerQualificationStatus() ||
        (activeSubjectForProfile.subjectType === "store" ? "approved" : "pending")
      const identitySwitchState = getIdentitySwitchState(activeSubjectForProfile, partnerStatus)
      const previewDraft = this.data.previewSelfAsVisitor ? readProfilePublicPreviewDraft() : null
      const partnerContext = resolvePartnerSelfProfileContext(activeSubjectForProfile, previewDraft)
      const { subjectId } = partnerContext
      const [entityRecord, storeRecord] = subjectId
        ? await Promise.all([
          profileEntitySwitchService.readEntity(subjectId),
          profileEntitySwitchService.readStore(subjectId)
        ])
        : [null, null]
      if (!isLatestProfileLoad()) return
      this.setData(buildPartnerSelfProfilePatch({
        activeSubject: activeSubjectForProfile,
        entityRecord,
        storeRecord,
        previewDraft,
        partnerStatus,
        identitySwitchState,
        previousActiveSubject: this.data.activeSubject,
        previousActiveProfileTab: this.data.activeProfileTab
      }), () => {
        this.syncTopNavigationTheme(true)
        this.refreshAvatarDisplayUrl()
      })
      this.loadPartnerPassportCardBackImage(subjectId)
      return
    }

    if (this.data.isSelf && selfIdentity.mode === "ordinary") {
      const nickname = selfIdentity.guestName || "普通用户"
      const guestId = selfIdentity.guestId || "GUEST-ID"
      const activeSubject = activeSubjectForProfile || activeSubjectService.buildGuestSubject({
        guestId,
        subjectName: nickname
      })
      const identitySwitchState = await this.restoreEntitySwitchStateForCurrentAccount(activeSubject)
      const trustValue = await this.resolveSelfTrustValueByRealname()
      const publishedStickerCount = await this.fetchPublishedStickerCount(guestId)
      if (!isLatestProfileLoad()) return
      const stickerCount = publishedStickerCount === null ? 0 : publishedStickerCount

      this.setData(buildOrdinarySelfProfilePatch({
        nickname,
        guestId,
        trustValue,
        stickerCount,
        activeSubject,
        identitySwitchState
      }))
      return
    }

    const storedFcId = selfIdentity.fcId
    if (!storedFcId) {
      console.warn("当前没有真实 FC-ID，已阻止使用 FC-000001 兜底渲染个人主页。")
      return
    }

    await userStateService.refreshUserState()
    if (!isLatestProfileLoad()) return
    const userState = userStateService.getCachedUserState()
    const profile = await this.fetchProfileByFcId(storedFcId)
    if (!isLatestProfileLoad()) return
    const fcId = storedFcId
    const profileStats = await this.buildCloudProfileStats(profile, fcId)
    if (!isLatestProfileLoad()) return
    const storedProfile = {
      joinDate: wx.getStorageSync("fc_join_date"),
      bannerColor: wx.getStorageSync("fc_profile_banner_color"),
      profileIntro: wx.getStorageSync("fc_profile_intro"),
      bio: wx.getStorageSync("fc_bio"),
      region: wx.getStorageSync("fc_profile_region"),
      jobTag: wx.getStorageSync("fc_profile_job_tag"),
      school: wx.getStorageSync("fc_profile_school"),
      gender: wx.getStorageSync("fc_profile_gender"),
      birthday: wx.getStorageSync("fc_profile_birthday"),
      role: wx.getStorageSync("fc_profile_role"),
      opcRole: wx.getStorageSync("fc_opc_role"),
      avatarKey: wx.getStorageSync("fc_avatar"),
      avatarUrl: wx.getStorageSync("fc_avatar_url")
    }
    this.setData(buildOpcSelfProfilePatch({
      profile,
      userState,
      fcId,
      profileStats,
      stored: storedProfile,
      avatarMap: AVATAR_MAP,
      isSelf: this.data.isSelf,
      activeSubject: activeSubjectService.readActiveSubject()
    }))

    this.loadOpcPassportCardBackImage(fcId)
    this.writeProfileSnapshot()
    this.syncActiveSubject(userState)
  },

  loadMockPublicProfile(targetFcId) {
    this.setData(buildMockPublicProfilePatch({
      targetFcId,
      targetNickname: this.data.targetNickname,
      avatarMap: AVATAR_MAP
    }))
  },

  async loadPublicPublisherProfile() {
    const publisherId = this.normalizeText(this.data.targetPublisherId)
    if (!publisherId) {
      this.loadMockPublicProfile(this.data.targetFcId || "")
      return
    }

    const nickname = this.normalizeShortText(this.data.targetNickname || "普通用户", 24)
    const publishedStickerCount = await this.fetchPublishedStickerCount(publisherId)
    const stickerCount = publishedStickerCount === null ? 0 : publishedStickerCount
    this.setData(buildPublisherPublicProfilePatch({ publisherId, nickname, stickerCount }))
  },

  async loadCloudPublicProfile(profile = {}, targetFcId) {
    const profileStats = await this.buildCloudProfileStats(profile, targetFcId)
    const showOpcPassport = isExplicitOpcProfile(profile)
    this.setData(buildCloudPublicProfilePatch({
      profile,
      targetFcId,
      profileStats,
      showOpcPassport,
      avatarMap: AVATAR_MAP
    }), () => this.syncTopNavigationTheme(false))

    if (showOpcPassport) {
      this.loadOpcPassportCardBackImage(profile.fc_id || targetFcId)
    } else {
      this.resetOpcPassportCardState()
    }
  },

  async loadPublicSubject(fcId) {
    if (this.data.isSelf) {
      this.setData({ publicSubject: null })
      return
    }

    const storeSubject = await profilePublicStoreService.fetchPublicStoreSubjectByFcId(fcId)
    this.setData({
      publicSubject: storeSubject
    })
  },

  normalizeShortText(value, maxLength) {
    return String(value || "")
      .trim()
      .slice(0, maxLength)
  },

  buildPersonalSubject() {
    return activeSubjectService.buildPersonalSubject({
      fcId: this.normalizeText(this.data.fcId || wx.getStorageSync("fc_id")),
      nickname: this.normalizeText(this.data.nickname || wx.getStorageSync("fc_nickname")) || "宝藏猎人"
    })
  },

  async syncActiveSubject(userState = {}) {
    if (!this.data.isSelf) return
    const storedActiveSubject = activeSubjectService.readActiveSubject()
    if (this.data.isOrdinaryUser) {
      const guestId = this.normalizeText(wx.getStorageSync("guest_id")) || this.normalizeText(this.data.fcId) || "guest"
      const hasStoredFcId = !!this.normalizeText(wx.getStorageSync("fc_id"))
      const hasStoredGuestId = !!this.normalizeText(wx.getStorageSync("guest_id"))
      const guestSubject = activeSubjectService.buildGuestSubject({
        guestId,
        subjectName: this.data.nickname || "普通用户"
      })
      const ordinaryDecision = resolveOrdinaryActiveSubject({
        storedActiveSubject,
        guestSubject,
        hasStoredFcId,
        hasStoredGuestId
      })
      const { activeSubject, subjectOptions } = ordinaryDecision
      if (ordinaryDecision.shouldPersistGuestSubject) {
        activeSubjectService.writeActiveSubject(guestSubject)
      }
      const isPartnerSubject = isPartnerActiveSubject(activeSubject)
      const partnerStatus = this.data.partnerQualificationStatus ||
        readStoredPartnerQualificationStatus() ||
        (isPartnerSubject ? (activeSubject.subjectType === "store" ? "approved" : "pending") : "")
      const identitySwitchState = getIdentitySwitchState(activeSubject, partnerStatus)
      this.setData(buildActiveSubjectViewPatch({
        activeSubject,
        subjectOptions,
        nickname: this.data.nickname,
        isOrdinaryUser: true,
        identitySwitchState,
        previousActiveSubject: this.data.activeSubject,
        previousActiveProfileTab: this.data.activeProfileTab,
        existingSwitch: {
          label: this.data.identitySwitchLabel,
          visible: this.data.showIdentitySwitch,
          action: this.data.partnerTopButtonAction,
          status: this.data.partnerQualificationStatus || partnerStatus
        }
      }))
      return
    }

    const subjectOptions = activeSubjectService.buildSubjectOptions(userState)
    const cloudSubject = await activeSubjectService.readCloudActiveSubject(this.data.fcId, "")
    let activeSubject = activeSubjectService.findValidActiveSubject(
      resolveFcSubjectCandidate({
        storedActiveSubject,
        cloudSubject,
        fcId: this.data.fcId
      }),
      subjectOptions
    )
    if (
      isPartnerActiveSubject(activeSubject) &&
      !await profileEntitySwitchService.verifySubject(activeSubject)
    ) {
      activeSubject = resolvePersonalSubjectFallback(
        subjectOptions,
        activeSubjectService.buildPersonalSubject({
          fcId: this.data.fcId,
          nickname: this.data.nickname || wx.getStorageSync("fc_nickname")
        })
      )
    }

    try {
      await activeSubjectService.writeCloudActiveSubject(activeSubject, this.data.fcId)
    } catch (error) {
      activeSubjectService.writeActiveSubject(activeSubject)
      wx.showToast({
        title: "身份已本地切换，云端同步失败",
        icon: "none"
      })
    }

    const isPartnerSubject = isPartnerActiveSubject(activeSubject)
    const partnerStatus = this.data.partnerQualificationStatus ||
      readStoredPartnerQualificationStatus() ||
      (isPartnerSubject ? (activeSubject.subjectType === "store" ? "approved" : "pending") : "")
    const identitySwitchState = getIdentitySwitchState(activeSubject, partnerStatus)
    this.setData(buildActiveSubjectViewPatch({
      activeSubject,
      subjectOptions,
      nickname: this.data.nickname,
      hasFcId: true,
      isOrdinaryUser: isCurrentOrdinaryUser(activeSubject),
      identitySwitchState,
      previousActiveSubject: this.data.activeSubject,
      previousActiveProfileTab: this.data.activeProfileTab
    }))
  },

  initPlaceholderData() {
    const topTreasureSlots = Array.from({ length: 12 }).map((_, index) => ({
      filled: false,
      locked: true,
      label: `${index + 1}`,
      title: "",
      image: "",
      goodsId: "",
      emptyText: "点击藏宝箱设置",
      lockText: "还未达到解锁条件"
    }))

    this.setData({
      topTreasureSlots,
      treasureShelfItems: buildTreasureShelfItems(topTreasureSlots)
    })
  },

  normalizeText(value) {
    return String(value || "").trim()
  },

  normalizeInlineText(value) {
    return normalizeInlineText(value)
  },

  normalizeNumber(value, fallback = 0) {
    const num = Number(value)
    return Number.isFinite(num) ? num : fallback
  },

  async resolveSelfTrustValueByRealname() {
    try {
      const state = await userStateService.refreshUserState()
      return userStateService.isAccountSecurityCompleted(state) ? 100 : 0
    } catch (error) {
      console.warn("读取实名信任值状态失败：", error)
      return 0
    }
  },

  async fetchPublishedStickerCount(publisherIds = []) {
    return profileStickerService.fetchPublishedStickerCount(publisherIds)
  },

  async loadPublishedStickers() {
    const publisherIds = this.getProfileStickerPublisherIds()
    if (!publisherIds.length || publisherIds.indexOf("Pending") >= 0) {
      this.setData({ stickerPreviewList: [] })
      return
    }
    const stickerPreviewList = await profileStickerService.fetchPublishedStickers(publisherIds, 20)
    this.setData({ stickerPreviewList })
  },

  getProfileStickerPublisherIds() {
    const idMap = {}
    const add = value => {
      const text = this.normalizeText(value)
      if (text) idMap[text] = true
    }

    if (this.data.isSelf && this.data.isOrdinaryUser) {
      add(wx.getStorageSync("guest_id") || this.data.fcId)
      return Object.keys(idMap)
    }

    if (this.shouldLoadOwnProfileData()) {
      add(wx.getStorageSync("fc_id"))
      add(this.data.fcId)
      add(wx.getStorageSync("guest_id"))
      return Object.keys(idMap)
    }

    if (this.data.targetPublisherId) {
      add(this.data.targetPublisherId)
      add(this.data.targetFcId)
      return Object.keys(idMap)
    }

    add(this.data.targetFcId || this.data.fcId)
    return Object.keys(idMap)
  },

  async buildCloudProfileStats(profile = {}, fcId = "") {
    const profileStats = buildProfileStats(profile)
    const publisherIds = this.shouldLoadOwnProfileData() || this.data.targetPublisherId
      ? this.getProfileStickerPublisherIds()
      : [fcId]
    const publishedStickerCount = await this.fetchPublishedStickerCount(publisherIds)

    return {
      ...profileStats,
      stickerCount: publishedStickerCount === null
        ? profileStats.stickerCount
        : publishedStickerCount
    }
  },

  refreshAvatarDisplayUrl() {
    const avatarUrl = this.normalizeText(this.data.avatarUrl)
    profileMediaService.resolveDisplayUrl(avatarUrl, displayUrl => {
      if (this.normalizeText(this.data.avatarUrl) !== avatarUrl) return
      if (this.data.avatarDisplayUrl !== displayUrl) this.setData({ avatarDisplayUrl: displayUrl })
    })
  },

  async fetchProfileByFcId(fcId) {
    return profileRelationshipService.fetchProfileByFcId(fcId)
  },

  async loadRelationshipNodes() {
    if (!this.data.isSelf) return

    const fcId = this.normalizeText(wx.getStorageSync("fc_id") || this.data.fcId)
    const nodePreviewList = await profileRelationshipService.loadRelationshipNodes(fcId, 6)
    this.setData({ nodePreviewList })
  },

  async loadTreasureShowcaseSlots() {
    const activeSubject = activeSubjectService.normalizeSubject(activeSubjectService.readActiveSubject())
    const isOwnPartnerSubject = this.shouldLoadOwnProfileData() && isPartnerActiveSubject(activeSubject)
    const partnerSubjectId = isOwnPartnerSubject
      ? this.normalizeText(
        activeSubject.entId ||
          activeSubject.storeId ||
          activeSubject.subjectId ||
          activeSubject.merchantId
      )
      : ""
    const fcId = partnerSubjectId || (this.shouldLoadOwnProfileData()
      ? (wx.getStorageSync("fc_id") || "")
      : (this.data.targetFcId || this.data.fcId))
    const profile = await this.fetchProfileByFcId(fcId)
    const expectedSubjectType = isOwnPartnerSubject
      ? this.normalizeText(activeSubject.subjectType)
      : "personal"
    let cache = {}
    try {
      if (this.shouldLoadOwnProfileData()) {
        cache = wx.getStorageSync(TREASURE_SHOWCASE_SYNC_CACHE_KEY) || {}
      }
    } catch (error) {
      // 本地同步缓存读取失败时，继续使用云端展示架。
    }
    const cachedSlots = resolveFreshTreasureShowcaseCache(
      cache,
      fcId,
      expectedSubjectType,
      Date.now()
    )
    this.setData(buildTreasureShowcaseState({
      profile,
      profileId: fcId,
      expectedSubjectType,
      cachedSlots,
      isOwnPartnerSubject,
      isSelf: this.data.isSelf
    }))
  },

  handleCardTap(e) {
    const key = String((e.currentTarget.dataset.key || "")).trim()

    if (key === "my_treasure_box") {
      if (!this.data.isSelf) {
        wx.showToast({
          title: "他的100个藏品入口预留中",
          icon: "none"
        })
        return
      }

      wx.navigateTo({
        url: "/pkg/base/treasure_box/treasure_box"
      })
      return
    }

    if (key === "my_nodes") {
      wx.showToast({
        title: "真实节点列表整理中",
        icon: "none"
      })
      return
    }

    wx.showToast({
      title: "这个模块先用占位版",
      icon: "none"
    })
  },

  playLightFeedback() {
    if (!wx.vibrateShort) return

    try {
      wx.vibrateShort({ type: "medium" })
    } catch (error) {
      wx.vibrateShort()
    }
  },

  handlePartnerPassportFlip() {
    if (!this.data.showPartnerPassportCard) return
    const patch = resolveCardFlipPatch("partner", {
      flipped: this.data.partnerPassportFlipped,
      backImageUrl: this.data.partnerPassportBackImageUrl
    })
    if (!patch) return
    this.playLightFeedback()
    this.setData(patch)
    if (this.data.isSelf) this.savePartnerPassportDisplaySide(patch.partnerPassportDisplaySide)
  },

  choosePartnerPassportBackImage() {
    if (!this.data.isSelf) return
    if (this.data.partnerPassportBackUploading) return

    const entId = this.normalizeText(this.data.partnerPassportEntId)
    if (!entId) {
      wx.showToast({ title: "企业卡暂不可用", icon: "none" })
      return
    }

    this.playLightFeedback()
    profileCardUploadService.chooseAndCrop("partner", croppedPath => {
      this.uploadPartnerPassportBackImage(croppedPath)
    })
  },

  uploadPartnerPassportBackImage(filePath) {
    if (!this.data.isSelf) return
    const safePath = this.normalizeText(filePath)
    const entId = this.normalizeText(this.data.partnerPassportEntId)
    if (!safePath || !entId) return

    profileCardUploadService.uploadBackImage({
      kind: "partner",
      subjectId: entId,
      filePath: safePath,
      setData: patch => this.setData(patch),
      saveBackImage: (fileID, cloudPath) => this.savePartnerPassportBackImage(fileID, cloudPath),
      saveDisplaySide: side => this.savePartnerPassportDisplaySide(side),
      uploadErrorLabel: "上传企业伙伴卡背面图失败："
    })
  },

  async savePartnerPassportBackImage(fileID, cloudPath) {
    if (!this.data.isSelf) return false
    const entId = this.normalizeText(this.data.partnerPassportEntId)
    if (!entId || !fileID) return false
    return profileCardCloudService.saveBackImage("partner", {
      subjectId: entId,
      fileID,
      cloudPath,
      guestId: wx.getStorageSync("guest_id")
    })
  },

  async savePartnerPassportDisplaySide(displaySide) {
    if (!this.data.isSelf) return true

    const entId = this.normalizeText(this.data.partnerPassportEntId)
    const safeSide = this.normalizeText(displaySide) === "back" ? "back" : "front"
    if (!entId) return false

    return profileCardCloudService.saveDisplaySide("partner", {
      subjectId: entId,
      displaySide: safeSide,
      guestId: wx.getStorageSync("guest_id")
    })
  },

  async loadPartnerPassportCardBackImage(entIdValue) {
    const entId = this.normalizeText(entIdValue || this.data.partnerPassportEntId)
    if (!entId || !this.data.showPartnerPassportCard) return

    const card = await profileCardCloudService.loadCard("partner", {
      subjectId: entId,
      guestId: wx.getStorageSync("guest_id")
    })
    if (card) this.setData(buildCardStatePatch("partner", card))
  },

  resetOpcPassportCardState() {
    this.setData(buildCardResetPatch("opc"))
  },

  handleOpcPassportFlip() {
    if (!this.data.showOpcPassport) return
    const patch = resolveCardFlipPatch("opc", {
      flipped: this.data.opcPassportFlipped,
      backImageUrl: this.data.opcPassportBackImageUrl
    })
    if (!patch) return
    this.playLightFeedback()
    this.setData(patch)
    if (this.data.isSelf) this.saveOpcPassportDisplaySide(patch.opcPassportDisplaySide)
  },

  chooseOpcPassportBackImage() {
    if (!this.data.isSelf) {
      wx.showToast({ title: "只能设置自己的卡片", icon: "none" })
      return
    }
    if (this.data.opcPassportBackUploading) return

    const fcId = this.normalizeText(this.data.fcId || wx.getStorageSync("fc_id"))
    if (!fcId) {
      wx.showToast({ title: "OPC 卡暂不可用", icon: "none" })
      return
    }

    this.playLightFeedback()
    profileCardUploadService.chooseAndCrop("opc", croppedPath => {
      this.uploadOpcPassportBackImage(croppedPath)
    })
  },

  uploadOpcPassportBackImage(filePath) {
    if (!this.data.isSelf) return

    const safePath = this.normalizeText(filePath)
    const fcId = this.normalizeText(this.data.fcId || wx.getStorageSync("fc_id"))
    if (!safePath || !fcId) return

    profileCardUploadService.uploadBackImage({
      kind: "opc",
      subjectId: fcId,
      filePath: safePath,
      setData: patch => this.setData(patch),
      saveBackImage: (fileID, cloudPath) => this.saveOpcPassportBackImage(fileID, cloudPath),
      uploadErrorLabel: "上传 OPC 卡背面图失败："
    })
  },

  async saveOpcPassportBackImage(fileID, cloudPath) {
    if (!this.data.isSelf) return false

    const fcId = this.normalizeText(this.data.fcId || wx.getStorageSync("fc_id"))
    if (!fcId || !fileID) return false

    return profileCardCloudService.saveBackImage("opc", {
      subjectId: fcId,
      fileID,
      cloudPath
    })
  },

  async saveOpcPassportDisplaySide(displaySide) {
    if (!this.data.isSelf || !this.data.showOpcPassport) return true

    const fcId = this.normalizeText(this.data.fcId || wx.getStorageSync("fc_id"))
    const safeSide = this.normalizeText(displaySide) === "back" ? "back" : "front"
    if (!fcId) return false

    return profileCardCloudService.saveDisplaySide("opc", {
      subjectId: fcId,
      displaySide: safeSide
    })
  },

  async loadOpcPassportCardBackImage(fcIdValue) {
    const fcId = this.normalizeText(fcIdValue || this.data.fcId || wx.getStorageSync("fc_id"))
    if (!fcId || !this.data.showOpcPassport) return

    const card = await profileCardCloudService.loadCard("opc", { subjectId: fcId })
    if (card) this.setData(buildCardStatePatch("opc", card))
  },

  handleProfileTabTap(e) {
    const key = String(e.currentTarget.dataset.key || "").trim()
    const allowedKeys = (this.data.profileTabList || []).map(item => item.key)

    if (!allowedKeys.includes(key) || key === this.data.activeProfileTab) return

    this.setData({
      activeProfileTab: key
    })
    this.scheduleProfileTabsStickyRefresh(60)
  },

  async loadPartnerGoods() {
    if (!this.shouldLoadOwnProfileData()) {
      this.setData({ partnerGoodsList: [] })
      return
    }

    const subject = activeSubjectService.normalizeSubject(activeSubjectService.readActiveSubject())
    const subjectId = normalizeText(subject && (
      subject.entId || subject.merchantId || subject.storeId || subject.subjectId
    ))
    if (!subjectId || !isPartnerActiveSubject(subject)) {
      this.setData({ partnerGoodsList: [] })
      return
    }
    const partnerGoodsList = await profilePartnerGoodsService.fetchPartnerGoods(subjectId)
    this.setData({ partnerGoodsList })
  },

  handlePartnerGoodsTap(e) {
    const goodsId = String(e.currentTarget.dataset.id || "").trim()
    if (!goodsId) return
    wx.navigateTo({
      url: `/pkgTreasure/pages/product/product?id=${goodsId}`
    })
  },

  handleFriendsTabTap(e) {
    const key = String(e.currentTarget.dataset.key || "").trim()
    const allowedKeys = ["notes", "friends", "nodes"]

    if (!allowedKeys.includes(key) || key === this.data.activeFriendsTab) return

    this.playLightFeedback()
    this.setData({
      activeFriendsTab: key
    })
  },

  async loadBubbleNotes(options = {}) {
    if (!this.data.isSelf) return
    if (this.data.isOrdinaryUser) {
      this.setData(buildBubbleNoteEmptyPatch())
      return
    }
    if (this.data.bubbleNoteLoading) return

    const loadState = resolveBubbleNoteLoadState(options, this.data.bubbleNoteOffset, 20)
    const { append, offset, limit } = loadState

    try {
      this.setData(buildBubbleNoteLoadingPatch(true))

      const result = await bubbleNoteService.listReceivedBubbleNotes({ offset, limit })
      const notes = Array.isArray(result.notes) ? result.notes : []
      this.setData(buildBubbleNoteListPatch({
        existing: this.data.bubbleNoteList,
        notes,
        append,
        offset,
        nextOffset: result.nextOffset,
        hasMore: result.hasMore,
        limit
      }))
    } catch (error) {
      console.warn("读取收到的小纸条失败：", error)
      const failurePatch = buildBubbleNoteFailurePatch(append)
      if (failurePatch) this.setData(failurePatch)
      wx.showToast({
        title: "小纸条加载失败",
        icon: "none"
      })
    } finally {
      this.setData(buildBubbleNoteLoadingPatch(false))
    }
  },

  loadMoreBubbleNotes() {
    if (!this.data.bubbleNoteHasMore || this.data.bubbleNoteLoading) return

    this.playLightFeedback()
    this.loadBubbleNotes({
      append: true
    })
  },

  copyBubbleNoteContact(e) {
    const contact = String(e.currentTarget.dataset.contact || "").trim()
    if (!contact) return

    this.playLightFeedback()
    wx.setClipboardData({
      data: contact,
      success: () => {
        wx.showToast({
          title: "联系方式已复制",
          icon: "success"
        })
      }
    })
  },

  reportBubbleNote() {
    this.playLightFeedback()
    wx.showToast({
      title: "举报功能下一步接入",
      icon: "none"
    })
  },

  async loadFollowStatus() {
    if (this.data.isSelf || !this.data.targetFcId) return

    const identity = this.getPrivateIdentity()
    if (!identity.canUseFcIdentity) {
      this.setData({ isFollowing: false })
      return
    }

    try {
      const result = await profileSocialService.getFollowStatus(this.data.targetFcId)
      this.setData({
        isFollowing: result.isFollowing === true
      })
    } catch (error) {
      console.warn("读取关注状态失败：", error)
    }
  },

  async togglePublicProfileFollow() {
    if (this.data.isSelf || this.data.followActionLoading) return
    if (this.data.previewSelfAsVisitor) {
      wx.showToast({ title: "预览模式不执行关注", icon: "none" })
      return
    }
    if (!this.ensurePrivateIdentity("登录后才能关注其他用户。")) return

    try {
      this.playLightFeedback()
      this.setData({ followActionLoading: true })
      const result = await profileSocialService.toggleFollow(this.data.targetFcId)
      const nextFollowerCount = Math.max(
        0,
        Number(this.data.followerCount || 0) + Number(result.followerDelta || 0)
      )
      this.setData({
        isFollowing: result.isFollowing === true,
        followerCount: nextFollowerCount,
        followerCountDisplay: formatCompactProfileNumber(nextFollowerCount)
      })
      wx.showToast({
        title: result.isFollowing ? "已关注" : "已取消关注",
        icon: "none"
      })
    } catch (error) {
      wx.showToast({
        title: error.message || "关注操作失败",
        icon: "none"
      })
    } finally {
      this.setData({ followActionLoading: false })
    }
  },

  openProfileNotePanel() {
    if (this.data.isSelf) return
    if (this.data.previewSelfAsVisitor) {
      wx.showToast({ title: "预览模式不发送小纸条", icon: "none" })
      return
    }
    if (!this.ensurePrivateIdentity("登录后才能发送小纸条。")) return

    this.playLightFeedback()
    this.setData({
      profileNotePanelVisible: true,
      profileNoteMessage: ""
    })
  },

  closeProfileNotePanel() {
    if (this.data.profileNoteSending) return

    this.setData({
      profileNotePanelVisible: false,
      profileNoteMessage: ""
    })
  },

  handleProfileNoteInput(e) {
    this.setData({
      profileNoteMessage: String(e.detail.value || "").slice(0, 120)
    })
  },

  async submitProfileNote() {
    if (this.data.profileNoteSending) return
    if (this.data.previewSelfAsVisitor) return

    const message = String(this.data.profileNoteMessage || "").trim()
    if (!message) {
      wx.showToast({
        title: "先写一点内容",
        icon: "none"
      })
      return
    }

    try {
      this.playLightFeedback()
      this.setData({ profileNoteSending: true })
      await profileSocialService.sendProfileNote({
        targetFcId: this.data.targetFcId,
        message
      })
      this.setData({
        profileNotePanelVisible: false,
        profileNoteMessage: ""
      })
      wx.showToast({
        title: "小纸条已送达",
        icon: "success"
      })
    } catch (error) {
      wx.showToast({
        title: error.message || "小纸条发送失败",
        icon: "none"
      })
    } finally {
      this.setData({ profileNoteSending: false })
    }
  },

  handleTreasureSlotTap(e) {
    this.playLightFeedback()
    const index = Number(e.currentTarget.dataset.index || 0)
    const locked = e.currentTarget.dataset.locked === true ||
      e.currentTarget.dataset.locked === "true"
    const item = this.data.topTreasureSlots[index] || {}
    const action = resolveTreasureSlotAction({ index, locked, item, isSelf: this.data.isSelf })
    if (action.type === "toast") wx.showToast({ title: action.title, icon: "none" })
    else wx.navigateTo({ url: action.url })
  },

  handleTreasureBoxTap() {
    this.playLightFeedback()

    const publicSubject = activeSubjectService.normalizeSubject(
      this.data.publicSubject || this.data.activeSubject
    )
    wx.navigateTo({
      url: resolveTreasureBoxUrl({ ...this.data, publicSubject })
    })
  },

  handleTreasureShelfItemTap(e) {
    const index = Number(e.currentTarget.dataset.index || 0)
    const item = this.data.treasureShelfItems[index] || {}
    this.playLightFeedback()
    const action = resolveTreasureShelfAction({ index, item, isSelf: this.data.isSelf })
    if (action.type === "toast") wx.showToast({ title: action.title, icon: "none" })
    else wx.navigateTo({ url: action.url })
  },

  handleProfileStatTap(e) {
    const stat = String((e.currentTarget.dataset.stat || "")).trim()
    if (stat !== "recommend") return

    this.playLightFeedback()

    const subject = this.resolveRecommendCenterSubject()
    const value = this.normalizeNumber(this.data.contentCollectedCount, 0)
    const query = [
      `subjectType=${encodeURIComponent(subject.subjectType || "")}`,
      `subjectId=${encodeURIComponent(subject.subjectId || "")}`,
      `value=${encodeURIComponent(String(value))}`
    ].join("&")

    wx.navigateTo({
      url: `/pkg/base/recommend_center/recommend_center?${query}`
    })
  },

  resolveRecommendCenterSubject() {
    const activeSubject = activeSubjectService.normalizeSubject(this.data.activeSubject) ||
      activeSubjectService.readActiveSubject()
    const normalizedSubject = activeSubjectService.normalizeSubject(activeSubject) || {}

    const subjectType = this.normalizeText(normalizedSubject.subjectType || "")
    const subjectId = this.normalizeText(
      normalizedSubject.subjectId ||
        normalizedSubject.entId ||
        normalizedSubject.storeId ||
        normalizedSubject.operatorFcId ||
        this.data.fcId ||
        this.data.targetFcId ||
        this.data.targetPublisherId
    )

    if (subjectId) {
      return {
        subjectType: subjectType || "personal",
        subjectId
      }
    }

    return {
      subjectType: "personal",
      subjectId: this.normalizeText(this.data.fcId || this.data.targetFcId || this.data.targetPublisherId)
    }
  },

  handleInviteTap() {
    if (!this.data.isSelf) return
    const activeSubject = activeSubjectService.normalizeSubject(this.data.activeSubject) || activeSubjectService.readActiveSubject()
    const isEntityInvite = activeSubjectService.isEntitySubject(activeSubject)
    if (!isEntityInvite && !this.ensurePrivateIdentity("创建 FC-ID 后，才能发出邀请。")) return

    this.playLightFeedback()
    wx.navigateTo({
      url: "/pkg/base/invite/invite"
    })
  },

  handleOpcIntroTap() {
    if (!this.data.isSelf) return
    if (!this.ensurePrivateIdentity("请先注册OPC")) return

    this.playLightFeedback()
    this.setData(buildOpcIntroEditorPatch(this.data.profileIntro, this.data.currentRoleLabel))
  },

  closeOpcIntroEditor() {
    if (this.data.opcIntroSaving) return

    this.setData({
      opcIntroEditorVisible: false
    })
  },

  handleOpcIntroTitleInput(e) {
    if (!this.data.isSelf) return
    this.setData(buildIntroTitleInputPatch("opc", e.detail && e.detail.value))
  },

  handleOpcIntroContentInput(e) {
    if (!this.data.isSelf) return
    this.setData(buildIntroContentInputPatch("opc", e.detail && e.detail.value))
  },

  async saveOpcIntro() {
    if (!this.data.isSelf) return
    if (this.data.opcIntroSaving) return

    const fcId = this.normalizeText(this.data.fcId || wx.getStorageSync("fc_id"))
    const submission = resolveIntroSubmission("opc", {
      title: this.data.opcIntroDraftTitle,
      content: this.data.opcIntroDraftContent,
      currentRoleLabel: this.data.currentRoleLabel
    })
    const { introTitle, introContent } = submission
    if (!fcId || fcId === "Pending") {
      wx.showToast({ title: "缺少 OPC 编号", icon: "none" })
      return
    }

    this.setData({ opcIntroSaving: true })
    try {
      const res = await db.collection(USER_PROFILES_COLLECTION)
        .where({ fc_id: fcId })
        .update({
          data: buildOpcIntroUpdateData(submission, db.serverDate())
        })

      if (!res || !res.stats || !res.stats.updated) {
        wx.showToast({
          title: "保存失败",
          icon: "none"
        })
        return
      }

      try {
        wx.setStorageSync("fc_profile_intro", introContent)
      } catch (error) {
        // 本地缓存失败不影响云端简介。
      }

      this.setData(buildIntroSavedPatch("opc", submission))
      this.writeProfileSnapshot()
      wx.showToast({ title: "已保存", icon: "success" })
    } catch (error) {
      console.error("保存 OPC 简介失败：", error)
      wx.showToast({ title: "保存失败", icon: "none" })
    } finally {
      this.setData({ opcIntroSaving: false })
    }
  },

  handlePartnerIntroTap() {
    if (!this.data.isPartnerSubject) return

    this.playLightFeedback()
    if (!this.data.isSelf) {
      this.setData({
        partnerIntroReaderVisible: true
      })
      return
    }

    this.setData(buildPartnerIntroEditorPatch(this.data.partnerIntroTitle, this.data.partnerIntro))
  },

  closePartnerIntroEditor() {
    this.setData({
      partnerIntroEditorVisible: false
    })
  },

  closePartnerIntroReader() {
    this.setData({
      partnerIntroReaderVisible: false
    })
  },

  handlePartnerIntroTitleInput(e) {
    if (!this.data.isSelf) return
    this.setData(buildIntroTitleInputPatch("partner", e.detail && e.detail.value))
  },

  handlePartnerIntroContentInput(e) {
    if (!this.data.isSelf) return
    this.setData(buildIntroContentInputPatch("partner", e.detail && e.detail.value))
  },

  async savePartnerIntro() {
    if (!this.data.isSelf) return
    if (this.data.partnerIntroSaving) return
    const entId = this.normalizeText(this.data.partnerPassportEntId || this.data.fcId)
    const submission = resolveIntroSubmission("partner", {
      title: this.data.partnerIntroDraftTitle,
      content: this.data.partnerIntroDraftContent
    })
    const { introTitle, introContent } = submission
    if (!entId) {
      wx.showToast({ title: "缺少企业主体编号", icon: "none" })
      return
    }

    this.setData({ partnerIntroSaving: true })
    try {
      const response = await wx.cloud.callFunction({
        name: MERCHANT_ENTITY_SERVICE,
        data: {
          action: "updatePartnerIntro",
          entId,
          introTitle,
          introContent,
          guestId: this.normalizeText(wx.getStorageSync("guest_id"))
        }
      })
      const result = response && response.result
      if (!result || !result.ok) {
        wx.showToast({
          title: (result && result.message) || "保存失败",
          icon: "none"
        })
        return
      }

      this.setData(buildIntroSavedPatch("partner", submission))
      wx.showToast({ title: "已保存", icon: "success" })
    } catch (error) {
      console.error("保存企业简介失败：", error)
      wx.showToast({ title: "保存失败", icon: "none" })
    } finally {
      this.setData({ partnerIntroSaving: false })
    }
  },

  async openProfileSticker(e) {
    const index = Number(e.currentTarget.dataset.index)
    const sticker = this.data.stickerPreviewList[index]
    if (!sticker) return

    this.playLightFeedback()
    this.setData({
      selectedProfileSticker: sticker
    })

    if (this.data.previewSelfAsVisitor || !sticker.id) return
    const viewCount = await profileStickerService.touchStickerView(sticker.id, sticker.viewCount)
    if (viewCount === null) return
    const patch = buildStickerViewPatch({
      list: this.data.stickerPreviewList,
      index,
      stickerId: sticker.id,
      viewCount,
      selected: this.data.selectedProfileSticker
    })
    if (patch) this.setData(patch)
  },

  closeProfileSticker() {
    if (this.data.selectedProfileStickerDeleting) return

    this.setData({
      selectedProfileSticker: null
    })
  },

  async deleteSelectedProfileSticker() {
    if (!this.data.isSelf || this.data.selectedProfileStickerDeleting) return

    const sticker = this.data.selectedProfileSticker || {}
    const stickerId = this.normalizeText(sticker.id)
    if (!stickerId) {
      wx.showToast({
        title: "这张贴纸暂不能删除",
        icon: "none"
      })
      return
    }

    const modalRes = await new Promise(resolve => {
      wx.showModal({
        title: "删除贴纸",
        content: "确定永久删除这张贴纸吗？删除后无法恢复。",
        confirmText: "删除",
        confirmColor: "#C8161D",
        cancelText: "取消",
        success: resolve,
        fail: () => resolve({ confirm: false })
      })
    })

    if (!modalRes.confirm) return

    this.playLightFeedback()
    wx.showLoading({ title: "删除中...", mask: true })
    this.setData({ selectedProfileStickerDeleting: true })
    try {
      const deleted = await profileStickerService.deleteSticker(stickerId)
      if (!deleted) {
        wx.showToast({ title: "删除失败，请稍后再试", icon: "none" })
        return
      }
      this.setData(buildStickerDeletePatch({
        list: this.data.stickerPreviewList,
        stickerId,
        stickerCount: this.data.stickerCount
      }))
      wx.showToast({
        title: "已删除",
        icon: "success"
      })
    } finally {
      wx.hideLoading()
      this.setData({ selectedProfileStickerDeleting: false })
    }
  },

  handleAvatarTap() {
    if (!this.data.isSelf) return
    if (this.data.isPartnerSubject) {
      wx.navigateTo({
        url: "/pkgBase/pages/merchant_profile/merchant_profile"
      })
      return
    }
    if (!this.ensurePrivateIdentity("请先注册OPC")) return

    wx.navigateTo({
      url: "/pkg/base/avatar_select/avatar_select"
    })
  },

  handleNodeTap(e) {
    const targetFcId = String((e.currentTarget.dataset.fcId || "")).trim()
    if (!targetFcId) return

    wx.navigateTo({
      url: `/pkg/base/hunter_center/hunter_center?targetFcId=${targetFcId}`
    })
  },

  handleAddFriendTap(e) {
    const targetFcId = String((e.currentTarget.dataset.fcId || "")).trim()
    if (!targetFcId) return

    this.playLightFeedback()
    wx.showToast({
      title: "好友申请功能下一步接入",
      icon: "none"
    })
  },

  handleGuestActionTap(e) {
    const key = String((e.currentTarget.dataset.key || "")).trim()
    if (key === "follow") {
      this.togglePublicProfileFollow()
      return
    }
    if (key === "message") {
      this.openProfileNotePanel()
    }
  }
})
