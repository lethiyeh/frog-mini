const assert = require("assert")
const {
  buildCardCloudRequest,
  createProfileCardCloudService
} = require("../../miniprogram/pkg/base/services/profile-card-cloud-service")

assert.deepStrictEqual(buildCardCloudRequest("partner", "saveBack", {
  subjectId: " ENT-1 ",
  guestId: " GUEST-1 ",
  fileID: " cloud://partner.png ",
  cloudPath: " partner_cards/ENT-1/back.png "
}), {
  name: "merchant_entity_service",
  data: {
    action: "updatePartnerCardBack",
    entId: "ENT-1",
    guestId: "GUEST-1",
    backImageFileId: "cloud://partner.png",
    backImageCloudPath: "partner_cards/ENT-1/back.png"
  }
})
assert.deepStrictEqual(buildCardCloudRequest("partner", "saveSide", {
  subjectId: "ENT-1",
  guestId: "GUEST-1",
  displaySide: "other"
}), {
  name: "merchant_entity_service",
  data: {
    action: "updatePartnerCardDisplaySide",
    entId: "ENT-1",
    guestId: "GUEST-1",
    displaySide: "front"
  }
})
assert.deepStrictEqual(buildCardCloudRequest("opc", "load", {
  subjectId: "FC-1",
  guestId: "MUST-NOT-LEAK"
}), {
  name: "upgradeGuestToFcId",
  data: { action: "getOpcCard", fcId: "FC-1" }
})
assert.strictEqual(buildCardCloudRequest("partner", "load", { subjectId: "ENT-1" }).data.guestId, "")
assert.throws(() => buildCardCloudRequest("other", "load", {}), /unknown profile card cloud kind/)

async function main() {
  const requests = []
  const toasts = []
  const logs = []
  let nextResult = { ok: true }
  let nextError = null
  const wxApi = {
    showToast(value) { toasts.push(value) },
    cloud: {
      async callFunction(request) {
        requests.push(request)
        if (nextError) throw nextError
        return { result: nextResult }
      }
    }
  }
  const service = createProfileCardCloudService({
    wxApi,
    logger: {
      error(...args) { logs.push(["error", ...args]) },
      warn(...args) { logs.push(["warn", ...args]) }
    }
  })

  assert.strictEqual(await service.saveBackImage("opc", {
    subjectId: "FC-1",
    fileID: "cloud://opc.png",
    cloudPath: "opc_cards/FC-1/back.png"
  }), true)
  assert.strictEqual(requests[0].name, "upgradeGuestToFcId")
  assert.strictEqual(requests[0].data.action, "updateOpcCardBack")

  nextResult = { ok: false, message: "无权限" }
  assert.strictEqual(await service.saveBackImage("partner", {
    subjectId: "ENT-1",
    guestId: "GUEST-1",
    fileID: "cloud://partner.png"
  }), false)
  assert.deepStrictEqual(toasts.pop(), { title: "无权限", icon: "none" })

  nextResult = { ok: true, card: { displaySide: "back" } }
  const card = await service.loadCard("partner", { subjectId: "ENT-1", guestId: "GUEST-1" })
  assert.deepStrictEqual(card, { displaySide: "back" })
  assert.strictEqual(requests[2].data.action, "getPartnerCard")

  nextResult = { ok: true }
  assert.strictEqual(await service.saveDisplaySide("opc", {
    subjectId: "FC-1",
    displaySide: "back"
  }), true)
  assert.strictEqual(requests[3].data.action, "updateOpcCardDisplaySide")

  nextError = new Error("network")
  assert.strictEqual(await service.loadCard("opc", { subjectId: "FC-1" }), null)
  assert.strictEqual(logs[0][0], "warn")
  assert.strictEqual(await service.saveBackImage("opc", { subjectId: "", fileID: "x" }), false)
  console.log("profile-card-cloud-service tests passed")
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
