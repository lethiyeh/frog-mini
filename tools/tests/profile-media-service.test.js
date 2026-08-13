const assert = require("assert")
const {
  classifyProfileMediaUrl,
  createProfileMediaService
} = require("../../miniprogram/pkg/base/services/profile-media-service")

assert.deepStrictEqual(classifyProfileMediaUrl(""), { type: "empty", url: "" })
assert.deepStrictEqual(classifyProfileMediaUrl(" cloud://avatar.png "), {
  type: "cloud",
  url: "cloud://avatar.png"
})
assert.deepStrictEqual(classifyProfileMediaUrl(" https://example.com/a.png "), {
  type: "direct",
  url: "https://example.com/a.png"
})

const warnings = []
let request
const service = createProfileMediaService({
  wxApi: {
    cloud: {
      getTempFileURL(value) { request = value }
    }
  },
  logger: { warn(...args) { warnings.push(args) } }
})

let resolved = "unset"
service.resolveDisplayUrl(" /images/avatar.png ", value => { resolved = value })
assert.strictEqual(resolved, "/images/avatar.png")
service.resolveDisplayUrl("", value => { resolved = value })
assert.strictEqual(resolved, "")

resolved = "pending"
service.resolveDisplayUrl("cloud://avatar.png", value => { resolved = value })
assert.deepStrictEqual(request.fileList, ["cloud://avatar.png"])
request.success({ fileList: [{ tempFileURL: " https://temp/avatar.png " }] })
assert.strictEqual(resolved, "https://temp/avatar.png")

resolved = "unchanged"
service.resolveDisplayUrl("cloud://missing.png", value => { resolved = value })
request.success({ fileList: [{}] })
assert.strictEqual(resolved, "unchanged")
request.fail(new Error("network"))
assert.strictEqual(warnings.length, 1)

const fallbackService = createProfileMediaService({ wxApi: { cloud: {} } })
fallbackService.resolveDisplayUrl("cloud://fallback.png", value => { resolved = value })
assert.strictEqual(resolved, "cloud://fallback.png")

console.log("profile-media-service tests passed")
