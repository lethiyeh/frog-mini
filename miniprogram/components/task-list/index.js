Component({
  properties: {
    items: {
      type: Array,
      value: []
    },
    variant: {
      type: String,
      value: "entry"
    },
    title: {
      type: String,
      value: ""
    },
    sub: {
      type: String,
      value: ""
    }
  },

  methods: {
    handleItemTap(e) {
      const index = Number(e.currentTarget.dataset.index)
      const list = Array.isArray(this.properties.items) ? this.properties.items : []
      const item = list[index]

      if (!item) return

      this.triggerEvent("itemtap", {
        item,
        index
      })
    },

    handleActionTap(e) {
      const dataset = (e && e.currentTarget && e.currentTarget.dataset) || {}
      const index = Number(dataset.index)
      const list = Array.isArray(this.properties.items) ? this.properties.items : []
      const item = list[index] || dataset.item

      if (!item) return

      this.triggerEvent("actiontap", {
        item,
        index
      })
    },

    handleCollectionActionTap(e) {
      const sectionIndex = Number(e.currentTarget.dataset.sectionIndex)
      const cardIndex = Number(e.currentTarget.dataset.cardIndex)
      const sectionList = Array.isArray(this.properties.items) ? this.properties.items : []
      const section = sectionList[sectionIndex] || {}
      const cardList = Array.isArray(section.cards) ? section.cards : []
      const card = cardList[cardIndex]

      if (!card) return

      this.triggerEvent("collectionactiontap", {
        section,
        card,
        sectionIndex,
        cardIndex
      })
    },

    handleCollectionCardTap(e) {
      const sectionIndex = Number(e.currentTarget.dataset.sectionIndex)
      const cardIndex = Number(e.currentTarget.dataset.cardIndex)
      const sectionList = Array.isArray(this.properties.items) ? this.properties.items : []
      const section = sectionList[sectionIndex] || {}
      const cardList = Array.isArray(section.cards) ? section.cards : []
      const card = cardList[cardIndex]

      if (!card || !card.isCollected) return

      this.triggerEvent("collectioncardtap", {
        section,
        card,
        sectionIndex,
        cardIndex
      })
    }
  }
})
