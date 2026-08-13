Component({
  properties: {
    sticker: {
      type: Object,
      value: {}
    },
    isSelf: {
      type: Boolean,
      value: false
    },
    deleting: {
      type: Boolean,
      value: false
    }
  },

  methods: {
    handleBackdropTap() {
      this.triggerEvent("close")
    },

    handleDeleteTap() {
      this.triggerEvent("requestdelete")
    },

    stopBodyTap() {}
  }
})
