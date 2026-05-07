Component({
  properties: {
    panelTag: {
      type: String,
      value: "IDENTITY PANEL"
    },
    panelState: {
      type: String,
      value: "WAITING"
    },
    title: {
      type: String,
      value: ""
    },
    statusText: {
      type: String,
      value: ""
    },
    statusDesc: {
      type: String,
      value: ""
    },
    verified: {
      type: Boolean,
      value: false
    },
    buttonText: {
      type: String,
      value: ""
    },
    buttonSubText: {
      type: String,
      value: ""
    }
  },

  methods: {
    handlePrimaryTap() {
      this.triggerEvent("primarytap")
    }
  }
})