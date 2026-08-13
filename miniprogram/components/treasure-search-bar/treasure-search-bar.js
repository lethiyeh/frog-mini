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
    placeholder: {
      type: String,
      value: "搜索宝藏 / 店铺 / 关键词"
    },
    value: {
      type: String,
      value: ""
    },
    searchFocus: {
      type: Boolean,
      value: false
    }
  },

  methods: {
    handleInput(event) {
      const keyword = String((event.detail && event.detail.value) || "")
      this.triggerEvent("input", { keyword })
    },

    handleConfirm(event) {
      const keyword = String((event.detail && event.detail.value) || this.data.value || "")
      triggerLightHaptic()
      this.triggerEvent("search", { keyword })
    },

    tapSearch() {
      triggerLightHaptic()
      this.triggerEvent("search", { keyword: this.data.value || "" })
    },

    clearSearch() {
      triggerLightHaptic()
      this.triggerEvent("input", { keyword: "" })
      this.triggerEvent("clear")
    }
  }
})
