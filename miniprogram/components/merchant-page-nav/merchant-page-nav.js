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
    }
  },

  methods: {
    handleBackTap() {
      triggerLightHaptic()
      this.triggerEvent("backtap")
    }
  }
})
