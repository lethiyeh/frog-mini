const CHARLES_AVATAR_FILE_ID = "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/plain/charlie.png"
const CHARLES_AVATAR_CACHE_KEY = "fc_charles_plain_avatar_temp_url"
const CHARLES_AVATAR_CACHE_TIME_KEY = "fc_charles_plain_avatar_temp_url_time"
const CHARLES_AVATAR_CACHE_TTL = 6 * 60 * 60 * 1000

function getCachedCharlesAvatarUrl() {
  try {
    const cachedUrl = String(wx.getStorageSync(CHARLES_AVATAR_CACHE_KEY) || "").trim()
    const cachedAt = Number(wx.getStorageSync(CHARLES_AVATAR_CACHE_TIME_KEY) || 0)

    if (cachedUrl && Date.now() - cachedAt < CHARLES_AVATAR_CACHE_TTL) {
      return cachedUrl
    }
  } catch (error) {}

  return ""
}

function warmCharlesAvatarUrl() {
  if (!wx.cloud || typeof wx.cloud.getTempFileURL !== "function") return
  if (getCachedCharlesAvatarUrl()) return

  wx.cloud.getTempFileURL({
    fileList: [CHARLES_AVATAR_FILE_ID],
    success: res => {
      const file = res && res.fileList && res.fileList[0]
      const tempFileURL = String((file && file.tempFileURL) || "").trim()
      if (!tempFileURL) return

      wx.setStorageSync(CHARLES_AVATAR_CACHE_KEY, tempFileURL)
      wx.setStorageSync(CHARLES_AVATAR_CACHE_TIME_KEY, Date.now())
    },
    fail: () => {}
  })
}

Page({
  onLoad(options = {}) {
    warmCharlesAvatarUrl()

    const query = []
    const fromAccountLogin = String(options.fromAccountLogin || "").trim()

    if (fromAccountLogin) {
      query.push(`fromAccountLogin=${encodeURIComponent(fromAccountLogin)}`)
    }

    this.bridgeUrl = `/pkg/base/account_login/account_login${query.length ? `?${query.join("&")}` : ""}`
  },

  onReady() {
    const url = this.bridgeUrl || "/pkg/base/account_login/account_login"

    wx.redirectTo({
      url,
      fail: () => {
        wx.reLaunch({
          url
        })
      }
    })
  }
})
