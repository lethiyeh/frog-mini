const merchantCloudService = require("../../services/merchant-cloud-service")

const LOGO_TONES = [
  "red",
  "orange",
  "gold",
  "green",
  "blue",
  "pink",
  "purple",
  "deepgreen"
]

function getStableTone(text) {
  const source = String(text || "店")
  let hash = 0
  for (let index = 0; index < source.length; index += 1) {
    hash = (hash + source.charCodeAt(index) * (index + 1)) % LOGO_TONES.length
  }
  return LOGO_TONES[hash]
}

Page({
  data: {
    storeList: [],
    npcAvatar: "/images/npc/guaxixi.png"
  },

  async onLoad() {
    await this.loadStores()
  },

  async onShow() {
    await this.loadStores()
  },

  async loadStores() {
    const sourceList = await merchantCloudService.getMerchantList()
    const storeList = sourceList.map(item => Object.assign({}, item, {
      logoText: String(item.shopName || "店").trim().charAt(0) || "店",
      logoTone: getStableTone(item.shopName || item.merchantId || "店")
    }))
    this.setData({ storeList })
  },

  handleCreateTap() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_store_create/merchant_store_create"
    })
  },

  handleStoreTap(e) {
    const storeId = e.currentTarget.dataset.id || ""
    if (!storeId) return

    merchantCloudService.setCurrentMerchantId(storeId)
    wx.redirectTo({
      url: "/pkgBase/pages/merchant_home/merchant_home"
    })
  }
})
