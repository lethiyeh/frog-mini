const userStateService = require("../../../shared/services/user-state-service")

const db = wx.cloud.database()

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
    idMasked: ""
  },

  onLoad() {
    this.setData({
      isFounderNode: this.isFounderNode()
    })
    this.loadExistingVerifyInfo()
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

  async loadExistingVerifyInfo() {
    const fcId = wx.getStorageSync("fc_id") || ""
    if (!fcId) return

    try {
      const res = await db.collection("fc_realname_verifications").where({
        fc_id: fcId,
        is_active: true
      }).get()

      if (res.data && res.data.length) {
        const record = this.pickLatestRecord(res.data)
        const realname = record.realname || ""
        const idNumber = (record.id_number_raw || "").trim().toUpperCase()
        const verifyStatus = record.verify_status === "pending" ? "pending" : ""

        this.setData({
          currentVerifyId: record._id || "",
          realname,
          idNumber,
          idNumberConfirm: idNumber,
          lockedIdNumber: idNumber,
          agree: true,
          verifyStatus,
          idMasked: this.maskIdNumber(idNumber)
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
    if (!this.validateForm()) return

    const fcId = wx.getStorageSync("fc_id") || ""
    const nickname = wx.getStorageSync("fc_nickname") || ""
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
      const now = new Date().toISOString()

      if (founderNode && cachedLockedId && inputIdNumber !== cachedLockedId) {
        wx.showToast({
          title: "创始节点身份证号已锁定",
          icon: "none"
        })
      }

      if (currentVerifyId) {
        await db.collection("fc_realname_verifications").doc(currentVerifyId).update({
          data: {
            nickname,
            realname,
            id_number_raw: safeIdNumber,
            verify_status: "approved",
            verify_mode: "auto_pass_v1",
            is_active: true,
            updated_at: now
          }
        })
      } else {
        const addRes = await db.collection("fc_realname_verifications").add({
          data: {
            fc_id: fcId,
            nickname,
            realname,
            id_number_raw: safeIdNumber,
            verify_status: "approved",
            verify_mode: "auto_pass_v1",
            is_active: true,
            created_at: now,
            updated_at: now
          }
        })

        this.setData({
          currentVerifyId: addRes._id || ""
        })
      }

      await userStateService.refreshUserState()

      this.setData({
        idNumber: safeIdNumber,
        idNumberConfirm: safeIdNumber,
        lockedIdNumber: safeIdNumber,
        verifyStatus: "",
        idMasked: this.maskIdNumber(safeIdNumber)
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
