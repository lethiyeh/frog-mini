function triggerLightHaptic() {
  if (!wx || typeof wx.vibrateShort !== "function") return

  try {
    wx.vibrateShort({ type: "medium" })
  } catch (error) {
    try {
      wx.vibrateShort()
    } catch (fallbackError) {
      // Ignore haptic failures in unsupported environments.
    }
  }
}

Component({
  data: {
    selected: 0,
    theme: "light",
    isSwitching: false,
    list: [
      {
        pagePath: "/pages/treasure/treasure",
        iconPath: "/images/tabbar/treasure.png",
        text: ""
      },
      {
        pagePath: "/pages/radar/radar",
        iconPath: "/images/tabbar/radar.png",
        text: ""
      },
      {
        pagePath: "/pages/bubble/bubble",
        iconPath: "/images/tabbar/bubble.png",
        text: ""
      },
      {
        pagePath: "/pages/task/task",
        iconPath: "/images/tabbar/task.png",
        text: ""
      },
      {
        pagePath: "/pages/base/base",
        iconPath: "/images/tabbar/base.png",
        text: ""
      }
    ]
  },

  methods: {
    setTabState(options = {}) {
      const nextData = {}

      if (Number.isInteger(options.selected) && options.selected >= -1) {
        nextData.selected = options.selected
      }

      if (typeof options.theme === "string" && options.theme.trim()) {
        nextData.theme = options.theme.trim()
      }

      if (Object.keys(nextData).length) {
        this.setData(nextData)
      }
    },

    isTabPage(path) {
      const list = Array.isArray(this.data.list) ? this.data.list : []
      return list.some(item => String(item.pagePath || "").trim() === path)
    },

    getCurrentRoute() {
      try {
        const pages = getCurrentPages()
        const current = pages[pages.length - 1]
        return current && current.route ? `/${current.route}` : ""
      } catch (error) {
        return ""
      }
    },

    switchTab(e) {
      const index = Number(e.currentTarget.dataset.index)
      const path = String(e.currentTarget.dataset.path || "").trim()

      if (!path) return
      if (this.data.isSwitching) return

      triggerLightHaptic()

      const currentRoute = this.getCurrentRoute()
      const currentIsTabPage = this.isTabPage(currentRoute)
      const targetIsSameAsCurrent = currentRoute === path

      if (currentIsTabPage && index === this.data.selected) return
      if (!currentIsTabPage && targetIsSameAsCurrent) return

      this.setData({
        isSwitching: true
      })

      const done = () => {
        setTimeout(() => {
          this.setData({
            isSwitching: false
          })
        }, 220)
      }

      const fail = error => {
        console.error("custom-tab-bar navigation failed:", error)
        this.setData({
          isSwitching: false
        })
      }

      if (currentIsTabPage) {
        wx.switchTab({
          url: path,
          success: done,
          fail
        })
        return
      }

      wx.reLaunch({
        url: path,
        success: done,
        fail
      })
    }
  }
})
