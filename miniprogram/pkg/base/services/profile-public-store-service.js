function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeMerchantStatus(value) {
  return normalizeText(value).toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_")
}

function toTimestamp(value) {
  if (!value) return 0
  if (value instanceof Date) return value.getTime()
  if (typeof value === "object" && typeof value.toDate === "function") return value.toDate().getTime()
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 0 : date.getTime()
}

function isActivePublicStore(record = {}) {
  if (!record || typeof record !== "object") return false
  if (record.is_deleted === true || record.isDeleted === true) return false
  const status = normalizeMerchantStatus(record.merchant_status || record.status || record.application_status)
  const kind = normalizeMerchantStatus(record.merchant_kind)
  const type = normalizeMerchantStatus(record.merchant_type || record.merchantType)
  if (kind === "hunter" || type === "hunter") return false
  return record.is_active === true || status === "active" || status === "approved"
}

function normalizePublicStoreSubject(record = {}) {
  const subjectId = normalizeText(record.merchant_id || record.store_id || record.merchantId || record._id)
  if (!subjectId) return null
  return {
    subjectType: "store",
    subjectId,
    subjectName: normalizeText(record.shop_name || record.shopName || record.name) || "TA的小店",
    storeId: normalizeText(record.store_id || record.storeId) || subjectId,
    merchantId: normalizeText(record.merchant_id || record.merchantId) || subjectId,
    ownerFcId: normalizeText(record.owner_fc_id || record.ownerFcId || record.fc_id || record.fcId),
    operatorFcId: normalizeText(record.operator_fc_id || record.operatorFcId)
  }
}

function createProfilePublicStoreService(options = {}) {
  const db = options.db
  const merchantsCollection = options.merchantsCollection || "fc_merchants"
  const logger = options.logger || console
  if (!db || typeof db.collection !== "function") {
    throw new Error("profile-public-store-service requires a database instance")
  }

  async function fetchMerchantsByField(field, value) {
    const safeValue = normalizeText(value)
    if (!safeValue) return []
    try {
      const res = await db.collection(merchantsCollection).where({ [field]: safeValue }).limit(20).get()
      return Array.isArray(res.data) ? res.data : []
    } catch (error) {
      logger.error("读取公开店铺身份失败：", field, error)
      return []
    }
  }

  async function fetchPublicStoreSubjectByFcId(fcId) {
    const safeFcId = normalizeText(fcId)
    if (!safeFcId) return null
    const lists = await Promise.all([
      fetchMerchantsByField("owner_fc_id", safeFcId),
      fetchMerchantsByField("operator_fc_id", safeFcId),
      fetchMerchantsByField("fc_id", safeFcId)
    ])
    const candidates = [].concat(...lists)
      .filter(isActivePublicStore)
      .sort((a, b) => toTimestamp(b.updated_at || b.created_at) - toTimestamp(a.updated_at || a.created_at))
    return normalizePublicStoreSubject(candidates[0])
  }

  return { fetchPublicStoreSubjectByFcId }
}

module.exports = {
  normalizeText,
  normalizeMerchantStatus,
  toTimestamp,
  isActivePublicStore,
  normalizePublicStoreSubject,
  createProfilePublicStoreService
}
