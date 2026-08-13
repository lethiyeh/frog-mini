const {
  normalizeText,
  getCardConfig,
  buildCardCropPayload,
  buildCardCloudPath,
  buildCardStatePatch
} = require("./profile-card-model")

function createProfileCardUploadService(options = {}) {
  const wxApi = options.wxApi
  const now = options.now || Date.now
  const random = options.random || Math.random
  const logger = options.logger || console

  function chooseAndCrop(kind, onCropped) {
    const handleFilePath = tempFilePath => {
      const safePath = normalizeText(tempFilePath)
      if (!safePath) return
      wxApi.setStorageSync("pkgbase_image_crop_payload", buildCardCropPayload(kind, safePath))
      wxApi.navigateTo({
        url: "/pkgBase/pages/image_cropper/image_cropper",
        events: {
          cropdone: data => {
            const croppedPath = normalizeText(data && data.tempFilePath)
            if (croppedPath && typeof onCropped === "function") onCropped(croppedPath)
          }
        }
      })
    }

    if (typeof wxApi.chooseMedia === "function") {
      wxApi.chooseMedia({
        count: 1,
        mediaType: ["image"],
        sourceType: ["album", "camera"],
        success: res => {
          const file = (res.tempFiles && res.tempFiles[0]) || {}
          handleFilePath(file.tempFilePath)
        }
      })
      return
    }
    wxApi.chooseImage({
      count: 1,
      sourceType: ["album", "camera"],
      success: res => handleFilePath(res.tempFilePaths && res.tempFilePaths[0])
    })
  }

  function uploadBackImage(config = {}) {
    const kind = config.kind
    const safePath = normalizeText(config.filePath)
    const subjectId = normalizeText(config.subjectId)
    if (!safePath || !subjectId) return false

    const { prefix } = getCardConfig(kind)
    const cloudPath = buildCardCloudPath(kind, subjectId, safePath, now(), random())
    const setData = typeof config.setData === "function" ? config.setData : () => {}
    setData({ [`${prefix}BackUploading`]: true })
    wxApi.cloud.uploadFile({
      cloudPath,
      filePath: safePath,
      success: async res => {
        const fileID = normalizeText(res && res.fileID)
        if (!fileID) {
          wxApi.showToast({ title: "上传失败", icon: "none" })
          return
        }
        const saved = await config.saveBackImage(fileID, cloudPath)
        if (!saved) return
        setData(buildCardStatePatch(kind, {
          backImageFileId: fileID,
          displaySide: "back"
        }))
        if (typeof config.saveDisplaySide === "function") {
          await config.saveDisplaySide("back")
        }
        wxApi.showToast({ title: "已保存", icon: "success" })
      },
      fail: error => {
        logger.error(config.uploadErrorLabel || "上传卡片背面图失败：", error)
        wxApi.showToast({ title: "上传失败", icon: "none" })
      },
      complete: () => setData({ [`${prefix}BackUploading`]: false })
    })
    return true
  }

  return { chooseAndCrop, uploadBackImage }
}

module.exports = { createProfileCardUploadService }
