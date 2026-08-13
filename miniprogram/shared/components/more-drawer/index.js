Component({
  properties: {
    visible: {
      type: Boolean,
      value: true
    },
    open: {
      type: Boolean,
      value: false
    },
    theme: {
      type: String,
      value: "light"
    },
    variant: {
      type: String,
      value: "tabbar"
    }
  },

  methods: {
    handleMaskTap() {
      this.triggerEvent("close")
    },

    stopTap() {},

    handleItemTap(e) {
      const type = String(e.currentTarget.dataset.type || "").trim()
      this.triggerEvent("select", { type })
    }
  }
})
