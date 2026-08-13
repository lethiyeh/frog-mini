const DEMO_MIN_COUNT = 5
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

  buildDemoPlaceholder(rank) {
    return {
      key: `demo-placeholder-${rank}`,
      id: "",
      rank,
      tone: this.getToneByRank(rank),
      logoUrl: "",
      logoText: "LOGO",
      shopName: "宝藏展示位",
      shopBadge: "演示空位",
      shopDesc: "等待真实商品获得推荐",
      coverLabel: "推荐榜空位",
      coverTitle: "等待宝藏上榜",
      coverSub: "真实买家的推荐会决定明天的榜单。",
      title: "推荐榜空位",
      desc: "真实买家的推荐会决定明天的榜单。",
      price: "",
      recommendCount: "—",
      yesterdayCount: "—",
      referrerCount: "—",
      soldCount: "—",
      enterText: "等待上榜",
      isPlaceholder: true
    }
  },

  mapFeedItem(item, index) {
    const rank = this.normalizeNumber(item.rank, index + 1)
    const shopName = this.normalizeText(item.shopName || "未命名合作伙伴")
    const title = this.normalizeText(item.title || "未命名商品")
    const intro = this.normalizeText(item.intro || "")
    const trustSummary = this.normalizeText(item.trustSummary || "")
    const goodsImages = item.goodsImages || {}

    return {
      key: `goods-${this.normalizeText(item.id || rank)}`,
      id: this.normalizeText(item.id),
      rank,
      tone: this.getToneByRank(rank),
      logoUrl: this.normalizeText(item.logoUrl),
      logoText: this.getLogoText(shopName, false),
      shopName: title,
      shopBadge: "",
      shopDesc: shopName,
      coverUrl: this.normalizeText(goodsImages.rankCover || goodsImages.cover || goodsImages.featuredCover || goodsImages.freshCover),
      coverLabel: "真实榜单",
      coverTitle: title,
      coverSub: intro || "这件商品已经达到当前阶段公开门槛。",
      title: title || "真实内容",
      desc: trustSummary || intro || "可以点进去继续看。",
      price: this.normalizeText(item.price || "待定"),
      recommendCount: this.normalizeNumber(item.totalRecommend, 0),
      yesterdayCount: this.normalizeNumber(item.yesterdayRecommend, 0),
      referrerCount: this.normalizeNumber(item.referrerCount, 0),
      soldCount: this.normalizeNumber(item.soldCount, 0),
      enterText: "去看看",
      isPlaceholder: false
    }
  },

  fillFeedList(realList) {
    const safeList = Array.isArray(realList) ? realList : []
    const finalList = safeList.map((item, index) => this.mapFeedItem(item, index))
    while (finalList.length < DEMO_MIN_COUNT) {
      finalList.push(this.buildDemoPlaceholder(finalList.length + 1))
    }
    return finalList
  },

  async loadTop100List() {
    try {
      const res = await wx.cloud.callFunction({
          name: "top_goods_query",
          data: {
            limit: 100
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
        feedList: this.fillFeedList([])
      })
    } catch (error) {
      console.error("读取推荐榜失败：", error)
      this.setData({
        feedList: this.fillFeedList([])
      })
    }
  },

  handleCoverTap(e) {
    const item = e.currentTarget.dataset.item || {}

    if (item.isPlaceholder || !item.id) {
      wx.showToast({
        title: "等待真实宝藏上榜",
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
        title: "等待真实宝藏上榜",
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
