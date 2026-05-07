Component({
  properties: {
    visible: {
      type: Boolean,
      value: false
    },
    mark: {
      type: String,
      value: "FROG COMM"
    },
    nameText: {
      type: String,
      value: "Edison"
    },
    suffixText: {
      type: String,
      value: "的邀请"
    },
    lines: {
      type: Array,
      value: []
    },
    imageSrc: {
      type: String,
      value: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/plain/edison.png"
    },
    primaryButtonText: {
      type: String,
      value: "我明白了"
    }
  },

  methods: {
    noop() {},

    handleConfirm() {
      this.triggerEvent("confirm")
    },

    handleClose() {
      this.triggerEvent("close")
    }
  }
})