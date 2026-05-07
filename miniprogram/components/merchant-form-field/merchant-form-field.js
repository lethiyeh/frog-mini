Component({
  properties: {
    label: {
      type: String,
      value: ""
    },
    value: {
      type: String,
      value: ""
    },
    placeholder: {
      type: String,
      value: ""
    },
    field: {
      type: String,
      value: ""
    },
    type: {
      type: String,
      value: "text"
    },
    maxlength: {
      type: Number,
      value: 140
    },
    textarea: {
      type: Boolean,
      value: false
    }
  },

  methods: {
    handleInput(e) {
      this.triggerEvent("fieldinput", {
        field: this.data.field,
        value: e.detail.value
      })
    }
  }
})
