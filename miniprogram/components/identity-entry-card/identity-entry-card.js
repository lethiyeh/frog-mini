Component({
  properties: {
    title: {
      type: String,
      value: ""
    },
    desc: {
      type: String,
      value: ""
    },
    actionText: {
      type: String,
      value: ""
    },
    actionType: {
      type: String,
      value: "default"
    },
    iconText: {
      type: String,
      value: "◎"
    },
    iconTone: {
      type: String,
      value: "gray"
    }
  },

  methods: {
    handleTap() {
      this.triggerEvent("cardtap")
    }
  }
})