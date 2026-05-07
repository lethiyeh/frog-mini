const merchantCloudService = require("../../services/merchant-cloud-service")

function triggerStrongHaptic() {
  if (!wx || typeof wx.vibrateShort !== "function") return

  try {
    wx.vibrateShort({ type: "heavy" })
  } catch (error) {
    try {
      wx.vibrateShort()
    } catch (fallbackError) {
      // Ignore haptic failures in unsupported environments.
    }
  }
}

Page({
  data: {
    pageTitle: "商家后台",
    merchantInfo: {
      avatarText: "FC",
      logoUrl: "",
      name: "FC 共建商家",
      type: "单店",
      status: "经营中",
      contact: "商家负责人",
      phone: "138 0000 0000",
      address: "请在店铺装修中完善详细地址"
    },
    quickActions: [
      {
        key: "quickPublishGoods",
        title: "发布商品",
        icon: "+",
        tone: "role-green",
        url: "/pkgBase/pages/merchant_goods_publish/merchant_goods_publish"
      },
      {
        key: "quickOnshelfGoods",
        title: "在售商品",
        icon: "售",
        tone: "role-gold",
        url: "/pkgBase/pages/merchant_onshelf_goods/merchant_onshelf_goods"
      },
      {
        key: "quickOrders",
        title: "查看订单",
        icon: "#",
        tone: "role-red",
        url: "/pkgBase/pages/merchant_orders/merchant_orders"
      },
      {
        key: "quickProfile",
        title: "店铺装修",
        icon: "i",
        tone: "role-blue",
        url: "/pkgBase/pages/merchant_profile/merchant_profile"
      }
    ],
    moduleCards: [
      {
        key: "goodsList",
        title: "商品列表",
        desc: "查看与管理已创建商品",
        code: "GOODS",
        tone: "pastel-pink",
        status: "进入管理",
        url: "/pkgBase/pages/merchant_goods_list/merchant_goods_list"
      },
      {
        key: "offlineActivity",
        title: "线下活动",
        desc: "发布和管理你的线下活动",
        code: "RADAR",
        tone: "mist-blue",
        status: "进入活动",
        url: "/pkgBase/pages/merchant_offline_activity_list/merchant_offline_activity_list"
      },
      {
        key: "incomeCenter",
        title: "会员店收入",
        desc: "查看收入与经营概览",
        code: "VAULT",
        tone: "soft-green",
        status: "查看概览",
        url: "/pkgBase/pages/merchant_income_center/merchant_income_center"
      },
      {
        key: "salesGuide",
        title: "销售宝典",
        desc: "查看销售引导内容",
        code: "GUIDE",
        tone: "sun-yellow",
        status: "查看指南",
        url: "/pkgBase/pages/merchant_sales_guide/merchant_sales_guide"
      },
      {
        key: "customerArchive",
        title: "顾客线索",
        desc: "维护客户经营线索",
        code: "CRM",
        tone: "peach",
        status: "维护线索",
        url: "/pkgBase/pages/merchant_customer_archive/merchant_customer_archive"
      },
      {
        key: "warehouseGoods",
        title: "仓库商品",
        desc: "管理未上架商品库存",
        code: "STOCK",
        tone: "fog-gray",
        status: "管理库存",
        url: "/pkgBase/pages/merchant_warehouse_goods/merchant_warehouse_goods"
      }
    ]
  },

  async onLoad() {
    await this.loadPageTitle()
  },

  async onShow() {
    await this.loadPageTitle()
  },

  async loadPageTitle() {
    try {
      const profile = await merchantCloudService.getMerchantProfile()
      const shopName = profile && profile.shopName
      const logoUrl = profile && profile.logoUrl
      const avatarText = String(shopName || "店").trim().charAt(0) || "店"

      this.setData({
        pageTitle: shopName || "商家后台",
        merchantInfo: Object.assign({}, this.data.merchantInfo, {
          avatarText,
          logoUrl: logoUrl || ""
        })
      })
    } catch (error) {
      console.error("读取会员店标题失败：", error)
      this.setData({
        pageTitle: "商家后台"
      })
    }
  },

  handleProfileTap() {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_profile/merchant_profile"
    })
  },

  handleModuleTap(event) {
    const { url } = event.currentTarget.dataset

    if (url) {
      triggerStrongHaptic()
      wx.navigateTo({ url })
    }
  }
})
