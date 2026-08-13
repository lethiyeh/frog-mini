const {
  DEFAULT_PROFILE_INTRO,
  DEFAULT_OPC_INTRO_TITLE,
  DEFAULT_PERSONAL_INTRO_TITLE,
  DEFAULT_PARTNER_INTRO_TITLE,
  DEFAULT_PARTNER_INTRO,
  OPC_INTRO_TITLE_MAX_LENGTH,
  OPC_INTRO_CONTENT_MAX_LENGTH,
  PARTNER_INTRO_TITLE_MAX_LENGTH,
  PARTNER_INTRO_CONTENT_MAX_LENGTH,
  buildOpcIntroSummary,
  buildPartnerIntroSummary
} = require("./profile-view-model")

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeInlineText(value) {
  return String(value || "").replace(/\s+/g, " ").trim()
}

function getLimits(kind) {
  return kind === "partner"
    ? { title: PARTNER_INTRO_TITLE_MAX_LENGTH, content: PARTNER_INTRO_CONTENT_MAX_LENGTH }
    : { title: OPC_INTRO_TITLE_MAX_LENGTH, content: OPC_INTRO_CONTENT_MAX_LENGTH }
}

function getDefaultTitle(kind, currentRoleLabel = "") {
  if (kind === "partner") return DEFAULT_PARTNER_INTRO_TITLE
  return normalizeText(currentRoleLabel) === "OPC" ? DEFAULT_OPC_INTRO_TITLE : DEFAULT_PERSONAL_INTRO_TITLE
}

function resolveIntroSubmission(kind, values = {}) {
  const limits = getLimits(kind)
  return {
    introTitle: (normalizeInlineText(values.title) || getDefaultTitle(kind, values.currentRoleLabel)).slice(0, limits.title),
    introContent: normalizeText(values.content).slice(0, limits.content)
  }
}

function buildOpcIntroEditorPatch(profileIntro, currentRoleLabel) {
  const intro = normalizeText(profileIntro).slice(0, OPC_INTRO_CONTENT_MAX_LENGTH)
  const content = intro && intro !== DEFAULT_PROFILE_INTRO ? intro : ""
  return {
    opcIntroEditorVisible: true,
    opcIntroDraftTitle: getDefaultTitle("opc", currentRoleLabel),
    opcIntroDraftContent: content,
    opcIntroDraftContentLength: content.length
  }
}

function buildPartnerIntroEditorPatch(title, content) {
  const introContent = normalizeText(content)
  return {
    partnerIntroEditorVisible: true,
    partnerIntroDraftTitle: normalizeInlineText(title) || DEFAULT_PARTNER_INTRO_TITLE,
    partnerIntroDraftContent: introContent,
    partnerIntroDraftContentLength: introContent.length
  }
}

function buildIntroTitleInputPatch(kind, value) {
  const title = normalizeInlineText(value).slice(0, getLimits(kind).title)
  return { [`${kind === "partner" ? "partner" : "opc"}IntroDraftTitle`]: title }
}

function buildIntroContentInputPatch(kind, value) {
  const prefix = kind === "partner" ? "partner" : "opc"
  const content = normalizeText(value).slice(0, getLimits(kind).content)
  return {
    [`${prefix}IntroDraftContent`]: content,
    [`${prefix}IntroDraftContentLength`]: content.length
  }
}

function buildIntroSavedPatch(kind, submission = {}) {
  const introTitle = normalizeInlineText(submission.introTitle)
  const introContent = normalizeText(submission.introContent)
  if (kind === "partner") {
    return {
      partnerIntroTitle: introTitle || DEFAULT_PARTNER_INTRO_TITLE,
      partnerIntro: introContent,
      partnerIntroSummary: buildPartnerIntroSummary(introContent),
      partnerIntroContent: introContent || DEFAULT_PARTNER_INTRO,
      partnerIntroEditorVisible: false
    }
  }
  return {
    profileIntro: introContent || DEFAULT_PROFILE_INTRO,
    opcIntroSummary: buildOpcIntroSummary(introContent),
    opcIntroEditorVisible: false
  }
}

function buildOpcIntroUpdateData(submission = {}, updatedAt) {
  return {
    opc_intro_title: normalizeInlineText(submission.introTitle),
    opc_intro: normalizeText(submission.introContent),
    profile_intro: normalizeText(submission.introContent),
    updated_at: updatedAt
  }
}

module.exports = {
  normalizeText,
  normalizeInlineText,
  getLimits,
  getDefaultTitle,
  resolveIntroSubmission,
  buildOpcIntroEditorPatch,
  buildPartnerIntroEditorPatch,
  buildIntroTitleInputPatch,
  buildIntroContentInputPatch,
  buildIntroSavedPatch,
  buildOpcIntroUpdateData
}
