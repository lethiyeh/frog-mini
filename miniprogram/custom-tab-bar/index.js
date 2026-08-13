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

const NAVIGATION_LOCK_TIMEOUT = 1500
const DRAWER_MASK_GESTURE_GUARD = 80

Component({
  properties: {
    selectedIndex: {
      type: Number,
      value: -1,
      observer(value) {
        const nextIndex = Number(value)
        if (!Number.isInteger(nextIndex) || nextIndex < 0 || nextIndex > 4) return
        if (Number(this.data.selected) === nextIndex) return
        this.setData({ selected: nextIndex })
      }
    }
  },

  lifetimes: {
    detached() {
      this.clearNavigationLockTimer()
    }
  },

  data: {
    hidden: false,
    selected: 0,
    theme: "light",
    isSwitching: false,
    drawerOpen: false,
    list: [
      {
        pagePath: "/pages/task/task",
        dualIconPath: "/images/tabbar/task-idle.svg",
        dualSelectedIconPath: "/images/tabbar/task-active.svg",
        text: "做任务"
      },
      {
        pagePath: "/pages/treasure/treasure",
        dualIconPath: "/images/tabbar/treasure-idle.svg",
        dualSelectedIconPath: "/images/tabbar/treasure-active.svg",
        text: "找商品"
      },
      {
        pagePath: "/pages/bubble/bubble",
        dualIconPath: "/images/tabbar/bubble-idle.svg",
        dualSelectedIconPath: "/images/tabbar/bubble-active.svg",
        text: "找合作"
      },
      {
        pagePath: "/pages/radar/radar",
        dualIconPath: "/images/tabbar/radar-idle.svg",
        dualSelectedIconPath: "/images/tabbar/radar-active.svg",
        text: "找活动"
      },
      {
        pagePath: "/pages/base/base",
        dualIconPath: "/images/tabbar/base-idle.svg",
        dualSelectedIconPath: "/images/tabbar/base-active.svg",
        text: "更多"
      }
    ]
  },

  methods: {
    setTabState(options = {}) {
      const nextData = {}
      let routeStateChanged = false

      if (Number.isInteger(options.selected) && options.selected >= -1) {
        if (Number(this.data.selected) !== options.selected) {
          nextData.selected = options.selected
          routeStateChanged = true
        }
      }

      if (typeof options.theme === "string" && options.theme.trim()) {
        const nextTheme = options.theme.trim()
        if (this.data.theme !== nextTheme) {
          nextData.theme = nextTheme
          routeStateChanged = true
        }
      }

      if (routeStateChanged || this.data.isSwitching) {
        this.clearNavigationLockTimer()
        nextData.isSwitching = false
      }

      if (Object.keys(nextData).length) {
        this.setData(nextData)
      }
    },

    clearNavigationLockTimer() {
      if (!this.navigationLockTimer) return
      clearTimeout(this.navigationLockTimer)
      this.navigationLockTimer = null
    },

    lockNavigation() {
      this.clearNavigationLockTimer()
      this.setData({ isSwitching: true })
      this.navigationLockTimer = setTimeout(() => {
        this.navigationLockTimer = null
        this.setData({ isSwitching: false })
      }, NAVIGATION_LOCK_TIMEOUT)
    },

    unlockNavigation() {
      this.clearNavigationLockTimer()
      if (!this.data.isSwitching) return
      this.setData({ isSwitching: false })
    },

    normalizeText(value) {
      if (value === undefined || value === null) return ""
      return String(value).trim()
    },

    getStoredFcId() {
      try {
        const keys = ["fc_id", "fc_current_id", "fcId", "currentFcId", "FC_ID"]
        for (let i = 0; i < keys.length; i += 1) {
          const value = wx.getStorageSync(keys[i])
          if (value) return this.normalizeText(value)
        }
      } catch (error) {
        return ""
      }
      return ""
    },

    isGuestActiveSubject(subject) {
      return !!(
        subject &&
        subject.subjectType === "guest"
      )
    },

    isPartnerActiveSubject(subject) {
      return !!(
        subject &&
        (subject.subjectType === "store" || subject.subjectType === "entity")
      )
    },

    getSelectedMerchantId(activeSubject = {}) {
      const storageKeys = [
        "pkgbase_current_merchant_id",
        "fc_current_store_id"
      ]

      try {
        for (let i = 0; i < storageKeys.length; i += 1) {
          const value = this.normalizeText(wx.getStorageSync(storageKeys[i]))
          if (value) return value
        }
      } catch (error) {
        // Storage failures should fall back to the active subject.
      }

      if (activeSubject && activeSubject.subjectType === "store") {
        return this.normalizeText(
          activeSubject.merchantId ||
          activeSubject.storeId ||
          activeSubject.subjectId
        )
      }

      return ""
    },

    rememberSelectedMerchantId(merchantId) {
      const safeId = this.normalizeText(merchantId)
      if (!safeId) return

      try {
        wx.setStorageSync("pkgbase_current_merchant_id", safeId)
        wx.setStorageSync("fc_current_store_id", safeId)
      } catch (error) {
        // Navigation should still work if storage cannot be refreshed.
      }
    },

    getPartnerProfileUrl(activeSubject = {}) {
      return "/pkg/base/hunter_center/hunter_center?scene=self"
    },

    isGuestMode() {
      try {
        const activeSubject = wx.getStorageSync("current_active_subject") || {}
        return wx.getStorageSync("guest_mode") === true ||
          this.isGuestActiveSubject(activeSubject)
      } catch (error) {
        return false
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

    closeMoreDrawer() {
      if (!this.data.drawerOpen) return

      const closeReadyAt = Number(this.drawerMaskCloseReadyAt || 0)
      if (closeReadyAt && Date.now() < closeReadyAt) return

      this.setData({ drawerOpen: false })
      this.drawerMaskCloseReadyAt = 0
    },

    stopDrawerTap() {},

    openMoreDrawer() {
      if (this.data.isSwitching) return
      if (this.data.drawerOpen) return

      triggerLightHaptic()
      this.drawerMaskCloseReadyAt = Date.now() + DRAWER_MASK_GESTURE_GUARD
      this.setData({
        drawerOpen: true
      })
    },

    navigateFromDrawer(e) {
      const type = String(e.currentTarget.dataset.type || "").trim()
      let url = ""
      let useSwitchTab = false

      if (type === "profile") {
        const activeSubject = (() => {
          try {
            return wx.getStorageSync("current_active_subject") || {}
          } catch (error) {
            return {}
          }
        })()
        url = this.isPartnerActiveSubject(activeSubject)
          ? this.getPartnerProfileUrl(activeSubject)
          : "/pkg/base/hunter_center/hunter_center?scene=self"
      } else if (type === "opc") {
        url = "/pkg/base/opc_create/opc_create"
      } else if (type === "partner") {
        url = "/pkgBase/pages/merchant_apply_form/merchant_apply_form"
      } else if (type === "more") {
        url = "/pages/base/base"
        useSwitchTab = true
      }

      if (!url || this.data.isSwitching) return

      triggerLightHaptic()
      this.setData({ drawerOpen: false })
      this.lockNavigation()

      const done = () => {
        this.unlockNavigation()
      }

      const fail = error => {
        console.error("custom-tab-bar drawer navigation failed:", error)
        this.unlockNavigation()
      }

      if (this.getCurrentRoute() === url) {
        done()
        return
      }

      if (useSwitchTab) {
        wx.switchTab({
          url,
          success: done,
          fail
        })
        return
      }

      wx.navigateTo({
        url,
        success: done,
        fail
      })
    },

    navigateFromMoreDrawer(e) {
      const type = String((e && e.detail && e.detail.type) || "").trim()
      this.navigateFromDrawer({
        currentTarget: {
          dataset: { type }
        }
      })
    },

    switchTab(e) {
      const index = Number(e.currentTarget.dataset.index)
      const path = String(e.currentTarget.dataset.path || "").trim()

      if (!path) return
      if (this.data.isSwitching) return

      if (index === 4) {
        if (this.data.drawerOpen) {
          this.setData({ drawerOpen: false })
          this.drawerMaskCloseReadyAt = 0
          return
        }
        this.openMoreDrawer()
        return
      }

      triggerLightHaptic()

      const currentRoute = this.getCurrentRoute()
      const currentIsTabPage = this.isTabPage(currentRoute)
      const targetIsSameAsCurrent = currentRoute === path

      if (targetIsSameAsCurrent) return

      const previousSelected = Number(this.data.selected)
      this.setData({
        selected: index,
        drawerOpen: false
      })
      this.lockNavigation()

      const done = () => {
        this.unlockNavigation()
      }

      const fail = error => {
        console.error("custom-tab-bar navigation failed:", error)
        this.clearNavigationLockTimer()
        this.setData({
          selected: previousSelected,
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
