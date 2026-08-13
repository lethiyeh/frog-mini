Component({
  properties: {
    messageCount: {
      type: Number,
      value: 0
    },
    searchValue: {
      type: String,
      value: ""
    },
    searchFocus: {
      type: Boolean,
      value: false
    }
  },

  methods: {
    handleSearchInput(event) {
      this.triggerEvent("searchinput", event.detail || {})
    },

    tapSearch(event) {
      this.triggerEvent("search", event.detail || {})
    },

    clearSearch() {
      this.triggerEvent("clearsearch")
    }
  }
})
