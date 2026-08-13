const merchantCloudService = require("../../services/merchant-cloud-service")
const goodsCloudService = require("../../services/goods-cloud-service")
const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")
const merchantShareEntryService = require("../../../shared/services/merchant-share-entry-service")
const subjectFollowService = require("../../../shared/services/subject-follow-service")
const imageUploadUtils = require("../../../shared/utils/image-upload-utils")

const db = wx.cloud.database()
const GOODS_COLLECTION = "fc_goods"
const STORE_DECORATION_PREVIEW_DRAFT_KEY = "merchant_store_decoration_preview_draft"
const STORE_MODULE_PICKER_SELECTED_KEY = "merchant_store_module_picker_selected"

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  const subject = activeSubjectService.readActiveSubject()
  const isPartnerSubject = activeSubjectService.isEntitySubject(subject) || activeSubjectService.isStoreSubject(subject)
  return { fcId, forceVisitorMode, canUseFcIdentity: (!!fcId || isPartnerSubject) && !forceVisitorMode }
}

const TEXT_FIELDS = {
  shopName: {
    title: "店铺名称",
    placeholder: "请输入店铺名称"
  },
  intro: {
    title: "店铺介绍",
    placeholder: "介绍店铺特色、服务和适合谁来逛"
  }
}

const ACTION_MODULE_OPTIONS = [
  { key: "favorite", label: "关注", icon: "+" },
  { key: "contact", label: "联系", icon: "✓" },
  { key: "share", label: "分享", icon: "" }
]

const PRODUCT_MODULE_TYPES = [
  "goods_two_col",
  "goods_two",
  "goods_three",
  "goods_large",
  "goods_list",
  "goods_multi_image",
  "goods_nine_grid",
  "goods_masonry",
  "goods_three_col",
  "goods_slide",
  "goods_category_tabs",
  "goods_ranking",
  "goods_list_album",
  "goods_slide_album",
  "goods_two_col_album"
]

const WIDGET_MODULE_TYPES = [
  "widget_spacer",
  "widget_line_solid",
  "widget_line_dashed"
]

function normalizeText(value) {
  return String(value || "").trim()
}

function decodeSavedText(value) {
  const text = normalizeText(value)
  if (!text || text.indexOf("%") === -1) return text

  try {
    return normalizeText(decodeURIComponent(text))
  } catch (error) {
    return text
  }
}

function isCloudOrRemoteUrl(value) {
  const text = normalizeText(value)
  return /^cloud:\/\//.test(text) || /^https?:\/\//.test(text)
}

function getAvatarText(name) {
  const text = normalizeText(name)
  return text ? text.slice(0, 1) : "店"
}

function normalizeActionModules(value) {
  const list = Array.isArray(value) ? value : []
  const knownKeys = ACTION_MODULE_OPTIONS.map(item => item.key)
  return list.filter(key => knownKeys.indexOf(key) !== -1)
}

function buildActionModuleList(keys) {
  return normalizeActionModules(keys).map(key => ACTION_MODULE_OPTIONS.find(item => item.key === key)).filter(Boolean)
}

function buildStoreContactInfo(phoneValue, wechatValue) {
  const phone = normalizeText(phoneValue)
  const wechat = normalizeText(wechatValue)
  return {
    phone,
    wechat,
    phoneText: phone || "未填写电话",
    wechatText: wechat || "未填写微信"
  }
}

function normalizeImageList(value) {
  return Array.isArray(value) ? value.map(item => normalizeText(item)).filter(Boolean) : []
}

function normalizeStoreGoods(item) {
  if (!item) return null
  const id = normalizeText(item.goods_id || item.id || item._id)
  if (!id) return null
  const imageUrls = Array.isArray(item.imageUrls || item.image_urls)
    ? (item.imageUrls || item.image_urls)
    : []
  const aliases = [
    item.goods_id,
    item.id,
    item._id,
    item.product_id,
    item.productId
  ].map(value => normalizeText(value)).filter(Boolean)

  return {
    id,
    aliases,
    name: normalizeText(item.name || item.title) || "未命名商品",
    price: normalizeText(item.price) || "0",
    image: normalizeText(item.coverUrl || item.cover_url || item.coverText || imageUrls[0])
  }
}

function getProductSlotLimit(type) {
  const limitMap = {
    goods_two_col: 4,
    goods_two: 2,
    goods_three: 3
  }
  return limitMap[type] || 0
}

function getProductGroupSize(type) {
  const sizeMap = {
    goods_multi_image: 4,
    goods_nine_grid: 9,
    goods_slide: 3,
    goods_slide_album: 3,
    goods_ranking: 6
  }
  return sizeMap[type] || 0
}

function buildProductSlots(goodsList, limit) {
  const list = Array.isArray(goodsList) ? goodsList : []
  return Array.from({ length: limit }).map((_, index) => ({
    slotIndex: index,
    toneIndex: index % 12,
    goods: list[index] || null
  }))
}

function buildProductGroups(goodsList, groupSize, includeEmptyGroup, minGroupCount) {
  if (!groupSize) return []
  const list = Array.isArray(goodsList) ? goodsList : []
  const filledCount = list.length
  const groupCount = Math.ceil(filledCount / groupSize)
  const totalGroups = Math.max(1, groupCount, Number(minGroupCount) || 0)

  return Array.from({ length: totalGroups }).map((_, groupIndex) => {
    const slots = Array.from({ length: groupSize }).map((__, index) => {
      const slotIndex = groupIndex * groupSize + index
      return {
        slotIndex,
        toneIndex: slotIndex % 12,
        goods: list[slotIndex] || null
      }
    })
    return {
      groupIndex,
      slots
    }
  })
}

function collectStoreModuleGoodsIds(modules) {
  const ids = {}
  normalizeStoreModules(modules).forEach(module => {
    if (!isProductModuleType(module.type)) return
    ;(module.goodsIds || []).forEach(id => {
      const safeId = normalizeText(id)
      if (safeId) ids[safeId] = true
    })
  })
  return Object.keys(ids)
}

function isProductModuleType(type) {
  return PRODUCT_MODULE_TYPES.indexOf(type) !== -1 || type === "goods_strip"
}

function isWidgetModuleType(type) {
  return WIDGET_MODULE_TYPES.indexOf(type) !== -1
}

function getProductModuleTitle(type, title) {
  const safeTitle = normalizeText(title)
  if (safeTitle) return safeTitle
  const titleMap = {
    goods_strip: "店铺精选",
    goods_two_col: "四宫格",
    goods_two: "双品推荐",
    goods_three: "三品一排",
    goods_large: "大图商品",
    goods_list: "列表商品",
    goods_multi_image: "多图商品",
    goods_nine_grid: "九宫格",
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
      const content = decodeSavedText(item.content || item.text || item.title || item.desc)
      return content ? {
        id: normalizeText(item.id) || `${item.type}_${Date.now()}`,
        type: item.type,
        content,
        align: normalizeText(item.align) === "center" ? "center" : "left"
      } : null
    }

    if (isWidgetModuleType(item.type)) {
      return {
        id: normalizeText(item.id) || `${item.type}_${Date.now()}`,
        type: item.type,
        size: normalizeText(item.size) || "medium"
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

    return null
  }).filter(Boolean)

  return ensureUniqueStoreModuleIds(mergeGroupedProductModules(modules))
}

function isGroupedProductModuleType(type) {
  return type === "goods_ranking" || type === "goods_slide" || type === "goods_slide_album"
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
      Math.ceil((groupedModule.goodsIds || []).length / getProductGroupSize(module.type)),
      (Number(module.groupCount || 0) || 0) + 1
    )
  })

  return result
}

function ensureUniqueStoreModuleIds(modules) {
  const usedIds = {}
  return modules.map((module, index) => {
    const id = normalizeText(module.id)
    if (id && !usedIds[id]) {
      usedIds[id] = true
      return Object.assign({}, module, { id })
    }

    const nextId = `${normalizeText(module.type) || "module"}_${Date.now()}_${index}_${Math.floor(Math.random() * 1000)}`
    usedIds[nextId] = true
    return Object.assign({}, module, { id: nextId })
  })
}

function createModuleId(type) {
  return `${type}_${Date.now()}_${Math.floor(Math.random() * 1000)}`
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

function readStoreDecorationPreviewDraft() {
  try {
    const value = wx.getStorageSync(STORE_DECORATION_PREVIEW_DRAFT_KEY)
    return value && typeof value === "object" ? value : null
  } catch (error) {
    return null
  }
}

Page({
  hasLoadedProfile: false,
  profileSnapshot: {},

  data: {
    form: {
      shopName: "",
      intro: "",
      coverUrl: "",
      logoUrl: ""
    },
    coverPreviewUrl: "",
    logoPreviewUrl: "",
    avatarText: "店",
    uploadStatus: "idle",
    saving: false,
    favoriteActive: false,
    followActionLoading: false,
    followTargetSubjectType: "",
    followTargetSubjectId: "",
    contactPanelVisible: false,
    storeContactInfo: buildStoreContactInfo("", ""),
    editMode: false,
    previewMode: false,
    publicMode: false,
    pageStoreId: "",
    pageMerchantId: "",
    pageMerchantFcId: "",
    pageShopName: "",
    pendingInsertIndex: -1,
    storeModulesBeforeActions: false,
    actionModules: buildActionModuleList([]),
    storeModules: [],
    renderedStoreModules: [],
    storeGoods: [],
    textEditorVisible: false,
    textEditorKey: "",
    textEditorTitle: "",
    textEditorPlaceholder: "",
    textEditorValue: ""
  },

  async onLoad(options) {
    const pageStoreId = normalizeText(options && (options.storeId || options.id))
    const pageMerchantId = normalizeText(options && options.merchantId)
    const pageMerchantFcId = normalizeText(options && options.merchantFcId)
    const pageShopName = normalizeText(options && options.shopName)
    const publicMode = normalizeText(options && options.public) === "1" || !!pageStoreId
    const previewDraftMode = normalizeText(options && options.previewDraft) === "1"

    this.setData({
      previewMode: previewDraftMode || publicMode,
      publicMode,
      pageStoreId,
      pageMerchantId,
      pageMerchantFcId,
      pageShopName
    })
    this.captureMerchantStoreShareEntry(options)
    if (!publicMode && !(await this.ensureMerchantAccess())) return
    await this.loadProfile()
  },

  captureMerchantStoreShareEntry(options = {}) {
    const query = [
      "public=1",
      options.storeId ? `storeId=${encodeURIComponent(options.storeId)}` : "",
      options.merchantId ? `merchantId=${encodeURIComponent(options.merchantId)}` : "",
      options.merchantFcId ? `merchantFcId=${encodeURIComponent(options.merchantFcId)}` : "",
      options.shopName ? `shopName=${encodeURIComponent(options.shopName)}` : "",
      options.inviteOwnerType ? `inviteOwnerType=${encodeURIComponent(options.inviteOwnerType)}` : "",
      options.inviteOwnerId ? `inviteOwnerId=${encodeURIComponent(options.inviteOwnerId)}` : "",
      options.operatorFcId ? `operatorFcId=${encodeURIComponent(options.operatorFcId)}` : "",
      options.inviteScene ? `inviteScene=${encodeURIComponent(options.inviteScene)}` : ""
    ].filter(Boolean).join("&")
    const sourcePath = `/pkgBase/pages/merchant_store_decoration/merchant_store_decoration?${query}`

    merchantShareEntryService.captureMerchantShareEntry(
      options,
      sourcePath,
      "merchant_store_share"
    )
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

  async loadProfile() {
    if (this.data.previewMode && !this.data.publicMode) {
      const draft = readStoreDecorationPreviewDraft() || {}
      const draftForm = draft.form || {}
      this.setData({
        "form.shopName": draftForm.shopName || "",
        "form.intro": draftForm.intro || "",
        "form.contact": draftForm.contact || "",
        "form.wechat": draftForm.wechat || "",
        "form.coverUrl": draftForm.coverUrl || "",
        "form.logoUrl": draftForm.logoUrl || "",
        actionModules: buildActionModuleList(draft.actionModules || []),
        storeModules: normalizeStoreModules(draft.storeModules || []),
        storeModulesBeforeActions: !!draft.storeModulesBeforeActions,
        coverPreviewUrl: normalizeText(draft.coverPreviewUrl || draftForm.coverUrl),
        logoPreviewUrl: normalizeText(draft.logoPreviewUrl || draftForm.logoUrl),
        avatarText: normalizeText(draft.avatarText) || getAvatarText(draftForm.shopName)
      }, () => {
        this.refreshStoreContactInfo()
        this.loadStoreGoods()
        this.refreshRenderedStoreModules()
      })
      return
    }

    const profile = this.data.publicMode
      ? await this.getPublicProfileFromRoute()
      : await merchantCloudService.getMerchantProfile()
    const nextProfile = profile || {}
    const resolvedStoreId = normalizeText(nextProfile.merchantId || nextProfile.storeId)
    const coverUrl = nextProfile.coverUrl || ""
    const logoUrl = nextProfile.logoUrl || ""

    this.profileSnapshot = nextProfile
    const actionModuleKeys = normalizeActionModules(nextProfile.actionModules)
    const storeModules = normalizeStoreModules(nextProfile.storeModules)
    const storeModulesBeforeActions = !!nextProfile.storeModulesBeforeActions
    this.hasLoadedProfile = true
    this.setData({
      "form.shopName": nextProfile.shopName || "",
      "form.intro": nextProfile.intro || "",
      "form.contact": nextProfile.contact || "",
      "form.wechat": nextProfile.wechat || "",
      "form.coverUrl": coverUrl,
      "form.logoUrl": logoUrl,
      pageStoreId: this.data.publicMode ? (resolvedStoreId || this.data.pageStoreId) : this.data.pageStoreId,
      actionModules: buildActionModuleList(actionModuleKeys),
      storeModules,
      storeModulesBeforeActions,
      coverPreviewUrl: isCloudOrRemoteUrl(coverUrl) ? coverUrl : "",
      logoPreviewUrl: isCloudOrRemoteUrl(logoUrl) ? logoUrl : "",
      avatarText: getAvatarText(nextProfile.shopName)
    }, () => {
      this.refreshStoreContactInfo()
      this.loadStoreGoods()
      this.refreshRenderedStoreModules()
      this.loadStoreFollowStatus(nextProfile)
    })
  },

  async getPublicProfileFromRoute() {
    const candidates = [
      this.data.pageStoreId,
      this.data.pageMerchantId,
      this.data.pageMerchantFcId,
      this.data.pageShopName
    ].map(item => normalizeText(item)).filter(Boolean)

    for (let index = 0; index < candidates.length; index += 1) {
      const profile = await merchantCloudService.getPublicMerchantProfile(candidates[index])
      if (profile) return profile
    }

    return null
  },

  refreshStoreContactInfo() {
    this.setData({
      storeContactInfo: buildStoreContactInfo(this.data.form.contact, this.data.form.wechat)
    })
  },

  async loadStoreGoods() {
    if (this.data.publicMode) {
      await this.loadPublicStoreGoods()
      return
    }

    try {
      const list = await goodsCloudService.getOnshelfGoodsList()
      const storeGoods = list.map(item => normalizeStoreGoods(item)).filter(Boolean)
      this.setData({ storeGoods }, () => this.refreshRenderedStoreModules())
    } catch (error) {
      console.error("读取装修商品列表失败：", error)
      this.setData({ storeGoods: [] }, () => this.refreshRenderedStoreModules())
    }
  },

  async queryPublicGoodsByField(field, storeId) {
    const res = await db.collection(GOODS_COLLECTION).where({
      [field]: storeId
    }).limit(100).get()

    return Array.isArray(res.data) ? res.data : []
  },

  async queryPublicGoodsByGoodsId(goodsId) {
    const safeGoodsId = normalizeText(goodsId)
    if (!safeGoodsId) return []

    const results = []
    const fields = ["goods_id", "id", "product_id", "productId"]

    for (let index = 0; index < fields.length; index += 1) {
      try {
        const res = await db.collection(GOODS_COLLECTION).where({
          [fields[index]]: safeGoodsId
        }).limit(1).get()
        const list = Array.isArray(res.data) ? res.data : []
        if (list.length) {
          results.push(list[0])
          break
        }
      } catch (error) {
        // Field fallbacks are best-effort; one field failing should not block the storefront.
      }
    }

    if (!results.length && safeGoodsId.indexOf("pkgbase_goods_") !== 0) {
      try {
        const byDocId = await db.collection(GOODS_COLLECTION).doc(safeGoodsId).get()
        if (byDocId && byDocId.data) results.push(byDocId.data)
      } catch (error) {
        // Not every goods id is a document _id; missing docs are expected for generated goods ids.
      }
    }

    return results
  },

  async loadPublicStoreGoods() {
    const storeIds = [
      this.data.pageStoreId,
      this.data.pageMerchantId,
      this.data.pageMerchantFcId,
      this.profileSnapshot && this.profileSnapshot.merchantId,
      this.profileSnapshot && this.profileSnapshot.storeId
    ].map(item => normalizeText(item)).filter(Boolean)

    if (!storeIds.length) {
      this.setData({ storeGoods: [] }, () => this.refreshRenderedStoreModules())
      return
    }

    try {
      const fields = ["store_id", "merchant_id", "merchant_store_id", "storeId", "merchantId"]
      const goodsMap = {}

      const appendGoods = item => {
        const id = normalizeText(item && (item.goods_id || item.id || item._id || item.product_id || item.productId))
        if (!id) return
        goodsMap[id] = item
      }

      for (let storeIndex = 0; storeIndex < storeIds.length; storeIndex += 1) {
        for (let fieldIndex = 0; fieldIndex < fields.length; fieldIndex += 1) {
          const list = await this.queryPublicGoodsByField(fields[fieldIndex], storeIds[storeIndex])
          list.forEach(appendGoods)
        }
      }

      const selectedGoodsIds = collectStoreModuleGoodsIds(this.data.storeModules)
      for (let goodsIndex = 0; goodsIndex < selectedGoodsIds.length; goodsIndex += 1) {
        const list = await this.queryPublicGoodsByGoodsId(selectedGoodsIds[goodsIndex])
        list.forEach(appendGoods)
      }

      const storeGoods = Object.keys(goodsMap)
        .map(key => goodsMap[key])
        .filter(item => normalizeText(item.status) === "onshelf")
        .filter(item => {
          const visibility = normalizeText(item.visibility || "public")
          return visibility === "public"
        })
        .map(item => normalizeStoreGoods(item))
        .filter(Boolean)

      this.setData({ storeGoods }, () => this.refreshRenderedStoreModules())
    } catch (error) {
      console.error("读取公开店铺商品失败：", error)
      this.setData({ storeGoods: [] }, () => this.refreshRenderedStoreModules())
    }
  },

  refreshRenderedStoreModules() {
    const goodsMap = {}
    this.data.storeGoods.forEach(goods => {
      goodsMap[goods.id] = goods
      ;(goods.aliases || []).forEach(alias => {
        goodsMap[alias] = goods
      })
    })
    const renderedStoreModules = normalizeStoreModules(this.data.storeModules).map(module => {
      if (!isProductModuleType(module.type)) return module
      const slotGoods = (module.goodsIds || [])
        .map(id => goodsMap[id])
      const selectedGoods = slotGoods
        .filter(Boolean)
      return Object.assign({}, module, {
        goods: selectedGoods,
        primaryGoods: selectedGoods[0] || null,
        slots: buildProductSlots(slotGoods, getProductSlotLimit(module.type)),
        groups: buildProductGroups(slotGoods, getProductGroupSize(module.type), !this.data.previewMode, module.groupCount)
      })
    })
    this.setData({ renderedStoreModules })
  },

  async handleEditTextTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const key = normalizeText(e.currentTarget.dataset.key)
    const config = TEXT_FIELDS[key]
    if (!config) return

    triggerLightHaptic()
    if (key === "intro") {
      this.setData({
        textEditorVisible: true,
        textEditorKey: key,
        textEditorTitle: config.title,
        textEditorPlaceholder: config.placeholder,
        textEditorValue: this.data.form[key] || ""
      })
      return
    }

    wx.showModal({
      title: config.title,
      editable: true,
      placeholderText: config.placeholder,
      content: this.data.form[key] || "",
      confirmText: "保存",
      success: res => {
        if (!res.confirm) return
        const value = normalizeText(res.content)
        this.setData({
          [`form.${key}`]: value
        })
        if (key === "shopName") {
          this.setData({
            avatarText: getAvatarText(value)
          })
        }
      }
    })
  },

  async handleEnterEditMode() {
    if (!(await this.ensureMerchantAccess())) return
    triggerLightHaptic()
    this.setData({
      editMode: true
    })
  },

  handleExitEditMode() {
    triggerLightHaptic()
    this.setData({
      editMode: false
    })
  },

  handleHeaderBack() {
    if (!this.data.editMode) return
    triggerLightHaptic()
    this.setData({
      editMode: false
    })
  },

  handleTextEditorInput(e) {
    this.setData({
      textEditorValue: e.detail.value || ""
    })
  },

  handleCancelTextEditor() {
    this.setData({
      textEditorVisible: false,
      textEditorKey: "",
      textEditorTitle: "",
      textEditorPlaceholder: "",
      textEditorValue: ""
    })
  },

  async handleConfirmTextEditor() {
    if (!(await this.ensureMerchantAccess())) return
    const key = normalizeText(this.data.textEditorKey)
    if (!TEXT_FIELDS[key]) return

    triggerLightHaptic()
    this.setData({
      [`form.${key}`]: normalizeText(this.data.textEditorValue),
      textEditorVisible: false,
      textEditorKey: "",
      textEditorTitle: "",
      textEditorPlaceholder: "",
      textEditorValue: ""
    }, () => {
      this.autoSaveStoreDecoration()
    })
  },

  stopTextEditorTap() {},

  async openModulePicker(e) {
    if (!(await this.ensureMerchantAccess())) return
    triggerLightHaptic()
    const rawIndex = e && e.currentTarget && e.currentTarget.dataset
      ? Number(e.currentTarget.dataset.index)
      : -1
    const pendingInsertIndex = Number.isFinite(rawIndex) ? rawIndex : -1
    const selected = this.data.actionModules.map(item => item.key).join(",")
    this.setData({ pendingInsertIndex })
    wx.setStorageSync(STORE_MODULE_PICKER_SELECTED_KEY, selected)
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_store_module_picker/merchant_store_module_picker?selected=${encodeURIComponent(selected)}`,
      events: {
        moduleSelectionDone: data => {
          const keys = data && Array.isArray(data.keys) ? data.keys : []
          this.setData({
            actionModules: buildActionModuleList(keys)
          })
        },
        adModuleSelected: data => {
          const type = normalizeText(data && data.type)
          const images = data && Array.isArray(data.images) ? data.images : []
          if (type === "ad_carousel" && images.length) {
            this.insertStoreAdModule(type, images)
            return
          }
          this.handleInsertAdModule(type)
        },
        textModuleSelected: data => {
          this.insertStoreTextModule(data || {})
        },
        widgetModuleSelected: data => {
          this.insertStoreWidgetModule(data || {})
        },
        storeModuleSelected: data => {
          this.insertStoreIntroModule(data || {})
        },
        productModuleSelected: data => {
          this.insertStoreProductModule(data || {})
        }
      }
    })
  },

  insertStoreAdModule(type, images) {
    if (type !== "ad_large" && type !== "ad_carousel") return
    const normalizedImages = normalizeImageList(images)
    if (type === "ad_carousel" && normalizedImages.length < 2) {
      wx.showToast({
        title: "轮播至少添加2张图",
        icon: "none"
      })
      return
    }
    if (type === "ad_large" && !normalizedImages.length) return

    const module = type === "ad_large"
      ? {
        id: createModuleId(type),
        type,
        imageUrl: normalizedImages[0],
        images: [normalizedImages[0]]
      }
      : {
        id: createModuleId(type),
        type,
        images: normalizedImages
      }
    const modules = normalizeStoreModules(this.data.storeModules)
    const insertIndex = Number(this.data.pendingInsertIndex)
    const nextModules = insertIndex >= 0
      ? modules.slice(0, insertIndex + 1).concat(module, modules.slice(insertIndex + 1))
      : modules.concat(module)
    this.setData({
      pendingInsertIndex: -1,
      storeModules: normalizeStoreModules(nextModules)
    }, () => {
      this.refreshRenderedStoreModules()
    })
    wx.showToast({
      title: type === "ad_carousel" ? "轮播广告已插入" : "大图广告已插入",
      icon: "success"
    })
  },

  insertStoreTextModule(data) {
    const type = normalizeText(data && data.type)
    if (type !== "text_title" && type !== "text_body") return
    const content = normalizeText(data && data.content)
    if (!content) return

    const module = {
      id: createModuleId(type),
      type,
      content,
      align: normalizeText(data && data.align) === "center" ? "center" : "left"
    }
    const modules = normalizeStoreModules(this.data.storeModules)
    const insertIndex = Number(this.data.pendingInsertIndex)
    const nextModules = insertIndex >= 0
      ? modules.slice(0, insertIndex + 1).concat(module, modules.slice(insertIndex + 1))
      : modules.concat(module)
    this.setData({
      pendingInsertIndex: -1,
      storeModules: normalizeStoreModules(nextModules)
    }, () => {
      this.refreshRenderedStoreModules()
    })
    wx.showToast({
      title: type === "text_title" ? "标题已插入" : "正文已插入",
      icon: "success"
    })
  },

  insertStoreWidgetModule(data) {
    const type = normalizeText(data && data.type)
    if (!isWidgetModuleType(type)) return

    const module = {
      id: createModuleId(type),
      type,
      size: "medium"
    }
    const modules = normalizeStoreModules(this.data.storeModules)
    const insertIndex = Number(this.data.pendingInsertIndex)
    const nextModules = insertIndex >= 0
      ? modules.slice(0, insertIndex + 1).concat(module, modules.slice(insertIndex + 1))
      : modules.concat(module)
    this.setData({
      pendingInsertIndex: -1,
      storeModules: normalizeStoreModules(nextModules)
    }, () => {
      this.refreshRenderedStoreModules()
    })
    wx.showToast({
      title: type === "widget_spacer" ? "空格已插入" : "分隔线已插入",
      icon: "success"
    })
  },

  insertStoreIntroModule(data) {
    const type = normalizeText(data && data.type)
    if (type !== "store_intro") return

    const module = {
      id: createModuleId(type),
      type
    }
    const modules = normalizeStoreModules(this.data.storeModules)
    const insertIndex = Number(this.data.pendingInsertIndex)
    const nextModules = insertIndex >= 0
      ? modules.slice(0, insertIndex + 1).concat(module, modules.slice(insertIndex + 1))
      : modules.concat(module)
    this.setData({
      pendingInsertIndex: -1,
      storeModules: normalizeStoreModules(nextModules)
    }, () => {
      this.refreshRenderedStoreModules()
    })
    wx.showToast({
      title: "店铺介绍已插入",
      icon: "success"
    })
  },

  insertStoreProductModule(data) {
    const type = normalizeText(data && data.type)
    if (!isProductModuleType(type)) return

    const modules = normalizeStoreModules(this.data.storeModules)
    if (isGroupedProductModuleType(type) && modules.some(item => item.type === type)) {
      const nextModules = modules.map(item => item.type === type
        ? Object.assign({}, item, {
          groupCount: Math.max(1, Number(item.groupCount || 0) || 0) + 1
        })
        : item
      )
      this.setData({
        pendingInsertIndex: -1,
        storeModules: normalizeStoreModules(nextModules)
      }, () => {
        this.refreshRenderedStoreModules()
      })
      wx.showToast({
        title: "已增加一组",
        icon: "none"
      })
      return
    }

    const module = {
      id: createModuleId(type),
      type,
      title: getProductModuleTitle(type, data && data.title),
      groupCount: isGroupedProductModuleType(type) ? 1 : 0,
      goodsIds: []
    }
    const insertIndex = Number(this.data.pendingInsertIndex)
    const nextModules = insertIndex >= 0
      ? modules.slice(0, insertIndex + 1).concat(module, modules.slice(insertIndex + 1))
      : modules.concat(module)
    this.setData({
      pendingInsertIndex: -1,
      storeModules: normalizeStoreModules(nextModules)
    }, () => {
      this.refreshRenderedStoreModules()
    })
    wx.showToast({
      title: "商品模块已插入",
      icon: "success"
    })
  },

  async handleDeleteActionModule(e) {
    if (!(await this.ensureMerchantAccess())) return
    const index = Number(e.currentTarget.dataset.index)
    const modules = this.data.actionModules.slice()
    if (!Number.isFinite(index) || index < 0 || index >= modules.length) return

    triggerLightHaptic()
    this.setData({
      actionModules: modules.filter((item, itemIndex) => itemIndex !== index)
    })
  },

  async handleMoveActionModuleLeft(e) {
    if (!(await this.ensureMerchantAccess())) return
    const index = Number(e.currentTarget.dataset.index)
    const modules = this.data.actionModules.slice()
    if (!Number.isFinite(index) || index <= 0 || index >= modules.length) return

    triggerLightHaptic()
    const current = modules[index]
    modules[index] = modules[index - 1]
    modules[index - 1] = current
    this.setData({
      actionModules: modules
    })
  },

  resolveStoreFollowTarget(profile = {}) {
    const entId = normalizeText(profile.entId || profile.ent_id || profile.merchantEntityId || profile.merchant_entity_id)
    if (entId) return { subjectType: "entity", subjectId: entId }
    const storeId = normalizeText(this.data.pageStoreId || profile.merchantId || profile.storeId)
    return storeId ? { subjectType: "store", subjectId: storeId } : null
  },

  async loadStoreFollowStatus(profile = {}) {
    if (!this.data.publicMode) return
    const target = this.resolveStoreFollowTarget(profile)
    if (!target) return
    this.setData({
      followTargetSubjectType: target.subjectType,
      followTargetSubjectId: target.subjectId
    })
    try {
      const result = await subjectFollowService.getFollowStatus(target.subjectType, target.subjectId)
      this.setData({ favoriteActive: result.isFollowing === true })
    } catch (error) {
      console.warn("读取企业关注状态失败：", error)
    }
  },

  async handleFixedFavoriteTap() {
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
      this.setData({ favoriteActive: result.isFollowing === true })
      wx.showToast({ title: result.isFollowing ? "已关注" : "已取消关注", icon: "none" })
    } catch (error) {
      wx.showToast({ title: error.message || "关注操作失败", icon: "none" })
    } finally {
      this.setData({ followActionLoading: false })
    }
  },

  handleFixedContactTap() {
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

  handleFixedShareTap() {
    triggerLightHaptic()
    wx.showToast({
      title: "请使用右上角分享",
      icon: "none"
    })
  },

  getShareableStoreSubject() {
    const activeSubject = activeSubjectService.getActiveSubject()
    if (!activeSubjectService.isStoreSubject(activeSubject)) return null

    const activeIds = [
      activeSubject.subjectId,
      activeSubject.storeId,
      activeSubject.merchantId
    ].map(item => normalizeText(item)).filter(Boolean)
    const pageIds = [
      this.data.pageStoreId,
      this.data.pageMerchantId,
      this.profileSnapshot && this.profileSnapshot.merchantId,
      this.profileSnapshot && this.profileSnapshot.storeId
    ].map(item => normalizeText(item)).filter(Boolean)

    if (!pageIds.length || activeIds.some(id => pageIds.indexOf(id) !== -1)) {
      return activeSubject
    }

    return null
  },

  onShareAppMessage() {
    const storeSubject = this.getShareableStoreSubject()
    const shopName = normalizeText(
      (storeSubject && storeSubject.subjectName) ||
      this.data.form.shopName ||
      this.data.pageShopName ||
      "宝藏小店"
    )
    const storeId = normalizeText(
      (storeSubject && (storeSubject.storeId || storeSubject.subjectId)) ||
      this.data.pageStoreId ||
      this.data.pageMerchantId ||
      (this.profileSnapshot && (this.profileSnapshot.merchantId || this.profileSnapshot.storeId))
    )
    const merchantId = normalizeText(
      (storeSubject && storeSubject.merchantId) ||
      this.data.pageMerchantId ||
      storeId
    )
    const query = [
      "public=1",
      storeId ? `storeId=${encodeURIComponent(storeId)}` : "",
      merchantId ? `merchantId=${encodeURIComponent(merchantId)}` : "",
      this.data.pageMerchantFcId ? `merchantFcId=${encodeURIComponent(this.data.pageMerchantFcId)}` : "",
      shopName ? `shopName=${encodeURIComponent(shopName)}` : "",
      storeSubject ? activeSubjectService.buildStoreShareQuery(storeSubject, "merchant_store_share") : ""
    ].filter(Boolean).join("&")

    return {
      title: `${shopName}的宝藏入口`,
      path: `/pkgBase/pages/merchant_store_decoration/merchant_store_decoration?${query}`
    }
  },

  handleFixedCartTap() {
    triggerLightHaptic()
    wx.navigateTo({
      url: "/pkg/base/base_orders/base_orders?source=treasure"
    })
  },

  async handleInsertAdModule(type) {
    if (!(await this.ensureMerchantAccess())) return
    if (type !== "ad_large" && type !== "ad_carousel") return

    const count = type === "ad_carousel" ? 5 : 1
    wx.chooseMedia({
      count,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: async res => {
        const files = Array.isArray(res.tempFiles) ? res.tempFiles : []
        const paths = files.map(item => item && item.tempFilePath).filter(Boolean)
        if (!paths.length) return
        if (type === "ad_carousel" && paths.length < 2) {
          wx.showToast({
            title: "轮播至少选择2张图",
            icon: "none"
          })
          return
        }

        this.setData({ uploadStatus: "uploading" })
        wx.showLoading({ title: "上传中..." })
        try {
          const uploaded = []
          for (let index = 0; index < paths.length; index += 1) {
            const uploadPath = await imageUploadUtils.optimizeImageForDisplay(paths[index], {
              maxLongEdge: 1600,
              quality: 0.82
            })
            const fileID = await this.uploadImage(uploadPath, "store-ad")
            uploaded.push(fileID)
          }

          wx.hideLoading()
          this.setData({
            uploadStatus: "idle"
          })
          this.insertStoreAdModule(type, uploaded)
        } catch (error) {
          wx.hideLoading()
          this.setData({ uploadStatus: "failed" })
          console.error("插入广告图失败：", error)
          wx.showToast({
            title: "广告图上传失败",
            icon: "none"
          })
        }
      }
    })
  },

  async handleDeleteStoreModule(e) {
    if (!(await this.ensureMerchantAccess())) return
    const index = Number(e.currentTarget.dataset.index)
    const modules = normalizeStoreModules(this.data.storeModules)
    if (!Number.isFinite(index) || index < 0 || index >= modules.length) return

    triggerLightHaptic()
    wx.showModal({
      title: "删除模块",
      content: "确定删除这个模块吗？",
      confirmText: "删除",
      confirmColor: "#E95A4F",
      success: res => {
        if (!res.confirm) return
        this.setData({
          storeModules: modules.filter((item, itemIndex) => itemIndex !== index)
        }, () => {
          this.refreshRenderedStoreModules()
        })
      }
    })
  },

  async handleMoveStoreModuleUp(e) {
    if (!(await this.ensureMerchantAccess())) return
    const index = Number(e.currentTarget.dataset.index)
    const modules = normalizeStoreModules(this.data.storeModules)
    if (!Number.isFinite(index) || index <= 0 || index >= modules.length) return

    triggerLightHaptic()
    const nextModules = modules.slice()
    const current = nextModules[index]
    nextModules[index] = nextModules[index - 1]
    nextModules[index - 1] = current
    this.setData({
      storeModules: nextModules
    }, () => {
      this.refreshRenderedStoreModules()
    })
  },

  async handleMoveStoreModuleDown(e) {
    if (!(await this.ensureMerchantAccess())) return
    const index = Number(e.currentTarget.dataset.index)
    const modules = normalizeStoreModules(this.data.storeModules)
    if (!Number.isFinite(index) || index < 0 || index >= modules.length - 1) return

    triggerLightHaptic()
    const nextModules = modules.slice()
    const current = nextModules[index]
    nextModules[index] = nextModules[index + 1]
    nextModules[index + 1] = current
    this.setData({
      storeModules: nextModules
    }, () => {
      this.refreshRenderedStoreModules()
    })
  },

  openStoreGoodsDetail(goodsId) {
    const safeGoodsId = normalizeText(goodsId)
    if (!safeGoodsId) return

    triggerLightHaptic()
    wx.navigateTo({
      url: `/pkgTreasure/pages/product/product?id=${encodeURIComponent(safeGoodsId)}`
    })
  },

  handleStoreGoodsCellTap(e) {
    const goodsId = normalizeText(e.currentTarget.dataset.goodsId)

    if (!this.data.previewMode) {
      this.handleAddGoodsToModule(e)
      return
    }

    if (goodsId) {
      this.openStoreGoodsDetail(goodsId)
      return
    }

    this.handleAddGoodsToModule(e)
  },

  async handleAddGoodsToModule(e) {
    if (!(await this.ensureMerchantAccess())) return
    if (this.data.previewMode) return

    const index = Number(e.currentTarget.dataset.index)
    const slotIndex = Number(e.currentTarget.dataset.slot)
    const modules = normalizeStoreModules(this.data.storeModules)
    if (!Number.isFinite(index) || !modules[index] || !isProductModuleType(modules[index].type)) return

    triggerLightHaptic()
    const selected = (modules[index].goodsIds || []).join(",")
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_picker/merchant_goods_picker?selected=${encodeURIComponent(selected)}`,
      events: {
        goodsSelectedForDecoration: data => {
          const goods = normalizeStoreGoods(data && data.goods)
          if (!goods) return
          const nextModules = normalizeStoreModules(this.data.storeModules)
          if (!nextModules[index]) return
          const goodsIds = nextModules[index].goodsIds || []
          const slotLimit = getProductSlotLimit(nextModules[index].type)
          const groupSize = getProductGroupSize(nextModules[index].type)
          if (Number.isFinite(slotIndex) && slotIndex >= 0 && slotLimit > 0) {
            const nextGoodsIds = goodsIds.slice(0, slotLimit)
            nextGoodsIds[slotIndex] = goods.id
            nextModules[index] = Object.assign({}, nextModules[index], {
              goodsIds: nextGoodsIds
            })
          } else if (Number.isFinite(slotIndex) && slotIndex >= 0 && groupSize > 0) {
            const nextGoodsIds = goodsIds.slice(0)
            nextGoodsIds[slotIndex] = goods.id
            nextModules[index] = Object.assign({}, nextModules[index], {
              goodsIds: nextGoodsIds
            })
          } else if (Number.isFinite(slotIndex) && slotIndex >= 0) {
            const nextGoodsIds = goodsIds.slice(0)
            nextGoodsIds[slotIndex] = goods.id
            nextModules[index] = Object.assign({}, nextModules[index], {
              goodsIds: nextGoodsIds
            })
          } else if (nextModules[index].type === "goods_large" || nextModules[index].type === "goods_list") {
            nextModules[index] = Object.assign({}, nextModules[index], {
              goodsIds: [goods.id]
            })
          } else if (goodsIds.indexOf(goods.id) === -1) {
            nextModules[index] = Object.assign({}, nextModules[index], {
              goodsIds: goodsIds.concat(goods.id)
            })
          }
          const storeGoods = this.data.storeGoods.find(item => item.id === goods.id)
            ? this.data.storeGoods
            : this.data.storeGoods.concat(goods)
          this.setData({
            storeModules: normalizeStoreModules(nextModules),
            storeGoods
          }, () => {
            this.refreshRenderedStoreModules()
          })
        }
      }
    })
  },

  async handleEditStoreModule(e) {
    if (!(await this.ensureMerchantAccess())) return
    const index = Number(e.currentTarget.dataset.index)
    const modules = normalizeStoreModules(this.data.storeModules)
    const module = modules[index]
    if (!module) return

    triggerLightHaptic()
    if (module.type === "store_intro") {
      this.handleEnterEditMode()
      return
    }
    if (module.type === "text_title" || module.type === "text_body") {
      this.openTextModuleEditor(index, module)
      return
    }
    if (isWidgetModuleType(module.type)) {
      this.editWidgetModule(index, module)
      return
    }
    if (isProductModuleType(module.type)) {
      this.openProductModulePicker(index)
      return
    }
    this.replaceStoreModuleImages(index, module.type)
  },

  editWidgetModule(index, module) {
    if (module.type !== "widget_spacer") {
      wx.showToast({
        title: "这个组件无需编辑",
        icon: "none"
      })
      return
    }

    wx.showActionSheet({
      itemList: ["小留白", "中留白", "大留白"],
      success: res => {
        const sizeMap = ["small", "medium", "large"]
        const modules = normalizeStoreModules(this.data.storeModules)
        if (!modules[index]) return
        modules[index] = Object.assign({}, modules[index], {
          size: sizeMap[res.tapIndex] || "medium"
        })
        this.setData({
          storeModules: normalizeStoreModules(modules)
        }, () => {
          this.refreshRenderedStoreModules()
        })
      }
    })
  },

  openProductModulePicker(index) {
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_store_module_picker/merchant_store_module_picker?category=goods",
      events: {
        productModuleSelected: data => {
          const type = normalizeText(data && data.type)
          if (!isProductModuleType(type)) return
          const modules = normalizeStoreModules(this.data.storeModules)
          if (!modules[index]) return
          modules[index] = {
            id: modules[index].id || createModuleId(type),
            type,
            title: getProductModuleTitle(type, data && data.title),
            goodsIds: modules[index].goodsIds || []
          }
          this.setData({
            storeModules: normalizeStoreModules(modules)
          }, () => {
            this.refreshRenderedStoreModules()
          })
          wx.showToast({
            title: "商品模块已更新",
            icon: "success"
          })
        }
      }
    })
  },

  openTextModuleEditor(index, module) {
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_text_module_editor/merchant_text_module_editor?type=${encodeURIComponent(module.type)}&content=${encodeURIComponent(module.content || "")}&align=${encodeURIComponent(module.align || "left")}`,
      events: {
        textModuleDone: data => {
          const modules = normalizeStoreModules(this.data.storeModules)
          if (!modules[index]) return
          modules[index] = {
            id: modules[index].id,
            type: normalizeText(data && data.type) || module.type,
            content: normalizeText(data && data.content),
            align: normalizeText(data && data.align) === "center" ? "center" : "left"
          }
          this.setData({
            storeModules: normalizeStoreModules(modules)
          }, () => {
            this.refreshRenderedStoreModules()
          })
        }
      }
    })
  },

  replaceStoreModuleImages(index, type) {
    if (type !== "ad_large" && type !== "ad_carousel") return

    const count = type === "ad_carousel" ? 5 : 1
    wx.chooseMedia({
      count,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: async res => {
        const files = Array.isArray(res.tempFiles) ? res.tempFiles : []
        const paths = files.map(item => item && item.tempFilePath).filter(Boolean)
        if (!paths.length) return
        if (type === "ad_carousel" && paths.length < 2) {
          wx.showToast({
            title: "轮播至少选择2张图",
            icon: "none"
          })
          return
        }

        this.setData({ uploadStatus: "uploading" })
        wx.showLoading({ title: "上传中..." })
        try {
          const uploaded = []
          for (let fileIndex = 0; fileIndex < paths.length; fileIndex += 1) {
            const uploadPath = await imageUploadUtils.optimizeImageForDisplay(paths[fileIndex], {
              maxLongEdge: 1600,
              quality: 0.82
            })
            const fileID = await this.uploadImage(uploadPath, "store-ad")
            uploaded.push(fileID)
          }

          const modules = normalizeStoreModules(this.data.storeModules)
          if (!modules[index]) {
            wx.hideLoading()
            this.setData({ uploadStatus: "idle" })
            return
          }

          modules[index] = type === "ad_large"
            ? {
              id: modules[index].id || createModuleId(type),
              type,
              imageUrl: uploaded[0],
              images: [uploaded[0]]
            }
            : {
              id: modules[index].id || createModuleId(type),
              type,
              images: uploaded
            }

          wx.hideLoading()
          this.setData({
            uploadStatus: "idle",
            storeModules: normalizeStoreModules(modules)
          }, () => {
            this.refreshRenderedStoreModules()
          })
          wx.showToast({
            title: "模块已更新",
            icon: "success"
          })
        } catch (error) {
          wx.hideLoading()
          this.setData({ uploadStatus: "failed" })
          console.error("编辑广告图失败：", error)
          wx.showToast({
            title: "广告图上传失败",
            icon: "none"
          })
        }
      }
    })
  },

  async handlePreviewStoreTap() {
    if (!(await this.ensureMerchantAccess())) return
    triggerLightHaptic()
    const storeId = merchantCloudService.getLocalMerchantId()

    wx.setStorageSync(STORE_DECORATION_PREVIEW_DRAFT_KEY, {
      form: Object.assign({}, this.data.form),
      actionModules: this.data.actionModules.map(item => item.key),
      storeModules: normalizeStoreModules(this.data.storeModules),
      storeModulesBeforeActions: this.data.storeModulesBeforeActions,
      coverPreviewUrl: this.data.coverPreviewUrl,
      logoPreviewUrl: this.data.logoPreviewUrl,
      avatarText: this.data.avatarText,
      updatedAt: Date.now()
    })

    wx.navigateTo({
      url: "/pkgBase/pages/merchant_store_decoration/merchant_store_decoration?previewDraft=1"
    })
  },

  async handleChooseImageTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const key = normalizeText(e.currentTarget.dataset.key)
    if (key !== "coverUrl" && key !== "logoUrl") return

    triggerLightHaptic()
    wx.chooseMedia({
      count: 1,
      mediaType: ["image"],
      sourceType: ["album", "camera"],
      success: async res => {
        const file = (res.tempFiles && res.tempFiles[0]) || {}
        const tempFilePath = file.tempFilePath || ""
        if (!tempFilePath) return

        const previewField = key === "coverUrl" ? "coverPreviewUrl" : "logoPreviewUrl"
        const dirName = key === "coverUrl" ? "store-cover" : "store-logo"

        this.setData({
          [previewField]: tempFilePath,
          uploadStatus: "uploading"
        })

        wx.showLoading({ title: "上传中..." })
        try {
          const fileID = await this.uploadImage(tempFilePath, dirName)
          this.setData({
            [`form.${key}`]: fileID,
            [previewField]: fileID,
            uploadStatus: "idle"
          })
          await this.autoSaveStoreDecoration()
          wx.hideLoading()
          wx.showToast({
            title: key === "coverUrl" ? "店招已保存" : "LOGO已保存",
            icon: "success"
          })
        } catch (error) {
          wx.hideLoading()
          this.setData({
            uploadStatus: "failed"
          })
          console.error("上传店面装修图片失败：", error)
          wx.showToast({
            title: "图片上传失败",
            icon: "none"
          })
        }
      }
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

  buildMerchantProfilePayload() {
    return Object.assign({}, this.profileSnapshot, this.data.form, {
      actionModules: this.data.actionModules.map(item => item.key),
      storeModules: normalizeStoreModules(this.data.storeModules),
      storeModulesBeforeActions: this.data.storeModulesBeforeActions
    })
  },

  async autoSaveStoreDecoration() {
    if (!(await this.ensureMerchantAccess({ silent: true }))) return
    if (this.data.previewMode || this.data.uploadStatus === "uploading") return

    try {
      const nextProfile = this.buildMerchantProfilePayload()
      await merchantCloudService.saveMerchantProfile(nextProfile)
      this.profileSnapshot = nextProfile
      const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
      if (channel && channel.emit) {
        channel.emit("decorationSaved")
      }
    } catch (error) {
      console.error("自动保存店面装修失败：", error)
      wx.showToast({
        title: "自动保存失败",
        icon: "none"
      })
    }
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

    if (this.data.uploadStatus === "uploading") {
      wx.showToast({
        title: "图片还在上传",
        icon: "none"
      })
      return
    }

    this.setData({ saving: true })
    wx.showLoading({ title: "保存中..." })

    try {
      const nextProfile = this.buildMerchantProfilePayload()
      await merchantCloudService.saveMerchantProfile(nextProfile)
      this.profileSnapshot = nextProfile
      wx.hideLoading()
      this.setData({ saving: false })
      const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
      if (channel && channel.emit) {
        channel.emit("decorationSaved")
      }
      wx.showToast({
        title: "装修已保存",
        icon: "success"
      })
    } catch (error) {
      wx.hideLoading()
      this.setData({ saving: false })
      console.error("保存店面装修失败：", error)
      wx.showModal({
        title: "保存失败",
        content: "店面装修没有写入云端，请检查网络后重试。",
        showCancel: false,
        confirmText: "我知道了"
      })
    }
  }
})
