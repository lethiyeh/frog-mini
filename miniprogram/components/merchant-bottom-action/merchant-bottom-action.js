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
    primaryText: {
      type: String,
      value: "确认"
    },
    secondaryText: {
      type: String,
      value: ""
    }
  },

  methods: {
    handlePrimaryTap() {
      triggerLightHaptic()
      this.triggerEvent("primarytap")
    },

    handleSecondaryTap() {
      triggerLightHaptic()
      this.triggerEvent("secondarytap")
    }
  }
})
