const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeIdNumber(value) {
  return normalizeText(value).replace(/\s+/g, "").toUpperCase()
}

function normalizeMobile(value) {
  return normalizeText(value).replace(/\s+/g, "")
}

function maskRealname(value) {
  const characters = Array.from(normalizeText(value))
  if (!characters.length) return ""
  if (characters.length === 1) return "*"
  characters[1] = "*"
  return characters.join("")
}

function getAccountIdentity() {
  const fcId = normalizeText(wx.getStorageSync("fc_id"))
  const guestId = normalizeText(wx.getStorageSync("guest_id"))

  return {
    fcId,
    guestId,
    canUseAccountIdentity: !!(fcId || guestId)
  }
}

Page({
  data: {
    nickname: "",
    nicknameDraft: "",
    nicknamePassword: "",
    nicknameEditing: false,
    changingNickname: false,
    realname: "",
    realnameMasked: "",
    idNumberMasked: "",
    mobileMasked: "",
    idNumber: "",
    idNumberConfirm: "",
    mobile: "",
    mobileConfirm: "",
    agree: false,
    activeField: "",
    submitting: false,
    loading: true,
    completed: false,
    realnameVerified: false,
    mobileBound: false,
    passwordPanelVisible: false,
    currentPassword: "",
    newPassword: "",
    confirmNewPassword: "",
    changingPassword: false,
    hasFcIdentity: false,
    isRealnameFormPage: false,
    isMobileFormPage: false
  },

  onLoad(options = {}) {
    const view = normalizeText(options.view)
    const isRealnameFormPage = view === "realname"
    const isMobileFormPage = view === "mobile"
    this.setData({
      isRealnameFormPage,
      isMobileFormPage,
      hasFcIdentity: !!getAccountIdentity().fcId
    })
    if (isRealnameFormPage) {
      wx.setNavigationBarTitle({ title: "实名认证" })
    } else if (isMobileFormPage) {
      wx.setNavigationBarTitle({ title: "绑定手机号" })
    } else {
      wx.setNavigationBarTitle({ title: "基础设置" })
    }
    if (!this.ensureAccountIdentity()) return
    this.loadAccountSecurity()
  },

  onShow() {
    if (!this.ensureAccountIdentity()) return
    this.loadAccountSecurity()
  },

  ensureAccountIdentity() {
    const identity = getAccountIdentity()
    if (identity.canUseAccountIdentity) return true

    wx.showModal({
      title: "请先登录",
      content: "",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去登录",
      success: res => {
        if (!res.confirm) {
          wx.navigateBack()
          return
        }
        userStateService.clearForceVisitorMode()
        wx.navigateTo({ url: "/pages/register/register?mode=existing" })
      }
    })
    return false
  },

  getRequestIdentity() {
    const identity = getAccountIdentity()
    return {
      fc_id: identity.fcId,
      guest_id: identity.guestId
    }
  },

  async loadAccountSecurity() {
    if (this.data.submitting) return

    this.setData({ loading: true })

    try {
      const res = await wx.cloud.callFunction({
        name: "realname_verify_service",
        data: {
          action: "getMine",
          ...this.getRequestIdentity()
        }
      })
      const result = res && res.result ? res.result : {}
      const record = result.ok && result.record ? result.record : null
      const completed = !!(record && record.account_security_completed)
      const realnameVerified = !!(record && record.realname && record.id_number_masked)
      const mobileBound = !!(record && record.mobile_masked)
      const savedRealname = normalizeText(record && record.realname)

      if (this.data.isMobileFormPage) {
        wx.setNavigationBarTitle({ title: mobileBound ? "修改手机号" : "绑定手机号" })
      }

      this.setData({
        completed,
        realnameVerified,
        mobileBound,
        nickname: normalizeText(record && record.nickname) ||
          normalizeText(wx.getStorageSync("fc_nickname")) ||
          normalizeText(wx.getStorageSync("guest_nickname")),
        realname: realnameVerified && this.data.isRealnameFormPage
          ? ""
          : (savedRealname || this.data.realname),
        realnameMasked: maskRealname(savedRealname),
        idNumberMasked: record && record.id_number_masked ? record.id_number_masked : "",
        mobileMasked: record && record.mobile_masked ? record.mobile_masked : "",
        idNumber: "",
        idNumberConfirm: "",
        mobile: "",
        mobileConfirm: "",
        agree: (this.data.isRealnameFormPage || this.data.isMobileFormPage) ? false : (completed ? true : this.data.agree)
      })
    } catch (error) {
      console.warn("读取账号安全信息失败：", error)
      wx.showToast({
        title: "账号安全信息读取失败",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  onFieldFocus(e) {
    const field = e && e.currentTarget && e.currentTarget.dataset
      ? normalizeText(e.currentTarget.dataset.field)
      : ""
    this.setData({ activeField: field })
  },

  onFieldBlur() {
    this.setData({ activeField: "" })
  },

  handleRealnameInput(e) {
    this.setData({ realname: e.detail.value || "" })
  },

  handleIdNumberInput(e) {
    this.setData({ idNumber: e.detail.value || "" })
  },

  handleIdNumberConfirmInput(e) {
    this.setData({ idNumberConfirm: e.detail.value || "" })
  },

  handleMobileInput(e) {
    this.setData({ mobile: e.detail.value || "" })
  },

  handleMobileConfirmInput(e) {
    this.setData({ mobileConfirm: e.detail.value || "" })
  },

  openRealnameForm() {
    wx.navigateTo({
      url: "/pkg/base/account_security/account_security?view=realname"
    })
  },

  openMobileForm() {
    wx.navigateTo({
      url: "/pkg/base/account_security/account_security?view=mobile"
    })
  },

  openProfileSettings() {
    if (this.data.hasFcIdentity) {
      wx.navigateTo({ url: "/pkg/base/identity/identity" })
      return
    }

    wx.showActionSheet({
      itemList: ["创建我的 OPC", "成为合作伙伴"],
      success: result => {
        if (result.tapIndex === 0) {
          wx.navigateTo({ url: "/pkg/base/opc_create/opc_create" })
          return
        }
        if (result.tapIndex === 1) {
          wx.navigateTo({ url: "/pkgBase/pages/merchant_apply_form/merchant_apply_form" })
        }
      }
    })
  },

  validateMobileForm() {
    const mobile = normalizeMobile(this.data.mobile)
    const mobileConfirm = normalizeMobile(this.data.mobileConfirm)
    if (!/^1[3-9]\d{9}$/.test(mobile)) return "请输入正确的手机号"
    if (mobile !== mobileConfirm) return "两次手机号输入不一致"
    if (!this.data.agree) return "请确认信息真实有效"
    return ""
  },

  async submitMobile() {
    if (this.data.submitting) return
    const wasMobileBound = this.data.mobileBound
    const errorMsg = this.validateMobileForm()
    if (errorMsg) {
      wx.showToast({ title: errorMsg, icon: "none" })
      return
    }

    this.setData({ submitting: true })
    try {
      const res = await wx.cloud.callFunction({
        name: "realname_verify_service",
        data: {
          action: "submitMobile",
          ...this.getRequestIdentity(),
          nickname: normalizeText(this.data.nickname),
          mobile: normalizeMobile(this.data.mobile)
        }
      })
      const result = res && res.result ? res.result : {}
      if (!result.ok) {
        wx.showToast({ title: result.message || "手机号保存失败", icon: "none" })
        return
      }
      const record = result.record || {}
      this.setData({
        mobileBound: true,
        mobileMasked: normalizeText(record.mobile_masked),
        completed: !!record.account_security_completed,
        mobile: "",
        mobileConfirm: "",
        agree: true
      })
      await userStateService.refreshUserState()
      wx.showToast({ title: wasMobileBound ? "手机号已修改" : "手机号已保存", icon: "success" })
      setTimeout(() => wx.navigateBack(), 500)
    } catch (error) {
      console.error("保存手机号失败：", error)
      wx.showToast({ title: "手机号保存失败", icon: "none" })
    } finally {
      this.setData({ submitting: false })
    }
  },

  startNicknameEdit() {
    this.setData({
      nicknameEditing: true,
      nicknameDraft: normalizeText(this.data.nickname),
      nicknamePassword: "",
      activeField: "nicknameDraft"
    })
  },

  cancelNicknameEdit() {
    this.setData({
      nicknameEditing: false,
      nicknameDraft: "",
      nicknamePassword: "",
      activeField: ""
    })
  },

  handleNicknameDraftInput(e) {
    this.setData({ nicknameDraft: e.detail.value || "" })
  },

  handleNicknamePasswordInput(e) {
    this.setData({ nicknamePassword: e.detail.value || "" })
  },

  async submitNicknameChange() {
    if (this.data.changingNickname) return
    const nickname = normalizeText(this.data.nickname)
    const newNickname = normalizeText(this.data.nicknameDraft)
    const currentPassword = String(this.data.nicknamePassword || "")

    if (newNickname.length < 2 || newNickname.length > 12) {
      wx.showToast({ title: "昵称需为2-12个字", icon: "none" })
      return
    }
    if (newNickname === nickname) {
      wx.showToast({ title: "昵称没有变化", icon: "none" })
      return
    }
    if (!currentPassword) {
      wx.showToast({ title: "请输入当前登录密码", icon: "none" })
      return
    }

    this.setData({ changingNickname: true })
    try {
      const res = await wx.cloud.callFunction({
        name: "identityPasswordAuth",
        data: {
          action: "changeNickname",
          nickname,
          newNickname,
          currentPassword
        }
      })
      const result = res && res.result ? res.result : {}
      if (!result.success) {
        wx.showToast({ title: result.message || "昵称修改失败", icon: "none" })
        return
      }

      wx.setStorageSync("fc_nickname", newNickname)
      wx.setStorageSync("guest_nickname", newNickname)
      wx.setStorageSync("active_subject_name", newNickname)
      const activeSubject = activeSubjectService.readActiveSubject()
      if (activeSubject && (activeSubject.subjectType === "guest" || activeSubject.subjectType === "personal")) {
        const renamedSubject = Object.assign({}, activeSubject, { subjectName: newNickname })
        activeSubjectService.writeActiveSubject(renamedSubject)
        try {
          await activeSubjectService.writeCloudActiveSubject(renamedSubject)
        } catch (error) {
          console.warn("昵称修改后同步当前身份名称失败：", error)
        }
      }
      userStateService.clearCachedUserState()
      this.setData({
        nickname: newNickname,
        nicknameDraft: "",
        nicknamePassword: "",
        nicknameEditing: false,
        activeField: ""
      })
      wx.showToast({ title: "昵称已修改", icon: "success" })
    } catch (error) {
      console.error("修改昵称失败：", error)
      wx.showToast({ title: "昵称修改失败", icon: "none" })
    } finally {
      this.setData({ changingNickname: false })
    }
  },

  togglePasswordPanel() {
    this.setData({
      passwordPanelVisible: !this.data.passwordPanelVisible,
      currentPassword: "",
      newPassword: "",
      confirmNewPassword: "",
      activeField: ""
    })
  },

  handleCurrentPasswordInput(e) {
    this.setData({ currentPassword: e.detail.value || "" })
  },

  handleNewPasswordInput(e) {
    this.setData({ newPassword: e.detail.value || "" })
  },

  handleConfirmNewPasswordInput(e) {
    this.setData({ confirmNewPassword: e.detail.value || "" })
  },

  validatePasswordChange() {
    const currentPassword = String(this.data.currentPassword || "")
    const newPassword = String(this.data.newPassword || "")
    const confirmNewPassword = String(this.data.confirmNewPassword || "")

    if (!currentPassword) return "请输入当前登录密码"
    if (/\s/.test(newPassword)) return "新密码不能包含空格"
    if (newPassword.length < 6 || newPassword.length > 24) return "新密码需为6-24位"
    if (newPassword !== confirmNewPassword) return "两次新密码输入不一致"
    if (currentPassword === newPassword) return "新密码不能与当前密码相同"
    return ""
  },

  async submitPasswordChange() {
    if (this.data.changingPassword) return
    const errorMsg = this.validatePasswordChange()
    if (errorMsg) {
      wx.showToast({ title: errorMsg, icon: "none" })
      return
    }

    const nickname = normalizeText(this.data.nickname) ||
      normalizeText(wx.getStorageSync("fc_nickname")) ||
      normalizeText(wx.getStorageSync("guest_nickname"))
    if (!nickname) {
      wx.showToast({ title: "未找到当前账号昵称", icon: "none" })
      return
    }

    this.setData({ changingPassword: true })
    try {
      const res = await wx.cloud.callFunction({
        name: "identityPasswordAuth",
        data: {
          action: "changePassword",
          nickname,
          currentPassword: String(this.data.currentPassword || ""),
          newPassword: String(this.data.newPassword || "")
        }
      })
      const result = res && res.result ? res.result : {}
      if (!result.success) {
        wx.showToast({ title: result.message || "密码修改失败", icon: "none" })
        return
      }

      this.setData({
        passwordPanelVisible: false,
        currentPassword: "",
        newPassword: "",
        confirmNewPassword: ""
      })
      wx.showToast({ title: "登录密码已修改", icon: "success" })
    } catch (error) {
      console.error("修改登录密码失败：", error)
      wx.showToast({ title: "密码修改失败", icon: "none" })
    } finally {
      this.setData({ changingPassword: false })
    }
  },

  toggleAgree() {
    this.setData({ agree: !this.data.agree })
  },

  validateForm() {
    const realname = normalizeText(this.data.realname)
    const idNumber = normalizeIdNumber(this.data.idNumber)
    const idNumberConfirm = normalizeIdNumber(this.data.idNumberConfirm)

    if (!realname) return "请输入真实姓名"
    if (!idNumber || !/^\d{17}[\dX]$/.test(idNumber)) return "请输入完整身份证号"
    if (idNumber !== idNumberConfirm) return "两次身份证号输入不一致"
    if (!this.data.agree) return "请确认信息真实有效"

    return ""
  },

  async submitAccountSecurity() {
    if (this.data.submitting) return
    if (!this.ensureAccountIdentity()) return
    const wasRealnameVerified = this.data.realnameVerified

    const errorMsg = this.validateForm()
    if (errorMsg) {
      wx.showToast({
        title: errorMsg,
        icon: "none"
      })
      return
    }

    this.setData({ submitting: true })

    try {
      const res = await wx.cloud.callFunction({
        name: "realname_verify_service",
        data: {
          action: "submit",
          ...this.getRequestIdentity(),
          nickname: normalizeText(wx.getStorageSync("fc_nickname")) || normalizeText(wx.getStorageSync("guest_nickname")),
          realname: normalizeText(this.data.realname),
          idNumber: normalizeIdNumber(this.data.idNumber)
        }
      })
      const result = res && res.result ? res.result : {}

      if (!result.ok) {
        wx.showToast({
          title: result.message || "保存失败",
          icon: "none"
        })
        return
      }

      const record = result.record || {}

      this.setData({
        completed: !!record.account_security_completed,
        realnameVerified: true,
        nickname: normalizeText(record.nickname) || normalizeText(this.data.nickname),
        realname: normalizeText(record.realname) || normalizeText(this.data.realname),
        realnameMasked: maskRealname(normalizeText(record.realname) || normalizeText(this.data.realname)),
        idNumberMasked: normalizeText(record.id_number_masked),
        mobileMasked: normalizeText(record.mobile_masked),
        idNumber: "",
        idNumberConfirm: "",
        mobile: "",
        mobileConfirm: "",
        agree: true
      })

      await userStateService.refreshUserState()

      wx.showToast({
        title: wasRealnameVerified ? "实名信息已修改" : "实名信息已登记",
        icon: "success"
      })
      setTimeout(() => wx.navigateBack(), 500)
    } catch (error) {
      console.error("保存账号安全信息失败：", error)
      wx.showToast({
        title: "保存失败",
        icon: "none"
      })
    } finally {
      this.setData({ submitting: false })
    }
  }
})
