const merchantCloudService = require("../../services/merchant-cloud-service")
const merchantAccessGuard = require("../../services/merchant-access-guard")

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
    if (!(await this.ensureMerchantAccess())) return
    await this.loadStoreContext()
  },

  async onShow() {
    if (!(await this.ensureMerchantAccess({ silent: true }))) return
    await this.loadStoreContext()
  },

  ensureMerchantAccess(options = {}) {
    return merchantAccessGuard.ensureMerchantAccess(this, Object.assign({
      identityMessage: "更多功能请先登录",
      merchantMessage: "开通商户身份后，才能进入销售宝典。"
    }, options))
  },

  getLockedStoreId() {
    return normalizeText(merchantCloudService.getLocalMerchantId && merchantCloudService.getLocalMerchantId())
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

  async handleToolTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const url = e.currentTarget.dataset.url || ""
    if (!url) return

    wx.navigateTo({ url })
  },

  handleBackHome() {
    wx.navigateTo({
      url: "/pkg/base/hunter_center/hunter_center?scene=self"
    })
  },

  handleGoStoreList() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_store_list/merchant_store_list"
    })
  }
})
