const merchantCloudService = require("../../services/merchant-cloud-service")

const db = wx.cloud.database()
const GOODS_COLLECTION = "fc_goods"
const FAVORITE_STORE_STORAGE_KEY = "fc_favorite_stores"

const EDITABLE_TEXT_FIELDS = {
  shopName: {
    title: "店铺名称",
    placeholder: "请输入店铺名称",
    emptyText: "未填写"
  },
  intro: {
    title: "店铺介绍",
    placeholder: "介绍店铺、发货说明、特色服务，支持插入图片",
    emptyText: "填写店铺介绍"
  },
  city: {
    title: "所在城市",
    placeholder: "请输入所在城市",
    emptyText: "未填写"
  },
  category: {
    title: "经营类目",
    placeholder: "请输入经营类目",
    emptyText: "未填写"
  },
  contact: {
    title: "联系方式",
    placeholder: "请输入联系电话",
    emptyText: "未填写电话"
  },
  wechat: {
    title: "微信",
    placeholder: "请输入微信号",
    emptyText: "未填写微信"
  }
}

const CITY_OPTIONS = ["昆明", "其他"]

const STORE_CATEGORY_OPTIONS = [
  {
    name: "好吃的",
    desc: "休闲零食、冲调饮品、粮油调味、生鲜特产、酒水饮料、滋补保健"
  },
  {
    name: "好玩的",
    desc: "玩具潮玩、手办模型、盲盒桌游、解压娱乐、户外玩具"
  },
  {
    name: "好看的",
    desc: "男女服饰、鞋履箱包、时尚配饰、美妆护肤、彩妆香水、饰品珠宝"
  },
  {
    name: "好用的",
    desc: "家居日用、厨卫清洁、收纳整理、家纺床品、小家电、个护洗护、文具办公"
  },
  {
    name: "好养的",
    desc: "宠物主粮、宠物零食、宠物用品"
  },
  {
    name: "好学的",
    desc: "文具教辅、书籍读物、办公数码配件"
  },
  {
    name: "好动的",
    desc: "运动器材、户外装备、健身用品、瑜伽舞蹈"
  }
]

const MODULE_CATEGORIES = [
  { key: "goods", label: "商品" },
  { key: "nav", label: "导航" },
  { key: "ad", label: "广告" },
  { key: "text", label: "文字" },
  { key: "social", label: "涨粉" },
  { key: "marketing", label: "营销" }
]

const MODULE_CATALOG = [
  {
    key: "goods_two",
    category: "goods",
    title: "两列商品",
    desc: "适合展示主推商品",
    premium: false
  },
  {
    key: "goods_large",
    category: "goods",
    title: "大图商品",
    desc: "适合单个重点宝贝",
    premium: false
  },
  {
    key: "goods_rank",
    category: "goods",
    title: "推荐排行",
    desc: "适合热卖和精选",
    premium: true
  },
  {
    key: "nav_text",
    category: "nav",
    title: "文字导航",
    desc: "分类入口更清楚",
    premium: false
  },
  {
    key: "nav_image",
    category: "nav",
    title: "图片导航",
    desc: "适合有固定类目",
    premium: false
  },
  {
    key: "ad_large",
    category: "ad",
    title: "大图广告",
    desc: "适合活动和主推",
    premium: false
  },
  {
    key: "ad_carousel",
    category: "ad",
    title: "轮播广告",
    desc: "适合多张宣传图",
    premium: false
  },
  {
    key: "text_title",
    category: "text",
    title: "大标题",
    desc: "做一个清楚分区",
    premium: false
  },
  {
    key: "text_note",
    category: "text",
    title: "店长笔记",
    desc: "写故事和推荐理由",
    premium: false
  },
  {
    key: "social_follow",
    category: "social",
    title: "加入关注",
    desc: "收藏会员店动态",
    premium: false
  },
  {
    key: "contact_store",
    category: "social",
    title: "联系店家",
    desc: "咨询商品和服务",
    premium: false
  },
  {
    key: "marketing_coupon",
    category: "marketing",
    title: "优惠提示",
    desc: "展示券和福利",
    premium: true
  }
]

const DEFAULT_MODULE_KEYS = ["social_follow", "text_note", "contact_store"]

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value) {
  const num = Number(value || 0)
  return Number.isFinite(num) ? num : 0
}

function isCloudOrRemoteUrl(value) {
  const text = normalizeText(value)
  return text.indexOf("cloud://") === 0 || text.indexOf("https://") === 0
}

function isLocalTempUrl(value) {
  const text = normalizeText(value)
  if (!text) return false
  return !isCloudOrRemoteUrl(text)
}

function getAvatarText(value) {
  return normalizeText(value).charAt(0) || "店"
}

function formatJoinDate(value) {
  if (!value) return ""
  const date = value instanceof Date ? value : new Date(value)
  const time = date.getTime()
  if (!Number.isFinite(time)) return ""
  return `${date.getFullYear()}.${date.getMonth() + 1}.${date.getDate()}`
}

function buildStoreContactInfo(phoneValue, wechatValue) {
  const phone = normalizeText(phoneValue)
  const wechat = normalizeText(wechatValue)
  return {
    phone,
    wechat,
    raw: phone,
    phoneText: phone || "未填写电话",
    wechatText: wechat || "未填写微信"
  }
}

function normalizeImageList(value) {
  return Array.isArray(value) ? value.map(item => normalizeText(item)).filter(Boolean) : []
}

function extractImageSourcesFromHtml(html) {
  const text = String(html || "")
  const sources = []
  const pattern = /<img[^>]+src=["']([^"']+)["'][^>]*>/gi
  let match = pattern.exec(text)

  while (match) {
    const src = normalizeText(match[1])
    if (src && sources.indexOf(src) === -1) {
      sources.push(src)
    }
    match = pattern.exec(text)
  }

  return sources
}

function removeImageFromHtml(html, src) {
  const safeSrc = normalizeText(src)
  if (!safeSrc) return html || ""
  const escapedSrc = safeSrc.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
  const wrappedPattern = new RegExp(`<p[^>]*>\\s*<img[^>]+src=["']${escapedSrc}["'][^>]*>\\s*</p>`, "gi")
  const imagePattern = new RegExp(`<img[^>]+src=["']${escapedSrc}["'][^>]*>`, "gi")
  return String(html || "").replace(wrappedPattern, "").replace(imagePattern, "")
}

function escapeHtml(value) {
  return normalizeText(value)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;")
}

function buildIntroHtml(text, images) {
  const paragraphs = escapeHtml(text)
    .split(/\n+/)
    .map(item => normalizeText(item))
    .filter(Boolean)
    .map(item => `<p>${item}</p>`)
  const imageNodes = normalizeImageList(images).map(src => `<p><img src="${src}" style="max-width:100%;height:auto;" /></p>`)
  return paragraphs.concat(imageNodes).join("") || "<p></p>"
}

function triggerLightHaptic() {
  if (!wx || typeof wx.vibrateShort !== "function") return

  try {
    wx.vibrateShort({ type: "light" })
  } catch (error) {
    try {
      wx.vibrateShort()
    } catch (fallbackError) {
      // Ignore haptic failures in unsupported environments.
    }
  }
}

Page({
  hasLoadedProfile: false,
  hasLocalChanges: false,
  introEditorCtx: null,

  data: {
    logoPreviewUrl: "",
    logoLocalPath: "",
    coverPreviewUrl: "",
    coverLocalPath: "",
    avatarText: "店",
    activePanel: "info",
    moduleCategories: MODULE_CATEGORIES,
    activeModuleCategory: "goods",
    selectedModuleKeys: DEFAULT_MODULE_KEYS,
    moduleCatalog: [],
    selectedModules: [],
    storeMetrics: [
      { key: "follow", label: "关注人数", value: "0" },
      { key: "sold", label: "总销售数", value: "0" },
      { key: "heat", label: "热度最高", value: "0" },
      { key: "recommend", label: "总推荐数", value: "0" }
    ],
    contactPanelVisible: false,
    detailPanelVisible: false,
    categoryPanelVisible: false,
    storeContactInfo: buildStoreContactInfo("", ""),
    cityOptions: CITY_OPTIONS,
    cityIndex: 0,
    storeCategoryOptions: STORE_CATEGORY_OPTIONS,
    storeCategoryNames: STORE_CATEGORY_OPTIONS.map(item => item.name),
    storeCategoryIndex: 0,
    activeStoreCategoryDesc: STORE_CATEGORY_OPTIONS[0].desc,
    uploadStatus: "idle",
    introEditorVisible: false,
    introDraft: "",
    introHtmlDraft: "",
    introImageDrafts: [],
    joinedDateText: "",
    form: {
      shopName: "",
      merchantType: "",
      contact: "",
      wechat: "",
      city: "",
      category: "",
      intro: "",
      introHtml: "",
      introImages: [],
      coverUrl: "",
      logoUrl: ""
    },
    decorationItems: []
  },

  async onLoad() {
    await this.loadProfile()
  },

  async onShow() {
    if (!this.hasLoadedProfile && !this.hasLocalChanges) {
      await this.loadProfile()
    }
  },

  async loadProfile() {
    if (this.hasLocalChanges) return

    const profile = await merchantCloudService.getMerchantProfile()
    if (!profile) {
      this.hasLoadedProfile = true
      this.refreshDecorationItems()
      this.refreshModuleCatalog()
      return
    }

    const logoUrl = profile.logoUrl || ""
    const coverUrl = profile.coverUrl || ""
    this.setData({
      "form.shopName": profile.shopName || "",
      "form.merchantType": profile.merchantType || "",
      "form.contact": profile.contact || "",
      "form.wechat": profile.wechat || "",
      "form.city": profile.city || "",
      "form.category": profile.category || "",
      "form.intro": profile.intro || "",
      "form.introHtml": profile.introHtml || buildIntroHtml(profile.intro || "", profile.introImages),
      "form.introImages": normalizeImageList(profile.introImages),
      "form.coverUrl": coverUrl,
      "form.logoUrl": logoUrl,
      avatarText: getAvatarText(profile.shopName),
      joinedDateText: formatJoinDate(profile.createdAt),
      selectedModuleKeys: this.normalizeModuleKeys(profile.decorationModules),
      coverPreviewUrl: isCloudOrRemoteUrl(coverUrl) ? coverUrl : "",
      coverLocalPath: isLocalTempUrl(coverUrl) ? coverUrl : "",
      logoPreviewUrl: isCloudOrRemoteUrl(logoUrl) ? logoUrl : "",
      logoLocalPath: isLocalTempUrl(logoUrl) ? logoUrl : ""
    }, () => {
      this.refreshPickerState()
      this.refreshDecorationItems()
      this.refreshStoreContactInfo()
      this.refreshModuleCatalog()
      this.loadStoreMetrics(profile)
      this.hasLoadedProfile = true
    })
  },

  async loadStoreMetrics(profile) {
    const storeId = merchantCloudService.getLocalMerchantId()
    const followCount = normalizeNumber(profile && profile.followCount)

    if (!storeId) {
      this.setStoreMetrics({ followCount })
      return
    }

    try {
      const res = await db.collection(GOODS_COLLECTION).where({
        store_id: storeId
      }).limit(200).get()
      const goodsList = Array.isArray(res.data) ? res.data : []
      this.setStoreMetrics(this.summarizeStoreMetrics(goodsList, followCount))
    } catch (error) {
      console.error("读取店铺装修统计失败：", error)
      this.setStoreMetrics({ followCount })
    }
  },

  summarizeStoreMetrics(goodsList, followCount) {
    let totalRecommend = 0
    let soldCount = 0
    let topRecommend = 0

    ;(goodsList || []).forEach(item => {
      const recommendValue = normalizeNumber(
        item.recommend_value ||
        item.recommendValue ||
        item.total_recommend ||
        item.totalRecommend ||
        item.recommend_count ||
        item.recommendCount
      )
      const itemRecommendCount = normalizeNumber(
        item.total_recommend ||
        item.totalRecommend ||
        item.recommend_count ||
        item.recommendCount ||
        item.recommend_value ||
        item.recommendValue
      )
      const itemSoldCount = normalizeNumber(
        item.sold_count ||
        item.soldCount ||
        item.sales_count ||
        item.salesCount ||
        item.total_sold ||
        item.totalSold ||
        item.gold_mall_sold_count ||
        item.goldMallSoldCount
      )

      totalRecommend += itemRecommendCount
      soldCount += itemSoldCount

      if (recommendValue > topRecommend) {
        topRecommend = recommendValue
      }
    })

    return {
      followCount,
      totalRecommend,
      soldCount,
      topRecommend
    }
  },

  setStoreMetrics(summary) {
    const data = summary || {}
    this.setData({
      storeMetrics: [
        { key: "follow", label: "关注人数", value: String(normalizeNumber(data.followCount)) },
        { key: "sold", label: "总销售数", value: String(normalizeNumber(data.soldCount)) },
        { key: "heat", label: "热度最高", value: String(normalizeNumber(data.topRecommend)) },
        { key: "recommend", label: "总推荐数", value: String(normalizeNumber(data.totalRecommend)) }
      ]
    })
  },

  markLocalChanged() {
    this.hasLocalChanges = true
  },

  refreshPickerState() {
    const cityIndex = Math.max(0, CITY_OPTIONS.indexOf(this.data.form.city))
    const storeCategoryIndex = Math.max(0, STORE_CATEGORY_OPTIONS.findIndex(item => item.name === this.data.form.category))
    const activeStoreCategory = STORE_CATEGORY_OPTIONS[storeCategoryIndex] || STORE_CATEGORY_OPTIONS[0]

    this.setData({
      cityIndex,
      storeCategoryIndex,
      activeStoreCategoryDesc: activeStoreCategory.desc
    })
  },

  normalizeModuleKeys(value) {
    const list = Array.isArray(value) ? value : []
    const knownKeys = MODULE_CATALOG.map(item => item.key)
    const nextKeys = list.filter(key => knownKeys.indexOf(key) !== -1)
    return nextKeys.length ? nextKeys : DEFAULT_MODULE_KEYS
  },

  refreshDecorationItems() {
    const form = this.data.form
    const coverState = this.getImageState(form.coverUrl, this.data.coverLocalPath)
    const logoState = this.getImageState(form.logoUrl, this.data.logoLocalPath)

    this.setData({
      decorationItems: [
        {
          key: "coverUrl",
          label: "店铺封面",
          value: coverState.text,
          type: "image",
          previewUrl: this.data.coverPreviewUrl,
          state: coverState.state
        },
        {
          key: "logoUrl",
          label: "店铺 LOGO",
          value: logoState.text,
          type: "image",
          previewUrl: this.data.logoPreviewUrl,
          state: logoState.state
        },
        {
          key: "shopName",
          label: "店铺名称",
          value: normalizeText(form.shopName) || "未填写",
          type: "text"
        },
        {
          key: "intro",
          label: "店铺介绍",
          value: normalizeText(form.intro) || "填写店铺介绍",
          type: "text"
        },
        {
          key: "city",
          label: "所在城市",
          value: normalizeText(form.city) || "未填写",
          type: "text"
        },
        {
          key: "category",
          label: "经营类目",
          value: normalizeText(form.category) || "未填写",
          type: "text"
        },
        {
          key: "contact",
          label: "联系方式",
          value: normalizeText(form.contact) || "未填写电话",
          type: "text"
        },
        {
          key: "wechat",
          label: "微信",
          value: normalizeText(form.wechat) || "未填写微信",
          type: "text"
        }
      ]
    })
  },

  refreshStoreContactInfo() {
    this.setData({
      storeContactInfo: buildStoreContactInfo(this.data.form.contact, this.data.form.wechat)
    })
  },

  refreshModuleCatalog() {
    const activeCategory = this.data.activeModuleCategory
    const selectedKeys = this.data.selectedModuleKeys
    const moduleCatalog = MODULE_CATALOG
      .filter(item => item.category === activeCategory)
      .map(item => Object.assign({}, item, {
        selected: selectedKeys.indexOf(item.key) !== -1
      }))
    const selectedModules = selectedKeys
      .map(key => MODULE_CATALOG.find(item => item.key === key))
      .filter(Boolean)

    this.setData({
      moduleCatalog,
      selectedModules
    })
  },

  getImageState(url, localPath) {
    if (isCloudOrRemoteUrl(url)) {
      return {
        state: "done",
        text: "已上传"
      }
    }

    if (localPath || isLocalTempUrl(url)) {
      return {
        state: "local",
        text: "上传中"
      }
    }

    return {
      state: "empty",
      text: "未上传"
    }
  },

  handleItemTap(e) {
    const key = e.currentTarget.dataset.key
    const type = e.currentTarget.dataset.type
    if (!key) return

    triggerLightHaptic()

    if (type === "image") {
      this.handleChooseImage(key)
      return
    }

    if (key === "city") {
      return
    }

    if (key === "category") {
      this.openCategoryPanel()
      return
    }

    this.handleEditText(key)
  },

  handleCityChange(e) {
    const cityIndex = Number(e.detail.value || 0)
    const city = CITY_OPTIONS[cityIndex] || CITY_OPTIONS[0]

    triggerLightHaptic()
    this.markLocalChanged()
    this.setData({
      cityIndex,
      "form.city": city
    }, () => {
      this.refreshDecorationItems()
    })
  },

  handleStoreCategoryChange(e) {
    const storeCategoryIndex = Number(e.detail.value || 0)
    const category = STORE_CATEGORY_OPTIONS[storeCategoryIndex] || STORE_CATEGORY_OPTIONS[0]

    triggerLightHaptic()
    this.markLocalChanged()
    this.setData({
      storeCategoryIndex,
      activeStoreCategoryDesc: category.desc,
      "form.category": category.name
    }, () => {
      this.refreshDecorationItems()
    })
  },

  openCategoryPanel() {
    triggerLightHaptic()
    this.setData({
      categoryPanelVisible: true
    })
  },

  closeCategoryPanel() {
    this.setData({
      categoryPanelVisible: false
    })
  },

  stopCategoryPanelTap() {},

  handleStoreCategorySelect(e) {
    const index = Number(e.currentTarget.dataset.index || 0)
    const category = STORE_CATEGORY_OPTIONS[index] || STORE_CATEGORY_OPTIONS[0]

    triggerLightHaptic()
    this.markLocalChanged()
    this.setData({
      storeCategoryIndex: index,
      activeStoreCategoryDesc: category.desc,
      "form.category": category.name,
      categoryPanelVisible: false
    }, () => {
      this.refreshDecorationItems()
    })
  },

  handlePanelChange(e) {
    const panel = e.currentTarget.dataset.panel
    if (!panel || panel === this.data.activePanel) return

    triggerLightHaptic()
    this.setData({
      activePanel: panel
    })
  },

  handleModuleCategoryTap(e) {
    const category = e.currentTarget.dataset.category
    if (!category || category === this.data.activeModuleCategory) return

    triggerLightHaptic()
    this.setData({
      activeModuleCategory: category
    }, () => {
      this.refreshModuleCatalog()
    })
  },

  handleModuleToggle(e) {
    const key = e.currentTarget.dataset.key
    if (!key) return

    triggerLightHaptic()
    this.markLocalChanged()

    const selectedKeys = this.data.selectedModuleKeys.slice()
    const index = selectedKeys.indexOf(key)
    if (index >= 0) {
      selectedKeys.splice(index, 1)
    } else {
      selectedKeys.push(key)
    }

    this.setData({
      selectedModuleKeys: selectedKeys
    }, () => {
      this.refreshModuleCatalog()
    })
  },

  handleFavoriteStoreTap() {
    triggerLightHaptic()
    const storeId = merchantCloudService.getLocalMerchantId() || "local-store"
    const favoriteStore = {
      storeId,
      shopName: normalizeText(this.data.form.shopName) || "未命名会员店",
      logoUrl: this.data.logoPreviewUrl || this.data.form.logoUrl || "",
      coverUrl: this.data.coverPreviewUrl || this.data.form.coverUrl || "",
      city: normalizeText(this.data.form.city),
      category: normalizeText(this.data.form.category),
      intro: normalizeText(this.data.form.intro),
      introHtml: normalizeText(this.data.form.introHtml),
      introImages: normalizeImageList(this.data.form.introImages),
      savedAt: Date.now()
    }
    const storedList = wx.getStorageSync(FAVORITE_STORE_STORAGE_KEY)
    const favoriteList = Array.isArray(storedList) ? storedList : []
    const nextList = [
      favoriteStore,
      ...favoriteList.filter(item => item && item.storeId !== storeId)
    ]

    wx.setStorageSync(FAVORITE_STORE_STORAGE_KEY, nextList)
    wx.showToast({
      title: "已加入收藏",
      icon: "success"
    })
  },

  handleContactStoreTap() {
    triggerLightHaptic()
    this.refreshStoreContactInfo()
    this.setData({
      contactPanelVisible: true
    })
  },

  closeStoreContactPanel() {
    this.setData({
      contactPanelVisible: false
    })
  },

  stopStoreContactPanelTap() {},

  openStoreDetailPanel() {
    triggerLightHaptic()
    this.setData({
      detailPanelVisible: true
    })
  },

  closeStoreDetailPanel() {
    this.setData({
      detailPanelVisible: false
    })
  },

  stopStoreDetailPanelTap() {},

  handleCallStorePhone() {
    const phoneNumber = normalizeText(this.data.storeContactInfo && this.data.storeContactInfo.phone)
    if (!phoneNumber) {
      wx.showToast({
        title: "暂无电话",
        icon: "none"
      })
      return
    }

    wx.makePhoneCall({
      phoneNumber,
      fail() {
        wx.showToast({
          title: "拨号失败",
          icon: "none"
        })
      }
    })
  },

  handleCopyStoreWechat() {
    const wechat = normalizeText(this.data.storeContactInfo && this.data.storeContactInfo.wechat)
    if (!wechat) {
      wx.showToast({
        title: "暂无微信",
        icon: "none"
      })
      return
    }

    wx.setClipboardData({
      data: wechat,
      success() {
        wx.showToast({
          title: "微信号已复制",
          icon: "none"
        })
      }
    })
  },

  handleEditText(key) {
    const config = EDITABLE_TEXT_FIELDS[key]
    if (!config) return

    if (key === "intro") {
      this.openIntroEditor()
      return
    }

    wx.showModal({
      title: config.title,
      editable: true,
      placeholderText: config.placeholder,
      content: this.data.form[key] || "",
      confirmText: "完成",
      success: res => {
        if (!res.confirm) return
        this.setData({
          [`form.${key}`]: res.content || ""
        }, () => {
          this.markLocalChanged()
          if (key === "shopName") {
            this.setData({
              avatarText: getAvatarText(this.data.form.shopName)
            })
          }
          this.refreshDecorationItems()
          if (key === "contact" || key === "wechat") {
            this.refreshStoreContactInfo()
          }
        })
      }
    })
  },

  openIntroEditor() {
    triggerLightHaptic()
    const introHtml = normalizeText(this.data.form.introHtml) || buildIntroHtml(this.data.form.intro, this.data.form.introImages)
    this.setData({
      introEditorVisible: true,
      introDraft: this.data.form.intro || "",
      introHtmlDraft: introHtml,
      introImageDrafts: normalizeImageList(this.data.form.introImages)
    })
  },

  handleIntroEditorReady() {
    wx.createSelectorQuery()
      .in(this)
      .select("#storeIntroEditor")
      .context(res => {
        this.introEditorCtx = res && res.context
        if (this.introEditorCtx) {
          this.introEditorCtx.setContents({
            html: this.data.introHtmlDraft || buildIntroHtml(this.data.introDraft, this.data.introImageDrafts)
          })
        }
      })
      .exec()
  },

  handleIntroDraftInput(e) {
    const html = e.detail.html || ""
    this.setData({
      introDraft: e.detail.text || "",
      introHtmlDraft: html,
      introImageDrafts: extractImageSourcesFromHtml(html)
    })
  },

  handleCancelIntroEditor() {
    this.introEditorCtx = null
    this.setData({
      introEditorVisible: false,
      introDraft: "",
      introHtmlDraft: "",
      introImageDrafts: []
    })
  },

  handleConfirmIntroEditor() {
    const applyContents = (html, text) => {
      const imageSources = extractImageSourcesFromHtml(html)
      this.introEditorCtx = null
      this.setData({
        "form.intro": normalizeText(text),
        "form.introHtml": normalizeText(html) || buildIntroHtml(text, []),
        "form.introImages": imageSources,
        introEditorVisible: false,
        introDraft: "",
        introHtmlDraft: "",
        introImageDrafts: []
      }, () => {
        this.markLocalChanged()
        this.refreshDecorationItems()
      })
    }

    if (!this.introEditorCtx) {
      applyContents(this.data.introHtmlDraft, this.data.introDraft)
      return
    }

    this.introEditorCtx.getContents({
      success: res => {
        applyContents(res.html || "", res.text || "")
      },
      fail: () => {
        applyContents(this.data.introHtmlDraft, this.data.introDraft)
      }
    })
  },

  handleInsertIntroImage() {
    triggerLightHaptic()
    if (!this.introEditorCtx) {
      wx.showToast({
        title: "编辑器还没准备好",
        icon: "none"
      })
      return
    }

    wx.chooseMedia({
      count: 3,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: async res => {
        const files = Array.isArray(res.tempFiles) ? res.tempFiles : []
        const paths = files.map(item => item && item.tempFilePath).filter(Boolean)
        if (!paths.length) return

        wx.showLoading({
          title: "上传图片..."
        })

        try {
          for (let index = 0; index < paths.length; index += 1) {
            const fileID = await this.uploadImage(paths[index], "store-intro")
            if (this.introEditorCtx) {
              this.introEditorCtx.insertImage({
                src: fileID,
                alt: "店铺介绍图片",
                width: "100%",
                extClass: "store-intro-rich-image"
              })
              this.setData({
                introImageDrafts: normalizeImageList(this.data.introImageDrafts).concat(fileID)
              })
              if (typeof this.introEditorCtx.insertText === "function") {
                this.introEditorCtx.insertText({
                  text: "\n"
                })
              }
            }
          }
          wx.hideLoading()
          wx.showToast({
            title: "图片已插入",
            icon: "success"
          })
        } catch (error) {
          wx.hideLoading()
          console.error("上传店铺介绍图片失败：", error)
          wx.showToast({
            title: "图片上传失败",
            icon: "none"
          })
        }
      }
    })
  },

  handleRemoveIntroImage(e) {
    const src = normalizeText(e.currentTarget.dataset.src)
    if (!src) return

    triggerLightHaptic()
    const nextHtml = removeImageFromHtml(this.data.introHtmlDraft, src)
    const nextImages = extractImageSourcesFromHtml(nextHtml)

    this.setData({
      introHtmlDraft: nextHtml,
      introImageDrafts: nextImages
    })

    if (this.introEditorCtx) {
      this.introEditorCtx.setContents({
        html: nextHtml || buildIntroHtml(this.data.introDraft, [])
      })
    }
  },

  handleChooseImage(key) {
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: res => {
        const file = (res.tempFiles && res.tempFiles[0]) || {}
        const tempFilePath = file.tempFilePath || ""
        if (!tempFilePath) return

        if (key === "logoUrl") {
          this.openSquareCropper(tempFilePath, croppedPath => {
            this.uploadLogoNow(croppedPath)
          })
          return
        }

        if (key === "coverUrl") {
          this.openWideCropper(tempFilePath, croppedPath => {
            this.uploadCoverNow(croppedPath)
          })
        }
      }
    })
  },

  async uploadCoverNow(tempFilePath) {
    const previousCoverUrl = isCloudOrRemoteUrl(this.data.form.coverUrl) ? this.data.form.coverUrl : ""
    this.markLocalChanged()
    this.setData({
      coverLocalPath: tempFilePath,
      coverPreviewUrl: tempFilePath,
      uploadStatus: "uploading"
    }, () => {
      this.refreshDecorationItems()
    })

    wx.showLoading({
      title: "上传中..."
    })

    try {
      const fileID = await this.uploadImage(tempFilePath, "store-cover")
      this.setData({
        coverLocalPath: "",
        coverPreviewUrl: fileID,
        "form.coverUrl": fileID,
        uploadStatus: "idle"
      }, () => {
        this.refreshDecorationItems()
      })
      wx.hideLoading()
      wx.showToast({
        title: "封面已上传",
        icon: "success"
      })
    } catch (error) {
      wx.hideLoading()
      this.setData({
        coverLocalPath: "",
        coverPreviewUrl: previousCoverUrl,
        "form.coverUrl": previousCoverUrl,
        uploadStatus: "failed"
      }, () => {
        this.refreshDecorationItems()
      })
      console.error("上传店铺封面失败：", error)
      wx.showToast({
        title: "封面上传失败",
        icon: "none"
      })
    }
  },

  async uploadLogoNow(tempFilePath) {
    const previousLogoUrl = isCloudOrRemoteUrl(this.data.form.logoUrl) ? this.data.form.logoUrl : ""
    this.markLocalChanged()
    this.setData({
      logoLocalPath: tempFilePath,
      logoPreviewUrl: tempFilePath,
      uploadStatus: "uploading"
    }, () => {
      this.refreshDecorationItems()
    })

    wx.showLoading({
      title: "上传中..."
    })

    try {
      const fileID = await this.uploadImage(tempFilePath, "store-logo")
      this.setData({
        logoLocalPath: "",
        logoPreviewUrl: fileID,
        "form.logoUrl": fileID,
        uploadStatus: "idle"
      }, () => {
        this.refreshDecorationItems()
      })
      wx.hideLoading()
      wx.showToast({
        title: "LOGO已上传",
        icon: "success"
      })
    } catch (error) {
      wx.hideLoading()
      this.setData({
        logoLocalPath: "",
        logoPreviewUrl: previousLogoUrl,
        "form.logoUrl": previousLogoUrl,
        uploadStatus: "failed"
      }, () => {
        this.refreshDecorationItems()
      })
      console.error("上传店铺 LOGO 失败：", error)
      wx.showToast({
        title: "LOGO上传失败",
        icon: "none"
      })
    }
  },

  openSquareCropper(tempFilePath, onDone) {
    wx.setStorageSync("pkgbase_square_crop_source", tempFilePath)
    wx.navigateTo({
      url: "/pkgBase/pages/image_cropper/image_cropper",
      events: {
        cropdone: data => {
          if (data && data.tempFilePath && typeof onDone === "function") {
            onDone(data.tempFilePath)
          }
        }
      }
    })
  },

  openWideCropper(tempFilePath, onDone) {
    wx.setStorageSync("pkgbase_image_crop_payload", {
      sourcePath: tempFilePath,
      title: "裁剪店铺封面",
      desc: "用于 Treasure 首页会员店横向卡，建议保留门面、主视觉或代表商品。",
      cropWidth: 5,
      cropHeight: 3,
      exportWidth: 1200,
      exportHeight: 720
    })
    wx.navigateTo({
      url: "/pkgBase/pages/image_cropper/image_cropper",
      events: {
        cropdone: data => {
          if (data && data.tempFilePath && typeof onDone === "function") {
            onDone(data.tempFilePath)
          }
        }
      }
    })
  },

  applyLocalImage(key, tempFilePath) {
    const localField = "logoLocalPath"
    const previewField = "logoPreviewUrl"

    this.setData({
      [localField]: tempFilePath,
      [previewField]: tempFilePath,
      [`form.${key}`]: tempFilePath
    }, () => {
      this.refreshDecorationItems()
    })
  },

  uploadImage(filePath, dirName) {
    const suffix = filePath.split(".").pop() || "jpg"
    const cloudPath = `pkgbase/${dirName}/${Date.now()}-${Math.floor(Math.random() * 1000)}.${suffix}`

    return new Promise((resolve, reject) => {
      wx.cloud.uploadFile({
        cloudPath,
        filePath,
        success: res => {
          if (!res.fileID) {
            reject(new Error("Missing uploaded fileID"))
            return
          }
          resolve(res.fileID)
        },
        fail: reject
      })
    })
  },

  async handleSave() {
    triggerLightHaptic()

    if (!normalizeText(this.data.form.shopName)) {
      wx.showToast({
        title: "请填写店铺名称",
        icon: "none"
      })
      return
    }

    wx.showLoading({
      title: "保存中..."
    })

    try {
      this.setData({ uploadStatus: "uploading" })
      if (this.data.logoLocalPath || isLocalTempUrl(this.data.form.logoUrl)) {
        wx.hideLoading()
        this.setData({ uploadStatus: "failed" }, () => {
          this.refreshDecorationItems()
        })
        wx.showModal({
          title: "LOGO还没上传成功",
          content: "请重新选择店铺 LOGO，等提示 LOGO已上传 后再保存装修。",
          showCancel: false,
          confirmText: "我知道了"
        })
        return
      }

      if (this.data.coverLocalPath || isLocalTempUrl(this.data.form.coverUrl)) {
        wx.hideLoading()
        this.setData({ uploadStatus: "failed" }, () => {
          this.refreshDecorationItems()
        })
        wx.showModal({
          title: "封面还没上传成功",
          content: "请重新选择店铺封面，等提示封面已上传后再保存装修。",
          showCancel: false,
          confirmText: "我知道了"
        })
        return
      }

      await merchantCloudService.saveMerchantProfile(Object.assign({}, this.data.form, {
        decorationModules: this.data.selectedModuleKeys
      }))
      this.hasLocalChanges = false
      this.hasLoadedProfile = true
      this.setData({ uploadStatus: "done" }, () => {
        this.refreshDecorationItems()
      })
      wx.hideLoading()
      wx.showToast({
        title: "装修已保存",
        icon: "success"
      })
    } catch (error) {
      this.setData({ uploadStatus: "failed" })
      wx.hideLoading()
      console.error("保存店铺装修失败：", error)
      const errorMessage = normalizeText(error && (error.errMsg || error.message))
      wx.showModal({
        title: "保存失败",
        content: errorMessage || "店铺装修没有写入云端，请检查云数据库 fc_merchants 权限或网络后重试。",
        showCancel: false,
        confirmText: "我知道了"
      })
    }
  },

  handleBackHome() {
    const pages = getCurrentPages()
    const homeRoute = "pkgBase/pages/merchant_home/merchant_home"
    const homeIndex = pages.findIndex(page => page.route === homeRoute)

    if (homeIndex >= 0 && homeIndex < pages.length - 1) {
      wx.navigateBack({
        delta: pages.length - 1 - homeIndex
      })
      return
    }

    wx.redirectTo({
      url: "/pkgBase/pages/merchant_home/merchant_home"
    })
  }
})
