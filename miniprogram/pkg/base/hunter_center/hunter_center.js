const userStateService = require("../../../shared/services/user-state-service")

const AVATAR_MAP = {
  charlie:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/charlie.png",
  edison:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/edison.png",
  badman:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/badman.png",
  guaxixi:
    "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/og/guaxixi.png",
  kedou: "/images/npc/kedou.png"
}

const DEFAULT_PROFILE_INTRO = "收集真实好物，连接可信节点，慢慢搭起自己的宝藏世界。"

const PROFILE_BANNER_COLORS = [
  "#F7D7DA", "#F6EEDD", "#C9E38A", "#AFCF6D", "#CFE7F7", "#8FC9F0",
  "#D8C8EA", "#D9DFE5", "#F8C9A8", "#F3D36B", "#A8D5C2", "#E7E0D6",
  "#E95A4F", "#E9A23B", "#D7B53A", "#1FAD83", "#3E82D8", "#E978A7",
  "#6E5AA6", "#3F8F6B", "#243A5A", "#2E2E34", "#7B5341", "#6E3442"
]

const DEFAULT_PROFILE_BANNER_COLOR = "#A8D5C2"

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

const MOCK_PUBLIC_PROFILES = {
  "FC-000002": {
    nickname: "豆豆",
    fcId: "FC-000002",
    joinDate: "2026.03",
    profileIntro: "喜欢收集真实好物，也愿意把靠谱节点串起来。",
    profileBannerColor: "#A8D5C2",
    profileRegion: "云南昆明",
    profileJobTag: "宝藏观察员",
    profileSchool: "",
    avatarKey: "charlie",
    avatarUrl: "",
    followCount: 41,
    likeCount: 268,
    trustValue: 76
  },
  "FC-000003": {
    nickname: "小满",
    fcId: "FC-000003",
    joinDate: "2026.03",
    profileIntro: "慢慢发现值得记录的东西，认真分享给信任的人。",
    profileBannerColor: "#F3D36B",
    profileRegion: "四川成都",
    profileJobTag: "生活方式记录者",
    profileSchool: "",
    avatarKey: "guaxixi",
    avatarUrl: "",
    followCount: 36,
    likeCount: 192,
    trustValue: 72
  },
  "FC-000004": {
    nickname: "阿青",
    fcId: "FC-000004",
    joinDate: "2026.04",
    profileIntro: "先体验，再推荐。把每一次发现都放进自己的宝藏箱。",
    profileBannerColor: "#8FC9F0",
    profileRegion: "广东深圳",
    profileJobTag: "体验派猎人",
    profileSchool: "",
    avatarKey: "kedou",
    avatarUrl: "",
    followCount: 28,
    likeCount: 155,
    trustValue: 69
  }
}

Page({
  data: {
    isSelf: true,
    targetFcId: "",
    pageTitle: "未命名节点",
    nickname: "未命名节点",
    fcId: "FC-000001",
    joinDate: "2026.03",
    profileIntro: "收集真实好物，连接可信节点，慢慢搭起自己的宝藏世界。",
    profileBannerColor: DEFAULT_PROFILE_BANNER_COLOR,
    profileRegion: "",
    profileJobTag: "",
    profileSchool: "",
    profileGender: "不显示",
    profileBirthday: "",
    roleTags: ["宝藏猎人", "公开主页"],
    followCount: 93,
    likeCount: 1005,
    trustValue: 88,
    avatarType: "letter",
    avatarLetter: "大",
    avatarColor: "#1FAD83",
    avatarUrl: "",
    topTreasureSlots: [],
    nodePreviewList: []
  },

  onLoad(options = {}) {
    const scene = String(options.scene || "").trim()
    const currentFcId = wx.getStorageSync("fc_id") || "FC-000001"
    const targetFcId = String(options.targetFcId || options.fcId || "").trim()
    const isSelf = scene === "self" || !targetFcId || targetFcId === currentFcId

    this.setData({
      isSelf,
      targetFcId: isSelf ? "" : targetFcId
    })

    this.loadPublicProfile()
    this.initPlaceholderData()
  },

  onShow() {
    this.loadPublicProfile()
    this.initPlaceholderData()
    this.syncTabbarState()
  },

  async loadPublicProfile() {
    if (!this.data.isSelf && this.data.targetFcId) {
      this.loadMockPublicProfile(this.data.targetFcId)
      return
    }

    await userStateService.refreshUserState()
    const userState = userStateService.getCachedUserState()
    const nickname =
      userState.nickname ||
      "未命名节点"
    const fcId = wx.getStorageSync("fc_id") || "FC-000001"
    const joinDate = this.formatJoinDate(wx.getStorageSync("fc_join_date") || "") || "2026.03"
    const profileBannerColor = this.normalizeBannerColor(
      wx.getStorageSync("fc_profile_banner_color") || DEFAULT_PROFILE_BANNER_COLOR
    )
    const profileIntro = this.normalizeProfileIntro(
      wx.getStorageSync("fc_profile_intro") ||
        wx.getStorageSync("fc_bio") ||
        DEFAULT_PROFILE_INTRO
    )
    const profileRegion = this.normalizeShortText(wx.getStorageSync("fc_profile_region"), 24)
    const profileJobTag = this.normalizeShortText(wx.getStorageSync("fc_profile_job_tag"), 24)
    const profileSchool = this.normalizeShortText(wx.getStorageSync("fc_profile_school"), 32)
    const profileGender = this.normalizeShortText(wx.getStorageSync("fc_profile_gender") || "不显示", 8)
    const profileBirthday = this.normalizeShortText(wx.getStorageSync("fc_profile_birthday"), 16)
    const avatar = this.getAvatarData(nickname)

    this.setData({
      pageTitle: nickname,
      nickname,
      fcId,
      joinDate,
      profileBannerColor,
      profileIntro,
      profileRegion,
      profileJobTag,
      profileSchool,
      profileGender,
      profileBirthday,
      roleTags: this.buildRoleTags({
        profileRegion,
        profileJobTag,
        profileSchool
      }),
      followCount: Number(wx.getStorageSync("fc_follow_count") || 93),
      likeCount: Number(wx.getStorageSync("fc_like_count") || 1005),
      trustValue: Number(wx.getStorageSync("fc_trust_value") || 88),
      avatarType: avatar.avatarType,
      avatarLetter: avatar.avatarLetter,
      avatarColor: avatar.avatarColor,
      avatarUrl: avatar.avatarUrl
    })
  },

  loadMockPublicProfile(targetFcId) {
    const profile = MOCK_PUBLIC_PROFILES[targetFcId] || {
      nickname: "未命名节点",
      fcId: targetFcId,
      joinDate: "2026.04",
      profileIntro: DEFAULT_PROFILE_INTRO,
      profileBannerColor: DEFAULT_PROFILE_BANNER_COLOR,
      profileRegion: "",
      profileJobTag: "宝藏猎人",
      profileSchool: "",
      avatarKey: "default",
      avatarUrl: "",
      followCount: 0,
      likeCount: 0,
      trustValue: 60
    }
    const nickname = profile.nickname || "未命名节点"
    const profileRegion = this.normalizeShortText(profile.profileRegion, 24)
    const profileJobTag = this.normalizeShortText(profile.profileJobTag, 24)
    const profileSchool = this.normalizeShortText(profile.profileSchool, 32)
    const avatar = this.getPublicAvatarData(profile, nickname)

    this.setData({
      pageTitle: nickname,
      nickname,
      fcId: profile.fcId || targetFcId,
      joinDate: profile.joinDate || "2026.04",
      profileBannerColor: this.normalizeBannerColor(profile.profileBannerColor),
      profileIntro: this.normalizeProfileIntro(profile.profileIntro),
      profileRegion,
      profileJobTag,
      profileSchool,
      profileGender: "不显示",
      profileBirthday: "",
      roleTags: this.buildRoleTags({
        profileRegion,
        profileJobTag,
        profileSchool
      }),
      followCount: Number(profile.followCount || 0),
      likeCount: Number(profile.likeCount || 0),
      trustValue: Number(profile.trustValue || 60),
      avatarType: avatar.avatarType,
      avatarLetter: avatar.avatarLetter,
      avatarColor: avatar.avatarColor,
      avatarUrl: avatar.avatarUrl
    })
  },

  normalizeProfileIntro(value) {
    return String(value || "")
      .trim()
      .slice(0, 200)
  },

  normalizeShortText(value, maxLength) {
    return String(value || "")
      .trim()
      .slice(0, maxLength)
  },

  normalizeBannerColor(value) {
    const color = String(value || "").trim()
    return PROFILE_BANNER_COLORS.includes(color) ? color : DEFAULT_PROFILE_BANNER_COLOR
  },

  buildRoleTags(profile = {}) {
    const tags = ["宝藏猎人"]
    const jobTag = this.normalizeShortText(profile.profileJobTag, 24)
    const region = this.normalizeShortText(profile.profileRegion, 24)
    const school = this.normalizeShortText(profile.profileSchool, 32)

    if (jobTag) tags.push(jobTag)
    if (region) tags.push(region)
    if (school) tags.push(school)

    if (this.data.isSelf) {
      if (userStateService.getCachedUserState().verified) {
        tags.push("已实名")
      } else {
        tags.push("身份待完善")
      }
    }

    return tags
  },

  getAvatarData(nickname) {
    const rawAvatarKey = wx.getStorageSync("fc_avatar") || "default"
    const avatarLetter = (nickname || "大").trim().charAt(0) || "大"
    const avatarColor = this.getAvatarColor(nickname)

    if (AVATAR_MAP[rawAvatarKey]) {
      return {
        avatarType: "image",
        avatarLetter,
        avatarColor,
        avatarUrl: AVATAR_MAP[rawAvatarKey]
      }
    }

    const customUrl = wx.getStorageSync("fc_avatar_url") || ""
    if (rawAvatarKey === "custom" && customUrl) {
      return {
        avatarType: "image",
        avatarLetter,
        avatarColor,
        avatarUrl: customUrl
      }
    }

    return {
      avatarType: "letter",
      avatarLetter,
      avatarColor,
      avatarUrl: ""
    }
  },

  getPublicAvatarData(profile = {}, nickname) {
    const avatarLetter = (nickname || "节").trim().charAt(0) || "节"
    const avatarColor = this.getAvatarColor(nickname)
    const avatarKey = String(profile.avatarKey || "").trim()
    const avatarUrl = String(profile.avatarUrl || "").trim()

    if (avatarUrl) {
      return {
        avatarType: "image",
        avatarLetter,
        avatarColor,
        avatarUrl
      }
    }

    if (AVATAR_MAP[avatarKey]) {
      return {
        avatarType: "image",
        avatarLetter,
        avatarColor,
        avatarUrl: AVATAR_MAP[avatarKey]
      }
    }

    return {
      avatarType: "letter",
      avatarLetter,
      avatarColor,
      avatarUrl: ""
    }
  },

  getAvatarColor(text) {
    const value = (text || "F").trim() || "F"

    let hash = value.length * 17
    for (let i = 0; i < value.length; i += 1) {
      hash += value.charCodeAt(i) * (i + 1)
    }

    return AVATAR_LETTER_COLORS[Math.abs(hash) % AVATAR_LETTER_COLORS.length]
  },

  formatJoinDate(value) {
    if (!value) return ""

    const date = value instanceof Date ? value : new Date(value)
    if (Number.isNaN(date.getTime())) return ""

    const year = date.getFullYear()
    const month = `${date.getMonth() + 1}`.padStart(2, "0")
    return `${year}.${month}`
  },

  initPlaceholderData() {
    const topTreasureSlots = Array.from({ length: 12 }).map((_, index) => ({
      filled: false,
      locked: index >= 3,
      label: `${index + 1}`,
      lockText: index < 6 ? "上锁" : "任务解锁"
    }))

    const nodePreviewList = [
      {
        fcId: "FC-000002",
        avatarText: "豆",
        nickname: "豆豆",
        meta: "FC-000002"
      },
      {
        fcId: "FC-000003",
        avatarText: "小",
        nickname: "小满",
        meta: "FC-000003"
      },
      {
        fcId: "FC-000004",
        avatarText: "阿",
        nickname: "阿青",
        meta: "FC-000004"
      },
      {
        fcId: "FC-000005",
        avatarText: "北",
        nickname: "北野",
        meta: "FC-000005"
      },
      {
        fcId: "FC-000006",
        avatarText: "林",
        nickname: "林卡",
        meta: "FC-000006"
      },
      {
        fcId: "FC-000007",
        avatarText: "呱",
        nickname: "呱西西",
        meta: "FC-000007"
      }
    ]

    this.setData({
      topTreasureSlots,
      nodePreviewList
    })
  },

  syncTabbarState() {
    wx.nextTick(() => {
      const tabbar = this.selectComponent("#hunterTabbar")
      if (tabbar && typeof tabbar.setTabState === "function") {
        tabbar.setTabState({
          selected: 4,
          theme: "light"
        })
      }
    })
  },

  handleCardTap(e) {
    const key = String((e.currentTarget.dataset.key || "")).trim()

    if (key === "my_treasure_box") {
      if (!this.data.isSelf) {
        wx.showToast({
          title: "他的100个藏品入口预留中",
          icon: "none"
        })
        return
      }

      wx.navigateTo({
        url: "/pkg/base/vault/vault"
      })
      return
    }

    if (key === "my_nodes") {
      wx.showToast({
        title: "我的节点先用占位版",
        icon: "none"
      })
      return
    }

    wx.showToast({
      title: "这个模块先用占位版",
      icon: "none"
    })
  },

  handleProfileSettingsTap() {
    wx.navigateTo({
      url: "/pkg/base/identity/identity"
    })
  },

  handleAvatarTap() {
    if (!this.data.isSelf) return

    wx.navigateTo({
      url: "/pkg/base/avatar_select/avatar_select"
    })
  },

  handleNodeTap(e) {
    const targetFcId = String((e.currentTarget.dataset.fcId || "")).trim()
    if (!targetFcId) return

    wx.navigateTo({
      url: `/pkg/base/hunter_center/hunter_center?targetFcId=${targetFcId}`
    })
  },

  handleGuestActionTap(e) {
    const key = String((e.currentTarget.dataset.key || "")).trim()
    const textMap = {
      follow: "关注入口预留中",
      message: "私信入口预留中",
      treasure: "查看宝藏入口预留中"
    }

    wx.showToast({
      title: textMap[key] || "入口预留中",
      icon: "none"
    })
  }
})
