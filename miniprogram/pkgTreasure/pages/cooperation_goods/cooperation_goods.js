const db = wx.cloud.database()
const GOODS_COLLECTION = "fc_goods"
const SOURCE_PAGE_SIZE = 20
const DISPLAY_PAGE_SIZE = 20

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value, fallback = 0) {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

Page({
  data: {
    goods: [],
    loading: false,
    loadError: false,
    hasMore: true,
    activeRewardGoodsId: ""
  },

  sourceOffset: 0,
  pendingGoods: [],
  useOrderedQuery: true,

  onLoad() {
    this.loadNextPage()
  },

  async onPullDownRefresh() {
    await this.resetAndLoad()
    wx.stopPullDownRefresh()
  },

  async onReachBottom() {
    if (this.data.hasMore) await this.loadNextPage()
  },

  async resetAndLoad() {
    this.sourceOffset = 0
    this.pendingGoods = []
    this.useOrderedQuery = true
    this.setData({
      goods: [],
      hasMore: true,
      loadError: false,
      activeRewardGoodsId: ""
    })
    await this.loadNextPage()
  },

  getGoodsImage(item) {
    const imageUrls = Array.isArray(item.image_urls)
      ? item.image_urls
      : (Array.isArray(item.imageUrls) ? item.imageUrls : [])
    const goodsImages = item.goodsImages || item.goods_images || {}
    return normalizeText(
      imageUrls[0] ||
      goodsImages.squareCover ||
      goodsImages.cover ||
      goodsImages.freshCover ||
      goodsImages.featuredCover ||
      item.cover_url ||
      item.coverUrl
    )
  },

  normalizeGoods(item) {
    const rewardValue = normalizeNumber(item.bonus_amount || item.bonusAmount, 0)
    if (rewardValue <= 0) return null

    const id = normalizeText(item.goods_id || item.id || item._id)
    if (!id) return null

    return {
      id,
      name: normalizeText(item.title || item.name) || "未命名商品",
      shopName: normalizeText(item.shop_name || item.shopName || item.merchant_name || item.merchantName) || "合作伙伴",
      price: normalizeText(item.price || "0"),
      rewardValue,
      image: this.getGoodsImage(item)
    }
  },

  async fetchSourceGoods() {
    const collection = db.collection(GOODS_COLLECTION)
    const condition = { status: "onshelf", visibility: "public" }

    if (this.useOrderedQuery) {
      try {
        return await collection
          .where(condition)
          .orderBy("onshelfTime", "desc")
          .skip(this.sourceOffset)
          .limit(SOURCE_PAGE_SIZE)
          .get()
      } catch (error) {
        console.warn("合作商品时间排序暂不可用，已降级读取：", error)
        this.useOrderedQuery = false
      }
    }

    return collection
      .where(condition)
      .skip(this.sourceOffset)
      .limit(SOURCE_PAGE_SIZE)
      .get()
  },

  async loadNextPage() {
    if (this.data.loading || !this.data.hasMore) return

    this.setData({ loading: true, loadError: false })
    let nextGoods = []
    let hasMore = true

    try {
      while (this.pendingGoods.length < DISPLAY_PAGE_SIZE && hasMore) {
        const result = await this.fetchSourceGoods()
        const sourceGoods = Array.isArray(result.data) ? result.data : []

        this.sourceOffset += sourceGoods.length
        this.pendingGoods = this.pendingGoods.concat(
          sourceGoods.map(item => this.normalizeGoods(item)).filter(Boolean)
        )
        hasMore = sourceGoods.length === SOURCE_PAGE_SIZE
      }

      nextGoods = this.pendingGoods.slice(0, DISPLAY_PAGE_SIZE)
      this.pendingGoods = this.pendingGoods.slice(DISPLAY_PAGE_SIZE)

      this.setData({
        goods: this.data.goods.concat(nextGoods),
        hasMore: hasMore || this.pendingGoods.length > 0,
        loading: false,
        loadError: false
      })
    } catch (error) {
      console.error("读取合作商品失败：", error)
      this.setData({ loading: false, loadError: true })
    }
  },

  handleLoadMore() {
    if (this.data.loading || !this.data.hasMore) return
    this.loadNextPage()
  },

  handleRewardTap(e) {
    const id = normalizeText(e.currentTarget.dataset.id)
    if (!id) return
    this.setData({
      activeRewardGoodsId: this.data.activeRewardGoodsId === id ? "" : id
    })
  },

  handleGoodsTap(e) {
    const id = normalizeText(e.currentTarget.dataset.id)
    if (!id) return
    wx.navigateTo({
      url: "/pages/product/product?id=" + encodeURIComponent(id)
    })
  }
})
