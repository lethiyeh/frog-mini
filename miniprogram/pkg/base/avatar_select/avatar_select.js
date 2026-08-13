const ALLOWED_AVATAR_KEYS = ["default", "charlie", "edison", "badman", "guaxixi"]
const userStateService = require("../../../shared/services/user-state-service")
const db = wx.cloud.database()

const AVATAR_MAP = {
  charlie:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/charlie.png",
  edison:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/edison.png",
  badman:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/badman.png",
  guaxixi:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/guaxixi.png"
}

const AVATAR_LETTER_COLORS = [
  "#E95A4F",
  "#E9A23B",
  "#D7B53A",
  "#1FAD83",
  "#3E82D8",
  "#E978A7",
  "#6E5AA6",
  "#3F8F6B"
]

const PROFILE_BANNER_COLORS = [
  "#E95A4F",
  "#E9A23B",
  "#D7B53A",
  "#1FAD83",
  "#3E82D8",
  "#E978A7",
  "#6E5AA6",
  "#3F8F6B"
]

const DEFAULT_PROFILE_BANNER_COLOR = PROFILE_BANNER_COLORS[0]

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

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: !!fcId && !forceVisitorMode
  }
}

function getStableProfileBannerColor(seed) {
  const text = String(seed || wx.getStorageSync("fc_id") || wx.getStorageSync("fc_nickname") || "Frog Mini").trim()
  let hash = text.length * 19
  for (let i = 0; i < text.length; i += 1) {
    hash += text.charCodeAt(i) * (i + 3)
  }
  return PROFILE_BANNER_COLORS[Math.abs(hash) % PROFILE_BANNER_COLORS.length]
}

Page({
  data: {
    nickname: "",
    firstLetter: "",
    defaultAvatarColor: "#1FAD83",
    selectedAvatar: "default",
    selectedAvatarUrl: "",
    profileBannerColor: DEFAULT_PROFILE_BANNER_COLOR,
    profileBannerColors: PROFILE_BANNER_COLORS,
    saving: false,
    navTop: 42,
    navHeight: 32,
    navTotalHeight: 82,
    contentTop: 104,
    topCards: [
      {
        key: "default",
        type: "default",
        title: "默认头像",
        desc: "名字首字头像"
      },
      {
        key: "custom",
        type: "locked",
        title: "自定义头像",
        desc: "未开启"
      }
    ],
    roleCards: [
      {
        key: "charlie",
        image: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/charlie.png",
        title: "查理",
        eng: "Charles",
        desc: "以前是国王。现在变成青蛙了，好在王冠还在。"
      },
      {
        key: "edison",
        image: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/edison.png",
        title: "爱迪生",
        eng: "Edison",
        desc: "他说灯泡是他发明的。可惜就算头顶上有灯泡，大家还是不相信。"
      },
      {
        key: "badman",
        image: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/badman.png",
        title: "坏小子",
        eng: "BadMan",
        desc: "他说变成青蛙前他是电影明星，还是富二代，但看名字有点可疑。"
      },
      {
        key: "guaxixi",
        image: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/guaxixi.png",
        title: "呱西西",
        eng: "Guaxixi",
        desc: "四川人。她最遗憾的是，手里抓到的不是麻将，而是钞票。"
      }
    ]
  },

  async onLoad() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return
    this.updateNavLayout()

    const identity = getPrivateIdentity()
    const nickname = wx.getStorageSync("fc_nickname") || "未命名"
    const cloudProfile = await this.loadCloudProfile(identity.fcId)
    const cloudAvatar = cloudProfile.avatarKey
    const savedAvatar = cloudAvatar || wx.getStorageSync("fc_avatar") || "default"
    const normalizedAvatar = this.normalizeAvatarKey(savedAvatar)
    const profileBannerColor = this.normalizeBannerColor(
      cloudProfile.profileBannerColor ||
        wx.getStorageSync("fc_profile_banner_color") ||
        DEFAULT_PROFILE_BANNER_COLOR
    )
    const firstLetter = nickname ? nickname.charAt(0) : "F"
    const defaultAvatarColor = this.getAvatarColor(nickname)

    if (normalizedAvatar !== savedAvatar) {
      wx.setStorageSync("fc_avatar", normalizedAvatar)
    }

    this.setData({
      nickname,
      firstLetter,
      defaultAvatarColor,
      selectedAvatar: normalizedAvatar,
      selectedAvatarUrl: this.getAvatarUrl(normalizedAvatar),
      profileBannerColor
    })
  },

  async loadCloudProfile(fcId) {
    const safeFcId = String(fcId || "").trim()
    if (!safeFcId) {
      return {
        avatarKey: "",
        profileBannerColor: ""
      }
    }

    try {
      const res = await db.collection("fc_user_profiles").where({
        fc_id: safeFcId
      }).limit(1).get()
      const list = Array.isArray(res.data) ? res.data : []
      const profile = list[0] || {}
      const avatarKey = this.normalizeAvatarKey(profile.avatar_key || profile.avatarKey || "")
      const profileBannerColor = this.normalizeBannerColor(
        profile.profile_banner_color || profile.profileBannerColor || ""
      )

      if (avatarKey) {
        wx.setStorageSync("fc_avatar", avatarKey)
        wx.setStorageSync("fc_avatar_type", avatarKey === "default" ? "letter" : "image")
        wx.setStorageSync("fc_avatar_url", profile.avatar_url || profile.avatarUrl || AVATAR_MAP[avatarKey] || "")
      }

      if (profileBannerColor) {
        wx.setStorageSync("fc_profile_banner_color", profileBannerColor)
      }

      return {
        avatarKey,
        profileBannerColor
      }
    } catch (error) {
      console.error("读取云端外观失败：", error)
      return {
        avatarKey: "",
        profileBannerColor: ""
      }
    }
  },

  ensurePrivateIdentity(message) {
    const identity = getPrivateIdentity()
    if (identity.canUseFcIdentity) return true
    this.showPrivateIdentityGuide(message, identity)
    return false
  },

  showPrivateIdentityGuide(message, identity = getPrivateIdentity()) {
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
        if (identity.forceVisitorMode && identity.fcId) userStateService.clearForceVisitorMode()
        wx.navigateTo({
          url: identity.forceVisitorMode && identity.fcId
            ? "/pages/register/register" : "/pages/register/register"
        })
      }
    })
  },

  updateNavLayout() {
    try {
      const menu = wx.getMenuButtonBoundingClientRect()
      const top = Number(menu && menu.top) || 42
      const height = Number(menu && menu.height) || 32
      const bottom = Number(menu && menu.bottom) || top + height

      this.setData({
        navTop: top,
        navHeight: height,
        navTotalHeight: bottom + 10,
        contentTop: bottom + 24
      })
    } catch (error) {
      this.setData({
        navTop: 42,
        navHeight: 32,
        navTotalHeight: 84,
        contentTop: 108
      })
    }
  },

  normalizeAvatarKey(key) {
    const safeKey = String(key || "").trim()
    return ALLOWED_AVATAR_KEYS.includes(safeKey) ? safeKey : "default"
  },

  normalizeBannerColor(value) {
    const color = String(value || "").trim()
    if (!color) return getStableProfileBannerColor()
    return PROFILE_BANNER_COLORS.includes(color) ? color : getStableProfileBannerColor()
  },

  getAvatarUrl(avatarKey) {
    return AVATAR_MAP[this.normalizeAvatarKey(avatarKey)] || ""
  },

  getAvatarColor(nickname) {
    const text = (nickname || "F").trim() || "F"

    let hash = text.length * 17
    for (let i = 0; i < text.length; i++) {
      hash += text.charCodeAt(i) * (i + 1)
    }

    return AVATAR_LETTER_COLORS[Math.abs(hash) % AVATAR_LETTER_COLORS.length]
  },

  goBack() {
    triggerLightHaptic()

    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 })
    } else {
      wx.switchTab({
        url: "/pages/base/base"
      })
    }
  },

  selectDefault() {
    triggerLightHaptic()

    this.setData({
      selectedAvatar: "default",
      selectedAvatarUrl: ""
    })
  },

  selectLocked() {
    triggerLightHaptic()

    wx.showToast({
      title: "自定义头像尚未开启",
      icon: "none"
    })
  },

  selectRole(e) {
    triggerLightHaptic()

    const key = this.normalizeAvatarKey(e.currentTarget.dataset.key)
    this.setData({
      selectedAvatar: key,
      selectedAvatarUrl: this.getAvatarUrl(key)
    })
  },

  selectBannerColor(e) {
    triggerLightHaptic()

    this.setData({
      profileBannerColor: this.normalizeBannerColor(e.currentTarget.dataset.color)
    })
  },

  async confirmSelection() {
    if (!this.ensurePrivateIdentity("更多功能请先登录")) return
    if (this.data.saving) return

    triggerLightHaptic()

    const identity = getPrivateIdentity()
    const finalAvatar = this.normalizeAvatarKey(this.data.selectedAvatar)
    const finalAvatarUrl = this.getAvatarUrl(finalAvatar)
    const profileBannerColor = this.normalizeBannerColor(this.data.profileBannerColor)

    this.setData({
      saving: true
    })

    wx.setStorageSync("fc_avatar", finalAvatar)
    wx.setStorageSync("fc_avatar_type", finalAvatar === "default" ? "letter" : "image")
    wx.setStorageSync("fc_avatar_url", finalAvatarUrl)
    wx.setStorageSync("fc_profile_banner_color", profileBannerColor)

    try {
      await this.saveCloudAppearance(identity.fcId, {
        avatarKey: finalAvatar,
        avatarUrl: finalAvatarUrl,
        profileBannerColor
      })
    } catch (error) {
      console.error("保存云端外观失败：", error)
      wx.showToast({
        title: "云端保存失败",
        icon: "none"
      })
      return
    } finally {
      this.setData({
        saving: false
      })
    }

    wx.showToast({
      title: "已更新你的 OPC 通行证外观",
      icon: "success"
    })

    setTimeout(() => {
      this.goBack()
    }, 500)
  },

  async saveCloudAppearance(fcId, appearance = {}) {
    const safeFcId = String(fcId || "").trim()
    if (!safeFcId) throw new Error("FC-ID missing")

    const avatarKey = this.normalizeAvatarKey(appearance.avatarKey)
    const avatarUrl = appearance.avatarUrl || ""
    const profileBannerColor = this.normalizeBannerColor(appearance.profileBannerColor)
    const data = {
      avatar_key: avatarKey,
      avatarKey,
      avatar_type: avatarKey === "default" ? "letter" : "image",
      avatarType: avatarKey === "default" ? "letter" : "image",
      avatar_url: avatarUrl,
      avatarUrl: avatarUrl,
      profile_banner_color: profileBannerColor,
      profileBannerColor,
      updated_at: new Date()
    }
    const res = await db.collection("fc_user_profiles").where({
      fc_id: safeFcId
    }).limit(1).get()
    const list = Array.isArray(res.data) ? res.data : []

    if (list.length) {
      await db.collection("fc_user_profiles").doc(list[0]._id).update({
        data
      })
      return
    }

    await db.collection("fc_user_profiles").add({
      data: Object.assign({
        fc_id: safeFcId,
        created_at: new Date()
      }, data)
    })
  }
})
