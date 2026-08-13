const db = wx.cloud.database()
const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")

const USER_PROFILES_COLLECTION = "fc_user_profiles"
const GOODS_COLLECTION = "fc_goods"
const SHOWCASE_SLOT_TOTAL = 12
const STORAGE_SLOT_TOTAL = 100
const DEFAULT_SHOWCASE_LIMIT = 0
const DEFAULT_STORAGE_LIMIT = 10
const TREASURE_SHOWCASE_SYNC_CACHE_KEY = "fc_treasure_showcase_sync_cache_v2"

function getPrivateBoxIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()

  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: !!fcId && !forceVisitorMode
  }
}

Page({
  data: {
    fcId: "",
    isSelf: true,
    previewSelfAsVisitor: false,
    profileDocId: "",
    targetSubjectId: "",
    targetSubjectType: "",
    showcaseLimit: DEFAULT_SHOWCASE_LIMIT,
    storageLimit: DEFAULT_STORAGE_LIMIT,
    showcaseSlots: [],
    storageSlots: [],
    ownerName: "主人",
    treasureShopTitle: "我的宝藏店",
    publicTitle: "主人的宝藏店",
    publicTreasureRows: [],
    publicTreasureList: [],
    storageItems: [],
    isPartnerWarehouse: false,
    isPublicPartnerStore: false,
    partnerWarehouseTab: "owned",
    partnerOwnedItems: [],
    partnerRecommendItems: [],
    partnerCurrentItems: [],
    partnerCurrentCountText: "共 0 个宝藏",
    partnerCurrentEmptyText: "这里会显示你自己发布并上架的商品",
    warehouseDisplayMode: "grid",
    shopNameEditing: false,
    shopNameDraft: "",
    shopNameSaving: false,
    treasureShopNames: {},
    partnerShopNameKey: "",
    selectionSlotIndex: -1,
    selectionMode: false,
    selectionSlotText: "",
    selectedStorageIndex: -1,
    selectedStorageItem: null,
    boxSummary: {
      showcaseFilled: 0,
      showcaseUnlocked: 0,
      storageFilled: 0,
      storageUnlocked: 0
    }
  },

  async onLoad(options = {}) {
    const identity = getPrivateBoxIdentity()
    const currentFcId = identity.canUseFcIdentity ? identity.fcId : ""
    const targetSubjectId = this.normalizeText(
      options.targetSubjectId || options.targetFcId || options.fcId
    )
    const targetSubjectType = this.normalizeLower(
      options.targetSubjectType || (targetSubjectId ? "personal" : "")
    )
    const targetFcId = targetSubjectId
    const previewSelfAsVisitor = options.previewSelfAsVisitor === "1" ||
      options.previewSelfAsVisitor === "true" ||
      options.publicPreview === "1"
    const fcId = targetFcId || currentFcId
    const selectionSlotIndex = Number(options.slotIndex)
    const hasSelectionSlot = Number.isInteger(selectionSlotIndex) &&
      selectionSlotIndex >= 0 &&
      selectionSlotIndex < SHOWCASE_SLOT_TOTAL

    if (!targetFcId && !identity.canUseFcIdentity) {
      this.showPrivateBoxIdentityGuide("更多功能请先登录", identity)
      return
    }

    this.setData({
      fcId,
      targetSubjectId,
      targetSubjectType,
      isSelf: !previewSelfAsVisitor && (
        !targetSubjectId ||
        (targetSubjectType === "personal" && targetSubjectId === currentFcId)
      ),
      previewSelfAsVisitor,
      selectionSlotIndex: hasSelectionSlot ? selectionSlotIndex : -1,
      selectionMode: !previewSelfAsVisitor && hasSelectionSlot && (!targetFcId || targetFcId === currentFcId),
      selectionSlotText: hasSelectionSlot ? `第 ${selectionSlotIndex + 1} 个展示位` : ""
    })

    await this.loadPageData()
  },

  async onShow() {
    if (this.data.isSelf && !getPrivateBoxIdentity().canUseFcIdentity) return

    await this.loadPageData()
  },

  showPrivateBoxIdentityGuide(message = "更多功能请先登录", identity = getPrivateBoxIdentity()) {
    const shouldEnterExisting = identity.forceVisitorMode && !!identity.fcId

    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      confirmText: "去登录",
      cancelText: "先返回",
      success: res => {
        if (!res || !res.confirm) return

        if (shouldEnterExisting) {
          userStateService.clearForceVisitorMode()
          wx.navigateTo({
            url: "/pages/register/register"
          })
          return
        }

        wx.navigateTo({
          url: "/pages/register/register"
        })
      }
    })
  },

  normalizeText(value) {
    return String(value || "").trim()
  },

  normalizeLower(value) {
    return this.normalizeText(value).toLowerCase()
  },

  getDefaultGoodsPublicStatus(goodsId) {
    return {
      exists: false,
      id: this.normalizeText(goodsId),
      status: "",
      visibility: "",
      isDeleted: false,
      lifecycleStatus: "",
      canPublicRecommend: false,
      unavailableReason: "missing"
    }
  },

  normalizeGoodsPublicStatus(record, fallbackId) {
    if (!record) {
      return this.getDefaultGoodsPublicStatus(fallbackId)
    }

    const status = this.normalizeLower(record.status || record.lifecycle_status || record.lifecycleStatus)
    const visibility = this.normalizeLower(record.visibility)
    const lifecycleStatus = this.normalizeLower(record.lifecycle_status || record.lifecycleStatus)
    const isDeleted = record.is_deleted === true ||
      record.isDeleted === true ||
      status === "deleted" ||
      lifecycleStatus === "deleted"
    const canPublicRecommend = status === "onshelf" && visibility === "public" && !isDeleted

    return {
      exists: true,
      id: this.normalizeText(record.goods_id || record.id || record._id || fallbackId),
      _id: this.normalizeText(record._id),
      goodsId: this.normalizeText(record.goods_id || record.id),
      status,
      visibility,
      isDeleted,
      lifecycleStatus,
      canPublicRecommend,
      unavailableReason: canPublicRecommend ? "" : (isDeleted ? "deleted" : "offshelf")
    }
  },

  async fetchGoodsPublicStatusMap(goodsIds) {
    const ids = Array.from(new Set((Array.isArray(goodsIds) ? goodsIds : [])
      .map(id => this.normalizeText(id))
      .filter(Boolean)))
    const map = {}

    ids.forEach(id => {
      map[id] = this.getDefaultGoodsPublicStatus(id)
    })

    if (!ids.length) {
      return map
    }

    const _ = db.command
    const queries = [
      { goods_id: _.in(ids) },
      { id: _.in(ids) },
      { _id: _.in(ids) }
    ]

    try {
      const results = await Promise.all(queries.map(query => {
        return db.collection(GOODS_COLLECTION).where(query).limit(200).get()
      }))
      const rawList = [].concat(...results.map(res => Array.isArray(res.data) ? res.data : []))
      const used = {}

      rawList.forEach(item => {
        const keys = [
          this.normalizeText(item && item._id),
          this.normalizeText(item && item.goods_id),
          this.normalizeText(item && item.id)
        ].filter(Boolean)
        const firstKey = keys[0]
        if (!firstKey || used[firstKey]) return
        used[firstKey] = true

        const status = this.normalizeGoodsPublicStatus(item)
        keys.concat([status.id, status.goodsId]).filter(Boolean).forEach(key => {
          if (map[key] !== undefined) {
            map[key] = status
          }
        })
      })
    } catch (error) {
      console.error("读取藏宝箱商品状态失败：", error)
    }

    return map
  },

  getGoodsUnavailableLabel(goodsStatus) {
    const reason = this.normalizeText(goodsStatus && goodsStatus.unavailableReason)

    if (reason === "deleted") return "历史记录"
    if (reason === "missing") return "状态异常"
    return "已下架"
  },

  getGoodsUnavailableText(goodsStatus) {
    const reason = this.normalizeText(goodsStatus && goodsStatus.unavailableReason)

    if (reason === "deleted") return "这个宝藏已进入历史记录"
    if (reason === "missing") return "这个宝藏状态暂时无法确认"
    return "这个宝藏暂时离开地图"
  },

  applyGoodsStatusToSlot(slot, statusMap) {
    if (!slot || !slot.filled || slot.itemType === "activity" || !slot.goodsId) {
      return slot
    }

    const goodsStatus = (statusMap && statusMap[slot.goodsId]) || this.getDefaultGoodsPublicStatus(slot.goodsId)
    const goodsUnavailable = !goodsStatus.canPublicRecommend

    return Object.assign({}, slot, {
      goodsCurrentStatus: goodsStatus,
      goodsUnavailable,
      goodsUnavailableReason: goodsUnavailable ? goodsStatus.unavailableReason : "",
      goodsUnavailableLabel: goodsUnavailable ? this.getGoodsUnavailableLabel(goodsStatus) : "",
      goodsUnavailableText: goodsUnavailable ? this.getGoodsUnavailableText(goodsStatus) : ""
    })
  },

  applyGoodsStatusToSlots(slots, statusMap) {
    return (Array.isArray(slots) ? slots : []).map(slot => {
      return this.applyGoodsStatusToSlot(slot, statusMap)
    })
  },

  collectGoodsIdsFromSlots(slots) {
    const map = {}
    ;(Array.isArray(slots) ? slots : []).forEach(slot => {
      if (!slot || slot.itemType === "activity") return
      const goodsId = this.normalizeText(slot.goodsId)
      if (goodsId) map[goodsId] = true
    })
    return Object.keys(map)
  },

  isCloudFileId(value) {
    return /^cloud:\/\//.test(this.normalizeText(value))
  },

  isHttpUrl(value) {
    return /^https?:\/\//i.test(this.normalizeText(value))
  },

  getSafeStoredImage(value) {
    const text = this.normalizeText(value)
    if (!text) return ""
    if (this.isCloudFileId(text) || this.isHttpUrl(text)) return text
    return ""
  },

  playLightFeedback() {
    if (!wx.vibrateShort) return

    try {
      wx.vibrateShort({ type: "medium" })
    } catch (error) {
      wx.vibrateShort()
    }
  },

  stopTap() {},

  normalizeLimit(value, fallback, max) {
    const count = Number(value)
    if (!Number.isFinite(count) || count < 0) return fallback
    return Math.min(Math.floor(count), max)
  },

  isRecommendOfficerItem(item = {}) {
    if (
      item.isRecommendOfficer === true ||
      item.is_recommend_officer === true ||
      item.recommendOfficer === true ||
      item.recommend_officer === true
    ) {
      return true
    }

    const status = this.normalizeLower(
      item.recommendOfficerStatus ||
      item.recommend_officer_status ||
      item.recommendStatus ||
      item.recommend_status
    )
    return ["approved", "active", "authorized", "passed"].includes(status)
  },

  isTreasureShopVisibleItem(item = {}) {
    return item.showInTreasureShop === true ||
      item.show_in_treasure_shop === true ||
      item.publicVisible === true ||
      item.public_visible === true
  },

  normalizeTreasureItem(slot, index, limit, area) {
    const item = slot || {}
    const itemType = this.normalizeText(item.itemType || item.item_type) || (item.activityId || item.activity_id ? "activity" : "goods")
    const activityId = this.normalizeText(item.activityId || item.activity_id)
    const goodsId = this.normalizeText(item.goodsId || item.goods_id || item.productId || item.product_id)
    const itemId = itemType === "activity" ? activityId : goodsId
    const title = this.normalizeText(item.title || item.productTitle || item.product_title)
    const image = this.getSafeStoredImage(item.image || item.productImage || item.product_image)
    const price = this.normalizeText(item.price || item.priceText || item.price_text)
    const recommendCount = this.normalizeCount(item.recommendCount || item.recommend_count)
    const priceText = price || "价格待补"
    const locked = index >= limit

    if (locked) {
      return {
        area,
        filled: false,
        locked: true,
        label: `${index + 1}`,
        indexText: `${index + 1}`,
        title: "",
        image: "",
        itemType: "",
        goodsId: "",
        activityId: "",
        orderId: "",
        price: "",
        priceText: "价格待补",
        recommendCount: 0,
        recommendText: "0人推荐",
        lockText: "还未达到解锁条件"
      }
    }

    if (itemId) {
      return {
        area,
        filled: true,
        locked: false,
        label: title.slice(0, 1) || "宝",
        indexText: `${index + 1}`,
        title: title || "已收藏宝贝",
        image,
        itemType,
        goodsId,
        activityId,
        orderId: this.normalizeText(item.orderId || item.order_id),
        price,
        priceText,
        recommendCount,
        recommendText: `${recommendCount}人推荐`,
        isRecommendOfficer: this.isRecommendOfficerItem(item),
        showInTreasureShop: this.isTreasureShopVisibleItem(item),
        goodsUnavailable: false,
        goodsUnavailableReason: "",
        goodsUnavailableLabel: "",
        goodsUnavailableText: "",
        lockText: ""
      }
    }

    return {
      area,
      filled: false,
      locked: false,
      label: `${index + 1}`,
      indexText: `${index + 1}`,
      title: "",
      image: "",
      goodsId: "",
      itemType: "",
      activityId: "",
      orderId: "",
      price: "",
      priceText: "价格待补",
      recommendCount: 0,
      recommendText: "0人推荐",
      isRecommendOfficer: false,
      showInTreasureShop: false,
      lockText: ""
    }
  },

  normalizeCount(value) {
    const count = Number(value)
    if (!Number.isFinite(count) || count < 0) return 0
    return Math.floor(count)
  },

  buildSlots(rawSlots, total, limit, area) {
    const source = Array.isArray(rawSlots) ? rawSlots : []
    return Array.from({ length: total }).map((_, index) => {
      return this.normalizeTreasureItem(source[index], index, limit, area)
    })
  },

  buildBoxSummary(showcaseSlots, storageSlots) {
    const showcase = Array.isArray(showcaseSlots) ? showcaseSlots : []
    const storage = Array.isArray(storageSlots) ? storageSlots : []

    return {
      showcaseFilled: showcase.filter(item => item && item.filled).length,
      showcaseUnlocked: showcase.filter(item => item && !item.locked).length,
      storageFilled: storage.filter(item => item && item.filled).length,
      storageUnlocked: storage.filter(item => item && !item.locked).length
    }
  },

  getCurrentPartnerSubject() {
    if (!this.data.isSelf) return null

    const subject = activeSubjectService.normalizeSubject(
      activeSubjectService.readActiveSubject()
    )
    if (
      activeSubjectService.isEntitySubject(subject) ||
      activeSubjectService.isStoreSubject(subject)
    ) {
      return subject
    }

    return null
  },

  getPublicPartnerSubject() {
    if (this.data.isSelf) return null

    const subjectType = this.normalizeLower(this.data.targetSubjectType)
    const subjectId = this.normalizeText(this.data.targetSubjectId)
    if (!["entity", "store"].includes(subjectType) || !subjectId) return null

    return activeSubjectService.normalizeSubject({
      subjectType,
      subjectId,
      entId: subjectType === "entity" ? subjectId : "",
      storeId: subjectType === "store" ? subjectId : ""
    })
  },

  getPartnerSubjectProfileId(subject) {
    const normalizedSubject = activeSubjectService.normalizeSubject(subject)
    if (!normalizedSubject) return ""

    return this.normalizeText(
      normalizedSubject.entId ||
        normalizedSubject.storeId ||
        normalizedSubject.subjectId ||
        normalizedSubject.merchantId
    )
  },

  getTreasureProfileId() {
    const partnerSubject = this.getCurrentPartnerSubject()
    const partnerProfileId = this.getPartnerSubjectProfileId(partnerSubject)
    return partnerProfileId || this.data.fcId
  },

  getTreasureOwnerScope() {
    const partnerSubject = this.getCurrentPartnerSubject()
    const partnerProfileId = this.getPartnerSubjectProfileId(partnerSubject)
    if (partnerSubject && partnerProfileId) {
      return {
        subjectType: this.normalizeText(partnerSubject.subjectType),
        subjectId: partnerProfileId
      }
    }

    return {
      subjectType: "personal",
      subjectId: this.normalizeText(this.data.fcId)
    }
  },

  filterPersonalShowcaseSlots(showcaseSlots, storageSlots) {
    const storage = Array.isArray(storageSlots) ? storageSlots : []
    return (Array.isArray(showcaseSlots) ? showcaseSlots : []).map((slot, index) => {
      if (!slot || !slot.filled || slot.locked) return slot
      const existsInPersonalStorage = storage.some(item => {
        return item && item.filled && !item.locked && this.isSameTreasureItem(item, slot)
      })
      return existsInPersonalStorage
        ? slot
        : this.normalizeTreasureItem(null, index, SHOWCASE_SLOT_TOTAL, "showcase")
    })
  },

  getPartnerSubjectName(subject) {
    const normalizedSubject = activeSubjectService.normalizeSubject(subject)
    if (!normalizedSubject) return ""

    return this.normalizeText(
      normalizedSubject.subjectName ||
      normalizedSubject.enterpriseName ||
      normalizedSubject.enterprise_name ||
      normalizedSubject.companyName ||
      normalizedSubject.company_name ||
      normalizedSubject.entityName ||
      normalizedSubject.entity_name ||
      normalizedSubject.shopName ||
      normalizedSubject.shop_name
    )
  },

  getPartnerSubjectIds(subject) {
    const normalizedSubject = activeSubjectService.normalizeSubject(subject)
    if (!normalizedSubject) return []

    const ids = [
      normalizedSubject.subjectId,
      normalizedSubject.entId,
      normalizedSubject.storeId,
      normalizedSubject.merchantId
    ].map(item => this.normalizeText(item)).filter(Boolean)

    return Array.from(new Set(ids))
  },

  getPartnerShopNameKey(subject) {
    const normalizedSubject = activeSubjectService.normalizeSubject(subject)
    if (!normalizedSubject) return ""

    const subjectType = this.normalizeText(normalizedSubject.subjectType)
    const subjectId = this.normalizeText(
      normalizedSubject.subjectId ||
      normalizedSubject.entId ||
      normalizedSubject.storeId ||
      normalizedSubject.merchantId
    )

    if (!subjectType || !subjectId) return ""
    return `${subjectType}_${subjectId}`
  },

  getTreasureShopNameMap(profile) {
    const value = profile && profile.treasure_shop_names
    if (value && typeof value === "object" && !Array.isArray(value)) {
      return Object.assign({}, value)
    }

    const camelValue = profile && profile.treasureShopNames
    if (camelValue && typeof camelValue === "object" && !Array.isArray(camelValue)) {
      return Object.assign({}, camelValue)
    }

    return {}
  },

  getProfileOwnerName(profile, partnerSubject = null) {
    const partnerName = this.getPartnerSubjectName(partnerSubject)
    if (partnerName) return partnerName

    const name = this.normalizeText(
      profile && (
        profile.companyName ||
        profile.company_name ||
        profile.enterpriseName ||
        profile.enterprise_name ||
        profile.entityName ||
        profile.entity_name ||
        profile.merchantName ||
        profile.merchant_name ||
        profile.partnerName ||
        profile.partner_name ||
        profile.subjectName ||
        profile.subject_name ||
        profile.nickname ||
        profile.nickName ||
        profile.nick_name ||
        profile.name ||
        profile.display_name
      )
    )

    if (name) return name
    if (this.data.isSelf) return "我"
    return "主人"
  },

  getTreasureShopTitle(profile, ownerName, partnerSubject = null) {
    const partnerShopNameKey = this.getPartnerShopNameKey(partnerSubject)
    const treasureShopNames = this.getTreasureShopNameMap(profile)
    const partnerCustomName = this.normalizeText(partnerShopNameKey && treasureShopNames[partnerShopNameKey])
    if (partnerCustomName) return partnerCustomName

    if (this.getPartnerSubjectName(partnerSubject)) {
      return `${ownerName || "合作伙伴"}的宝藏店`
    }

    const customName = this.normalizeText(
      profile && (
        profile.treasureShopName ||
        profile.treasure_shop_name ||
        profile.treasureStoreName ||
        profile.treasure_store_name
      )
    )

    if (customName) return customName
    return `${ownerName || "TA"}的宝藏店`
  },

  normalizePartnerGoodsItem(record, index) {
    const item = record || {}
    const goodsId = this.normalizeText(item.goods_id || item.id || item._id)
    const imageUrls = Array.isArray(item.image_urls)
      ? item.image_urls
      : (Array.isArray(item.imageUrls) ? item.imageUrls : [])
    const image = this.getSafeStoredImage(
      item.cover_url ||
      item.coverUrl ||
      item.cover_text ||
      item.coverText ||
      imageUrls[0]
    )
    const title = this.normalizeText(item.title || item.name) || "自营商品"
    const price = this.normalizeText(item.price || item.priceText || item.price_text)

    return {
      filled: true,
      storageIndex: index,
      label: title.slice(0, 1) || "宝",
      title,
      image,
      itemType: "goods",
      goodsId,
      price,
      priceText: price || "价格待补",
      isRecommendOfficer: false,
      merchantBadgeText: "自营",
      status: this.normalizeLower(item.status || item.lifecycle_status || item.lifecycleStatus),
      reviewStatus: this.normalizeLower(item.review_status || item.reviewStatus),
      showInTreasureShop: item.showInTreasureShop === true || item.show_in_treasure_shop === true,
      goodsUnavailable: false,
      goodsUnavailableText: ""
    }
  },

  async fetchPartnerOwnedGoodsItems(partnerSubject) {
    const ids = this.getPartnerSubjectIds(partnerSubject)
    if (!ids.length) return []

    const queryFields = ["store_id", "merchant_id", "merchant_store_id", "storeId", "merchantId", "merchantStoreId"]
    const rawMap = {}

    try {
      for (let idIndex = 0; idIndex < ids.length; idIndex += 1) {
        const id = ids[idIndex]
        for (let fieldIndex = 0; fieldIndex < queryFields.length; fieldIndex += 1) {
          const field = queryFields[fieldIndex]
          const query = {}
          query[field] = id
          const res = await db.collection(GOODS_COLLECTION).where(query).limit(50).get()
          ;(Array.isArray(res.data) ? res.data : []).forEach(item => {
            const key = this.normalizeText(item && (item._id || item.goods_id || item.id))
            if (key) rawMap[key] = item
          })
        }
      }
    } catch (error) {
      console.error("读取企业自营商品失败：", error)
    }

    return Object.keys(rawMap)
      .map(key => rawMap[key])
      .filter(item => {
        const status = this.normalizeLower(item.status || item.lifecycle_status || item.lifecycleStatus)
        return item.is_deleted !== true &&
          item.isDeleted !== true &&
          status !== "deleted"
      })
      .map((item, index) => this.normalizePartnerGoodsItem(item, index))
  },

  buildPartnerWarehouseState(tab, ownedItems, recommendItems) {
    const safeTab = tab === "recommend" ? "recommend" : "owned"
    const currentItems = safeTab === "recommend" ? recommendItems : ownedItems

    return {
      partnerWarehouseTab: safeTab,
      partnerCurrentItems: currentItems,
      partnerCurrentCountText: `共 ${currentItems.length} 个宝藏`,
      partnerCurrentEmptyText: safeTab === "recommend"
        ? "你还没有加入合作推荐商品"
        : "这里会显示你自己发布并上架的商品"
    }
  },

  updateNavigationTitle(shopTitle) {
    const title = this.data.selectionMode
      ? "选择展示宝藏"
      : (this.data.isSelf ? "我的仓库&宝藏店" : (shopTitle || "TA的宝藏店"))

    if (wx.setNavigationBarTitle) {
      wx.setNavigationBarTitle({ title })
    }
  },

  buildPublicTreasureRows(storageSlots) {
    const slots = Array.isArray(storageSlots) ? storageSlots : []
    return Array.from({ length: 10 }).map((_, rowIndex) => {
      return Array.from({ length: 10 }).map((__, columnIndex) => {
        const slotIndex = rowIndex * 10 + columnIndex
        const slot = slots[slotIndex] || this.normalizeTreasureItem(null, slotIndex, STORAGE_SLOT_TOTAL, "public")
        return Object.assign({}, slot, {
          publicIndexText: `${slotIndex + 1}`
        })
      })
    })
  },

  buildTreasureItemList(slots) {
    return (Array.isArray(slots) ? slots : [])
      .filter(item => item && item.filled && !item.locked)
      .map((item, index) => Object.assign({}, item, {
        listIndex: index,
        storageIndex: index
      }))
  },

  buildPublicTreasureItemList(showcaseSlots, storageSlots) {
    const showcaseItems = this.buildTreasureItemList(showcaseSlots)
    const storageItems = this.buildTreasureItemList(storageSlots)
      .filter(item => item.showInTreasureShop === true)
    const seen = new Set()

    return showcaseItems.concat(storageItems).filter(item => {
      const key = this.normalizeText(
        item.goodsId || item.activityId || `${item.itemType || "item"}:${item.title || ""}`
      )
      if (!key || seen.has(key)) return false
      seen.add(key)
      return true
    })
  },

  buildPublicPartnerGoodsList(ownedItems, showcaseSlots) {
    const publicOwnedItems = (Array.isArray(ownedItems) ? ownedItems : []).filter(item => {
      return item && item.status === "onshelf" && item.reviewStatus === "approved"
    })
    const ownedGoodsIds = new Set(publicOwnedItems.map(item => this.normalizeText(item.goodsId)).filter(Boolean))
    const cooperationItems = this.buildTreasureItemList(showcaseSlots)
      .filter(item => {
        const goodsId = this.normalizeText(item.goodsId)
        return goodsId && !ownedGoodsIds.has(goodsId) && !item.goodsUnavailable
      })
      .map(item => Object.assign({}, item, {
        merchantBadgeText: "合作推荐"
      }))
    const seen = new Set()

    return publicOwnedItems.concat(cooperationItems).filter(item => {
      const key = this.normalizeText(item.goodsId || item.activityId)
      if (!key || seen.has(key)) return false
      seen.add(key)
      return true
    })
  },

  isItemInShowcase(item, showcaseSlots) {
    if (!item || !item.goodsId) return false
    return (Array.isArray(showcaseSlots) ? showcaseSlots : []).some(slot => {
      return slot && slot.filled && this.isSameTreasureItem(slot, item)
    })
  },

  applyPartnerShowcaseVisibility(items, showcaseSlots) {
    return (Array.isArray(items) ? items : []).map(item => {
      return Object.assign({}, item, {
        showInTreasureShop: this.isItemInShowcase(item, showcaseSlots)
      })
    })
  },

  async fetchProfile() {
    const fcId = this.getTreasureProfileId()
    if (!fcId) return null

    try {
      const res = await db.collection(USER_PROFILES_COLLECTION).where({
        fc_id: fcId
      }).limit(1).get()
      const list = Array.isArray(res.data) ? res.data : []
      return list[0] || null
    } catch (error) {
      console.error("读取藏宝箱失败：", error)
      return null
    }
  },

  async loadPageData() {
    const profile = await this.fetchProfile()
    const showcaseLimit = SHOWCASE_SLOT_TOTAL
    const storageLimit = STORAGE_SLOT_TOTAL
    let showcaseSlots = this.buildSlots(
      profile && profile.treasure_showcase_slots,
      SHOWCASE_SLOT_TOTAL,
      showcaseLimit,
      "showcase"
    )
    let storageSlots = this.buildSlots(
      profile && profile.treasure_storage_slots,
      STORAGE_SLOT_TOTAL,
      storageLimit,
      "storage"
    )
    const partnerSubject = this.getCurrentPartnerSubject()
    const publicPartnerSubject = this.getPublicPartnerSubject()
    const partnerDataSubject = partnerSubject || publicPartnerSubject
    if (!partnerDataSubject) {
      showcaseSlots = this.filterPersonalShowcaseSlots(showcaseSlots, storageSlots)
    }
    const statusMap = await this.fetchGoodsPublicStatusMap(
      this.collectGoodsIdsFromSlots(showcaseSlots).concat(this.collectGoodsIdsFromSlots(storageSlots))
    )
    showcaseSlots = this.applyGoodsStatusToSlots(showcaseSlots, statusMap)
    storageSlots = this.applyGoodsStatusToSlots(storageSlots, statusMap)
    const isPartnerWarehouse = !!partnerSubject
    const treasureShopNames = this.getTreasureShopNameMap(profile)
    const partnerShopNameKey = this.getPartnerShopNameKey(partnerDataSubject)
    const ownerName = this.getProfileOwnerName(profile, partnerDataSubject)
    const treasureShopTitle = publicPartnerSubject
      ? `${ownerName || "企业"}的店铺`
      : this.getTreasureShopTitle(profile, ownerName, partnerDataSubject)
    const partnerOwnedItems = partnerDataSubject
      ? this.applyPartnerShowcaseVisibility(
        await this.fetchPartnerOwnedGoodsItems(partnerDataSubject),
        showcaseSlots
      )
      : []
    const partnerRecommendItems = this.applyPartnerShowcaseVisibility([], showcaseSlots)
    const partnerWarehouseState = this.buildPartnerWarehouseState(
      this.data.partnerWarehouseTab,
      partnerOwnedItems,
      partnerRecommendItems
    )
    const storageItems = isPartnerWarehouse ? [] : this.buildTreasureItemList(storageSlots)
    const publicTreasureList = isPartnerWarehouse
      ? []
      : (publicPartnerSubject
        ? this.buildPublicPartnerGoodsList(partnerOwnedItems, showcaseSlots)
        : this.buildPublicTreasureItemList(showcaseSlots, storageSlots))
    this.updateNavigationTitle(treasureShopTitle)

    this.setData({
      profileDocId: this.normalizeText(profile && profile._id),
      showcaseLimit,
      storageLimit,
      showcaseSlots,
      storageSlots,
      ownerName,
      treasureShopTitle,
      publicTitle: treasureShopTitle,
      publicTreasureRows: this.buildPublicTreasureRows(storageSlots),
      publicTreasureList,
      storageItems,
      isPartnerWarehouse,
      isPublicPartnerStore: !!publicPartnerSubject,
      treasureShopNames,
      partnerShopNameKey,
      partnerOwnedItems,
      partnerRecommendItems,
      ...partnerWarehouseState,
      selectedStorageIndex: -1,
      selectedStorageItem: null,
      boxSummary: this.buildBoxSummary(showcaseSlots, storageSlots)
    })
  },

  switchPartnerWarehouseTab(e) {
    const tab = this.normalizeText(e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.tab)
    if (!this.data.isPartnerWarehouse) return

    this.playLightFeedback()
    this.setData(this.buildPartnerWarehouseState(
      tab,
      this.data.partnerOwnedItems || [],
      this.data.partnerRecommendItems || []
    ))
  },

  handleShopNameTap() {
    if (!this.data.isSelf || this.data.shopNameEditing) return

    this.playLightFeedback()
    this.setData({
      shopNameEditing: true,
      shopNameDraft: this.data.treasureShopTitle || ""
    })
  },

  handleShopNameInput(e) {
    if (!this.data.isSelf) return

    this.setData({
      shopNameDraft: this.normalizeText(e.detail && e.detail.value)
    })
  },

  cancelShopNameEdit() {
    this.playLightFeedback()
    this.setData({
      shopNameEditing: false,
      shopNameDraft: ""
    })
  },

  async saveShopNameEdit() {
    if (!this.data.isSelf || this.data.shopNameSaving) return

    const fcId = this.data.fcId
    if (!fcId) {
      this.showPrivateBoxIdentityGuide()
      return
    }

    const title = this.normalizeText(this.data.shopNameDraft).slice(0, 20)
    if (!title) {
      wx.showToast({
        title: "请输入宝藏店名",
        icon: "none"
      })
      return
    }

    this.playLightFeedback()
    this.setData({ shopNameSaving: true })

    const data = {
      fc_id: fcId,
      updated_at: new Date()
    }
    const treasureShopNames = Object.assign({}, this.data.treasureShopNames || {})
    if (this.data.isPartnerWarehouse && this.data.partnerShopNameKey) {
      treasureShopNames[this.data.partnerShopNameKey] = title
      data.treasure_shop_names = treasureShopNames
    } else {
      data.treasure_shop_name = title
    }

    try {
      if (this.data.profileDocId) {
        await db.collection(USER_PROFILES_COLLECTION).doc(this.data.profileDocId).update({
          data
        })
      } else {
        const res = await db.collection(USER_PROFILES_COLLECTION).add({
          data
        })
        this.setData({
          profileDocId: this.normalizeText(res && (res._id || res.id))
        })
      }

      this.setData({
        treasureShopTitle: title,
        publicTitle: title,
        treasureShopNames,
        shopNameEditing: false,
        shopNameDraft: "",
        shopNameSaving: false
      })
      wx.showToast({
        title: "已保存",
        icon: "success"
      })
    } catch (error) {
      console.error("保存宝藏店名失败：", error)
      this.setData({ shopNameSaving: false })
      wx.showToast({
        title: "保存失败",
        icon: "none"
      })
    }
  },

  serializeSlots(slots) {
    return (slots || []).map(item => ({
      itemType: item.itemType || "",
      goodsId: item.goodsId || "",
      activityId: item.activityId || "",
      title: item.title || "",
      image: item.image || "",
      orderId: item.orderId || "",
      price: item.price || "",
      priceText: item.priceText || item.price || "",
      recommendCount: this.normalizeCount(item.recommendCount),
      isRecommendOfficer: item.isRecommendOfficer === true,
      showInTreasureShop: item.showInTreasureShop === true
    }))
  },

  writeShowcaseSyncCache(showcaseSlots) {
    const ownerScope = this.getTreasureOwnerScope()
    const profileId = ownerScope.subjectId
    if (!profileId || !ownerScope.subjectType) return

    try {
      wx.setStorageSync(TREASURE_SHOWCASE_SYNC_CACHE_KEY, {
        profileId,
        subjectType: ownerScope.subjectType,
        slots: this.serializeSlots(showcaseSlots),
        updatedAt: Date.now()
      })
    } catch (error) {
      // 本地同步缓存只用于返回主页后的即时刷新，失败不影响云端保存。
    }
  },

  async saveTreasureSlots(showcaseSlots, storageSlots) {
    if (!this.data.isSelf) return false

    const ownerScope = this.getTreasureOwnerScope()
    const fcId = ownerScope.subjectId
    if (!fcId) {
      wx.showModal({
        title: "更多功能请先登录",
        content: "",
        confirmText: "去登录",
        cancelText: "先返回",
        success: res => {
          if (!res || !res.confirm) return
          wx.navigateTo({
            url: "/pages/register/register"
          })
        }
      })
      return false
    }

    const data = {
      fc_id: fcId,
      treasure_subject_type: ownerScope.subjectType,
      treasure_subject_id: fcId,
      treasure_showcase_limit: SHOWCASE_SLOT_TOTAL,
      treasure_storage_limit: this.data.storageLimit,
      treasure_showcase_slots: this.serializeSlots(showcaseSlots),
      treasure_storage_slots: this.serializeSlots(storageSlots),
      updated_at: new Date()
    }

    try {
      if (this.data.profileDocId) {
        await db.collection(USER_PROFILES_COLLECTION).doc(this.data.profileDocId).update({
          data
        })
      } else {
        const res = await db.collection(USER_PROFILES_COLLECTION).add({
          data
        })
        this.setData({
          profileDocId: this.normalizeText(res && (res._id || res.id))
        })
      }

      return true
    } catch (error) {
      console.error("保存藏宝箱失败：", error)
      wx.showToast({
        title: "保存失败",
        icon: "none"
      })
      return false
    }
  },

  handleShowcaseSlotTap(e) {
    this.playLightFeedback()

    const index = Number(e.currentTarget.dataset.index)
    const slot = this.data.showcaseSlots[index]
    if (!slot) return

    if (slot.locked) {
      wx.showToast({
        title: slot.lockText || "还未达到解锁条件",
        icon: "none"
      })
      return
    }

    if (!this.data.isSelf) {
      if (slot.filled) {
        if (slot.goodsUnavailable) {
          wx.showToast({
            title: slot.goodsUnavailableText || "这个宝藏暂时不能查看",
            icon: "none"
          })
          return
        }

        if (slot.itemType === "activity" && slot.activityId) {
          wx.navigateTo({
            url: `/pkgRadar/pages/radar_activity_detail/radar_activity_detail?id=${encodeURIComponent(slot.activityId)}`
          })
          return
        }

        if (slot.goodsId) {
          wx.navigateTo({
            url: `/pkgTreasure/pages/product/product?id=${encodeURIComponent(slot.goodsId)}`
          })
          return
        }

        return
      }

      wx.showToast({
        title: "主人还没有展示宝贝",
        icon: "none"
      })
      return
    }

    if (!this.data.selectedStorageItem) {
      wx.showToast({
        title: slot.filled ? "先从仓库选择宝贝" : "先选择一个仓库宝贝",
        icon: "none"
      })
      return
    }

    if (this.data.selectedStorageItem.goodsUnavailable) {
      wx.showToast({
        title: this.data.selectedStorageItem.goodsUnavailableText || "这个宝藏暂时不能展示",
        icon: "none"
      })
      return
    }

    this.moveStorageToShowcase(index)
  },

  handleStorageSlotTap(e) {
    this.playLightFeedback()

    const index = Number(e.currentTarget.dataset.index)
    const slot = this.data.storageSlots[index]
    if (!slot) return

    if (slot.locked) {
      wx.showToast({
        title: slot.lockText || "还未达到解锁条件",
        icon: "none"
      })
      return
    }

    if (!slot.filled) {
      wx.showModal({
        title: "仓位还是空的",
        content: "去商品订单里，把买过的宝藏放进来吧。",
        showCancel: false,
        confirmText: "我知道了"
      })
      return
    }

    if (!this.data.isSelf) {
      return
    }

    if (slot.goodsUnavailable) {
      wx.showToast({
        title: slot.goodsUnavailableText || "这个宝藏暂时不能展示",
        icon: "none"
      })
      return
    }

    this.setData({
      selectedStorageIndex: index,
      selectedStorageItem: slot
    })
  },

  handleWarehouseItemTap(e) {
    this.playLightFeedback()

    const index = Number(e.currentTarget.dataset.index)
    const item = this.data.storageItems[index]
    if (!item || !item.filled) return

    if (!this.data.isSelf) {
      this.openTreasureItemDetail(item)
      return
    }

    if (!this.data.selectionMode) {
      this.openTreasureItemDetail(item)
      return
    }

    if (item.goodsUnavailable) {
      wx.showToast({
        title: item.goodsUnavailableText || "这个宝藏暂时不能展示",
        icon: "none"
      })
      return
    }

    const slotNumber = Number(this.data.selectionSlotIndex || 0) + 1
    wx.showModal({
      title: "替换推荐位",
      content: `确定用「${item.title || "这个宝藏"}」替换第 ${slotNumber} 个推荐位吗？`,
      confirmText: "替换",
      cancelText: "取消",
      success: res => {
        if (res && res.confirm) {
          this.replaceShowcaseSlotWithItem(item)
        }
      }
    })
  },

  isSameTreasureItem(a, b) {
    if (!a || !b) return false
    const itemTypeA = this.normalizeText(a.itemType)
    const itemTypeB = this.normalizeText(b.itemType)
    if (itemTypeA && itemTypeB && itemTypeA !== itemTypeB) return false

    if (itemTypeA === "activity" || itemTypeB === "activity") {
      return !!a.activityId && !!b.activityId && a.activityId === b.activityId
    }

    return !!a.goodsId && !!b.goodsId && a.goodsId === b.goodsId
  },

  clearMatchingShowcaseSlots(showcaseSlots, item) {
    return (Array.isArray(showcaseSlots) ? showcaseSlots : []).map((slot, index) => {
      if (!slot || !slot.filled || !this.isSameTreasureItem(slot, item)) return slot
      return this.normalizeTreasureItem(null, index, SHOWCASE_SLOT_TOTAL, "showcase")
    })
  },

  async toggleTreasureShopVisible(e) {
    if (!this.data.isSelf) return

    this.playLightFeedback()
    const storageIndex = Number(e.currentTarget.dataset.storageIndex)
    const storageSlots = this.data.storageSlots.slice()
    const showcaseSlots = this.data.showcaseSlots.slice()
    const item = storageSlots[storageIndex]
    if (!item || !item.filled || item.locked) return

    const nextVisible = item.showInTreasureShop !== true
    if (nextVisible && item.goodsUnavailable) {
      wx.showToast({
        title: item.goodsUnavailableText || "这个宝藏暂时不能公开展示",
        icon: "none"
      })
      return
    }

    storageSlots[storageIndex] = Object.assign({}, item, {
      showInTreasureShop: nextVisible
    })

    const nextShowcaseSlots = nextVisible
      ? showcaseSlots
      : this.clearMatchingShowcaseSlots(showcaseSlots, item)

    const ok = await this.saveTreasureSlots(nextShowcaseSlots, storageSlots)
    if (!ok) return

    this.setData({
      showcaseSlots: nextShowcaseSlots,
      storageSlots,
      storageItems: this.buildTreasureItemList(storageSlots),
      publicTreasureList: this.buildPublicTreasureItemList(nextShowcaseSlots, storageSlots),
      boxSummary: this.buildBoxSummary(nextShowcaseSlots, storageSlots)
    })

    wx.showToast({
      title: nextVisible ? "已公开展示" : "已隐藏",
      icon: "none"
    })
  },

  syncPartnerItemVisibility(list, item, nextVisible) {
    return (Array.isArray(list) ? list : []).map(current => {
      if (!this.isSameTreasureItem(current, item)) return current
      return Object.assign({}, current, {
        showInTreasureShop: nextVisible
      })
    })
  },

  setPartnerItemVisibilityState(item, nextVisible, extraData = {}) {
    const partnerOwnedItems = this.syncPartnerItemVisibility(
      this.data.partnerOwnedItems,
      item,
      nextVisible
    )
    const partnerRecommendItems = this.syncPartnerItemVisibility(
      this.data.partnerRecommendItems,
      item,
      nextVisible
    )

    this.setData(Object.assign({
      partnerOwnedItems,
      partnerRecommendItems,
      ...this.buildPartnerWarehouseState(this.data.partnerWarehouseTab, partnerOwnedItems, partnerRecommendItems)
    }, extraData))
  },

  async togglePartnerTreasureShopVisible(e) {
    if (!this.data.isSelf || !this.data.isPartnerWarehouse) return

    this.playLightFeedback()
    const index = Number(e.currentTarget.dataset.index)
    const item = (this.data.partnerCurrentItems || [])[index]
    if (!item || !item.goodsId) return

    if (this.data.selectionMode) {
      this.confirmReplacePartnerShowcaseItem(item)
      return
    }

    const nextVisible = item.showInTreasureShop !== true
    const showcaseSlots = this.data.showcaseSlots.slice()
    let nextShowcaseSlots = showcaseSlots

    if (nextVisible) {
      const exists = this.isItemInShowcase(item, showcaseSlots)
      if (!exists) {
        const emptyIndex = showcaseSlots.findIndex(slot => slot && !slot.filled)
        if (emptyIndex < 0) {
          wx.showToast({
            title: "展示架已满",
            icon: "none"
          })
          return
        }

        nextShowcaseSlots = showcaseSlots.slice()
        nextShowcaseSlots[emptyIndex] = Object.assign({}, item, {
          area: "showcase",
          indexText: `${emptyIndex + 1}`,
          showInTreasureShop: true
        })
      }
    } else {
      nextShowcaseSlots = this.clearMatchingShowcaseSlots(showcaseSlots, item)
    }

    const storageSlots = this.data.storageSlots.slice()
    const previousShowcaseSlots = this.data.showcaseSlots
    const previousStorageSlots = this.data.storageSlots
    const previousPartnerOwnedItems = this.data.partnerOwnedItems
    const previousPartnerRecommendItems = this.data.partnerRecommendItems

    this.setPartnerItemVisibilityState(item, nextVisible, {
      showcaseSlots: nextShowcaseSlots,
      storageSlots,
      boxSummary: this.buildBoxSummary(nextShowcaseSlots, storageSlots)
    })

    const ok = await this.saveTreasureSlots(nextShowcaseSlots, storageSlots)
    if (!ok) {
      this.setData({
        showcaseSlots: previousShowcaseSlots,
        storageSlots: previousStorageSlots,
        partnerOwnedItems: previousPartnerOwnedItems,
        partnerRecommendItems: previousPartnerRecommendItems,
        ...this.buildPartnerWarehouseState(this.data.partnerWarehouseTab, previousPartnerOwnedItems, previousPartnerRecommendItems),
        boxSummary: this.buildBoxSummary(previousShowcaseSlots, previousStorageSlots)
      })
      return
    }
    this.writeShowcaseSyncCache(nextShowcaseSlots)

    wx.showToast({
      title: nextVisible ? "已公开展示" : "已隐藏",
      icon: "none"
    })
  },

  handleEmptyChoiceTap() {
    if (!this.data.isSelf) return

    this.playLightFeedback()
    if (!this.data.selectionMode) {
      wx.showToast({
        title: "从主页推荐位进入后可选择空",
        icon: "none"
      })
      return
    }

    const slotNumber = Number(this.data.selectionSlotIndex || 0) + 1
    wx.showModal({
      title: "不展示这个位置",
      content: `确定让第 ${slotNumber} 个推荐位保持空吗？`,
      confirmText: "确定",
      cancelText: "取消",
      success: res => {
        if (res && res.confirm) {
          this.clearSelectedShowcaseSlot()
        }
      }
    })
  },

  toggleWarehouseDisplayMode() {
    this.playLightFeedback()
    this.setData({
      warehouseDisplayMode: this.data.warehouseDisplayMode === "grid" ? "list" : "grid"
    })
  },

  openTreasureItemDetail(item) {
    if (!item) return

    if (item.goodsUnavailable) {
      wx.showToast({
        title: item.goodsUnavailableText || "这个宝藏暂时不能查看",
        icon: "none"
      })
      return
    }

    if (item.itemType === "activity" && item.activityId) {
      wx.navigateTo({
        url: `/pkgRadar/pages/radar_activity_detail/radar_activity_detail?id=${encodeURIComponent(item.activityId)}`
      })
      return
    }

    if (item.goodsId) {
      wx.navigateTo({
        url: `/pkgTreasure/pages/product/product?id=${encodeURIComponent(item.goodsId)}`
      })
    }
  },

  async replaceShowcaseSlotWithItem(item) {
    if (!this.data.isSelf) return

    const showcaseIndex = Number(this.data.selectionSlotIndex)
    if (!Number.isInteger(showcaseIndex) || showcaseIndex < 0 || showcaseIndex >= SHOWCASE_SLOT_TOTAL) return

    const showcaseSlots = this.data.showcaseSlots.slice()
    const storageSlots = this.data.storageSlots.slice()
    showcaseSlots[showcaseIndex] = Object.assign({}, item, {
      area: "showcase",
      indexText: `${showcaseIndex + 1}`,
      showInTreasureShop: true
    })
    const storageIndex = Number(item.storageIndex)
    if (Number.isInteger(storageIndex) && storageSlots[storageIndex]) {
      storageSlots[storageIndex] = Object.assign({}, storageSlots[storageIndex], {
        showInTreasureShop: true
      })
    }

    const ok = await this.saveTreasureSlots(showcaseSlots, storageSlots)
    if (!ok) return
    this.writeShowcaseSyncCache(showcaseSlots)

    this.setData({
      showcaseSlots,
      storageSlots,
      storageItems: this.buildTreasureItemList(storageSlots),
      publicTreasureList: this.buildPublicTreasureItemList(showcaseSlots, storageSlots),
      boxSummary: this.buildBoxSummary(showcaseSlots, storageSlots)
    })

    wx.showToast({
      title: "已替换",
      icon: "success"
    })
    setTimeout(() => {
      wx.navigateBack({ delta: 1 })
    }, 450)
  },

  async clearSelectedShowcaseSlot() {
    if (!this.data.isSelf) return

    const showcaseIndex = Number(this.data.selectionSlotIndex)
    if (!Number.isInteger(showcaseIndex) || showcaseIndex < 0 || showcaseIndex >= SHOWCASE_SLOT_TOTAL) return

    const showcaseSlots = this.data.showcaseSlots.slice()
    const storageSlots = this.data.storageSlots.slice()
    showcaseSlots[showcaseIndex] = this.normalizeTreasureItem(null, showcaseIndex, SHOWCASE_SLOT_TOTAL, "showcase")

    const ok = await this.saveTreasureSlots(showcaseSlots, storageSlots)
    if (!ok) return
    this.writeShowcaseSyncCache(showcaseSlots)

    this.setData({
      showcaseSlots,
      boxSummary: this.buildBoxSummary(showcaseSlots, storageSlots)
    })

    wx.showToast({
      title: "已设为空",
      icon: "success"
    })
    setTimeout(() => {
      wx.navigateBack({ delta: 1 })
    }, 450)
  },

  openPublicTreasureProduct(e) {
    this.playLightFeedback()

    const listIndex = e.currentTarget.dataset.index
    if (listIndex !== undefined && listIndex !== "") {
      const item = this.data.publicTreasureList[Number(listIndex)]
      this.openTreasureItemDetail(item)
      return
    }

    const rowIndex = Number(e.currentTarget.dataset.row)
    const columnIndex = Number(e.currentTarget.dataset.column)
    const row = this.data.publicTreasureRows[rowIndex] || []
    const item = row[columnIndex]

    if (!item || item.locked) {
      wx.showToast({
        title: "还未达到解锁条件",
        icon: "none"
      })
      return
    }

    if (!item.filled || !item.goodsId) {
      wx.showToast({
        title: "主人还没有放入宝藏",
        icon: "none"
      })
      return
    }

    if (item.goodsUnavailable) {
      wx.showToast({
        title: item.goodsUnavailableText || "这个宝藏暂时不能查看",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url: `/pkgTreasure/pages/product/product?id=${encodeURIComponent(item.goodsId)}`
    })
  },

  openPartnerWarehouseProduct(e) {
    this.playLightFeedback()

    const index = Number(e.currentTarget.dataset.index)
    const item = (this.data.partnerCurrentItems || [])[index]
    if (!item) return

    if (!this.data.isSelf || !this.data.selectionMode) {
      this.openTreasureItemDetail(item)
      return
    }

    this.confirmReplacePartnerShowcaseItem(item)
  },

  confirmReplacePartnerShowcaseItem(item) {
    if (!this.data.isSelf || !this.data.selectionMode) return

    const slotNumber = Number(this.data.selectionSlotIndex || 0) + 1
    wx.showModal({
      title: "替换推荐位",
      content: `确定用「${item.title || "这个宝藏"}」替换第 ${slotNumber} 个推荐位吗？`,
      confirmText: "替换",
      cancelText: "取消",
      success: res => {
        if (res && res.confirm) {
          this.replaceShowcaseSlotWithItem(item)
        }
      }
    })
  },

  async moveStorageToShowcase(showcaseIndex) {
    const storageIndex = Number(this.data.selectedStorageIndex)
    const selected = this.data.selectedStorageItem
    const showcaseSlots = this.data.showcaseSlots.slice()
    const storageSlots = this.data.storageSlots.slice()
    const target = showcaseSlots[showcaseIndex]

    if (!selected || storageIndex < 0 || !storageSlots[storageIndex]) return
    if (selected.goodsUnavailable) {
      wx.showToast({
        title: selected.goodsUnavailableText || "这个宝藏暂时不能展示",
        icon: "none"
      })
      return
    }

    if (!target || target.locked) {
      wx.showToast({
        title: "这个展示格还没解锁",
        icon: "none"
      })
      return
    }

    showcaseSlots[showcaseIndex] = Object.assign({}, selected, {
      area: "showcase",
      indexText: `${showcaseIndex + 1}`,
      showInTreasureShop: true
    })
    storageSlots[storageIndex] = this.normalizeTreasureItem(target && target.filled ? target : null, storageIndex, this.data.storageLimit, "storage")
    if (storageSlots[storageIndex] && storageSlots[storageIndex].filled) {
      storageSlots[storageIndex] = Object.assign({}, storageSlots[storageIndex], {
        showInTreasureShop: true
      })
    }

    const ok = await this.saveTreasureSlots(showcaseSlots, storageSlots)
    if (!ok) return

    this.setData({
      showcaseSlots,
      storageSlots,
      storageItems: this.buildTreasureItemList(storageSlots),
      publicTreasureList: this.buildPublicTreasureItemList(showcaseSlots, storageSlots),
      selectedStorageIndex: -1,
      selectedStorageItem: null,
      boxSummary: this.buildBoxSummary(showcaseSlots, storageSlots)
    })

    wx.showToast({
      title: "已放到展示架",
      icon: "success"
    })
  },

  async clearShowcaseSlot(e) {
    this.playLightFeedback()

    const index = Number(e.currentTarget.dataset.index)
    const slot = this.data.showcaseSlots[index]
    if (!slot || !slot.filled) return

    const emptyStorageIndex = this.data.storageSlots.findIndex(item => item && !item.locked && !item.filled)
    if (emptyStorageIndex < 0) {
      wx.showToast({
        title: "仓库已满，不能移回",
        icon: "none"
      })
      return
    }

    const showcaseSlots = this.data.showcaseSlots.slice()
    const storageSlots = this.data.storageSlots.slice()
    storageSlots[emptyStorageIndex] = Object.assign({}, slot, {
      area: "storage",
      indexText: `${emptyStorageIndex + 1}`
    })
    showcaseSlots[index] = this.normalizeTreasureItem(null, index, this.data.showcaseLimit, "showcase")

    const ok = await this.saveTreasureSlots(showcaseSlots, storageSlots)
    if (!ok) return

    this.setData({
      showcaseSlots,
      storageSlots,
      boxSummary: this.buildBoxSummary(showcaseSlots, storageSlots)
    })

    wx.showToast({
      title: "已移回仓库",
      icon: "success"
    })
  },

  clearSelection() {
    this.playLightFeedback()

    this.setData({
      selectedStorageIndex: -1,
      selectedStorageItem: null
    })
  }
})
