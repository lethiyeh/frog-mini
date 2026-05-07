const db = wx.cloud.database()

const NICKNAMES_COLLECTION = "fc_nicknames"
const TOUCH_LOGS_COLLECTION = "fc_touch_logs"
const SYSTEM_COLLECTION = "fc_system"
const USER_PROFILES_COLLECTION = "fc_user_profiles"
const COUNTER_DOC_ID = "fc_counter"

// internal_test: 内测期，用户绑定和商户绑定都持续有效，bind_expire_time = null，不计算 30/90 天
// public_launch: 公开期，新绑定按规则写入有效期
// 普通用户 30 天，宝藏商户 90 天
// 存量内测绑定公开时需要单独迁移，从 public_launch_date 开始计算有效期
const SYSTEM_STAGE = "internal_test"
const DEFAULT_BIND_SOURCE = "share_entry"
const BIND_VALID_DAYS = {
  user: 30,
  merchant: 90
}

Page({
  data: {
    nickname: "",
    inviterName: "",
    agreeChecked: false,
    loading: false,
    inviterId: ""
  },

  async onLoad(options = {}) {
    const inviterId = wx.getStorageSync("pending_inviter_id") || ""
    const fromAccount = String(options.fromAccount || "") === "1"

    if (inviterId && !fromAccount) {
      wx.redirectTo({
        url: "/pages/account/account"
      })
      return
    }

    if (!inviterId) {
      wx.showModal({
        title: "暂不能注册",
        content: "当前版本必须通过已有成员的邀请入口进入，不能直接注册。",
        showCancel: false,
        success: () => {
          wx.redirectTo({
            url: "/pages/account/account"
          })
        }
      })
      return
    }

    this.setData({
      inviterId
    })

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
      } else {
        wx.showModal({
          title: "邀请无效",
          content: "未找到邀请人，请重新通过邀请入口进入。",
          showCancel: false,
          success: () => {
            wx.redirectTo({
              url: "/pages/account/account"
            })
          }
        })
      }
    } catch (err) {
      console.error("读取邀请人失败：", err)
      wx.showToast({
        title: "邀请信息读取失败",
        icon: "none"
      })
    }
  },

  onInput(e) {
    this.setData({
      nickname: e.detail.value || ""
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
    wx.navigateBack({
      delta: 1
    })
  },

  normalizeText(value) {
    return String(value || "").trim()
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
    if (!nickname) return "请输入代号"
    if (/\s/.test(nickname)) return "代号不能包含空格"
    if (nickname.length < 2) return "代号至少2个字"
    if (nickname.length > 12) return "代号最多12个字"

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
    wx.setStorageSync("fc_nickname", nickname)
    wx.setStorageSync("fc_id", fcId)
    wx.setStorageSync("fc_mid", mid || "")
    wx.setStorageSync("user_type", "user")
    wx.setStorageSync("is_root", false)
    wx.setStorageSync("current_upline_id", inviterUser ? (inviterUser.fc_id || inviterId) : "")
    wx.setStorageSync("fc_coin_balance", this.normalizeNumber(coinBalance, 0))

    this.clearPendingBindStorage()

    wx.showToast({
      title: "加入成功",
      icon: "success"
    })

    setTimeout(() => {
      wx.switchTab({
        url: "/pages/treasure/treasure"
      })
    }, 800)
  },

  finishExistingIdentity(existingUser) {
    wx.setStorageSync("fc_nickname", existingUser.nickname || "")
    wx.setStorageSync("fc_id", existingUser.fc_id || "")
    wx.setStorageSync("fc_mid", existingUser._id || "")
    wx.setStorageSync("user_type", existingUser.user_type || "user")
    wx.setStorageSync("is_root", !!existingUser.is_root)
    wx.setStorageSync("current_upline_id", existingUser.current_upline_id || "")

    this.clearPendingBindStorage()

    wx.showToast({
      title: "你已经有身份了",
      icon: "none"
    })

    setTimeout(() => {
      wx.switchTab({
        url: "/pages/treasure/treasure"
      })
    }, 800)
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
    const inviterId = this.data.inviterId || wx.getStorageSync("pending_inviter_id") || ""
    const bindSource = this.normalizeText(wx.getStorageSync("pending_bind_source")) || DEFAULT_BIND_SOURCE
    const visitorTraceId = this.normalizeText(wx.getStorageSync("fc_visitor_trace_id"))
    const pendingTouchRecordId = this.normalizeText(wx.getStorageSync("pending_touch_record_id"))

    if (!inviterId) {
      wx.showToast({
        title: "当前版本必须通过邀请入口注册",
        icon: "none"
      })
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

      if (!this.data.agreeChecked) {
        wx.showToast({
          title: "请先同意社群规则",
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
          inviterId,
          bindSource,
          visitorTraceId,
          pendingTouchRecordId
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

      wx.setStorageSync("fc_id", userData.fc_id || "")
      wx.setStorageSync("fc_nickname", userData.nickname || nickname)
      if (currentOpenid) {
        wx.setStorageSync("fc_openid", currentOpenid)
      }
      wx.setStorageSync("user_type", userData.user_type || "user")
      wx.setStorageSync("is_root", !!userData.is_root)
      wx.setStorageSync("current_upline_id", userData.current_upline_id || "")
      wx.setStorageSync("upline_level_1_id", userData.upline_level_1_id || "")
      wx.setStorageSync("upline_level_2_id", userData.upline_level_2_id || "")
      wx.setStorageSync("system_stage", userData.system_stage || SYSTEM_STAGE)

      this.clearPendingBindStorage()

      wx.showToast({
        title: result.message || "注册成功",
        icon: "success"
      })

      setTimeout(() => {
        wx.switchTab({
          url: "/pages/treasure/treasure"
        })
      }, 800)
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
