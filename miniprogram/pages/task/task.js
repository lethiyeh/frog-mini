const {
  buildTaskHomeCards,
  setTaskUserState,
  getVisibleTaskHomeCards
} = require("../../services/task/task-service")
const userStateService = require("../../shared/services/user-state-service")
const informationCenterService = require("../../shared/services/information-center-service")

const {
  routeTaskHomeItem
} = require("../../services/task/task-router")

const {
  getTaskModules
} = require("../../services/task/task-registry")

const {
  getSafeString,
  syncUserCardsToCloud,
  loadCloudCardState,
  applyCloudTemplatesToTaskCards,
  buildCollectionSectionsWithCloudMaps
} = require("../../services/task/task-cloud-service")

const {
  getTaskCardConfig,
  getTaskCardKey,
  getTaskCardKeyFromCard
} = require("../../services/task/task-card-service")

const {
  buildTaskItemModalData,
  buildCollectionCardModalData
} = require("../../services/task/task-modal-service")

const {
  buildCollectionTaskEntries,
  buildLocalCollectionSections
} = require("../../services/task/task-collection-service")

const {
  safeRun
} = require("../../services/task/task-utils-service")

const {
  getTaskModalBoardStyle
} = require("../../services/task/task-layout-service")

const newbieModule = require("../../services/task/runtime/newbie/index")

const db = wx.cloud.database()
const COLLECTION_MODULE_KEYS = ["mainline", "role"]
const TASK_BOOTSTRAP_COOLDOWN = 15 * 1000
const TASK_ROLE_REFRESH_COOLDOWN = 60 * 1000
const TASK_TEMPLATE_STATE_COOLDOWN = 2 * 60 * 1000
const TASK_COLLECTION_STATE_COOLDOWN = 2 * 60 * 1000
const TASK_USER_CARD_SYNC_COOLDOWN = 2 * 60 * 1000
const TASK_TAB_HINT_DISABLED_PREFIX = "task_tab_hint_disabled_"
const NEWBIE_TASK_STATE_DIRTY_KEY = "fc_newbie_task_state_dirty"
const TASK_HALL_TABS = [
  { key: "newbie", text: "新手任务", icon: "+", tone: "purple" },
  { key: "mainline", text: "主线任务", icon: "✓", tone: "green" },
  { key: "limited", text: "限时任务", icon: "!", tone: "green" },
  { key: "role", text: "角色任务", icon: "◇", tone: "orange" },
  { key: "daily", text: "日常任务", icon: "·", tone: "green" },
  { key: "cooperation", text: "合作任务", icon: "↔", tone: "blue" },
  { key: "honor", text: "成就馆", icon: "★", tone: "purple" }
]
const TASK_BANNERS = [
  {
    key: "opc",
    tone: "pink",
    title: "一人公司挑战赛",
    desc: "写下你的挑战宣言，把行动放到台前。",
    mark: "OPC",
    image: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/illustrations/task/opc-challenge-poster-01.png",
    tab: "mainline"
  },
  {
    key: "opc-02",
    tone: "green",
    title: "一人公司挑战赛",
    desc: "写下你的挑战宣言，把行动放到台前。",
    mark: "OPC",
    image: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/illustrations/task/opc-challenge-poster-02.png",
    tab: "mainline"
  },
  {
    key: "opc-03",
    tone: "blue",
    title: "一人公司挑战赛",
    desc: "写下你的挑战宣言，把行动放到台前。",
    mark: "OPC",
    image: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/illustrations/task/opc-challenge-poster-03.png",
    tab: "mainline"
  },
  {
    key: "opc-04",
    tone: "purple",
    title: "一人公司挑战赛",
    desc: "写下你的挑战宣言，把行动放到台前。",
    mark: "OPC",
    image: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/illustrations/task/opc-challenge-poster-04.png",
    tab: "mainline"
  },
  {
    key: "opc-05",
    tone: "pink",
    title: "一人公司挑战赛",
    desc: "Frog Mini × MAI星球",
    mark: "OPC",
    image: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/illustrations/task/opc-challenge-poster-05.png",
    tab: "mainline"
  },
  {
    key: "opc-06",
    tone: "blue",
    title: "一人公司挑战赛",
    desc: "为我们的信念一跃。",
    mark: "OPC",
    image: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/illustrations/task/opc-challenge-poster-06.png",
    tab: "mainline"
  }
]

function buildInitialTaskBanners() {
  return TASK_BANNERS.map(item => ({
    ...item,
    cloudImage: item.image,
    image: "",
    imageLoadFailed: false
  }))
}

const TASK_NPC_CARD_MAP = {
  newbie: {
    avatar: "/images/npc/edison.png",
    name: "Edison",
    whisperLabel: "Edison 的悄悄话",
    moduleLabel: "新手任务说明",
    tag: "任务说明",
    title: "先清清这张卡，再开始行动",
    desc: "这里会带你认识平台，并完成必要的第一步。"
  },
  mainline: {
    avatar: "/images/npc/charlie.png",
    name: "Charles",
    whisperLabel: "Charles 的悄悄话",
    moduleLabel: "主线任务说明",
    tag: "任务说明",
    title: "真正的路线，从这里展开",
    desc: "完成主线任务，逐步解锁猎人、会员店和更深的玩法。"
  },
  limited: {
    avatar: "/images/npc/badman.png",
    name: "BadMan",
    whisperLabel: "BadMan 的悄悄话",
    moduleLabel: "限时任务说明",
    tag: "任务说明",
    title: "限时出现的任务，要抓紧完成",
    desc: "这里会放限时奖励和短期挑战，错过后可能就会退场。"
  },
  role: {
    avatar: "/images/npc/edison.png",
    name: "Edison",
    whisperLabel: "Edison 的悄悄话",
    moduleLabel: "角色任务说明",
    tag: "任务说明",
    title: "不同身份，有不同能力",
    desc: "这里会教你怎样使用用户、猎人、商户的专属功能。"
  },
  daily: {
    avatar: "/images/npc/kedou.png",
    name: "嗑豆",
    whisperLabel: "嗑豆的悄悄话",
    moduleLabel: "日常任务说明",
    tag: "任务说明",
    title: "每天来逛一圈，也会有小收获",
    desc: "发现宝藏、看看新店，完成一点轻任务。"
  },
  cooperation: {
    avatar: "/images/npc/guaxixi.png",
    name: "Guaxixi",
    whisperLabel: "Guaxixi 的悄悄话",
    moduleLabel: "合作任务说明",
    tag: "任务说明",
    title: "这里不是广告区",
    desc: "合作任务由平台和会员店一起设计，完成后可能获得特别奖励。"
  },
  honor: {
    avatar: "/images/npc/badman.png",
    name: "BadMan",
    whisperLabel: "BadMan 的悄悄话",
    moduleLabel: "成就馆说明",
    tag: "任务说明",
    title: "你点亮过的东西，会留在这里",
    desc: "完成任务后，荣誉卡和成就会慢慢出现。"
  }
}
const TASK_EMPTY_TEXT_MAP = {
  limited: {
    title: "还没有新的任务。",
    desc: ""
  },
  daily: {
    title: "还没有新的任务。",
    desc: ""
  },
  cooperation: {
    title: "还没有新的任务。",
    desc: ""
  },
  honor: {
    title: "还没有新的任务。",
    desc: ""
  }
}

function getTaskTabs({
  allTaskCards = [],
  newbieTaskItems = []
} = {}) {
  const safeTaskCards = Array.isArray(allTaskCards) ? allTaskCards : []
  const safeNewbieItems = Array.isArray(newbieTaskItems) ? newbieTaskItems : []

  return TASK_HALL_TABS.map(tab => {
    const key = String(tab.key || "")
    const badgeCount = key === "newbie"
      ? safeNewbieItems.filter(item => item && !item.isViewed).length
      : safeTaskCards.filter(item => item && item.tab === key).length

    return {
      ...tab,
      badgeCount,
      badgeText: badgeCount > 99 ? "99+" : String(badgeCount || "")
    }
  })
}

function getTaskNpcCard(tabKey) {
  const safeKey = String(tabKey || "newbie").trim()
  const card = TASK_NPC_CARD_MAP[safeKey] || TASK_NPC_CARD_MAP.newbie
  return {
    key: safeKey,
    ...card
  }
}

function getTaskEmptyText(tabKey) {
  const safeKey = String(tabKey || "").trim()
  return TASK_EMPTY_TEXT_MAP[safeKey] || {
    title: "还没有新的任务。",
    desc: ""
  }
}

function normalizeGuideSections(sections) {
  if (!Array.isArray(sections)) {
    return []
  }

  return sections
    .map(section => {
      const title = String((section && section.title) || "").trim()
      const layout = String((section && section.layout) || "").trim()
      const items = Array.isArray(section && section.items)
        ? section.items
            .map(item => String(item || "").trim())
            .filter(Boolean)
        : []

      if (!title || !items.length) {
        return null
      }

      return {
        title,
        layout,
        items
      }
    })
    .filter(Boolean)
}

Page({
  data: {
    taskNavHeaderStyle: "height: 88px;",
    taskMessageCapsuleStyle: "top: 44px; left: 8px; width: 53px; height: 32px;",
    hasInformationSignal: false,
    currentTaskTab: "newbie",
    taskBanners: buildInitialTaskBanners(),
    currentTaskBannerIndex: 0,
    taskTabs: getTaskTabs(),
    currentTaskNpcCard: getTaskNpcCard("newbie"),
    taskTabHintVisible: false,
    taskTabHintCard: getTaskNpcCard("newbie"),
    currentTaskEmptyText: getTaskEmptyText("newbie"),
    allTaskCards: [],
    visibleTaskCards: [],
    newbieTaskItems: [],

    newbieGuideVisible: false,
    newbieGuideKey: "",
    newbieGuideVariant: "simple",
    newbieGuideTaskTitle: "",
    newbieGuideTone: "blue",
    newbieGuideRewardText: "",
    newbieGuideHeroSubtitle: "",
    newbieGuideMark: "FROG COMM",
    newbieGuideNameText: "Edison",
    newbieGuideSuffixText: "的邀请",
    newbieGuideTitleText: "",
    newbieGuideLines: [],
    newbieGuideSections: [],
    newbieGuideImageSrc: "/images/npc/edison.png",
    newbieGuidePrimaryText: "我明白了",
    newbieGuideRouteType: "",
    newbieGuideUrl: "",
    newbieGuideRewarded: false,

    taskPageReady: true,
    collectionSections: [],
    cardModalVisible: false,
    cardModalMode: "pending",
    modalBoardStyle: "",
    currentModalCard: {
      title: "",
      seriesLabel: "",
      imagePath: "",
      displayText: "",
      actionText: "",
      routeType: "",
      url: "",
      moduleKey: "",
      cardKey: ""
    }
  },

  cardCloudSyncing: false,
  bootstrapPromise: null,
  roleRefreshPromise: null,
  cloudTemplatePromise: null,
  cloudCollectionPromise: null,
  lastBootstrapAt: 0,
  lastRoleRefreshAt: 0,
  lastTemplateStateAt: 0,
  lastCollectionStateAt: 0,
  lastUserCardSyncAt: 0,
  cloudTemplateReady: false,
  cloudCollectionReady: false,
  taskTabPressTimer: null,
  taskTabPressKey: "",
  taskTabPressTriggered: false,
  taskTabSuppressNextTap: false,
  taskBannerImagesLoading: false,
  newbiePreviewMode: false,
  newbiePreviewResetting: false,
  newbieState: {
    viewedKeys: [],
    rewardedKeys: []
  },

  onLoad(options = {}) {
    this.templateMap = Object.create(null)
    this.userCardMap = Object.create(null)
    this.initTaskNavigationLayout()
    this.loadTaskBannerImages()
    this.syncCustomTabBar()
    this.updateTaskModalLayout()

    if (this.shouldResetNewbieForPreview(options)) {
      this.newbiePreviewMode = true
      this.resetNewbieTasksForPreview()
      return
    }

    this.bootstrapTaskPage({
      force: true
    })
  },

  initTaskNavigationLayout() {
    let statusBarHeight = 24
    let menuTop = 30
    let menuHeight = 32
    let menuRightGap = 8
    let navHeight = 70

    try {
      const systemInfo = wx.getSystemInfoSync ? wx.getSystemInfoSync() : {}
      const windowWidth = Number(systemInfo.windowWidth || 375)
      statusBarHeight = Number(systemInfo.statusBarHeight || statusBarHeight)

      if (wx.getMenuButtonBoundingClientRect) {
        const menuRect = wx.getMenuButtonBoundingClientRect()
        if (menuRect && menuRect.top && menuRect.height) {
          menuTop = Number(menuRect.top)
          menuHeight = Number(menuRect.height)
          menuRightGap = Math.max(8, windowWidth - Number(menuRect.right || windowWidth - 8))
          navHeight = Number(menuRect.bottom) + 8
        } else {
          menuTop = statusBarHeight + 6
          navHeight = menuTop + menuHeight + 8
        }
      }
    } catch (error) {
      menuTop = statusBarHeight + 6
      navHeight = menuTop + menuHeight + 8
    }

    const capsuleWidth = Math.round(menuHeight * 1.65)
    this.setData({
      taskNavHeaderStyle: `height: ${navHeight}px;`,
      taskMessageCapsuleStyle: `top: ${menuTop}px; left: ${menuRightGap}px; width: ${capsuleWidth}px; height: ${menuHeight}px;`
    })
  },

  onShow() {
    this.refreshInformationSignal()
    if (this.newbiePreviewResetting) return

    if (!this.templateMap) {
      this.templateMap = Object.create(null)
    }
    if (!this.userCardMap) {
      this.userCardMap = Object.create(null)
    }

    this.syncCustomTabBar()
    this.loadTaskBannerImages()
    this.updateTaskModalLayout()

    const shouldForceBootstrap = wx.getStorageSync(NEWBIE_TASK_STATE_DIRTY_KEY) === true
    if (shouldForceBootstrap) {
      wx.removeStorageSync(NEWBIE_TASK_STATE_DIRTY_KEY)
    }

    this.bootstrapTaskPage({
      force: shouldForceBootstrap
    })
  },

  openInformationCenter() {
    informationCenterService.openCenter()
  },

  async refreshInformationSignal() {
    const snapshot = await informationCenterService.loadSnapshot()
    this.setData({ hasInformationSignal: !!snapshot.hasSignal })
  },

  onResize() {
    this.initTaskNavigationLayout()
    this.updateTaskModalLayout()
  },

  onHide() {
    this.clearTaskTabPressTimer()
    this.setData({
      taskTabHintVisible: false
    })
  },

  onUnload() {
    this.clearTaskTabPressTimer()
  },

  downloadTaskBannerImage(fileID) {
    return new Promise(resolve => {
      wx.cloud.downloadFile({
        fileID,
        success: (res) => {
          resolve({
            ok: true,
            tempFilePath: String((res && res.tempFilePath) || "").trim()
          })
        },
        fail: (err) => {
          console.error("任务轮播图下载失败：", fileID, err)
          resolve({
            ok: false,
            tempFilePath: ""
          })
        }
      })
    })
  },

  updateTaskBannerImage(index, result = {}) {
    const tempFilePath = String(result.tempFilePath || "").trim()
    this.setData({
      [`taskBanners[${index}].image`]: tempFilePath,
      [`taskBanners[${index}].imageLoadFailed`]: !tempFilePath
    })
  },

  async loadTaskBannerImages() {
    if (this.taskBannerImagesLoading) return

    const banners = Array.isArray(this.data.taskBanners) ? this.data.taskBanners : []
    const targets = banners
      .map((banner, index) => ({
        index,
        fileID: String((banner && banner.cloudImage) || "").trim(),
        image: String((banner && banner.image) || "").trim(),
        imageLoadFailed: !!(banner && banner.imageLoadFailed)
      }))
      .filter(item => item.fileID && !item.image && !item.imageLoadFailed)

    if (!targets.length || !wx.cloud || typeof wx.cloud.downloadFile !== "function") return

    this.taskBannerImagesLoading = true

    try {
      const [firstTarget, ...remainingTargets] = targets
      const firstResult = await this.downloadTaskBannerImage(firstTarget.fileID)
      this.updateTaskBannerImage(firstTarget.index, firstResult)

      await Promise.all(
        remainingTargets.map(async item => {
          const result = await this.downloadTaskBannerImage(item.fileID)
          this.updateTaskBannerImage(item.index, result)
        })
      )
    } finally {
      this.taskBannerImagesLoading = false
    }
  },

  isForceVisitorMode() {
    const value = wx.getStorageSync("fc_force_visitor_mode")
    return value === true || value === "true" || value === 1 || value === "1"
  },

  getStoredFcId() {
    return getSafeString(wx.getStorageSync("fc_id"))
  },

  getIdentity() {
    if (this.isForceVisitorMode()) {
      return {
        fcId: "",
        openid: "",
        isVisitor: true,
        forceVisitorMode: true
      }
    }

    const fcId = this.getStoredFcId()
    if (!fcId) {
      return {
        fcId: "",
        openid: "",
        isVisitor: true,
        forceVisitorMode: false
      }
    }

    const localOpenid =
      getSafeString(wx.getStorageSync("openid")) ||
      getSafeString(wx.getStorageSync("fc_openid"))

    let appOpenid = ""
    try {
      const app = typeof getApp === "function" ? getApp() : null
      appOpenid =
        app &&
        app.globalData &&
        app.globalData.openid
          ? getSafeString(app.globalData.openid)
          : ""
    } catch (error) {
      appOpenid = ""
    }

    return {
      fcId,
      openid: localOpenid || appOpenid,
      isVisitor: false,
      forceVisitorMode: false
    }
  },

  enterExistingFcId() {
    userStateService.clearForceVisitorMode()
    userStateService
      .refreshUserState()
      .then(() => {
        wx.showToast({
          title: "已进入我的 FC-ID",
          icon: "none"
        })
        this.bootstrapTaskPage({
          force: true
        })
      })
      .catch(() => {
        wx.showToast({
          title: "身份刷新失败，请重试",
          icon: "none"
        })
      })
  },

  showTaskIdentityGuide(message = "更多功能请先登录") {
    const canEnterExisting = this.isForceVisitorMode() && !!this.getStoredFcId()

    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      confirmText: "去登录",
      cancelText: "先继续逛逛",
      success: (res) => {
        if (!res.confirm) return

        if (canEnterExisting) {
          this.enterExistingFcId()
          return
        }

        wx.navigateTo({
          url: "/pages/register/register"
        })
      },
      fail: () => {
        wx.showToast({
          title: "更多功能请先登录",
          icon: "none"
        })
      }
    })
  },

  ensureTaskFcId(message) {
    const identity = this.getIdentity()
    if (identity.fcId) return identity.fcId

    this.showTaskIdentityGuide(message)
    return ""
  },

  shouldResetNewbieForPreview(options = {}) {
    return String(options.resetNewbie || "").trim() === "1"
  },

  async resetNewbieTasksForPreview() {
    if (!this.ensureTaskFcId("更多功能请先登录")) {
      this.newbiePreviewResetting = false
      this.bootstrapTaskPage({
        force: true
      })
      return
    }

    this.newbiePreviewResetting = true

    try {
      const result = await newbieModule.resetTeaching({
        db,
        ...this.getIdentity()
      })

      this.newbieState = result.state || {
        viewedKeys: [],
        rewardedKeys: []
      }

      this.setData({
        currentTaskTab: "newbie",
        taskTabHintVisible: false,
        cardModalVisible: false
      })

      wx.showToast({
        title: "新手任务已重置",
        icon: "none"
      })
    } catch (error) {
      console.error("resetNewbieTasksForPreview failed:", error)
      wx.showToast({
        title: "重置失败，请重试",
        icon: "none"
      })
    } finally {
      this.newbiePreviewResetting = false
      this.bootstrapTaskPage({
        force: true
      })
    }
  },

  buildLocalCollectionSections() {
    return buildLocalCollectionSections({
      collectionModuleKeys: COLLECTION_MODULE_KEYS,
      getTaskCardConfig,
      getTaskCardKey,
      safeRun
    })
  },

  buildCloudCollectionSections() {
    return buildCollectionSectionsWithCloudMaps({
      modules: getTaskModules(),
      collectionModuleKeys: COLLECTION_MODULE_KEYS,
      templateMap: this.templateMap,
      userCardMap: this.userCardMap,
      getTaskCardConfig,
      getTaskCardKey,
      safeRun
    })
  },

  buildNewbieCollectionSection() {
    const cards = newbieModule.buildCollectionCards({
      state: this.newbieState
    })

    return {
      key: "newbie",
      title: "新手任务",
      layout: "newbieWall",
      cards
    }
  },

  buildTaskCards() {
    const allTaskCards = buildTaskHomeCards()

    if (!this.cloudTemplateReady) {
      return allTaskCards
    }

    return applyCloudTemplatesToTaskCards({
      cardList: allTaskCards,
      templateMap: this.templateMap,
      getTaskCardKeyFromCard
    })
  },

  getCollectionSectionsForView() {
    const collectionSections = this.cloudCollectionReady
      ? this.buildCloudCollectionSections()
      : this.buildLocalCollectionSections()

    const newbieSection = this.buildNewbieCollectionSection()
    return newbieSection
      ? [newbieSection, ...collectionSections]
      : collectionSections
  },

  updateTaskPageState({
    allTaskCards,
    collectionSections
  } = {}) {
    const nextAllTaskCards = Array.isArray(allTaskCards)
      ? allTaskCards
      : this.data.allTaskCards

    const nextCollectionSections = Array.isArray(collectionSections)
      ? collectionSections
      : this.data.collectionSections

    const nextNewbieTaskItems = this.buildNewbieTaskItems()

    this.setData({
      taskTabs: getTaskTabs({
        allTaskCards: nextAllTaskCards,
        newbieTaskItems: nextNewbieTaskItems
      }),
      currentTaskNpcCard: getTaskNpcCard(this.data.currentTaskTab),
      currentTaskEmptyText: getTaskEmptyText(this.data.currentTaskTab),
      allTaskCards: nextAllTaskCards,
      visibleTaskCards: getVisibleTaskHomeCards(
        this.data.currentTaskTab,
        nextAllTaskCards
      ),
      newbieTaskItems: nextNewbieTaskItems,
      collectionSections: nextCollectionSections,
      taskPageReady: true
    })
  },

  async loadNewbieTaskState() {
    try {
      this.newbieState = await newbieModule.loadState({
        db,
        ...this.getIdentity()
      })
    } catch (error) {
      console.error("loadNewbieState failed:", error)
      this.newbieState = {
        viewedKeys: [],
        rewardedKeys: []
      }
    }
  },

  async syncRealnameNewbieTask(userState = {}) {
    if (!userState || !userState.verified) return
    if (!this.getIdentity().fcId) return

    const rewardedKeys = Array.isArray(this.newbieState.rewardedKeys)
      ? this.newbieState.rewardedKeys
      : []

    if (rewardedKeys.includes("unique_identity")) return

    try {
      const result = await newbieModule.completeTask({
        db,
        ...this.getIdentity(),
        taskKey: "unique_identity"
      })

      this.newbieState = result.state || this.newbieState
    } catch (error) {
      console.error("syncRealnameNewbieTask failed:", error)
    }
  },

  async bootstrapTaskPage({
    force = false
  } = {}) {
    const now = Date.now()

    if (this.bootstrapPromise) {
      return this.bootstrapPromise
    }

    if (
      !force &&
      this.lastBootstrapAt &&
      now - this.lastBootstrapAt < TASK_BOOTSTRAP_COOLDOWN
    ) {
      return
    }

    const bootstrapPromise = this.performBootstrapTaskPage({
      force
    }).finally(() => {
      if (this.bootstrapPromise === bootstrapPromise) {
        this.bootstrapPromise = null
      }
    })

    this.bootstrapPromise = bootstrapPromise
    return bootstrapPromise
  },

  async performBootstrapTaskPage({
    force = false
  } = {}) {
    const userState = await userStateService.refreshUserState()
    setTaskUserState(userState)

    await this.loadNewbieTaskState()
    await this.syncRealnameNewbieTask(userState)

    this.updateTaskPageState({
      allTaskCards: this.buildTaskCards(),
      collectionSections: this.getCollectionSectionsForView()
    })

    this.lastBootstrapAt = Date.now()
    this.refreshTaskRoleStatusInBackground({
      force
    })

    if (this.data.currentTaskTab !== "newbie") {
      if (this.data.currentTaskTab === "honor") {
        this.ensureCloudCollectionState()
      } else {
        this.ensureCloudTemplateState()
      }
    }
  },

  updateTaskModalLayout() {
    this.setData({
      modalBoardStyle: getTaskModalBoardStyle()
    })
  },

  syncCustomTabBar() {
    if (typeof this.getTabBar !== "function") return

    const tabBar = this.getTabBar()
    if (!tabBar || typeof tabBar.setTabState !== "function") return

    tabBar.setTabState({
      selected: 0,
      theme: "light"
    })
  },

  vibrateLight() {
    if (typeof wx === "undefined" || typeof wx.vibrateShort !== "function") return

    try {
      wx.vibrateShort({
        type: "medium"
      })
    } catch (error) {
      wx.vibrateShort()
    }
  },

  async refreshTaskRoleStatusFromCloud() {
    try {
      const result = await userStateService.refreshUserState()
      setTaskUserState(result)
    } catch (error) {
      console.error("refreshTaskRoleStatusFromCloud failed:", error)
    }
  },

  refreshTaskRoleStatusInBackground({
    force = false
  } = {}) {
    const now = Date.now()

    if (this.roleRefreshPromise) {
      return this.roleRefreshPromise
    }

    if (
      !force &&
      this.lastRoleRefreshAt &&
      now - this.lastRoleRefreshAt < TASK_ROLE_REFRESH_COOLDOWN
    ) {
      return Promise.resolve()
    }

    const roleRefreshPromise = this.refreshTaskRoleStatusFromCloud()
      .then(() => {
        this.lastRoleRefreshAt = Date.now()
        this.updateTaskPageState({
          allTaskCards: this.buildTaskCards(),
          collectionSections: this.getCollectionSectionsForView()
        })
      })
      .catch(error => {
        console.error("refreshTaskRoleStatusInBackground failed:", error)
      })
      .finally(() => {
        if (this.roleRefreshPromise === roleRefreshPromise) {
          this.roleRefreshPromise = null
        }
      })

    this.roleRefreshPromise = roleRefreshPromise
    return roleRefreshPromise
  },

  async syncUserCardsToCloud() {
    const { fcId } = this.getIdentity()
    if (!fcId || this.cardCloudSyncing) return

    this.cardCloudSyncing = true

    try {
      await syncUserCardsToCloud({
        db,
        fcId,
        taskEntries: buildCollectionTaskEntries({
          collectionModuleKeys: COLLECTION_MODULE_KEYS,
          getTaskCardConfig,
          getTaskCardKey
        }),
        getTaskCardKey,
        safeRun
      })
      this.lastUserCardSyncAt = Date.now()
    } catch (error) {
      console.error("syncUserCardsToCloud failed:", error)
    } finally {
      this.cardCloudSyncing = false
    }
  },

  buildNewbieTaskItems() {
    if (this.newbiePreviewMode) {
      return newbieModule.buildItems({
        state: {
          viewedKeys: [],
          rewardedKeys: Array.isArray(this.newbieState.rewardedKeys)
            ? this.newbieState.rewardedKeys
            : []
        },
        includeCompleted: true
      })
    }

    const items = newbieModule.buildItems({
      state: this.newbieState
    })

    return items
  },

  getNewbieGuideModalData(item = {}, {
    reviewOnly = false
  } = {}) {
    return {
      newbieGuideVisible: true,
      newbieGuideKey: item.key || "",
      newbieGuideVariant: item.guideVariant || "simple",
      newbieGuideTaskTitle: item.title || "",
      newbieGuideTone: item.rowTone || item.tone || "blue",
      newbieGuideRewardText: item.rewardText || "",
      newbieGuideHeroSubtitle: item.guideHeroSubtitle || "",
      newbieGuideMark: item.guideMark || "FROG COMM",
      newbieGuideNameText: item.guideNameText || "Edison",
      newbieGuideSuffixText: item.guideSuffixText || "",
      newbieGuideTitleText: item.guideTitle || "",
      newbieGuideLines: item.guideLines || [],
      newbieGuideSections: normalizeGuideSections(item.guideSections),
      newbieGuideImageSrc: item.guideImageSrc || "",
      newbieGuidePrimaryText: reviewOnly
        ? (item.isRewarded
          ? "已领取"
          : (item.rewardType === "trust_chip" ? "领取100筹码" : "100X10"))
        : (item.actionText || "我明白了"),
      newbieGuideRouteType: reviewOnly
        ? (item.isRewarded ? "close" : "claimNewbieReward")
        : (item.routeType || ""),
      newbieGuideUrl: reviewOnly ? "" : (item.url || ""),
      newbieGuideRewarded: !!item.isRewarded
    }
  },

  async ensureCloudTemplateState({
    force = false
  } = {}) {
    const now = Date.now()

    if (this.cloudTemplatePromise) {
      return this.cloudTemplatePromise
    }

    if (
      !force &&
      this.cloudTemplateReady &&
      this.lastTemplateStateAt &&
      now - this.lastTemplateStateAt < TASK_TEMPLATE_STATE_COOLDOWN
    ) {
      return
    }

    const cloudTemplatePromise = (async () => {
      const cloudState = await loadCloudCardState({
        db,
        fcId: this.getIdentity().fcId,
        includeUserCards: false
      })

      this.templateMap = cloudState.templateMap || Object.create(null)
      this.cloudTemplateReady = true
      this.lastTemplateStateAt = Date.now()

      this.updateTaskPageState({
        allTaskCards: this.buildTaskCards(),
        collectionSections: this.getCollectionSectionsForView()
      })
    })()
      .catch(error => {
        console.error("ensureCloudTemplateState failed:", error)
      })
      .finally(() => {
        if (this.cloudTemplatePromise === cloudTemplatePromise) {
          this.cloudTemplatePromise = null
        }
      })

    this.cloudTemplatePromise = cloudTemplatePromise
    return cloudTemplatePromise
  },

  async ensureCloudCollectionState({
    force = false
  } = {}) {
    const now = Date.now()

    if (this.cloudCollectionPromise) {
      return this.cloudCollectionPromise
    }

    if (
      !force &&
      this.cloudCollectionReady &&
      this.lastCollectionStateAt &&
      now - this.lastCollectionStateAt < TASK_COLLECTION_STATE_COOLDOWN
    ) {
      return
    }

    const cloudCollectionPromise = (async () => {
      await this.ensureCloudTemplateState({
        force
      })

      if (
        force ||
        !this.lastUserCardSyncAt ||
        now - this.lastUserCardSyncAt >= TASK_USER_CARD_SYNC_COOLDOWN
      ) {
        await this.syncUserCardsToCloud()
      }

      const cloudState = await loadCloudCardState({
        db,
        fcId: this.getIdentity().fcId,
        includeUserCards: true
      })

      this.templateMap = cloudState.templateMap || this.templateMap
      this.userCardMap = cloudState.userCardMap || Object.create(null)
      this.cloudTemplateReady = true
      this.cloudCollectionReady = true
      this.lastTemplateStateAt = Date.now()
      this.lastCollectionStateAt = Date.now()

      this.updateTaskPageState({
        allTaskCards: this.buildTaskCards(),
        collectionSections: this.getCollectionSectionsForView()
      })
    })()
      .catch(error => {
        console.error("ensureCloudCollectionState failed:", error)
      })
      .finally(() => {
        if (this.cloudCollectionPromise === cloudCollectionPromise) {
          this.cloudCollectionPromise = null
        }
      })

    this.cloudCollectionPromise = cloudCollectionPromise
    return cloudCollectionPromise
  },

  async switchTaskTabByKey(key = "newbie") {
    this.setData({
      currentTaskTab: key,
      currentTaskNpcCard: getTaskNpcCard(key),
      taskTabHintCard: getTaskNpcCard(key),
      currentTaskEmptyText: getTaskEmptyText(key),
      visibleTaskCards: getVisibleTaskHomeCards(key, this.data.allTaskCards)
    })

    if (key === "honor") {
      await this.ensureCloudCollectionState()
      return
    }

    if (key !== "newbie") {
      await this.ensureCloudTemplateState()
    }
  },

  async switchTaskTab(e) {
    const key =
      (e && e.detail && e.detail.key) ||
      (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.key) ||
      "newbie"

    await this.switchTaskTabByKey(key)
  },

  handleTaskBannerChange(e) {
    const current = Number(e.detail && e.detail.current)
    if (!Number.isFinite(current)) return

    this.setData({
      currentTaskBannerIndex: current
    })
  },

  async handleTaskBannerTap(e) {
    const tab = String(e.currentTarget.dataset.tab || "newbie")
    this.vibrateLight()
    await this.switchTaskTabByKey(tab)
  },

  clearTaskTabPressTimer() {
    if (this.taskTabPressTimer) {
      clearTimeout(this.taskTabPressTimer)
      this.taskTabPressTimer = null
    }
  },

  isTaskTabHintDisabled(key) {
    const safeKey = String(key || "").trim()
    if (!safeKey) return false

    return wx.getStorageSync(`${TASK_TAB_HINT_DISABLED_PREFIX}${safeKey}`) === true
  },

  closeTaskTabHint() {
    this.setData({
      taskTabHintVisible: false
    })
  },

  disableCurrentTaskTabHint() {
    const key = String((this.data.taskTabHintCard && this.data.taskTabHintCard.key) || "").trim()
    if (key) {
      wx.setStorageSync(`${TASK_TAB_HINT_DISABLED_PREFIX}${key}`, true)
    }

    this.closeTaskTabHint()
  },

  handleTaskTabTouchStart(e) {
    const key =
      (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.key) ||
      "newbie"

    if (this.isTaskTabHintDisabled(key)) {
      return
    }

    this.clearTaskTabPressTimer()
    this.taskTabPressKey = key
    this.taskTabPressTriggered = false

    this.taskTabPressTimer = setTimeout(() => {
      if (this.taskTabPressKey !== key) return

      this.taskTabPressTriggered = true
      this.setData({
        taskTabHintVisible: true,
        taskTabHintCard: getTaskNpcCard(key)
      })
    }, 420)
  },

  async handleTaskTabTouchEnd(e) {
    const key =
      (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.key) ||
      this.taskTabPressKey ||
      "newbie"

    this.clearTaskTabPressTimer()

    if (!this.taskTabPressTriggered) {
      this.taskTabPressKey = ""
      return
    }

    this.taskTabSuppressNextTap = true
    this.taskTabPressTriggered = false
    this.taskTabPressKey = ""
  },

  handleTaskTabTouchCancel() {
    const shouldKeepHintVisible = this.taskTabPressTriggered || this.data.taskTabHintVisible

    this.clearTaskTabPressTimer()
    this.taskTabPressKey = ""
    this.taskTabPressTriggered = false

    if (shouldKeepHintVisible) {
      this.taskTabSuppressNextTap = true
      return
    }

    this.taskTabSuppressNextTap = false
  },

  async handleTaskTabTap(e) {
    if (this.taskTabSuppressNextTap) {
      this.taskTabSuppressNextTap = false
      return
    }

    this.vibrateLight()
    await this.switchTaskTab(e)
  },

  async handleTaskListTap(e) {
    const item = (e && e.detail && e.detail.item) || {}
    if (!item) return

    if (this.data.currentTaskTab === "newbie") {
      await this.handleNewbieTaskTap(item)
      return
    }

    this.vibrateLight()
    await this.ensureCloudTemplateState()

    const cardKey = getTaskCardKeyFromCard(item)
    const template = (this.templateMap && this.templateMap[cardKey]) || {}
    const modalData = buildTaskItemModalData({
      item,
      template
    })

    this.updateTaskModalLayout()

    this.setData({
      cardModalVisible: true,
      ...modalData
    })
  },

  handleTaskActionTap(e) {
    const item = (e && e.detail && e.detail.item) || null
    if (!item) return

    this.vibrateLight()
    routeTaskHomeItem(item)
  },

  async handleNewbieTaskTap(item) {
    if (item.isViewed) {
      wx.showToast({
        title: "已完成",
        icon: "none"
      })
      return
    }

    if (!this.ensureTaskFcId("更多功能请先登录")) return

    this.setData({
      ...this.getNewbieGuideModalData(item)
    })
  },

  handleNewbieGuideClose() {
    this.setData({
      newbieGuideVisible: false
    })
  },
  
  async handleNewbieGuideConfirm() {
    const item = {
      taskKey: this.data.newbieGuideKey || "",
      routeType: this.data.newbieGuideRouteType || "",
      url: this.data.newbieGuideUrl || ""
    }

    if (item.routeType === "claimNewbieReward") {
      await this.claimNewbieGuideReward(item.taskKey)
      return
    }
  
    this.setData({
      newbieGuideVisible: false
    })
  
    if (!item.routeType || item.routeType === "close") {
      return
    }
  
    routeTaskHomeItem(item)
  },

  async claimNewbieGuideReward(taskKey = "") {
    const safeTaskKey = String(taskKey || "").trim()
    if (!safeTaskKey) return

    if (this.data.newbieGuideRewarded) {
      wx.showToast({
        title: "已领取",
        icon: "none"
      })
      return
    }

    if (!this.ensureTaskFcId("更多功能请先登录")) return

    let rewardGranted = false
    let rewardType = "coin"
    let rewardAmount = 0

    try {
      const result = await newbieModule.completeTask({
        db,
        ...this.getIdentity(),
        taskKey: safeTaskKey
      })

      if (result && result.needFcId) {
        this.showTaskIdentityGuide("更多功能请先登录")
        return
      }

      this.newbieState = result.state || this.newbieState
      rewardGranted = !!result.rewardGranted
      rewardType = String(result.rewardType || "coin")
      rewardAmount = Number(result.rewardAmount || 0)
    } catch (error) {
      console.error("claimNewbieGuideReward failed:", error)
      wx.showToast({
        title: "领取失败，请稍后再试",
        icon: "none"
      })
      return
    }

    const newbieTaskItems = this.buildNewbieTaskItems()

    this.setData({
      taskTabs: getTaskTabs({
        allTaskCards: this.data.allTaskCards,
        newbieTaskItems
      }),
      newbieTaskItems,
      collectionSections: this.getCollectionSectionsForView(),
      newbieGuidePrimaryText: "已领取",
      newbieGuideRouteType: "close",
      newbieGuideRewarded: true
    })

    wx.showToast({
      title: rewardGranted && rewardAmount
        ? `+${rewardAmount}${rewardType === "trust_chip" ? "筹码" : "金币"}已放入金库`
        : "已领取",
      icon: "none"
    })
  },

  async handleCollectionCardTap(e) {
    const card = (e && e.detail && e.detail.card) || {}
    if (!card || !card.isCollected) return

    if (card.moduleKey === "newbie") {
      this.vibrateLight()
      this.setData({
        ...this.getNewbieGuideModalData(card, {
          reviewOnly: true
        })
      })
      return
    }

    await this.ensureCloudCollectionState()

    const template = (this.templateMap && this.templateMap[card.cardKey]) || {}
    const modalData = buildCollectionCardModalData({
      card,
      template
    })

    this.updateTaskModalLayout()

    this.setData({
      cardModalVisible: true,
      ...modalData
    })
  },

  async handleNewbieTaskRestart(e) {
    const item = (e && e.detail && e.detail.item) || {}
    if (!item || !item.key) return

    if (!this.ensureTaskFcId("更多功能请先登录")) return

    try {
      const result = await newbieModule.resetTeaching({
        db,
        ...this.getIdentity(),
        taskKey: item.key
      })

      this.newbieState = result.state || {
        viewedKeys: [],
        rewardedKeys: []
      }

      const newbieTaskItems = this.buildNewbieTaskItems()

      this.setData({
        taskTabs: getTaskTabs({
          allTaskCards: this.data.allTaskCards,
          newbieTaskItems
        }),
        newbieTaskItems
      })
    } catch (error) {
      console.error("resetSingleNewbieTask failed:", error)
    }

    wx.showToast({
      title: "该教学任务已重启",
      icon: "success"
    })
  },

  handleTaskCardPrimaryTap() {
    const item = this.data.currentModalCard || {}
    if (!item || !item.routeType) return
    this.vibrateLight()
    routeTaskHomeItem(item)
  },

  closeTaskCardModal() {
    this.setData({
      cardModalVisible: false
    })
  }
})
