const INTRO_DISABLED_KEY = "fc_bubble_intro_disabled"
const KEDOU_AVATAR_FILE_ID = "/images/npc/kedou.png"

function triggerLightHaptic() {
  if (!wx || typeof wx.vibrateShort !== "function") return

  try {
    wx.vibrateShort({ type: "medium" })
  } catch (error) {
    try {
      wx.vibrateShort()
    } catch (fallbackError) {
      // Ignore haptic failures in unsupported environments.
    }
  }
}

Page({
  data: {
    tadpoleAvatarUrl: KEDOU_AVATAR_FILE_ID
  },

  closeOnce() {
    wx.navigateBack({
      fail: () => {
        wx.reLaunch({
          url: "/pages/bubble/bubble"
        })
      }
    })
  },

  goWrite() {
    triggerLightHaptic()
    wx.redirectTo({
      url: "/pkgBubble/pages/bubble_publish/bubble_publish"
    })
  },

  disableIntro() {
    try {
      wx.setStorageSync(INTRO_DISABLED_KEY, true)
    } catch (error) {
      // The user can still continue this time even if local storage is unavailable.
    }

    this.goWrite()
  }
})
