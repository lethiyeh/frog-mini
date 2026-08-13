const userStateService = require("../../../shared/services/user-state-service")

const db = wx.cloud.database()

function triggerLightHaptic() {
  if (!wx || typeof wx.vibrateShort !== "function") return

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

Page({
  data: {
    agree: false,
    submitting: false
  },

  getPrivateIdentity() {
    const fcId = String(wx.getStorageSync("fc_id") || "").trim()
    const forceVisitorMode = userStateService.isForceVisitorMode()
    return {
      fcId,
      forceVisitorMode,
      canUseFcIdentity: !!fcId && !forceVisitorMode
    }
  },

  ensurePrivateIdentity(message) {
    const identity = this.getPrivateIdentity()
    if (identity.canUseFcIdentity) return true

    this.showPrivateIdentityGuide(message, identity)
    return false
  },

  showPrivateIdentityGuide(message, identity = this.getPrivateIdentity()) {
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

  goBack() {
    triggerLightHaptic()

    const pages = getCurrentPages()

    if (pages.length > 1) {
      wx.navigateBack({
        delta: 1
      })
      return
    }

    wx.switchTab({
      url: "/pages/base/base"
    })
  },

  toggleAgree() {
    this.setData({
      agree: !this.data.agree
    })
  },

  openHunterRules() {
    wx.navigateTo({
      url: "/pkg/rules/rules_detail/rules_detail"
    })
  },

  async checkRealnameVerified(fcId) {
    if (!fcId) return null

    try {
      return userStateService.refreshUserState()
    } catch (error) {
      console.error("读取实名状态失败：", error)
      throw error
    }
  },

  async upsertHunterProfile(profile) {
    const res = await db.collection("fc_merchants").where({
      fc_id: profile.fc_id,
      merchant_type: "hunter"
    }).limit(1).get()

    const list = Array.isArray(res.data) ? res.data : []
    const current = list[0] || null

    if (current && current._id) {
      await db.collection("fc_merchants").doc(current._id).update({
        data: {
          ...profile,
          updated_at: Date.now()
        }
      })
      return current._id
    }

    const addRes = await db.collection("fc_merchants").add({
      data: {
        ...profile,
        merchant_type: "hunter",
        merchant_kind: "hunter",
        merchant_status: "active",
        status: "active",
        is_active: true,
        created_at: Date.now(),
        updated_at: Date.now()
      }
    })

    return addRes._id || ""
  },

  async joinHunter() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return

    if (!this.data.agree) {
      wx.showToast({
        title: "先点头，再加入",
        icon: "none"
      })
      return
    }

    if (this.data.submitting) return

    const fcId = this.getPrivateIdentity().fcId
    const cachedState = userStateService.getCachedUserState()
    const nickname = cachedState.nickname || ""

    if (!fcId) {
      wx.showToast({
        title: "缺少用户ID",
        icon: "none"
      })
      return
    }

    this.setData({
      submitting: true
    })

    wx.showLoading({
      title: "检查身份中..."
    })

    try {
      const userState = await this.checkRealnameVerified(fcId)
      const verified = !!(userState && userState.verified)

      if (!verified) {
        wx.hideLoading()
        this.setData({
          submitting: false
        })

        wx.showModal({
          title: "先完成实名认证",
          content: "成为猎人前，需要先完成实名认证。",
          confirmText: "去实名",
          cancelText: "稍后再说",
          success: (res) => {
            if (res.confirm) {
              wx.navigateTo({
                url: "/pkg/base/realname_verify/realname_verify"
              })
            }
          }
        })
        return
      }

      wx.showLoading({
        title: "加入中..."
      })

      const realname = userState.realname || ""

      const hunterProfile = {
        fc_id: fcId,
        nickname: userState.nickname || nickname,
        realname,
        shop_name: `${userState.nickname || nickname || "你"}的宝箱`,
        merchant_type: "hunter",
        merchant_kind: "hunter",
        merchant_status: "active",
        status: "active",
        hunter_status: "active",
        is_active: true,
        joined_at: Date.now(),
        updated_at: Date.now()
      }

      await this.upsertHunterProfile(hunterProfile)
      await userStateService.refreshUserState()

      wx.hideLoading()

      wx.showToast({
        title: "已加入猎人队",
        icon: "success"
      })

      setTimeout(() => {
        wx.navigateBack({
          delta: 1
        })
      }, 500)
    } catch (error) {
      console.error("加入猎人失败：", error)
      wx.hideLoading()

      wx.showToast({
        title: "实名状态读取失败",
        icon: "none"
      })
    } finally {
      this.setData({
        submitting: false
      })
    }
  }
})
