const DEFAULT_AFTER_REGISTER_URL = "/pages/bubble/bubble"
const PARTNER_AFTER_LOGIN_URL = "/pkg/base/hunter_center/hunter_center?scene=self"
const REGISTER_MODE_CREATE = "create"
const REGISTER_MODE_BASIC = "basic"
const LOCAL_LOGGED_OUT_KEY = "fc_logged_out"
const personalInviteEntryService = require("../../shared/services/personal-invite-entry-service")
const merchantShareEntryService = require("../../shared/services/merchant-share-entry-service")
const activeSubjectService = require("../../shared/services/active-subject-service")

Page({
  getCachedEntitySubject() {
    try {
      const subject = activeSubjectService.readActiveSubject()
      if (!subject || subject.subjectType !== "entity") return null
      return subject.entId || subject.subjectId ? subject : null
    } catch (err) {
      return null
    }
  },

  hasCachedIdentity() {
    try {
      if (wx.getStorageSync(LOCAL_LOGGED_OUT_KEY) === true) return false

      return !!(
        this.getCachedEntitySubject() ||
        String(wx.getStorageSync("fc_id") || "").trim() ||
        String(wx.getStorageSync("guest_id") || "").trim() ||
        wx.getStorageSync("guest_mode") === true
      )
    } catch (err) {
      return false
    }
  },

  goPartnerAfterCachedLogin() {
    wx.reLaunch({
      url: PARTNER_AFTER_LOGIN_URL,
      fail: () => {
        wx.redirectTo({
          url: PARTNER_AFTER_LOGIN_URL
        })
      }
    })
  },

  async onLoad(options = {}) {
    await this.captureInviteEntry(options)

    const registerMode = String(options.mode || "").trim()
    const canUseCachedIdentity = registerMode !== REGISTER_MODE_CREATE &&
      registerMode !== REGISTER_MODE_BASIC &&
      registerMode !== "existing"

    if (canUseCachedIdentity && this.hasCachedIdentity() && !options.redirect && !options.returnUrl) {
      this.hasEnteredMain = true
      if (this.getCachedEntitySubject()) {
        this.goPartnerAfterCachedLogin()
        return
      }

      wx.reLaunch({
        url: DEFAULT_AFTER_REGISTER_URL,
        fail: () => {
          wx.switchTab({
            url: DEFAULT_AFTER_REGISTER_URL
          })
        }
      })
      return
    }

    this.bridgeUrl = this.buildBridgeUrl(options)
  },

  async captureInviteEntry(options = {}) {
    const sourcePath = this.buildPagePath(options)

    if (options.inviteOwnerType) {
      await merchantShareEntryService.captureMerchantShareEntry(
        options,
        sourcePath,
        options.inviteScene
      )
      return
    }

    await personalInviteEntryService.capturePersonalInviteEntry(options)
  },

  buildPagePath(options = {}) {
    const query = Object.keys(options)
      .filter(key => options[key] !== undefined && options[key] !== null && options[key] !== "")
      .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(String(options[key]))}`)
      .join("&")

    return query
      ? `/pages/register/register?${query}`
      : "/pages/register/register"
  },

  buildCurrentReturnUrl() {
    const pages = getCurrentPages()
    const previousPage = pages.length > 1 ? pages[pages.length - 2] : null
    if (!previousPage || !previousPage.route) return ""

    const route = `/${previousPage.route}`
    const options = previousPage.options || {}
    const query = Object.keys(options)
      .filter(key => options[key] !== undefined && options[key] !== null && options[key] !== "")
      .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(String(options[key]))}`)
      .join("&")

    return query ? `${route}?${query}` : route
  },

  buildBridgeUrl(options = {}) {
    const mergedOptions = Object.assign({}, options)
    const returnUrl = this.buildCurrentReturnUrl()

    if (returnUrl && !mergedOptions.returnUrl) {
      mergedOptions.returnUrl = returnUrl
    }

    const params = Object.keys(mergedOptions)
      .filter(key => mergedOptions[key] !== undefined && mergedOptions[key] !== null && mergedOptions[key] !== "")
      .map(key => `${encodeURIComponent(key)}=${encodeURIComponent(String(mergedOptions[key]))}`)
      .join("&")

    return params
      ? `/pkg/base/register/register?${params}`
      : "/pkg/base/register/register"
  },

  onReady() {
    if (this.hasEnteredMain) return

    const url = this.bridgeUrl || "/pkg/base/register/register"

    wx.redirectTo({
      url,
      fail: () => {
        wx.reLaunch({
          url
        })
      }
    })
  }
})
