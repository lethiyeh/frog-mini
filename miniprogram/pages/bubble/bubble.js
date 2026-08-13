const BUBBLE_COLLECTION = "fc_bubbles"
const BLESS_LOG_COLLECTION = "fc_bubble_bless_logs"
const JUST_PUBLISHED_KEY = "fc_bubble_just_published"
const BUBBLE_LAST_TAB_KEY = "bubble_last_tab"
const userStateService = require("../../shared/services/user-state-service")
const activeSubjectService = require("../../shared/services/active-subject-service")
const bubbleNoteService = require("../../shared/services/bubble-note-service")
const informationCenterService = require("../../shared/services/information-center-service")
const subjectFollowService = require("../../shared/services/subject-follow-service")

const PIN_COLORS = [
  "#F7D7DA",
  "#CFE7F7",
  "#D8C8EA",
  "#F8C9A8",
  "#F3D36B",
  "#C9E38A",
  "#A8D5C2",
  "#E7E0D6",
]

const BUBBLE_CATEGORIES = [
  { key: "sticker", label: "贴纸" },
  { key: "opportunity", label: "机会" },
  { key: "discover", label: "发现" },
  { key: "following", label: "关注" },
]

const PUBLISH_TYPE_OPTIONS = [
  { key: "sticker", routeType: "idea", label: "贴纸", desc: "随便写几句" },
  { key: "opportunity", routeType: "need", label: "机会", desc: "发布需求与合作" },
  { key: "discover", routeType: "result", label: "发现", desc: "展示你的项目与生活" },
]

const CONTENT_CARD_LABELS = {
  need: "需求",
  result: "成果",
  cooperation: "合作",
}

function triggerLightHaptic() {
  if (!wx.vibrateShort) return
  try {
    wx.vibrateShort({ type: "medium" })
  } catch (err) {
    wx.vibrateShort()
  }
}

Page({
  blessSubmitting: false,
  blessLogCollectionReady: true,
  loadingTimer: null,
  tabBarHideRetryTimer: null,
  cardsLoadToken: 0,
  lastBubbleScrollTop: 0,
  allBubbleCards: [],
  blessedBubbleIdMap: {},
  bubbleSearchRequestToken: 0,

  data: {
    pageClass: "bubble-home",
    selectedScope: "all",
    selectedCategory: "sticker",
    bubbleCategories: BUBBLE_CATEGORIES.map((item, index) => Object.assign({}, item, {
      activeClass: index === 0 ? "bubble-category--active" : "",
    })),
    isLoadingCards: false,
    bubbleRefreshing: false,
    loadingVisible: false,
    hasLoadedCards: false,
    visibleCards: [],
    selectedCard: null,
    activeWishIndex: 0,
    createdId: "",
    emptyTitle: "还没有内容",
    emptyDesc: "发布贴纸、需求、成果或合作机会。",
    errorText: "",
    publishPanelVisible: false,
    publishTypeOptions: PUBLISH_TYPE_OPTIONS,
    categoryNavHidden: false,
    noteFormVisible: false,
    noteMessage: "",
    noteSubmitting: false,
    bubbleNavHeaderStyle: "",
    bubbleNavSearchHeaderStyle: "",
    bubbleNavTitleStyle: "",
    bubbleNavActionStyle: "",
    hasInformationSignal: false,
    bubbleNavTopbarStyle: "",
    isSearchPanelOpen: false,
    isSearchMode: false,
    searchInputFocus: false,
    searchKeyword: "",
    searchResultsCount: 0,
  },

  onLoad() {
    this.initBubbleNavLayout()
    this.restoreLastBubbleCategory()
    this.syncCustomTabBar()
  },

  initBubbleNavLayout() {
    let statusBarHeight = 24
    let menuTop = 24
    let menuHeight = 32
    let menuWidth = 87
    let menuRightGap = 8
    let headerHeight = 88
    let tabsTop = 68

    try {
      const systemInfo = wx.getSystemInfoSync ? wx.getSystemInfoSync() : {}
      const windowWidth = Number(systemInfo.windowWidth || 375)
      statusBarHeight = systemInfo.statusBarHeight || statusBarHeight
      if (wx.getMenuButtonBoundingClientRect) {
        const menuRect = wx.getMenuButtonBoundingClientRect()
        if (menuRect && menuRect.top && menuRect.height) {
          menuTop = menuRect.top
          menuHeight = menuRect.height
          menuWidth = menuRect.width || menuWidth
          menuRightGap = Math.max(8, windowWidth - Number(menuRect.right || windowWidth - 8))
          tabsTop = menuRect.bottom + 8
          headerHeight = tabsTop + menuHeight + 12
        } else {
          menuTop = statusBarHeight + 6
          tabsTop = menuTop + menuHeight + 8
          headerHeight = tabsTop + menuHeight + 12
        }
      } else {
        menuTop = statusBarHeight + 6
        tabsTop = menuTop + menuHeight + 8
        headerHeight = tabsTop + menuHeight + 12
      }
    } catch (err) {
      menuTop = statusBarHeight + 6
      tabsTop = menuTop + menuHeight + 8
      headerHeight = tabsTop + menuHeight + 12
    }

    this.setData({
      bubbleNavHeaderStyle: `height: ${headerHeight}px;`,
      bubbleNavSearchHeaderStyle: `height: ${menuTop + menuHeight + 10}px;`,
      bubbleNavTitleStyle: `top: ${tabsTop}px; height: ${menuHeight}px; line-height: ${menuHeight}px;`,
      bubbleNavActionStyle: `top: ${menuTop}px; left: ${menuRightGap}px; width: ${menuWidth + menuHeight}px; height: ${menuHeight}px;`,
      bubbleNavTopbarStyle: `top: ${menuTop}px; height: ${menuHeight}px;`,
    })
  },

  onShow() {
    this.refreshInformationSignal()
    this.syncCustomTabBar()
    const justPublished = this.consumeJustPublishedBubble()
    const nextScope = justPublished.bubbleId ? "all" : this.data.selectedScope || "all"

    if (justPublished.bubbleId) {
      this.setData({
        createdId: justPublished.bubbleId,
        selectedScope: "all"
      })
    }

    this.refreshCards(nextScope)
    userStateService.refreshUserState().catch(() => {})
  },

  openInformationCenter() {
    informationCenterService.openCenter()
  },

  openBubbleSearch() {
    triggerLightHaptic()
    if (this.data.isSearchPanelOpen) {
      this.closeBubbleSearch()
      return
    }
    this.setData({
      isSearchPanelOpen: true,
      isSearchMode: false,
      searchInputFocus: true,
      searchKeyword: "",
      searchResultsCount: 0,
      selectedCard: null,
    })
  },

  closeBubbleSearch() {
    triggerLightHaptic()
    this.bubbleSearchRequestToken += 1
    this.setData({
      isSearchPanelOpen: false,
      isSearchMode: false,
      searchInputFocus: false,
      searchKeyword: "",
      searchResultsCount: 0,
      selectedCard: null,
      activeWishIndex: 0,
    })
    this.refreshCards(this.data.selectedScope)
  },

  handleBubbleSearchInput(event) {
    this.setData({ searchKeyword: this.normalizeText(event && event.detail && event.detail.value) })
  },

  clearBubbleSearchInput() {
    this.setData({
      searchKeyword: "",
      searchInputFocus: true,
      isSearchMode: false,
      searchResultsCount: 0,
    })
  },

  confirmBubbleSearch() {
    const keyword = this.normalizeText(this.data.searchKeyword)
    if (!keyword) {
      wx.showToast({ title: "请输入搜索内容", icon: "none" })
      return
    }
    triggerLightHaptic()
    const searchToken = this.bubbleSearchRequestToken + 1
    this.bubbleSearchRequestToken = searchToken
    const matches = this.getBubbleSearchMatches(this.allBubbleCards, keyword)
    this.setData({
      visibleCards: [],
      isSearchMode: true,
      searchInputFocus: false,
      searchResultsCount: matches.length,
      hasLoadedCards: false,
      isLoadingCards: true,
      categoryNavHidden: false,
      errorText: "",
    })
    if (wx.hideKeyboard) wx.hideKeyboard()
    return this.fetchBlessedBubbleIdMap(matches).then((blessedMap) => {
      if (searchToken !== this.bubbleSearchRequestToken) return
      const decorated = matches.map((card, index) => this.decorateCard(Object.assign({}, card, {
        indexMod: index % 6,
      }), index, blessedMap))
      this.blessedBubbleIdMap = blessedMap
      this.setData({
        visibleCards: decorated,
        searchResultsCount: decorated.length,
        hasLoadedCards: true,
        isLoadingCards: false,
      })
    }).catch((error) => {
      if (searchToken !== this.bubbleSearchRequestToken) return
      console.warn("[Bubble] hydrate search results failed", error)
      const decorated = matches.map((card, index) => this.decorateCard(Object.assign({}, card, {
        indexMod: index % 6,
      }), index, {}))
      this.setData({
        visibleCards: decorated,
        searchResultsCount: decorated.length,
        hasLoadedCards: true,
        isLoadingCards: false,
      })
    })
  },

  getBubbleCategorySearchAliases(category) {
    if (category === "need" || category === "cooperation") {
      return "机会 需求 合作 找合作 opportunity need cooperation"
    }
    if (category === "result") {
      return "发现 成果 项目展示 discover result"
    }
    return "贴纸 想法 小纸条 sticker idea"
  },

  getBubbleRawDisplayContent(card) {
    return (
      this.normalizeText(card && card.displayContent) ||
      this.normalizeText(card && card.display_content) ||
      this.normalizeText(card && card.cardDisplayContent) ||
      this.normalizeText(card && card.content) ||
      this.normalizeText(card && card.text) ||
      this.normalizeText(card && card.declaration) ||
      this.normalizeText(card && card.wish)
    )
  },

  getBubbleSearchFields(card) {
    const category = this.getCardCategory(card || {})
    const rows = this.getContentCardFieldRows(card || {}, category)
    const displayLines = this.normalizeDisplayLines(card && (card.displayLines || card.display_lines))
    const title = this.normalizeText(
      (card && (card.title || card.cardTitle || card.card_title)) || this.getBubbleRawDisplayContent(card)
    )
    const content = this.getBubbleRawDisplayContent(card)
    const structured = rows.map((item) => `${item.label || ""} ${item.value || ""}`).join(" ")
    const lines = displayLines.map((item) => item.text).join(" ")
    const publisher = this.getCardPublisherNickname(card || {})
    const categoryAliases = this.getBubbleCategorySearchAliases(category)
    const compatibility = [
      card && card.description,
      card && card.desc,
      card && card.tags,
      card && card.tag,
      card && card.category,
      card && card.type,
      card && card.bubbleType,
      card && card.bubble_type,
    ].map((value) => this.normalizeText(Array.isArray(value) ? value.join(" ") : value)).filter(Boolean).join(" ")
    return {
      title: title.toLowerCase(),
      content: content.toLowerCase(),
      structured: structured.toLowerCase(),
      lines: lines.toLowerCase(),
      publisher: publisher.toLowerCase(),
      category: categoryAliases.toLowerCase(),
      compatibility: compatibility.toLowerCase(),
    }
  },

  getBubbleSearchRank(card, keyword) {
    const fields = this.getBubbleSearchFields(card)
    if (fields.title === keyword) return 0
    if (fields.title.indexOf(keyword) !== -1) return 1
    if (fields.content === keyword) return 2
    if (fields.content.indexOf(keyword) !== -1 || fields.lines.indexOf(keyword) !== -1) return 3
    if (fields.structured.indexOf(keyword) !== -1) return 4
    if (fields.publisher.indexOf(keyword) !== -1) return 5
    if (fields.category.indexOf(keyword) !== -1) return 6
    if (fields.compatibility.indexOf(keyword) !== -1) return 7
    return Number.MAX_SAFE_INTEGER
  },

  getBubbleSearchMatches(cards, keyword) {
    const normalizedKeyword = this.normalizeText(keyword).toLowerCase()
    if (!normalizedKeyword) return []
    return (Array.isArray(cards) ? cards : []).map((card, sourceIndex) => ({
      card,
      sourceIndex,
      rank: this.getBubbleSearchRank(card, normalizedKeyword),
    })).filter((item) => item.rank !== Number.MAX_SAFE_INTEGER)
      .sort((left, right) => left.rank - right.rank || left.sourceIndex - right.sourceIndex)
      .map((item) => item.card)
  },

  async refreshInformationSignal() {
    const snapshot = await informationCenterService.loadSnapshot()
    this.setData({ hasInformationSignal: !!snapshot.hasSignal })
  },

  onPullDownRefresh() {
    this.refreshByPullDown()
  },

  onHide() {
    if (this.data.selectedCard || this.data.publishPanelVisible) {
      this.setBubbleTabBarHidden(true)
      return
    }
    this.setBubbleTabBarHidden(false)
  },

  onUnload() {
    this.clearLoadingTimer()
    this.setBubbleTabBarHidden(false)
  },

  syncCustomTabBar() {
    if (typeof this.getTabBar !== "function") return
    const tabBar = this.getTabBar()
    const shouldKeepHidden = !!(this.data.selectedCard || this.data.publishPanelVisible)
    if (tabBar && typeof tabBar.setTabState === "function") {
      tabBar.setTabState({ selected: 2 })
      if (shouldKeepHidden && typeof tabBar.setData === "function") {
        tabBar.setData({
          hidden: true,
        })
      }
      return
    }
    if (tabBar && typeof tabBar.setData === "function") {
      const nextTabBarData = {
        selected: 2,
        hidden: shouldKeepHidden,
      }
      tabBar.setData(nextTabBarData)
    }
  },

  getBubbleTabBar() {
    if (typeof this.getTabBar !== "function") return null
    const tabBar = this.getTabBar()
    return tabBar && typeof tabBar.setData === "function" ? tabBar : null
  },

  setBubbleTabBarHidden(hidden) {
    if (this.tabBarHideRetryTimer) {
      clearTimeout(this.tabBarHideRetryTimer)
      this.tabBarHideRetryTimer = null
    }

    const applyHidden = () => {
      const tabBar = this.getBubbleTabBar()
      if (!tabBar) return false
      tabBar.setData({ hidden })
      return true
    }

    applyHidden()

    if (!hidden) return

    let retryCount = 0
    const retryHide = () => {
      retryCount += 1
      applyHidden()
      const shouldKeepHidden = this.data.selectedCard || this.data.publishPanelVisible
      if (shouldKeepHidden && retryCount < 4) {
        this.tabBarHideRetryTimer = setTimeout(retryHide, 80)
      }
    }

    this.tabBarHideRetryTimer = setTimeout(retryHide, 60)
  },

  consumeJustPublishedBubble() {
    let marker = {}
    try {
      marker = wx.getStorageSync(JUST_PUBLISHED_KEY) || {}
      if (marker && marker.bubbleId) {
        wx.removeStorageSync(JUST_PUBLISHED_KEY)
      }
    } catch (err) {
      marker = {}
    }
    return marker || {}
  },

  clearLoadingTimer() {
    if (this.loadingTimer) {
      clearTimeout(this.loadingTimer)
      this.loadingTimer = null
    }
  },

  scheduleLoadingVisible() {
    this.clearLoadingTimer()
    this.loadingTimer = setTimeout(() => {
      this.setData({ loadingVisible: true })
    }, 180)
  },

  viewMineDeclarations() {
    if (!this.getCurrentPublisherIdentity().id) {
      this.showIdentityGuide()
      return
    }

    triggerLightHaptic()
    this.setData({
      selectedScope: "mine",
      selectedCard: null,
      activeWishIndex: 0,
    })
    this.refreshCards("mine")
  },

  selectBubbleCategory(event) {
    const category = this.normalizeBubbleTab(event.currentTarget.dataset.category)
    triggerLightHaptic()
    this.saveLastBubbleCategory(category)
    this.setData({
      selectedCategory: category,
      bubbleCategories: this.buildBubbleCategories(category),
      selectedCard: null,
      activeWishIndex: 0,
    })
    this.refreshCards(this.data.selectedScope)
  },

  handleBubbleScroll(event) {
    const scrollTop = Number(event && event.detail && event.detail.scrollTop) || 0
    const delta = scrollTop - this.lastBubbleScrollTop
    this.lastBubbleScrollTop = scrollTop

    if (scrollTop < 24 && this.data.categoryNavHidden) {
      this.setData({ categoryNavHidden: false })
      return
    }

    if (delta > 8 && scrollTop > 80 && !this.data.categoryNavHidden) {
      this.setData({ categoryNavHidden: true })
      return
    }

    if (delta < -8 && this.data.categoryNavHidden) {
      this.setData({ categoryNavHidden: false })
    }
  },

  buildBubbleCategories(selectedCategory = this.data.selectedCategory || "sticker") {
    const safeSelectedCategory = this.normalizeBubbleTab(selectedCategory)
    return BUBBLE_CATEGORIES.map((item) => Object.assign({}, item, {
      activeClass: item.key === safeSelectedCategory ? "bubble-category--active" : "",
    }))
  },

  normalizeBubbleTab(value) {
    const tab = this.normalizeText(value)
    if (tab === "opportunity" || tab === "discover" || tab === "following" || tab === "sticker") return tab
    return "sticker"
  },

  restoreLastBubbleCategory() {
    let cachedCategory = ""
    try {
      cachedCategory = wx.getStorageSync(BUBBLE_LAST_TAB_KEY)
    } catch (err) {
      cachedCategory = ""
    }

    const selectedCategory = this.normalizeBubbleTab(cachedCategory)
    this.setData({
      selectedCategory,
      bubbleCategories: this.buildBubbleCategories(selectedCategory),
    })
  },

  saveLastBubbleCategory(category) {
    try {
      wx.setStorageSync(BUBBLE_LAST_TAB_KEY, this.normalizeBubbleTab(category))
    } catch (err) {
      console.warn("[Bubble] save last tab failed", err)
    }
  },

  normalizeText(value) {
    if (value === undefined || value === null) return ""
    return String(value).trim()
  },

  normalizeDocId(doc) {
    if (!doc) return ""
    return doc._id || doc.id || doc.bubbleId || doc.bubble_id || doc.cardId || ""
  },

  getStoredFcId() {
    try {
      const keys = ["fc_id", "fc_current_id", "fcId", "currentFcId", "FC_ID"]
      for (let i = 0; i < keys.length; i += 1) {
        const value = wx.getStorageSync(keys[i])
        if (value) return String(value).trim()
      }
    } catch (err) {
      return ""
    }
    return ""
  },

  getCurrentFcId() {
    const identity = userStateService.getCachedUserState ? userStateService.getCachedUserState() : {}
    const fcId = (identity && (identity.fcId || identity.id || identity.uid)) || this.getStoredFcId()
    return fcId ? String(fcId).trim() : ""
  },

  getCurrentGuestId() {
    const identity = userStateService.getCachedUserState ? userStateService.getCachedUserState() : {}
    return this.normalizeText(
      (identity && (identity.guestId || identity.guest_id)) ||
        wx.getStorageSync("guest_id")
    )
  },

  getCurrentPublisherIdentity() {
    const subject = activeSubjectService.readActiveSubject()
    if (subject && subject.subjectId) {
      const subjectType = this.normalizeText(subject.subjectType)
      const publisherType = subjectType === "guest"
        ? "guest_id"
        : subjectType === "personal"
          ? "fc_id"
          : subjectType || "subject"
      return {
        id: this.normalizeText(subject.subjectId),
        type: publisherType,
        name: this.normalizeText(subject.subjectName),
      }
    }

    const fcId = this.getCurrentFcId()
    if (fcId) {
      return {
        id: fcId,
        type: "fc_id",
        name: this.getCurrentPublisherNickname(),
      }
    }

    const guestId = this.getCurrentGuestId()
    if (guestId) {
      return {
        id: guestId,
        type: "guest_id",
        name: this.getCurrentPublisherNickname(),
      }
    }

    return {
      id: "",
      type: "",
      name: "",
    }
  },

  getCurrentPublisherIdentityIds() {
    const identity = this.getCurrentPublisherIdentity()
    const idMap = {}
    const add = (value) => {
      const text = this.normalizeText(value)
      if (text) idMap[text] = true
    }

    add(identity.id)
    if (identity.type === "fc_id") {
      add(this.getCurrentGuestId())
    }

    return Object.keys(idMap)
  },

  getCurrentPublisherNickname() {
    const subject = activeSubjectService.readActiveSubject()
    if (activeSubjectService.isStoreSubject(subject)) {
      return this.normalizeText(subject.subjectName) || "会员店"
    }
    if (activeSubjectService.isEntitySubject(subject)) {
      return this.normalizeText(subject.subjectName) || "合作伙伴"
    }
    return this.getPersonalPublisherNickname()
  },

  getPersonalPublisherNickname() {
    const identity = userStateService.getCachedUserState ? userStateService.getCachedUserState() : {}
    return this.normalizeText(
      (identity && (identity.nickname || identity.nickName || identity.name || identity.displayName || identity.fcName)) ||
        this.getStoredPersonalNickname()
    )
  },

  getStoredPersonalNickname() {
    const keys = [
      "fc_profile_nickname",
      "fc_nickname",
      "guest_nickname",
      "nickname",
      "user_nickname",
      "current_nickname"
    ]

    try {
      for (let index = 0; index < keys.length; index += 1) {
        const value = this.normalizeText(wx.getStorageSync(keys[index]))
        if (value && !this.isGenericPublisherNickname(value)) return value
      }

      const snapshot = wx.getStorageSync("hunter_center_profile_snapshot_v1")
      if (snapshot && typeof snapshot === "object") {
        return this.normalizeText(
          snapshot.nickname ||
            snapshot.profileNickname ||
            snapshot.profile_nickname ||
            snapshot.name
        )
      }
    } catch (error) {
      return ""
    }

    return ""
  },

  isGenericPublisherNickname(value) {
    const text = this.normalizeText(value)
    return !text ||
      text === "我" ||
      text === "一人公司伙伴" ||
      text === "普通用户" ||
      text === "个人身份" ||
      text === "OPC" ||
      text === "合作伙伴" ||
      text === "合作商家"
  },

  getCurrentBlessIdentity() {
    const identity = this.getCurrentPublisherIdentity()
    return {
      id: identity.id,
      idType: identity.type,
      fcId: identity.type === "fc_id" ? identity.id : this.getCurrentFcId(),
      nickname: identity.name || this.getCurrentPublisherNickname(),
    }
  },

  showIdentityGuide() {
    wx.showToast({
      title: "当前身份暂不可用",
      icon: "none",
    })
  },

  ensureCurrentPublisherIdentity() {
    const identity = this.getCurrentPublisherIdentity()
    if (identity.id) return Promise.resolve(identity)
    this.showIdentityGuide()
    return Promise.reject(new Error("missing_user_identity"))
  },

  getCardPublisherNickname(card) {
    const rawNickname = this.normalizeText(card.publisherNickname) ||
      this.normalizeText(card.publisherName) ||
      this.normalizeText(card.ownerName) ||
      this.normalizeText(card.nickname)

    const publisherId = this.normalizeText(card.publisherId || card.publisher_id)
    const identityIds = this.getCurrentPublisherIdentityIds()
    if (publisherId && identityIds.indexOf(publisherId) >= 0) {
      return this.getCurrentPublisherNickname() || rawNickname || ""
    }

    if (rawNickname && !this.isGenericPublisherNickname(rawNickname)) return rawNickname

    return ""
  },

  getCardPublisherFcId(card) {
    return (
      this.normalizeText(card.publisherFcId) ||
      this.normalizeText(card.publisher_fc_id) ||
      this.normalizeText(card.ownerFcId) ||
      this.normalizeText(card.owner_fc_id) ||
      this.normalizeText(card.fcId) ||
      this.normalizeText(card.fc_id) ||
      this.normalizeText(card.userFcId) ||
      this.normalizeText(card.user_fc_id) ||
      ""
    )
  },

  getCardPublisherId(card) {
    return (
      this.normalizeText(card.publisherId) ||
      this.normalizeText(card.publisher_id) ||
      this.normalizeText(card.ownerId) ||
      this.normalizeText(card.owner_id) ||
      this.getCardPublisherFcId(card) ||
      ""
    )
  },

  getCardPublisherIdType(card) {
    return (
      this.normalizeText(card.publisherIdType) ||
      this.normalizeText(card.publisher_id_type) ||
      this.normalizeText(card.publisherType) ||
      this.normalizeText(card.publisher_type) ||
      this.normalizeText(card.ownerIdType) ||
      this.normalizeText(card.owner_id_type) ||
      ""
    )
  },

  getCardPublisherStoreId(card) {
    return (
      this.normalizeText(card.publisherStoreId) ||
      this.normalizeText(card.publisher_store_id) ||
      this.normalizeText(card.storeId) ||
      this.normalizeText(card.store_id) ||
      this.normalizeText(card.shopId) ||
      this.normalizeText(card.shop_id) ||
      this.normalizeText(card.currentStoreId) ||
      this.normalizeText(card.current_store_id) ||
      ""
    )
  },

  getCardPublisherMerchantId(card) {
    return (
      this.normalizeText(card.publisherMerchantId) ||
      this.normalizeText(card.publisher_merchant_id) ||
      this.normalizeText(card.merchantId) ||
      this.normalizeText(card.merchant_id) ||
      this.normalizeText(card.entId) ||
      this.normalizeText(card.ent_id) ||
      ""
    )
  },

  getCardPublisherEntityId(card) {
    return (
      this.normalizeText(card.publisherEntityId) ||
      this.normalizeText(card.publisher_entity_id) ||
      this.normalizeText(card.entityId) ||
      this.normalizeText(card.entity_id) ||
      this.normalizeText(card.merchantEntityId) ||
      this.normalizeText(card.merchant_entity_id) ||
      this.normalizeText(card.entId) ||
      this.normalizeText(card.ent_id) ||
      ""
    )
  },

  isEnterprisePublisherIdentity(payload) {
    const publisherIdType = this.normalizeText(payload && payload.publisherIdType).toLowerCase()
    const publisherId = this.normalizeText(payload && payload.publisherId).toUpperCase()
    const storeId = this.normalizeText(payload && payload.storeId)
    const merchantId = this.normalizeText(payload && payload.merchantId)
    const entityId = this.normalizeText(payload && payload.entityId)
    if (storeId || merchantId || entityId) return true
    if (
      publisherId.indexOf("ENT-") === 0 ||
      publisherId.indexOf("MERCHANT-") === 0 ||
      publisherId.indexOf("STORE-") === 0
    ) {
      return true
    }
    return (
      publisherIdType === "ent_id" ||
      publisherIdType === "entity_id" ||
      publisherIdType === "merchant" ||
      publisherIdType === "merchant_id" ||
      publisherIdType === "merchant_entity" ||
      publisherIdType === "store" ||
      publisherIdType === "store_id" ||
      publisherIdType === "partner" ||
      publisherIdType === "enterprise" ||
      publisherIdType === "company" ||
      publisherIdType.indexOf("merchant") !== -1 ||
      publisherIdType.indexOf("entity") !== -1 ||
      publisherIdType.indexOf("enterprise") !== -1 ||
      publisherIdType.indexOf("partner") !== -1 ||
      publisherIdType.indexOf("store") !== -1
    )
  },

  getCardDisplayContent(card) {
    return (
      this.normalizeText(card.displayContent) ||
      this.normalizeText(card.display_content) ||
      this.normalizeText(card.cardDisplayContent) ||
      this.normalizeText(card.content) ||
      this.normalizeText(card.text) ||
      this.normalizeText(card.declaration) ||
      this.normalizeText(card.wish) ||
      "今天也在认真建设自己的一人公司。"
    )
  },

  normalizeDisplayLines(value) {
    let lines = value
    if (typeof lines === "string") {
      try {
        lines = JSON.parse(lines)
      } catch (error) {
        lines = []
      }
    }
    if (!Array.isArray(lines)) return []

    return lines.slice(0, 9).map((line, index) => {
      const text = this.normalizeText(line && line.text)
      const fontSize = Number(line && line.fontSize)
      const lineHeight = Number(line && line.lineHeight)
      return {
        id: this.normalizeText(line && line.id) || `line_${index}`,
        text,
        fontSize: Number.isFinite(fontSize) ? fontSize : 51,
        lineHeight: Number.isFinite(lineHeight) ? lineHeight : 66,
      }
    }).filter((line) => line.text)
  },

  buildScaledDisplayLines(lines, scale) {
    return this.normalizeDisplayLines(lines).map((line) => Object.assign({}, line, {
      fontSize: Math.max(24, Math.round(line.fontSize * scale)),
      lineHeight: Math.max(30, Math.round(line.lineHeight * scale)),
    }))
  },

  getHomeDisplayLineScale(lines) {
    const count = this.normalizeDisplayLines(lines).length
    if (count <= 2) return 0.58
    if (count <= 4) return 0.48
    if (count <= 6) return 0.42
    return 0.38
  },

  getCardCategory(card) {
    const raw = this.normalizeText(
      card.category ||
        card.type ||
        card.bubbleType ||
        card.bubble_type ||
        card.contentType ||
        card.content_type
    )
    if (raw === "cooperate" || raw === "partner") return "cooperation"
    if (raw === "成果" || raw === "result") return "result"
    if (raw === "需求" || raw === "need") return "need"
    if (raw === "想法" || raw === "贴纸" || raw === "idea" || raw === "sticker") return "idea"
    if (raw === "合作" || raw === "合作机会" || raw === "cooperation") return "cooperation"
    return raw || "idea"
  },

  isContentCard(card) {
    const bubbleType = this.normalizeText(card && (card.bubbleType || card.bubble_type))
    const type = this.normalizeText(card && card.type)
    const category = this.getCardCategory(card || {})
    if (bubbleType === "content_card") return true
    if (type === "need" || type === "result" || type === "cooperation") return true
    return category === "need" || category === "result" || category === "cooperation"
  },

  getContentCardTitle(card) {
    return (
      this.normalizeText(card.title) ||
      this.normalizeText(card.cardTitle) ||
      this.normalizeText(card.card_title) ||
      this.getCardDisplayContent(card)
    )
  },

  getContentCardCover(card) {
    return this.normalizeText(
      card.coverImage ||
        card.cover_image ||
        card.image ||
        card.imageUrl ||
        card.image_url
    )
  },

  getContentCardFieldRows(card, category) {
    const fieldMaps = {
      need: [
        ["我需要什么", "needWhat"],
        ["希望谁来帮我", "needWho"],
        ["预算/交换方式", "budgetOrExchange"],
        ["时间要求", "timeRequirement"],
      ],
      result: [
        ["我完成了什么", "finishedWhat"],
        ["用了多久", "timeUsed"],
        ["产生了什么结果", "resultValue"],
        ["下一步想做什么", "nextStep"],
      ],
      cooperation: [
        ["我在做什么", "doingWhat"],
        ["想找什么人", "lookingFor"],
        ["我能提供什么", "iCanOffer"],
        ["希望对方提供什么", "needPartnerOffer"],
        ["合作方式", "cooperationWay"],
      ],
    }
    return (fieldMaps[category] || []).map((item, index) => {
      const value = this.normalizeText(card[item[1]] || card[this.camelToSnake(item[1])])
      return {
        id: `${category}_${index}`,
        label: item[0],
        value,
      }
    }).filter((item) => item.value)
  },

  camelToSnake(value) {
    return String(value || "").replace(/[A-Z]/g, (match) => `_${match.toLowerCase()}`)
  },

  getCardPowerCount(card) {
    const raw =
      card.powerCount !== undefined && card.powerCount !== null
        ? card.powerCount
        : card.power_count !== undefined && card.power_count !== null
          ? card.power_count
          : card.power || 0
    const count = Number(raw)
    return Number.isFinite(count) ? count : 0
  },

  getCardPinTheme(card, index) {
    const source = this.normalizeText(
      card.pinColor ||
        card.pin_color ||
        card.pinColour ||
        card.pin_colour
    )
    return {
      color: source || "#1FAD83",
      shadow: "rgba(17, 17, 17, 0.24)",
    }
  },

  getNoteTextColor(color) {
    const value = String(color || "").replace("#", "")
    if (value.length !== 6) return "#111111"

    const red = parseInt(value.slice(0, 2), 16)
    const green = parseInt(value.slice(2, 4), 16)
    const blue = parseInt(value.slice(4, 6), 16)
    const brightness = (red * 299 + green * 587 + blue * 114) / 1000

    return brightness < 126 ? "#ffffff" : "#111111"
  },

  getCardPowerText(card) {
    return this.normalizeText(card.powerText) || "为 TA 加油"
  },

  isCloudCard(card) {
    return !!(card && card.source === "cloud")
  },

  touchBubbleViewCount(card) {
    const bubbleId = this.normalizeText(card && (card.bubbleId || card.id))
    if (!bubbleId || !this.isCloudCard(card) || !wx.cloud || !wx.cloud.callFunction) {
      return
    }

    wx.cloud.callFunction({
      name: "bubble_view_touch",
      data: {
        bubbleId,
      },
    }).catch((err) => {
      console.warn("[Bubble] touch view count failed", err)
    })
  },

  fetchCloudCards() {
    if (!wx.cloud || !wx.cloud.database) {
      return Promise.resolve([])
    }

    const db = wx.cloud.database()
    return db
      .collection(BUBBLE_COLLECTION)
      .where({ status: "active" })
      .orderBy("createdAt", "desc")
      .limit(80)
      .get()
      .then((res) => {
        const list = res && Array.isArray(res.data) ? res.data : []
        return list.map((item, index) => {
          const bubbleId = this.normalizeDocId(item)
          return Object.assign({}, item, {
            id: bubbleId,
            bubbleId: bubbleId,
            cardColor: String(
              item.colorKey ||
                item.color_key ||
                item.cardColor ||
                item.card_color ||
                item.noteColor ||
                item.note_color ||
                PIN_COLORS[index % PIN_COLORS.length]
            ),
            pinColor: String(
              item.pinColor ||
                item.pin_color ||
                item.pinColour ||
                item.pin_colour ||
                ""
            ),
            source: "cloud",
          })
        })
      })
      .catch((err) => {
        console.warn("[Bubble] fetch cloud cards failed", err)
        return []
      })
  },

  filterCardsByScope(cards, scope, followingPublisherMap = {}) {
    const identity = this.getCurrentPublisherIdentity()
    const identityIds = scope === "mine" ? this.getCurrentPublisherIdentityIds() : []
    const identityIdMap = {}
    identityIds.forEach((id) => {
      identityIdMap[id] = true
    })
    const selectedCategory = this.normalizeBubbleTab(this.data.selectedCategory)

    return cards.filter((card) => {
      if (scope === "mine") {
        if (!identity.id) return false
        const publisherId = this.normalizeText(card.publisherId || card.publisher_id)
        if (!identityIdMap[publisherId]) return false
      }

      if (selectedCategory === "following") {
        const publisherIds = [
          this.getCardPublisherFcId(card),
          this.getCardPublisherId(card),
          this.getCardPublisherStoreId(card),
          this.getCardPublisherMerchantId(card),
          this.getCardPublisherEntityId(card),
        ].map((value) => this.normalizeText(value)).filter(Boolean)
        return publisherIds.some((id) => followingPublisherMap[id])
      }

      if (!this.isCardInSelectedCategory(card, selectedCategory)) return false
      return true
    })
  },

  loadFollowingPublisherMap() {
    const map = {}
    return subjectFollowService.listFollowing()
      .then((result) => {
        const subjects = result && Array.isArray(result.followingSubjects) ? result.followingSubjects : []
        subjects.forEach((subject) => {
          const id = this.normalizeText(subject && subject.subjectId)
          if (id) map[id] = true
        })
        return map
      })
      .catch((error) => {
        console.warn("[Bubble] load following publishers failed", error)
        return map
      })
  },

  isCardInSelectedCategory(card, selectedCategory) {
    const tab = this.normalizeBubbleTab(selectedCategory)
    const category = this.getCardCategory(card || {})
    const type = this.normalizeText(card && card.type)
    const bubbleType = this.normalizeText(card && (card.bubbleType || card.bubble_type))

    if (tab === "opportunity") {
      return category === "need" || category === "cooperation" || type === "need" || type === "cooperation"
    }

    if (tab === "discover") {
      return category === "result" || type === "result"
    }

    return (
      category === "idea" ||
      type === "sticker" ||
      bubbleType === "sticker" ||
      (!category && !type && !bubbleType)
    )
  },

  fetchBlessedBubbleIdMap(cards) {
    if (!wx.cloud || !wx.cloud.database) {
      return Promise.resolve({})
    }

    const db = wx.cloud.database()
    if (!this.blessLogCollectionReady) {
      return this.ensureBlessLogCollection(db, true).then((ready) => {
        if (!ready) return {}
        return this.fetchBlessedBubbleIdMap(cards)
      })
    }

    const identity = this.getCurrentBlessIdentity()
    if (!identity.id) return Promise.resolve({})

    const ids = cards.map((card) => card.bubbleId || card.id).filter(Boolean)
    if (!ids.length) return Promise.resolve({})

    const idBatches = []
    for (let index = 0; index < ids.length; index += 20) {
      idBatches.push(ids.slice(index, index + 20))
    }

    return Promise.all(idBatches.map((batchIds) => db
      .collection(BLESS_LOG_COLLECTION)
      .where({
        bubbleId: db.command.in(batchIds),
        blesserFcId: identity.id,
      })
      .get()))
      .then((results) => {
        const map = {}
        results.forEach((res) => {
          const logs = res && Array.isArray(res.data) ? res.data : []
          logs.forEach((log) => {
            if (log && log.bubbleId) map[log.bubbleId] = true
          })
        })
        return map
      })
      .catch((err) => {
        if (this.isBlessLogCollectionMissing(err)) {
          return this.ensureBlessLogCollection(db, true).then((ready) => {
            if (!ready) return {}
            return this.fetchBlessedBubbleIdMap(cards)
          })
        }
        console.warn("[Bubble] fetch bless logs failed", err)
        return {}
      })
  },

  isBlessLogCollectionMissing(error) {
    if (!error) return false
    const message = String(error.errMsg || error.message || error)
    return error.errCode === -502005 || /collection.*not.*exist|collection.*not found|集合.*不存在/i.test(message)
  },

  isDuplicateBlessLog(error) {
    if (!error) return false
    const message = String(error.errMsg || error.message || error)
    return /duplicate|already exists|already exist|document.*exist|E11000/i.test(message)
  },

  ensureBlessLogCollection(db, forceCreate = false) {
    if (this.blessLogCollectionReady && !forceCreate) return Promise.resolve(true)
    if (!db || typeof db.createCollection !== "function") return Promise.resolve(false)

    return db.createCollection(BLESS_LOG_COLLECTION)
      .then(() => {
        this.blessLogCollectionReady = true
        return true
      })
      .catch((error) => {
        if (this.isDuplicateBlessLog(error)) {
          this.blessLogCollectionReady = true
          return true
        }
        console.warn("[Bubble] ensure bless log collection failed", error)
        this.blessLogCollectionReady = false
        return false
      })
  },

  decorateCard(card, index, blessedMap) {
    const bubbleId = card.bubbleId || card.id || ""
    const displayContent = this.getCardDisplayContent(card)
    const powerCount = this.getCardPowerCount(card)
    const isNew = !!(this.data.createdId && bubbleId === this.data.createdId)
    const cardColor = this.normalizeText(
      card.colorKey ||
        card.color_key ||
        card.cardColor ||
        card.card_color ||
        card.noteColor ||
        card.note_color
    ) || PIN_COLORS[index % PIN_COLORS.length]
    const pinTheme = this.getCardPinTheme(card, index)
    const sourceDisplayLines = this.normalizeDisplayLines(card.displayLines || card.display_lines)
    const homeLineScale = this.getHomeDisplayLineScale(sourceDisplayLines)
    const category = this.getCardCategory(card)
    const isContentCard = this.isContentCard(card)
    const coverImage = this.getContentCardCover(card)
    return Object.assign({}, card, {
      id: bubbleId,
      bubbleId: bubbleId,
      indexMod: Number(card.indexMod || index % 6),
      displayContent: displayContent,
      displayLines: this.buildScaledDisplayLines(sourceDisplayLines, homeLineScale),
      focusDisplayLines: this.buildScaledDisplayLines(sourceDisplayLines, 1),
      noteClass: isNew ? "pool-note--new" : "",
      cardColor: cardColor,
      textColor: card.textColor || card.text_color || this.getNoteTextColor(cardColor),
      pinColor: pinTheme.color,
      pinShadowColor: pinTheme.shadow,
      publisherNickname: this.getCardPublisherNickname(card),
      publisherId: this.getCardPublisherId(card),
      publisherIdType: this.getCardPublisherIdType(card),
      publisherFcId: this.getCardPublisherFcId(card),
      publisherStoreId: this.getCardPublisherStoreId(card),
      publisherMerchantId: this.getCardPublisherMerchantId(card),
      publisherEntityId: this.getCardPublisherEntityId(card),
      category: category,
      isStickerCard: !isContentCard,
      isContentCard: isContentCard,
      contentCardTypeLabel: CONTENT_CARD_LABELS[category] || "内容",
      contentCardTitle: this.getContentCardTitle(card),
      coverImage: coverImage,
      hasCoverImage: !!coverImage,
      contentCardPlaceholder: CONTENT_CARD_LABELS[category] || "内容",
      contentCardRows: this.getContentCardFieldRows(card, category),
      powerText: this.getCardPowerText(card),
      powerCount: powerCount,
      powerCountText: String(powerCount),
      hasPowered: !!(blessedMap && blessedMap[bubbleId]),
      isNew: isNew,
    })
  },

  refreshCards(scope) {
    const selectedScope = scope || this.data.selectedScope || "all"
    const loadToken = this.cardsLoadToken + 1
    this.cardsLoadToken = loadToken
    this.scheduleLoadingVisible()
    this.setData({
      isLoadingCards: true,
      loadingVisible: false,
      hasLoadedCards: false,
      categoryNavHidden: false,
      errorText: "",
    })

    const followingTask = this.normalizeBubbleTab(this.data.selectedCategory) === "following"
      ? this.loadFollowingPublisherMap()
      : Promise.resolve({})

    return Promise.all([this.fetchCloudCards(), followingTask])
      .then(([cards, followingPublisherMap]) => {
        this.allBubbleCards = cards
        const filteredCards = this.data.isSearchMode
          ? this.getBubbleSearchMatches(cards, this.data.searchKeyword)
          : this.filterCardsByScope(cards, selectedScope, followingPublisherMap)
        const visibleCards = filteredCards.map((card, index) => this.decorateCard(Object.assign({}, card, {
          indexMod: index % 6,
        }), index, {}))
        if (loadToken !== this.cardsLoadToken) return null

        this.clearLoadingTimer()
        this.setData({
          visibleCards,
          isLoadingCards: false,
          loadingVisible: false,
          hasLoadedCards: true,
          selectedScope: selectedScope,
          emptyTitle: this.data.selectedCategory === "following" ? "还没有关注动态" : "还没有内容",
          emptyDesc:
            this.data.selectedCategory === "following"
              ? "关注个人或企业后，他们发布的新内容会显示在这里。"
              : selectedScope === "mine"
              ? "点击右下角加号，发布贴纸、需求、成果或合作机会。"
              : "成为第一个让一人公司被看见的人。",
          errorText: "",
          searchResultsCount: this.data.isSearchMode ? visibleCards.length : 0,
        })

        return this.fetchBlessedBubbleIdMap(filteredCards).then((blessedMap) => {
          if (loadToken !== this.cardsLoadToken) return
          this.blessedBubbleIdMap = blessedMap
          const hydratedCards = filteredCards.map((card, index) => this.decorateCard(Object.assign({}, card, {
            indexMod: index % 6,
          }), index, blessedMap))
          this.setData({ visibleCards: hydratedCards })
        })
      })
      .catch((err) => {
        if (loadToken !== this.cardsLoadToken) return
        console.warn("[Bubble] refresh cards failed", err)
        this.clearLoadingTimer()
        this.setData({
          visibleCards: [],
          isLoadingCards: false,
          loadingVisible: false,
          hasLoadedCards: true,
          errorText: "内容暂时没有加载成功，稍后再试一次。",
        })
      })
  },

  retryLoad() {
    triggerLightHaptic()
    this.refreshCards(this.data.selectedScope)
  },

  async refreshByPullDown() {
    if (this.data.bubbleRefreshing) return

    this.setData({ bubbleRefreshing: true })
    try {
      await Promise.all([
        this.refreshCards(this.data.selectedScope),
        userStateService.refreshUserState().catch(() => {}),
      ])
    } finally {
      this.setData({ bubbleRefreshing: false })
      if (wx && typeof wx.stopPullDownRefresh === "function") {
        wx.stopPullDownRefresh()
      }
    }
  },

  handleBubbleRefresherRefresh() {
    this.refreshByPullDown()
  },

  goPublish() {
    this.openPublishPanel()
  },

  openPublishPanel() {
    triggerLightHaptic()
    if (!this.getCurrentPublisherIdentity().id) {
      this.showIdentityGuide()
      return
    }

    this.setBubbleTabBarHidden(true)
    this.setData({ publishPanelVisible: true }, () => {
      this.setBubbleTabBarHidden(true)
    })
  },

  closePublishPanel() {
    this.setBubbleTabBarHidden(false)
    this.setData({ publishPanelVisible: false })
  },

  choosePublishType(event) {
    const selectedType = this.normalizeText(event.currentTarget.dataset.type) || "idea"
    const validType = PUBLISH_TYPE_OPTIONS.some((item) => item.routeType === selectedType)
      ? selectedType
      : "idea"

    triggerLightHaptic()
    this.closePublishPanel()
    wx.navigateTo({
      url: `/pkgBubble/pages/bubble_publish/bubble_publish?type=${encodeURIComponent(validType)}`,
    })
  },

  openBubble(event) {
    const index = Number(event.currentTarget.dataset.index || 0)
    const card = this.data.visibleCards[index]
    if (!card) return
    triggerLightHaptic()
    this.setBubbleTabBarHidden(true)
    this.setData({
      selectedCard: card,
      activeWishIndex: index,
    }, () => {
      this.setBubbleTabBarHidden(true)
    })
    this.touchBubbleViewCount(card)
  },

  openWishViewerAt(index) {
    const card = this.data.visibleCards[index]
    if (!card) return
    this.setBubbleTabBarHidden(true)
    this.setData({
      selectedCard: card,
      activeWishIndex: index,
    }, () => {
      this.setBubbleTabBarHidden(true)
    })
    this.touchBubbleViewCount(card)
  },

  closeBubble() {
    this.setBubbleTabBarHidden(false)
    this.setData({
      selectedCard: null,
    })
  },

  handleWishViewerChange(event) {
    const current = event.detail.current || 0
    const card = this.data.visibleCards[current]
    if (!card) return
    this.setData({
      activeWishIndex: current,
      selectedCard: card,
    })
    this.touchBubbleViewCount(card)
  },

  handleRandomDrift() {
    const cards = this.data.visibleCards || []
    if (!cards.length) {
      wx.showToast({
        title: "暂时还没有内容",
        icon: "none",
      })
      return
    }
    triggerLightHaptic()
    const randomIndex = Math.floor(Math.random() * cards.length)
    this.openWishViewerAt(randomIndex)
  },

  stopTap() {},

  openNoteForm() {
    const card = this.data.selectedCard
    if (!card) return

    const currentIdentity = this.getCurrentPublisherIdentity()
    if (!currentIdentity.id) {
      this.showIdentityGuide()
      return
    }

    const publisherId = this.getCardPublisherFcId(card)
    const currentIdentityIds = this.getCurrentPublisherIdentityIds()
    if (publisherId && currentIdentityIds.indexOf(publisherId) >= 0) {
      wx.showToast({
        title: "不能给自己的内容发小纸条",
        icon: "none",
      })
      return
    }

    triggerLightHaptic()
    this.setData({
      noteFormVisible: true,
      noteMessage: "",
    })
  },

  closeNoteForm() {
    if (this.data.noteSubmitting) return
    this.setData({
      noteFormVisible: false,
      noteMessage: "",
    })
  },

  handleNoteMessageInput(event) {
    this.setData({
      noteMessage: String(event.detail.value || "").slice(0, 80),
    })
  },

  submitBubbleNote() {
    if (this.data.noteSubmitting) return

    const card = this.data.selectedCard
    const bubbleId = this.normalizeText(card && (card.bubbleId || card.id))
    const message = this.normalizeText(this.data.noteMessage)

    if (!bubbleId) return
    if (!message) {
      wx.showToast({ title: "先写一句想说的话", icon: "none" })
      return
    }

    this.setData({ noteSubmitting: true })
    bubbleNoteService.sendBubbleNote({
      bubbleId,
      message,
    }).then(() => {
      triggerLightHaptic()
      this.setData({
        noteFormVisible: false,
        noteMessage: "",
      })
      wx.showToast({
        title: "小纸条已递出",
        icon: "success",
      })
    }).catch((error) => {
      console.warn("[Bubble] send note failed", error)
      wx.showToast({
        title: error.message || "小纸条没有送达",
        icon: "none",
      })
    }).finally(() => {
      this.setData({ noteSubmitting: false })
    })
  },

  openPublisherProfile(event) {
    const dataset = event.currentTarget.dataset || {}
    const publisherId = this.normalizeText(dataset.publisherId)
    const publisherIdType = this.normalizeText(dataset.publisherIdType || dataset.publisherType)
    const publisherFcId = this.normalizeText(dataset.fcId || dataset.publisherFcId || dataset.targetFcId)
    const selectedCard = this.data.selectedCard || {}
    const publisherNickname = this.normalizeText(
      dataset.publisherNickname ||
        selectedCard.publisherNickname ||
        selectedCard.publisherName ||
        selectedCard.nickname
    )
    const storeId = this.normalizeText(dataset.publisherStoreId || dataset.storeId)
    const merchantId = this.normalizeText(dataset.publisherMerchantId || dataset.merchantId)
    const entityId = this.normalizeText(dataset.publisherEntityId || dataset.entityId || dataset.entId)
    const isEnterprise = this.isEnterprisePublisherIdentity({
      publisherId,
      publisherIdType,
      storeId,
      merchantId,
      entityId,
    })

    if (isEnterprise) {
      const targetStoreId = storeId || merchantId || publisherId || entityId
      if (!targetStoreId) {
        wx.showToast({
          title: "店铺主页暂未开放",
          icon: "none",
        })
        return
      }
      triggerLightHaptic()
      wx.navigateTo({
        url: `/pkgBase/pages/merchant_profile/merchant_profile?public=1&storeId=${encodeURIComponent(targetStoreId)}`,
        fail: () => {
          wx.showToast({
            title: "店铺主页暂未开放",
            icon: "none",
          })
        },
      })
      return
    }

    if (!publisherFcId && !publisherId) {
      wx.showToast({
        title: "还没有公开身份",
        icon: "none",
      })
      return
    }

    const query = []
    if (publisherFcId) {
      query.push(`targetFcId=${encodeURIComponent(publisherFcId)}`)
    }
    if (publisherId) {
      query.push(`targetPublisherId=${encodeURIComponent(publisherId)}`)
    }
    if (publisherIdType) {
      query.push(`targetPublisherIdType=${encodeURIComponent(publisherIdType)}`)
    }
    if (publisherNickname) {
      query.push(`targetNickname=${encodeURIComponent(publisherNickname)}`)
    }

    triggerLightHaptic()
    wx.navigateTo({
      url: `/pkg/base/hunter_center/hunter_center?${query.join("&")}`,
      fail: () => {
        wx.showToast({
          title: "资料页暂未开放",
          icon: "none",
        })
      },
    })
  },

  updatePowerLocally(bubbleId, nextCount) {
    const visibleCards = (this.data.visibleCards || []).map((card) => {
      if (card.bubbleId !== bubbleId && card.id !== bubbleId) return card
      return Object.assign({}, card, {
        powerCount: nextCount,
        powerCountText: String(nextCount),
        hasPowered: true,
      })
    })

    let selectedCard = this.data.selectedCard
    if (selectedCard && (selectedCard.bubbleId === bubbleId || selectedCard.id === bubbleId)) {
      selectedCard = Object.assign({}, selectedCard, {
        powerCount: nextCount,
        powerCountText: String(nextCount),
        hasPowered: true,
      })
    }

    this.setData({ visibleCards, selectedCard })
  },

  injectPower() {
    if (this.blessSubmitting) return
    const card = this.data.selectedCard
    if (!card) return

    if (card.hasPowered) {
      wx.showToast({
        title: "已经为 TA 加油啦",
        icon: "none",
      })
      return
    }

    const bubbleId = card.bubbleId || card.id
    if (!bubbleId || !this.isCloudCard(card)) {
      wx.showToast({
        title: "这条内容暂时不能加油",
        icon: "none",
      })
      return
    }

    this.blessSubmitting = true
    this.ensureCurrentPublisherIdentity()
      .then((currentIdentity) => {
        const identity = this.getCurrentBlessIdentity()
        return wx.cloud.callFunction({
          name: "bubble_bless_service",
          data: {
            action: "bless",
            bubbleId,
            blesserId: currentIdentity.id,
            blesserIdType: currentIdentity.type,
            blesserFcId: identity.fcId || currentIdentity.id,
            blesserNickname: identity.nickname,
          },
        })
      })
      .then((res) => {
        const result = res && res.result ? res.result : {}
        if (!result.ok) {
          if (result.code === "ALREADY_BLESSED") {
            throw new Error("already_blessed")
          }
          throw new Error(result.message || "bless_log_unavailable")
        }
        triggerLightHaptic()
        const serverCount = Number(result.powerCount)
        const nextCount = Number.isFinite(serverCount) ? serverCount : this.getCardPowerCount(card) + 1
        this.updatePowerLocally(bubbleId, nextCount)
        wx.showToast({
          title: "已为 TA 加油",
          icon: "success",
        })
      })
      .catch((err) => {
        if (err && (err.message === "missing_user_identity" || err.message === "missing_fc_identity")) return
        if (err && err.message === "already_blessed") {
          this.updatePowerLocally(bubbleId, this.getCardPowerCount(card))
          wx.showToast({
            title: "已经为 TA 加油啦",
            icon: "none",
          })
          return
        }
        if (err && (err.message === "bless_log_unavailable" || this.isBlessLogCollectionMissing(err))) {
          this.blessLogCollectionReady = false
          wx.showToast({
            title: "加油记录暂不可用",
            icon: "none",
          })
          return
        }
        console.warn("[Bubble] inject power failed", err)
        wx.showToast({
          title: "加油没有送达，再试一次",
          icon: "none",
        })
      })
      .finally(() => {
        this.blessSubmitting = false
      })
  },
})
