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

Component({
  properties: {
    title: {
      type: String,
      value: ""
    },
    showBack: {
      type: Boolean,
      value: false
    },
    mode: {
      type: String,
      value: "detail" // detail / hub
    },
    backMode: {
      type: String,
      value: "navigateBack" // navigateBack / switchTab / navigateTo / reLaunch / custom
    },
    backUrl: {
      type: String,
      value: ""
    },
    background: {
      type: String,
      value: "#f5f8f2"
    }
  },

  data: {
    statusBarHeight: 20
  },

  lifetimes: {
    attached() {
      try {
        const info = wx.getWindowInfo ? wx.getWindowInfo() : null
        const appInfo = wx.getAppBaseInfo ? wx.getAppBaseInfo() : null

        this.setData({
          statusBarHeight: (info && info.statusBarHeight) || (appInfo && appInfo.statusBarHeight) || 20
        })
      } catch (err) {
        this.setData({
          statusBarHeight: 20
        })
      }
    }
  },

  methods: {
    onBackTap() {
      const { backMode, backUrl } = this.data
      triggerLightHaptic()
      this.triggerEvent("back")

      if (backMode === "custom") {
        return
      }

      if (backMode === "switchTab" && backUrl) {
        wx.switchTab({ url: backUrl })
        return
      }

      if (backMode === "navigateTo" && backUrl) {
        wx.navigateTo({ url: backUrl })
        return
      }

      if (backMode === "reLaunch" && backUrl) {
        wx.reLaunch({ url: backUrl })
        return
      }

      const pages = getCurrentPages()
      if (pages.length > 1) {
        wx.navigateBack({ delta: 1 })
      } else if (backUrl) {
        wx.navigateTo({ url: backUrl })
      }
    }
  }
})
