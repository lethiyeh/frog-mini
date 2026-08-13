const assert = require("assert")
const { createProfileCardUploadService } = require("../../miniprogram/pkg/base/services/profile-card-upload-service")

async function main() {
  const storage = {}
  const toasts = []
  const statePatches = []
  let navigation
  let uploadRequest
  let croppedPath = ""
  const wxApi = {
    setStorageSync(key, value) { storage[key] = value },
    navigateTo(value) { navigation = value },
    chooseMedia(config) {
      config.success({ tempFiles: [{ tempFilePath: " C:/partner.png " }] })
    },
    showToast(value) { toasts.push(value) },
    cloud: {
      uploadFile(config) { uploadRequest = config }
    }
  }
  const service = createProfileCardUploadService({
    wxApi,
    now: () => 1000,
    random: () => 0.1234,
    logger: { error() {} }
  })

  service.chooseAndCrop("partner", value => { croppedPath = value })
  assert.strictEqual(storage.pkgbase_image_crop_payload.sourcePath, "C:/partner.png")
  assert.strictEqual(storage.pkgbase_image_crop_payload.cropWidth, 159)
  assert.strictEqual(navigation.url, "/pkgBase/pages/image_cropper/image_cropper")
  navigation.events.cropdone({ tempFilePath: " C:/cropped.png " })
  assert.strictEqual(croppedPath, "C:/cropped.png")

  const savedCalls = []
  const sideCalls = []
  assert.strictEqual(service.uploadBackImage({ kind: "partner", subjectId: "ENT-1", filePath: "C:/card.PNG",
    setData: patch => statePatches.push(patch),
    saveBackImage: async (...args) => { savedCalls.push(args); return true },
    saveDisplaySide: async side => { sideCalls.push(side); return true }
  }), true)
  assert.deepStrictEqual(statePatches[0], { partnerPassportBackUploading: true })
  assert.strictEqual(uploadRequest.cloudPath, "partner_cards/ENT-1/back/1000-1234.png")
  await uploadRequest.success({ fileID: " cloud://partner.png " })
  assert.deepStrictEqual(savedCalls[0], ["cloud://partner.png", uploadRequest.cloudPath])
  assert.deepStrictEqual(sideCalls, ["back"])
  assert.strictEqual(statePatches[1].partnerPassportBackImageUrl, "cloud://partner.png")
  assert.deepStrictEqual(toasts.pop(), { title: "已保存", icon: "success" })
  uploadRequest.complete()
  assert.deepStrictEqual(statePatches.pop(), { partnerPassportBackUploading: false })

  const fallbackPaths = []
  const fallbackWx = {
    setStorageSync() {},
    navigateTo() {},
    chooseImage(config) {
      fallbackPaths.push(config.sourceType)
      config.success({ tempFilePaths: ["C:/fallback.jpg"] })
    }
  }
  createProfileCardUploadService({ wxApi: fallbackWx }).chooseAndCrop("opc")
  assert.deepStrictEqual(fallbackPaths, [["album", "camera"]])

  assert.strictEqual(service.uploadBackImage({ kind: "opc", subjectId: "", filePath: "x.png" }), false)
  console.log("profile-card-upload-service tests passed")
}

main().catch(error => {
  console.error(error)
  process.exitCode = 1
})
