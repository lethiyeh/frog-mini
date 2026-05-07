const BUBBLE_MAIN_FILE_ID =
  "/images/bubble/bubble-core-glow-white.png"

const INTRO_DISABLED_KEY = "fc_bubble_intro_disabled"

Page({
  data: {
    bubbleMainUrl: "",
    starNodes: [
      {
        key: "publish",
        title: "发个泡泡",
        desc: "写下一个愿望",
        isPublish: true,
        isPool: false
      },
      {
        key: "pool",
        title: "许愿池",
        desc: "看看大家发的泡泡",
        url: "/pkgBubble/pages/bubble_home/bubble_home",
        isPublish: false,
        isPool: true
      }
    ]
  },

  onLoad() {
    this.syncCustomTabBar()
    this.loadBubbleMainImage()
  },

  onShow() {
    this.syncCustomTabBar()
  },

  syncCustomTabBar() {
    if (typeof this.getTabBar !== "function") return

    const tabBar = this.getTabBar()
    if (!tabBar || typeof tabBar.setTabState !== "function") return

    tabBar.setTabState({
      selected: 2,
      theme: "light"
    })
  },

  loadBubbleMainImage() {
    this.setData({
      bubbleMainUrl: BUBBLE_MAIN_FILE_ID
    })
  },

  openStarNode(e) {
    const key = String(e.currentTarget.dataset.key || "")
    const url = String(e.currentTarget.dataset.url || "").trim()

    if (key === "publish") {
      this.openPublishEntry()
      return
    }

    if (!url) return

    wx.navigateTo({
      url
    })
  },

  openPublishEntry() {
    let disabled = false

    try {
      disabled = !!wx.getStorageSync(INTRO_DISABLED_KEY)
    } catch (error) {
      disabled = false
    }

    wx.navigateTo({
      url: disabled
        ? "/pkgBubble/pages/bubble_publish/bubble_publish"
        : "/pkgBubble/pages/bubble_intro/bubble_intro"
    })
  }
})
