const CARD_CONFIGS = {
  partner: {
    prefix: "partnerPassport",
    cloudFolder: "partner_cards",
    crop: {
      title: "裁剪卡片背面",
      desc: "建议使用银行卡比例",
      cropWidth: 159,
      cropHeight: 100,
      exportWidth: 1200,
      exportHeight: 755
    }
  },
  opc: {
    prefix: "opcPassport",
    cloudFolder: "opc_cards",
    crop: {
      title: "裁剪卡片背面",
      desc: "建议尺寸 2:1",
      cropWidth: 2,
      cropHeight: 1,
      exportWidth: 1200,
      exportHeight: 600
    }
  }
}

function normalizeText(value) {
  return String(value || "").trim()
}

function getCardConfig(kind) {
  const config = CARD_CONFIGS[kind]
  if (!config) throw new Error(`unknown profile card kind: ${kind}`)
  return config
}

function buildCardCropPayload(kind, sourcePath) {
  const config = getCardConfig(kind)
  return { sourcePath: normalizeText(sourcePath), ...config.crop }
}

function buildCardCloudPath(kind, subjectId, filePath, nowMs, randomValue) {
  const config = getCardConfig(kind)
  const safeSubjectId = normalizeText(subjectId)
  const safeFilePath = normalizeText(filePath)
  if (!safeSubjectId || !safeFilePath) return ""
  const suffix = (safeFilePath.split(".").pop() || "jpg").toLowerCase()
  return `${config.cloudFolder}/${safeSubjectId}/back/${Number(nowMs)}-${Math.floor(Number(randomValue) * 10000)}.${suffix}`
}

function resolveCardRecord(card = {}) {
  const backImageUrl = normalizeText(card.back_image_file_id || card.backImageFileId)
  const displaySide = backImageUrl && normalizeText(card.display_side || card.displaySide) === "back"
    ? "back"
    : "front"
  return { backImageUrl, displaySide, flipped: displaySide === "back" }
}

function buildCardStatePatch(kind, card = {}) {
  const { prefix } = getCardConfig(kind)
  const state = resolveCardRecord(card)
  return {
    [`${prefix}BackImageUrl`]: state.backImageUrl,
    [`${prefix}Flipped`]: state.flipped,
    [`${prefix}DisplaySide`]: state.displaySide
  }
}

function buildCardResetPatch(kind) {
  const { prefix } = getCardConfig(kind)
  return {
    [`${prefix}Flipped`]: false,
    [`${prefix}DisplaySide`]: "front",
    [`${prefix}BackImageUrl`]: "",
    [`${prefix}BackUploading`]: false
  }
}

function resolveCardFlipPatch(kind, currentState = {}) {
  const { prefix } = getCardConfig(kind)
  const nextSide = currentState.flipped === true ? "front" : "back"
  if (nextSide === "back" && !normalizeText(currentState.backImageUrl)) return null
  return {
    [`${prefix}Flipped`]: nextSide === "back",
    [`${prefix}DisplaySide`]: nextSide
  }
}

module.exports = {
  CARD_CONFIGS,
  normalizeText,
  getCardConfig,
  buildCardCropPayload,
  buildCardCloudPath,
  resolveCardRecord,
  buildCardStatePatch,
  buildCardResetPatch,
  resolveCardFlipPatch
}
