Component({
  properties: {
    kind: { type: String, value: "opc" },
    flipped: { type: Boolean, value: false },
    backImageUrl: { type: String, value: "" },
    uploading: { type: Boolean, value: false },
    subjectId: { type: String, value: "" },
    joinedDate: { type: String, value: "" },
    isSelf: { type: Boolean, value: false }
  },
  methods: {
    handleFlip() {
      this.triggerEvent("flip")
    },
    handleChoose() {
      this.triggerEvent("choose")
    }
  }
})
