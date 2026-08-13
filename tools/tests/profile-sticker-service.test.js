const assert = require("assert")
const stickerModule = require("../../miniprogram/pkg/base/services/profile-sticker-service")

assert.deepStrictEqual(stickerModule.normalizePublisherIds([" FC-1 ", "FC-1", "", "GUEST-1"]), ["FC-1", "GUEST-1"])
assert.deepStrictEqual(stickerModule.normalizePublishedSticker({
  _id: "B-1",
  display_content: "第一张贴纸",
  view_count: "9",
  created_at: "2026-08-07"
}), {
  id: "B-1",
  content: "第一张贴纸",
  cardColor: "#F6EEDD",
  textColor: "#2E2E34",
  pinColor: "#1FAD83",
  pinShadowColor: "rgba(17, 17, 17, 0.24)",
  viewCount: 9,
  createdAt: "2026-08-07"
})
assert.deepStrictEqual(stickerModule.buildStickerViewPatch({
  list: [{ id: "B-1", viewCount: 1 }, { id: "B-2", viewCount: 2 }],
  index: 0,
  stickerId: "B-1",
  viewCount: "8",
  selected: { id: "B-1", viewCount: 1 }
}), {
  stickerPreviewList: [{ id: "B-1", viewCount: 8 }, { id: "B-2", viewCount: 2 }],
  selectedProfileSticker: { id: "B-1", viewCount: 8 }
})
assert.strictEqual(stickerModule.buildStickerViewPatch({
  list: [{ id: "B-2" }], index: 0, stickerId: "B-1", viewCount: 2
}), null)
assert.deepStrictEqual(stickerModule.buildStickerDeletePatch({
  list: [{ id: "B-1" }, { id: "B-2" }], stickerId: "B-1", stickerCount: 0
}), {
  stickerPreviewList: [{ id: "B-2" }],
  selectedProfileSticker: null,
  stickerCount: 0
})

const stickers = [
  { _id: "B-OLD", publisherId: "FC-1", status: "active", content: "旧", createdAt: "2026-08-01" },
  { _id: "B-NEW", publisherId: "GUEST-1", status: "active", content: "新", createdAt: "2026-08-07" },
  { _id: "B-HIDDEN", publisherId: "FC-1", status: "deleted", content: "隐藏", createdAt: "2026-08-09" }
]

function createQuery() {
  let query = {}
  let limit = 20
  return {
    where(value) {
      query = value || {}
      return this
    },
    limit(value) {
      limit = value
      return this
    },
    async get() {
      return { data: filter().slice(0, limit) }
    },
    async count() {
      return { total: filter().length }
    },
    doc(id) {
      return {
        async remove() {
          const index = stickers.findIndex(item => item._id === id)
          if (index >= 0) stickers.splice(index, 1)
        }
      }
    }
  }

  function filter() {
    const publisherQuery = query.publisherId
    const publisherIds = publisherQuery && publisherQuery.$in
      ? publisherQuery.$in
      : [publisherQuery]
    return stickers.filter(item => publisherIds.includes(item.publisherId) && item.status === query.status)
  }
}

const service = stickerModule.createProfileStickerService({
  db: {
    command: { in(values) { return { $in: values } } },
    collection: createQuery
  },
  bubbleCollection: "bubbles",
  logger: { warn() {} }
})

const failedService = stickerModule.createProfileStickerService({
  db: {
    command: { in(values) { return { $in: values } } },
    collection() {
      return {
        where() { return this },
        limit() { return this },
        async get() { throw new Error("query failed") },
        async count() { throw new Error("count failed") }
      }
    }
  },
  logger: { warn() {} }
})

const viewRequests = []
const interactiveService = stickerModule.createProfileStickerService({
  db: {
    command: { in(values) { return { $in: values } } },
    collection: createQuery
  },
  wxApi: {
    cloud: {
      async callFunction(request) {
        viewRequests.push(request)
        return { result: { ok: true, viewCount: "12" } }
      }
    }
  },
  logger: { warn() {} }
})

async function run() {
  assert.strictEqual(await service.fetchPublishedStickerCount(["FC-1", "GUEST-1"]), 2)
  assert.strictEqual(await service.fetchPublishedStickerCount([]), null)
  const list = await service.fetchPublishedStickers(["FC-1", "GUEST-1"])
  assert.deepStrictEqual(list.map(item => item.id), ["B-NEW", "B-OLD"])
  assert.strictEqual(await failedService.fetchPublishedStickerCount("FC-1"), null)
  assert.deepStrictEqual(await failedService.fetchPublishedStickers("FC-1"), [])
  assert.strictEqual(await interactiveService.touchStickerView("B-NEW", 3), 12)
  assert.deepStrictEqual(viewRequests[0], {
    name: "bubble_view_touch",
    data: { bubbleId: "B-NEW" }
  })
  assert.strictEqual(await interactiveService.deleteSticker("B-OLD"), true)
  assert.strictEqual(stickers.some(item => item._id === "B-OLD"), false)
  assert.strictEqual(await failedService.deleteSticker("B-NEW"), false)
  assert.strictEqual(await service.touchStickerView("B-NEW"), null)
  console.log("profile-sticker-service tests passed")
}

run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
