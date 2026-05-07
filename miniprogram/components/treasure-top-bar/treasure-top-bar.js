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
    messageCount: {
      type: Number,
      value: 0
    },
    cartCount: {
      type: Number,
      value: 0
    },
    searchValue: {
      type: String,
      value: ""
    }
  },

  methods: {
    handleSearchInput(event) {
      this.triggerEvent("searchinput", event.detail || {})
    },

    tapSearch(event) {
      this.triggerEvent("search", event.detail || {})
    },

    clearSearch() {
      this.triggerEvent("clearsearch")
    },

    handleMessageTap() {
      triggerLightHaptic()
      this.triggerEvent("message")
    },

    handleCartTap() {
      triggerLightHaptic()
      this.triggerEvent("cart")
    }
  }
})
