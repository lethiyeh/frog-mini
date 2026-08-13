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
    items: {
      type: Array,
      value: []
    }
  },

  data: {
    sponsorBanners: [],
    currentIndex: 0
  },

  observers: {
    items(items) {
      const list = Array.isArray(items) ? items : []
      this.setData({
        sponsorBanners: list
      })
    }
  },

  methods: {
    handleSwiperChange(e) {
      const current = Number(e.detail && e.detail.current)
      if (!Number.isFinite(current)) return

      this.setData({
        currentIndex: current
      })
    },

    handleTap(e) {
      triggerLightHaptic()

      const { code, title } = e.currentTarget.dataset || {}
      this.triggerEvent("featuredtap", {
        code: code || "",
        title: title || ""
      })
    }
  }
})
