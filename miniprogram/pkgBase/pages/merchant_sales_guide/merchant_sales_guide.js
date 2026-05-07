const merchantCloudService = require("../../services/merchant-cloud-service")

const CURRENT_MERCHANT_KEY = "pkgbase_current_merchant_id"
const LEGACY_CURRENT_STORE_KEY = "fc_current_store_id"

function normalizeText(value) {
  return String(value || "").trim()
}

Page({
  data: {
    loading: false,
    hasStoreContext: true,
    storeId: "",
    storeName: "当前会员店",
    merchantType: "会员店",
    toolCards: [
      {
        key: "goldMall",
        title: "金币商城",
        desc: "为本店预留金币兑换和金币玩法配置入口。",
        status: "待配置",
        url: "/pkgBase/pages/merchant_gold_mall/merchant_gold_mall"
      },
      {
        key: "newGoods",
        title: "新品上线",
        desc: "为本店新品冷启动、上线节奏和首批曝光预留入口。",
        status: "待配置",
        url: "/pkgBase/pages/merchant_new_goods_campaign/merchant_new_goods_campaign"
      },
      {
        key: "oldCustomer",
        title: "老客户专享",
        desc: "为本店老客户复购和专享权益预留入口。",
        status: "待配置",
        url: "/pkgBase/pages/merchant_old_customer_offer/merchant_old_customer_offer"
      },
      {
        key: "buyTen",
        title: "买十送一",
        desc: "为本店复购型赠送玩法预留入口。",
        status: "待配置",
        url: "/pkgBase/pages/merchant_buy_ten_get_one/merchant_buy_ten_get_one"
      }
    ]
  },

  async onLoad() {
    await this.loadStoreContext()
  },

  async onShow() {
    await this.loadStoreContext()
  },

  getLockedStoreId() {
    return (
      normalizeText(wx.getStorageSync(CURRENT_MERCHANT_KEY)) ||
      normalizeText(wx.getStorageSync(LEGACY_CURRENT_STORE_KEY))
    )
  },

  async loadStoreContext() {
    const storeId = this.getLockedStoreId()

    if (!storeId) {
      this.setData({
        hasStoreContext: false,
        storeId: "",
        storeName: "未选择会员店",
        merchantType: "未锁定"
      })
      return
    }

    this.setData({ loading: true })

    try {
      const list = await merchantCloudService.getMerchantList()
      const match = (list || []).find(item => {
        return normalizeText(item.merchantId || item.merchant_id || item.store_id) === storeId
      }) || {}

      this.setData({
        hasStoreContext: true,
        storeId,
        storeName: normalizeText(match.shopName || match.shop_name) || "当前会员店",
        merchantType: merchantCloudService.normalizeMerchantType(match.merchantType || match.merchant_type)
      })
    } catch (error) {
      console.error("读取销售宝典店铺上下文失败：", error)
      this.setData({
        hasStoreContext: true,
        storeId,
        storeName: "当前会员店",
        merchantType: "会员店"
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  handleToolTap(e) {
    const url = e.currentTarget.dataset.url || ""
    if (!url) return

    wx.navigateTo({ url })
  },

  handleBackHome() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_home/merchant_home"
    })
  },

  handleGoStoreList() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_store_list/merchant_store_list"
    })
  }
})
