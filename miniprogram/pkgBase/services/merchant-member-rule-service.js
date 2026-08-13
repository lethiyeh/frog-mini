const merchantCloudService = require("./merchant-cloud-service")

const RULE_COLLECTION = "fc_store_member_rules"
const LEVEL_COLORS = ["#E95A4F", "#E9A23B", "#D7B53A", "#1FAD83", "#6E5AA6"]

const DEFAULT_MEMBER_RULE_LEVELS = [
  {
    level_index: 1,
    level_key: "v1",
    level_name: "新客",
    min_valid_actions: 0,
    min_paid_orders: 0,
    min_activity_count: 0,
    min_total_paid_amount: 0,
    benefits_text: "",
    discount_enabled: false,
    discount_rate: 10,
    discount_scope: "self_operated_goods"
  }
]

const db = wx.cloud.database()

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value) {
  const num = Number(value || 0)
  return Number.isFinite(num) ? num : 0
}

function getNow() {
  return new Date().toISOString()
}

function getCurrentFcId() {
  return normalizeText(merchantCloudService.getCurrentFcId && merchantCloudService.getCurrentFcId())
}

function getLockedStoreId(inputStoreId) {
  return (
    normalizeText(inputStoreId) ||
    normalizeText(merchantCloudService.getLocalMerchantId && merchantCloudService.getLocalMerchantId())
  )
}

function isCollectionNotExists(error) {
  const message = `${normalizeText(error && error.errMsg)} ${normalizeText(error && error.message)}`
  return message.includes("collection not exists") ||
    message.includes("Db or Table not exist") ||
    message.includes("DATABASE_COLLECTION_NOT_EXIST") ||
    normalizeText(error && error.errCode) === "-502005"
}

function normalizeLevel(level, index) {
  const fixedIndex = index + 1
  const fallback = DEFAULT_MEMBER_RULE_LEVELS[index] || {}
  const discountRate = normalizeNumber(level && level.discount_rate) || 10
  return {
    level_index: fixedIndex,
    level_key: `v${fixedIndex}`,
    level_name: normalizeText(level && level.level_name) || normalizeText(fallback.level_name) || `会员等级${fixedIndex}`,
    min_valid_actions: 0,
    min_paid_orders: normalizeNumber(level && level.min_paid_orders),
    min_activity_count: normalizeNumber(level && level.min_activity_count),
    min_total_paid_amount: normalizeNumber(level && level.min_total_paid_amount),
    benefits_text: normalizeText(level && level.benefits_text),
    discount_enabled: !!(level && level.discount_enabled) && discountRate > 0 && discountRate < 10,
    discount_rate: discountRate,
    discount_scope: "self_operated_goods"
  }
}

function isLegacyFixedFiveLevels(levels) {
  if (!Array.isArray(levels) || levels.length !== 5) return false
  const legacyNames = ["新客", "回头客", "老会员", "核心会员", "超级会员"]
  return levels.every((level, index) => {
    return normalizeText(level && level.level_name) === legacyNames[index] &&
      level.discount_enabled === undefined &&
      level.discount_rate === undefined
  })
}

function normalizeRuleRecord(record, storeId) {
  const storedLevels = Array.isArray(record && record.levels) ? record.levels : []
  const sourceLevels = storedLevels.length && !isLegacyFixedFiveLevels(storedLevels)
    ? storedLevels.slice(0, 5)
    : DEFAULT_MEMBER_RULE_LEVELS
  const levels = sourceLevels.map((level, index) => normalizeLevel(level, index))

  return {
    _id: normalizeText(record && record._id),
    store_id: normalizeText(record && record.store_id) || normalizeText(storeId),
    merchant_id: normalizeText(record && record.merchant_id) || normalizeText(storeId),
    auto_upgrade_enabled: record && record.auto_upgrade_enabled === false ? false : true,
    level_count: levels.length,
    levels,
    created_at: (record && record.created_at) || "",
    updated_at: (record && record.updated_at) || ""
  }
}

function toLevelRules(levels) {
  return (levels || []).map((level, index) => ({
    levelIndex: normalizeNumber(level.level_index) || index + 1,
    levelKey: normalizeText(level.level_key) || `v${index + 1}`,
    levelName: normalizeText(level.level_name) || `会员等级${index + 1}`,
    minActionCount: 0,
    minPaidOrderCount: normalizeNumber(level.min_paid_orders),
    minActivityCount: normalizeNumber(level.min_activity_count),
    minPaidAmount: normalizeNumber(level.min_total_paid_amount),
    benefitsText: normalizeText(level.benefits_text),
    discountEnabled: level.discount_enabled === true,
    discountRate: normalizeNumber(level.discount_rate) || 10,
    discountPercent: level.discount_enabled === true ? Math.round((normalizeNumber(level.discount_rate) || 10) * 10) : 100,
    discountScope: "self_operated_goods",
    color: LEVEL_COLORS[index] || LEVEL_COLORS[0]
  }))
}

async function queryRuleRecord(storeId) {
  const safeStoreId = normalizeText(storeId)
  if (!safeStoreId) return null

  const fields = ["store_id", "merchant_id", "storeId", "merchantId"]
  for (let index = 0; index < fields.length; index += 1) {
    try {
      const res = await db.collection(RULE_COLLECTION).where({
        [fields[index]]: safeStoreId
      }).limit(1).get()
      const list = Array.isArray(res.data) ? res.data : []
      if (list.length) return list[0]
    } catch (error) {
      if (isCollectionNotExists(error)) return null
      console.error(`读取会员等级规则失败：${fields[index]}`, error)
      return null
    }
  }

  return null
}

async function getStoreMemberRules(params = {}) {
  const storeId = getLockedStoreId(params.storeId)
  const record = await queryRuleRecord(storeId)
  const rule = normalizeRuleRecord(record, storeId)

  return Object.assign({}, rule, {
    hasStoreContext: !!storeId,
    hasCloudRule: !!(record && record._id),
    levelRules: toLevelRules(rule.levels)
  })
}

async function saveStoreMemberRules(form = {}) {
  const storeId = getLockedStoreId(form.storeId)
  if (!storeId) {
    return {
      ok: false,
      error: new Error("Missing store id")
    }
  }

  const now = getNow()
  const oldRecord = await queryRuleRecord(storeId)
  const rule = normalizeRuleRecord({
    levels: form.levels,
    auto_upgrade_enabled: form.auto_upgrade_enabled
  }, storeId)
  const data = {
    store_id: storeId,
    merchant_id: storeId,
    fc_id: getCurrentFcId(),
    auto_upgrade_enabled: rule.auto_upgrade_enabled,
    level_count: rule.levels.length,
    levels: rule.levels,
    updated_at: now,
    created_at: oldRecord && oldRecord.created_at ? oldRecord.created_at : now
  }

  if (oldRecord && oldRecord._id) {
    await db.collection(RULE_COLLECTION).doc(oldRecord._id).update({ data })
  } else {
    await db.collection(RULE_COLLECTION).add({ data })
  }

  return {
    ok: true,
    rule: normalizeRuleRecord(data, storeId)
  }
}

module.exports = {
  RULE_COLLECTION,
  DEFAULT_MEMBER_RULE_LEVELS,
  getStoreMemberRules,
  saveStoreMemberRules,
  toLevelRules
}
