Component({
  properties: {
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
    mode: {
      type: String,
      value: "personal"
    },
    hasCustomerManagementTodo: {
      type: Boolean,
      value: false
    },
    relationshipInviteVisible: {
      type: Boolean,
      value: false
    },
    showIdentitySwitch: {
      type: Boolean,
      value: false
    },
    identitySwitchLabel: {
      type: String,
      value: "切换身份"
    }
  },

  methods: {
    handleCloseTap() {
      this.triggerEvent("close")
    },

    handleActionTap(event) {
      this.triggerEvent("action", {
        action: String(event.currentTarget.dataset.action || "")
      })
    },

    handleIdentitySwitchTap() {
      this.triggerEvent("identityswitch")
    },

    handleLogoutTap() {
      this.triggerEvent("logout")
    },

    stopTap() {}
  }
})
