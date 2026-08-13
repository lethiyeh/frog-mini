const db = wx.cloud.database()

const NICKNAMES_COLLECTION = "fc_nicknames"
const TOUCH_LOGS_COLLECTION = "fc_touch_logs"
const SYSTEM_COLLECTION = "fc_system"
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const COUNTER_DOC_ID = "fc_counter"
const ROOT_FC_ID = "FC-000001"
const NPC_INTRO_SEEN_KEY = "register_npc_intro_seen"
const FORCE_VISITOR_MODE_KEY = "fc_force_visitor_mode"
const LOCAL_LOGGED_OUT_KEY = "fc_logged_out"
const NPC_INTRO_STARTUP_AUDIO = "/audio/opc-startup-logo.mp3"
const INTRO_ACTION_AUDIO = "/audio/npc-dialogue-blip.mp3"
const PARTNER_AFTER_LOGIN_URL = "/pkg/base/hunter_center/hunter_center?scene=self"
const activeSubjectService = require("../../../shared/services/active-subject-service")
const guestProfileService = require("../../../shared/services/guest-profile-service")
const userStateService = require("../../../shared/services/user-state-service")

function normalizePartnerText(value) {
  return String(value || "").trim()
}

function getSafeStoredFcIdForPartner() {
  if (normalizePartnerText(wx.getStorageSync("guest_id"))) return ""
  const fcId = normalizePartnerText(wx.getStorageSync("fc_id")).toUpperCase()
  return fcId
}

function normalizePartnerEntity(item = {}) {
  return {
    entId: normalizePartnerText(item.ent_id || item.entId),
    enterpriseName: normalizePartnerText(item.enterprise_name || item.enterpriseName),
    unifiedSocialCreditCode: normalizePartnerText(item.unified_social_credit_code || item.unifiedSocialCreditCode),
    role: normalizePartnerText(item.role),
    status: normalizePartnerText(item.status) || "active",
    operatorOpenid: normalizePartnerText(item.operator_openid || item.operatorOpenid),
    fcId: normalizePartnerText(item.fc_id || item.fcId),
    guestId: normalizePartnerText(item.guest_id || item.guestId || item.operator_guest_id || item.operatorGuestId || item.created_by_guest_id || item.createdByGuestId),
    operatorGuestId: normalizePartnerText(item.operator_guest_id || item.operatorGuestId || item.guest_id || item.guestId || item.created_by_guest_id || item.createdByGuestId),
    createdByGuestId: normalizePartnerText(item.created_by_guest_id || item.createdByGuestId)
  }
}

async function loginMerchantEntityByCreditCode(payload = {}) {
  const response = await wx.cloud.callFunction({
    name: "merchant_entity_service",
    data: {
      action: "loginByCreditCode",
      unifiedSocialCreditCode: normalizePartnerText(payload.unifiedSocialCreditCode).toUpperCase(),
      enterpriseLoginPassword: String(payload.enterpriseLoginPassword || ""),
      fcId: getSafeStoredFcIdForPartner(),
      guestId: normalizePartnerText(wx.getStorageSync("guest_id"))
    }
  })
  const result = (response && response.result) || {}

  if (!result.ok) {
    const error = new Error(result.message || "合作商家登录失败")
    error.code = result.code || ""
    throw error
  }

  return normalizePartnerEntity(result.entity || {})
}

async function resetMerchantEntityPasswordByCreditCode(payload = {}) {
  const response = await wx.cloud.callFunction({
    name: "merchant_entity_service",
    data: {
      action: "resetPasswordByCreditCode",
      unifiedSocialCreditCode: normalizePartnerText(payload.unifiedSocialCreditCode).toUpperCase(),
      newPassword: String(payload.newPassword || ""),
      legalAuthorizationPassword: String(payload.legalAuthorizationPassword || ""),
      fcId: getSafeStoredFcIdForPartner(),
      guestId: normalizePartnerText(wx.getStorageSync("guest_id"))
    }
  })
  const result = (response && response.result) || {}

  if (!result.ok) {
    const error = new Error(result.message || "企业密码重设失败")
    error.code = result.code || ""
    throw error
  }

  return normalizePartnerEntity(result.entity || {})
}

async function listMyMerchantEntitiesForPersonalLogin() {
  const response = await wx.cloud.callFunction({
    name: "merchant_entity_service",
    data: {
      action: "listMine",
      fcId: getSafeStoredFcIdForPartner(),
      guestId: normalizePartnerText(wx.getStorageSync("guest_id")),
      allowOpenidOperator: false
    }
  })
  const result = (response && response.result) || {}

  if (!result.ok) return []

  return (Array.isArray(result.entities) ? result.entities : [])
    .map(normalizePartnerEntity)
    .filter(item => item && item.entId && item.enterpriseName)
}

// internal_test: 内测期，用户绑定和商户绑定都持续有效，bind_expire_time = null，不计算 30/90 天
// public_launch: 公开期，新绑定按规则写入有效期
// 普通用户 30 天，宝藏商户 90 天
// 存量内测绑定公开时需要单独迁移，从 public_launch_date 开始计算有效期
const PUBLIC_LAUNCH_START_AT = new Date("2027-01-01T00:00:00+08:00").getTime()
const SYSTEM_STAGE = Date.now() >= PUBLIC_LAUNCH_START_AT ? "public_launch" : "internal_test"
const DEFAULT_BIND_SOURCE = "share_entry"
const BIND_VALID_DAYS = {
  user: 30,
  merchant: 90
}
const DEFAULT_AFTER_REGISTER_URL = "/pages/bubble/bubble"
const REGISTER_MODE_LANDING = "landing"
const REGISTER_MODE_CREATE = "create"
const REGISTER_MODE_EXISTING = "existing"
const REGISTER_MODE_BASIC = "basic"
const FALLBACK_AFTER_REDIRECT_URL = "/pages/base/base"
const REGISTER_REDIRECT_ALLOWLIST = [
  "/pkgBase/pages/merchant_store_create/merchant_store_create",
  "/pkgBase/pages/merchant_apply_form/merchant_apply_form",
  "/pkgBase/pages/merchant_store_list/merchant_store_list",
  "/pkg/base/hunter_center/hunter_center",
  "/pkg/base/invite/invite"
]

Page({
  data: {
    nickname: "",
    loginPassword: "",
    confirmPassword: "",
    inviterName: "",
    agreeChecked: false,
    loading: false,
    inviterId: "",
    rootPreviewMode: false,
    rootExpectedNickname: "",
    existingIdentityMode: false,
    existingLoginType: "opc",
    partnerEntityOptions: [],
    partnerCreditCode: "",
    partnerLoginPassword: "",
    partnerConfirmPassword: "",
    partnerLegalAuthorizationPassword: "",
    partnerResetPasswordMode: false,
    existingPasswordSet: false,
    resetPasswordMode: false,
    accountRecoveryStep: "verify",
    recoveryRealname: "",
    recoveryIdNumber: "",
    recoveryMobile: "",
    booting: true,
    showNpcIntro: false,
    noInviteMode: false,
    basicCreateMode: false,
    registerRedirect: "",
    registerReturnUrl: "",
    registerBlocked: false,
    registerBlockedTitle: "",
    registerBlockedDesc: "",
    phoneCode: "",
    phoneMasked: "",
    phoneBindStatus: "idle",
    identityInfoDrawerVisible: false,
    identityInfoDrawerTitle: "",
    identityInfoDrawerDesc: "",
    registerMode: REGISTER_MODE_LANDING,
    activeRegisterField: ""
  },

  async onLoad(options = {}) {
    const registerRedirect = this.normalizeRegisterRedirect(options.redirect)
    const registerReturnUrl = this.normalizeRegisterReturnUrl(options.returnUrl)
    const registerMode = this.normalizeRegisterMode(options.mode)
    const forceCreateMode = registerMode === REGISTER_MODE_CREATE

    this.registerRedirect = registerRedirect
    this.registerReturnUrl = registerReturnUrl
    this.setData({
      registerRedirect,
      registerReturnUrl,
      registerMode,
      existingIdentityMode: registerMode === REGISTER_MODE_EXISTING,
      agreeChecked: registerMode === REGISTER_MODE_EXISTING,
      nickname: registerMode === REGISTER_MODE_EXISTING ? this.readLastPersonalNickname() : this.data.nickname
    })

    const canUseCachedIdentity = registerMode !== REGISTER_MODE_CREATE &&
      registerMode !== REGISTER_MODE_BASIC &&
      registerMode !== REGISTER_MODE_EXISTING

    if (canUseCachedIdentity && this.hasCachedEntitySubject()) {
      this.goPartnerAfterCachedLogin()
      return
    }

    if (canUseCachedIdentity && this.hasCachedIdentity()) {
      this.navigateAfterRegisterSuccess()
      return
    }

    const pendingInviteContext = this.getPendingInviteContext()
    const inviterId = pendingInviteContext.inviterId
    const hasValidInviteSource = this.hasValidInviteSource(pendingInviteContext)

    if (forceCreateMode && !hasValidInviteSource) {
      this.enterBasicCreateMode()
      return
    }

    if (
      !inviterId &&
      !this.data.rootPreviewMode &&
      !this.data.existingIdentityMode &&
      registerMode !== REGISTER_MODE_LANDING &&
      !forceCreateMode
    ) {
      this.blockRegister(
        "需要邀请才能创建账号",
        "你可以先逛公开内容。等拿到有效邀请后，再回来创建正式身份。"
      )
      return
    }

    this.setData({
      inviterId
    })

    if (!inviterId && registerMode === REGISTER_MODE_LANDING) {
      this.showNpcIntroWithSound()
      return
    }

    if (!inviterId && forceCreateMode) {
      this.enterBasicCreateMode()
      return
    }

    if (!inviterId && this.data.rootPreviewMode) {
      await this.loadRootExpectedNickname()
      this.prepareNpcIntro()
      return
    }

    if (!inviterId && this.data.existingIdentityMode) {
      this.prepareNpcIntro()
      return
    }

    try {
      const res = await db.collection(NICKNAMES_COLLECTION)
        .where({
          fc_id: inviterId
        })
        .get()

      if (res.data && res.data.length > 0) {
        this.setData({
          inviterName: res.data[0].nickname || ""
        })
        this.prepareNpcIntro()
      } else {
        this.blockRegister(
          "邀请暂时不可用",
          "这条邀请没有找到对应成员。你可以先逛公开内容，稍后从新的邀请入口进入。"
        )
      }
    } catch (err) {
      console.error("读取邀请人失败：", err)
      this.blockRegister(
        "邀请信息没有准备好",
        "网络可能有点忙。你可以先逛公开内容，或者稍后重新打开邀请入口。"
      )
    }
  },

  onUnload() {
    this.destroyNpcIntroStartupAudio()
    this.destroyIntroActionAudio()
  },

  onInput(e) {
    this.setData({
      nickname: e.detail.value || ""
    })
  },

  onFieldFocus(e) {
    const field = e && e.currentTarget && e.currentTarget.dataset
      ? String(e.currentTarget.dataset.field || "")
      : ""
    this.setData({
      activeRegisterField: field
    })
  },

  onFieldBlur() {
    this.setData({
      activeRegisterField: ""
    })
  },

  onPasswordInput(e) {
    this.setData({
      loginPassword: e.detail.value || ""
    })
  },

  onConfirmPasswordInput(e) {
    this.setData({
      confirmPassword: e.detail.value || ""
    })
  },

  onRecoveryRealnameInput(e) {
    this.setData({
      recoveryRealname: e.detail.value || ""
    })
  },

  onRecoveryIdNumberInput(e) {
    this.setData({
      recoveryIdNumber: e.detail.value || ""
    })
  },

  onRecoveryMobileInput(e) {
    this.setData({
      recoveryMobile: e.detail.value || ""
    })
  },

  onPartnerCreditCodeInput(e) {
    this.setData({
      partnerCreditCode: e.detail.value || ""
    })
  },

  onPartnerCreditCodeBlur(e) {
    this.setData({
      partnerCreditCode: this.normalizeText(e.detail.value).toUpperCase(),
      activeRegisterField: ""
    })
  },

  onPartnerLoginPasswordInput(e) {
    this.setData({
      partnerLoginPassword: e.detail.value || ""
    })
  },

  onPartnerConfirmPasswordInput(e) {
    this.setData({
      partnerConfirmPassword: e.detail.value || ""
    })
  },

  onPartnerLegalAuthorizationPasswordInput(e) {
    this.setData({ partnerLegalAuthorizationPassword: e.detail.value || "" })
  },

  readLastPersonalNickname() {
    try {
      return (
        this.normalizeText(wx.getStorageSync("last_personal_login_nickname")) ||
        this.normalizeText(wx.getStorageSync("fc_nickname")) ||
        this.normalizeText(wx.getStorageSync("guest_nickname")) ||
        this.normalizeText(wx.getStorageSync("fc_profile_nickname"))
      )
    } catch (error) {
      return ""
    }
  },

  async handleGetPhoneNumber(e) {
    const detail = (e && e.detail) || {}
    const code = this.normalizeText(detail.code)

    if (!code) {
      this.setData({
        phoneCode: "",
        phoneMasked: "",
        phoneBindStatus: "skipped"
      })

      wx.showToast({
        title: "可以稍后再绑定手机号",
        icon: "none"
      })
      return
    }

    this.setData({
      phoneCode: code,
      phoneMasked: "已授权，点下方创建账号完成注册",
      phoneBindStatus: "authorized"
    })

    const currentOpenid = await this.ensureCurrentOpenid()
    const existingUser = await this.findExistingNicknameByOpenid(currentOpenid)

    if (existingUser && existingUser.fc_id) {
      wx.showToast({
        title: "已识别账号",
        icon: "success"
      })
      this.finishExistingIdentity(existingUser)
      return
    }

    wx.showToast({
      title: "继续填写并创建账号",
      icon: "none"
    })
  },

  getWechatProfile() {
    return new Promise((resolve, reject) => {
      if (wx.getUserProfile) {
        wx.getUserProfile({
          desc: "用于设置 FC-ID 昵称",
          success: resolve,
          fail: reject
        })
        return
      }

      wx.getUserInfo({
        success: resolve,
        fail: reject
      })
    })
  },

  async isNicknameTaken(nickname) {
    const safeNickname = this.normalizeText(nickname)
    if (!safeNickname) return false

    const res = await db.collection(NICKNAMES_COLLECTION)
      .where({
        nickname: safeNickname
      })
      .limit(1)
      .get()

    const list = Array.isArray(res.data) ? res.data : []
    return list.length > 0
  },

  vibrateAction() {
    wx.vibrateShort({
      type: "light",
      fail: () => {
        wx.vibrateShort()
      }
    })
  },

  tapExistingAccountEntry() {
    this.vibrateAction()
    this.playIntroActionAudio()
    this.switchToExistingLoginMode()
  },

  openOpcInfoDrawer() {
    this.openIdentityInfoDrawer(
      "OPC",
      "适合以 OPC 身份，寻找与企业合作的机会。"
    )
  },

  openPartnerInfoDrawer() {
    this.openIdentityInfoDrawer(
      "合作商家",
      "适合以企业身份，寻找与 OPC 合作的机会。"
    )
  },

  openIdentityInfoDrawer(title, desc) {
    this.vibrateAction()
    this.setData({
      identityInfoDrawerVisible: true,
      identityInfoDrawerTitle: title || "",
      identityInfoDrawerDesc: desc || ""
    })
  },

  closeIdentityInfoDrawer() {
    this.setData({
      identityInfoDrawerVisible: false
    })
  },

  stopIdentityInfoDrawerTap() {},

  goPartnerEntryFromIntro() {
    if (!this.data.rootPreviewMode) {
      wx.setStorageSync(NPC_INTRO_SEEN_KEY, true)
    }

    this.vibrateAction()
    wx.navigateTo({
          url: "/pkgBase/pages/merchant_apply_form/merchant_apply_form",
          fail: () => {
            wx.showToast({
          title: "合作商家入驻下一步开放",
          icon: "none"
        })
      }
    })
  },

  async enterResetPasswordMode() {
    if (this.data.loading) return

    wx.vibrateShort({
      type: "medium",
      fail: () => {
        wx.vibrateShort()
      }
    })

    this.setData({
      existingPasswordSet: true,
      resetPasswordMode: true,
      accountRecoveryStep: "verify",
      loginPassword: "",
      confirmPassword: "",
      recoveryRealname: "",
      recoveryIdNumber: "",
      recoveryMobile: ""
    })
  },

  exitResetPasswordMode() {
    this.setData({
      resetPasswordMode: false,
      accountRecoveryStep: "verify",
      loginPassword: "",
      confirmPassword: "",
      recoveryRealname: "",
      recoveryIdNumber: "",
      recoveryMobile: ""
    })
  },

  enterPartnerResetPasswordMode() {
    this.vibrateAction()
    this.setData({
      partnerResetPasswordMode: true,
      partnerLoginPassword: "",
      partnerConfirmPassword: "",
      partnerLegalAuthorizationPassword: ""
    })
  },

  exitPartnerResetPasswordMode() {
    this.setData({
      partnerResetPasswordMode: false,
      partnerLoginPassword: "",
      partnerConfirmPassword: "",
      partnerLegalAuthorizationPassword: ""
    })
  },

  async switchToExistingLoginMode() {
    this.setData({
      showNpcIntro: false,
      existingIdentityMode: true,
      existingLoginType: "opc",
      nickname: this.readLastPersonalNickname(),
      partnerEntityOptions: [],
      partnerCreditCode: "",
      partnerLoginPassword: "",
      partnerConfirmPassword: "",
      partnerResetPasswordMode: false,
      noInviteMode: false,
      basicCreateMode: false,
      registerMode: REGISTER_MODE_EXISTING,
      resetPasswordMode: false,
      phoneCode: "",
      phoneMasked: "",
      phoneBindStatus: "idle",
      loginPassword: "",
      confirmPassword: "",
      agreeChecked: true
    })

  },

  switchExistingLoginType(e) {
    const loginType = this.normalizeText(e && e.currentTarget && e.currentTarget.dataset.type)
    if (loginType !== "opc" && loginType !== "partner") return

    this.vibrateAction()
    this.setData({
      existingLoginType: loginType,
      nickname: loginType === "opc" ? this.readLastPersonalNickname() : this.data.nickname,
      partnerEntityOptions: [],
      partnerCreditCode: "",
      partnerLoginPassword: "",
      partnerConfirmPassword: "",
      partnerResetPasswordMode: false,
      resetPasswordMode: false,
      loginPassword: "",
      confirmPassword: ""
    })
  },

  async submitPartnerLogin() {
    if (this.data.partnerResetPasswordMode) {
      await this.submitPartnerResetPassword()
      return
    }

    if (this.data.loading) return
    const unifiedSocialCreditCode = this.normalizeText(this.data.partnerCreditCode).toUpperCase()
    const enterpriseLoginPassword = String(this.data.partnerLoginPassword || "").trim()

    if (!unifiedSocialCreditCode) {
      wx.showToast({
        title: "请输入统一社会信用代码",
        icon: "none"
      })
      return
    }

    if (!enterpriseLoginPassword) {
      wx.showToast({
        title: "请输入企业登录密码",
        icon: "none"
      })
      return
    }

    if (enterpriseLoginPassword.length < 6 || enterpriseLoginPassword.length > 24) {
      wx.showToast({
        title: "企业密码需为6-24位",
        icon: "none"
      })
      return
    }

    if (!this.data.agreeChecked) {
      wx.showToast({
        title: "请先同意社区规则",
        icon: "none"
      })
      return
    }

    this.setData({ loading: true })

    try {
      const entity = await loginMerchantEntityByCreditCode({
        unifiedSocialCreditCode,
        enterpriseLoginPassword
      })
      this.setData({
        partnerEntityOptions: []
      })
      this.enterPartnerEntity(entity)
    } catch (err) {
      console.error("合作商家登录失败：", err)
      if (err && err.code === "PASSWORD_NOT_SET") {
        this.enterPartnerResetPasswordMode()
        wx.showToast({
          title: "请先设置企业密码",
          icon: "none"
        })
        return
      }

      if (err && err.code === "OPERATOR_NOT_AUTHORIZED") {
        wx.showModal({
          title: "暂未授权",
          content: err.message || "当前微信暂未被授权管理该企业，请联系管理员添加操作人。",
          showCancel: false
        })
        return
      }

      wx.showToast({
        title: (err && err.message) || "合作商家登录失败",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  async submitPartnerResetPassword() {
    if (this.data.loading) return
    const unifiedSocialCreditCode = this.normalizeText(this.data.partnerCreditCode).toUpperCase()
    const newPassword = String(this.data.partnerLoginPassword || "").trim()
    const confirmPassword = String(this.data.partnerConfirmPassword || "").trim()
    const legalAuthorizationPassword = String(this.data.partnerLegalAuthorizationPassword || "").trim()

    if (!unifiedSocialCreditCode) {
      wx.showToast({
        title: "请输入统一社会信用代码",
        icon: "none"
      })
      return
    }

    if (!newPassword) {
      wx.showToast({
        title: "请设置企业新密码",
        icon: "none"
      })
      return
    }

    if (!legalAuthorizationPassword || legalAuthorizationPassword.length < 6 || legalAuthorizationPassword.length > 24) {
      wx.showToast({ title: "请输入6-24位法人授权密码", icon: "none" })
      return
    }

    if (newPassword.length < 6 || newPassword.length > 24) {
      wx.showToast({
        title: "企业密码需为6-24位",
        icon: "none"
      })
      return
    }

    if (newPassword !== confirmPassword) {
      wx.showToast({
        title: "两次密码不一致",
        icon: "none"
      })
      return
    }

    this.setData({ loading: true })

    try {
      await resetMerchantEntityPasswordByCreditCode({
        unifiedSocialCreditCode,
        newPassword,
        legalAuthorizationPassword
      })
      this.setData({
        partnerResetPasswordMode: false,
        partnerCreditCode: unifiedSocialCreditCode,
        partnerLoginPassword: "",
        partnerConfirmPassword: "",
        partnerLegalAuthorizationPassword: ""
      })

      wx.showToast({
        title: "已重设，请重新登录",
        icon: "success"
      })
    } catch (err) {
      console.error("企业密码重设失败：", err)
      wx.showModal({
        title: "重设失败",
        content: (err && err.message) || "企业密码重设失败，请稍后重试",
        showCancel: false
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  async submitPrimaryAction() {
    if (this.data.existingIdentityMode && this.data.existingLoginType === "partner") {
      if (this.data.partnerResetPasswordMode) {
        await this.submitPartnerResetPassword()
        return
      }

      await this.submitPartnerLogin()
      return
    }

    await this.submitRegister()
  },

  selectPartnerEntity(e) {
    const entId = this.normalizeText(e && e.currentTarget && e.currentTarget.dataset.entId)
    const list = Array.isArray(this.data.partnerEntityOptions) ? this.data.partnerEntityOptions : []
    const entity = list.find(item => item && item.entId === entId)
    if (!entity) return

    this.vibrateAction()
    this.enterPartnerEntity(entity)
  },

  async enterPartnerEntity(entity) {
    const subject = activeSubjectService.buildEntitySubject(entity)
    if (!subject) {
      wx.showToast({
        title: "企业身份信息不完整",
        icon: "none"
      })
      return
    }

    activeSubjectService.writeActiveSubject(subject)
    try {
      await activeSubjectService.writeCloudActiveSubject(subject)
    } catch (error) {
      console.warn("企业登录后同步当前身份失败：", error)
    }
    wx.setStorageSync("current_ent_id", subject.entId)
    this.clearLocalLogoutFlag()
    this.clearPendingBindStorage()

    wx.reLaunch({
      url: PARTNER_AFTER_LOGIN_URL,
      fail: () => {
        wx.redirectTo({
          url: PARTNER_AFTER_LOGIN_URL,
          fail: () => {
            wx.showToast({
              title: "会员店入口暂不可用",
              icon: "none"
            })
          }
        })
      }
    })
  },

  switchToCreateMode() {
    if (!this.hasValidInviteSource()) {
      this.enterBasicCreateMode()
      return
    }

    this.setData({
      existingIdentityMode: false,
      noInviteMode: false,
      basicCreateMode: false,
      registerMode: REGISTER_MODE_CREATE,
      resetPasswordMode: false,
      loginPassword: "",
      confirmPassword: ""
    })
  },

  prepareNpcIntro() {
    const hasSeenIntro = wx.getStorageSync(NPC_INTRO_SEEN_KEY) === true
    const shouldShowIntro = this.data.rootPreviewMode || !hasSeenIntro

    this.setData({
      booting: false,
      showNpcIntro: shouldShowIntro
    }, () => {
      if (shouldShowIntro) {
        this.playNpcIntroStartupAudio()
      }
    })
  },

  showNpcIntroWithSound(nextData = {}) {
    this.setData({
      ...nextData,
      booting: false,
      showNpcIntro: true
    }, () => {
      this.playNpcIntroStartupAudio()
    })
  },

  playNpcIntroStartupAudio() {
    this.destroyNpcIntroStartupAudio()

    const audio = wx.createInnerAudioContext()
    this.npcIntroStartupAudio = audio
    audio.src = NPC_INTRO_STARTUP_AUDIO
    audio.volume = 0.72

    const release = () => {
      if (this.npcIntroStartupAudio !== audio) return
      this.destroyNpcIntroStartupAudio()
    }

    audio.onEnded(release)
    audio.onError(release)
    audio.play()
  },

  destroyNpcIntroStartupAudio() {
    if (!this.npcIntroStartupAudio) return

    this.npcIntroStartupAudio.destroy()
    this.npcIntroStartupAudio = null
  },

  playIntroActionAudio() {
    this.destroyIntroActionAudio()
    if (!wx || typeof wx.createInnerAudioContext !== "function") return

    try {
      const audio = wx.createInnerAudioContext()
      this.introActionAudio = audio
      audio.src = INTRO_ACTION_AUDIO
      audio.volume = 0.15
      audio.obeyMuteSwitch = true

      const release = () => {
        if (this.introActionAudio !== audio) return
        this.destroyIntroActionAudio()
      }

      audio.onEnded(release)
      audio.onError(release)
      audio.play()
    } catch (error) {
      this.destroyIntroActionAudio()
    }
  },

  destroyIntroActionAudio() {
    if (!this.introActionAudio) return

    try {
      this.introActionAudio.destroy()
    } catch (error) {
      // Audio feedback must not block entry navigation.
    }
    this.introActionAudio = null
  },

  dismissNpcIntro() {
    if (!this.data.rootPreviewMode) {
      wx.setStorageSync(NPC_INTRO_SEEN_KEY, true)
    }

    wx.vibrateShort({
      type: "medium",
      fail: () => {
        wx.vibrateShort()
      }
    })

    this.setData({
      showNpcIntro: false
    })
  },

  goCreateIdentityFromIntro() {
    if (!this.data.rootPreviewMode) {
      wx.setStorageSync(NPC_INTRO_SEEN_KEY, true)
    }

    this.vibrateAction()
    this.playIntroActionAudio()

    if (!this.hasValidInviteSource()) {
      this.enterBasicCreateMode()
      return
    }

    this.setData({
      showNpcIntro: false,
      noInviteMode: false,
      registerMode: REGISTER_MODE_CREATE
    })
  },

  enterBasicCreateMode() {
    wx.vibrateShort({
      type: "medium",
      fail: () => {
        wx.vibrateShort()
      }
    })

    this.setData({
      showNpcIntro: false,
      noInviteMode: false,
      basicCreateMode: true,
      registerBlocked: false,
      existingIdentityMode: false,
      resetPasswordMode: false,
      registerMode: REGISTER_MODE_BASIC,
      nickname: "",
      loginPassword: "",
      confirmPassword: "",
      phoneCode: "",
      phoneMasked: "",
      phoneBindStatus: "idle"
    })
  },

  toggleAgree() {
    this.setData({
      agreeChecked: !this.data.agreeChecked
    })
  },

  openRules() {
    wx.navigateTo({
      url: "/pkg/rules/rules_detail/rules_detail"
    })
  },

  goBack() {
    if (this.data.partnerResetPasswordMode) {
      this.exitPartnerResetPasswordMode()
      return
    }

    if (this.data.resetPasswordMode) {
      this.exitResetPasswordMode()
      return
    }

    if (this.data.basicCreateMode || this.data.registerMode === REGISTER_MODE_CREATE) {
      this.showNpcIntroWithSound({
        noInviteMode: false,
        basicCreateMode: false,
        existingIdentityMode: false,
        resetPasswordMode: false,
        registerMode: REGISTER_MODE_LANDING,
        loginPassword: "",
        confirmPassword: "",
        phoneCode: "",
        phoneMasked: "",
        phoneBindStatus: "idle"
      })
      return
    }

    if (this.data.existingIdentityMode && !this.data.rootPreviewMode) {
      this.showNpcIntroWithSound({
        noInviteMode: false,
        basicCreateMode: false,
        existingIdentityMode: false,
        resetPasswordMode: false,
        registerMode: REGISTER_MODE_LANDING,
        loginPassword: "",
        confirmPassword: "",
        phoneCode: "",
        phoneMasked: "",
        phoneBindStatus: "idle"
      })
      return
    }

    if (this.data.noInviteMode) {
      this.showNpcIntroWithSound({
        noInviteMode: false,
        basicCreateMode: false,
        existingIdentityMode: false,
        resetPasswordMode: false,
        registerMode: REGISTER_MODE_LANDING,
        loginPassword: "",
        confirmPassword: "",
        phoneCode: "",
        phoneMasked: "",
        phoneBindStatus: "idle"
      })
      return
    }

    if (
      !this.data.showNpcIntro &&
      !this.data.registerBlocked &&
      !this.data.noInviteMode &&
      !this.data.rootPreviewMode &&
      !this.data.inviterId
    ) {
      this.showNpcIntroWithSound({
        existingIdentityMode: false,
        basicCreateMode: false,
        resetPasswordMode: false,
        registerMode: REGISTER_MODE_LANDING,
        loginPassword: "",
        confirmPassword: "",
        phoneCode: "",
        phoneMasked: "",
        phoneBindStatus: "idle"
      })
      return
    }

    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack({
        delta: 1
      })
      return
    }

    this.goRegisterReturnUrl()
  },

  blockRegister(title, desc) {
    this.setData({
      booting: false,
      showNpcIntro: false,
      noInviteMode: false,
      basicCreateMode: false,
      registerBlocked: true,
      registerBlockedTitle: title || "暂时不能创建身份",
      registerBlockedDesc: desc || "请通过有效邀请入口进入后再创建账号。"
    })
  },

  enterNoInviteMode() {
    this.setData({
      booting: false,
      showNpcIntro: false,
      noInviteMode: false,
      basicCreateMode: true,
      registerBlocked: false,
      existingIdentityMode: false,
      resetPasswordMode: false,
      registerMode: REGISTER_MODE_BASIC,
      nickname: "",
      loginPassword: "",
      confirmPassword: "",
      phoneCode: "",
      phoneMasked: "",
      phoneBindStatus: "idle"
    })
  },

  getPendingInviteContext() {
    return {
      inviterId: this.normalizeText(this.data.inviterId || wx.getStorageSync("pending_inviter_id")),
      pendingTouchRecordId: this.normalizeText(wx.getStorageSync("pending_touch_record_id"))
    }
  },

  hasValidInviteSource(context) {
    const pendingContext = context || this.getPendingInviteContext()
    return !!(pendingContext.inviterId && pendingContext.pendingTouchRecordId)
  },

  generateGuestId() {
    const timestamp = Date.now()
    const randomCode = Math.random().toString(36).slice(2, 8).toUpperCase().padEnd(6, "0")
    return `GUEST-${timestamp}-${randomCode}`
  },

  getOrCreateGuestId() {
    const savedGuestId = this.normalizeText(wx.getStorageSync(activeSubjectService.GUEST_ID_STORAGE_KEY))
    if (savedGuestId) return savedGuestId

    const guestId = this.generateGuestId()
    wx.setStorageSync(activeSubjectService.GUEST_ID_STORAGE_KEY, guestId)
    return guestId
  },

  applyGuestIdentity(nickname = "", options = {}) {
    this.clearLocalLogoutFlag()
    this.clearPartnerIdentityCache()
    userStateService.clearCachedUserState()

    const seededGuestId = this.normalizeText(options.guestId || options.guest_id)
    const guestId = seededGuestId || this.getOrCreateGuestId()
    const guestNickname = this.normalizeText(nickname)
    const guestSubject = activeSubjectService.buildGuestSubject({ guestId })

    if (seededGuestId) {
      wx.setStorageSync(activeSubjectService.GUEST_ID_STORAGE_KEY, seededGuestId)
    }
    wx.removeStorageSync(FORCE_VISITOR_MODE_KEY)
    wx.setStorageSync("guest_mode", true)
    wx.setStorageSync("fc_id", "")
    wx.setStorageSync("fc_mid", "")
    wx.setStorageSync("fc_nickname", "")
    wx.setStorageSync("active_subject_type", "guest")
    wx.setStorageSync("active_subject_id", guestId)
    wx.setStorageSync("active_subject_name", "普通用户")
    wx.setStorageSync("guest_nickname", guestNickname)
    activeSubjectService.writeActiveSubject(guestSubject)
    if (options.syncProfile !== false) {
      guestProfileService.ensureGuestProfile(guestId, {
        nickname: guestNickname
      }).then(() => {
        return activeSubjectService.writeCloudActiveSubject(guestSubject)
      }).catch(error => {
        console.warn("确保普通用户云端档案失败：", error)
      })
    } else {
      activeSubjectService.writeCloudActiveSubject(guestSubject).catch(error => {
        console.warn("同步普通用户当前身份失败：", error)
      })
    }

    return guestId
  },

  goBrowsePublic() {
    this.applyGuestIdentity()
    this.goDefaultAfterRegister()
  },

  normalizeText(value) {
    return String(value || "").trim()
  },

  safeDecode(value) {
    let text = this.normalizeText(value)

    for (let index = 0; index < 2; index += 1) {
      try {
        const decoded = decodeURIComponent(text)
        if (decoded === text) break
        text = decoded
      } catch (err) {
        break
      }
    }

    return this.normalizeText(text)
  },

  normalizeRegisterRedirect(value) {
    const redirect = this.safeDecode(value)
    if (!redirect) return ""

    if (
      redirect.indexOf("://") !== -1 ||
      redirect.indexOf("//") === 0 ||
      redirect.indexOf("..") !== -1 ||
      redirect.charAt(0) !== "/"
    ) {
      return ""
    }

    const path = redirect.split("?")[0]
    if (REGISTER_REDIRECT_ALLOWLIST.indexOf(path) === -1) {
      return ""
    }

    return redirect
  },

  normalizeRegisterReturnUrl(value) {
    const returnUrl = this.safeDecode(value)
    if (!returnUrl) return ""

    if (
      returnUrl.indexOf("://") !== -1 ||
      returnUrl.indexOf("//") === 0 ||
      returnUrl.indexOf("..") !== -1 ||
      returnUrl.charAt(0) !== "/"
    ) {
      return ""
    }

    const path = returnUrl.split("?")[0]
    if (
      path === "/pages/register/register" ||
      path === "/pkg/base/register/register"
    ) {
      return ""
    }

    return returnUrl
  },

  normalizeRegisterMode(value) {
    const mode = this.normalizeText(value)
    if (mode === REGISTER_MODE_CREATE) return REGISTER_MODE_CREATE
    if (mode === REGISTER_MODE_EXISTING) return REGISTER_MODE_EXISTING
    if (mode === REGISTER_MODE_BASIC) return REGISTER_MODE_BASIC
    return REGISTER_MODE_LANDING
  },

  getRegisterRedirect() {
    return this.data.registerRedirect || this.registerRedirect || ""
  },

  getRegisterReturnUrl() {
    return this.data.registerReturnUrl || this.registerReturnUrl || ""
  },

  goRegisterReturnUrl() {
    const returnUrl = this.getRegisterReturnUrl()

    if (!returnUrl) {
      wx.switchTab({
        url: FALLBACK_AFTER_REDIRECT_URL
      })
      return
    }

    wx.redirectTo({
      url: returnUrl,
      fail: () => {
        wx.switchTab({
          url: returnUrl,
          fail: () => {
            wx.reLaunch({
              url: returnUrl
            })
          }
        })
      }
    })
  },

  goDefaultAfterRegister() {
    wx.reLaunch({
      url: DEFAULT_AFTER_REGISTER_URL,
      fail: () => {
        wx.switchTab({
          url: DEFAULT_AFTER_REGISTER_URL
        })
      }
    })
  },

  goPartnerAfterCachedLogin() {
    wx.reLaunch({
      url: PARTNER_AFTER_LOGIN_URL,
      fail: () => {
        wx.redirectTo({
          url: PARTNER_AFTER_LOGIN_URL,
          fail: () => {
              wx.showToast({
              title: "合作商家工作台暂不可用",
              icon: "none"
            })
          }
        })
      }
    })
  },

  goFallbackAfterRedirect() {
    wx.switchTab({
      url: FALLBACK_AFTER_REDIRECT_URL,
      fail: () => {
        this.goDefaultAfterRegister()
      }
    })
  },

  navigateAfterRegisterSuccess(delay = 0) {
    const goNext = () => {
      const redirect = this.getRegisterRedirect()

      if (!redirect) {
        this.goDefaultAfterRegister()
        return
      }

      wx.redirectTo({
        url: redirect,
        fail: () => {
          wx.navigateTo({
            url: redirect,
            fail: () => {
              this.goFallbackAfterRedirect()
            }
          })
        }
      })
    }

    if (delay > 0) {
      setTimeout(goNext, delay)
      return
    }

    goNext()
  },

  normalizeNumber(value, fallback = 0) {
    const num = Number(value)
    return Number.isFinite(num) ? num : fallback
  },

  showStepError(step, err) {
    const detail = this.formatErrorDetail(err)
    console.error(`注册失败 [${step}]：`, err)

    wx.showModal({
      title: "加入失败",
      content: `${step}\n${detail}`,
      showCancel: false
    })
  },

  formatErrorDetail(err) {
    if (!err) return "未知错误"

    if (typeof err === "string") return err

    const parts = []

    if (err.errMsg) parts.push(err.errMsg)
    if (err.message && err.message !== err.errMsg) parts.push(err.message)
    if (err.code !== undefined) parts.push(`code: ${err.code}`)

    if (parts.length > 0) {
      return parts.join(" | ")
    }

    try {
      return JSON.stringify(err)
    } catch (jsonErr) {
      return "对象错误，无法序列化"
    }
  },

  validateNickname(nickname) {
    if (!nickname) return "请输入你的昵称"
    if (/\s/.test(nickname)) return "昵称不能包含空格"
    if (nickname.length < 2) return "昵称至少2个字"
    if (nickname.length > 12) return "昵称最多12个字"

    const specialChars = nickname.match(/[^0-9a-zA-Z\u4e00-\u9fa5]/g) || []
    if (specialChars.length > 1) return "特殊字符最多1个"

    return ""
  },

  parseFcIdNumber(fcId) {
    const safeFcId = this.normalizeText(fcId)
    const match = safeFcId.match(/^FC-(\d+)$/i)
    if (!match) return 0

    const value = Number(match[1])
    return Number.isFinite(value) ? value : 0
  },

  buildFcId(num) {
    const safeNum = Number(num) || 0
    return "FC-" + String(safeNum).padStart(6, "0")
  },

  isRootIdentity(userInfo = {}) {
    const fcId = this.normalizeText(userInfo.fc_id || userInfo.fcId).toUpperCase()
    const userType = this.normalizeText(userInfo.user_type || userInfo.userType).toLowerCase()
    const role = this.normalizeText(userInfo.role).toLowerCase()
    return !!(
      userInfo.is_root ||
      userInfo.isRoot ||
      fcId === ROOT_FC_ID ||
      userType === "root" ||
      userType === "founder" ||
      role === "root" ||
      role === "founder"
    )
  },

  getRootNicknameFromStorage() {
    return this.normalizeText(wx.getStorageSync("fc_nickname"))
  },

  hasCachedIdentity() {
    try {
      if (wx.getStorageSync(LOCAL_LOGGED_OUT_KEY) === true) return false

      return !!(
        this.normalizeText(wx.getStorageSync("fc_id")) ||
        this.normalizeText(wx.getStorageSync(activeSubjectService.GUEST_ID_STORAGE_KEY)) ||
        wx.getStorageSync("guest_mode") === true
      )
    } catch (err) {
      return false
    }
  },

  hasCachedEntitySubject() {
    try {
      if (wx.getStorageSync(LOCAL_LOGGED_OUT_KEY) === true) return false

      const subject = activeSubjectService.readActiveSubject()
      return !!(
        subject &&
        subject.subjectType === "entity" &&
        (subject.entId || subject.subjectId)
      )
    } catch (err) {
      return false
    }
  },

  clearLocalLogoutFlag() {
    try {
      wx.removeStorageSync(LOCAL_LOGGED_OUT_KEY)
    } catch (err) {
      // Ignore storage cleanup failures.
    }
  },

  clearPartnerIdentityCache() {
    try {
      wx.removeStorageSync("last_entity_active_subject")
      wx.removeStorageSync("current_ent_id")
      wx.removeStorageSync("pkgbase_current_merchant_id")
      wx.removeStorageSync("fc_current_store_id")
    } catch (err) {
      // Ignore storage cleanup failures.
    }
  },

  async loadRootExpectedNickname() {
    const storedNickname = this.getRootNicknameFromStorage()

    try {
      const res = await db.collection(NICKNAMES_COLLECTION)
        .where({
          fc_id: ROOT_FC_ID
        })
        .limit(1)
        .get()

      const list = Array.isArray(res.data) ? res.data : []
      const rootUser = list[0] || null
      const rootNickname = this.normalizeText(rootUser && rootUser.nickname)

      if (rootNickname) {
        wx.setStorageSync("fc_nickname", rootNickname)
        this.setData({ rootExpectedNickname: rootNickname })
      }

      return rootNickname
    } catch (err) {
      console.warn("读取根节点昵称失败：", err)
    }

    if (storedNickname) {
      this.setData({ rootExpectedNickname: storedNickname })
      return storedNickname
    }

    return ""
  },

  validateLoginPassword(password, setupMode = false) {
    if (!password) return setupMode ? "请设置登录密码" : "请输入登录密码"
    if (/\s/.test(password)) return "登录密码不能包含空格"
    if (password.length < 6) return "登录密码至少6位"
    if (password.length > 24) return "登录密码最多24位"
    return ""
  },

  saveExistingIdentity(userInfo, openid) {
    this.clearLocalLogoutFlag()
    userStateService.clearCachedUserState()

    const guestId = this.normalizeText(userInfo && (userInfo.guest_id || userInfo.guestId))
    const fcId = this.normalizeText(userInfo && (userInfo.fc_id || userInfo.fcId))
    if (!fcId && guestId) {
      this.saveExistingGuestIdentity(userInfo, openid)
      return
    }

    const isRoot = this.isRootIdentity(userInfo)
    wx.removeStorageSync(FORCE_VISITOR_MODE_KEY)
    wx.setStorageSync("guest_mode", false)
    if (guestId) {
      wx.setStorageSync(activeSubjectService.GUEST_ID_STORAGE_KEY, guestId)
    } else {
      wx.removeStorageSync(activeSubjectService.GUEST_ID_STORAGE_KEY)
      wx.removeStorageSync("guest_nickname")
    }
    wx.setStorageSync("fc_openid", openid || wx.getStorageSync("fc_openid") || "")
    wx.setStorageSync("fc_mid", userInfo._id || "")
    wx.setStorageSync("fc_id", fcId)
    wx.setStorageSync("fc_nickname", userInfo.nickname || "")
    wx.setStorageSync("user_type", userInfo.user_type || "user")
    wx.setStorageSync("is_root", isRoot)
    wx.setStorageSync("password_set", !!userInfo.password_set)
    wx.setStorageSync("current_upline_id", userInfo.current_upline_id || "")
    wx.setStorageSync("active_subject_type", "personal")
    wx.setStorageSync("active_subject_id", fcId)
    wx.setStorageSync("active_subject_name", userInfo.nickname || "个人身份")
    activeSubjectService.writeActiveSubject(activeSubjectService.buildPersonalSubject({
      fcId,
      nickname: userInfo.nickname || ""
    }))
  },

  async restorePartnerSubjectAfterPersonalLogin() {
    const fcId = this.normalizeText(wx.getStorageSync("fc_id"))
    const guestId = this.normalizeText(wx.getStorageSync("guest_id"))
    if (!fcId && !guestId) return

    wx.removeStorageSync("last_entity_active_subject")

    try {
      const entityList = await listMyMerchantEntitiesForPersonalLogin()
      const entity = (Array.isArray(entityList) ? entityList : [])
        .find(item => item && (!item.status || item.status === "active"))
      const entitySubject = activeSubjectService.buildEntitySubject(entity || {})

      if (!entitySubject) return

      activeSubjectService.writeLastEntitySubject(entitySubject)
    } catch (err) {
      console.warn("个人登录后恢复合作伙伴身份失败：", err)
    }
  },

  saveExistingGuestIdentity(userInfo, openid) {
    userStateService.clearCachedUserState()
    const guestId = this.normalizeText(userInfo && (userInfo.guest_id || userInfo.guestId))
    const nickname = this.normalizeText(userInfo && userInfo.nickname)
    if (!guestId) return

    wx.setStorageSync("fc_openid", openid || wx.getStorageSync("fc_openid") || "")
    wx.setStorageSync("user_type", "guest")
    wx.setStorageSync("password_set", !!(userInfo && userInfo.password_set))
    this.applyGuestIdentity(nickname, {
      guestId,
      syncProfile: false
    })
  },

  async enterIfExistingIdentity(registerMode = REGISTER_MODE_CREATE) {
    if (registerMode !== REGISTER_MODE_EXISTING) {
      return false
    }

    try {
      const loginRes = await wx.cloud.callFunction({
        name: "fc_login",
        data: {}
      })

      const result = (loginRes && loginRes.result) || {}

      if (result.openid) {
        wx.setStorageSync("fc_openid", result.openid)
      }

      if (result.ok && result.exists && result.user) {
        this.saveExistingIdentity(result.user, result.openid || "")
        await this.restorePartnerSubjectAfterPersonalLogin()
        this.navigateAfterRegisterSuccess()
        return true
      }
    } catch (err) {
      console.warn("注册页检查已有身份失败，继续邀请注册流程：", err)
    }

    return false
  },

  async submitExistingIdentity(nickname, loginPassword) {
    if (this.data.resetPasswordMode) {
      if (this.data.accountRecoveryStep === "verify") {
        await this.submitAccountRecoveryVerify()
        return
      }

      await this.submitResetPassword(nickname, loginPassword, this.data.confirmPassword)
      return
    }

    const errorMsg = this.validateNickname(nickname)
    if (errorMsg) {
      wx.showToast({
        title: errorMsg,
        icon: "none"
      })
      return
    }

    const passwordError = this.validateLoginPassword(loginPassword, true)
    if (passwordError) {
      wx.showToast({
        title: passwordError,
        icon: "none"
      })
      return
    }

    if (!this.data.agreeChecked) {
      wx.showToast({
        title: "请先同意社区规则",
        icon: "none"
      })
      return
    }

    if (this.data.loading) return
    this.setData({ loading: true })

    try {
      const authRes = await wx.cloud.callFunction({
        name: "identityPasswordAuth",
        data: {
          nickname,
          loginPassword,
          allowSetup: true
        }
      })

      const result = (authRes && authRes.result) || {}

      if (!result.success) {
        wx.showToast({
          title: result.message || "身份确认失败",
          icon: "none"
        })
        return
      }

      const user = result.data && result.data.user ? result.data.user : null
      if (user && (user.fc_id || user.guest_id)) {
        this.saveExistingIdentity(user, result.data && result.data.openid)
        await this.restorePartnerSubjectAfterPersonalLogin()
        this.setData({
          existingPasswordSet: !!user.password_set
        })
      }

      this.clearPendingBindStorage()

      wx.showToast({
        title: result.message || "确认成功",
        icon: "success"
      })

      this.navigateAfterRegisterSuccess(500)
    } catch (err) {
      console.error("身份密码确认失败：", err)
      wx.showToast({
        title: "身份确认失败",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  async submitAccountRecoveryVerify() {
    const nickname = this.normalizeText(this.data.nickname)
    const realname = this.normalizeText(this.data.recoveryRealname)
    const idNumber = this.normalizeText(this.data.recoveryIdNumber).replace(/\s+/g, "").toUpperCase()
    const mobile = this.normalizeText(this.data.recoveryMobile).replace(/\s+/g, "")

    if (!nickname) {
      wx.showToast({
        title: "请输入昵称",
        icon: "none"
      })
      return
    }

    if (!realname) {
      wx.showToast({
        title: "请输入真实姓名",
        icon: "none"
      })
      return
    }

    if (!/^\d{17}[\dX]$/.test(idNumber)) {
      wx.showToast({
        title: "请输入完整身份证号",
        icon: "none"
      })
      return
    }

    if (!/^1[3-9]\d{9}$/.test(mobile)) {
      wx.showToast({
        title: "请输入正确的手机号",
        icon: "none"
      })
      return
    }

    if (this.data.loading) return
    this.setData({ loading: true })

    try {
      const verifyRes = await wx.cloud.callFunction({
        name: "identityPasswordReset",
        data: {
          action: "verifyAccountSecurity",
          nickname,
          realname,
          idNumber,
          mobile
        }
      })
      const result = (verifyRes && verifyRes.result) || {}

      if (!result.success) {
        if (result.code === "ACCOUNT_SECURITY_INCOMPLETE") {
          wx.showModal({
            title: "暂时无法找回",
            content: result.message || "该账号未完成账号与安全信息，暂时无法自助找回密码。\n你可以重新注册一个普通账号。",
            showCancel: false
          })
          return
        }

        wx.showToast({
          title: "信息不匹配，无法找回该账号。",
          icon: "none"
        })
        return
      }

      this.setData({
        accountRecoveryStep: "reset",
        loginPassword: "",
        confirmPassword: ""
      })
    } catch (err) {
      console.error("找回密码身份校验失败：", err)
      wx.showToast({
        title: "信息不匹配，无法找回该账号。",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  async submitResetPassword(nickname, newPassword, confirmPassword) {
    const errorMsg = this.validateNickname(nickname)
    if (errorMsg) {
      wx.showToast({
        title: errorMsg,
        icon: "none"
      })
      return
    }

    const passwordError = this.validateLoginPassword(newPassword, true)
    if (passwordError) {
      wx.showToast({
        title: passwordError,
        icon: "none"
      })
      return
    }

    if (newPassword !== this.normalizeText(confirmPassword)) {
      wx.showToast({
        title: "两次密码不一致",
        icon: "none"
      })
      return
    }

    if (this.data.loading) return
    this.setData({ loading: true })

    try {
      const resetRes = await wx.cloud.callFunction({
        name: "identityPasswordReset",
        data: {
          action: "resetByAccountSecurity",
          nickname,
          realname: this.normalizeText(this.data.recoveryRealname),
          idNumber: this.normalizeText(this.data.recoveryIdNumber).replace(/\s+/g, "").toUpperCase(),
          mobile: this.normalizeText(this.data.recoveryMobile).replace(/\s+/g, ""),
          newPassword
        }
      })

      const result = (resetRes && resetRes.result) || {}

      if (!result.success) {
        wx.showToast({
          title: result.message || "密码重设失败",
          icon: "none"
        })
        return
      }

      const user = result.data && result.data.user ? result.data.user : null
      if (user && (user.fc_id || user.guest_id)) {
        this.setData({
          existingPasswordSet: true,
          resetPasswordMode: false,
          accountRecoveryStep: "verify",
          loginPassword: "",
          confirmPassword: "",
          recoveryRealname: "",
          recoveryIdNumber: "",
          recoveryMobile: ""
        })
      }

      this.clearPendingBindStorage()

      wx.showToast({
        title: result.message || "密码已重置，请重新登录。",
        icon: "success"
      })

      this.switchToExistingLoginMode()
    } catch (err) {
      console.error("重设登录密码失败：", err)
      wx.showToast({
        title: "密码重设失败",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  getUplineLevel2Id(inviterUser) {
    if (!inviterUser) return ""

    return this.normalizeText(
      inviterUser.current_upline_id ||
        inviterUser.upline_level_1_id ||
        inviterUser.currentUplineId ||
        inviterUser.uplineLevel1Id ||
        ""
    )
  },

  normalizeBindRole(role) {
    const safeRole = this.normalizeText(role).toLowerCase()
    return safeRole === "merchant" ? "merchant" : "user"
  },

  getBindExpireTime(now, role) {
    if (SYSTEM_STAGE === "internal_test") {
      return null
    }

    if (SYSTEM_STAGE !== "public_launch") {
      return null
    }

    const safeRole = this.normalizeBindRole(role)
    const days = BIND_VALID_DAYS[safeRole] || BIND_VALID_DAYS.user
    const startTime = now instanceof Date ? now.getTime() : new Date(now).getTime()

    if (!Number.isFinite(startTime)) {
      return null
    }

    return new Date(startTime + days * 24 * 60 * 60 * 1000)
  },

  buildBindingFields({ inviterUser, inviterId, now, bindSource, boundRole = "user" }) {
    const uplineLevel1Id = inviterUser
      ? this.normalizeText(inviterUser.fc_id || inviterId)
      : ""
    const uplineLevel2Id = this.getUplineLevel2Id(inviterUser)
    const hasUpline = !!uplineLevel1Id
    const safeBindSource = this.normalizeText(bindSource) || DEFAULT_BIND_SOURCE
    const bindExpireTime = hasUpline
      ? this.getBindExpireTime(now, boundRole)
      : null

    return {
      current_upline_id: hasUpline ? uplineLevel1Id : null,
      upline_level_1_id: uplineLevel1Id,
      upline_level_2_id: uplineLevel2Id,
      bind_status: hasUpline ? "bound" : "free",
      bind_time: hasUpline ? now : null,
      bind_start_time: hasUpline ? now : null,
      bind_expire_time: bindExpireTime,
      bind_source: hasUpline ? safeBindSource : "",
      system_stage: SYSTEM_STAGE
    }
  },

  async getMaxExistingFcIdNumber() {
    let skip = 0
    const limit = 100
    let maxId = 0
    let hasMore = true

    while (hasMore) {
      const res = await db.collection(NICKNAMES_COLLECTION)
        .skip(skip)
        .limit(limit)
        .get()

      const list = Array.isArray(res.data) ? res.data : []

      list.forEach(item => {
        const current = this.parseFcIdNumber(item && item.fc_id)
        if (current > maxId) {
          maxId = current
        }
      })

      if (list.length < limit) {
        hasMore = false
      } else {
        skip += limit
      }
    }

    return maxId
  },

  async getCurrentCounterValue() {
    try {
      const res = await db.collection(SYSTEM_COLLECTION).doc(COUNTER_DOC_ID).get()
      const currentId = Number(res && res.data && res.data.current_id)

      if (Number.isFinite(currentId) && currentId > 0) {
        return currentId
      }
    } catch (err) {
      console.warn("读取 fc_counter 失败，改用昵称表兜底：", err)
    }

    return await this.getMaxExistingFcIdNumber()
  },

  async syncCounterSafely(nextId) {
    const safeNextId = Number(nextId) || 0
    if (!safeNextId) return false

    const now = new Date()

    try {
      await db.collection(SYSTEM_COLLECTION).doc(COUNTER_DOC_ID).update({
        data: {
          current_id: safeNextId,
          updated_at: now
        }
      })
      return true
    } catch (updateErr) {
      console.warn("更新 fc_counter 失败，尝试补建：", updateErr)
    }

    try {
      await db.collection(SYSTEM_COLLECTION).doc(COUNTER_DOC_ID).set({
        data: {
          current_id: safeNextId,
          created_at: now,
          updated_at: now
        }
      })
      return true
    } catch (setErr) {
      console.error("补建 fc_counter 失败：", setErr)
      return false
    }
  },

  async ensureCurrentOpenid() {
    let openid = wx.getStorageSync("fc_openid") || ""
    if (openid) return openid

    try {
      const loginRes = await wx.cloud.callFunction({
        name: "fc_login",
        data: {}
      })

      const result = (loginRes && loginRes.result) || {}
      openid = result.openid || ""

      if (openid) {
        wx.setStorageSync("fc_openid", openid)
      }
    } catch (err) {
      console.warn("注册页获取 openid 失败：", err)
    }

    return openid
  },

  async findExistingNicknameByOpenid(openid) {
    const safeOpenid = this.normalizeText(openid)
    if (!safeOpenid) return null

    try {
      const res = await db.collection(NICKNAMES_COLLECTION)
        .where({
          _openid: safeOpenid
        })
        .limit(1)
        .get()

      const list = Array.isArray(res.data) ? res.data : []
      return list[0] || null
    } catch (err) {
      console.warn("检查当前 openid 已有身份失败，继续注册流程：", err)
      return null
    }
  },

  clearPendingBindStorage() {
    wx.removeStorageSync("pending_inviter_id")
    wx.removeStorageSync("pending_inviter_name")
    wx.removeStorageSync("pending_inviter_mid")
    wx.removeStorageSync("pending_bind_status")
    wx.removeStorageSync("pending_bind_source")
    wx.removeStorageSync("pending_touch_record_id")
    wx.removeStorageSync("pending_invite_owner_type")
    wx.removeStorageSync("pending_invite_owner_id")
    wx.removeStorageSync("pending_invite_store_id")
    wx.removeStorageSync("pending_invite_merchant_id")
    wx.removeStorageSync("pending_operator_fc_id")
    wx.removeStorageSync("pending_invite_scene")
  },

  getTouchTime(item) {
    const value = item && (
      item.updated_at ||
      item.last_touch_at ||
      item.bind_time ||
      item.created_at ||
      item.clicked_at
    )

    if (!value) return 0
    if (typeof value === "number") return value
    if (value instanceof Date) return value.getTime()
    if (value && typeof value.getTime === "function") return value.getTime()
    if (value && typeof value.seconds === "number") return value.seconds * 1000
    if (value && typeof value._seconds === "number") return value._seconds * 1000

    const time = new Date(value).getTime()
    return Number.isFinite(time) ? time : 0
  },

  pickTouchRecordForUpgrade(list) {
    const records = Array.isArray(list) ? list.slice() : []
    if (records.length === 0) return null

    records.sort((a, b) => {
      const aPending = String(a && a.bind_status || "").trim().toLowerCase() === "pending_activation" ? 1 : 0
      const bPending = String(b && b.bind_status || "").trim().toLowerCase() === "pending_activation" ? 1 : 0

      if (aPending !== bPending) return bPending - aPending
      return this.getTouchTime(b) - this.getTouchTime(a)
    })

    return records[0] || null
  },

  async findPendingTouchRecord(inviterId, visitorTraceId) {
    const pendingTouchRecordId = wx.getStorageSync("pending_touch_record_id") || ""
    const currentOpenid = await this.ensureCurrentOpenid()

    if (pendingTouchRecordId) {
      try {
        const docRes = await db.collection(TOUCH_LOGS_COLLECTION).doc(pendingTouchRecordId).get()
        const record = docRes && docRes.data ? docRes.data : null

        if (record) {
          const recordOpenid = this.normalizeText(record._openid)

          if (!currentOpenid || !recordOpenid || recordOpenid === currentOpenid) {
            return record
          }
        }
      } catch (err) {
        console.warn("读取 pending_touch_record_id 失败：", err)
      }
    }

    if (currentOpenid && inviterId) {
      try {
        const openidRes = await db.collection(TOUCH_LOGS_COLLECTION)
          .where({
            inviter_fc_id: inviterId,
            source_type: "invite_entry",
            _openid: currentOpenid
          })
          .get()

        const openidRecord = this.pickTouchRecordForUpgrade(openidRes.data)
        if (openidRecord) {
          return openidRecord
        }
      } catch (err) {
        console.warn("按 openid 查询待升级记录失败：", err)
      }
    }

    if (!inviterId || !visitorTraceId) {
      return null
    }

    const queryRes = await db.collection(TOUCH_LOGS_COLLECTION)
      .where({
        inviter_fc_id: inviterId,
        visitor_trace_id: visitorTraceId,
        source_type: "invite_entry"
      })
      .get()

    return this.pickTouchRecordForUpgrade(queryRes.data)
  },

  async createBoundTouchRecord({ inviterId, inviterUser, fcId, mid, nickname, visitorTraceId }) {
    const now = new Date()
    const avatarLetter = (nickname || "F").charAt(0)

    const addRes = await db.collection(TOUCH_LOGS_COLLECTION).add({
      data: {
        inviter_fc_id: inviterId,
        inviter_mid: inviterUser ? inviterUser._id || "" : "",
        inviter_nickname: inviterUser ? inviterUser.nickname || "" : "",
        visitor_trace_id: visitorTraceId || `trace_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`,
        entry_ref: inviterId,
        source_type: "invite_entry",
        touch_status: "bound",
        bind_status: "bound",
        bound_fc_id: fcId,
        bound_mid: mid || "",
        bound_nickname: nickname,
        bound_avatar_letter: avatarLetter,
        clicked_at: now,
        last_touch_at: now,
        bind_time: now,
        touch_count: 1,
        created_at: now,
        updated_at: now
      }
    })

    wx.setStorageSync("pending_touch_record_id", addRes._id || "")
    return true
  },

  async upgradeInviteBindRecord({ inviterId, inviterUser, fcId, mid, nickname }) {
    if (!inviterId) return true

    const visitorTraceId = wx.getStorageSync("fc_visitor_trace_id") || ""
    const now = new Date()
    const avatarLetter = (nickname || "F").charAt(0)
    const existingRecord = await this.findPendingTouchRecord(inviterId, visitorTraceId)

    if (existingRecord && existingRecord._id) {
      const currentTouchCount = Number(existingRecord.touch_count || 0)

      try {
        await db.collection(TOUCH_LOGS_COLLECTION)
          .doc(existingRecord._id)
          .update({
            data: {
              inviter_mid: inviterUser ? inviterUser._id || "" : (existingRecord.inviter_mid || ""),
              inviter_nickname: inviterUser ? inviterUser.nickname || "" : (existingRecord.inviter_nickname || ""),
              visitor_trace_id: existingRecord.visitor_trace_id || visitorTraceId,
              touch_status: "bound",
              bind_status: "bound",
              bound_fc_id: fcId,
              bound_mid: mid || "",
              bound_nickname: nickname,
              bound_avatar_letter: avatarLetter,
              bind_time: now,
              last_touch_at: now,
              touch_count: currentTouchCount > 0 ? currentTouchCount : 1,
              updated_at: now
            }
          })

        wx.setStorageSync("pending_touch_record_id", existingRecord._id || "")
        return true
      } catch (err) {
        console.warn("升级旧 pending 失败，改为直接补建 bound：", err)
      }
    }

    return await this.createBoundTouchRecord({
      inviterId,
      inviterUser,
      fcId,
      mid,
      nickname,
      visitorTraceId
    })
  },

  async findUserProfile(currentOpenid, fcId) {
    if (currentOpenid) {
      try {
        const res = await db.collection(USER_PROFILES_COLLECTION)
          .where({
            _openid: currentOpenid
          })
          .limit(1)
          .get()

        if (res.data && res.data.length > 0) {
          return res.data[0]
        }
      } catch (err) {
        console.warn("按 openid 读取用户资料失败：", err)
      }
    }

    if (fcId) {
      try {
        const res = await db.collection(USER_PROFILES_COLLECTION)
          .where({
            fc_id: fcId
          })
          .limit(1)
          .get()

        if (res.data && res.data.length > 0) {
          return res.data[0]
        }
      } catch (err) {
        console.warn("按 fc_id 读取用户资料失败：", err)
      }
    }

    return null
  },

  buildBaseProfileData({ fcId, nickname, inviterUser, inviterId, now, coinBalance, giftAmount, giftGranted, bindSource }) {
    const bindingFields = this.buildBindingFields({
      inviterUser,
      inviterId,
      now,
      bindSource
    })

    return {
      fc_id: fcId,
      nickname,
      user_type: "user",
      is_root: false,
      inviter_mid: inviterUser ? inviterUser._id || "" : "",
      ...bindingFields,
      create_source: "invite_entry",
      balance: 0,
      frozen_amount: 0,
      can_withdraw: false,
      payment_verified: false,
      payment_verify_time: null,
      bank_verified: false,
      bank_bind_time: null,
      bank_name: "",
      bank_card_masked: "",
      birthday: "",
      gender: "",
      mobile: "",
      region: "",
      email: "",
      updated_at: now,
      coin_balance: coinBalance,
      trust_chips: 0,
      trustChips: 0,
      trust_score: 0,
      trustScore: 0,
      new_user_coin_granted: giftGranted,
      new_user_coin_amount: giftGranted ? giftAmount : 0,
      new_user_coin_granted_at: giftGranted ? now : null
    }
  },

  async ensureInviteUserProfile({ fcId, nickname, inviterUser, inviterId, bindSource }) {
    const currentOpenid = await this.ensureCurrentOpenid()
    const now = new Date()

    const giftAmount = 0

    const existingProfile = await this.findUserProfile(currentOpenid, fcId)

    if (existingProfile && existingProfile._id) {
      const alreadyGranted = !!existingProfile.new_user_coin_granted
      const currentCoinBalance = this.normalizeNumber(existingProfile.coin_balance, 0)
      const nextCoinBalance = alreadyGranted ? currentCoinBalance : (currentCoinBalance + giftAmount)

      const updateData = this.buildBaseProfileData({
        fcId,
        nickname,
        inviterUser,
        inviterId,
        now,
        coinBalance: nextCoinBalance,
        giftAmount,
        giftGranted: alreadyGranted ? true : giftAmount > 0,
        bindSource
      })

      await db.collection(USER_PROFILES_COLLECTION)
        .doc(existingProfile._id)
        .update({
          data: updateData
        })

      return {
        profileId: existingProfile._id || "",
        giftGranted: !alreadyGranted && giftAmount > 0,
        giftAmount,
        coinBalance: nextCoinBalance
      }
    }

    const initialCoinBalance = giftAmount > 0 ? giftAmount : 0

    const addRes = await db.collection(USER_PROFILES_COLLECTION).add({
      data: {
        ...this.buildBaseProfileData({
          fcId,
          nickname,
          inviterUser,
          inviterId,
          now,
          coinBalance: initialCoinBalance,
          giftAmount,
          giftGranted: giftAmount > 0,
          bindSource
        }),
        sticker_count: 0,
        content_collected_count: 0,
        following_count: 0,
        follower_count: 0,
        created_at: now
      }
    })

    return {
      profileId: addRes._id || "",
      giftGranted: giftAmount > 0,
      giftAmount,
      coinBalance: initialCoinBalance
    }
  },

  finishRegisterSuccess({ nickname, fcId, mid, inviterUser, inviterId, coinBalance }) {
    this.clearLocalLogoutFlag()
    wx.removeStorageSync(FORCE_VISITOR_MODE_KEY)
    wx.setStorageSync("fc_nickname", nickname)
    wx.setStorageSync("fc_id", fcId)
    wx.setStorageSync("fc_mid", mid || "")
    wx.setStorageSync("user_type", "user")
    wx.setStorageSync("is_root", false)
    wx.setStorageSync("password_set", true)
    wx.setStorageSync("current_upline_id", inviterUser ? (inviterUser.fc_id || inviterId) : "")
    wx.setStorageSync("fc_coin_balance", this.normalizeNumber(coinBalance, 0))

    this.clearPendingBindStorage()

    wx.showToast({
      title: "加入成功",
      icon: "success"
    })

    this.navigateAfterRegisterSuccess(800)
  },

  async finishExistingIdentity(existingUser) {
    this.saveExistingIdentity(existingUser)
    await this.restorePartnerSubjectAfterPersonalLogin()
    this.clearPendingBindStorage()
    this.navigateAfterRegisterSuccess()
  },

  getBasicRegisterErrorMessage(code, fallback) {
    const map = {
      NO_OPENID: "微信身份获取失败，请稍后重试",
      ALREADY_REGISTERED: "当前微信已注册，可使用已有账号进入",
      NICKNAME_TAKEN: "昵称已被使用",
      INVALID_NICKNAME: fallback || "昵称不符合规则",
      INVALID_PASSWORD: fallback || "密码不符合规则",
      FC_ID_CONFLICT: "系统繁忙，请重试",
      SERVER_ERROR: "系统繁忙，请稍后重试",
      INVALID_BASIC_REGISTER_PAYLOAD: "账号创建参数异常，请重新进入页面"
    }

    return map[code] || fallback || "账号创建失败，请稍后重试"
  },

  async submitBasicRegister(nickname, loginPassword, confirmPassword) {
    if (this.data.loading) return

    const errorMsg = this.validateNickname(nickname)
    if (errorMsg) {
      wx.showToast({
        title: errorMsg,
        icon: "none"
      })
      return
    }

    const passwordError = this.validateLoginPassword(loginPassword, true)
    if (passwordError) {
      wx.showToast({
        title: passwordError,
        icon: "none"
      })
      return
    }

    if (loginPassword !== confirmPassword) {
      wx.showToast({
        title: "两次密码不一致",
        icon: "none"
      })
      return
    }

    if (!this.data.agreeChecked) {
      wx.showToast({
        title: "请先同意社区规则",
        icon: "none"
      })
      return
    }

    this.setData({ loading: true })

    try {
      const guestId = this.generateGuestId()
      await guestProfileService.ensureGuestProfile(guestId, {
        nickname,
        loginPassword
      })
      this.applyGuestIdentity(nickname, {
        guestId,
        syncProfile: false
      })
      wx.setStorageSync("password_set", true)

      this.clearPendingBindStorage()

      wx.showToast({
        title: "注册成功",
        icon: "success"
      })

      this.navigateAfterRegisterSuccess(800)
    } catch (err) {
      console.error("创建普通用户身份失败：", err)
      wx.showToast({
        title: (err && err.message) || "账号创建失败，请稍后重试",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  async rollbackNicknameRecord(nicknameDocId) {
    const safeDocId = this.normalizeText(nicknameDocId)
    if (!safeDocId) return false

    try {
      await db.collection(NICKNAMES_COLLECTION).doc(safeDocId).remove()
      return true
    } catch (err) {
      console.warn("回滚 fc_nicknames 失败：", err)
      return false
    }
  },

  async submitRegister() {
    const nickname = (this.data.nickname || "").trim()
    const loginPassword = (this.data.loginPassword || "").trim()
    const confirmPassword = (this.data.confirmPassword || "").trim()
    const inviterId = this.data.inviterId || wx.getStorageSync("pending_inviter_id") || ""
    const bindSource = this.normalizeText(wx.getStorageSync("pending_bind_source")) || DEFAULT_BIND_SOURCE
    const visitorTraceId = this.normalizeText(wx.getStorageSync("fc_visitor_trace_id"))
    const pendingTouchRecordId = this.normalizeText(wx.getStorageSync("pending_touch_record_id"))

    if (this.data.existingIdentityMode && this.data.existingLoginType === "partner") {
      await this.submitPartnerLogin()
      return
    }

    if (this.data.rootPreviewMode || this.data.existingIdentityMode) {
      await this.submitExistingIdentity(nickname, loginPassword)
      return
    }

    if (this.data.basicCreateMode) {
      await this.submitBasicRegister(nickname, loginPassword, confirmPassword)
      return
    }

    if (!inviterId) {
      this.blockRegister(
        "需要邀请才能创建账号",
        "普通用户可以继续浏览公开内容，但不能直接创建正式身份。"
      )
      return
    }

    if (this.data.loading) return
    this.setData({ loading: true })

    try {
      const errorMsg = this.validateNickname(nickname)
      if (errorMsg) {
        wx.showToast({
          title: errorMsg,
          icon: "none"
        })
        return
      }

      const passwordError = this.validateLoginPassword(loginPassword, true)
      if (passwordError) {
        wx.showToast({
          title: passwordError,
          icon: "none"
        })
        return
      }

      if (loginPassword !== confirmPassword) {
        wx.showToast({
          title: "两次密码不一致",
          icon: "none"
        })
        return
      }

      if (!this.data.agreeChecked) {
        wx.showToast({
          title: "请先同意社区规则",
          icon: "none"
        })
        return
      }

      if (!pendingTouchRecordId) {
        wx.showToast({
          title: "邀请记录无效，请重新通过邀请入口进入",
          icon: "none"
        })
        return
      }

      const cloudRes = await wx.cloud.callFunction({
        name: "registerByInvite",
        data: {
          nickname,
          loginPassword,
          inviterId,
          bindSource,
          visitorTraceId,
          pendingTouchRecordId,
          phoneCode: this.data.phoneCode || ""
        }
      })

      const result = (cloudRes && cloudRes.result) || {}

      if (!result.success) {
        wx.showToast({
          title: result.message || "注册失败，请稍后再试",
          icon: "none"
        })
        return
      }

      const userData = result.data || {}
      const currentOpenid = wx.getStorageSync("fc_openid") || ""
      const registeredGuestId = this.normalizeText(userData.guest_id || userData.guestId)

      if (registeredGuestId) {
        wx.setStorageSync(activeSubjectService.GUEST_ID_STORAGE_KEY, registeredGuestId)
      } else {
        wx.removeStorageSync(activeSubjectService.GUEST_ID_STORAGE_KEY)
        wx.removeStorageSync("guest_nickname")
      }
      wx.setStorageSync("guest_mode", false)
      wx.setStorageSync("fc_id", userData.fc_id || "")
      wx.setStorageSync("fc_nickname", userData.nickname || nickname)
      if (currentOpenid) {
        wx.setStorageSync("fc_openid", currentOpenid)
      }
      wx.setStorageSync("user_type", userData.user_type || "user")
      wx.setStorageSync("is_root", !!userData.is_root)
      wx.setStorageSync("password_set", true)
      wx.setStorageSync("current_upline_id", userData.current_upline_id || "")
      wx.setStorageSync("upline_level_1_id", userData.upline_level_1_id || "")
      wx.setStorageSync("upline_level_2_id", userData.upline_level_2_id || "")
      wx.setStorageSync("system_stage", userData.system_stage || SYSTEM_STAGE)
      wx.setStorageSync("fc_avatar_type", userData.avatarType || "letter")
      wx.setStorageSync("fc_avatar_text", userData.avatarText || "")
      wx.setStorageSync("fc_avatar_color", userData.avatarColor || "")
      wx.setStorageSync("fc_avatar_url", userData.avatarUrl || "")

      this.clearPendingBindStorage()

      wx.showToast({
        title: result.message || "注册成功",
        icon: "success"
      })

      this.navigateAfterRegisterSuccess(800)
    } catch (err) {
      console.error("调用 registerByInvite 失败：", err)
      wx.showToast({
        title: "注册失败，请稍后再试",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  }
})
