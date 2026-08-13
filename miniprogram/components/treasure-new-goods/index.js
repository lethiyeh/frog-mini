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

const PASTEL_COLORS = [
  "#F7D7DA",
  "#F6EEDD",
  "#C9E38A",
  "#AFCF6D",
  "#CFE7F7",
  "#8FC9F0",
  "#D8C8EA",
  "#D9DFE5",
  "#F8C9A8",
  "#F3D36B",
  "#A8D5C2",
  "#E7E0D6"
]

const {
  CATEGORY_DETAIL_OPTIONS,
  normalizeCategory
} = require("../../shared/config/goods-category-options")

const MODULES = CATEGORY_DETAIL_OPTIONS.map(item => ({
  key: item.key,
  tabTitle: item.name,
  title: item.name,
  subtitle: item.desc
}))

const CATEGORY_MODULE_MAP = CATEGORY_DETAIL_OPTIONS.reduce((map, item) => {
  map[item.name] = item.key
  return map
}, {})

Component({
  properties: {
    goods: {
      type: Array,
      value: []
    }
  },

  observers: {
    goods(goods) {
      this.syncDisplayModules(goods)
    }
  },

  lifetimes: {
    attached() {
      this.syncDisplayModules(this.data.goods)
    }
  },

  data: {
    displayModules: [],
    currentCategoryIndex: 0,
    currentPageIndex: 0,
    currentModule: null,
    currentPages: [],
    thumbIndexes: [1, 2, 3]
  },
  hasSyncedDisplayModules: false,
  lastGoodsSignature: "",

  methods: {
    normalizeText(value) {
      return String(value || "").trim()
    },

    getModuleKey(goods, index) {
      const category = normalizeCategory(goods.category || goods.categoryName || goods.category_name || goods.categoryLabel)
      if (CATEGORY_MODULE_MAP[category]) return CATEGORY_MODULE_MAP[category]
      return MODULES[index % MODULES.length].key
    },

    buildPlaceholder(module, index) {
      return {
        id: `${module.key}-placeholder-${index}`,
        isPlaceholder: true,
        badge: module.title,
        name: "等待新品",
        color: PASTEL_COLORS[index % PASTEL_COLORS.length],
        gallery: []
      }
    },

    normalizeGoods(goods, moduleIndex, itemIndex) {
      const goodsImages = goods.goodsImages || goods.goods_images || {}
      const imageUrls = Array.isArray(goods.imageUrls)
        ? goods.imageUrls
        : (Array.isArray(goods.image_urls) ? goods.image_urls : [])
      const gallery = [
        goods.image,
        goods.coverUrl,
        goods.cover_url,
        ...imageUrls,
        goodsImages.squareCover,
        goodsImages.rankCover,
        goodsImages.cover,
        goodsImages.freshCover,
        goodsImages.featuredCover
      ].map(item => this.normalizeText(item)).filter((item, index, list) => item && list.indexOf(item) === index)

      return {
        ...goods,
        id: this.normalizeText(goods.id || goods.goods_id || goods._id || `${MODULES[moduleIndex].key}-goods-${itemIndex}`),
        badge: this.normalizeText(goods.badge) || MODULES[moduleIndex].title,
        name: this.normalizeText(goods.name || goods.title) || "新品宝藏",
        traceIntro: this.normalizeText(goods.traceIntro || goods.trace_intro || goods.originIntro || goods.origin_intro || goods.intro),
        image: gallery[0] || "",
        gallery: gallery.slice(0, 4),
        color: PASTEL_COLORS[(moduleIndex * 3 + itemIndex) % PASTEL_COLORS.length],
        isPlaceholder: false
      }
    },

    syncDisplayModules(goods) {
      const realGoods = Array.isArray(goods) ? goods : []
      const goodsSignature = realGoods.map(item => [
        this.normalizeText(item && (item.id || item.goods_id || item._id)),
        this.normalizeText(item && (item.name || item.title)),
        this.normalizeText(item && (item.traceIntro || item.trace_intro || item.originIntro || item.origin_intro || item.intro)),
        this.normalizeText(item && (item.category || item.categoryName || item.category_name || item.categoryLabel)),
        this.normalizeText(item && item.image),
        this.normalizeText(item && item.badge),
        JSON.stringify(item && (item.imageUrls || item.image_urls || [])),
        JSON.stringify(item && (item.goodsImages || item.goods_images || {}))
      ].join("|")).join("||")

      if (this.hasSyncedDisplayModules && goodsSignature === this.lastGoodsSignature) return

      this.lastGoodsSignature = goodsSignature
      const grouped = MODULES.reduce((acc, module) => {
        acc[module.key] = []
        return acc
      }, {})

      realGoods.forEach((item, index) => {
        const key = this.getModuleKey(item, index)
        grouped[key].push(item)
      })

      const displayModules = MODULES.map((module, moduleIndex) => {
        const normalizedItems = grouped[module.key]
          .map((item, itemIndex) => this.normalizeGoods(item, moduleIndex, itemIndex))
        const pages = normalizedItems.map((item, index) => ({
          key: `${module.key}-goods-${item.id || index}`,
          item
        }))

        if (!pages.length) {
          pages.push({
            key: `${module.key}-empty`,
            item: this.buildPlaceholder(module, moduleIndex)
          })
        }

        return {
          ...module,
          goodsCount: normalizedItems.length,
          pageCount: pages.length,
          pages
        }
      })

      const currentCategoryIndex = Math.min(this.data.currentCategoryIndex, displayModules.length - 1)
      const currentModule = displayModules[currentCategoryIndex] || null

      this.setData({
        displayModules,
        currentCategoryIndex,
        currentPageIndex: 0,
        currentModule,
        currentPages: currentModule ? currentModule.pages : []
      })
      this.hasSyncedDisplayModules = true
    },

    handleSwiperChange(e) {
      const current = Number(e.detail && e.detail.current)
      if (!Number.isFinite(current)) return

      this.setData({
        currentPageIndex: current
      })
    },

    handleCategoryTap(e) {
      const index = Number(e.currentTarget.dataset.index)
      if (!Number.isInteger(index) || index < 0 || index >= this.data.displayModules.length) return
      const currentModule = this.data.displayModules[index]
      triggerLightHaptic()
      this.setData({
        currentCategoryIndex: index,
        currentPageIndex: 0,
        currentModule,
        currentPages: currentModule.pages
      })
    },

    findItemById(id) {
      const pages = Array.isArray(this.data.currentPages) ? this.data.currentPages : []
      for (let i = 0; i < pages.length; i += 1) {
        if (pages[i].item && pages[i].item.id === id) return pages[i].item
      }
      return null
    },

    handleTap(e) {
      const id = this.normalizeText(e.currentTarget.dataset.id)
      const isPlaceholder = e.currentTarget.dataset.placeholder === true || e.currentTarget.dataset.placeholder === "true"
      if (isPlaceholder || !id) return

      const item = this.findItemById(id)
      if (!item || item.isPlaceholder) return

      triggerLightHaptic()

      this.triggerEvent("goodstap", {
        id: item.id || "",
        name: item.name || ""
      })
    }
  }
})
