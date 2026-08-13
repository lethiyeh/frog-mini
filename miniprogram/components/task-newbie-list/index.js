Component({
  properties: {
    items: {
      type: Array,
      value: []
    }
  },

  methods: {
    vibrateLight() {
      if (typeof wx === "undefined" || typeof wx.vibrateShort !== "function") return

      try {
        wx.vibrateShort({
          type: "medium"
        })
      } catch (error) {
        wx.vibrateShort()
      }
    },

    handleItemTap(e) {
      const index = Number(e.currentTarget.dataset.index)
      const item = (this.data.items || [])[index]
      if (!item) return

      this.vibrateLight()

      this.triggerEvent("itemtap", {
        item,
        index
      })
    },

    handleRestartTap(e) {
      const index = Number(e.currentTarget.dataset.index)
      const item = (this.data.items || [])[index]
      if (!item || !item.canRestart) return

      this.vibrateLight()

      this.triggerEvent("restarttask", {
        item,
        index
      })
    }
  }
})
