const assert = require("assert")
const relationshipModule = require("../../miniprogram/pkg/base/services/profile-relationship-service")

assert.strictEqual(relationshipModule.getProfileFcId({ FC_ID: " FC-1 " }), "FC-1")
assert.strictEqual(relationshipModule.getProfileUplineFcId({ current_upline_id: "FC-0" }), "FC-0")
assert.strictEqual(relationshipModule.getTouchNodeStatus({ touch_status: "bound" }), "bound")
assert.strictEqual(relationshipModule.getTouchNodeStatus({ pending_fc_id: "FC-2" }), "pending")
assert.strictEqual(relationshipModule.getTouchNodeTime({ created_at: "2026-08-07T00:00:00+08:00" }) > 0, true)
assert.deepStrictEqual(relationshipModule.dedupeRelationNodes([
  { fcId: "FC-1" },
  { fcId: "FC-1" },
  { fcId: "FC-2" },
  { fcId: "" }
]), [{ fcId: "FC-1" }, { fcId: "FC-2" }])

const profiles = [
  { fc_id: "FC-0", nickname: "上级" },
  { fc_id: "FC-1", nickname: "自己", upline_level_1_id: "FC-0" },
  { fc_id: "FC-2", nickname: "下级甲", upline_level_1_id: "FC-1" },
  { fc_id: "FC-3", nickname: "下级乙", current_upline_id: "FC-1" }
]
const touches = [
  { _id: "T-1", inviter_fc_id: "FC-1", bound_fc_id: "FC-2", updated_at: "2026-08-07" },
  { _id: "T-2", inviter_fc_id: "FC-1", bound_fc_id: "FC-3", updated_at: "2026-08-06" },
  { _id: "T-3", inviter_fc_id: "FC-1", pending_nickname: "待激活", updated_at: "2026-08-05" }
]

function createQuery(collectionName) {
  let query = {}
  return {
    where(value) {
      query = value || {}
      return this
    },
    orderBy() {
      return this
    },
    limit() {
      return this
    },
    async get() {
      const source = collectionName === "profiles" ? profiles : touches
      return {
        data: source.filter(item => Object.keys(query).every(key => item[key] === query[key]))
      }
    }
  }
}

const service = relationshipModule.createProfileRelationshipService({
  db: { collection: createQuery },
  userProfilesCollection: "profiles",
  touchLogsCollection: "touches",
  logger: { error() {} }
})

async function run() {
  assert.strictEqual((await service.fetchProfileByFcId("FC-1")).nickname, "自己")
  assert.strictEqual(await service.fetchProfileByFcId(""), null)
  const nodes = await service.loadRelationshipNodes("FC-1", 6)
  assert.deepStrictEqual(nodes.map(item => item.fcId), ["FC-0", "FC-2", "FC-3"])
  assert.strictEqual(nodes[0].meta, "邀请我的节点 · FC-0")
  assert.strictEqual(nodes[1].meta, "我邀请的节点 · FC-2")
  assert.deepStrictEqual(await service.loadRelationshipNodes("Pending"), [])
  console.log("profile-relationship-service tests passed")
}

run().catch(error => {
  console.error(error)
  process.exitCode = 1
})
