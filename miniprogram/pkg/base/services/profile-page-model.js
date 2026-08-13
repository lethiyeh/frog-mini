function normalizeText(value) {
  return String(value || "").trim()
}

function decodeQueryText(value) {
  const text = normalizeText(value)
  if (!text) return ""
  try {
    return decodeURIComponent(text.replace(/\+/g, "%20")).trim()
  } catch (error) {
    return text
  }
}

function buildCustomNavigationPatch(windowInfo = {}, menuRect = null) {
  const statusBarHeight = Number(windowInfo.statusBarHeight) || 44
  const windowWidth = Number(windowInfo.windowWidth) || 375
  const navMenuTop = menuRect && menuRect.top ? Number(menuRect.top) : statusBarHeight + 8
  const navMenuHeight = menuRect && menuRect.height ? Number(menuRect.height) : 32
  const navMenuWidth = menuRect && menuRect.width ? Number(menuRect.width) : 87
  const navMenuLeft = menuRect && menuRect.right
    ? Math.max(8, windowWidth - Number(menuRect.right))
    : 8
  return {
    navBarHeight: menuRect && menuRect.bottom ? Number(menuRect.bottom) + 8 : navMenuTop + navMenuHeight + 8,
    navMenuTop,
    navMenuHeight,
    navMenuWidth,
    navMenuLeft,
    navActionCapsuleWidth: Math.round(navMenuWidth + navMenuHeight)
  }
}

function buildNavigationTheme(options = {}) {
  const backgroundColor = normalizeText(options.backgroundColor).toUpperCase()
  const darkTheme = !!options.isPartnerSubject || !!normalizeText(options.backgroundImageUrl) || backgroundColor === "#003C24"
  return {
    frontColor: darkTheme ? "#ffffff" : "#000000",
    backgroundColor: darkTheme ? "#003C24" : (backgroundColor || "#EAF8E2"),
    animation: { duration: 0, timingFunc: "linear" }
  }
}

function resolveProfileLoadState(options = {}, identity = {}) {
  const scene = normalizeText(options.scene)
  const openBackground = normalizeText(options.openBackground) === "1"
  const openMenu = normalizeText(options.openMenu) === "1"
  const identityTransitioning = normalizeText(options.identityTransitioning) === "1"
  const previewSelfAsVisitor = normalizeText(options.previewSelfAsVisitor || options.previewPublic) === "1"
  const currentFcId = identity.canUseFcIdentity ? normalizeText(identity.fcId) : ""
  const targetFcId = normalizeText(options.targetFcId || options.fcId)
  const targetPublisherId = normalizeText(options.targetPublisherId || options.publisherId)
  const targetPublisherIdType = normalizeText(options.targetPublisherIdType || options.publisherIdType)
  const targetNickname = decodeQueryText(
    options.targetNickname || options.publisherNickname || options.nickname
  ).slice(0, 24)
  const rawIsSelf = scene === "self" ||
    (!targetFcId && !targetPublisherId) ||
    (!!currentFcId && targetFcId === currentFcId)
  const isSelf = previewSelfAsVisitor ? false : rawIsSelf
  return {
    openBackground,
    identityTransitioning,
    shouldGuidePrivateIdentity: (isSelf || previewSelfAsVisitor || rawIsSelf) && !identity.canViewSelfProfile,
    patch: {
      isSelf,
      identityTransitioning,
      profileMenuOpen: isSelf && openMenu,
      previewSelfAsVisitor,
      isOrdinaryUser: isSelf ? identity.ordinaryUser : false,
      showOpcPassport: isSelf ? (!identity.ordinaryUser && !identity.partnerSubject) : false,
      targetFcId: isSelf ? "" : targetFcId,
      targetPublisherId: isSelf ? "" : targetPublisherId,
      targetPublisherIdType: isSelf ? "" : targetPublisherIdType,
      targetNickname: isSelf ? "" : targetNickname,
      activeSubjectReady: previewSelfAsVisitor || !isSelf || identity.ordinaryUser || identity.partnerSubject
    }
  }
}

function normalizeNumber(value, fallback = 0) {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

function buildProfileSnapshot(data = {}, identity = {}, nowMs = Date.now()) {
  const fcId = normalizeText(identity.fcId || data.fcId)
  if (!fcId || fcId === "Pending") return null
  const textFields = [
    "nickname", "joinDate", "profileIntro", "profileBannerColor", "profileRegion",
    "profileJobTag", "profileSchool", "profileGender", "profileRole", "profileBirthday",
    "avatarType", "avatarLetter", "avatarColor", "avatarUrl"
  ]
  const snapshot = {
    fcId,
    guestId: normalizeText(identity.guestId),
    updatedAt: Number(nowMs)
  }
  textFields.forEach(field => { snapshot[field] = normalizeText(data[field]) })
  ;["trustValue", "stickerCount", "contentCollectedCount", "followingCount", "followerCount"]
    .forEach(field => { snapshot[field] = normalizeNumber(data[field], 0) })
  return snapshot
}

function resolveInitialProfileCache(cache, currentFcId, currentGuestId) {
  if (!cache || typeof cache !== "object") return {}
  const fcId = normalizeText(currentFcId)
  const guestId = normalizeText(currentGuestId)
  if (fcId) return normalizeText(cache.fcId) === fcId ? cache : {}
  if (guestId) return normalizeText(cache.guestId) === guestId ? cache : {}
  return {}
}

module.exports = {
  normalizeText,
  decodeQueryText,
  buildCustomNavigationPatch,
  buildNavigationTheme,
  resolveProfileLoadState,
  buildProfileSnapshot,
  resolveInitialProfileCache
}
