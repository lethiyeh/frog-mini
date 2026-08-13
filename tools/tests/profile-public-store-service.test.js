const assert = require("assert")
const publicStoreModule = require("../../miniprogram/pkg/base/services/profile-public-store-service")

assert.strictEqual(publicStoreModule.normalizeMerchantStatus("Under-Review"), "under_review")
assert.strictEqual(publicStoreModule.isActivePublicStore({ status: "approved" }), true)
assert.strictEqual(publicStoreModule.isActivePublicStore({ is_active: true, merchant_kind: "hunter" }), false)
assert.strictEqual(publicStoreModule.isActivePublicStore({ status: "active", is_deleted: true }), false)
assert.deepStrictEqual(publicStoreModule.normalizePublicStoreSubject({
  merchant_id: "M-1",
  store_id: "S-1",
  shop_name: "青蛙小店",
  owner_fc_id: "FC-1",
  operator_fc_id: "FC-2"
}), {
  subjectType: "store",
  subjectId: "M-1",
  subjectName: "青蛙小店",
  storeId: "S-1",
  merchantId: "M-1",
  ownerFcId: "FC-1",
  operatorFcId: "FC-2"
})
assert.strictEqual(publicStoreModule.normalizePublicStoreSubject({ name: "无编号" }), null)

const stores = [
  { merchant_id: "M-OLD", owner_fc_id: "FC-1", status: "active", updated_at: "2026-08-01" },
  { merchant_id: "M-NEW", fc_id: "FC-1", status: "approved", updated_at: "2026-08-07", shop_name: "新店" },
  { merchant_id: "M-HUNTER", owner_fc_id: "FC-1", status: "active", merchant_type: "hunter", updated_at: "2026-08-09" },
  { merchant_id: "M-DELETED", fc_id: "FC-1", status: "active", is_deleted: true, updated_at: "2026-08-10" }
]

function createQuery() {
  let query = {}
  return {
    where(value) {
      query = value || {}
      return this
    },
    limit() {
      return this
    },
    async get() {
      if (query.operator_fc_id) throw new Error("missing optional index")
      return {
        data: stores.filter(item => Object.keys(query).every(key => item[key] === query[key]))
      }
    }
  }
}

const errors = []
const service = publicStoreModule.createProfilePublicStoreService({
  db: { collection: createQuery },
  merchantsCollection: "stores",
  logger: { error(...args) { errors.push(args) } }
})

async function run() {
  assert.strictEqual(await service.fetchPublicStoreSubjectByFcId(""), null)
  const subject = await service.fetchPublicStoreSubjectByFcId("FC-1")
  assert.strictEqual(subject.subjectId, "M-NEW")
  assert.strictEqual(subject.subjectName, "新店")
  assert.strictEqual(errors.length, 1)
  console.log("profile-public-store-service tests passed")
}

run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
