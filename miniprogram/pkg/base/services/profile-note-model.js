function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeShortText(value, maxLength) {
  return normalizeText(value).slice(0, maxLength)
}

function toTimestamp(value) {
  if (!value) return 0
  if (value instanceof Date) return value.getTime()
  if (typeof value === "object" && typeof value.toDate === "function") return value.toDate().getTime()
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 0 : date.getTime()
}

function formatNoteDate(value) {
  const time = toTimestamp(value)
  if (!time) return ""
  const date = new Date(time)
  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}.${String(date.getDate()).padStart(2, "0")} ` +
    `${String(date.getHours()).padStart(2, "0")}:${String(date.getMinutes()).padStart(2, "0")}`
}

function normalizeBubbleNote(item = {}) {
  return {
    noteId: normalizeText(item.noteId || item.note_id),
    bubbleId: normalizeText(item.bubbleId || item.bubble_id),
    bubbleContent: normalizeShortText(item.bubbleContent || item.bubble_content, 20),
    sourceType: normalizeText(item.sourceType || item.source_type) || "bubble",
    senderFcId: normalizeText(item.senderFcId || item.sender_fc_id),
    senderNickname: normalizeShortText(item.senderNickname || item.sender_nickname || "未命名节点", 24),
    message: normalizeShortText(item.message, 80),
    contact: normalizeShortText(item.contact, 80),
    dateText: formatNoteDate(item.createdAt || item.created_at)
  }
}

function buildBubbleNoteListPatch(options = {}) {
  const existing = Array.isArray(options.existing) ? options.existing : []
  const notes = (Array.isArray(options.notes) ? options.notes : []).map(normalizeBubbleNote)
  const offset = Number(options.offset || 0)
  const limit = Number(options.limit || 20)
  const nextOffset = Number(options.nextOffset || (offset + limit))
  return {
    bubbleNoteList: options.append === true ? existing.concat(notes) : notes,
    bubbleNoteOffset: nextOffset,
    bubbleNoteHasMore: options.hasMore === true
  }
}

function buildBubbleNoteEmptyPatch() {
  return {
    bubbleNoteList: [],
    bubbleNoteOffset: 0,
    bubbleNoteHasMore: false
  }
}

function buildBubbleNoteLoadingPatch(loading) {
  return { bubbleNoteLoading: loading === true }
}

function resolveBubbleNoteLoadState(options = {}, currentOffset = 0, limit = 20) {
  const append = options.append === true
  return {
    append,
    offset: append ? Number(currentOffset || 0) : 0,
    limit: Number(limit || 20)
  }
}

function buildBubbleNoteFailurePatch(append) {
  return append === true ? null : buildBubbleNoteEmptyPatch()
}

module.exports = {
  normalizeText,
  normalizeShortText,
  toTimestamp,
  formatNoteDate,
  normalizeBubbleNote,
  buildBubbleNoteListPatch,
  buildBubbleNoteEmptyPatch,
  buildBubbleNoteLoadingPatch,
  resolveBubbleNoteLoadState,
  buildBubbleNoteFailurePatch
}
