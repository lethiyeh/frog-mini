Component({
  properties: {
    recipientName: {
      type: String,
      value: ""
    },
    message: {
      type: String,
      value: ""
    },
    sending: {
      type: Boolean,
      value: false
    }
  },

  methods: {
    handleBackdropTap() {
      this.triggerEvent("close")
    },

    handleInput(event) {
      this.triggerEvent("input", {
        value: String((event.detail && event.detail.value) || "")
      })
    },

    handleSubmitTap() {
      this.triggerEvent("submit")
    },

    stopPanelTap() {}
  }
})
