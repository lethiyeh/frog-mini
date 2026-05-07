const PREVIEW_LIMIT = 10
const PREVIEW_MIN_COUNT = 10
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

    buildPlaceholderItem(rank) {
      return {
        key: `placeholder-${rank}`,
        id: "",
        rank,
        tone: this.getToneByRank(rank),
        logoText: "LOGO",
        shopName: "……会员店",
        shopDesc: "等待真实商品出现",
        coverTitle: "等待商品冲线",
        title: "预留空位",
        desc: "真实内容冲线后，会自动补到这里。",
        recommendCount: 0,
        reviewCount: 0,
        todayCount: 0,
        isAd: false,
        isPlaceholder: true
      }
    },

    buildPlaceholderList(count = PREVIEW_MIN_COUNT) {
      return Array.from({ length: count }).map((_, index) => {
        return this.buildPlaceholderItem(index + 1)
      })
    },

    mapPreviewItem(item, index) {
      const rank = this.normalizeNumber(item.rank, index + 1)
      const shopName = this.normalizeText(item.shopName || "未命名会员店")
      const title = this.normalizeText(item.title || "真实内容")
      const trustSummary = this.normalizeText(item.trustSummary || item.intro || "")

      return {
        key: `goods-${this.normalizeText(item.id || rank)}`,
        id: this.normalizeText(item.id),
        rank,
        tone: this.getToneByRank(rank),
        logoText: this.getLogoText(shopName, false),
        shopName,
        shopDesc: "会员店",
        coverTitle: title || "真实内容",
        title: title || "真实内容",
        desc: trustSummary || "已经进入真实榜单。",
        recommendCount: this.normalizeNumber(item.totalRecommend, 0),
        reviewCount: this.normalizeNumber(item.uniqueReviewUserCount, 0),
        todayCount: this.normalizeNumber(item.todayRecommend, 0),
        isAd: false,
        isPlaceholder: false
      }
    },

    fillPreviewList(realList) {
      const safeList = Array.isArray(realList) ? realList : []
      const normalizedRealList = safeList.map((item, index) => this.mapPreviewItem(item, index))

      if (normalizedRealList.length >= PREVIEW_MIN_COUNT) {
        return normalizedRealList
      }

      const finalList = normalizedRealList.slice()
      for (let i = normalizedRealList.length + 1; i <= PREVIEW_MIN_COUNT; i += 1) {
        finalList.push(this.buildPlaceholderItem(i))
      }
      return finalList
    },

    async loadPreviewList() {
      try {
        const res = await wx.cloud.callFunction({
          name: "top_goods_query",
          data: {
            limit: PREVIEW_LIMIT,
            phase: PHASE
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
          previewList: this.buildPlaceholderList()
        })
      } catch (error) {
        console.error("读取 TOP10 预览失败：", error)
        this.setData({
          previewList: this.buildPlaceholderList()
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
          title: "预留空位，等待商品冲线",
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
