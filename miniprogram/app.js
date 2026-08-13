const FC_CLOUD_ENV = "cloud1-8gi8g015cd3ae8de"
const activeSubjectService = require("./shared/services/active-subject-service")

App({
  messageBadgeTimer: null,

  globalData: {
    theme: "light",
    env: FC_CLOUD_ENV,
    entryPath: "",
    entryQuery: {},
    entryScene: 0
  },

  onLaunch(options = {}) {
    console.log("FROG MINI 系统启动...")

    if (wx.cloud) {
      wx.cloud.init({
        env: FC_CLOUD_ENV,
        traceUser: true
      })
      console.log("云开发初始化完成")
    }

    this.globalData.entryPath = options.path || ""
    this.globalData.entryQuery = options.query || {}
    this.globalData.entryScene = options.scene || 0

    try {
      wx.setStorageSync("fc_entry_path", this.globalData.entryPath)
      wx.setStorageSync("fc_entry_query", this.globalData.entryQuery)
      wx.setStorageSync("fc_entry_scene", this.globalData.entryScene)
    } catch (e) {
      console.error("入口信息缓存失败：", e)
    }

    this.initTheme()
    activeSubjectService.sanitizeCurrentAccountStorage()

    if (wx.getStorageSync("fc_has_unread_message") === "") {
      wx.setStorageSync("fc_has_unread_message", true)
    }

    this.scheduleMessageBadgeSync()
  },

  onShow() {
    activeSubjectService.sanitizeCurrentAccountStorage()
    this.scheduleMessageBadgeSync()
  },

  initTheme() {
    try {
      let theme = "light"

      if (typeof wx.getAppBaseInfo === "function") {
        const appBaseInfo = wx.getAppBaseInfo() || {}
        theme = appBaseInfo.theme || "light"
      }

      this.globalData.theme = theme
      wx.setStorageSync("theme", theme)
    } catch (e) {
      console.error("系统主题获取失败：", e)
      this.globalData.theme = "light"

      try {
        wx.setStorageSync("theme", "light")
      } catch (err) {
        console.error("主题缓存失败：", err)
      }
    }
  },

  scheduleMessageBadgeSync(delay = 1200) {
    if (this.messageBadgeTimer) {
      clearTimeout(this.messageBadgeTimer)
    }

    this.messageBadgeTimer = setTimeout(() => {
      this.messageBadgeTimer = null
      this.syncMessageBadge()
    }, delay)
  },

  syncMessageBadge() {
    let hasUnread = false

    try {
      hasUnread = !!wx.getStorageSync("fc_has_unread_message")
    } catch (error) {
      hasUnread = false
    }

    if (hasUnread) {
      wx.setTabBarBadge({
        index: 3,
        text: "1",
        fail() {}
      })
    } else {
      wx.removeTabBarBadge({
        index: 3,
        fail() {}
      })
    }
  }
})
