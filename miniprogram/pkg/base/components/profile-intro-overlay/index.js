Component({
  properties: {
    mode: {
      type: String,
      value: "editor"
    },
    navBarHeight: {
      type: Number,
      value: 0
    },
    navMenuTop: {
      type: Number,
      value: 0
    },
    navMenuHeight: {
      type: Number,
      value: 0
    },
    navTitle: {
      type: String,
      value: "编辑简介"
    },
    titleValue: {
      type: String,
      value: ""
    },
    titlePlaceholder: {
      type: String,
      value: "关于我们"
    },
    contentValue: {
      type: String,
      value: ""
    },
    contentPlaceholder: {
      type: String,
      value: ""
    },
    contentLength: {
      type: Number,
      value: 0
    },
    saving: {
      type: Boolean,
      value: false
    }
  },

  methods: {
    handleCloseTap() {
      this.triggerEvent("close")
    },

    handleTitleInput(event) {
      this.triggerEvent("titleinput", {
        value: String((event.detail && event.detail.value) || "")
      })
    },

    handleContentInput(event) {
      this.triggerEvent("contentinput", {
        value: String((event.detail && event.detail.value) || "")
      })
    },

    handleSaveTap() {
      this.triggerEvent("save")
    }
  }
})
