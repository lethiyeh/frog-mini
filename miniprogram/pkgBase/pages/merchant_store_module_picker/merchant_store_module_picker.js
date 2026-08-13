const merchantCloudService = require("../../services/merchant-cloud-service")
const userStateService = require("../../../shared/services/user-state-service")

const WIDGET_OPTIONS = [
  { key: "favorite", label: "收藏", icon: "+" },
  { key: "contact", label: "联系", icon: "✓" },
  { key: "share", label: "分享", icon: "" }
]

const CATEGORY_OPTIONS = [
  { key: "store", label: "店铺介绍", colorIndex: 0 },
  { key: "goods", label: "商品", colorIndex: 1 },
  { key: "widgets", label: "小组件", colorIndex: 2 },
  { key: "ads", label: "广告图", colorIndex: 9 },
  { key: "text", label: "文字", colorIndex: 6 }
]

const STORE_OPTIONS = [
  {
    type: "store_intro",
    title: "店铺介绍",
    desc: "店招、LOGO、店名和介绍",
    sample: "店铺门面卡"
  }
]

const GOODS_OPTIONS = [
  { type: "goods_two_col", title: "四宫格", desc: "四个正方形商品位，适合干净展示", mock: "four" },
  { type: "goods_two", title: "双品推荐", desc: "一行两个主推商品", mock: "two" },
  { type: "goods_three", title: "三品一排", desc: "一行三个商品，适合系列展示", mock: "threeLine" },
  { type: "goods_large", title: "大图商品", desc: "大图强展示，适合主推单品", mock: "large" },
  { type: "goods_list", title: "列表商品", desc: "图文列表，适合多规格说明", mock: "list" },
  { type: "goods_multi_image", title: "多图商品", desc: "一张主图加三张小图，适合多图商品", mock: "multi" },
  { type: "goods_nine_grid", title: "九宫格", desc: "九张正方形图，一组一组滑动展示", mock: "nine" },
  { type: "goods_slide", title: "左滑商品", desc: "横向滑动，适合上新专区", mock: "slide" },
  { type: "goods_ranking", title: "推荐排行", desc: "榜单展示，适合爆款推荐", mock: "ranking" }
]

const AD_OPTIONS = [
  {
    type: "ad_large",
    title: "大图广告",
    desc: "正方形主图，适合平台特色展示",
    mock: "large"
  },
  {
    type: "ad_carousel",
    title: "轮播广告",
    desc: "多张滑动，适合多活动展示",
    mock: "carousel"
  }
]

const TEXT_OPTIONS = [
  {
    type: "text_title",
    title: "标题",
    desc: "大字标题，用来突出分区主题",
    sample: "大标题"
  },
  {
    type: "text_body",
    title: "正文",
    desc: "纯文字说明，用来表达内容",
    sample: "正文内容"
  }
]

const WIDGET_MODULE_OPTIONS = [
  {
    type: "widget_spacer",
    title: "空格",
    desc: "纯留白，无边框，拉开模块距离",
    mock: "spacer"
  },
  {
    type: "widget_line_solid",
    title: "横线",
    desc: "细实线分隔，无边框",
    mock: "solid"
  },
  {
    type: "widget_line_dashed",
    title: "虚线",
    desc: "细虚线分隔，无边框",
    mock: "dashed"
  }
]

const STORE_MODULE_PICKER_SELECTED_KEY = "merchant_store_module_picker_selected"

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeSelected(value) {
  const text = normalizeText(value)
  if (!text) return []
  const knownKeys = WIDGET_OPTIONS.map(item => item.key)
  return text.split(",").map(item => normalizeText(item)).filter(key => knownKeys.indexOf(key) !== -1)
}

function normalizeSelectedFromModules(value) {
  if (!Array.isArray(value)) return []
  return normalizeSelected(value.map(item => item && item.key).filter(Boolean).join(","))
}

function buildWidgets(selectedKeys) {
  return WIDGET_OPTIONS.map(item => Object.assign({}, item, {
    selected: selectedKeys.indexOf(item.key) !== -1
  }))
}

function getSelectedFromPreviousPage() {
  const pages = typeof getCurrentPages === "function" ? getCurrentPages() : []
  const previousPage = pages.length > 1 ? pages[pages.length - 2] : null
  return previousPage && previousPage.data
    ? normalizeSelectedFromModules(previousPage.data.actionModules)
    : []
}

function triggerLightHaptic() {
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

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  return { fcId, forceVisitorMode, canUseFcIdentity: !!fcId && !forceVisitorMode }
}

Page({
  data: {
    categories: CATEGORY_OPTIONS,
    activeCategory: "goods",
    selectedKeys: [],
    widgets: buildWidgets([]),
    storeOptions: STORE_OPTIONS,
    goodsOptions: GOODS_OPTIONS,
    adOptions: AD_OPTIONS,
    textOptions: TEXT_OPTIONS,
    widgetModuleOptions: WIDGET_MODULE_OPTIONS
  },

  async onLoad(options) {
    if (!(await this.ensureMerchantAccess())) return
    const selectedFromQuery = normalizeText(options && options.selected)
    const selectedFromStorage = normalizeText(wx.getStorageSync(STORE_MODULE_PICKER_SELECTED_KEY))
    const selectedFromPreviousPage = getSelectedFromPreviousPage()
    const selectedKeys = selectedFromPreviousPage.length
      ? selectedFromPreviousPage
      : normalizeSelected(selectedFromQuery || selectedFromStorage)
    this.setData({
      activeCategory: normalizeText(options && options.category) || this.data.activeCategory,
      selectedKeys,
      widgets: buildWidgets(selectedKeys)
    })
  },

  showIdentityGuide(identity) {
    if (this.guardModalVisible) return
    this.guardModalVisible = true
    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去登录",
      success: res => {
        if (res.confirm) {
          if (identity.forceVisitorMode && identity.fcId) userStateService.clearForceVisitorMode()
          wx.navigateTo({
            url: identity.forceVisitorMode && identity.fcId
              ? "/pages/register/register" : "/pages/register/register"
          })
          return
        }
        wx.navigateBack()
      },
      complete: () => {
        this.guardModalVisible = false
      }
    })
  },

  showMerchantRequiredGuide() {
    if (this.guardModalVisible) return
    this.guardModalVisible = true
    wx.showModal({
      title: "需要商户身份",
      content: "开通商户身份后，才能装修店铺。",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去开通",
      success: res => {
        if (res.confirm) {
          wx.navigateTo({ url: "/pkgBase/pages/merchant_store_create/merchant_store_create" })
          return
        }
        wx.navigateBack()
      },
      complete: () => {
        this.guardModalVisible = false
      }
    })
  },

  async ensureMerchantAccess() {
    const identity = getPrivateIdentity()
    if (!identity.canUseFcIdentity) {
      this.showIdentityGuide(identity)
      return false
    }

    const profile = await merchantCloudService.getMerchantProfile()
    if (!profile) {
      this.showMerchantRequiredGuide()
      return false
    }

    return true
  },

  async toggleWidget(e) {
    if (!(await this.ensureMerchantAccess())) return
    const key = normalizeText(e.currentTarget.dataset.key)
    if (!key) return

    triggerLightHaptic()
    const selectedKeys = this.data.selectedKeys
    const exists = selectedKeys.indexOf(key) !== -1
    const nextKeys = exists
      ? selectedKeys.filter(item => item !== key)
      : selectedKeys.concat(key)

    this.setData({
      selectedKeys: nextKeys,
      widgets: buildWidgets(nextKeys)
    })
  },

  handleCategoryTap(e) {
    const key = normalizeText(e.currentTarget.dataset.key)
    if (!key) return

    triggerLightHaptic()
    this.setData({
      activeCategory: key
    })
  },

  async handleAdModuleTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const type = normalizeText(e.currentTarget.dataset.type)
    const option = AD_OPTIONS.find(item => item.type === type)
    if (!option) return

    triggerLightHaptic()
    if (option.type === "ad_carousel") {
      wx.navigateTo({
        url: "/pkgBase/pages/merchant_carousel_ad_editor/merchant_carousel_ad_editor",
        events: {
          carouselAdDone: data => {
            const images = data && Array.isArray(data.images) ? data.images : []
            const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
            if (channel && channel.emit) {
              channel.emit("adModuleSelected", {
                type: option.type,
                images
              })
            }
            wx.navigateBack()
          }
        }
      })
      return
    }

    const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (channel && channel.emit) {
      channel.emit("adModuleSelected", {
        type: option.type
      })
    }
    wx.navigateBack()
  },

  async handleStoreModuleTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const type = normalizeText(e.currentTarget.dataset.type)
    const option = STORE_OPTIONS.find(item => item.type === type)
    if (!option) return

    triggerLightHaptic()
    const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (channel && channel.emit) {
      channel.emit("storeModuleSelected", {
        type: option.type
      })
    }
    wx.navigateBack()
  },

  async handleGoodsModuleTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const type = normalizeText(e.currentTarget.dataset.type)
    const option = GOODS_OPTIONS.find(item => item.type === type)
    if (!option) return

    triggerLightHaptic()
    const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (channel && channel.emit) {
      channel.emit("productModuleSelected", {
        type: option.type,
        title: option.title
      })
    }
    wx.navigateBack()
  },

  async handleTextModuleTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const type = normalizeText(e.currentTarget.dataset.type)
    const option = TEXT_OPTIONS.find(item => item.type === type)
    if (!option) return

    triggerLightHaptic()
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_text_module_editor/merchant_text_module_editor?type=${encodeURIComponent(option.type)}`,
      events: {
        textModuleDone: data => {
          const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
          if (channel && channel.emit) {
            channel.emit("textModuleSelected", data || {})
          }
          wx.navigateBack()
        }
      }
    })
  },

  async handleWidgetModuleTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const type = normalizeText(e.currentTarget.dataset.type)
    const option = WIDGET_MODULE_OPTIONS.find(item => item.type === type)
    if (!option) return

    triggerLightHaptic()
    const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (channel && channel.emit) {
      channel.emit("widgetModuleSelected", {
        type: option.type,
        title: option.title
      })
    }
    wx.navigateBack()
  },

  async handleDone() {
    if (!(await this.ensureMerchantAccess())) return
    triggerLightHaptic()
    const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (channel && channel.emit) {
      channel.emit("moduleSelectionDone", {
        keys: this.data.selectedKeys
      })
    }
    wx.navigateBack()
  }
})
