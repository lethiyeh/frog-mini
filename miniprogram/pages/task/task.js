const {
  buildTaskHomeCards,
  setTaskUserState,
  getVisibleTaskHomeCards
} = require("../../services/task/task-service")
const userStateService = require("../../shared/services/user-state-service")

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
const TASK_HALL_TABS = [
  { key: "newbie", text: "新手任务", icon: "+", tone: "purple" },
  { key: "mainline", text: "主线任务", icon: "✓", tone: "green" },
  { key: "limited", text: "限时任务", icon: "!", tone: "green" },
  { key: "role", text: "角色任务", icon: "◇", tone: "orange" },
  { key: "daily", text: "日常任务", icon: "·", tone: "green" },
  { key: "cooperation", text: "合作任务", icon: "↔", tone: "blue" },
  { key: "honor", text: "成就馆", icon: "★", tone: "purple" }
]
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
    title: "限时任务还没开始。",
    desc: "之后这里会放限时奖励和短期挑战。"
  },
  daily: {
    title: "今天的日常任务还在路上。",
    desc: "之后你可以在这里发现宝藏、逛新店、完成每日轻任务。"
  },
  cooperation: {
    title: "合作任务正在准备中。",
    desc: "之后这里会出现平台和会员店共同设计的互动任务。"
  },
  honor: {
    title: "成就馆还没挂上内容",
    desc: "完成任务后，荣誉卡和成就会慢慢出现。"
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
  return TASK_NPC_CARD_MAP[safeKey] || TASK_NPC_CARD_MAP.newbie
}

function getTaskEmptyText(tabKey) {
  const safeKey = String(tabKey || "").trim()
  return TASK_EMPTY_TEXT_MAP[safeKey] || {
    title: "这里还没有挂上内容",
    desc: "等新任务接进来，这里就会亮起来。"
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
    currentTaskTab: "newbie",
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
  newbieState: {
    viewedKeys: [],
    rewardedKeys: []
  },

  onLoad() {
    this.templateMap = Object.create(null)
    this.userCardMap = Object.create(null)
    this.syncCustomTabBar()
    this.updateTaskModalLayout()
    this.bootstrapTaskPage({
      force: true
    })
  },

  onShow() {
    if (!this.templateMap) {
      this.templateMap = Object.create(null)
    }
    if (!this.userCardMap) {
      this.userCardMap = Object.create(null)
    }

    this.syncCustomTabBar()
    this.updateTaskModalLayout()
    this.bootstrapTaskPage()
  },

  onResize() {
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

  getIdentity() {
    const fcId = getSafeString(wx.getStorageSync("fc_id"))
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
      openid: localOpenid || appOpenid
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
    return this.cloudCollectionReady
      ? this.buildCloudCollectionSections()
      : this.buildLocalCollectionSections()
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

    this.updateTaskPageState({
      allTaskCards: this.buildTaskCards(),
      collectionSections: this.buildLocalCollectionSections()
    })

    await this.loadNewbieTaskState()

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
      selected: 3,
      theme: "light"
    })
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
    return newbieModule.buildItems({
      state: this.newbieState
    })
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
        collectionSections: this.buildCloudCollectionSections()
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

  clearTaskTabPressTimer() {
    if (this.taskTabPressTimer) {
      clearTimeout(this.taskTabPressTimer)
      this.taskTabPressTimer = null
    }
  },

  handleTaskTabTouchStart(e) {
    const key =
      (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.key) ||
      "newbie"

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

    this.setData({
      taskTabHintVisible: false
    })

    await this.switchTaskTabByKey(key)
  },

  handleTaskTabTouchCancel() {
    this.clearTaskTabPressTimer()
    this.taskTabPressKey = ""
    this.taskTabPressTriggered = false
    this.taskTabSuppressNextTap = false
    this.setData({
      taskTabHintVisible: false
    })
  },

  async handleTaskTabTap(e) {
    if (this.taskTabSuppressNextTap) {
      this.taskTabSuppressNextTap = false
      return
    }

    await this.switchTaskTab(e)
  },

  async handleTaskListTap(e) {
    const item = (e && e.detail && e.detail.item) || {}
    if (!item) return

    if (this.data.currentTaskTab === "newbie") {
      await this.handleNewbieTaskTap(item)
      return
    }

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

    let rewardGranted = false
    let rewardAmount = Number(item.rewardAmount || 0)

    try {
      const result = await newbieModule.completeTask({
        db,
        ...this.getIdentity(),
        taskKey: item.key
      })

      this.newbieState = result.state || this.newbieState
      rewardGranted = !!result.rewardGranted
      rewardAmount = Number(result.rewardAmount || rewardAmount || 0)
    } catch (error) {
      console.error("completeNewbieTask failed:", error)
    }

    const newbieTaskItems = this.buildNewbieTaskItems()

    this.setData({
      taskTabs: getTaskTabs({
        allTaskCards: this.data.allTaskCards,
        newbieTaskItems
      }),
      newbieTaskItems,
      newbieGuideVisible: true,
      newbieGuideKey: item.key,
      newbieGuideVariant: item.guideVariant || "simple",
      newbieGuideTaskTitle: item.title || "",
      newbieGuideTone: item.rowTone || "blue",
      newbieGuideRewardText: item.rewardText || "",
      newbieGuideHeroSubtitle: item.guideHeroSubtitle || "",
      newbieGuideMark: item.guideMark || "FROG COMM",
      newbieGuideNameText: item.guideNameText || "Edison",
      newbieGuideSuffixText: item.guideSuffixText || "",
      newbieGuideTitleText: item.guideTitle || "",
      newbieGuideLines: item.guideLines || [],
      newbieGuideSections: normalizeGuideSections(item.guideSections),
      newbieGuideImageSrc: item.guideImageSrc || "",
      newbieGuidePrimaryText: item.actionText || "我明白了",
      newbieGuideRouteType: item.routeType || "",
      newbieGuideUrl: item.url || ""
    })

    if (rewardGranted) {
      wx.showToast({
        title: `+${rewardAmount}金币已放入金库`,
        icon: "none"
      })
    }
  },

  handleNewbieGuideClose() {
    this.setData({
      newbieGuideVisible: false
    })
  },
  
  handleNewbieGuideConfirm() {
    const item = {
      routeType: this.data.newbieGuideRouteType || "",
      url: this.data.newbieGuideUrl || ""
    }
  
    this.setData({
      newbieGuideVisible: false
    })
  
    if (!item.routeType || item.routeType === "close") {
      return
    }
  
    routeTaskHomeItem(item)
  },

  async handleCollectionCardTap(e) {
    const card = (e && e.detail && e.detail.card) || {}
    if (!card || !card.isCollected) return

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
    routeTaskHomeItem(item)
  },

  closeTaskCardModal() {
    this.setData({
      cardModalVisible: false
    })
  }
})
