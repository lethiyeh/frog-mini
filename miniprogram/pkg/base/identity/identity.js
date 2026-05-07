const db = wx.cloud.database()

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

Page({
  data: {
    nickname: "",
    userId: "",
    joinDate: "",
    avatarType: "letter",
    avatarLetter: "大",
    avatarColor: "#1FAD83",
    avatarUrl: "",

    gender: "未填写",
    genderOptions: ["未填写", "男", "女", "其他"],
    genderIndex: 0,
    region: "",
    birthday: "",
    mobile: "",
    email: "",
    profileIntro: DEFAULT_PROFILE_INTRO,
    profileIntroCount: 0,
    profileIntroMax: 200,
    profileBannerColor: DEFAULT_PROFILE_BANNER_COLOR,
    profileBannerColors: PROFILE_BANNER_COLORS,
    profileRegion: "",
    profileJobTag: "",
    profileSchool: "",
    profileGender: "不显示",
    profileGenderOptions: ["男", "女", "不显示"],
    profileGenderIndex: 2,
    profileBirthday: "",
    roleTags: [],

    basicSummary: "",
    contactSummary: "",

    realnameVerified: false,
    bankVerified: false,
    paymentVerified: false,

    activeSection: "basic",
    activeCommonKey: "",
    advancedGroups: [],
    saving: false
  },

  onLoad(options = {}) {
    const section = this.normalizeSection(options.section)

    this.setData({
      activeSection: section,
      activeCommonKey: section === "advanced" ? "contact" : "basic"
    })

    this.loadPageData()
  },

  onShow() {
    this.loadPageData()
  },

  async loadPageData() {
    const fcId = wx.getStorageSync("fc_id") || ""
    const nickname = wx.getStorageSync("fc_nickname") || "未命名节点"
    const gender = wx.getStorageSync("fc_gender") || "未填写"
    const region = wx.getStorageSync("fc_region") || ""
    const birthday = wx.getStorageSync("fc_birthday") || ""
    const mobile = wx.getStorageSync("fc_mobile") || ""
    const email = wx.getStorageSync("fc_email") || ""
    const profileNickname = wx.getStorageSync("fc_profile_nickname") || nickname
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
    const profileGender = this.normalizeProfileGender(wx.getStorageSync("fc_profile_gender") || "不显示")
    const profileBirthday = this.normalizeShortText(wx.getStorageSync("fc_profile_birthday"), 16)

    let joinDate = this.formatJoinDate(wx.getStorageSync("fc_join_date") || "")
    let realnameVerified = false
    let bankVerified = false
    let paymentVerified = false

    if (fcId) {
      try {
        const profile = await this.loadOrInitUserProfile(fcId)
        joinDate = this.formatJoinDate(
          profile.created_at ||
            profile.createdAt ||
            wx.getStorageSync("fc_join_date") ||
            ""
        )

        const realnameInfo = await this.loadRealnameStatus(fcId)
        realnameVerified = realnameInfo.verified

        bankVerified = !!profile.bank_verified
        paymentVerified = !!profile.payment_verified

        this.syncProfileStorage({
          nickname: profile.nickname || nickname,
          gender: profile.gender || gender,
          region: profile.region || region,
          birthday: profile.birthday || birthday,
          mobile: profile.mobile || mobile,
          email: profile.email || email
        })
      } catch (error) {
        console.error("个人资料页读取失败：", error)
      }
    }

    const safeNickname = wx.getStorageSync("fc_profile_nickname") || wx.getStorageSync("fc_nickname") || nickname
    const safeGender = wx.getStorageSync("fc_gender") || gender
    const safeRegion = wx.getStorageSync("fc_region") || region
    const safeBirthday = wx.getStorageSync("fc_birthday") || birthday
    const safeMobile = wx.getStorageSync("fc_mobile") || mobile
    const safeEmail = wx.getStorageSync("fc_email") || email

    const nextAvatar = this.getAvatarData(safeNickname)

    this.setData({
      nickname: safeNickname,
      userId: fcId,
      joinDate: joinDate || this.formatJoinDate(new Date()),
      avatarType: nextAvatar.avatarType,
      avatarLetter: nextAvatar.avatarLetter,
      avatarColor: nextAvatar.avatarColor,
      avatarUrl: nextAvatar.avatarUrl,

      gender: safeGender || "未填写",
      genderIndex: this.getGenderIndex(safeGender),
      region: safeRegion || "",
      birthday: safeBirthday || "",
      mobile: safeMobile || "",
      email: safeEmail || "",
      profileBannerColor,
      profileIntro,
      profileIntroCount: profileIntro.length,
      profileRegion,
      profileJobTag,
      profileSchool,
      profileGender,
      profileGenderIndex: this.getProfileGenderIndex(profileGender),
      profileBirthday,
      roleTags: this.buildRoleTags(realnameVerified, {
        profileJobTag,
        profileRegion,
        profileSchool
      }),
      advancedGroups: this.buildAdvancedGroups({
        realnameVerified,
        bankVerified,
        paymentVerified
      }),

      realnameVerified,
      bankVerified,
      paymentVerified
    })

    this.refreshSummaries()
  },

  normalizeSection(section) {
    const value = String(section || "").trim()
    return value === "advanced" ? "advanced" : "basic"
  },

  switchSection(e) {
    const section = this.normalizeSection(e.currentTarget.dataset.section)

    this.setData({
      activeSection: section,
      activeCommonKey: section === "advanced" ? "contact" : "basic"
    })
  },

  normalizeProfileIntro(value) {
    return String(value || "")
      .trim()
      .slice(0, this.data.profileIntroMax || 200)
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

  normalizeProfileGender(value) {
    const gender = String(value || "").trim()
    return this.data.profileGenderOptions.includes(gender) ? gender : "不显示"
  },

  getProfileGenderIndex(value) {
    const gender = this.normalizeProfileGender(value)
    const index = this.data.profileGenderOptions.indexOf(gender)
    return index > -1 ? index : 2
  },

  buildRoleTags(realnameVerified, profile = {}) {
    const tags = ["宝藏猎人"]
    const jobTag = this.normalizeShortText(profile.profileJobTag, 24)
    const region = this.normalizeShortText(profile.profileRegion, 24)
    const school = this.normalizeShortText(profile.profileSchool, 32)

    if (jobTag) tags.push(jobTag)
    if (region) tags.push(region)
    if (school) tags.push(school)

    if (realnameVerified) {
      tags.push("已实名")
    }

    return tags
  },

  buildAdvancedGroups(status = {}) {
    return [
      {
        title: "账号与安全",
        items: [
          { key: "phone_wechat", title: "手机号 / 微信绑定", status: "整理中" },
          { key: "login_security", title: "登录安全", status: "整理中" },
          { key: "important_tip", title: "修改重要信息提示", status: "整理中" }
        ]
      },
      {
        title: "隐私设置",
        items: [
          { key: "profile_privacy", title: "谁可以看我的主页", status: "整理中" },
          { key: "collection_privacy", title: "谁可以看我的收藏", status: "整理中" },
          { key: "contact_privacy", title: "谁可以联系我", status: "整理中" }
        ]
      },
      {
        title: "认证与身份",
        items: [
          { key: "realname", title: "实名认证", status: status.realnameVerified ? "已实名" : "待认证" },
          { key: "merchant", title: "商家认证", status: "入口" },
          { key: "hunter_status", title: "猎人身份状态", status: "整理中" },
          { key: "member_store", title: "会员店入口", status: "入口" }
        ]
      },
      {
        title: "支付与交易",
        items: [
          { key: "payment", title: "支付设置", status: status.paymentVerified ? "已开通" : "未开通" },
          { key: "bank", title: "银行卡 / 收款账户", status: status.bankVerified ? "已绑定" : "未绑定" },
          { key: "address", title: "收货地址", status: "整理中" }
        ]
      },
      {
        title: "消息与偏好",
        items: [
          { key: "notice", title: "通知设置", status: "整理中" },
          { key: "trade_notice", title: "交易提醒", status: "整理中" },
          { key: "activity_notice", title: "活动提醒", status: "整理中" },
          { key: "task_notice", title: "任务提醒", status: "整理中" }
        ]
      },
      {
        title: "帮助与规则",
        items: [
          { key: "rules", title: "平台规则", status: "规则" },
          { key: "help", title: "帮助与客服", status: "整理中" },
          { key: "about", title: "关于 FC", status: "整理中" }
        ]
      }
    ]
  },

  async loadRealnameStatus(fcId) {
    const res = await db.collection("fc_realname_verifications").where({
      fc_id: fcId,
      is_active: true
    }).get()

    const list = Array.isArray(res.data) ? res.data : []
    const record = list.length ? list[0] : null

    return {
      verified: !!(record && record.verify_status === "approved")
    }
  },

  async loadOrInitUserProfile(fcId) {
    const res = await db.collection("fc_user_profiles").where({
      fc_id: fcId
    }).get()

    const profile = res.data && res.data.length ? res.data[0] : null

    const defaultFields = {
      nickname: wx.getStorageSync("fc_nickname") || "",
      mobile: wx.getStorageSync("fc_mobile") || "",
      email: wx.getStorageSync("fc_email") || "",
      gender: wx.getStorageSync("fc_gender") || "未填写",
      birthday: wx.getStorageSync("fc_birthday") || "",
      region: wx.getStorageSync("fc_region") || "",
      bank_verified: false,
      bank_name: "",
      bank_card_masked: "",
      payment_verified: false
    }

    if (!profile) {
      const createData = {
        fc_id: fcId,
        created_at: new Date(),
        updated_at: new Date(),
        ...defaultFields
      }

      await db.collection("fc_user_profiles").add({
        data: createData
      })

      return createData
    }

    return {
      ...defaultFields,
      ...profile
    }
  },

  syncProfileStorage(data) {
    wx.setStorageSync("fc_nickname", data.nickname || "")
    wx.setStorageSync("fc_gender", data.gender || "未填写")
    wx.setStorageSync("fc_region", data.region || "")
    wx.setStorageSync("fc_birthday", data.birthday || "")
    wx.setStorageSync("fc_mobile", data.mobile || "")
    wx.setStorageSync("fc_email", data.email || "")
  },

  getGenderIndex(gender) {
    const list = this.data.genderOptions || ["未填写", "男", "女", "其他"]
    const index = list.indexOf(gender || "未填写")
    return index > -1 ? index : 0
  },

  normalizeAvatarKey(key) {
    const safeKey = String(key || "").trim()
    if (safeKey === "default") return "default"
    if (safeKey === "custom") return "custom"
    if (AVATAR_MAP[safeKey]) return safeKey
    return "default"
  },

  getAvatarData(nickname) {
    const rawAvatarKey = wx.getStorageSync("fc_avatar") || "default"
    const avatarKey = this.normalizeAvatarKey(rawAvatarKey)
    const avatarLetter = (nickname || "大").trim().charAt(0) || "大"
    const avatarColor = this.getAvatarColor(nickname)

    if (avatarKey !== rawAvatarKey) {
      wx.setStorageSync("fc_avatar", avatarKey)
    }

    if (AVATAR_MAP[avatarKey]) {
      return {
        avatarType: "image",
        avatarLetter,
        avatarColor,
        avatarUrl: AVATAR_MAP[avatarKey]
      }
    }

    const customUrl = wx.getStorageSync("fc_avatar_url") || ""
    if (avatarKey === "custom" && customUrl) {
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

  getBasicSummary() {
    const nickname = this.data.nickname || "未填写昵称"
    const gender = this.data.gender || "未填写性别"
    const region = this.data.region || "未填写地区"
    const birthday = this.data.birthday || "未填写生日"
    return `${nickname} · ${gender} · ${region} · ${birthday}`
  },

  getContactSummary() {
    const mobile = this.data.mobile || "未填手机号"
    const email = this.data.email || "未填邮箱"
    return `${mobile} · ${email}`
  },

  refreshSummaries() {
    this.setData({
      basicSummary: this.getBasicSummary(),
      contactSummary: this.getContactSummary()
    })
  },

  toggleCommonSection(e) {
    const key = (e.currentTarget.dataset.key || "").trim()
    this.setData({
      activeCommonKey: this.data.activeCommonKey === key ? "" : key
    })
  },

  goEditAvatar() {
    wx.navigateTo({
      url: "/pkg/base/avatar_select/avatar_select"
    })
  },

  handleImportantTap(e) {
    const key = String((e.currentTarget.dataset.key || "")).trim()

    const routeMap = {
      realname: "/pkg/base/realname_verify/realname_verify",
      bank: "/pkg/base/bank_verify/bank_verify",
      payment: "/pkg/base/payment_verify/payment_verify",
      rules: "/pkg/rules/security_rules/security_rules"
    }

    const url = routeMap[key] || ""

    if (!url) {
      wx.showToast({
        title: "入口还没接好",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url,
      fail: () => {
        wx.showToast({
          title: "入口还没接好",
          icon: "none"
        })
      }
    })
  },

  onNicknameInput(e) {
    const nickname = this.normalizeShortText(e.detail.value || "", 24)
    const avatar = this.getAvatarData(nickname)

    this.setData({
      nickname,
      avatarType: avatar.avatarType,
      avatarLetter: avatar.avatarLetter,
      avatarColor: avatar.avatarColor,
      avatarUrl: avatar.avatarUrl
    })

    this.refreshSummaries()
  },

  onGenderChange(e) {
    const genderIndex = Number(e.detail.value || 0)
    const genderOptions = this.data.genderOptions || []
    const gender = genderOptions[genderIndex] || "未填写"

    this.setData({
      genderIndex,
      gender
    })

    this.refreshSummaries()
  },

  onRegionInput(e) {
    this.setData({
      region: this.normalizeShortText(e.detail.value || "", 24)
    })

    this.refreshSummaries()
  },

  onBirthdayChange(e) {
    this.setData({
      birthday: (e.detail.value || "").trim()
    })

    this.refreshSummaries()
  },

  onMobileInput(e) {
    this.setData({
      mobile: this.normalizeShortText(e.detail.value || "", 32)
    })

    this.refreshSummaries()
  },

  onEmailInput(e) {
    this.setData({
      email: this.normalizeShortText(e.detail.value || "", 60)
    })

    this.refreshSummaries()
  },

  onProfileIntroInput(e) {
    const profileIntro = this.normalizeProfileIntro(e.detail.value || "")

    this.setData({
      profileIntro,
      profileIntroCount: profileIntro.length
    })
  },

  handleAdvancedItemTap(e) {
    const key = String((e.currentTarget.dataset.key || "")).trim()
    const routeMap = {
      realname: "/pkg/base/realname_verify/realname_verify",
      bank: "/pkg/base/bank_verify/bank_verify",
      payment: "/pkg/base/payment_verify/payment_verify",
      rules: "/pkg/rules/security_rules/security_rules",
      merchant: "/pkgBase/pages/merchant_apply/merchant_apply",
      hunter_status: "/pkg/base/hunter_apply/hunter_apply",
      member_store: "/pkgBase/pages/merchant_store_list/merchant_store_list"
    }

    const url = routeMap[key] || ""

    if (!url) {
      wx.showToast({
        title: "功能整理中",
        icon: "none"
      })
      return
    }

    wx.navigateTo({
      url,
      fail: () => {
        wx.showToast({
          title: "功能整理中",
          icon: "none"
        })
      }
    })
  },

  onProfileRegionInput(e) {
    this.setData({
      profileRegion: this.normalizeShortText(e.detail.value || "", 24)
    })
  },

  onProfileJobTagInput(e) {
    this.setData({
      profileJobTag: this.normalizeShortText(e.detail.value || "", 24)
    })
  },

  onProfileSchoolInput(e) {
    this.setData({
      profileSchool: this.normalizeShortText(e.detail.value || "", 32)
    })
  },

  selectBannerColor(e) {
    const color = this.normalizeBannerColor(e.currentTarget.dataset.color)

    this.setData({
      profileBannerColor: color
    })
  },

  onProfileGenderChange(e) {
    const index = Number(e.detail.value || 0)
    const gender = this.data.profileGenderOptions[index] || "不显示"

    this.setData({
      profileGender: gender,
      profileGenderIndex: this.getProfileGenderIndex(gender)
    })
  },

  onProfileBirthdayChange(e) {
    this.setData({
      profileBirthday: this.normalizeShortText(e.detail.value || "", 16)
    })
  },

  canSaveNickname(nextNickname) {
    const currentNickname =
      wx.getStorageSync("fc_profile_nickname") ||
      wx.getStorageSync("fc_nickname") ||
      ""

    if (nextNickname === currentNickname) return true

    const lastChangedAt = Number(wx.getStorageSync("fc_nickname_last_changed_at") || 0)
    if (!lastChangedAt) return true

    const days30 = 30 * 24 * 60 * 60 * 1000
    return Date.now() - lastChangedAt >= days30
  },

  async saveProfile() {
    if (this.data.saving) return

    const fcId = wx.getStorageSync("fc_id") || ""

    const saveData = {
      nickname: (this.data.nickname || "").trim(),
      gender: this.data.gender || "未填写",
      region: (this.data.region || "").trim(),
      birthday: (this.data.birthday || "").trim(),
      mobile: (this.data.mobile || "").trim(),
      email: (this.data.email || "").trim()
    }
    const profileIntro = this.normalizeProfileIntro(this.data.profileIntro || "")
    const profileNickname = this.normalizeShortText(this.data.nickname || "", 24)
    const profileRegion = this.normalizeShortText(this.data.profileRegion || "", 24)
    const profileJobTag = this.normalizeShortText(this.data.profileJobTag || "", 24)
    const profileSchool = this.normalizeShortText(this.data.profileSchool || "", 32)
    const profileGender = this.normalizeProfileGender(this.data.profileGender || "不显示")
    const profileBirthday = this.normalizeShortText(this.data.profileBirthday || "", 16)
    const profileBannerColor = this.normalizeBannerColor(this.data.profileBannerColor)
    saveData.nickname = profileNickname

    if (!profileNickname) {
      wx.showToast({
        title: "昵称不能为空",
        icon: "none"
      })
      return
    }

    if (!this.canSaveNickname(profileNickname)) {
      wx.showToast({
        title: "昵称30天内只能修改1次",
        icon: "none"
      })
      return
    }

    const oldProfileNickname =
      wx.getStorageSync("fc_profile_nickname") ||
      wx.getStorageSync("fc_nickname") ||
      ""
    const nicknameChanged = profileNickname !== oldProfileNickname

    this.setData({
      saving: true
    })

    try {
      this.syncProfileStorage(saveData)
      wx.setStorageSync("fc_profile_nickname", profileNickname)
      wx.setStorageSync("fc_profile_banner_color", profileBannerColor)
      wx.setStorageSync("fc_profile_intro", profileIntro)
      wx.setStorageSync("fc_profile_region", profileRegion)
      wx.setStorageSync("fc_profile_job_tag", profileJobTag)
      wx.setStorageSync("fc_profile_school", profileSchool)
      wx.setStorageSync("fc_profile_gender", profileGender)
      wx.setStorageSync("fc_profile_birthday", profileBirthday)

      if (nicknameChanged) {
        wx.setStorageSync("fc_nickname_last_changed_at", Date.now())
      }

      if (fcId) {
        const res = await db.collection("fc_user_profiles").where({
          fc_id: fcId
        }).get()

        if (res.data && res.data.length) {
          await db.collection("fc_user_profiles").doc(res.data[0]._id).update({
            data: {
              ...saveData,
              nickname: profileNickname,
              updated_at: new Date()
            }
          })
        } else {
          await db.collection("fc_user_profiles").add({
            data: {
              fc_id: fcId,
              ...saveData,
              nickname: profileNickname,
              bank_verified: false,
              bank_name: "",
              bank_card_masked: "",
              payment_verified: false,
              created_at: new Date(),
              updated_at: new Date()
            }
          })
        }
      }

      const avatar = this.getAvatarData(saveData.nickname)
      const safeProfileIntro = this.normalizeProfileIntro(profileIntro)

      this.setData({
        nickname: profileNickname,
        profileBannerColor,
        avatarType: avatar.avatarType,
        avatarLetter: avatar.avatarLetter,
        avatarColor: avatar.avatarColor,
        avatarUrl: avatar.avatarUrl,
        profileIntro: safeProfileIntro,
        profileIntroCount: safeProfileIntro.length,
        profileRegion,
        profileJobTag,
        profileSchool,
        profileGender,
        profileGenderIndex: this.getProfileGenderIndex(profileGender),
        profileBirthday,
        roleTags: this.buildRoleTags(this.data.realnameVerified, {
          profileJobTag,
          profileRegion,
          profileSchool
        })
      })

      this.refreshSummaries()

      wx.showToast({
        title: "已保存",
        icon: "success"
      })
    } catch (error) {
      console.error("保存个人资料失败：", error)
      wx.showToast({
        title: "保存失败",
        icon: "none"
      })
    } finally {
      this.setData({
        saving: false
      })
    }
  }
})
