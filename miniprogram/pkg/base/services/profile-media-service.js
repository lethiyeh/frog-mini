function normalizeText(value) {
  return String(value || "").trim()
}

function classifyProfileMediaUrl(value) {
  const url = normalizeText(value)
  if (!url) return { type: "empty", url: "" }
  if (/^cloud:\/\//.test(url)) return { type: "cloud", url }
  return { type: "direct", url }
}

function createProfileMediaService(options = {}) {
  const wxApi = options.wxApi
  const logger = options.logger || console

  function resolveDisplayUrl(value, onResolved) {
    const media = classifyProfileMediaUrl(value)
    const resolve = typeof onResolved === "function" ? onResolved : () => {}
    if (media.type !== "cloud" || !wxApi.cloud || typeof wxApi.cloud.getTempFileURL !== "function") {
      resolve(media.url)
      return
    }
    wxApi.cloud.getTempFileURL({
      fileList: [media.url],
      success: response => {
        const item = response && response.fileList && response.fileList[0]
        const tempFileURL = normalizeText(item && item.tempFileURL)
        if (tempFileURL) resolve(tempFileURL)
      },
      fail: error => logger.warn("读取企业 LOGO 预览失败：", error)
    })
  }

  return { resolveDisplayUrl }
}

module.exports = {
  normalizeText,
  classifyProfileMediaUrl,
  createProfileMediaService
}
