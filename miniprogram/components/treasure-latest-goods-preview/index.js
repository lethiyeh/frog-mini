function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value, fallback = 0) {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

Component({
  properties: {
    goods: {
      type: Array,
      value: []
    }
  },

  data: {
    previewGoods: [],
    activeRewardGoodsId: ""
  },

  observers: {
    goods(goods) {
      this.syncPreviewGoods(goods)
    }
  },

  lifetimes: {
    attached() {
      this.syncPreviewGoods(this.data.goods)
    }
  },

  methods: {
    getGoodsImage(item) {
      return normalizeText(
        (Array.isArray(item.imageUrls) ? item.imageUrls[0] : "") ||
        item.goodsImages?.squareCover ||
        item.goodsImages?.cover ||
        item.goodsImages?.freshCover ||
        item.goodsImages?.featuredCover
      )
    },

    syncPreviewGoods(goods) {
      const list = Array.isArray(goods) ? goods : []
      const previewGoods = list
        .filter(item => {
          return item &&
            item.status === "onshelf" &&
            item.visibility === "public" &&
            normalizeNumber(item.bonusAmount || item.bonus_amount, 0) > 0
        })
        .sort((a, b) => normalizeNumber(b.onshelfTime, 0) - normalizeNumber(a.onshelfTime, 0))
        .slice(0, 6)
        .map(item => {
          const rewardValue = normalizeNumber(item.bonusAmount || item.bonus_amount, 0)

          return {
            id: normalizeText(item.id || item.goods_id || item._id),
            name: normalizeText(item.title || item.name) || "未命名商品",
            price: normalizeText(item.price || "0"),
            rewardValue,
            shopName: normalizeText(item.shopName || item.shop_name) || "合作伙伴",
            image: this.getGoodsImage(item)
          }
        })

      const activeRewardGoodsId = previewGoods.some(item => item.id === this.data.activeRewardGoodsId)
        ? this.data.activeRewardGoodsId
        : ""
      this.setData({ previewGoods, activeRewardGoodsId })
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

      this.triggerEvent("goodstap", { id })
    },

    handleViewAllTap() {
      this.triggerEvent("viewalltap")
    }
  }
})
