Component({
  properties: {
    items: {
      type: Array,
      value: []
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

    handleRestartTap(e) {
      const index = Number(e.currentTarget.dataset.index)
      const item = (this.data.items || [])[index]
      if (!item || !item.canRestart) return

      this.triggerEvent("restarttask", {
        item,
        index
      })
    }
  }
})
