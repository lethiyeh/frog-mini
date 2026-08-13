const { normalizeText } = require("./profile-card-model")

const CARD_CLOUD_CONFIGS = {
  partner: {
    serviceName: "merchant_entity_service",
    idKey: "entId",
    actions: {
      saveBack: "updatePartnerCardBack",
      saveSide: "updatePartnerCardDisplaySide",
      load: "getPartnerCard"
    },
    labels: { saveBack: "企业伙伴卡背面图", saveSide: "企业伙伴卡默认展示面", load: "企业伙伴卡背面图" }
  },
  opc: {
    serviceName: "upgradeGuestToFcId",
    idKey: "fcId",
    actions: {
      saveBack: "updateOpcCardBack",
      saveSide: "updateOpcCardDisplaySide",
      load: "getOpcCard"
    },
    labels: { saveBack: "OPC 卡背面图", saveSide: "OPC 卡默认展示面", load: "OPC 卡背面图" }
  }
}

function getCloudConfig(kind) {
  const config = CARD_CLOUD_CONFIGS[kind]
  if (!config) throw new Error(`unknown profile card cloud kind: ${kind}`)
  return config
}

function buildCardCloudRequest(kind, operation, values = {}) {
  const config = getCloudConfig(kind)
  const subjectId = normalizeText(values.subjectId)
  const data = {
    action: config.actions[operation],
    [config.idKey]: subjectId
  }
  if (kind === "partner") data.guestId = normalizeText(values.guestId)
  if (operation === "saveBack") {
    data.backImageFileId = normalizeText(values.fileID)
    data.backImageCloudPath = normalizeText(values.cloudPath)
  }
  if (operation === "saveSide") {
    data.displaySide = normalizeText(values.displaySide) === "back" ? "back" : "front"
  }
  return { name: config.serviceName, data }
}

function createProfileCardCloudService(options = {}) {
  const wxApi = options.wxApi
  const logger = options.logger || console

  async function saveBackImage(kind, values = {}) {
    if (!normalizeText(values.subjectId) || !normalizeText(values.fileID)) return false
    const config = getCloudConfig(kind)
    try {
      const response = await wxApi.cloud.callFunction(buildCardCloudRequest(kind, "saveBack", values))
      const result = response && response.result
      if (result && result.ok) return true
      wxApi.showToast({ title: (result && result.message) || "保存失败", icon: "none" })
      return false
    } catch (error) {
      logger.error(`保存${config.labels.saveBack}失败：`, error)
      wxApi.showToast({ title: "保存失败", icon: "none" })
      return false
    }
  }

  async function saveDisplaySide(kind, values = {}) {
    if (!normalizeText(values.subjectId)) return false
    const config = getCloudConfig(kind)
    try {
      const response = await wxApi.cloud.callFunction(buildCardCloudRequest(kind, "saveSide", values))
      return !!(response && response.result && response.result.ok)
    } catch (error) {
      logger.warn(`保存${config.labels.saveSide}失败：`, error)
      return false
    }
  }

  async function loadCard(kind, values = {}) {
    if (!normalizeText(values.subjectId)) return null
    const config = getCloudConfig(kind)
    try {
      const response = await wxApi.cloud.callFunction(buildCardCloudRequest(kind, "load", values))
      const result = response && response.result
      return result && result.ok && result.card ? result.card : null
    } catch (error) {
      logger.warn(`读取${config.labels.load}失败：`, error)
      return null
    }
  }

  return { saveBackImage, saveDisplaySide, loadCard }
}

module.exports = {
  CARD_CLOUD_CONFIGS,
  getCloudConfig,
  buildCardCloudRequest,
  createProfileCardCloudService
}
