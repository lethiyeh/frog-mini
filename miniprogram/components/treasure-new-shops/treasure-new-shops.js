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
    shops: {
      type: Array,
      value: []
    }
  },

  methods: {
    handleTap(e) {
      const item = e.currentTarget.dataset.item || {}
      triggerLightHaptic()

      this.triggerEvent("shoptap", {
        id: item.id || "",
        name: item.name || ""
      })
    },

    refreshTap() {
      triggerLightHaptic()
      this.triggerEvent("refreshtap")
    }
  }
})
