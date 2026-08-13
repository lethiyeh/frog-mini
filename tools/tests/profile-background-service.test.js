const assert = require("assert")
const {
  buildBackgroundCloudPath,
  createProfileBackgroundService
} = require("../../miniprogram/pkg/base/services/profile-background-service")

assert.strictEqual(
  buildBackgroundCloudPath("partner", "ENT-1", "C:/photo.PNG", 1000),
  "profile-backgrounds/entity/ENT-1/1000.png"
)
assert.strictEqual(
  buildBackgroundCloudPath("personal", "FC-1", "photo", 2000),
  "profile-backgrounds/personal/FC-1/2000.photo"
)
assert.strictEqual(buildBackgroundCloudPath("personal", "", "photo.jpg", 1), "")

async function main() {
  const calls = []
  const updates = []
  const loading = []
  let uploadRequest
  let selectedPath = ""
  let uploadedFileID = null
  let partnerResult = { ok: true }
  const profile = { _id: "PROFILE-1", fc_id: "FC-1" }
  const wxApi = {
    chooseMedia(config) {
      config.success({ tempFiles: [{ tempFilePath: " C:/selected.jpg " }] })
    },
    showLoading(value) { loading.push(["show", value]) },
    hideLoading() { loading.push(["hide"]) },
    showToast(value) { calls.push(["toast", value]) },
    cloud: {
      uploadFile(config) { uploadRequest = config },
      async callFunction(request) {
        calls.push(["call", request])
        return { result: partnerResult }
      }
    }
  }
  const db = {
    collection(name) {
      return {
        where(query) {
          calls.push(["where", name, query])
          return { async get() { return { data: [profile] } } }
        },
        doc(id) {
          return {
            async update(request) { updates.push([name, id, request]) }
          }
        }
      }
    }
  }
  const fixedDate = new Date("2026-08-08T00:00:00Z")
  const service = createProfileBackgroundService({
    wxApi,
    db,
    now: () => 1234,
    createDate: () => fixedDate
  })

  service.chooseImage(path => { selectedPath = path })
  assert.strictEqual(selectedPath, "C:/selected.jpg")

  const uploadStates = []
  assert.strictEqual(service.uploadImage({
    kind: "partner",
    subjectId: "ENT-1",
    filePath: "C:/background.JPG",
    setUploading: value => uploadStates.push(value),
    onUploaded: value => { uploadedFileID = value }
  }), true)
  assert.strictEqual(uploadRequest.cloudPath, "profile-backgrounds/entity/ENT-1/1234.jpg")
  uploadRequest.success({ fileID: " cloud://background.jpg " })
  assert.strictEqual(uploadedFileID, "cloud://background.jpg")
  uploadRequest.complete()
  assert.deepStrictEqual(uploadStates, [true, false])
  assert.deepStrictEqual(loading.map(item => item[0]), ["show", "hide"])

  assert.strictEqual(await service.savePartnerBackground({
    entId: " ENT-1 ", guestId: " GUEST-1 ", imageUrl: " cloud://background.jpg "
  }), true)
  assert.deepStrictEqual(calls.find(item => item[0] === "call")[1], {
    name: "merchant_entity_service",
    data: {
      action: "updateProfileBackground",
      entId: "ENT-1",
      backgroundImageUrl: "cloud://background.jpg",
      backgroundColor: "#003C24",
      guestId: "GUEST-1"
    }
  })

  assert.strictEqual(await service.savePersonalBackground({ fcId: "FC-1", imageUrl: "" }), true)
  assert.deepStrictEqual(updates[0], ["fc_user_profiles", "PROFILE-1", {
    data: {
      profile_background_type: "color",
      profile_background_image_url: "",
      profile_background_color: "#003C24",
      updated_at: fixedDate
    }
  }])

  partnerResult = { ok: false, message: "无权限" }
  await assert.rejects(() => service.savePartnerBackground({ entId: "ENT-2" }), /无权限/)
  console.log("profile-background-service tests passed")
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
