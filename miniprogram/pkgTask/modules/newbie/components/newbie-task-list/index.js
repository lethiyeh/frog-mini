Component({
  properties: {
    items: {
      type: Array,
      value: []
    },
    restartTitle: {
      type: String,
      value: "重新开启新手教学"
    }
  },

  methods: {
    handleItemTap(e) {
      const index = Number(e.currentTarget.dataset.index)
      const item = (this.data.items || [])[index]
      if (!item) return

      this.triggerEvent("itemtap", {
        item,
        index
      })
    },

    handleRestartTap() {
      this.triggerEvent("restarttap")
    }
  }
})