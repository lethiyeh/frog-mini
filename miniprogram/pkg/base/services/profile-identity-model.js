function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeShortText(value, maxLength = 24) {
  return normalizeText(value).slice(0, maxLength)
}

function isPartnerSubject(subject) {
  return !!subject && (subject.subjectType === "entity" || subject.subjectType === "store")
}

function resolveIdentitySwitchState(options = {}) {
  const subject = options.subject || null
  const partnerStatus = normalizeText(options.partnerStatus)
  if (isPartnerSubject(subject)) {
    return getPartnerTopButtonState(partnerStatus, subject)
  }
  return options.canSwitchToEntity
    ? getPartnerTopButtonState(partnerStatus || "pending", null)
    : getPartnerTopButtonState("", null)
}

function buildIdentitySwitchPatch(state = {}) {
  return {
    identitySwitchLabel: state.label || "",
    showIdentitySwitch: state.visible === true,
    partnerTopButtonAction: state.action || "",
    partnerQualificationStatus: state.status || ""
  }
}

function buildEntitySwitchAvailabilityPatch(options = {}) {
  const mode = options.mode || "empty"
  if (mode === "empty") {
    return {
      ...buildIdentitySwitchPatch(),
      partnerQualificationStatusText: ""
    }
  }
  const state = options.state || {}
  return {
    ...buildIdentitySwitchPatch({
      label: state.label || "切换到企业版",
      visible: mode === "entity" ? true : state.visible === true,
      action: state.action || "",
      status: normalizeText(options.status || state.status)
    }),
    partnerQualificationStatusText: ""
  }
}

function buildActiveSubjectViewPatch(options = {}) {
  const activeSubject = options.activeSubject || null
  const nickname = normalizeShortText(options.nickname || "普通用户", 24) || "普通用户"
  const isOrdinaryUser = options.isOrdinaryUser === true
  const partnerSubject = isPartnerSubject(activeSubject)
  const identitySwitchState = options.identitySwitchState || {}
  const existingSwitch = options.existingSwitch || {}
  const keepExistingSwitch = isOrdinaryUser && !partnerSubject &&
    existingSwitch.visible === true && identitySwitchState.visible !== true
  const switchPatch = keepExistingSwitch
    ? buildIdentitySwitchPatch({
      label: existingSwitch.label || "切换到企业版",
      visible: true,
      action: existingSwitch.action || "switchToPartner",
      status: existingSwitch.status || identitySwitchState.status || "pending"
    })
    : buildIdentitySwitchPatch(identitySwitchState)
  const ordinaryPersonal = isOrdinaryUser && !partnerSubject
  const partnerPatch = buildPartnerViewState(
    activeSubject || {},
    identitySwitchState.status,
    options.autoApproveLegacy !== false
  )
  const patch = {
    activeSubject,
    activeSubjectReady: true,
    subjectOptions: Array.isArray(options.subjectOptions) ? options.subjectOptions : [],
    currentRoleLabel: ordinaryPersonal
      ? "普通用户"
      : resolveCurrentRoleLabel(activeSubject, !!options.hasFcId),
    currentSubjectDisplayName: ordinaryPersonal
      ? nickname
      : resolveCurrentSubjectDisplayName(activeSubject, nickname),
    ...(ordinaryPersonal ? {} : switchPatch),
    showOpcPassport: !partnerSubject && !isOrdinaryUser,
    profileTabList: getProfileTabListForSubject(activeSubject),
    activeProfileTab: getNextProfileTabForSubject(
      activeSubject,
      options.previousActiveSubject,
      options.previousActiveProfileTab
    ),
    ...partnerPatch,
    ...(ordinaryPersonal ? switchPatch : {})
  }
  if (ordinaryPersonal) patch.partnerQualificationStatusText = ""
  return patch
}

function resolveSelfProfileIdentity(options = {}) {
  const activeSubject = options.activeSubject || null
  const fcId = normalizeText(options.fcId)
  const guestId = normalizeText(options.guestId)
  const guestName = normalizeShortText(options.guestName || "普通用户", 24) || "普通用户"
  const guestSubject = options.guestSubject || null

  if (isPartnerSubject(activeSubject)) {
    return { mode: "partner", activeSubject, fcId, guestId, guestName, shouldPersistGuestSubject: false }
  }
  if (guestId && !fcId) {
    return {
      mode: "ordinary",
      activeSubject: guestSubject,
      fcId,
      guestId,
      guestName,
      shouldPersistGuestSubject: !!guestSubject
    }
  }
  if (activeSubject && activeSubject.subjectType === "guest") {
    return {
      mode: "ordinary",
      activeSubject,
      fcId,
      guestId: normalizeText(activeSubject.guestId || activeSubject.subjectId || guestId),
      guestName: normalizeShortText(activeSubject.subjectName || guestName, 24),
      shouldPersistGuestSubject: false
    }
  }
  if (fcId) {
    return { mode: "fc", activeSubject, fcId, guestId, guestName, shouldPersistGuestSubject: false }
  }
  if (guestId) {
    return {
      mode: "ordinary",
      activeSubject: guestSubject,
      fcId,
      guestId,
      guestName,
      shouldPersistGuestSubject: !!guestSubject
    }
  }
  return {
    mode: "visitor",
    activeSubject: null,
    fcId,
    guestId,
    guestName,
    shouldPersistGuestSubject: false
  }
}

function resolveOrdinaryActiveSubject(options = {}) {
  const storedActiveSubject = options.storedActiveSubject || null
  const guestSubject = options.guestSubject || null
  const forceGuest = !options.hasStoredFcId && options.hasStoredGuestId && !isPartnerSubject(storedActiveSubject)
  const activeSubject = forceGuest ? guestSubject : (storedActiveSubject || guestSubject)
  return {
    activeSubject,
    shouldPersistGuestSubject: activeSubject === guestSubject,
    subjectOptions: isPartnerSubject(activeSubject) ? [activeSubject, guestSubject] : [activeSubject]
  }
}

function resolveFcSubjectCandidate(options = {}) {
  const storedActiveSubject = options.storedActiveSubject || null
  const fcId = normalizeText(options.fcId).toUpperCase()
  const storedSubjectId = storedActiveSubject && storedActiveSubject.subjectType === "personal"
    ? normalizeText(storedActiveSubject.subjectId || storedActiveSubject.operatorFcId).toUpperCase()
    : ""
  const personalStoredSubject = storedSubjectId && storedSubjectId === fcId ? storedActiveSubject : null
  return personalStoredSubject || options.cloudSubject || storedActiveSubject || null
}

function resolvePersonalSubjectFallback(subjectOptions = [], fallbackSubject = null) {
  const options = Array.isArray(subjectOptions) ? subjectOptions : []
  return options.find(item => item && item.subjectType === "personal") || fallbackSubject
}

function resolveIdentitySwitchIntent(options = {}) {
  if (isPartnerSubject(options.currentSubject)) return "switchPersonal"
  const buttonAction = normalizeText(options.buttonAction)
  if (buttonAction === "openPartnerApply") return "openPartnerApply"
  if (buttonAction === "switchToPartner") return "verifyPartner"
  return buttonAction ? "ignore" : "openPartnerLogin"
}

function resolveVerifiedPartnerSwitchIntent(options = {}) {
  return options.entityAvailable === true && options.entityVerified === true
    ? "switchPartner"
    : "openPartnerLogin"
}

function isEntitySubjectOwnedByIdentity(subject, identity = {}) {
  if (!subject || !["store", "entity"].includes(subject.subjectType)) return false
  const currentFcId = normalizeText(identity.fcId).toUpperCase()
  const currentGuestId = normalizeText(identity.guestId).toUpperCase()
  const currentAccountKey = normalizeText(identity.accountKey)
  const subjectGuestIds = [subject.operatorGuestId, subject.guestId]
    .map(item => normalizeText(item).toUpperCase()).filter(Boolean)
  if (subjectGuestIds.length) return !!currentGuestId && subjectGuestIds.includes(currentGuestId)
  if (currentAccountKey && normalizeText(subject.subjectAccountKey || subject.accountKey) === currentAccountKey) return true
  return !!currentFcId && [subject.operatorFcId, subject.ownerFcId]
    .some(item => normalizeText(item).toUpperCase() === currentFcId)
}

module.exports = {
  normalizeText,
  normalizeShortText,
  isPartnerSubject,
  resolveIdentitySwitchState,
  buildIdentitySwitchPatch,
  buildEntitySwitchAvailabilityPatch,
  buildActiveSubjectViewPatch,
  resolveSelfProfileIdentity,
  resolveOrdinaryActiveSubject,
  resolveFcSubjectCandidate,
  resolvePersonalSubjectFallback,
  resolveIdentitySwitchIntent,
  resolveVerifiedPartnerSwitchIntent,
  isEntitySubjectOwnedByIdentity
}
const {
  getPartnerTopButtonState,
  buildPartnerViewState,
  resolveCurrentRoleLabel,
  resolveCurrentSubjectDisplayName,
  getProfileTabListForSubject,
  getNextProfileTabForSubject
} = require("./profile-view-model")
