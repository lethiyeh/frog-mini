const PLACEHOLDER_MIN_COUNT = 10
const PHASE = "experiment"
const PLACEHOLDER_TONES = [
  "green",
  "blue",
  "orange",
  "purple",
  "green2",
  "blue2",
  "orange2",
  "green3",
  "purple2",
  "orange3"
]

Page({
  data: {
    feedList: []
  },

  onLoad() {
    this.loadTop100List()
    this.syncCustomTabBar()
  },

  onShow() {
    this.loadTop100List()
    this.syncCustomTabBar()
  },

  syncCustomTabBar() {
    wx.nextTick(() => {
      const tabBar = this.selectComponent("#top100Tabbar")
      if (!tabBar || typeof tabBar.setTabState !== "function") return

      tabBar.setTabState({
        selected: -1,
        theme: "light"
      })
    })
  },

  normalizeText(value) {
    return String(value || "").trim()
  },

  normalizeNumber(value, fallback = 0) {
    const num = Number(value)
    return Number.isFinite(num) ? num : fallback
  },

  getToneByRank(rank) {
    return PLACEHOLDER_TONES[(Math.max(1, rank) - 1) % PLACEHOLDER_TONES.length]
  },

  getLogoText(shopName, isPlaceholder) {
    if (isPlaceholder) return "LOGO"
    const safeName = this.normalizeText(shopName)
    return safeName ? safeName.slice(0, 1) : "店"
  },

  buildPlaceholderItem(rank) {
    return {
      key: `placeholder-${rank}`,
      id: "",
      rank,
      tone: this.getToneByRank(rank),
      logoText: "LOGO",
      shopName: "……会员店",
      shopBadge: "预留位",
      shopDesc: "等待真实商品出现",
      coverLabel: "预留空位",
      coverTitle: "等待商品冲线",
      coverSub: "真实内容冲线后，会自动补到这里。",
      title: "预留空位",
      desc: "真实内容冲线后，会自动补到这里。",
      price: "预留位",
      recommendCount: 0,
      reviewCount: 0,
      todayCount: 0,
      enterText: "等待冲线",
      isPlaceholder: true
    }
  },

  buildPlaceholderList(count = PLACEHOLDER_MIN_COUNT) {
    return Array.from({ length: count }).map((_, index) => {
      return this.buildPlaceholderItem(index + 1)
    })
  },

  mapFeedItem(item, index) {
    const rank = this.normalizeNumber(item.rank, index + 1)
    const shopName = this.normalizeText(item.shopName || "未命名会员店")
    const title = this.normalizeText(item.title || "真实内容")
    const intro = this.normalizeText(item.intro || "")
    const trustSummary = this.normalizeText(item.trustSummary || "")

    return {
      key: `goods-${this.normalizeText(item.id || rank)}`,
      id: this.normalizeText(item.id),
      rank,
      tone: this.getToneByRank(rank),
      logoText: this.getLogoText(shopName, false),
      shopName,
      shopBadge: "会员店",
      shopDesc: trustSummary || "已经进入真实榜单。",
      coverLabel: "真实榜单",
      coverTitle: title || "真实内容",
      coverSub: intro || "这件商品已经达到当前阶段公开门槛。",
      title: title || "真实内容",
      desc: trustSummary || intro || "可以点进去继续看。",
      price: this.normalizeText(item.price || "待定"),
      recommendCount: this.normalizeNumber(item.totalRecommend, 0),
      reviewCount: this.normalizeNumber(item.uniqueReviewUserCount, 0),
      todayCount: this.normalizeNumber(item.todayRecommend, 0),
      enterText: "去看看",
      isPlaceholder: false
    }
  },

  fillFeedList(realList) {
    const safeList = Array.isArray(realList) ? realList : []
    const normalizedRealList = safeList.map((item, index) => this.mapFeedItem(item, index))

    if (normalizedRealList.length >= PLACEHOLDER_MIN_COUNT) {
      return normalizedRealList
    }

    const finalList = normalizedRealList.slice()
    for (let i = normalizedRealList.length + 1; i <= PLACEHOLDER_MIN_COUNT; i += 1) {
      finalList.push(this.buildPlaceholderItem(i))
    }
    return finalList
  },

  async loadTop100List() {
    try {
      const res = await wx.cloud.callFunction({
        name: "top_goods_query",
        data: {
          limit: 100,
          phase: PHASE
        }
      })

      const result = (res && res.result) || {}
      const list = Array.isArray(result.list) ? result.list : []

      if (result.ok) {
        this.setData({
          feedList: this.fillFeedList(list)
        })
        return
      }

      this.setData({
        feedList: this.buildPlaceholderList()
      })
    } catch (error) {
      console.error("读取 TOP100 失败：", error)
      this.setData({
        feedList: this.buildPlaceholderList()
      })
    }
  },

  handleCoverTap(e) {
    const item = e.currentTarget.dataset.item || {}

    if (item.isPlaceholder || !item.id) {
      wx.showToast({
        title: "预留空位，等待商品冲线",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: `/pkgTreasure/pages/product/product?id=${item.id}`
    })
  },

  handleCardTap(e) {
    const item = e.currentTarget.dataset.item || {}

    if (item.isPlaceholder || !item.id) {
      wx.showToast({
        title: "预留空位，等待商品冲线",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: `/pkgTreasure/pages/product/product?id=${item.id}`
    })
  },

  goTreasureHome() {
    wx.switchTab({
      url: "/pages/treasure/treasure"
    })
  }
})
