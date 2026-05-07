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
  properties: {
    goods: {
      type: Array,
      value: []
    }
  },

  observers: {
    goods(goods) {
      this.syncDisplayItems(goods)
    }
  },

  lifetimes: {
    attached() {
      this.syncDisplayItems(this.data.goods)
    }
  },

  data: {
    displayItems: []
  },

  methods: {
    buildPlaceholder(index) {
      return {
        id: `placeholder-${index}`,
        isPlaceholder: true,
        badge: "预留位",
        name: "等待新品上线",
        intro: "真实内容上线后，会自动补到这里",
        time: "新品席位",
        price: "--",
        shopName: "预留给下一件好物"
      }
    },

    syncDisplayItems(goods) {
      const realGoods = Array.isArray(goods) ? goods : []
      const displayItems = realGoods.slice()
      const minCount = 5

      for (let i = displayItems.length; i < minCount; i += 1) {
        displayItems.push(this.buildPlaceholder(i + 1))
      }

      this.setData({ displayItems })
    },

    handleTap(e) {
      const item = e.currentTarget.dataset.item || {}
      if (item.isPlaceholder) return

      triggerLightHaptic()

      this.triggerEvent("goodstap", {
        id: item.id || "",
        name: item.name || ""
      })
    },

    refreshTap() {
      triggerLightHaptic()
      this.triggerEvent("refreshtap")
    }
  }
})
