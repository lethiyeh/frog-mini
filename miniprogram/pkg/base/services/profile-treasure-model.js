const { formatTreasurePrice } = require("./profile-view-model")

function normalizeText(value) {
  return String(value || "").trim()
}

function getSafeStoredImage(value) {
  const text = normalizeText(value)
  return /^(?:cloud:\/\/|https?:\/\/)/i.test(text) ? text : ""
}

function isRecommendOfficerItem(item = {}) {
  if (
    item.isRecommendOfficer === true ||
    item.is_recommend_officer === true ||
    item.recommendOfficer === true ||
    item.recommend_officer === true
  ) return true
  const status = normalizeText(
    item.recommendOfficerStatus ||
      item.recommend_officer_status ||
      item.recommendStatus ||
      item.recommend_status
  ).toLowerCase()
  return ["approved", "active", "authorized", "passed"].includes(status)
}

function normalizeTreasureSlot(slot, index, isPreview = false, limit = 0, isSelf = false) {
  const item = slot || {}
  const itemType = normalizeText(item.itemType || item.item_type) ||
    (item.activityId || item.activity_id ? "activity" : "goods")
  const activityId = normalizeText(item.activityId || item.activity_id)
  const goodsId = normalizeText(item.goodsId || item.goods_id || item.productId || item.product_id)
  const itemId = itemType === "activity" ? activityId : goodsId
  const title = normalizeText(item.title || item.productTitle || item.product_title)
  const image = getSafeStoredImage(item.image || item.productImage || item.product_image)
  const price = normalizeText(item.price || item.priceText || item.price_text)
  const priceText = formatTreasurePrice(price)

  if (isPreview && index >= limit) {
    return {
      filled: false,
      locked: true,
      label: `${index + 1}`,
      title: "",
      image: "",
      price: "",
      priceText: "",
      itemType: "",
      goodsId: "",
      activityId: "",
      emptyText: "",
      lockText: "还未达到解锁条件"
    }
  }
  if (itemId) {
    return {
      filled: true,
      locked: false,
      label: title.slice(0, 1) || "宝",
      title: title || "已展示宝藏",
      image,
      price,
      priceText,
      itemType,
      goodsId,
      activityId,
      isRecommendOfficer: isRecommendOfficerItem(item),
      emptyText: "",
      lockText: ""
    }
  }
  return {
    filled: false,
    locked: false,
    label: `${index + 1}`,
    title: "",
    image: "",
    price: "",
    priceText: "",
    itemType: "",
    goodsId: "",
    activityId: "",
    isRecommendOfficer: false,
    emptyText: isSelf ? "点击藏宝箱设置" : "主人还没有展示宝藏",
    lockText: ""
  }
}

function buildTreasureSlots(rawSlots, isSelf = false) {
  const source = Array.isArray(rawSlots) ? rawSlots : []
  return Array.from({ length: 100 }, (_, index) => normalizeTreasureSlot(source[index], index, false, 0, isSelf))
}

function buildTreasureShelfItems(treasureSlots = []) {
  const source = Array.isArray(treasureSlots) ? treasureSlots : []
  return Array.from({ length: 12 }, (_, index) => {
    const item = source[index] || {}
    const isGoods = item.filled && !item.locked && item.itemType !== "activity" && item.goodsId
    if (!isGoods) {
      return { isEmpty: true, slotIndex: index, title: "", image: "", priceText: "", label: "空", goodsId: "" }
    }
    return {
      isEmpty: false,
      slotIndex: index,
      title: item.title || "推荐宝贝",
      image: item.image || "",
      priceText: formatTreasurePrice(item.priceText || item.price || ""),
      label: item.label || "宝",
      goodsId: item.goodsId,
      isRecommendOfficer: item.isRecommendOfficer === true
    }
  })
}

function getRawTreasureSlotKey(slot = {}) {
  const itemType = normalizeText(slot.itemType || slot.item_type) ||
    (slot.activityId || slot.activity_id ? "activity" : "goods")
  const itemId = itemType === "activity"
    ? normalizeText(slot.activityId || slot.activity_id)
    : normalizeText(slot.goodsId || slot.goods_id || slot.productId || slot.product_id)
  return itemId ? `${itemType}:${itemId}` : ""
}

function filterPersonalRawShowcaseSlots(showcaseSlots, storageSlots) {
  const allowed = new Set((Array.isArray(storageSlots) ? storageSlots : []).map(getRawTreasureSlotKey).filter(Boolean))
  return (Array.isArray(showcaseSlots) ? showcaseSlots : []).map(slot => {
    const key = getRawTreasureSlotKey(slot)
    return key && allowed.has(key) ? slot : {}
  })
}

function normalizeTreasureLimit(value, fallback, max) {
  const count = Number(value)
  if (!Number.isFinite(count) || count <= 0) return fallback
  return Math.min(Math.floor(count), max)
}

function resolveFreshTreasureShowcaseCache(cache = {}, profileId = "", subjectType = "", nowMs = Date.now(), ttlMs = 5 * 60 * 1000) {
  const safeProfileId = normalizeText(profileId)
  const safeSubjectType = normalizeText(subjectType)
  if (!safeProfileId || !cache || typeof cache !== "object") return []
  const cacheProfileId = normalizeText(cache.profileId)
  const cacheSubjectType = normalizeText(cache.subjectType)
  const updatedAt = Number(cache.updatedAt || 0)
  const slots = Array.isArray(cache.slots) ? cache.slots : []
  const isFresh = updatedAt > 0 && Number(nowMs) - updatedAt < ttlMs
  const subjectMatches = !cacheSubjectType || !safeSubjectType || cacheSubjectType === safeSubjectType
  return cacheProfileId === safeProfileId && subjectMatches && isFresh && slots.length ? slots : []
}

function buildTreasureShowcaseState(options = {}) {
  const profile = options.profile && typeof options.profile === "object" ? options.profile : {}
  const profileId = normalizeText(options.profileId)
  const expectedSubjectType = normalizeText(options.expectedSubjectType) || "personal"
  const profileSubjectType = normalizeText(profile.treasure_subject_type)
  const profileSubjectId = normalizeText(profile.treasure_subject_id)
  const profileOwnerMatches = (!profileSubjectType || profileSubjectType === expectedSubjectType) &&
    (!profileSubjectId || profileSubjectId === profileId)
  const cachedSlots = Array.isArray(options.cachedSlots) ? options.cachedSlots : []
  const profileSlots = Array.isArray(profile.treasure_showcase_slots) ? profile.treasure_showcase_slots : []
  const storageSlots = Array.isArray(profile.treasure_storage_slots) ? profile.treasure_storage_slots : []
  let rawShowcaseSlots = profileOwnerMatches ? (cachedSlots.length ? cachedSlots : profileSlots) : []
  if (options.isOwnPartnerSubject !== true) {
    rawShowcaseSlots = filterPersonalRawShowcaseSlots(rawShowcaseSlots, storageSlots)
  }
  const showcaseLimit = normalizeTreasureLimit(profile.treasure_showcase_limit, 12, 12)
  const treasureSlots = buildTreasureSlots(rawShowcaseSlots, options.isSelf === true)
  const topTreasureSlots = treasureSlots.slice(0, 12).map((item, index) => {
    return normalizeTreasureSlot(item, index, true, showcaseLimit, options.isSelf === true)
  })
  return {
    treasureSlots,
    topTreasureSlots,
    treasureShelfItems: buildTreasureShelfItems(topTreasureSlots)
  }
}

function normalizeTreasureSubjectType(value) {
  const type = normalizeText(value).toLowerCase()
  if (type.includes("store")) return "store"
  const entityAliases = ["ent_id", "entity_id", "merchant", "merchant_id", "merchant_entity", "partner", "enterprise", "company"]
  return entityAliases.includes(type) || ["entity", "merchant", "enterprise", "partner"].some(alias => type.includes(alias))
    ? "entity"
    : "personal"
}

function resolveTreasureSlotAction(options = {}) {
  const index = Number(options.index || 0)
  const item = options.item || {}
  if (options.locked === true) {
    return { type: "toast", title: item.lockText || "还未达到解锁条件" }
  }
  if (!item.filled || (!item.goodsId && !item.activityId)) {
    return options.isSelf === true
      ? { type: "navigate", url: `/pkg/base/treasure_box/treasure_box?slotIndex=${index}` }
      : { type: "toast", title: item.emptyText || "主人还没有展示宝藏" }
  }
  if (item.itemType === "activity" && item.activityId) {
    return { type: "navigate", url: `/pkgRadar/pages/radar_activity_detail/radar_activity_detail?id=${encodeURIComponent(item.activityId)}` }
  }
  return { type: "navigate", url: `/pkgTreasure/pages/product/product?id=${encodeURIComponent(item.goodsId)}` }
}

function resolveTreasureBoxUrl(options = {}) {
  if (options.isSelf === true) return "/pkg/base/treasure_box/treasure_box"
  const subject = options.publicSubject || {}
  const targetSubjectId = normalizeText(
    options.targetPublisherId || options.targetFcId || subject.subjectId || subject.entId ||
      subject.storeId || subject.operatorFcId || options.fcId
  )
  const targetSubjectType = normalizeTreasureSubjectType(
    options.targetPublisherIdType || subject.subjectType || "personal"
  )
  const previewQuery = options.previewSelfAsVisitor === true ? "&previewSelfAsVisitor=1" : ""
  return `/pkg/base/treasure_box/treasure_box?targetSubjectId=${encodeURIComponent(targetSubjectId)}&targetSubjectType=${encodeURIComponent(targetSubjectType)}${previewQuery}`
}

function resolveTreasureShelfAction(options = {}) {
  const index = Number(options.index || 0)
  const item = options.item || {}
  if (options.isSelf === true) {
    return {
      type: "navigate",
      url: `/pkg/base/treasure_box/treasure_box?slotIndex=${Number(item.slotIndex || index)}`
    }
  }
  const goodsId = normalizeText(item.goodsId)
  return goodsId
    ? { type: "navigate", url: `/pkgTreasure/pages/product/product?id=${encodeURIComponent(goodsId)}` }
    : { type: "toast", title: "这个位置还是空的" }
}

module.exports = {
  normalizeText,
  getSafeStoredImage,
  isRecommendOfficerItem,
  normalizeTreasureSlot,
  buildTreasureSlots,
  buildTreasureShelfItems,
  getRawTreasureSlotKey,
  filterPersonalRawShowcaseSlots,
  normalizeTreasureLimit,
  resolveFreshTreasureShowcaseCache,
  buildTreasureShowcaseState,
  normalizeTreasureSubjectType,
  resolveTreasureSlotAction,
  resolveTreasureBoxUrl,
  resolveTreasureShelfAction
}
