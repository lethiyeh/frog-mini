function normalizeText(value) {
  return String(value || "").trim()
}

function buildBackgroundCloudPath(kind, subjectId, filePath, nowMs) {
  const id = normalizeText(subjectId)
  const path = normalizeText(filePath)
  if (!id || !path) return ""
  const suffix = (path.split(".").pop() || "jpg").toLowerCase()
  return `profile-backgrounds/${kind === "partner" ? "entity" : "personal"}/${id}/${Number(nowMs)}.${suffix}`
}

function createProfileBackgroundService(options = {}) {
  const wxApi = options.wxApi
  const db = options.db
  const userProfilesCollection = options.userProfilesCollection || "fc_user_profiles"
  const merchantServiceName = options.merchantServiceName || "merchant_entity_service"
  const now = options.now || Date.now
  const createDate = options.createDate || (() => new Date())

  function chooseImage(onSelected) {
    wxApi.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: res => {
        const file = (res.tempFiles && res.tempFiles[0]) || {}
        const filePath = normalizeText(file.tempFilePath)
        if (filePath && typeof onSelected === "function") onSelected(filePath)
      }
    })
  }

  function uploadImage(values = {}) {
    const kind = values.kind === "partner" ? "partner" : "personal"
    const filePath = normalizeText(values.filePath)
    const cloudPath = buildBackgroundCloudPath(kind, values.subjectId, filePath, now())
    if (!cloudPath) return false
    const setUploading = typeof values.setUploading === "function" ? values.setUploading : () => {}
    setUploading(true)
    wxApi.showLoading({ title: "上传中..." })
    wxApi.cloud.uploadFile({
      cloudPath,
      filePath,
      success: res => {
        const fileID = normalizeText(res && res.fileID)
        if (typeof values.onUploaded === "function") values.onUploaded(fileID)
      },
      fail: () => wxApi.showToast({ title: "上传失败", icon: "none" }),
      complete: () => {
        wxApi.hideLoading()
        setUploading(false)
      }
    })
    return true
  }

  async function savePartnerBackground(values = {}) {
    const response = await wxApi.cloud.callFunction({
      name: merchantServiceName,
      data: {
        action: "updateProfileBackground",
        entId: normalizeText(values.entId),
        backgroundImageUrl: normalizeText(values.imageUrl),
        backgroundColor: "#003C24",
        guestId: normalizeText(values.guestId)
      }
    })
    const result = response && response.result
    if (!result || !result.ok) throw new Error((result && result.message) || "保存失败")
    return true
  }

  async function savePersonalBackground(values = {}) {
    const fcId = normalizeText(values.fcId)
    const imageUrl = normalizeText(values.imageUrl)
    const result = await db.collection(userProfilesCollection).where({ fc_id: fcId }).get()
    const profile = result && result.data && result.data[0]
    if (!profile) throw new Error("个人资料不存在")
    await db.collection(userProfilesCollection).doc(profile._id).update({
      data: {
        profile_background_type: imageUrl ? "image" : "color",
        profile_background_image_url: imageUrl,
        profile_background_color: "#003C24",
        updated_at: createDate()
      }
    })
    return true
  }

  return { chooseImage, uploadImage, savePartnerBackground, savePersonalBackground }
}

module.exports = {
  normalizeText,
  buildBackgroundCloudPath,
  createProfileBackgroundService
}
