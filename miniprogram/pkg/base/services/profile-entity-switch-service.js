const { getPartnerQualificationStatusFromRecord } = require("./profile-view-model")

function normalizeText(value) {
  return String(value || "").trim()
}

function getEntityGuestId(record = {}) {
  return normalizeText(record.guestId || record.guest_id || record.operatorGuestId ||
    record.operator_guest_id || record.createdByGuestId || record.created_by_guest_id).toUpperCase()
}

function getFcIdVariants(value) {
  const raw = normalizeText(value).toUpperCase()
  if (!raw) return []
  const values = new Set([raw])
  const compact = raw.replace(/[^A-Z0-9]/g, "")
  if (/^FC\d+$/.test(compact)) {
    const numberText = compact.slice(2)
    values.add(`FC-${numberText}`)
    values.add(`FC-${numberText.padStart(6, "0")}`)
    values.add(`FC${numberText}`)
    values.add(`FC${numberText.padStart(6, "0")}`)
  }
  return Array.from(values)
}

function entityBelongsToIdentity(record = {}, identity = {}) {
  const guestId = normalizeText(identity.guestId).toUpperCase()
  const fcId = normalizeText(identity.fcId).toUpperCase()
  const entityGuestId = getEntityGuestId(record)
  if (entityGuestId) return !!guestId && entityGuestId === guestId
  if (guestId) return false
  const entityFcIds = [record.fcId, record.fc_id, record.operatorFcId, record.operator_fc_id,
    record.ownerFcId, record.owner_fc_id, record.created_by_fc_id]
    .map(item => normalizeText(item).toUpperCase()).filter(Boolean)
  return !!fcId && entityFcIds.includes(fcId)
}

function mapEntityRecord(item = {}) {
  return {
    entId: normalizeText(item.ent_id || item.entId),
    enterpriseName: normalizeText(item.enterprise_name || item.enterpriseName),
    unifiedSocialCreditCode: normalizeText(item.unified_social_credit_code || item.unifiedSocialCreditCode),
    role: normalizeText(item.role),
    status: normalizeText(item.status) || "active",
    partnerQualificationStatus: getPartnerQualificationStatusFromRecord(item),
    qualificationApprovedAt: item.qualification_approved_at || item.qualificationApprovedAt || "",
    createdAt: item.created_at || item.createdAt || "",
    updatedAt: item.updated_at || item.updatedAt || "",
    operatorOpenid: normalizeText(item.operator_openid || item.operatorOpenid),
    fcId: normalizeText(item.fc_id || item.fcId),
    guestId: normalizeText(item.guest_id || item.guestId || item.operator_guest_id || item.operatorGuestId),
    operatorGuestId: normalizeText(item.operator_guest_id || item.operatorGuestId || item.guest_id || item.guestId),
    createdByGuestId: normalizeText(item.created_by_guest_id || item.createdByGuestId)
  }
}

function createProfileEntitySwitchService(options = {}) {
  const wxApi = options.wxApi
  const db = options.db
  const activeSubjectService = options.activeSubjectService
  const logger = options.logger || console
  const entityCollection = options.entityCollection || "fc_merchant_entities"
  const merchantCollection = options.merchantCollection || "fc_merchants"
  const operatorCollection = options.operatorCollection || "fc_entity_operators"
  const serviceName = options.serviceName || "merchant_entity_service"
  const getCurrentFcId = options.getCurrentFcId || (() => "")
  const getCurrentGuestId = options.getCurrentGuestId || (() => "")

  function getIdentity() {
    const fcId = normalizeText(getCurrentFcId()).toUpperCase()
    return { fcId, guestId: fcId ? "" : normalizeText(getCurrentGuestId()).toUpperCase() }
  }

  function belongs(record) {
    return entityBelongsToIdentity(record, getIdentity())
  }

  async function readEntity(entId) {
    const id = normalizeText(entId)
    if (!id) return null
    try {
      const result = await db.collection(entityCollection).doc(id).get()
      if (result && result.data) return result.data
    } catch (error) {
      // Historical records may use a document id different from ent_id.
    }
    try {
      const result = await db.collection(entityCollection).where({ ent_id: id }).limit(1).get()
      return (Array.isArray(result.data) ? result.data : [])[0] || null
    } catch (error) {
      logger.warn("按 ENT-ID 兜底读取经营主体失败：", id, error)
      return null
    }
  }

  async function readStore(entId) {
    const id = normalizeText(entId)
    if (!id) return null
    const fields = ["ent_id", "merchant_entity_id", "entity_id", "company_id", "merchant_id", "store_id"]
    for (let index = 0; index < fields.length; index += 1) {
      try {
        const result = await db.collection(merchantCollection).where({ [fields[index]]: id }).limit(1).get()
        const list = Array.isArray(result.data) ? result.data : []
        if (list.length) return list[0]
      } catch (error) {
        // Continue through compatible historical fields.
      }
    }
    return null
  }

  async function listByGuestId() {
    const guestId = normalizeText(getCurrentGuestId())
    if (!guestId) return []
    try {
      const _ = db.command
      const guestQueries = [
        { guest_id: guestId, status: "active" },
        { operator_guest_id: guestId, status: "active" },
        { created_by_guest_id: guestId, status: "active" }
      ]
      const operatorResult = await db.collection(operatorCollection).where(_.or(guestQueries)).limit(100).get()
      const operators = Array.isArray(operatorResult.data) ? operatorResult.data : []
      const entityMap = {}
      for (let index = 0; index < operators.length; index += 1) {
        const operator = operators[index]
        const entId = normalizeText(operator && operator.ent_id)
        if (!entId || entityMap[entId] || !belongs(operator)) continue
        const entity = await readEntity(entId)
        if (!entity || (normalizeText(entity.status) && normalizeText(entity.status) !== "active")) continue
        entityMap[entId] = {
          ...mapEntityRecord(entity), entId, role: normalizeText(operator.role),
          operatorOpenid: normalizeText(operator.operator_openid),
          fcId: normalizeText(operator.fc_id || operator.operator_fc_id || operator.owner_fc_id || operator.created_by_fc_id),
          guestId, operatorGuestId: guestId, createdByGuestId: normalizeText(operator.created_by_guest_id)
        }
      }
      const entityResult = await db.collection(entityCollection).where(_.or(guestQueries)).limit(100).get()
      const entities = Array.isArray(entityResult.data) ? entityResult.data : []
      entities.forEach(entity => {
        const entId = normalizeText(entity && (entity.ent_id || entity._id))
        if (!entId || entityMap[entId] || !belongs(entity)) return
        entityMap[entId] = {
          ...mapEntityRecord(entity), entId, guestId, operatorGuestId: guestId,
          fcId: normalizeText(entity.fc_id || entity.operator_fc_id || entity.created_by_fc_id)
        }
      })
      return Object.values(entityMap).filter(item => item.entId && item.enterpriseName)
    } catch (error) {
      logger.warn("按 GUEST-ID 兜底检查合作伙伴身份失败：", error)
      return []
    }
  }

  async function listByFcId(fcId) {
    const variants = getFcIdVariants(fcId)
    if (!variants.length) return []
    try {
      const queries = []
      variants.forEach(id => {
        queries.push({ fc_id: id, status: "active" }, { operator_fc_id: id, status: "active" },
          { owner_fc_id: id, status: "active" }, { created_by_fc_id: id, status: "active" })
      })
      const result = await db.collection(operatorCollection)
        .where(queries.length > 1 ? db.command.or(queries) : queries[0]).limit(100).get()
      const operators = Array.isArray(result.data) ? result.data : []
      const seen = new Set()
      const entities = await Promise.all(operators.map(async operator => {
        const entId = normalizeText(operator && operator.ent_id)
        if (!entId || seen.has(entId) || !belongs(operator)) return null
        seen.add(entId)
        try {
          const entity = await readEntity(entId)
          if (!entity || (normalizeText(entity.status) && normalizeText(entity.status) !== "active")) return null
          return {
            ...mapEntityRecord(entity), entId, role: normalizeText(operator.role),
            operatorOpenid: normalizeText(operator.operator_openid),
            fcId: normalizeText(operator.fc_id || operator.operator_fc_id || operator.owner_fc_id || operator.created_by_fc_id || variants[0]),
            guestId: normalizeText(operator.guest_id || operator.operator_guest_id || operator.created_by_guest_id),
            operatorGuestId: normalizeText(operator.operator_guest_id || operator.guest_id),
            createdByGuestId: normalizeText(operator.created_by_guest_id)
          }
        } catch (error) {
          logger.warn("按 FC-ID 兜底读取经营主体失败：", entId, error)
          return null
        }
      }))
      return entities.filter(item => item && item.entId && item.enterpriseName)
    } catch (error) {
      logger.warn("按 FC-ID 兜底检查合作伙伴身份失败：", error)
      return []
    }
  }

  async function getLocalFcIdCandidates() {
    const values = new Set(getFcIdVariants(getCurrentFcId()))
    const activeSubject = activeSubjectService.normalizeSubject(wxApi.getStorageSync("current_active_subject"))
    const lastPersonal = activeSubjectService.readLastPersonalSubject()
    ;[activeSubject, lastPersonal].forEach(subject => {
      if (subject && subject.subjectType === "personal") {
        getFcIdVariants(subject.subjectId || subject.operatorFcId).forEach(id => values.add(id))
      }
    })
    return Array.from(values)
  }

  async function listByLocalFcId() {
    const ids = await getLocalFcIdCandidates()
    const results = {}
    for (let index = 0; index < ids.length; index += 1) {
      const list = await listByFcId(ids[index])
      list.forEach(item => { if (item && item.entId && !results[item.entId]) results[item.entId] = item })
    }
    return Object.values(results)
  }

  async function listByCloudFunction() {
    if (!wxApi.cloud || typeof wxApi.cloud.callFunction !== "function") return []
    const response = await wxApi.cloud.callFunction({
      name: serviceName,
      data: { action: "listMine", fcId: getCurrentFcId(), guestId: getCurrentGuestId() }
    })
    const result = response && response.result
    const list = result && result.ok && Array.isArray(result.entities) ? result.entities : []
    return list.map(mapEntityRecord).filter(item => item.entId && item.enterpriseName && belongs(item))
  }

  async function listMine() {
    try {
      const cloudList = await listByCloudFunction()
      if (cloudList.length) return cloudList
    } catch (error) {
      logger.warn("通过云函数检查合作伙伴身份失败，改用本地身份兜底：", error)
    }
    const guestList = await listByGuestId()
    return guestList.length ? guestList : listByLocalFcId()
  }

  async function verifySubject(subject) {
    const normalized = activeSubjectService.normalizeSubject(subject)
    const entId = normalizeText(normalized && (normalized.entId || normalized.subjectId))
    if (!entId) return false
    const guestId = normalizeText(getCurrentGuestId())
    const fcId = normalizeText(getCurrentFcId())
    const list = guestId ? await listByGuestId() : (fcId ? await listByFcId(fcId) : [])
    return list.some(item => normalizeText(item.entId).toUpperCase() === entId.toUpperCase())
  }

  return {
    listMine,
    verifySubject,
    readEntity,
    readStore,
    listByCloudFunction,
    listByGuestId,
    listByFcId,
    listByLocalFcId,
    getLocalFcIdCandidates
  }
}

module.exports = {
  normalizeText,
  getEntityGuestId,
  getFcIdVariants,
  entityBelongsToIdentity,
  mapEntityRecord,
  createProfileEntitySwitchService
}
