const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")

function normalizeText(value) {
  return String(value || "").trim()
}

function formatJoinDate(value) {
  if (!value) return ""

  const date = new Date(value)
  if (Number.isNaN(date.getTime())) return normalizeText(value)

  return `${date.getFullYear()}.${String(date.getMonth() + 1).padStart(2, "0")}`
}

Page({
  data: {
    accountSecurityCompleted: false,
    opcIntro: "",
    activeField: "",
    submitting: false
  },

  onLoad() {
    this.loadAccountSecurityState()
  },

  onShow() {
    this.loadAccountSecurityState()
  },

  async loadAccountSecurityState() {
    try {
      const state = await userStateService.refreshUserState()
      const completed = userStateService.isAccountSecurityCompleted(state)
      this.setData({
        accountSecurityCompleted: completed
      })
    } catch (error) {
      console.warn("读取账号与安全状态失败：", error)
      this.setData({
        accountSecurityCompleted: false
      })
    }
  },

  onFieldFocus(e) {
    const field = e && e.currentTarget && e.currentTarget.dataset
      ? normalizeText(e.currentTarget.dataset.field)
      : ""
    this.setData({ activeField: field })
  },

  onFieldBlur() {
    this.setData({ activeField: "" })
  },

  handleOpcIntroInput(e) {
    this.setData({ opcIntro: String(e.detail.value || "").slice(0, 60) })
  },

  goAccountSecurity() {
    wx.navigateTo({
      url: "/pkg/base/account_security/account_security"
    })
  },

  getLocalIdentity() {
    return {
      guestId: normalizeText(wx.getStorageSync("guest_id")),
      fcId: normalizeText(wx.getStorageSync("fc_id")),
      linkedFcId: normalizeText(wx.getStorageSync("linked_fc_id")),
      nickname: normalizeText(wx.getStorageSync("guest_nickname")) || normalizeText(wx.getStorageSync("fc_nickname"))
    }
  },

  validateForm() {
    const identity = this.getLocalIdentity()

    if (!identity.guestId) return "当前账号不是普通用户"
    if (identity.fcId || identity.linkedFcId) return "你已经领取过 OPC 通行证。"
    if (!this.data.accountSecurityCompleted) return "请先完成账号与安全，才能领取 OPC 通行证。"
    if (this.data.opcIntro.length > 60) return "OPC 简介最多 60 字"

    return ""
  },

  async submitCreateOpc() {
    if (this.data.submitting) return

    await this.loadAccountSecurityState()
    const errorMsg = this.validateForm()
    if (errorMsg) {
      wx.showToast({
        title: errorMsg,
        icon: "none"
      })
      return
    }

    const identity = this.getLocalIdentity()
    this.setData({ submitting: true })

    try {
      const res = await wx.cloud.callFunction({
        name: "upgradeGuestToFcId",
        data: {
          guest_id: identity.guestId,
          opcIntro: normalizeText(this.data.opcIntro)
        }
      })
      const result = res && res.result ? res.result : {}

      if (!result.ok) {
        wx.showToast({
          title: result.message || "领取失败",
          icon: "none"
        })
        return
      }

      const data = result.data || {}
      const fcId = normalizeText(data.fc_id)
      const nickname = normalizeText(data.nickname) || identity.nickname
      const joinDate = normalizeText(data.joinDate) || formatJoinDate(new Date())
      const opcIntro = normalizeText(data.opc_intro || this.data.opcIntro)

      wx.setStorageSync("fc_id", fcId)
      wx.setStorageSync("linked_fc_id", fcId)
      wx.setStorageSync("fc_nickname", nickname)
      wx.setStorageSync("fc_join_date", joinDate)
      wx.setStorageSync("fc_profile_role", "轻创业小白")
      wx.setStorageSync("fc_opc_role", "轻创业小白")
      wx.setStorageSync("fc_profile_intro", opcIntro)
      wx.setStorageSync("fc_bio", opcIntro)
      wx.setStorageSync("user_type", "user")
      wx.setStorageSync("identityType", "personal")
      wx.setStorageSync("identity_stage", "opc")
      wx.setStorageSync("guest_mode", false)

      const personalSubject = activeSubjectService.buildPersonalSubject({
        fcId,
        nickname
      })
      activeSubjectService.writeActiveSubject(personalSubject)
      try {
        await activeSubjectService.writeCloudActiveSubject(personalSubject, fcId)
      } catch (error) {
        console.warn("同步 OPC 当前身份失败：", error)
      }

      await userStateService.refreshUserState({ identity: { fcId, guestId: "" } })

      wx.redirectTo({
        url: `/pkg/base/opc_passport_success/opc_passport_success?fcId=${encodeURIComponent(fcId)}&nickname=${encodeURIComponent(nickname)}&joinDate=${encodeURIComponent(joinDate)}`
      })
    } catch (error) {
      console.error("领取 OPC 通行证失败：", error)
      wx.showToast({
        title: "领取失败，请稍后重试",
        icon: "none"
      })
    } finally {
      this.setData({ submitting: false })
    }
  }
})
