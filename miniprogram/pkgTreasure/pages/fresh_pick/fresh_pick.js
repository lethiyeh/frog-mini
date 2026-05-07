const db = wx.cloud.database()
const GOODS_COLLECTION = "fc_goods"

Page({
  data: {
    goodsList: []
  },

  onLoad() {
    this.loadFreshGoods()
  },

  onShow() {
    this.loadFreshGoods()
  },

  async loadFreshGoods() {
    const now = Date.now()
    const limitMs = 24 * 60 * 60 * 1000
    let goodsList = []

    try {
      const res = await db.collection(GOODS_COLLECTION)
        .where({
          status: "onshelf",
          visibility: "public"
        })
        .limit(100)
        .get()
      goodsList = Array.isArray(res.data) ? res.data : []
    } catch (error) {
      console.error("读取云端新鲜商品失败：", error)
    }

    const freshGoods = (goodsList || [])
      .filter(item => {
        const onshelfTime = Number(item.onshelfTime || 0)
        const totalRecommend = Number(item.totalRecommend || 0)

        return (
          item &&
          item.status === "onshelf" &&
          item.visibility === "public" &&
          onshelfTime > 0 &&
          now - onshelfTime <= limitMs &&
          totalRecommend < 100
        )
      })
      .sort((a, b) => Number(b.onshelfTime || 0) - Number(a.onshelfTime || 0))
      .slice(0, 10)
      .map(item => ({
        id: item.goods_id || item.id || item._id || "",
        title: item.title || "未命名商品",
        intro: item.intro || "刚刚上架，来看看会不会是你想点开的新宝藏。",
        image: item.goodsImages?.cover || item.cover_url || item.coverUrl || "https://dummyimage.com/1200x720/1FAD83/ffffff&text=NEW+TREASURE",
        joinText: this.getJoinText(item.onshelfTime),
        clue: item.clue3 || "先去看看",
        price: item.price || "0"
      }))

    this.setData({
      goodsList: freshGoods
    })
  },

  getJoinText(onshelfTime) {
    const diff = Date.now() - Number(onshelfTime || 0)
    const hour = Math.floor(diff / (60 * 60 * 1000))

    if (hour < 1) {
      return "刚刚加入"
    }

    if (hour < 24) {
      return `${hour}小时前加入`
    }

    return "一天前加入"
  },

  goBack() {
    wx.navigateBack({
      delta: 1,
      fail: () => {
        wx.switchTab({
          url: "/pages/treasure/treasure"
        })
      }
    })
  },

  openProduct(e) {
    const id = e.currentTarget.dataset.id || ""
    if (!id) return

    wx.navigateTo({
      url: `/pkgTreasure/pages/product/product?id=${id}`
    })
  }
})
