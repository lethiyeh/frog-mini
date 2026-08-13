Component({
  data: {
    detailTopbarStyle: "",
    detailControlStyle: ""
  },

  properties: {
    visible: {
      type: Boolean,
      value: false
    },
    variant: {
      type: String,
      value: "simple"
    },
    taskTitle: {
      type: String,
      value: ""
    },
    tone: {
      type: String,
      value: "blue"
    },
    rewardText: {
      type: String,
      value: ""
    },
    heroSubtitle: {
      type: String,
      value: ""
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
    titleText: {
      type: String,
      value: ""
    },
    lines: {
      type: Array,
      value: []
    },
    sections: {
      type: Array,
      value: []
    },
    imageSrc: {
      type: String,
      value: "/images/npc/edison.png"
    },
    primaryButtonText: {
      type: String,
      value: "我明白了"
    }
  },

  lifetimes: {
    attached() {
      this.syncTopbarWithMenuButton()
    }
  },

  methods: {
    noop() {},

    syncTopbarWithMenuButton() {
      let systemInfo = {}
      let menuRect = null

      try {
        if (typeof wx.getWindowInfo === "function") {
          systemInfo = wx.getWindowInfo() || {}
        }
      } catch (error) {
        systemInfo = {}
      }

      try {
        if (typeof wx.getMenuButtonBoundingClientRect === "function") {
          menuRect = wx.getMenuButtonBoundingClientRect()
        }
      } catch (error) {
        menuRect = null
      }

      const statusBarHeight = Number(systemInfo.statusBarHeight || 20)
      const menuTop = Number((menuRect && menuRect.top) || (statusBarHeight + 8))
      const menuHeight = Number((menuRect && menuRect.height) || 32)
      const menuWidth = Number((menuRect && menuRect.width) || 96)
      const reserveRight = Math.round(menuWidth + 16)
      const controlSize = Math.round(menuHeight)

      this.setData({
        detailTopbarStyle: [
          `top:${menuTop}px`,
          `padding-right:${reserveRight}px`,
          `height:${menuHeight}px`
        ].join(";"),
        detailControlStyle: [
          `width:${controlSize}px`,
          `height:${controlSize}px`
        ].join(";")
      })
    },

    handleConfirm() {
      this.triggerEvent("confirm")
    },

    handleClose() {
      this.triggerEvent("close")
    }
  }
})
