const assert = require("assert")
const {
  getEntityGuestId,
  getFcIdVariants,
  entityBelongsToIdentity,
  createProfileEntitySwitchService
} = require("../../miniprogram/pkg/base/services/profile-entity-switch-service")

assert.strictEqual(getEntityGuestId({ operator_guest_id: " guest-1 " }), "GUEST-1")
assert.deepStrictEqual(getFcIdVariants("fc-12"), ["FC-12", "FC-000012", "FC12", "FC000012"])
assert.strictEqual(entityBelongsToIdentity({ guest_id: "GUEST-1" }, { guestId: "guest-1" }), true)
assert.strictEqual(entityBelongsToIdentity({ fc_id: "FC-1" }, { fcId: "fc-1" }), true)
assert.strictEqual(entityBelongsToIdentity({ fc_id: "FC-1" }, { guestId: "GUEST-1" }), false)

function createActiveSubjectService() {
  return {
    normalizeSubject(subject) { return subject && typeof subject === "object" ? subject : null },
    readLastPersonalSubject() { return { subjectType: "personal", subjectId: "FC-1" } }
  }
}

async function main() {
  const cloudRequests = []
  const guestService = createProfileEntitySwitchService({
    wxApi: {
      getStorageSync() { return null },
      cloud: {
        async callFunction(request) {
          cloudRequests.push(request)
          return { result: { ok: true, entities: [
            { ent_id: "ENT-1", enterprise_name: "青蛙公司", guest_id: "GUEST-1", status: "active" },
            { ent_id: "ENT-2", enterprise_name: "其他公司", guest_id: "GUEST-2", status: "active" }
          ] } }
        }
      }
    },
    db: {},
    activeSubjectService: createActiveSubjectService(),
    getCurrentFcId: () => "",
    getCurrentGuestId: () => "GUEST-1"
  })
  const cloudList = await guestService.listMine()
  assert.strictEqual(cloudList.length, 1)
  assert.strictEqual(cloudList[0].entId, "ENT-1")
  assert.deepStrictEqual(cloudRequests[0].data, { action: "listMine", fcId: "", guestId: "GUEST-1" })

  const warnings = []
  const entity = { _id: "DOC-1", ent_id: "ENT-1", enterprise_name: "青蛙公司", status: "active" }
  const db = {
    command: { or(queries) { return { $or: queries } } },
    collection(name) {
      return {
        doc() {
          return { async get() { return { data: entity } } }
        },
        where() {
          return {
            limit() {
              return {
                async get() {
                  if (name === "fc_entity_operators") {
                    return { data: [{ ent_id: "ENT-1", fc_id: "FC-1", role: "管理员", status: "active" }] }
                  }
                  return { data: [] }
                }
              }
            }
          }
        }
      }
    }
  }
  const fcService = createProfileEntitySwitchService({
    wxApi: {
      getStorageSync() { return { subjectType: "personal", subjectId: "FC-1" } },
      cloud: { async callFunction() { throw new Error("offline") } }
    },
    db,
    activeSubjectService: createActiveSubjectService(),
    getCurrentFcId: () => "FC-1",
    getCurrentGuestId: () => "",
    logger: { warn(...args) { warnings.push(args) } }
  })
  assert.strictEqual((await fcService.listMine())[0].entId, "ENT-1")
  assert.strictEqual(await fcService.verifySubject({ subjectType: "entity", entId: "ENT-1" }), true)
  assert.strictEqual((await fcService.readEntity("ENT-1")).enterprise_name, "青蛙公司")
  assert.strictEqual(warnings.length > 0, true)

  console.log("profile-entity-switch-service tests passed")
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
