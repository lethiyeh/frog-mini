const merchantCloudService = require("../../services/merchant-cloud-service")
const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")
const subjectFollowService = require("../../../shared/services/subject-follow-service")
const imageUploadUtils = require("../../../shared/utils/image-upload-utils")

const db = wx.cloud.database()
const GOODS_COLLECTION = "fc_goods"
const STORE_DECORATION_PREVIEW_DRAFT_KEY = "merchant_store_decoration_preview_draft"
const SHOW_PUBLIC_PROFILE_PREVIEW = true
const QUALIFICATION_STATUS_TEXT = {
  none: "未认证",
  pending: "主体认证审核中",
  approved: "主体认证已通过",
  rejected: "主体认证未通过"
}

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  const activeSubject = activeSubjectService.readActiveSubject()
  const isPartnerSubject = activeSubjectService.isEntitySubject(activeSubject) ||
    activeSubjectService.isStoreSubject(activeSubject)
  return { fcId, forceVisitorMode, canUseFcIdentity: (!!fcId || isPartnerSubject) && !forceVisitorMode }
}

function normalizeQualificationStatus(profile) {
  const qualificationStatus = String(profile && (profile.merchantQualificationStatus || profile.merchant_qualification_status) || "").trim()
  const licenseStatus = String(profile && (profile.businessLicenseStatus || profile.business_license_status) || "").trim()
  const statusList = [qualificationStatus, licenseStatus].filter(Boolean)

  if (statusList.indexOf("rejected") !== -1) return "rejected"
  if (statusList.indexOf("pending") !== -1) return "pending"
  if (statusList.indexOf("approved") !== -1) return "approved"
  return "none"
}

const EDITABLE_TEXT_FIELDS = {
  shopName: {
    title: "店铺名称",
    placeholder: "请输入对外展示的店铺名称",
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

const OTHER_STORE_CATEGORY_NAME = "其他"

const STORE_CATEGORY_OPTIONS = [
  {
    name: "餐饮美食",
    desc: "餐厅、小吃、饮品、烘焙、到店餐饮服务"
  },
  {
    name: "食品生鲜",
    desc: "预包装食品、生鲜果蔬、粮油调味、地方特产"
  },
  {
    name: "服饰鞋包",
    desc: "服装、鞋履、箱包、配饰、珠宝饰品"
  },
  {
    name: "美妆个护",
    desc: "护肤彩妆、香水、洗护、个人护理"
  },
  {
    name: "家居日用",
    desc: "家居百货、清洁收纳、家纺厨具、日常用品"
  },
  {
    name: "数码家电",
    desc: "手机数码、电脑办公、家用电器、智能设备"
  },
  {
    name: "母婴亲子",
    desc: "母婴用品、儿童玩具、童装童鞋、亲子服务"
  },
  {
    name: "宠物用品",
    desc: "宠物食品、宠物用品、宠物服务"
  },
  {
    name: "运动户外",
    desc: "运动装备、健身用品、户外露营、骑行垂钓"
  },
  {
    name: "学习培训",
    desc: "课程培训、图书文具、教育服务、知识付费"
  },
  {
    name: "本地生活",
    desc: "家政维修、美容美发、洗护养护、到店服务"
  },
  {
    name: "旅游出行",
    desc: "酒店民宿、景区门票、机票车票、旅行服务"
  },
  {
    name: "卡券权益",
    desc: "优惠券、权益卡、充值卡、会员券包"
  },
  {
    name: "文化娱乐",
    desc: "演出展览、影音娱乐、潮玩文创、活动票务"
  },
  {
    name: "企业服务",
    desc: "营销推广、设计咨询、软件工具、商务服务"
  },
  {
    name: OTHER_STORE_CATEGORY_NAME,
    desc: "以上都不符合时，可自行填写企业实际经营内容"
  }
]

const LEGACY_STORE_CATEGORY_MAP = {
  好吃的: "餐饮美食",
  好玩的: "文化娱乐",
  好看的: "服饰鞋包",
  好用的: "家居日用",
  好养的: "宠物用品",
  好学的: "学习培训",
  好动的: "运动户外",
  省钱卡券: "卡券权益"
}

const MODULE_CATEGORIES = [
  { key: "basic", label: "基础" }
]

const MODULE_CATALOG = [
  {
    key: "title",
    category: "basic",
    title: "标题",
    desc: "编辑门面大标题",
    premium: false
  },
  {
    key: "content",
    category: "basic",
    title: "内容",
    desc: "编辑小字说明",
    premium: false
  },
  {
    key: "goods_strip",
    category: "basic",
    title: "商品条",
    desc: "横滑展示已发布商品",
    premium: false
  },
  {
    key: "banner",
    category: "basic",
    title: "Banner图",
    desc: "多图自动切换",
    premium: false
  }
]

const DEFAULT_MODULE_KEYS = ["text", "goods_strip", "banner"]
const DEFAULT_STORE_MODULES = [
  { type: "text", title: "编辑严选", desc: "让颜色带路，找到心动好物。" },
  { type: "goods_strip", title: "店铺精选", goodsIds: [] },
  { type: "banner", images: [] }
]

const PRODUCT_MODULE_TYPES = [
  "goods_strip",
  "goods_two_col",
  "goods_large",
  "goods_list",
  "goods_masonry",
  "goods_three_col",
  "goods_slide",
  "goods_category_tabs",
  "goods_ranking",
  "goods_list_album",
  "goods_slide_album",
  "goods_two_col_album"
]

const DEMO_GOODS = [
  { id: "demo_goods_1", name: "精选商品", price: "99.00", image: "" },
  { id: "demo_goods_2", name: "会员推荐", price: "129.00", image: "" },
  { id: "demo_goods_3", name: "店铺好物", price: "68.00", image: "" },
  { id: "demo_goods_4", name: "人气单品", price: "199.00", image: "" },
  { id: "demo_goods_5", name: "今日上新", price: "88.00", image: "" },
  { id: "demo_goods_6", name: "主推套装", price: "299.00", image: "" }
]
const ACTION_MODULE_OPTIONS = [
  { key: "favorite", label: "关注", icon: "+" },
  { key: "contact", label: "联系", icon: "✓" },
  { key: "share", label: "分享", icon: "" }
]
const BASIC_INFO_SAVE_KEYS = ["shopName", "category", "contact", "wechat"]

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

function isHttpFileUrl(value) {
  const text = normalizeText(value)
  return text.indexOf("http://") === 0 || text.indexOf("https://") === 0
}

function isCloudFileId(value) {
  return normalizeText(value).indexOf("cloud://") === 0
}

function isLocalTempUrl(value) {
  const text = normalizeText(value)
  if (!text) return false
  return !isCloudOrRemoteUrl(text)
}

function getAvatarText(value) {
  return normalizeText(value).charAt(0) || "店"
}

function normalizeStoreCategoryName(value) {
  const text = normalizeText(value)
  return LEGACY_STORE_CATEGORY_MAP[text] || text
}

function isPresetStoreCategory(value) {
  const text = normalizeText(value)
  if (!text || text === OTHER_STORE_CATEGORY_NAME) return true
  return STORE_CATEGORY_OPTIONS.some(item => item.name === text)
}

function getCurrentEnterpriseName() {
  const subject = activeSubjectService.readActiveSubject()
  return activeSubjectService.isEntitySubject(subject)
    ? normalizeText(subject.enterpriseName || subject.enterprise_name || subject.subjectName)
    : ""
}

function resolveEnterpriseName(profile) {
  const safeProfile = profile || {}
  return normalizeText(
    safeProfile.businessEntityName ||
      safeProfile.business_entity_name ||
      safeProfile.enterpriseName ||
      safeProfile.enterprise_name
  ) || getCurrentEnterpriseName()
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

function isProductModuleType(type) {
  return PRODUCT_MODULE_TYPES.indexOf(type) !== -1
}

function getProductModuleTitle(type, title) {
  const safeTitle = normalizeText(title)
  if (safeTitle) return safeTitle
  const titleMap = {
    goods_strip: "店铺精选",
    goods_two_col: "四宫格",
    goods_large: "大图商品",
    goods_list: "列表商品",
    goods_masonry: "商品混排",
    goods_three_col: "三列商品",
    goods_slide: "左滑商品",
    goods_category_tabs: "分类切换商品",
    goods_ranking: "推荐排行",
    goods_list_album: "列表商品专辑",
    goods_slide_album: "左滑商品专辑",
    goods_two_col_album: "两列商品专辑"
  }
  return titleMap[type] || "商品模块"
}

function buildFourGridSlots(goodsList) {
  const list = Array.isArray(goodsList) ? goodsList : []
  return [0, 1, 2, 3].map(index => ({
    slotIndex: index,
    toneIndex: index % 12,
    goods: list[index] || null
  }))
}

function buildProductGroups(goodsList, groupSize, minGroupCount) {
  if (!groupSize) return []
  const list = Array.isArray(goodsList) ? goodsList : []
  const groupCount = Math.ceil(list.length / groupSize)
  const totalGroups = Math.max(1, groupCount, Number(minGroupCount) || 0)

  return Array.from({ length: totalGroups }).map((_, groupIndex) => ({
    groupIndex,
    slots: Array.from({ length: groupSize }).map((__, index) => {
      const slotIndex = groupIndex * groupSize + index
      return {
        slotIndex,
        toneIndex: slotIndex % 12,
        goods: list[slotIndex] || null
      }
    })
  }))
}

function normalizeActionModules(value) {
  const list = Array.isArray(value) ? value : []
  const knownKeys = ACTION_MODULE_OPTIONS.map(item => item.key)
  return list.filter(key => knownKeys.indexOf(key) !== -1)
}

function buildActionModuleList(keys) {
  return normalizeActionModules(keys).map(key => ACTION_MODULE_OPTIONS.find(item => item.key === key)).filter(Boolean)
}

function readStoreDecorationPreviewDraft() {
  try {
    const value = wx.getStorageSync(STORE_DECORATION_PREVIEW_DRAFT_KEY)
    return value && typeof value === "object" ? value : null
  } catch (error) {
    return null
  }
}

function normalizeStoreModules(value) {
  const list = Array.isArray(value) ? value : []

  const modules = list.map(item => {
    if (!item || !item.type) return null

    if (item.type === "store_intro") {
      return {
        id: normalizeText(item.id) || `store_intro_${Date.now()}`,
        type: "store_intro"
      }
    }

    if (item.type === "text") {
      return {
        id: normalizeText(item.id) || `text_${Date.now()}`,
        type: "text",
        title: normalizeText(item.title) || "编辑严选",
        desc: normalizeText(item.desc || item.description) || "让颜色带路，找到心动好物。"
      }
    }

    if (isProductModuleType(item.type)) {
      const type = item.type === "goods_strip" ? "goods_two_col" : item.type
      return {
        id: normalizeText(item.id) || `${type}_${Date.now()}`,
        type,
        title: getProductModuleTitle(type, item.title),
        groupCount: Number(item.groupCount || item.group_count || 0) || 0,
        goodsIds: Array.isArray(item.goodsIds || item.goods_ids)
          ? (item.goodsIds || item.goods_ids).map(id => normalizeText(id))
          : []
      }
    }

    if (item.type === "banner") {
      return {
        id: normalizeText(item.id) || `banner_${Date.now()}`,
        type: "banner",
        images: normalizeImageList(item.images || item.image_urls)
      }
    }

    if (item.type === "ad_large") {
      const images = normalizeImageList(item.images || item.imageUrls || item.image_urls)
      const imageUrl = normalizeText(item.imageUrl || item.image_url || images[0])
      return imageUrl ? {
        id: normalizeText(item.id) || `ad_large_${Date.now()}`,
        type: "ad_large",
        imageUrl,
        images: [imageUrl]
      } : null
    }

    if (item.type === "ad_carousel") {
      const images = normalizeImageList(item.images || item.imageUrls || item.image_urls)
      return images.length ? {
        id: normalizeText(item.id) || `ad_carousel_${Date.now()}`,
        type: "ad_carousel",
        images
      } : null
    }

    if (item.type === "text_title" || item.type === "text_body") {
      const content = normalizeText(item.content || item.text || item.title || item.desc)
      return content ? {
        id: normalizeText(item.id) || `${item.type}_${Date.now()}`,
        type: item.type,
        content,
        align: normalizeText(item.align) === "center" ? "center" : "left"
      } : null
    }

    return null
  }).filter(Boolean)

  return mergeGroupedProductModules(modules)
}

function isGroupedProductModuleType(type) {
  return type === "goods_ranking" || type === "goods_slide" || type === "goods_slide_album"
}

function getGroupedProductGroupSize(type) {
  if (type === "goods_ranking") return 6
  if (type === "goods_slide" || type === "goods_slide_album") return 3
  return 0
}

function mergeGroupedProductModules(modules) {
  const result = []
  const groupedMap = {}

  modules.forEach(module => {
    if (!module || !isGroupedProductModuleType(module.type)) {
      result.push(module)
      return
    }

    if (!groupedMap[module.type]) {
      groupedMap[module.type] = Object.assign({}, module, {
        groupCount: Math.max(1, Number(module.groupCount || 0) || 0),
        goodsIds: Array.isArray(module.goodsIds) ? module.goodsIds.map(id => normalizeText(id)) : []
      })
      result.push(groupedMap[module.type])
      return
    }

    const groupedModule = groupedMap[module.type]
    groupedModule.goodsIds = groupedModule.goodsIds.concat(
      Array.isArray(module.goodsIds) ? module.goodsIds.map(id => normalizeText(id)) : []
    )
    groupedModule.groupCount = Math.max(
      groupedModule.groupCount || 1,
      Math.ceil((groupedModule.goodsIds || []).length / getGroupedProductGroupSize(module.type)),
      (Number(module.groupCount || 0) || 0) + 1
    )
  })

  return result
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
    wx.vibrateShort({ type: "medium" })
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
    publicMode: false,
    previewDraftMode: false,
    showPublicProfilePreview: SHOW_PUBLIC_PROFILE_PREVIEW,
    pageStoreId: "",
    followTargetSubjectType: "",
    followTargetSubjectId: "",
    isFollowing: false,
    followActionLoading: false,
    logoPreviewUrl: "",
    logoDisplayUrl: "",
    logoLocalPath: "",
    coverPreviewUrl: "",
    coverDisplayUrl: "",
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
    goodsSelectPanelVisible: false,
    storeContactInfo: buildStoreContactInfo("", ""),
    storeCategoryOptions: STORE_CATEGORY_OPTIONS,
    storeCategoryNames: STORE_CATEGORY_OPTIONS.map(item => item.name),
    storeCategoryIndex: 0,
    activeStoreCategoryDesc: STORE_CATEGORY_OPTIONS[0].desc,
    isCustomStoreCategory: false,
    uploadStatus: "idle",
    introEditorVisible: false,
    introDraft: "",
    introHtmlDraft: "",
    introImageDrafts: [],
    joinedDateText: "",
    qualificationStatus: "none",
    qualificationStatusText: QUALIFICATION_STATUS_TEXT.none,
    qualificationStatusClass: "none",
    enterpriseName: "",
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
    decorationItems: [],
    basicInfoItems: [],
    actionModules: buildActionModuleList([]),
    storeModules: normalizeStoreModules([]),
    storeModulesBeforeActions: false,
    renderedStoreModules: [],
    storeGoods: []
  },

  async onLoad(options) {
    const pageStoreId = normalizeText(options && (options.storeId || options.id))
    const publicMode = normalizeText(options && options.public) === "1" || !!pageStoreId
    const previewDraftMode = normalizeText(options && options.previewDraft) === "1"

    this.setData({
      publicMode,
      previewDraftMode,
      pageStoreId
    })

    if (!publicMode && !(await this.ensureMerchantAccess())) return
    await this.loadProfile()
  },

  async onShow() {
    if (!this.data.publicMode && !(await this.ensureMerchantAccess({ silent: true }))) return
    if (!this.hasLocalChanges) {
      await this.loadProfile()
    }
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
      content: "开通商户身份后，才能管理店铺资料。",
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

  async ensureMerchantAccess(options = {}) {
    if (this.data.publicMode) return true

    const identity = getPrivateIdentity()
    if (!identity.canUseFcIdentity) {
      if (!options.silent) this.showIdentityGuide(identity)
      return false
    }

    const profile = await merchantCloudService.getMerchantProfile()
    if (!profile) {
      if (!options.silent) this.showMerchantRequiredGuide()
      return false
    }

    return true
  },

  handleShareStoreTap() {
    triggerLightHaptic()
    wx.showToast({
      title: "分享功能整理中",
      icon: "none"
    })
  },

  handleStorefrontGoodsTap(e) {
    const goodsId = normalizeText(e.currentTarget.dataset.goodsId)
    if (!goodsId) return

    triggerLightHaptic()
    wx.navigateTo({
      url: `/pkgTreasure/pages/product/product?id=${encodeURIComponent(goodsId)}`
    })
  },

  async handleGoGoodsManageTap() {
    if (!(await this.ensureMerchantAccess())) return
    triggerLightHaptic()
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_onshelf_goods/merchant_onshelf_goods"
    })
  },

  async handleGoQualificationTap() {
    if (!(await this.ensureMerchantAccess())) return
    triggerLightHaptic()
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_apply_form/merchant_apply_form"
    })
  },

  async handleGoDecorationTap() {
    if (!(await this.ensureMerchantAccess())) return
    triggerLightHaptic()
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_store_decoration/merchant_store_decoration",
      events: {
        decorationSaved: () => {
          this.hasLoadedProfile = false
          this.hasLocalChanges = false
          this.loadProfile()
        }
      }
    })
  },

  handleGoInfoPanelTap() {
    triggerLightHaptic()
    this.setData({
      activePanel: "info"
    })
  },

  async loadProfile() {
    if (this.hasLocalChanges) return

    let profile = this.data.publicMode
      ? await merchantCloudService.getPublicMerchantProfile(this.data.pageStoreId)
      : await merchantCloudService.getMerchantProfile()
    const previewDraft = this.data.previewDraftMode ? readStoreDecorationPreviewDraft() : null

    if (!profile && previewDraft) {
      profile = {}
    }

    if (!profile) {
      this.hasLoadedProfile = true
      this.refreshDecorationItems()
      this.refreshModuleCatalog()
      this.refreshRenderedStoreModules()
      return
    }

    const draftForm = previewDraft && previewDraft.form ? previewDraft.form : {}
    const viewProfile = previewDraft
      ? Object.assign({}, profile, draftForm, {
        actionModules: Array.isArray(previewDraft.actionModules)
          ? previewDraft.actionModules
          : profile.actionModules,
        storeModules: Array.isArray(previewDraft.storeModules)
          ? previewDraft.storeModules
          : profile.storeModules
      })
      : profile

    const logoUrl = viewProfile.logoUrl || ""
    const coverUrl = viewProfile.coverUrl || ""
    const coverPreviewUrl = normalizeText(previewDraft && previewDraft.coverPreviewUrl) || coverUrl
    const coverDisplayUrl = normalizeText(previewDraft && previewDraft.coverDisplayUrl)
    const logoPreviewUrl = normalizeText(previewDraft && previewDraft.logoPreviewUrl) || logoUrl
    const logoDisplayUrl = normalizeText(previewDraft && previewDraft.logoDisplayUrl)
    const qualificationStatus = normalizeQualificationStatus(viewProfile)
    const enterpriseName = resolveEnterpriseName(viewProfile)
    const shopName = normalizeText(viewProfile.shopName) || enterpriseName
    this.setData({
      enterpriseName,
      "form.shopName": shopName,
      "form.merchantType": viewProfile.merchantType || merchantCloudService.LICENSED_MEMBER_STORE_TYPE || "有营业执照的会员店",
      "form.contact": viewProfile.contact || "",
      "form.wechat": viewProfile.wechat || "",
      "form.city": viewProfile.city || "",
      "form.category": normalizeStoreCategoryName(viewProfile.category),
      "form.intro": viewProfile.intro || "",
      "form.introHtml": viewProfile.introHtml || buildIntroHtml(viewProfile.intro || "", viewProfile.introImages),
      "form.introImages": normalizeImageList(viewProfile.introImages),
      "form.coverUrl": coverUrl,
      "form.logoUrl": logoUrl,
      avatarText: getAvatarText(shopName || enterpriseName),
      joinedDateText: formatJoinDate(viewProfile.createdAt),
      qualificationStatus,
      qualificationStatusText: QUALIFICATION_STATUS_TEXT[qualificationStatus] || QUALIFICATION_STATUS_TEXT.none,
      qualificationStatusClass: qualificationStatus,
      selectedModuleKeys: this.normalizeModuleKeys(viewProfile.decorationModules),
      actionModules: buildActionModuleList(viewProfile.actionModules),
      storeModules: normalizeStoreModules(viewProfile.storeModules),
      storeModulesBeforeActions: !!viewProfile.storeModulesBeforeActions,
      coverPreviewUrl: isCloudOrRemoteUrl(coverPreviewUrl) ? coverPreviewUrl : "",
      coverDisplayUrl: isCloudOrRemoteUrl(coverDisplayUrl) ? coverDisplayUrl : (isCloudOrRemoteUrl(coverPreviewUrl) ? coverPreviewUrl : ""),
      coverLocalPath: isLocalTempUrl(coverPreviewUrl) ? coverPreviewUrl : "",
      logoPreviewUrl: isCloudOrRemoteUrl(logoPreviewUrl) ? logoPreviewUrl : "",
      logoDisplayUrl: isCloudOrRemoteUrl(logoDisplayUrl) ? logoDisplayUrl : (isCloudOrRemoteUrl(logoPreviewUrl) ? logoPreviewUrl : ""),
      logoLocalPath: isLocalTempUrl(logoPreviewUrl) ? logoPreviewUrl : ""
    }, () => {
      this.refreshPickerState()
      this.refreshDecorationItems()
      this.refreshStoreContactInfo()
      this.refreshCloudImageDisplayUrls()
      this.refreshModuleCatalog()
      this.loadStoreMetrics(viewProfile)
      this.loadStoreGoods(viewProfile)
      this.loadMerchantFollowStatus(viewProfile)
      this.hasLoadedProfile = true
    })
  },

  async loadStoreMetrics(profile) {
    const storeId = this.data.publicMode
      ? (this.data.pageStoreId || (profile && profile.merchantId))
      : merchantCloudService.getLocalMerchantId()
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
      console.error("读取基础设置统计失败：", error)
      this.setStoreMetrics({ followCount })
    }
  },

  getStoreIdForData(profile) {
    return this.data.publicMode
      ? (this.data.pageStoreId || (profile && profile.merchantId))
      : merchantCloudService.getLocalMerchantId()
  },

  normalizeStoreGoods(item) {
    if (!item) return null

    const id = normalizeText(item.goods_id || item.id || item._id)
    if (!id) return null

    const imageUrls = Array.isArray(item.image_urls)
      ? item.image_urls
      : (Array.isArray(item.imageUrls) ? item.imageUrls : [])
    const image = normalizeText(imageUrls[0] || item.cover_url || item.coverUrl || item.cover_text)

    return {
      id,
      name: normalizeText(item.title || item.name) || "未命名商品",
      price: normalizeText(item.price) || "0",
      image,
      selected: false
    }
  },

  async loadStoreGoods(profile) {
    const storeId = this.getStoreIdForData(profile)

    if (!storeId) {
      this.setData({ storeGoods: [] }, () => this.refreshRenderedStoreModules())
      return
    }

    try {
      const res = await db.collection(GOODS_COLLECTION).where({
        store_id: storeId,
        status: "onshelf",
        visibility: "public"
      }).limit(50).get()
      const storeGoods = (Array.isArray(res.data) ? res.data : [])
        .map(item => this.normalizeStoreGoods(item))
        .filter(Boolean)

      this.setData({ storeGoods }, () => this.refreshRenderedStoreModules())
    } catch (error) {
      console.error("读取店铺商品失败：", error)
      this.setData({ storeGoods: [] }, () => this.refreshRenderedStoreModules())
    }
  },

  refreshRenderedStoreModules() {
    const goodsMap = {}
    this.data.storeGoods.forEach(goods => {
      goodsMap[goods.id] = goods
    })

    const normalizedModules = normalizeStoreModules(this.data.storeModules)
    const sourceModules = normalizedModules.length || !this.data.publicMode
      ? normalizedModules
      : [{ id: "store_intro_default", type: "store_intro" }]
    const renderedStoreModules = sourceModules.map(module => {
      if (isProductModuleType(module.type)) {
        const slotGoods = module.goodsIds
          .map(id => goodsMap[id])
        const selectedGoods = slotGoods
          .filter(Boolean)

        return Object.assign({}, module, {
          goods: selectedGoods,
          primaryGoods: selectedGoods[0] || null,
          slots: module.type === "goods_two_col" ? buildFourGridSlots(slotGoods) : [],
          groups: module.type === "goods_slide" || module.type === "goods_slide_album"
            ? buildProductGroups(slotGoods, 3, module.groupCount)
            : []
        })
      }

      return module
    })

    this.setData({ renderedStoreModules })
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

  getActionModuleKeys() {
    return Array.isArray(this.data.actionModules)
      ? this.data.actionModules.map(item => item && item.key).filter(Boolean)
      : []
  },

  async saveBasicInfoToCloud() {
    if (!(await this.ensureMerchantAccess({ silent: true }))) return false
    if (this.data.publicMode) return false

    const saveSeq = (this.basicInfoSaveSeq || 0) + 1
    this.basicInfoSaveSeq = saveSeq
    this.setData({ uploadStatus: "uploading" })

    try {
      await merchantCloudService.saveMerchantProfile(Object.assign({}, this.data.form, {
        decorationModules: this.data.selectedModuleKeys,
        actionModules: this.getActionModuleKeys(),
        storeModules: this.data.storeModules,
        storeModulesBeforeActions: this.data.storeModulesBeforeActions
      }))

      if (this.basicInfoSaveSeq !== saveSeq) return false

      this.hasLocalChanges = false
      this.hasLoadedProfile = true
      this.setData({ uploadStatus: "done" }, () => {
        this.refreshDecorationItems()
        this.refreshStoreContactInfo()
      })
      await this.syncActiveSubjectLogo()
      wx.showToast({
        title: "已保存",
        icon: "success"
      })
      return true
    } catch (error) {
      if (this.basicInfoSaveSeq !== saveSeq) return false

      this.setData({ uploadStatus: "failed" })
      console.error("保存基础资料失败：", error)
      wx.showToast({
        title: "基础资料未保存",
        icon: "none"
      })
      return false
    }
  },

  refreshPickerState() {
    const categoryText = normalizeText(this.data.form.category)
    const exactStoreCategoryIndex = STORE_CATEGORY_OPTIONS.findIndex(item => item.name === categoryText)
    const otherStoreCategoryIndex = STORE_CATEGORY_OPTIONS.findIndex(item => item.name === OTHER_STORE_CATEGORY_NAME)
    const isCustomStoreCategory = !!categoryText && exactStoreCategoryIndex === -1
    const storeCategoryIndex = exactStoreCategoryIndex >= 0
      ? exactStoreCategoryIndex
      : (isCustomStoreCategory && otherStoreCategoryIndex >= 0 ? otherStoreCategoryIndex : 0)
    const activeStoreCategory = STORE_CATEGORY_OPTIONS[storeCategoryIndex] || STORE_CATEGORY_OPTIONS[0]

    this.setData({
      storeCategoryIndex,
      isCustomStoreCategory,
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
    const basicInfoItems = [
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

    this.setData({
      decorationItems: basicInfoItems,
      basicInfoItems
    })
  },

  refreshStoreContactInfo() {
    this.setData({
      storeContactInfo: buildStoreContactInfo(this.data.form.contact, this.data.form.wechat)
    })
  },

  refreshCloudImageDisplayUrls() {
    this.refreshCloudImageDisplayUrl("logoPreviewUrl", "logoDisplayUrl")
    this.refreshCloudImageDisplayUrl("coverPreviewUrl", "coverDisplayUrl")
  },

  refreshCloudImageDisplayUrl(sourceKey, targetKey) {
    const sourceUrl = normalizeText(this.data[sourceKey])
    if (!sourceUrl) {
      if (this.data[targetKey]) this.setData({ [targetKey]: "" })
      return
    }

    if (isHttpFileUrl(sourceUrl) || isLocalTempUrl(sourceUrl)) {
      if (this.data[targetKey] !== sourceUrl) this.setData({ [targetKey]: sourceUrl })
      return
    }

    if (!isCloudFileId(sourceUrl) || !wx.cloud || typeof wx.cloud.getTempFileURL !== "function") {
      if (this.data[targetKey] !== sourceUrl) this.setData({ [targetKey]: sourceUrl })
      return
    }

    wx.cloud.getTempFileURL({
      fileList: [sourceUrl],
      success: res => {
        const item = res && res.fileList && res.fileList[0]
        const tempFileURL = normalizeText(item && item.tempFileURL)
        if (!tempFileURL) return

        if (this.data[sourceKey] === sourceUrl) {
          this.setData({ [targetKey]: tempFileURL })
        }
      },
      fail: error => {
        console.warn("读取云图片预览失败：", error)
      }
    })
  },

  async syncActiveSubjectLogo() {
    const logoUrl = normalizeText(this.data.form.logoUrl)
    if (!logoUrl) return

    const subject = activeSubjectService.readActiveSubject()
    if (!activeSubjectService.isEntitySubject(subject) && !activeSubjectService.isStoreSubject(subject)) return

    const nextSubject = Object.assign({}, subject, {
      logoUrl,
      logo_url: logoUrl,
      storeLogoUrl: logoUrl,
      store_logo_url: logoUrl,
      shopLogoUrl: logoUrl,
      shop_logo_url: logoUrl
    })

    activeSubjectService.writeActiveSubject(nextSubject)

    try {
      await activeSubjectService.writeCloudActiveSubject(nextSubject)
    } catch (error) {
      console.warn("同步企业 LOGO 到当前身份失败：", error)
    }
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

    if (key === "category") {
      this.openCategoryPanel()
      return
    }

    this.handleEditText(key)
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
      this.saveBasicInfoToCloud()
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

    if (category.name === OTHER_STORE_CATEGORY_NAME) {
      wx.showModal({
        title: "其他经营内容",
        editable: true,
        placeholderText: "请输入企业实际经营内容",
        content: isPresetStoreCategory(this.data.form.category) ? "" : this.data.form.category,
        confirmText: "完成",
        success: res => {
          if (!res.confirm) return
          const customCategory = normalizeText(res.content)
          if (!customCategory) {
            wx.showToast({
              title: "请填写经营内容",
              icon: "none"
            })
            return
          }

          this.markLocalChanged()
          this.setData({
            storeCategoryIndex: index,
            activeStoreCategoryDesc: category.desc,
            isCustomStoreCategory: true,
            "form.category": customCategory,
            categoryPanelVisible: false
          }, () => {
            this.refreshDecorationItems()
            this.saveBasicInfoToCloud()
          })
        }
      })
      return
    }

    this.markLocalChanged()
    this.setData({
      storeCategoryIndex: index,
      activeStoreCategoryDesc: category.desc,
      isCustomStoreCategory: false,
      "form.category": category.name,
      categoryPanelVisible: false
    }, () => {
      this.refreshDecorationItems()
      this.saveBasicInfoToCloud()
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

    if (key === "title") {
      this.openTitleModuleEditor()
      return
    }

    if (key === "content") {
      this.openContentModuleEditor()
      return
    }

    if (key === "goods_strip") {
      this.openGoodsSelectPanel()
      return
    }

    if (key === "banner") {
      this.chooseBannerImages()
    }
  },

  getStoreModule(type) {
    return normalizeStoreModules(this.data.storeModules).find(item => item.type === type) || null
  },

  updateStoreModule(type, patch) {
    const modules = normalizeStoreModules(this.data.storeModules)
    const index = modules.findIndex(item => item.type === type)
    const next = Object.assign({}, index >= 0 ? modules[index] : { type }, patch)

    if (index >= 0) {
      modules[index] = next
    } else {
      modules.push(next)
    }

    this.markLocalChanged()
    this.setData({
      storeModules: modules,
      selectedModuleKeys: DEFAULT_MODULE_KEYS
    }, () => {
      this.refreshModuleCatalog()
      this.refreshRenderedStoreModules()
    })
  },

  openTitleModuleEditor() {
    const module = this.getStoreModule("text") || {}

    wx.showModal({
      title: "大标题",
      editable: true,
      placeholderText: "例如：编辑严选",
      content: module.title || "",
      confirmText: "完成",
      success: titleRes => {
        if (!titleRes.confirm) return
        this.updateStoreModule("text", {
          title: titleRes.content || "编辑严选",
          desc: module.desc || "让颜色带路，找到心动好物。"
        })
      }
    })
  },

  openContentModuleEditor() {
    const module = this.getStoreModule("text") || {}

    wx.showModal({
      title: "小字说明",
      editable: true,
      placeholderText: "例如：让颜色带路，找到心动好物",
      content: module.desc || "",
      confirmText: "完成",
      success: descRes => {
        if (!descRes.confirm) return
        this.updateStoreModule("text", {
          title: module.title || "编辑严选",
          desc: descRes.content || "让颜色带路，找到心动好物。"
        })
      }
    })
  },

  openGoodsSelectPanel() {
    this.refreshGoodsSelection()
    this.setData({ goodsSelectPanelVisible: true })
  },

  closeGoodsSelectPanel() {
    this.setData({ goodsSelectPanelVisible: false })
  },

  stopGoodsSelectPanelTap() {},

  refreshGoodsSelection() {
    const module = this.getStoreModule("goods_strip") || { goodsIds: [] }
    const selectedIds = module.goodsIds || []
    const storeGoods = this.data.storeGoods.map(goods => Object.assign({}, goods, {
      selected: selectedIds.indexOf(goods.id) !== -1
    }))

    this.setData({ storeGoods })
  },

  handleGoodsSelectToggle(e) {
    const id = normalizeText(e.currentTarget.dataset.id)
    if (!id) return

    triggerLightHaptic()
    const module = this.getStoreModule("goods_strip") || { goodsIds: [] }
    const goodsIds = (module.goodsIds || []).slice()
    const index = goodsIds.indexOf(id)

    if (index >= 0) {
      goodsIds.splice(index, 1)
    } else {
      goodsIds.push(id)
    }

    this.updateStoreModule("goods_strip", {
      title: module.title || "店铺精选",
      goodsIds
    })
    this.refreshGoodsSelection()
  },

  chooseBannerImages() {
    const module = this.getStoreModule("banner") || { images: [] }
    const currentImages = normalizeImageList(module.images)
    const remaining = Math.max(0, 5 - currentImages.length)

    if (remaining <= 0) {
      wx.showToast({ title: "最多 5 张 Banner", icon: "none" })
      return
    }

    wx.chooseMedia({
      count: remaining,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: async res => {
        const files = Array.isArray(res.tempFiles) ? res.tempFiles : []
        const paths = files.map(item => item && item.tempFilePath).filter(Boolean)
        if (!paths.length) return

        wx.showLoading({ title: "上传中..." })
        try {
          const uploaded = []
          for (let index = 0; index < paths.length; index += 1) {
            const uploadPath = await imageUploadUtils.optimizeImageForDisplay(paths[index], {
              maxLongEdge: 1600,
              quality: 0.82
            })
            const fileID = await this.uploadImage(uploadPath, "store-banner")
            uploaded.push(fileID)
          }
          wx.hideLoading()
          this.updateStoreModule("banner", {
            images: currentImages.concat(uploaded).slice(0, 5)
          })
          wx.showToast({ title: "Banner已添加", icon: "success" })
        } catch (error) {
          wx.hideLoading()
          console.error("上传店铺 Banner 失败：", error)
          wx.showToast({ title: "Banner上传失败", icon: "none" })
        }
      }
    })
  },

  resolveMerchantFollowTarget(profile = {}) {
    const entId = normalizeText(profile.entId || profile.ent_id || profile.merchantEntityId || profile.merchant_entity_id)
    if (entId) return { subjectType: "entity", subjectId: entId }
    const storeId = normalizeText(this.data.pageStoreId || profile.merchantId || profile.storeId)
    return storeId ? { subjectType: "store", subjectId: storeId } : null
  },

  async loadMerchantFollowStatus(profile = {}) {
    if (!this.data.publicMode || this.data.previewDraftMode) return
    const target = this.resolveMerchantFollowTarget(profile)
    if (!target) return
    this.setData({
      followTargetSubjectType: target.subjectType,
      followTargetSubjectId: target.subjectId
    })
    try {
      const result = await subjectFollowService.getFollowStatus(target.subjectType, target.subjectId)
      this.setData({ isFollowing: result.isFollowing === true })
    } catch (error) {
      console.warn("读取企业关注状态失败：", error)
    }
  },

  async handleFavoriteStoreTap() {
    const identity = getPrivateIdentity()
    if (!identity.canUseFcIdentity) {
      this.showIdentityGuide(identity)
      return
    }
    if (this.data.followActionLoading) return

    triggerLightHaptic()
    const targetType = normalizeText(this.data.followTargetSubjectType)
    const targetId = normalizeText(this.data.followTargetSubjectId)
    if (!targetType || !targetId) {
      wx.showToast({ title: "企业主体暂不可关注", icon: "none" })
      return
    }
    try {
      this.setData({ followActionLoading: true })
      const result = await subjectFollowService.toggleFollow(targetType, targetId)
      const delta = Number(result.followerDelta || 0)
      const metrics = (this.data.storeMetrics || []).map(item => item.key === "follow"
        ? Object.assign({}, item, { value: String(Math.max(0, normalizeNumber(item.value) + delta)) })
        : item)
      this.setData({ isFollowing: result.isFollowing === true, storeMetrics: metrics })
      wx.showToast({ title: result.isFollowing ? "已关注" : "已取消关注", icon: "none" })
    } catch (error) {
      wx.showToast({ title: error.message || "关注操作失败", icon: "none" })
    } finally {
      this.setData({ followActionLoading: false })
    }
  },

  handleContactStoreTap() {
    triggerLightHaptic()
    this.refreshStoreContactInfo()
    this.setData({
      contactPanelVisible: true
    })
  },

  handleActionModuleTap(e) {
    const key = normalizeText(e.currentTarget.dataset.key)
    if (key === "favorite") {
      this.handleFavoriteStoreTap()
      return
    }
    if (key === "contact") {
      this.handleContactStoreTap()
      return
    }
    if (key === "share") {
      this.handleShareStoreTap()
    }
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
          if (BASIC_INFO_SAVE_KEYS.indexOf(key) !== -1) {
            this.saveBasicInfoToCloud()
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
            const uploadPath = await imageUploadUtils.optimizeImageForDisplay(paths[index], {
              maxLongEdge: 1600,
              quality: 0.82
            })
            const fileID = await this.uploadImage(uploadPath, "store-intro")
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
    if (!(await this.ensureMerchantAccess())) return
    const previousCoverUrl = isCloudOrRemoteUrl(this.data.form.coverUrl) ? this.data.form.coverUrl : ""
    this.markLocalChanged()
    this.setData({
      coverLocalPath: tempFilePath,
      coverPreviewUrl: tempFilePath,
      coverDisplayUrl: tempFilePath,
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
        coverDisplayUrl: fileID,
        "form.coverUrl": fileID,
        uploadStatus: "idle"
      }, () => {
        this.refreshDecorationItems()
        this.refreshCloudImageDisplayUrl("coverPreviewUrl", "coverDisplayUrl")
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
        coverDisplayUrl: previousCoverUrl,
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
    if (!(await this.ensureMerchantAccess())) return
    const previousLogoUrl = isCloudOrRemoteUrl(this.data.form.logoUrl) ? this.data.form.logoUrl : ""
    this.markLocalChanged()
    this.setData({
      logoLocalPath: tempFilePath,
      logoPreviewUrl: tempFilePath,
      logoDisplayUrl: tempFilePath,
      uploadStatus: "uploading"
    }, () => {
      this.refreshDecorationItems()
    })

    wx.showLoading({
      title: "上传中..."
    })

    try {
      const fileID = await this.uploadImage(tempFilePath, "store-logo")
      await new Promise(resolve => {
        this.setData({
          logoLocalPath: "",
          logoPreviewUrl: fileID,
          logoDisplayUrl: fileID,
          "form.logoUrl": fileID,
          uploadStatus: "idle"
        }, () => {
          this.refreshDecorationItems()
          this.refreshCloudImageDisplayUrl("logoPreviewUrl", "logoDisplayUrl")
          resolve()
        })
      })
      const saved = await this.saveBasicInfoToCloud()
      if (!saved) throw new Error("LOGO uploaded but profile save failed")
      wx.hideLoading()
      wx.showToast({
        title: "LOGO已保存",
        icon: "success"
      })
    } catch (error) {
      wx.hideLoading()
      this.setData({
        logoLocalPath: "",
        logoPreviewUrl: previousLogoUrl,
        logoDisplayUrl: previousLogoUrl,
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
    if (!(await this.ensureMerchantAccess())) return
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
          content: "请重新选择店铺 LOGO，等提示 LOGO已上传 后再保存管理设置。",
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
          content: "请重新选择店铺封面，等提示封面已上传后再保存管理设置。",
          showCancel: false,
          confirmText: "我知道了"
        })
        return
      }

      await merchantCloudService.saveMerchantProfile(Object.assign({}, this.data.form, {
        decorationModules: this.data.selectedModuleKeys,
        storeModules: this.data.storeModules
      }))
      this.hasLocalChanges = false
      this.hasLoadedProfile = true
      this.setData({ uploadStatus: "done" }, () => {
        this.refreshDecorationItems()
      })
      await this.syncActiveSubjectLogo()
      wx.hideLoading()
      wx.showToast({
        title: "基础设置已保存",
        icon: "success"
      })
    } catch (error) {
      this.setData({ uploadStatus: "failed" })
      wx.hideLoading()
      console.error("保存基础设置失败：", error)
      const errorMessage = normalizeText(error && (error.errMsg || error.message))
      wx.showModal({
        title: "保存失败",
        content: errorMessage || "基础设置没有写入云端，请检查云数据库 fc_merchants 权限或网络后重试。",
        showCancel: false,
        confirmText: "我知道了"
      })
    }
  },

  handleBackHome() {
    const pages = getCurrentPages()
    const homeRoute = "pkg/base/hunter_center/hunter_center"
    const homeIndex = pages.findIndex(page => page.route === homeRoute)

    if (homeIndex >= 0 && homeIndex < pages.length - 1) {
      wx.navigateBack({
        delta: pages.length - 1 - homeIndex
      })
      return
    }

    wx.redirectTo({
      url: "/pkg/base/hunter_center/hunter_center?scene=self"
    })
  }
})
