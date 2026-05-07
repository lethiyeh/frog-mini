function buildBlocks(activeIndex, total) {
  const safeTotal = Number(total || 10)
  const safeActiveIndex = Number(activeIndex || 0)

  return Array.from({ length: safeTotal }).map((_, index) => {
    const distance = (index - safeActiveIndex + safeTotal) % safeTotal
    return {
      id: index,
      active: distance >= 0 && distance < 4
    }
  })
}

Component({
  properties: {
    visible: {
      type: Boolean,
      value: true
    },
    text: {
      type: String,
      value: "加载中..."
    },
    subtext: {
      type: String,
      value: "请稍等一下，内容正在赶来"
    },
    theme: {
      type: String,
      value: "light"
    }
  },

  data: {
    activeIndex: 0,
    blockCount: 10,
    blocks: buildBlocks(0, 10)
  },

  lifetimes: {
    attached() {
      if (this.properties.visible) {
        this.startLoadingAnimation()
      }
    },
    detached() {
      this.stopLoadingAnimation()
    }
  },

  observers: {
    visible(visible) {
      if (visible) {
        this.startLoadingAnimation()
      } else {
        this.stopLoadingAnimation()
      }
    }
  },

  methods: {
    startLoadingAnimation() {
      this.stopLoadingAnimation()

      this.setData({
        activeIndex: 0,
        blocks: buildBlocks(0, this.data.blockCount)
      })

      this.loadingTimer = setInterval(() => {
        const nextIndex = (this.data.activeIndex + 1) % this.data.blockCount

        this.setData({
          activeIndex: nextIndex,
          blocks: buildBlocks(nextIndex, this.data.blockCount)
        })
      }, 140)
    },

    stopLoadingAnimation() {
      if (this.loadingTimer) {
        clearInterval(this.loadingTimer)
        this.loadingTimer = null
      }
    }
  }
})