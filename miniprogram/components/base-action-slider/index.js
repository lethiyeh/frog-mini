Component({
  properties: {
    cards: {
      type: Array,
      value: [],
      observer(newVal) {
        this.updateProgressDots(newVal)
      }
    }
  },

  data: {
    currentIndex: 0,
    progressDots: []
  },

  lifetimes: {
    attached() {
      this.updateProgressDots(this.data.cards || [])
    }
  },

  methods: {
    updateProgressDots(cards) {
      const list = Array.isArray(cards) ? cards : []
      const progressDots = list.map((_, index) => index)
      const maxIndex = progressDots.length ? progressDots.length - 1 : 0
      const safeCurrentIndex = Math.min(
        Number(this.data.currentIndex || 0),
        maxIndex
      )

      this.setData({
        progressDots,
        currentIndex: safeCurrentIndex
      })
    },

    handleSwiperChange(e) {
      const current = Number((e && e.detail && e.detail.current) || 0)
      this.setData({
        currentIndex: current
      })
    },

    handleCardTap(e) {
      const dataset =
        (e && e.currentTarget && e.currentTarget.dataset) || {}

      const key = String(dataset.key || "").trim()
      const route = String(dataset.route || "").trim()
      const comingSoonText = String(
        dataset.comingSoonText || dataset.comingsoontext || ""
      ).trim()

      if (!key && !route) return

      this.triggerEvent("cardtap", {
        key,
        route,
        comingSoonText
      })
    }
  }
})
