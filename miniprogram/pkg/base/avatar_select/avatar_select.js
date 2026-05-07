const ALLOWED_AVATAR_KEYS = ["default", "charlie", "edison", "badman", "guaxixi", "kedou"]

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
    nickname: "",
    firstLetter: "",
    defaultAvatarColor: "#1FAD83",
    selectedAvatar: "default",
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
      },
      {
        key: "kedou",
        image: "/images/npc/kedou.png",
        title: "嗑豆",
        eng: "Kedou",
        desc: "这个小家伙是从裂缝空间里蹦出来，长大后不知道是什么模样。"
      }
    ]
  },

  onLoad() {
    this.updateNavLayout()

    const nickname = wx.getStorageSync("fc_nickname") || "未命名"
    const savedAvatar = wx.getStorageSync("fc_avatar") || "default"
    const normalizedAvatar = this.normalizeAvatarKey(savedAvatar)
    const firstLetter = nickname ? nickname.charAt(0) : "F"
    const defaultAvatarColor = this.getAvatarColor(nickname)

    if (normalizedAvatar !== savedAvatar) {
      wx.setStorageSync("fc_avatar", normalizedAvatar)
    }

    this.setData({
      nickname,
      firstLetter,
      defaultAvatarColor,
      selectedAvatar: normalizedAvatar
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
      selectedAvatar: "default"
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
      selectedAvatar: key
    })
  },

  confirmSelection() {
    triggerLightHaptic()

    const finalAvatar = this.normalizeAvatarKey(this.data.selectedAvatar)

    wx.setStorageSync("fc_avatar", finalAvatar)

    wx.showToast({
      title: "头像已更新",
      icon: "success"
    })

    setTimeout(() => {
      this.goBack()
    }, 500)
  }
})
