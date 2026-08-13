const assert = require("assert")
const noteModel = require("../../miniprogram/pkg/base/services/profile-note-model")

const localDate = new Date(2026, 7, 8, 9, 5)
assert.strictEqual(noteModel.formatNoteDate(localDate), "2026.08.08 09:05")
assert.strictEqual(noteModel.formatNoteDate("invalid"), "")

const normalized = noteModel.normalizeBubbleNote({
  note_id: " N-1 ",
  bubble_id: "B-1",
  bubble_content: "1234567890123456789012345",
  sender_fc_id: "FC-1",
  sender_nickname: "发送者",
  message: "M".repeat(90),
  contact: "微信 frog-mini",
  created_at: localDate
})
assert.deepStrictEqual(normalized, {
  noteId: "N-1",
  bubbleId: "B-1",
  bubbleContent: "12345678901234567890",
  sourceType: "bubble",
  senderFcId: "FC-1",
  senderNickname: "发送者",
  message: "M".repeat(80),
  contact: "微信 frog-mini",
  dateText: "2026.08.08 09:05"
})

const firstPage = noteModel.buildBubbleNoteListPatch({
  existing: [{ noteId: "OLD" }],
  notes: [{ noteId: "N-1" }],
  append: false,
  offset: 0,
  nextOffset: 20,
  hasMore: true
})
assert.strictEqual(firstPage.bubbleNoteList.length, 1)
assert.strictEqual(firstPage.bubbleNoteList[0].noteId, "N-1")
assert.strictEqual(firstPage.bubbleNoteOffset, 20)
assert.strictEqual(firstPage.bubbleNoteHasMore, true)

const appended = noteModel.buildBubbleNoteListPatch({
  existing: firstPage.bubbleNoteList,
  notes: [{ note_id: "N-2", sender_nickname: "第二页" }],
  append: true,
  offset: 20,
  nextOffset: 0,
  hasMore: false,
  limit: 20
})
assert.deepStrictEqual(appended.bubbleNoteList.map(item => item.noteId), ["N-1", "N-2"])
assert.strictEqual(appended.bubbleNoteOffset, 40)
assert.strictEqual(appended.bubbleNoteHasMore, false)

assert.deepStrictEqual(noteModel.buildBubbleNoteEmptyPatch(), {
  bubbleNoteList: [],
  bubbleNoteOffset: 0,
  bubbleNoteHasMore: false
})
assert.deepStrictEqual(noteModel.buildBubbleNoteLoadingPatch(true), { bubbleNoteLoading: true })
assert.deepStrictEqual(noteModel.buildBubbleNoteLoadingPatch(1), { bubbleNoteLoading: false })
assert.deepStrictEqual(noteModel.resolveBubbleNoteLoadState({ append: true }, "40", 20), {
  append: true,
  offset: 40,
  limit: 20
})
assert.deepStrictEqual(noteModel.resolveBubbleNoteLoadState({}, 40, 20), {
  append: false,
  offset: 0,
  limit: 20
})
assert.strictEqual(noteModel.buildBubbleNoteFailurePatch(true), null)
assert.deepStrictEqual(noteModel.buildBubbleNoteFailurePatch(false), noteModel.buildBubbleNoteEmptyPatch())

console.log("profile-note-model tests passed")
