const PREVIEW_LIMIT = 10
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
    previewList: []
  },

  lifetimes: {
    attached() {
      this.loadPreviewList()
    }
  },

  pageLifetimes: {
    show() {
      this.loadPreviewList()
    }
  },

  methods: {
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

    mapPreviewItem(item, index) {
      const rank = this.normalizeNumber(item.rank, index + 1)
      const shopName = this.normalizeText(item.shopName || "未命名合作伙伴")
      const title = this.normalizeText(item.title || "未命名商品")
      const trustSummary = this.normalizeText(item.trustSummary || item.intro || "")
      const goodsImages = item.goodsImages || {}

      return {
        key: `goods-${this.normalizeText(item.id || rank)}`,
        id: this.normalizeText(item.id),
        rank,
        tone: this.getToneByRank(rank),
        logoUrl: this.normalizeText(item.logoUrl),
        logoText: this.getLogoText(shopName, false),
        shopName: title,
        shopDesc: shopName,
        coverUrl: this.normalizeText(goodsImages.rankCover || goodsImages.cover || goodsImages.featuredCover || goodsImages.freshCover),
        coverTitle: title,
        title,
        desc: trustSummary || "已经进入真实榜单。",
        recommendCount: this.normalizeNumber(item.totalRecommend, 0),
        yesterdayCount: this.normalizeNumber(item.yesterdayRecommend, 0),
        referrerCount: this.normalizeNumber(item.referrerCount, 0),
        soldCount: this.normalizeNumber(item.soldCount, 0),
        isAd: false,
        isPlaceholder: false
      }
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
        shopDesc: "等待真实商品获得推荐",
        coverTitle: "等待宝藏上榜",
        title: "推荐榜空位",
        desc: "真实买家的推荐会决定明天的榜单。",
        recommendCount: "—",
        yesterdayCount: "—",
        referrerCount: "—",
        soldCount: "—",
        isAd: false,
        isPlaceholder: true
      }
    },

    fillPreviewList(realList) {
      const safeList = Array.isArray(realList) ? realList : []
      const finalList = safeList.map((item, index) => this.mapPreviewItem(item, index))
      while (finalList.length < DEMO_MIN_COUNT) {
        finalList.push(this.buildDemoPlaceholder(finalList.length + 1))
      }
      return finalList
    },

    async loadPreviewList() {
      try {
        const res = await wx.cloud.callFunction({
          name: "top_goods_query",
          data: {
            limit: PREVIEW_LIMIT
          }
        })

        const result = (res && res.result) || {}
        const list = Array.isArray(result.list) ? result.list : []

        if (result.ok) {
          this.setData({
            previewList: this.fillPreviewList(list)
          })
          return
        }

        this.setData({
          previewList: this.fillPreviewList([])
        })
      } catch (error) {
        console.error("读取 TOP10 预览失败：", error)
        this.setData({
          previewList: this.fillPreviewList([])
        })
      }
    },

    handleTop100Tap() {
      triggerLightHaptic()

      wx.navigateTo({
        url: "/pages/treasure_top100/treasure_top100"
      })
    },

    handlePreviewTap(e) {
      const item = e.currentTarget.dataset.item || {}
      triggerLightHaptic()

      if (item.isPlaceholder || !item.id) {
        wx.showToast({
          title: "等待真实宝藏上榜",
          icon: "none"
        })
        return
      }

      wx.navigateTo({
        url: `/pages/product/product?id=${item.id}`
      })
    }
  }
})
