const userStateService = require("../../../shared/services/user-state-service")
const newbieModule = require("../../../services/task/runtime/newbie/index")

const db = wx.cloud.database()
const NEWBIE_TASK_STATE_DIRTY_KEY = "fc_newbie_task_state_dirty"

Page({
  data: {
    realname: "",
    idNumber: "",
    idNumberConfirm: "",
    agree: false,
    submitting: false,
    currentVerifyId: "",
    lockedIdNumber: "",
    isFounderNode: false,
    verifyStatus: "",
    idMasked: "",
    activeField: ""
  },

  onLoad() {
    if (!this.ensureAccountIdentity("请先登录账号")) return

    this.setData({
      isFounderNode: this.isFounderNode()
    })
    this.loadExistingVerifyInfo()
  },

  ensureAccountIdentity(message) {
    const identity = this.getAccountIdentity()
    if (identity.canUseAccountIdentity) return true

    this.showAccountIdentityGuide(message, identity)
    return false
  },

  getAccountIdentity() {
    const fcId = String(wx.getStorageSync("fc_id") || "").trim()
    const guestId = String(wx.getStorageSync("guest_id") || "").trim()
    return {
      fcId,
      guestId,
      canUseFcIdentity: !!fcId,
      canUseGuestIdentity: !!guestId,
      canUseAccountIdentity: !!fcId || !!guestId
    }
  },

  showAccountIdentityGuide(message, identity = this.getAccountIdentity()) {
    wx.showModal({
      title: message || "请先登录账号",
      content: "",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去登录",
      success: res => {
        if (!res.confirm) {
          wx.navigateBack()
          return
        }

        wx.navigateTo({
          url: "/pages/register/register"
        })
      }
    })
  },

  normalizeIsRoot(value) {
    return value === true || value === "true" || value === 1 || value === "1"
  },

  isFounderNode() {
    const userType = wx.getStorageSync("user_type")
    const isRoot = wx.getStorageSync("is_root")
    return userType === "founder" || this.normalizeIsRoot(isRoot)
  },

  maskIdNumber(idNumber) {
    const text = String(idNumber || "").trim().toUpperCase()
    if (text.length < 8) return text
    return `${text.slice(0, 4)}********${text.slice(-4)}`
  },

  async callRealnameService(data = {}) {
    if (!wx.cloud || typeof wx.cloud.callFunction !== "function") {
      throw new Error("wx.cloud.callFunction is not available")
    }

    const response = await wx.cloud.callFunction({
      name: "realname_verify_service",
      data
    })

    return response && response.result ? response.result : {}
  },

  async loadExistingVerifyInfo() {
    const identity = this.getAccountIdentity()
    if (!identity.canUseAccountIdentity) return

    try {
      const result = await this.callRealnameService({
        action: "getMine",
        fcId: identity.fcId,
        guestId: identity.guestId
      })

      const record = result && result.ok ? result.record : null

      if (record) {
        const realname = record.realname || ""
        const idNumber = (record.id_number_raw || "").trim().toUpperCase()
        const idMasked = record.id_number_masked || this.maskIdNumber(idNumber)
        const verifyStatus = record.verify_status === "pending" ? "pending" : ""

        this.setData({
          currentVerifyId: record._id || "",
          realname,
          idNumber,
          idNumberConfirm: idNumber,
          lockedIdNumber: idNumber,
          agree: true,
          verifyStatus,
          idMasked
        })

      } else {
        await userStateService.refreshUserState()
      }
    } catch (error) {
      console.error("读取实名资料失败：", error)
    }
  },

  pickLatestRecord(list) {
    if (!list || !list.length) return null

    const sorted = list.slice().sort((a, b) => {
      const aTime = new Date(a.updated_at || a.created_at || 0).getTime()
      const bTime = new Date(b.updated_at || b.created_at || 0).getTime()
      return bTime - aTime
    })

    return sorted[0]
  },

  onRealnameInput(e) {
    this.setData({
      realname: (e.detail.value || "").trim()
    })
  },

  onFieldFocus(e) {
    const field = e && e.currentTarget && e.currentTarget.dataset
      ? String(e.currentTarget.dataset.field || "")
      : ""
    this.setData({
      activeField: field
    })
  },

  onFieldBlur() {
    this.setData({
      activeField: ""
    })
  },

  onIdInput(e) {
    this.setData({
      idNumber: (e.detail.value || "").trim().toUpperCase()
    })
  },

  onIdConfirmInput(e) {
    this.setData({
      idNumberConfirm: (e.detail.value || "").trim().toUpperCase()
    })
  },

  toggleAgree() {
    this.setData({
      agree: !this.data.agree
    })
  },

  editPendingInfo() {
    this.setData({
      verifyStatus: ""
    })
  },

  goBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack()
    } else {
      wx.switchTab({
        url: "/pages/base/base"
      })
    }
  },

  getIdentity() {
    const accountIdentity = this.getAccountIdentity()
    const fcId = accountIdentity.canUseFcIdentity ? accountIdentity.fcId : ""
    const guestId = accountIdentity.canUseGuestIdentity ? accountIdentity.guestId : ""
    const localOpenid =
      String(wx.getStorageSync("openid") || "").trim() ||
      String(wx.getStorageSync("fc_openid") || "").trim()

    let appOpenid = ""
    try {
      const app = typeof getApp === "function" ? getApp() : null
      appOpenid =
        app &&
        app.globalData &&
        app.globalData.openid
          ? String(app.globalData.openid || "").trim()
          : ""
    } catch (error) {
      appOpenid = ""
    }

    return {
      fcId,
      guestId,
      openid: localOpenid || appOpenid
    }
  },

  buildAccountVerifyQuery(identity = this.getAccountIdentity()) {
    if (identity.canUseFcIdentity) {
      return {
        fc_id: identity.fcId,
        is_active: true
      }
    }

    if (identity.canUseGuestIdentity) {
      return {
        guest_id: identity.guestId,
        is_active: true
      }
    }

    return null
  },

  buildAccountVerifyData(identity = this.getAccountIdentity()) {
    const nickname = String(
      wx.getStorageSync("fc_nickname") ||
        wx.getStorageSync("guest_nickname") ||
        ""
    ).trim()
    const baseData = { nickname }

    if (identity.canUseFcIdentity) {
      baseData.fc_id = identity.fcId
    } else if (identity.canUseGuestIdentity) {
      baseData.guest_id = identity.guestId
    }

    return baseData
  },

  async completeUniqueIdentityTask() {
    try {
      await newbieModule.completeTask({
        db,
        ...this.getIdentity(),
        taskKey: "unique_identity"
      })
      wx.setStorageSync(NEWBIE_TASK_STATE_DIRTY_KEY, true)
    } catch (error) {
      console.error("completeUniqueIdentityTask failed:", error)
    }
  },

  validateForm() {
    const { realname, idNumber, idNumberConfirm, agree } = this.data
    const founderNode = this.isFounderNode()
    const lockedIdNumber = (this.data.lockedIdNumber || "").trim().toUpperCase()

    const safeIdNumber =
      founderNode && lockedIdNumber
        ? lockedIdNumber
        : (idNumber || "").trim().toUpperCase()

    const safeIdConfirm =
      founderNode && lockedIdNumber
        ? lockedIdNumber
        : (idNumberConfirm || "").trim().toUpperCase()

    if (!realname) {
      wx.showToast({
        title: "请输入真实姓名",
        icon: "none"
      })
      return false
    }

    if (!safeIdNumber) {
      wx.showToast({
        title: "请输入身份证号",
        icon: "none"
      })
      return false
    }

    if (!/^\d{17}[\dXx]$/.test(safeIdNumber)) {
      wx.showToast({
        title: "身份证号格式不正确",
        icon: "none"
      })
      return false
    }

    if (!safeIdConfirm) {
      wx.showToast({
        title: "请再次输入身份证号",
        icon: "none"
      })
      return false
    }

    if (safeIdNumber !== safeIdConfirm) {
      wx.showToast({
        title: "两次身份证号不一致",
        icon: "none"
      })
      return false
    }

    if (!agree) {
      wx.showToast({
        title: "请先确认信息无误",
        icon: "none"
      })
      return false
    }

    return true
  },

  async submitVerification() {
    if (this.data.submitting) return
    if (!this.ensureAccountIdentity("请先登录账号")) return
    if (!this.validateForm()) return

    const identity = this.getAccountIdentity()
    const founderNode = this.isFounderNode()
    const cachedLockedId = (this.data.lockedIdNumber || "").trim().toUpperCase()

    const { realname, idNumber, currentVerifyId } = this.data

    const inputIdNumber = (idNumber || "").trim().toUpperCase()
    const safeIdNumber =
      founderNode && cachedLockedId
        ? cachedLockedId
        : inputIdNumber

    this.setData({
      submitting: true
    })

    wx.showLoading({
      title: "提交中..."
    })

    try {
      if (founderNode && cachedLockedId && inputIdNumber !== cachedLockedId) {
        wx.showToast({
          title: "创始节点身份证号已锁定",
          icon: "none"
        })
      }

      const nickname = String(
        wx.getStorageSync("fc_nickname") ||
          wx.getStorageSync("guest_nickname") ||
          ""
      ).trim()

      const result = await this.callRealnameService({
        action: "submit",
        fcId: identity.fcId,
        guestId: identity.guestId,
        nickname,
        realname,
        idNumber: safeIdNumber,
        currentVerifyId
      })

      if (!result || !result.ok) {
        wx.hideLoading()
        wx.showToast({
          title: (result && result.message) || "提交失败，请稍后再试",
          icon: "none"
        })
        return
      }

      const record = result.record || {}

      await userStateService.refreshUserState()
      await this.completeUniqueIdentityTask()

      this.setData({
        currentVerifyId: record._id || currentVerifyId || "",
        idNumber: safeIdNumber,
        idNumberConfirm: safeIdNumber,
        lockedIdNumber: safeIdNumber,
        verifyStatus: "",
        idMasked: record.id_number_masked || this.maskIdNumber(safeIdNumber)
      })

      wx.hideLoading()

      wx.showToast({
        title: "已完成认证",
        icon: "success"
      })

      setTimeout(() => {
        wx.navigateBack()
      }, 600)
    } catch (error) {
      console.error("实名提交失败：", error)
      wx.hideLoading()

      wx.showToast({
        title: "提交失败，请稍后再试",
        icon: "none"
      })
    } finally {
      this.setData({
        submitting: false
      })
    }
  }
})
