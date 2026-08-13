const assert = require("assert")
const treasureModel = require("../../miniprogram/pkg/base/services/profile-treasure-model")

const goodsSlot = treasureModel.normalizeTreasureSlot({
  product_id: "G-1",
  product_title: "青蛙商品",
  product_image: "cloud://goods.png",
  price_text: "￥19.90元",
  recommend_officer_status: "approved"
}, 0, false, 0, true)
assert.strictEqual(goodsSlot.filled, true)
assert.strictEqual(goodsSlot.itemType, "goods")
assert.strictEqual(goodsSlot.goodsId, "G-1")
assert.strictEqual(goodsSlot.label, "青")
assert.strictEqual(goodsSlot.priceText, "RMB 19.90")
assert.strictEqual(goodsSlot.isRecommendOfficer, true)

const activitySlot = treasureModel.normalizeTreasureSlot({
  activity_id: "A-1",
  title: "线下活动",
  image: "https://example.com/activity.png"
}, 1)
assert.strictEqual(activitySlot.itemType, "activity")
assert.strictEqual(activitySlot.activityId, "A-1")
assert.strictEqual(activitySlot.goodsId, "")

const localImageSlot = treasureModel.normalizeTreasureSlot({ goodsId: "G-2", image: "C:/local.png" }, 2)
assert.strictEqual(localImageSlot.image, "")
assert.strictEqual(treasureModel.normalizeTreasureSlot({}, 3, false, 0, true).emptyText, "点击藏宝箱设置")
assert.strictEqual(treasureModel.normalizeTreasureSlot({}, 3, false, 0, false).emptyText, "主人还没有展示宝藏")

const lockedSlot = treasureModel.normalizeTreasureSlot({ goodsId: "G-3" }, 5, true, 5, true)
assert.strictEqual(lockedSlot.locked, true)
assert.strictEqual(lockedSlot.filled, false)
assert.strictEqual(lockedSlot.lockText, "还未达到解锁条件")

const slots = treasureModel.buildTreasureSlots([{ goodsId: "G-1" }], true)
assert.strictEqual(slots.length, 100)
assert.strictEqual(slots[0].filled, true)
assert.strictEqual(slots[1].emptyText, "点击藏宝箱设置")

const shelf = treasureModel.buildTreasureShelfItems([goodsSlot, activitySlot, lockedSlot])
assert.strictEqual(shelf.length, 12)
assert.strictEqual(shelf[0].isEmpty, false)
assert.strictEqual(shelf[0].goodsId, "G-1")
assert.strictEqual(shelf[1].isEmpty, true)
assert.strictEqual(shelf[2].isEmpty, true)

assert.deepStrictEqual(treasureModel.filterPersonalRawShowcaseSlots([
  { goods_id: "G-1" },
  { goods_id: "G-2" },
  { activity_id: "A-1" }
], [
  { productId: "G-2" },
  { itemType: "activity", activityId: "A-1" }
]), [
  {},
  { goods_id: "G-2" },
  { activity_id: "A-1" }
])
assert.strictEqual(treasureModel.normalizeTreasureLimit("8.9", 12, 12), 8)
assert.strictEqual(treasureModel.normalizeTreasureLimit(99, 12, 12), 12)
assert.strictEqual(treasureModel.normalizeTreasureLimit(0, 12, 12), 12)

const nowMs = 1000000
const freshCache = {
  profileId: "FC-1",
  subjectType: "personal",
  updatedAt: nowMs - 1000,
  slots: [{ goodsId: "G-CACHE" }]
}
assert.deepStrictEqual(
  treasureModel.resolveFreshTreasureShowcaseCache(freshCache, "FC-1", "personal", nowMs),
  freshCache.slots
)
assert.deepStrictEqual(
  treasureModel.resolveFreshTreasureShowcaseCache({ ...freshCache, updatedAt: nowMs - 300000 }, "FC-1", "personal", nowMs),
  []
)
assert.deepStrictEqual(treasureModel.resolveFreshTreasureShowcaseCache(freshCache, "FC-2", "personal", nowMs), [])
assert.deepStrictEqual(treasureModel.resolveFreshTreasureShowcaseCache(freshCache, "FC-1", "entity", nowMs), [])

const personalShowcase = treasureModel.buildTreasureShowcaseState({
  profileId: "FC-1",
  expectedSubjectType: "personal",
  isOwnPartnerSubject: false,
  isSelf: true,
  profile: {
    treasure_subject_type: "personal",
    treasure_subject_id: "FC-1",
    treasure_showcase_limit: 2,
    treasure_showcase_slots: [{ goodsId: "G-1" }, { goodsId: "G-2" }],
    treasure_storage_slots: [{ goodsId: "G-2" }]
  }
})
assert.strictEqual(personalShowcase.treasureSlots.length, 100)
assert.strictEqual(personalShowcase.treasureSlots[0].filled, false)
assert.strictEqual(personalShowcase.treasureSlots[1].goodsId, "G-2")
assert.strictEqual(personalShowcase.topTreasureSlots[2].locked, true)
assert.strictEqual(personalShowcase.treasureShelfItems[1].goodsId, "G-2")

const partnerShowcase = treasureModel.buildTreasureShowcaseState({
  profileId: "ENT-1",
  expectedSubjectType: "entity",
  isOwnPartnerSubject: true,
  cachedSlots: [{ goodsId: "G-CACHE" }],
  profile: {
    treasure_subject_type: "entity",
    treasure_subject_id: "ENT-1",
    treasure_showcase_slots: [{ goodsId: "G-CLOUD" }]
  }
})
assert.strictEqual(partnerShowcase.treasureSlots[0].goodsId, "G-CACHE")

const wrongOwnerShowcase = treasureModel.buildTreasureShowcaseState({
  profileId: "FC-2",
  expectedSubjectType: "personal",
  profile: {
    treasure_subject_type: "personal",
    treasure_subject_id: "FC-1",
    treasure_showcase_slots: [{ goodsId: "G-1" }],
    treasure_storage_slots: [{ goodsId: "G-1" }]
  }
})
assert.strictEqual(wrongOwnerShowcase.treasureSlots[0].filled, false)

assert.strictEqual(treasureModel.normalizeTreasureSubjectType("merchant_entity"), "entity")
assert.strictEqual(treasureModel.normalizeTreasureSubjectType("store_profile"), "store")
assert.strictEqual(treasureModel.normalizeTreasureSubjectType("guest"), "personal")

assert.deepStrictEqual(treasureModel.resolveTreasureSlotAction({
  index: 2,
  locked: true,
  item: { lockText: "完成任务后解锁" }
}), { type: "toast", title: "完成任务后解锁" })
assert.deepStrictEqual(treasureModel.resolveTreasureSlotAction({
  index: 3,
  item: {},
  isSelf: true
}), { type: "navigate", url: "/pkg/base/treasure_box/treasure_box?slotIndex=3" })
assert.deepStrictEqual(treasureModel.resolveTreasureSlotAction({
  item: { filled: true, itemType: "activity", activityId: "A 1" }
}), { type: "navigate", url: "/pkgRadar/pages/radar_activity_detail/radar_activity_detail?id=A%201" })
assert.deepStrictEqual(treasureModel.resolveTreasureSlotAction({
  item: { filled: true, goodsId: "G&1" }
}), { type: "navigate", url: "/pkgTreasure/pages/product/product?id=G%261" })

assert.strictEqual(treasureModel.resolveTreasureBoxUrl({ isSelf: true }), "/pkg/base/treasure_box/treasure_box")
assert.strictEqual(treasureModel.resolveTreasureBoxUrl({
  publicSubject: { subjectType: "merchant_entity", entId: "ENT 1" },
  previewSelfAsVisitor: true
}), "/pkg/base/treasure_box/treasure_box?targetSubjectId=ENT%201&targetSubjectType=entity&previewSelfAsVisitor=1")

assert.deepStrictEqual(treasureModel.resolveTreasureShelfAction({
  index: 4,
  item: { slotIndex: 6 },
  isSelf: true
}), { type: "navigate", url: "/pkg/base/treasure_box/treasure_box?slotIndex=6" })
assert.deepStrictEqual(treasureModel.resolveTreasureShelfAction({ item: {} }), {
  type: "toast",
  title: "这个位置还是空的"
})

console.log("profile-treasure-model tests passed")
