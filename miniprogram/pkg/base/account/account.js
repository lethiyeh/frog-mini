const db = wx.cloud.database()
const CHARLES_AVATAR_SRC = "/images/npc/charlie.png"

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
    loading: false,
    inviterId: "",
    inviterName: "",
    charlesAvatarSrc: CHARLES_AVATAR_SRC,
    showInviteRequiredModal: false
  },

  async onLoad() {
    const inviterId = wx.getStorageSync("pending_inviter_id") || ""
    let inviterName = wx.getStorageSync("pending_inviter_name") || ""

    if (!inviterName && inviterId) {
      try {
        const res = await db.collection("fc_nicknames")
          .where({
            fc_id: inviterId
          })
          .get()

        if (res.data && res.data.length > 0) {
          inviterName = res.data[0].nickname || ""
          wx.setStorageSync("pending_inviter_name", inviterName)
        }
      } catch (err) {
        console.error("读取邀请人昵称失败：", err)
      }
    }

    this.setData({
      inviterId,
      inviterName
    })
  },

  handleCharlesAvatarError() {
    this.setData({
      charlesAvatarSrc: CHARLES_AVATAR_SRC
    })
  },

  hasPendingInviteBinding() {
    const inviterId = wx.getStorageSync("pending_inviter_id") || ""
    const bindStatus = wx.getStorageSync("pending_bind_status") || ""
    return !!inviterId && bindStatus === "pending_activation"
  },

  showInviteRequiredModal() {
    this.setData({
      showInviteRequiredModal: true
    })
  },

  closeInviteRequiredModal() {
    this.setData({
      showInviteRequiredModal: false
    })
  },

  goRegister() {
    triggerLightHaptic()

    if (!this.hasPendingInviteBinding()) {
      this.showInviteRequiredModal()
      return
    }

    wx.navigateTo({
      url: "/pkg/base/register/register?fromAccount=1"
    })
  },

  saveLoginUser(userInfo, openid) {
    wx.setStorageSync("fc_openid", openid || "")
    wx.setStorageSync("fc_mid", userInfo._id || "")
    wx.setStorageSync("fc_id", userInfo.fc_id || "")
    wx.setStorageSync("fc_nickname", userInfo.nickname || "")
    wx.setStorageSync("user_type", userInfo.user_type || "user")
    wx.setStorageSync("current_upline_id", userInfo.current_upline_id || "")

    wx.removeStorageSync("pending_inviter_id")
    wx.removeStorageSync("pending_inviter_name")
    wx.removeStorageSync("pending_inviter_mid")
    wx.removeStorageSync("pending_bind_status")
    wx.removeStorageSync("pending_bind_source")
    wx.removeStorageSync("pending_touch_record_id")
  },

  goTreasure() {
    wx.switchTab({
      url: "/pages/treasure/treasure"
    })
  },

  async handleLogin() {
    if (this.data.loading) return

    triggerLightHaptic()

    this.setData({ loading: true })

    try {
      const loginRes = await wx.cloud.callFunction({
        name: "fc_login",
        data: {}
      })

      const result = (loginRes && loginRes.result) || {}

      if (!result.ok) {
        wx.showToast({
          title: result.message || "微信登录失败",
          icon: "none"
        })
        return
      }

      if (result.exists && result.user) {
        this.saveLoginUser(result.user, result.openid)

        wx.showToast({
          title: "欢迎回来",
          icon: "success"
        })

        setTimeout(() => {
          this.goTreasure()
        }, 500)
        return
      }

      if (!this.hasPendingInviteBinding()) {
        this.showInviteRequiredModal()
        return
      }

      wx.setStorageSync("fc_openid", result.openid || "")

      wx.navigateTo({
        url: "/pkg/base/register/register?fromAccount=1"
      })
    } catch (err) {
      console.error("微信快速进入失败：", err)
      wx.showToast({
        title: "微信登录失败",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  }
})
