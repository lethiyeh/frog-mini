const db = wx.cloud.database()
const userStateService = require("../../../shared/services/user-state-service")

const DEFAULT_PROFILE_INTRO = ""

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  return { fcId, forceVisitorMode, canUseFcIdentity: !!fcId && !forceVisitorMode }
}

Page({
  data: {
    nickname: "",
    profileIntro: DEFAULT_PROFILE_INTRO,
    profileIntroCount: 0,
    profileIntroMax: 60,
    profileRegion: "",
    profileRegionValue: [],
    profileJobTag: "",
    profileGender: "不显示",
    profileGenderOptions: ["男", "女", "不显示"],
    profileGenderIndex: 2,
    saving: false
  },

  onLoad() {
    if (!this.ensurePrivateIdentity()) return
    wx.setNavigationBarTitle({ title: "我的资料" })
    this.loadPageData()
  },

  onShow() {
    if (!this.ensurePrivateIdentity()) return
    this.loadPageData()
  },

  ensurePrivateIdentity() {
    const identity = getPrivateIdentity()
    if (identity.canUseFcIdentity) return true
    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      cancelText: "先返回",
      confirmText: "去登录",
      success: res => {
        if (!res.confirm) return wx.navigateBack()
        if (identity.forceVisitorMode && identity.fcId) userStateService.clearForceVisitorMode()
        wx.navigateTo({ url: "/pages/register/register" })
      }
    })
    return false
  },

  async loadPageData() {
    const identity = getPrivateIdentity()
    if (!identity.canUseFcIdentity) return
    const storedNickname = this.normalizeShortText(wx.getStorageSync("fc_nickname"), 24)
    let profile = {}
    try {
      profile = await this.loadOrInitUserProfile(identity.fcId)
    } catch (error) {
      console.error("个人资料页读取失败：", error)
    }

    // 昵称只认账号主链字段，不再读取 profile_nickname 旧旁路。
    const nickname = this.normalizeShortText(profile.nickname || storedNickname, 24) || "未命名用户"
    const profileIntro = this.normalizeProfileIntro(profile.profile_intro || profile.profileIntro || profile.bio || wx.getStorageSync("fc_profile_intro"))
    const profileRegion = this.normalizeShortText(profile.profile_region || profile.profileRegion || wx.getStorageSync("fc_profile_region"), 24)
    const profileJobTag = this.normalizeShortText(profile.profile_job_tag || profile.profileJobTag || profile.job_tag || profile.jobTag || wx.getStorageSync("fc_profile_job_tag"), 24)
    const profileGender = this.normalizeProfileGender(profile.profile_gender || profile.profileGender || wx.getStorageSync("fc_profile_gender"))

    this.syncPublicProfileStorage({ profileIntro, profileRegion, profileJobTag, profileGender })
    this.setData({
      nickname,
      profileIntro,
      profileIntroCount: profileIntro.length,
      profileRegion,
      profileRegionValue: this.toRegionPickerValue(profileRegion),
      profileJobTag,
      profileGender,
      profileGenderIndex: this.getProfileGenderIndex(profileGender)
    })
  },

  async loadOrInitUserProfile(fcId) {
    const result = await db.collection("fc_user_profiles").where({ fc_id: fcId }).get()
    if (result.data && result.data.length) return result.data[0]
    const createData = {
      fc_id: fcId,
      nickname: this.normalizeShortText(wx.getStorageSync("fc_nickname"), 24),
      profile_intro: wx.getStorageSync("fc_profile_intro") || DEFAULT_PROFILE_INTRO,
      profile_region: wx.getStorageSync("fc_profile_region") || "",
      profile_job_tag: wx.getStorageSync("fc_profile_job_tag") || "",
      profile_gender: wx.getStorageSync("fc_profile_gender") || "不显示",
      created_at: new Date(),
      updated_at: new Date()
    }
    await db.collection("fc_user_profiles").add({ data: createData })
    return createData
  },

  normalizeProfileIntro(value) {
    return String(value || "").trim().slice(0, this.data.profileIntroMax || 60)
  },

  normalizeShortText(value, maxLength) {
    return String(value || "").trim().slice(0, maxLength)
  },

  normalizeProfileGender(value) {
    const gender = String(value || "").trim()
    return this.data.profileGenderOptions.includes(gender) ? gender : "不显示"
  },

  getProfileGenderIndex(value) {
    const index = this.data.profileGenderOptions.indexOf(this.normalizeProfileGender(value))
    return index > -1 ? index : 2
  },

  toRegionPickerValue(value) {
    const text = this.normalizeShortText(value, 24)
    if (!text) return []
    const parts = text.split(/[\s/,-]+/).map(item => item.trim()).filter(Boolean)
    if (parts.length >= 2) return parts.slice(0, 3)
    const municipality = ["北京", "天津", "上海", "重庆"].find(item => text.indexOf(item) === 0)
    return municipality ? [municipality, municipality, ""] : [text, "", ""]
  },

  syncPublicProfileStorage(data) {
    // fc_profile_nickname 已退出写入，昵称统一由账号与安全主链维护。
    wx.setStorageSync("fc_profile_intro", data.profileIntro || DEFAULT_PROFILE_INTRO)
    wx.setStorageSync("fc_profile_region", data.profileRegion || "")
    wx.setStorageSync("fc_profile_job_tag", data.profileJobTag || "")
    wx.setStorageSync("fc_profile_gender", data.profileGender || "不显示")
  },

  openAccountSecurity() {
    wx.navigateTo({ url: "/pkg/base/account_security/account_security" })
  },

  onProfileIntroInput(e) {
    const profileIntro = this.normalizeProfileIntro(e.detail.value)
    this.setData({ profileIntro, profileIntroCount: profileIntro.length })
  },

  onProfileRegionChange(e) {
    const value = Array.isArray(e.detail.value) ? e.detail.value : []
    const profileRegion = this.normalizeShortText(value.filter(Boolean).join(" "), 24)
    this.setData({ profileRegion, profileRegionValue: value })
  },

  onProfileJobTagInput(e) {
    this.setData({ profileJobTag: this.normalizeShortText(e.detail.value, 24) })
  },

  onProfileGenderChange(e) {
    const index = Number(e.detail.value || 0)
    const profileGender = this.data.profileGenderOptions[index] || "不显示"
    this.setData({ profileGender, profileGenderIndex: this.getProfileGenderIndex(profileGender) })
  },

  async saveProfile() {
    if (this.data.saving) return
    const identity = getPrivateIdentity()
    if (!identity.canUseFcIdentity) return this.ensurePrivateIdentity()
    const publicProfile = {
      profileIntro: this.normalizeProfileIntro(this.data.profileIntro),
      profileRegion: this.normalizeShortText(this.data.profileRegion, 24),
      profileJobTag: this.normalizeShortText(this.data.profileJobTag, 24),
      profileGender: this.normalizeProfileGender(this.data.profileGender)
    }
    this.setData({ saving: true })
    try {
      const result = await db.collection("fc_user_profiles").where({ fc_id: identity.fcId }).get()
      const data = {
        profile_intro: publicProfile.profileIntro,
        profileIntro: publicProfile.profileIntro,
        profile_region: publicProfile.profileRegion,
        profileRegion: publicProfile.profileRegion,
        profile_job_tag: publicProfile.profileJobTag,
        profileJobTag: publicProfile.profileJobTag,
        job_tag: publicProfile.profileJobTag,
        jobTag: publicProfile.profileJobTag,
        profile_gender: publicProfile.profileGender,
        profileGender: publicProfile.profileGender,
        updated_at: new Date()
      }
      if (result.data && result.data.length) {
        await db.collection("fc_user_profiles").doc(result.data[0]._id).update({ data })
      } else {
        await db.collection("fc_user_profiles").add({ data: { fc_id: identity.fcId, nickname: this.normalizeShortText(wx.getStorageSync("fc_nickname"), 24), ...data, created_at: new Date() } })
      }
      this.syncPublicProfileStorage(publicProfile)
      this.setData({
        profileIntro: publicProfile.profileIntro,
        profileIntroCount: publicProfile.profileIntro.length,
        profileRegion: publicProfile.profileRegion,
        profileRegionValue: this.toRegionPickerValue(publicProfile.profileRegion),
        profileJobTag: publicProfile.profileJobTag,
        profileGender: publicProfile.profileGender,
        profileGenderIndex: this.getProfileGenderIndex(publicProfile.profileGender)
      })
      wx.showToast({ title: "已保存", icon: "success" })
    } catch (error) {
      console.error("保存个人资料失败：", error)
      wx.showToast({ title: "保存失败", icon: "none" })
    } finally {
      this.setData({ saving: false })
    }
  }
})
