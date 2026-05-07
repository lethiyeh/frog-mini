const db = wx.cloud.database()
const GOODS_COLLECTION = "fc_goods"
const MERCHANT_COLLECTION = "fc_merchants"

const {
  featuredShops,
  newShops: mockNewShops
} = require("./mock-data")
const {
  isOnlineMemberStoreGoods,
  searchTreasureGoods
} = require("../../shared/services/treasure_goods_search_service")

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

Page({
  data: {
    featuredShops,
    newShops: [],
    newGoods: [],
    allGoods: [],
    searchKeyword: "",
    isSearchMode: false,
    searchResults: []
  },

  onLoad() {
    this.syncCustomTabBar()
    this.refreshTreasureData()
  },

  onShow() {
    this.syncCustomTabBar()
    this.refreshTreasureData()
  },

  syncCustomTabBar() {
    if (typeof this.getTabBar !== "function") return

    const tabBar = this.getTabBar()
    if (!tabBar || typeof tabBar.setTabState !== "function") return

    tabBar.setTabState({
      selected: 0,
      theme: "light"
    })
  },

  noop() {},

  normalizeText(value) {
    return String(value || "").trim()
  },

  normalizeNumber(value, fallback = 0) {
    const num = Number(value)
    return Number.isFinite(num) ? num : fallback
  },

  getSafeGoodsId(item) {
    return String(
      (item && (
        item.id ||
        item.goods_id ||
        item.product_id ||
        item._id
      )) || ""
    ).trim()
  },

  getSafeStoreId(item) {
    return String(
      (item && (
        item.store_id ||
        item.storeId ||
        item.merchant_id ||
        item.merchantId
      )) || ""
    ).trim()
  },

  normalizeMerchantShop(item) {
    if (!item) return null

    const id = String(item.merchant_id || item.store_id || item.merchantId || item._id || "").trim()
    if (!id) return null

    const createdAt = item.created_at || item.createdAt || item.updated_at || item.updatedAt || ""
    const coverUrl = String(
      item.cover_url ||
      item.coverUrl ||
      item.store_cover_url ||
      item.storeCoverUrl ||
      item.banner_url ||
      item.bannerUrl ||
      ""
    ).trim()

    return {
      id,
      name: String(item.shop_name || item.shopName || "新入驻会员店").trim(),
      intro: String(item.intro || "刚刚加入的会员店，先进去看看有没有新宝藏。").trim(),
      badge: "刚刚加入",
      time: createdAt ? this.getDateJoinText(createdAt) : "刚刚加入",
      clue: item.category ? String(item.category).trim() : "看看有没有新人见面礼",
      image: coverUrl
    }
  },

  normalizeGoodsItem(item) {
    if (!item) return null

    const id = this.getSafeGoodsId(item)
    if (!id) return null

    return {
      cloudId: String(item._id || item.cloudId || "").trim(),
      id,
      storeId: this.getSafeStoreId(item),
      merchantId: String(item.merchant_id || item.merchantId || this.getSafeStoreId(item)).trim(),
      shopName: String(item.shop_name || item.shopName || "会员店").trim(),
      title: String(item.title || "未命名商品").trim(),
      intro: String(item.intro || "").trim(),
      price: String(item.price || "0").trim(),
      visibility: String(item.visibility || "public").trim(),
      status: String(item.status || "").trim(),
      onshelfTime: this.normalizeNumber(item.onshelfTime || item.onshelf_time || 0),
      todayRecommend: this.normalizeNumber(item.todayRecommend || item.today_recommend || 0),
      totalRecommend: this.normalizeNumber(item.totalRecommend || item.total_recommend || 0),
      recommendValue: this.normalizeNumber(item.recommend_value || item.recommendValue || 0),
      trustStatus: String(item.trust_status || item.trustStatus || "").trim(),
      trustSummary: String(item.trust_summary || item.trustSummary || "").trim(),
      tags: item.tags || item.tagList || [],
      category: String(item.category || item.categoryName || item.category_name || item.categoryLabel || "").trim(),
      merchantName: String(item.merchant_name || item.merchantName || "").trim(),
      productType: String(item.productType || item.product_type || item.type || item.goodsType || item.goods_type || "").trim(),
      orderType: String(item.orderType || item.order_type || item.deliveryType || item.tradeType || "").trim(),
      source: String(item.source || item.recordSource || item.record_source || "").trim(),
      activityId: String(item.activityId || item.activity_id || "").trim(),
      activityProductCode: String(item.activityProductCode || item.activity_product_code || "").trim(),
      uniqueReviewUserCount: this.normalizeNumber(item.unique_review_user_count || item.uniqueReviewUserCount || 0),
      reviewSampleStatus: String(item.review_sample_status || item.reviewSampleStatus || "").trim(),
      recommendCount: this.normalizeNumber(item.recommend_count || item.recommendCount || 0),
      holdCount: this.normalizeNumber(item.hold_count || item.holdCount || 0),
      notRecommendCount: this.normalizeNumber(item.not_recommend_count || item.notRecommendCount || 0),
      blacklistCount: this.normalizeNumber(item.blacklist_count || item.blacklistCount || 0),
      goodsImages: {
        cover: item.goodsImages?.cover || "",
        freshCover: item.goodsImages?.freshCover || "",
        featuredCover: item.goodsImages?.featuredCover || "",
        rankCover: item.goodsImages?.rankCover || ""
      }
    }
  },

  async fetchCloudGoodsList() {
    try {
      const res = await db.collection(GOODS_COLLECTION)
        .where({
          status: "onshelf",
          visibility: "public"
        })
        .limit(200)
        .get()
      return Array.isArray(res.data) ? res.data : []
    } catch (error) {
      console.error("读取云商品失败：", error)
      return []
    }
  },

  async refreshTreasureData() {
    try {
      const cloudGoodsList = await this.fetchCloudGoodsList()
      const goodsList = cloudGoodsList
        .map(item => this.normalizeGoodsItem(item))
        .filter(Boolean)
        .filter(isOnlineMemberStoreGoods)

      await this.loadFreshShops()
      this.loadNewGoods(goodsList)
      this.setData({ allGoods: goodsList })
      if (this.data.isSearchMode) {
        this.applySearch(this.data.searchKeyword)
      }
    } catch (error) {
      console.error("刷新宝藏页失败：", error)

      await this.loadFreshShops()
      this.loadNewGoods([])
    }
  },

  isPublicOnshelf(item) {
    return !!(
      item &&
      item.status === "onshelf" &&
      item.visibility === "public"
    )
  },

  getTrustStatusLabel(status) {
    const map = {
      high_trust: "高信任",
      normal_trust: "正常信任",
      mixed_feedback: "反馈分化",
      caution: "谨慎观察"
    }

    return map[status] || "评价积累中"
  },

  mergeRecommendStats(item) {
    const totalRecommend = Number(item.totalRecommend || 0)
    const todayRecommend = Number(item.todayRecommend || 0)
    const recommendValue = Number(item.recommendValue || 60)
    const trustStatus = String(item.trustStatus || "normal_trust")
    const trustStatusLabel = this.getTrustStatusLabel(trustStatus)
    const uniqueReviewUserCount = Number(item.uniqueReviewUserCount || 0)
    const trustSummary = String(item.trustSummary || "还在等第一批真实买家留下判断。")

    return {
      totalRecommend,
      todayRecommend,
      recommendValue,
      trustStatus,
      trustStatusLabel,
      uniqueReviewUserCount,
      trustSummary
    }
  },

  async fetchCloudNewShops() {
    try {
      const res = await db.collection(MERCHANT_COLLECTION)
        .orderBy("created_at", "desc")
        .limit(12)
        .get()
      return Array.isArray(res.data) ? res.data : []
    } catch (error) {
      console.error("读取新入驻会员店失败：", error)
      return []
    }
  },

  async loadFreshShops() {
    const cloudShops = await this.fetchCloudNewShops()
    const newShops = cloudShops
      .map(item => this.normalizeMerchantShop(item))
      .filter(Boolean)
      .slice(0, 8)

    this.setData({
      newShops: newShops.length ? newShops : mockNewShops
    })
  },

  getGoodsImage(item) {
    return (
      item.goodsImages?.squareCover ||
      item.goodsImages?.cover ||
      item.goodsImages?.freshCover ||
      item.goodsImages?.featuredCover ||
      "https://dummyimage.com/800x800/58cc02/ffffff&text=NEW+GOODS"
    )
  },

  loadNewGoods(goodsList) {
    const now = Date.now()
    const limitMs = 24 * 60 * 60 * 1000

    const newGoods = (goodsList || [])
      .filter(item => {
        if (!this.isPublicOnshelf(item)) return false

        const onshelfTime = Number(item.onshelfTime || 0)
        if (!onshelfTime) return true
        return now - onshelfTime <= limitMs
      })
      .sort((a, b) => Number(b.onshelfTime || 0) - Number(a.onshelfTime || 0))
      .slice(0, 10)
      .map(item => {
        const merged = this.mergeRecommendStats(item)

        return {
          id: item.id || "",
          name: item.title || "未命名商品",
          intro: item.intro || "刚刚上线的新商品，先看看适不适合下第一单。",
          badge: "新品上线",
          price: item.price || "0",
          shopName: item.shopName || "会员店",
          time: item.onshelfTime ? this.getJoinText(item.onshelfTime) : "刚刚上线",
          clue:
            merged.todayRecommend > 0
              ? `今天新增 ${merged.todayRecommend} 条推荐`
              : "先去看看",
          image: this.getGoodsImage(item)
        }
      })

    this.setData({
      newGoods
    })
  },

  buildSearchResultItem(item) {
    const merged = this.mergeRecommendStats(item)

    return {
      id: item.id || "",
      name: item.title || "未命名商品",
      intro: item.intro || item.category || "这件宝藏还没有补充介绍。",
      badge: merged.trustStatusLabel || "会员店宝藏",
      price: item.price || "0",
      shopName: item.shopName || item.merchantName || "会员店",
      time: item.category || "线上商品",
      clue: merged.todayRecommend > 0 ? `今天 ${merged.todayRecommend} 条推荐` : "进入详情",
      image: this.getGoodsImage(item)
    }
  },

  applySearch(keyword = "") {
    const safeKeyword = this.normalizeText(keyword)

    if (!safeKeyword) {
      this.setData({
        searchKeyword: "",
        isSearchMode: false,
        searchResults: []
      })
      return
    }

    const searchResults = searchTreasureGoods(this.data.allGoods, safeKeyword)
      .slice(0, 30)
      .map(item => this.buildSearchResultItem(item))

    this.setData({
      searchKeyword: safeKeyword,
      isSearchMode: true,
      searchResults
    })
  },

  getJoinText(onshelfTime) {
    const diff = Date.now() - Number(onshelfTime || 0)
    const minute = Math.floor(diff / (60 * 1000))
    const hour = Math.floor(diff / (60 * 60 * 1000))

    if (minute < 10) return "刚刚加入"
    if (hour < 1) return `${minute}分钟前加入`
    if (hour < 24) return `${hour}小时前加入`
    return "一天前加入"
  },

  getDateJoinText(value) {
    const time = new Date(value).getTime()
    if (!Number.isFinite(time)) return "刚刚加入"
    return this.getJoinText(time)
  },

  handleTopSearch(e) {
    const detail = (e && e.detail) || {}
    const keyword = detail.keyword || ""
    this.applySearch(keyword)
  },

  handleSearchInput(e) {
    const detail = (e && e.detail) || {}
    const keyword = detail.keyword || ""

    if (!this.normalizeText(keyword)) {
      this.applySearch("")
      return
    }

    this.setData({ searchKeyword: keyword })
  },

  handleClearSearch() {
    this.applySearch("")
  },

  handleEndRefresh() {
    triggerLightHaptic()
    if (this.data.isSearchMode) {
      this.applySearch(this.data.searchKeyword)
      return
    }

    this.refreshTreasureData()
  },

  handleRefreshNewShops() {
    this.refreshTreasureData()

    wx.showToast({
      title: "已刷新",
      icon: "success"
    })
  },

  handleRefreshNewGoods() {
    this.refreshTreasureData()

    wx.showToast({
      title: "已刷新",
      icon: "success"
    })
  },

  openFeatured(e) {
    const title = (e.detail && e.detail.title) || e.currentTarget.dataset.title || "平台精选"
    wx.showToast({
      title,
      icon: "none"
    })
  },

  openNewShop(e) {
    const id = (e.detail && e.detail.id) || ""

    if (!id) {
      const name = (e.detail && e.detail.name) || e.currentTarget.dataset.name || "新发现的宝藏"
      wx.showToast({
        title: name,
        icon: "none"
      })
      return
    }

    const merchantMap = {
      n1: "m1",
      n2: "m2",
      n3: "m3"
    }

    if (merchantMap[id]) {
      wx.navigateTo({
        url: "/pkgBase/pages/merchant_store_list/merchant_store_list"
      })
      return
    }

    wx.navigateTo({
      url: "/pages/product/product?id=" + id
    })
  },

  openNewGoods(e) {
    const id = (e.detail && e.detail.id) || ""

    if (!id) {
      wx.showToast({
        title: "新品还在整理",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: "/pages/product/product?id=" + id
    })
  },

  openSearchResult(e) {
    this.openNewGoods(e)
  }
})
