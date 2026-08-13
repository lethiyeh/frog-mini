function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value, fallback = 0) {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

function toTimestamp(value) {
  if (!value) return 0
  if (value instanceof Date) return value.getTime()
  if (typeof value === "object" && typeof value.toDate === "function") return value.toDate().getTime()
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 0 : date.getTime()
}

function normalizePublisherIds(publisherIds = []) {
  const source = Array.isArray(publisherIds) ? publisherIds : [publisherIds]
  return Array.from(new Set(source.map(normalizeText).filter(Boolean)))
}

function normalizePublishedSticker(item = {}) {
  const content = normalizeText(
    item.displayContent ||
      item.display_content ||
      item.content ||
      item.text ||
      item.declaration ||
      item.wish
  )
  return {
    id: normalizeText(item._id || item.id),
    content: content || "今天也在认真建设自己的一人公司。",
    cardColor: normalizeText(item.colorKey || item.cardColor) || "#F6EEDD",
    textColor: normalizeText(item.textColor) || "#2E2E34",
    pinColor: normalizeText(item.pinColor || item.pin_color) || "#1FAD83",
    pinShadowColor: "rgba(17, 17, 17, 0.24)",
    viewCount: normalizeNumber(item.viewCount || item.view_count, 0),
    createdAt: item.createdAt || item.created_at || null
  }
}

function buildStickerViewPatch(options = {}) {
  const list = Array.isArray(options.list) ? options.list : []
  const index = Number(options.index)
  const stickerId = normalizeText(options.stickerId)
  const currentSticker = list[index]
  if (!currentSticker || normalizeText(currentSticker.id) !== stickerId) return null
  const nextSticker = {
    ...currentSticker,
    viewCount: normalizeNumber(options.viewCount, currentSticker.viewCount)
  }
  const stickerPreviewList = list.slice()
  stickerPreviewList[index] = nextSticker
  const selected = options.selected || null
  return {
    stickerPreviewList,
    selectedProfileSticker: selected && normalizeText(selected.id) === stickerId ? nextSticker : selected
  }
}

function buildStickerDeletePatch(options = {}) {
  const stickerId = normalizeText(options.stickerId)
  return {
    stickerPreviewList: (Array.isArray(options.list) ? options.list : [])
      .filter(item => normalizeText(item && item.id) !== stickerId),
    selectedProfileSticker: null,
    stickerCount: Math.max(0, normalizeNumber(options.stickerCount, 0) - 1)
  }
}

function createProfileStickerService(options = {}) {
  const db = options.db
  const bubbleCollection = options.bubbleCollection || "fc_bubbles"
  const logger = options.logger || console
  const wxApi = options.wxApi
  if (!db || typeof db.collection !== "function") {
    throw new Error("profile-sticker-service requires a database instance")
  }

  function buildPublisherIdQuery(publisherIds = []) {
    const uniqueIds = normalizePublisherIds(publisherIds)
    if (!uniqueIds.length) return null
    return uniqueIds.length > 1 ? db.command.in(uniqueIds) : uniqueIds[0]
  }

  async function fetchPublishedStickerCount(publisherIds = []) {
    const publisherIdQuery = buildPublisherIdQuery(publisherIds)
    if (!publisherIdQuery) return null
    try {
      const res = await db.collection(bubbleCollection).where({
        publisherId: publisherIdQuery,
        status: "active"
      }).count()
      return normalizeNumber(res.total, 0)
    } catch (error) {
      logger.warn("读取用户贴纸数量失败：", error)
      return null
    }
  }

  async function fetchPublishedStickers(publisherIds = [], limit = 20) {
    const publisherIdQuery = buildPublisherIdQuery(publisherIds)
    if (!publisherIdQuery) return []
    try {
      const res = await db.collection(bubbleCollection).where({
        publisherId: publisherIdQuery,
        status: "active"
      }).limit(limit).get()
      const list = Array.isArray(res.data) ? res.data : []
      return list.map(normalizePublishedSticker)
        .sort((a, b) => toTimestamp(b.createdAt) - toTimestamp(a.createdAt))
    } catch (error) {
      logger.warn("读取用户贴纸列表失败：", error)
      return []
    }
  }

  async function touchStickerView(stickerId, fallbackViewCount = 0) {
    const id = normalizeText(stickerId)
    if (!id || !wxApi || !wxApi.cloud || typeof wxApi.cloud.callFunction !== "function") return null
    try {
      const response = await wxApi.cloud.callFunction({
        name: "bubble_view_touch",
        data: { bubbleId: id }
      })
      const result = response && response.result
      return result && result.ok ? normalizeNumber(result.viewCount, fallbackViewCount) : null
    } catch (error) {
      logger.warn("更新贴纸浏览量失败：", error)
      return null
    }
  }

  async function deleteSticker(stickerId) {
    const id = normalizeText(stickerId)
    if (!id) return false
    try {
      await db.collection(bubbleCollection).doc(id).remove()
      return true
    } catch (error) {
      logger.warn("删除贴纸失败：", error)
      return false
    }
  }

  return {
    buildPublisherIdQuery,
    fetchPublishedStickerCount,
    fetchPublishedStickers,
    touchStickerView,
    deleteSticker
  }
}

module.exports = {
  normalizeText,
  normalizeNumber,
  toTimestamp,
  normalizePublisherIds,
  normalizePublishedSticker,
  buildStickerViewPatch,
  buildStickerDeletePatch,
  createProfileStickerService
}
