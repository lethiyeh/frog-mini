Component({
  properties: {
    items: {
      type: Array,
      value: []
    },
    currentKey: {
      type: String,
      value: ""
    },
    variant: {
      type: String,
      value: "line"
    }
  },

  methods: {
    handleTap(e) {
      const key = String(e.currentTarget.dataset.key || "").trim()
      if (!key) return

      this.triggerEvent("change", { key })
    }
  }
})