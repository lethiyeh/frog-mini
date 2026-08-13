const assert = require("assert")
const goodsModule = require("../../miniprogram/pkg/base/services/profile-partner-goods-service")

assert.deepStrictEqual(goodsModule.normalizePartnerGoods([
  { goods_id: "G-1", title: "商品一", price: 19, image_urls: ["cloud://one.png"] },
  { id: "G-2", name: "", price: 0, coverUrl: "https://example.com/two.png" },
  { goods_id: "G-DELETED", title: "已删除", is_deleted: true }
]), [
  { id: "G-1", name: "商品一", price: 19, coverUrl: "cloud://one.png" },
  { id: "G-2", name: "未命名商品", price: "0", coverUrl: "https://example.com/two.png" }
])

const calls = []
function createQuery() {
  let query = {}
  return {
    where(value) {
      query = value || {}
      calls.push(query)
      return this
    },
    limit(value) {
      assert.strictEqual(value, 100)
      return this
    },
    async get() {
      if (query.store_id) return { data: [] }
      return {
        data: [{ _id: "G-FALLBACK", merchant_id: query.merchant_id, status: "onshelf", review_status: "approved" }]
      }
    }
  }
}

const service = goodsModule.createProfilePartnerGoodsService({
  db: { collection: createQuery },
  goodsCollection: "goods",
  logger: { error() {} }
})
const failedService = goodsModule.createProfilePartnerGoodsService({
  db: {
    collection() {
      return {
        where() { return this },
        limit() { return this },
        async get() { throw new Error("query failed") }
      }
    }
  },
  logger: { error() {} }
})

async function run() {
  assert.deepStrictEqual(await service.fetchPartnerGoods(""), [])
  const list = await service.fetchPartnerGoods("ENT-1")
  assert.strictEqual(list[0].id, "G-FALLBACK")
  assert.deepStrictEqual(calls.map(query => Object.keys(query)[0]), ["store_id", "merchant_id"])
  assert.deepStrictEqual(await failedService.fetchPartnerGoods("ENT-1"), [])
  console.log("profile-partner-goods-service tests passed")
}

run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
