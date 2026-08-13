const merchantCloudService = require("../../services/merchant-cloud-service")
const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")

const ENTERPRISE_PROFILE_URL = "/pkg/base/hunter_center/hunter_center?scene=self"
const ROOT_TEST_FC_ID = "FC000001"
const PARTNER_ONBOARDING_FLOW_KEY = "partner_onboarding_flow_active"
const STALE_PARTNER_STORE_KEYS = [
  "pkgbase_current_merchant_id",
  "fc_current_store_id",
  "pkgbase_current_store_id",
  "merchantId",
  "fc_merchant_id"
]
const LOGO_TONES = [
  "red",
  "orange",
  "gold",
  "green",
  "blue",
  "pink",
  "purple",
  "deepgreen"
]

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeFcId(value) {
  return normalizeText(value).toUpperCase().replace(/-/g, "")
}

function isRootTestFcId(fcId) {
  return normalizeFcId(fcId) === ROOT_TEST_FC_ID
}

function getStableTone(text) {
  const source = String(text || "店")
  let hash = 0
  for (let index = 0; index < source.length; index += 1) {
    hash = (hash + source.charCodeAt(index) * (index + 1)) % LOGO_TONES.length
  }
  return LOGO_TONES[hash]
}

function getQualificationRank(store) {
  const qualificationStatus = normalizeText(store && store.merchantQualificationStatus)
  const licenseStatus = normalizeText(store && store.businessLicenseStatus)

  if (qualificationStatus === "approved") return 1
  if (licenseStatus === "approved") return 2
  if (qualificationStatus === "pending") return 3
  if (licenseStatus === "pending") return 4
  if (store && store.isActive === true) return 5
  return 6
}

function getCreatedTime(store) {
  const value = store && (store.createdAt || store.created_at)
  const time = value ? new Date(value).getTime() : 0
  return Number.isFinite(time) && time > 0 ? time : Number.MAX_SAFE_INTEGER
}

function pickPriorityStore(sourceList) {
  const list = Array.isArray(sourceList) ? sourceList.filter(Boolean) : []
  if (!list.length) return null

  const activeSubject = activeSubjectService.readActiveSubject()
  const currentMerchantId = activeSubjectService.isStoreSubject(activeSubject)
    ? normalizeText(activeSubject.merchantId || activeSubject.subjectId)
    : ""
  const currentStoreId = activeSubjectService.isStoreSubject(activeSubject)
    ? normalizeText(activeSubject.storeId || activeSubject.subjectId)
    : ""
  const selectedId = currentMerchantId || currentStoreId

  if (selectedId) {
    const selected = list.find(item => {
      const merchantId = normalizeText(item.merchantId || item.merchant_id)
      const storeId = normalizeText(item.storeId || item.store_id)
      return merchantId === selectedId || storeId === selectedId
    })
    if (selected) return selected
  }

  return list.slice().sort((a, b) => {
    const rankDiff = getQualificationRank(a) - getQualificationRank(b)
    if (rankDiff) return rankDiff
    return getCreatedTime(a) - getCreatedTime(b)
  })[0]
}

function decorateStore(store) {
  return Object.assign({}, store, {
    logoText: String(store.shopName || "店").trim().charAt(0) || "店",
    logoTone: getStableTone(store.shopName || store.merchantId || "店")
  })
}

function getOperatorRoleText(role) {
  const roleTextMap = {
    legal_person: "法人",
    owner: "负责人",
    admin: "管理员",
    operator: "操作人员"
  }

  return roleTextMap[normalizeText(role)] || normalizeText(role) || "未记录"
}

function isPartnerSubject(subject) {
  return activeSubjectService.isEntitySubject(subject) || activeSubjectService.isStoreSubject(subject)
}

function isSubjectOwnedByCurrentAccount(subject, fcId = wx.getStorageSync("fc_id"), guestId = wx.getStorageSync("guest_id")) {
  const normalizedSubject = activeSubjectService.normalizeSubject(subject)
  const safeFcId = normalizeText(fcId).toUpperCase()
  const safeGuestId = normalizeText(guestId).toUpperCase()
  if (!normalizedSubject || !isPartnerSubject(normalizedSubject)) return false

  const fcMatched = !!safeFcId && [
    normalizedSubject.operatorFcId,
    normalizedSubject.ownerFcId
  ].some(item => normalizeText(item).toUpperCase() === safeFcId)
  if (fcMatched) return true

  return !!safeGuestId && [
    normalizedSubject.operatorGuestId,
    normalizedSubject.guestId
  ].some(item => normalizeText(item).toUpperCase() === safeGuestId)
}

function isPartnerOnboardingFlow() {
  return wx.getStorageSync(PARTNER_ONBOARDING_FLOW_KEY) === true
}

function setPartnerOnboardingFlow(active) {
  if (active) {
    wx.setStorageSync(PARTNER_ONBOARDING_FLOW_KEY, true)
    return
  }

  wx.removeStorageSync(PARTNER_ONBOARDING_FLOW_KEY)
}

function clearStalePartnerStoreCache() {
  STALE_PARTNER_STORE_KEYS.forEach(key => {
    try {
      wx.removeStorageSync(key)
    } catch (error) {
      // Ignore storage cleanup failures; identity validation still blocks entry.
    }
  })
}

function redirectToPersonalHome() {
  wx.reLaunch({
    url: ENTERPRISE_PROFILE_URL,
    fail: () => {
      wx.switchTab({
        url: "/pages/base/base"
      })
    }
  })
}

function getMerchantEntryIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const guestId = String(wx.getStorageSync("guest_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  const activeSubject = activeSubjectService.readActiveSubject()
  const subjectType = activeSubject && activeSubject.subjectType
  const canUsePartnerIdentity = isPartnerSubject(activeSubject) &&
    isSubjectOwnedByCurrentAccount(activeSubject, fcId, guestId)
  const entId = activeSubjectService.isEntitySubject(activeSubject)
    ? normalizeText(activeSubject.entId || activeSubject.subjectId)
    : ""
  const storeId = activeSubjectService.isStoreSubject(activeSubject)
    ? normalizeText(activeSubject.storeId || activeSubject.merchantId || activeSubject.subjectId)
    : ""
  const operatorFcId = canUsePartnerIdentity
    ? normalizeText(activeSubject.operatorFcId || activeSubject.ownerFcId)
    : ""
  const operatorGuestId = canUsePartnerIdentity
    ? normalizeText(activeSubject.operatorGuestId || activeSubject.guestId)
    : ""

  return {
    fcId,
    guestId,
    forceVisitorMode,
    entId,
    storeId,
    operatorFcId,
    operatorGuestId,
    subjectType: normalizeText(subjectType),
    entityName: canUsePartnerIdentity ? normalizeText(activeSubject.subjectName) : "",
    operatorRole: activeSubjectService.isEntitySubject(activeSubject) ? normalizeText(activeSubject.operatorRole) : "",
    canUseEntityIdentity: canUsePartnerIdentity && !!(entId || storeId || activeSubject.subjectId),
    canUseFcIdentity: !!fcId && !forceVisitorMode
  }
}

Page({
  data: {
    storeList: [],
    sourceStoreList: [],
    storesLoaded: false,
    pageTitle: "我的会员店",
    navBarHeight: 88,
    navMenuTop: 44,
    navMenuHeight: 32,
    identitySwitchLabel: "切换到个人版",
    isOnboardingFlow: false,
    isEntityMode: false,
    entityInfo: {
      name: "",
      entId: "",
      roleText: ""
    },
    workspaceModules: [
      {
        key: "entity",
        title: "经营主体",
        desc: "主体资料、认证和操作人",
        tone: "blue"
      },
      {
        key: "store",
        title: "会员店",
        desc: "创建和管理展示入口",
        tone: "green"
      },
      {
        key: "cooperation",
        title: "合作机会",
        desc: "寻找 OPC 合作",
        tone: "purple"
      },
      {
        key: "notes",
        title: "小纸条",
        desc: "查看收到的联系",
        tone: "gold"
      }
    ]
  },
  enteringStore: false,
  loadStoresRequestId: 0,

  async restoreCloudPartnerSubjectIfAvailable() {
    const fcId = normalizeText(wx.getStorageSync("fc_id"))
    const guestId = normalizeText(wx.getStorageSync("guest_id"))
    const cloudSubject = await activeSubjectService.readCloudActiveSubject(fcId, guestId)

    if (!isSubjectOwnedByCurrentAccount(cloudSubject, fcId, guestId)) return false
    activeSubjectService.writeActiveSubject(cloudSubject)
    return true
  },

  async activateStoreSubject(store, storeId = "") {
    const safeStore = store || {}
    const safeStoreId = normalizeText(storeId || safeStore.merchantId || safeStore.storeId)
    if (!safeStoreId) return null

    const storeSubject = activeSubjectService.buildStoreSubject(Object.assign({}, safeStore, {
      merchantId: safeStoreId,
      storeId: normalizeText(safeStore.storeId) || safeStoreId
    }), normalizeText(safeStore.operatorFcId || wx.getStorageSync("fc_id")))

    if (!storeSubject) return null

    activeSubjectService.writeActiveSubject(storeSubject)
    try {
      await activeSubjectService.writeCloudActiveSubject(storeSubject)
    } catch (error) {
      console.error("保存当前会员店身份失败：", error)
      wx.showToast({
        title: "当前店铺已本地保存，云端同步失败",
        icon: "none"
      })
    }

    return storeSubject
  },

  async onLoad(options = {}) {
    if (options && options.from === "partner_onboarding") {
      setPartnerOnboardingFlow(true)
    }
    this.setupCustomNavigation()
    this.syncWorkspaceContext()
    if (!await this.ensureMerchantEntryIdentity()) return
    await this.loadStores()
  },

  async onShow() {
    this.syncWorkspaceContext()
    if (!await this.ensureMerchantEntryIdentity()) return
    await this.loadStores()
  },

  syncWorkspaceContext() {
    const identity = getMerchantEntryIdentity()
    const activeSubject = activeSubjectService.readActiveSubject()
    this.setData({
      pageTitle: identity.canUseEntityIdentity ? "选择会员店" : "我的会员店",
      identitySwitchLabel: isPartnerSubject(activeSubject)
        ? "切换到个人版"
        : "切换到企业版",
      isOnboardingFlow: isPartnerOnboardingFlow(),
      isEntityMode: identity.canUseEntityIdentity,
      entityInfo: {
        name: identity.entityName || "未命名经营主体",
        entId: identity.entId,
        roleText: getOperatorRoleText(identity.operatorRole)
      }
    })
  },

  setupCustomNavigation() {
    let statusBarHeight = 44
    let menuRect = null

    try {
      if (typeof wx.getWindowInfo === "function") {
        statusBarHeight = wx.getWindowInfo().statusBarHeight || statusBarHeight
      } else {
        statusBarHeight = wx.getSystemInfoSync().statusBarHeight || statusBarHeight
      }
    } catch (error) {
      // Keep the default nav height when system info is unavailable.
    }

    try {
      menuRect = wx.getMenuButtonBoundingClientRect()
    } catch (error) {
      menuRect = null
    }

    const navMenuTop = menuRect && menuRect.top ? menuRect.top : statusBarHeight + 8
    const navMenuHeight = menuRect && menuRect.height ? menuRect.height : 32
    const navBarHeight = menuRect && menuRect.bottom
      ? menuRect.bottom + 8
      : navMenuTop + navMenuHeight + 8

    this.setData({
      navBarHeight,
      navMenuTop,
      navMenuHeight
    })
  },

  handleProfileMenuTap() {
    this.vibrateLight()
  },

  handleOnboardingBackTap() {
    this.vibrateLight()
    const pages = getCurrentPages()

    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 })
      return
    }

    wx.redirectTo({
      url: "/pkgBase/pages/merchant_apply_form/merchant_apply_form",
      fail: () => {
        wx.reLaunch({
          url: "/pkg/base/hunter_center/hunter_center?scene=self"
        })
      }
    })
  },

  async handleIdentitySwitchTap() {
    this.vibrateLight()

    const currentSubject = activeSubjectService.readActiveSubject()
    if (isPartnerSubject(currentSubject)) {
      const storedFcId = normalizeText(wx.getStorageSync("fc_id"))
      const storedNickname = normalizeText(wx.getStorageSync("fc_nickname"))
      const operatorFcId = normalizeText(currentSubject && (
        currentSubject.operatorFcId ||
        currentSubject.ownerFcId
      ))
      const storedGuestId = normalizeText(wx.getStorageSync("guest_id"))
      const personalFcId = storedFcId || operatorFcId
      const personalNickname = storedNickname || normalizeText(wx.getStorageSync("guest_nickname")) || "普通用户"
      const personalSubject = activeSubjectService.normalizeSubject(
        activeSubjectService.readLastPersonalSubject() ||
          (personalFcId ? activeSubjectService.buildPersonalSubject({
            fcId: personalFcId,
            nickname: personalNickname
          }) : activeSubjectService.buildGuestSubject({
            guestId: storedGuestId || "guest",
            subjectName: personalNickname
          }))
      )
      if (!personalSubject) {
        wx.reLaunch({
          url: "/pages/register/register?mode=existing",
          fail: () => {
            wx.showToast({
              title: "请先登录OPC身份",
              icon: "none"
            })
          }
        })
        return
      }

      if (personalSubject.subjectType === "guest") {
        wx.setStorageSync("guest_mode", true)
      } else {
        wx.setStorageSync("fc_id", personalSubject.subjectId)
        wx.setStorageSync("guest_mode", false)
      }
      if (personalSubject.subjectType !== "guest" && !storedNickname && personalSubject.subjectName) {
        wx.setStorageSync("fc_nickname", personalSubject.subjectName)
      }
      activeSubjectService.writeActiveSubject(personalSubject)
      try {
        await activeSubjectService.writeCloudActiveSubject(personalSubject)
      } catch (error) {
        console.warn("同步个人版当前身份失败：", error)
      }
      wx.reLaunch({
        url: "/pkg/base/hunter_center/hunter_center?scene=self"
      })
      return
    }

    const entitySubject = activeSubjectService.readLastEntitySubject()
    if (isSubjectOwnedByCurrentAccount(entitySubject)) {
      activeSubjectService.writeActiveSubject(entitySubject)
      try {
        await activeSubjectService.writeCloudActiveSubject(entitySubject)
      } catch (error) {
        console.warn("同步企业版当前身份失败：", error)
      }
      this.syncWorkspaceContext()
      this.loadStores()
      return
    }

    wx.navigateTo({
      url: "/pages/register/register?mode=existing",
      fail: () => {
        wx.showToast({
          title: "请先登录合作商家身份",
          icon: "none"
        })
      }
    })
  },

  async ensureMerchantEntryIdentity() {
    let identity = getMerchantEntryIdentity()
    if (identity.canUseEntityIdentity) return true

    const restored = await this.restoreCloudPartnerSubjectIfAvailable()
    if (restored) {
      this.syncWorkspaceContext()
      identity = getMerchantEntryIdentity()
      if (identity.canUseEntityIdentity) return true
    }

    clearStalePartnerStoreCache()
    this.setData({ storeList: [] })
    redirectToPersonalHome()
    return false
  },

  showMerchantEntryIdentityGuide(identity = getMerchantEntryIdentity()) {
    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去登录",
      success: res => {
        if (!res.confirm) {
          wx.navigateBack()
          return
        }

        if (identity.forceVisitorMode && identity.fcId) {
          userStateService.clearForceVisitorMode()
        }

        wx.navigateTo({
          url: identity.forceVisitorMode && identity.fcId
            ? "/pages/register/register" : "/pages/register/register"
        })
      }
    })
  },

  async loadStores() {
    const requestId = this.loadStoresRequestId + 1
    this.loadStoresRequestId = requestId
    this.setData({
      storesLoaded: false,
      storeList: []
    })

    const identity = getMerchantEntryIdentity()
    if (!identity.canUseEntityIdentity) {
      clearStalePartnerStoreCache()
      redirectToPersonalHome()
      return
    }

    const sourceList = await merchantCloudService.getMerchantList({
      entId: identity.subjectType === "entity" ? identity.entId : "",
      operatorFcId: identity.canUseEntityIdentity ? identity.operatorFcId : "",
      includeLegacyFcStores: identity.subjectType === "entity"
    })
    const sourceStores = Array.isArray(sourceList) ? sourceList.filter(Boolean) : []
    const fcId = normalizeText(wx.getStorageSync("fc_id"))
    const allowMultiStoreDisplay = identity.canUseEntityIdentity || isRootTestFcId(fcId)
    const priorityStore = pickPriorityStore(sourceList)
    const storeList = allowMultiStoreDisplay
      ? sourceStores.map(decorateStore)
      : (priorityStore ? [decorateStore(priorityStore)] : [])

    if (requestId !== this.loadStoresRequestId) return

    if (identity.canUseEntityIdentity) {
      if (!sourceStores.length) {
        this.enteringStore = true
        wx.redirectTo({
          url: "/pkgBase/pages/merchant_store_create/merchant_store_create",
          fail: () => {
            this.enteringStore = false
            wx.navigateTo({
              url: "/pkgBase/pages/merchant_store_create/merchant_store_create"
            })
          }
        })
        return
      }

      if (sourceStores.length === 1) {
        const onlyStore = sourceStores[0]
        const storeId = normalizeText(onlyStore.merchantId || onlyStore.merchant_id || onlyStore.storeId || onlyStore.store_id)
        if (storeId) {
          this.enteringStore = true
          await this.activateStoreSubject(onlyStore, storeId)
          setPartnerOnboardingFlow(false)
          wx.redirectTo({
            url: "/pkg/base/hunter_center/hunter_center?scene=self",
            fail: () => {
              this.enteringStore = false
            }
          })
          return
        }
      }
    }

    if (priorityStore && priorityStore.merchantId) {
      await this.activateStoreSubject(priorityStore, priorityStore.merchantId)
    }

    this.setData({
      storeList,
      sourceStoreList: sourceStores,
      storesLoaded: true,
      allowMultiStoreDisplay,
      hiddenStoreCount: Math.max(0, sourceStores.length - storeList.length)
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

  handleCreateTap() {
    if (!this.data.allowMultiStoreDisplay && this.data.storeList.length > 0) {
      this.vibrateLight()
      wx.showModal({
        title: "暂不能新建会员店",
        content: "测试阶段，一个 FC-ID 只能创建 / 管理一个会员店。",
        showCancel: false,
        confirmText: "我知道了"
      })
      return
    }

    this.vibrateLight()
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_store_create/merchant_store_create"
    })
  },

  handleWorkspaceModuleTap(e) {
    const type = normalizeText(e.currentTarget.dataset.type)
    this.vibrateLight()

    if (type === "store") {
      wx.pageScrollTo({
        selector: "#merchant-store-section",
        duration: 240
      })
      return
    }

    wx.showToast({
      title: "下一步开放",
      icon: "none"
    })
  },

  async handleStoreTap(e) {
    if (this.enteringStore) return

    const storeId = e.currentTarget.dataset.id || ""
    if (!storeId) return

    this.enteringStore = true
    const sourceStore = (this.data.sourceStoreList || this.data.storeList || []).find(item => {
      return normalizeText(item.merchantId || item.merchant_id || item.storeId || item.store_id) === normalizeText(storeId)
    }) || { merchantId: storeId, storeId }
    await this.activateStoreSubject(sourceStore, storeId)
    setPartnerOnboardingFlow(false)
    wx.redirectTo({
      url: "/pkg/base/hunter_center/hunter_center?scene=self",
      fail: () => {
        this.enteringStore = false
      }
    })
  }
})
