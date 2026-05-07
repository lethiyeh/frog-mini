const db = wx.cloud.database()

Page({
  normalizeText(value) {
    return String(value || "").trim()
  },

  safeDecode(value) {
    const text = this.normalizeText(value)
    if (!text) return ""

    try {
      return decodeURIComponent(text)
    } catch (err) {
      return text
    }
  },

  parseSceneRef(scene) {
    const text = this.safeDecode(scene)
    if (!text) return ""

    if (text.indexOf("=") === -1) {
      return this.normalizeText(text)
    }

    const query = text.charAt(0) === "?" ? text.slice(1) : text
    const pairs = query.split("&")

    for (let i = 0; i < pairs.length; i += 1) {
      const pair = pairs[i] || ""
      const index = pair.indexOf("=")
      if (index === -1) continue

      const key = this.safeDecode(pair.slice(0, index))
      const value = this.safeDecode(pair.slice(index + 1))

      if (key === "ref" || key === "r") {
        return this.normalizeText(value)
      }
    }

    return ""
  },

  getInviteRef(options) {
    const params = options || {}
    const directRef = this.normalizeText(params.ref)
    if (directRef) return directRef

    return this.parseSceneRef(params.scene)
  },

  ensureVisitorTraceId() {
    let traceId = wx.getStorageSync("fc_visitor_trace_id") || ""

    if (!traceId) {
      traceId = `trace_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
      wx.setStorageSync("fc_visitor_trace_id", traceId)
    }

    return traceId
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
      console.error("获取当前 openid 失败：", err)
    }

    return openid
  },

  async findInviter(ref) {
    const res = await db.collection("fc_nicknames")
      .where({
        fc_id: ref
      })
      .get()

    if (!res.data || res.data.length === 0) {
      return null
    }

    return res.data[0] || null
  },

  getTouchTime(item) {
    const value = item && (
      item.updated_at ||
      item.last_touch_at ||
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

  pickBestTouchRecord(list) {
    const records = Array.isArray(list) ? list.slice() : []
    if (records.length === 0) return null

    records.sort((a, b) => {
      const aBound = String(a && a.bind_status || "").trim().toLowerCase() === "bound" ? 1 : 0
      const bBound = String(b && b.bind_status || "").trim().toLowerCase() === "bound" ? 1 : 0

      if (aBound !== bBound) return bBound - aBound
      return this.getTouchTime(b) - this.getTouchTime(a)
    })

    return records[0] || null
  },

  async upsertInviteTouchRecord({ ref, inviter, visitorTraceId, currentOpenid }) {
    const now = new Date()
    let current = null

    if (currentOpenid) {
      try {
        const sameOpenidRes = await db.collection("fc_touch_logs")
          .where({
            inviter_fc_id: ref,
            source_type: "invite_entry",
            _openid: currentOpenid
          })
          .get()

        current = this.pickBestTouchRecord(sameOpenidRes.data)
      } catch (err) {
        console.error("按 openid 查询旧触达记录失败：", err)
      }
    }

    if (!current) {
      const logRes = await db.collection("fc_touch_logs")
        .where({
          inviter_fc_id: ref,
          visitor_trace_id: visitorTraceId,
          source_type: "invite_entry"
        })
        .get()

      current = this.pickBestTouchRecord(logRes.data)
    }

    if (current && current._id) {
      const currentTouchCount = Number(current.touch_count || 0)
      const currentBindStatus = String(current.bind_status || "").trim() || "pending_activation"
      const currentTouchStatus = String(current.touch_status || "").trim() || "pending_activation"

      await db.collection("fc_touch_logs")
        .doc(current._id)
        .update({
          data: {
            inviter_mid: inviter._id || "",
            inviter_nickname: inviter.nickname || "",
            entry_ref: ref,
            source_type: "invite_entry",
            visitor_trace_id: current.visitor_trace_id || visitorTraceId,
            touch_status: currentTouchStatus,
            bind_status: currentBindStatus,
            last_touch_at: now,
            touch_count: currentTouchCount + 1,
            updated_at: now
          }
        })

      wx.setStorageSync("pending_touch_record_id", current._id || "")
      return
    }

    const addRes = await db.collection("fc_touch_logs").add({
      data: {
        inviter_fc_id: ref,
        inviter_mid: inviter._id || "",
        inviter_nickname: inviter.nickname || "",
        visitor_trace_id: visitorTraceId,
        entry_ref: ref,
        source_type: "invite_entry",
        touch_status: "pending_activation",
        bind_status: "pending_activation",
        bound_fc_id: "",
        clicked_at: now,
        last_touch_at: now,
        bind_time: null,
        touch_count: 1,
        created_at: now,
        updated_at: now
      }
    })

    wx.setStorageSync("pending_touch_record_id", addRes._id || "")
  },

  async onLoad(options) {
    const ref = this.getInviteRef(options)

    if (!ref) {
      wx.showToast({
        title: "邀请链接无效",
        icon: "none"
      })

      setTimeout(() => {
        wx.redirectTo({
          url: "/pages/account/account"
        })
      }, 500)
      return
    }

    try {
      const inviter = await this.findInviter(ref)

      if (!inviter) {
        wx.showToast({
          title: "未找到邀请人",
          icon: "none"
        })

        setTimeout(() => {
          wx.redirectTo({
            url: "/pages/account/account"
          })
        }, 500)
        return
      }

      const inviterName = inviter.nickname || ""
      const visitorTraceId = this.ensureVisitorTraceId()
      const currentOpenid = await this.ensureCurrentOpenid()

      wx.setStorageSync("pending_inviter_id", ref)
      wx.setStorageSync("pending_inviter_name", inviterName)
      wx.setStorageSync("pending_inviter_mid", inviter._id || "")
      wx.setStorageSync("pending_bind_status", "pending_activation")
      wx.setStorageSync("pending_bind_source", "share_entry")

      await this.upsertInviteTouchRecord({
        ref,
        inviter,
        visitorTraceId,
        currentOpenid
      })

      wx.redirectTo({
        url: "/pages/account/account"
      })
    } catch (err) {
      console.error("邀请中转页读取失败：", err)

      wx.showToast({
        title: "邀请信息读取失败",
        icon: "none"
      })

      setTimeout(() => {
        wx.redirectTo({
          url: "/pages/account/account"
        })
      }, 500)
    }
  }
})
