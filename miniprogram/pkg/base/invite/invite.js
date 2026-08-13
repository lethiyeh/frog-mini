const INVITE_COVER_FILE_ID =
  "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/illustrations/invite/invite-cover-512.PNG.png"

const INVITE_SHARE_COVER_FILE_ID =
  "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/illustrations/invite/invite-share-cover.jpg"

const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")
const relationshipInviteService = require("../../../shared/services/relationship-invite-service")

function getInviteIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()

  return {
    fcId,
    forceVisitorMode,
    canUseFcIdentity: !!fcId && !forceVisitorMode
  }
}

Page({
  data: {
    fcId: "",
    nickname: "",
    inviteText: "",
    inviteLink: "",
    inviteCoverUrl: "",
    shareCoverUrl: "",
    activeSubject: null,
    inviteSubjectLabel: "个人 FC-ID",
    posterVisible: false,
    posterLoading: false,
    posterWxacodeFileID: "",
    posterWxacodeImageUrl: "",
    recipientMode: false,
    recipientLoading: false,
    accepting: false,
    inviteToken: "",
    relationshipInvite: null,
    relationshipError: "",
    entityInviteReady: false,
    currentTargetType: "personal",
    currentTargetId: "",
    currentTargetName: "个人身份"
  },

  onLoad(options = {}) {
    const inviteToken = String(options.token || "").trim()
    if (inviteToken) {
      this.setData({ recipientMode: true, inviteToken })
      this.loadRelationshipInvite(inviteToken)
      return
    }
    if (!this.ensureInviteIdentity()) return

    this.buildInviteInfo()
    this.loadInviteImages()
  },

  onShow() {
    if (this.data.recipientMode) {
      this.resolveCurrentTargetIdentity()
      return
    }
    if (!this.ensureInviteIdentity()) return

    this.buildInviteInfo()
  },

  ensureInviteIdentity() {
    const activeSubject = activeSubjectService.getActiveSubject()
    if (activeSubjectService.isEntitySubject(activeSubject)) return true
    const identity = getInviteIdentity()
    if (identity.canUseFcIdentity) return true

    this.showInviteIdentityGuide(identity)
    return false
  },

  showInviteIdentityGuide(identity = getInviteIdentity()) {
    const shouldEnterExisting = identity.forceVisitorMode && !!identity.fcId

    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      confirmText: "去登录",
      cancelText: "先返回",
      success: res => {
        if (!res || !res.confirm) return

        if (shouldEnterExisting) {
          userStateService.clearForceVisitorMode()
          wx.navigateTo({
            url: "/pages/register/register"
          })
          return
        }

        wx.navigateTo({
          url: "/pages/register/register"
        })
      }
    })
  },

  buildInviteInfo() {
    const identity = getInviteIdentity()
    const fcId = this.data.fcId || (identity.canUseFcIdentity ? identity.fcId : "")
    const nickname = wx.getStorageSync("fc_nickname") || "FC 成员"
    const activeSubject = activeSubjectService.getActiveSubject()
    const isEntitySubject = activeSubjectService.isEntitySubject(activeSubject)
    const isStoreSubject = activeSubjectService.isStoreSubject(activeSubject)
    const inviteText = "邀请你参加OPC轻创业平台内测"
    const inviteLink = isEntitySubject
      ? this.data.inviteLink
      : isStoreSubject
      ? this.buildStoreInvitePath(activeSubject)
      : this.buildPersonalInvitePath(fcId)

    this.setData({
      fcId,
      nickname,
      inviteText,
      inviteLink,
      activeSubject,
      inviteSubjectLabel: isEntitySubject ? "企业 ENT-ID" : (isStoreSubject ? "店铺 ID" : "个人 FC-ID")
    })
    if (isEntitySubject && !this.data.entityInviteReady && !this.entityInviteCreating) {
      this.createEntityRelationshipInvite(activeSubject)
    }
  },

  async createEntityRelationshipInvite(subject) {
    const entId = String(subject.entId || subject.subjectId || "").trim()
    if (!entId) return
    this.entityInviteCreating = true
    try {
      const result = await relationshipInviteService.createEntityInvite(entId)
      const invite = result.invite || {}
      const token = String(invite.token || "").trim()
      if (!token) throw new Error("邀请令牌生成失败")
      this.setData({
        inviteToken: token,
        inviteLink: `/pkg/base/invite/invite?token=${encodeURIComponent(token)}`,
        entityInviteReady: true
      })
    } catch (error) {
      console.error("企业邀请生成失败：", error)
      wx.showToast({ title: error.message || "邀请生成失败", icon: "none" })
    } finally {
      this.entityInviteCreating = false
    }
  },

  async loadRelationshipInvite(token) {
    this.setData({ recipientLoading: true, relationshipError: "" })
    try {
      const result = await relationshipInviteService.resolveInvite(token)
      this.setData({ relationshipInvite: result.invite || null })
      this.resolveCurrentTargetIdentity()
    } catch (error) {
      this.setData({ relationshipError: error.message || "邀请已失效" })
    } finally {
      this.setData({ recipientLoading: false })
    }
  },

  resolveCurrentTargetIdentity() {
    const subject = activeSubjectService.getActiveSubject()
    if (activeSubjectService.isEntitySubject(subject)) {
      this.setData({
        currentTargetType: "entity",
        currentTargetId: String(subject.entId || subject.subjectId || "").trim(),
        currentTargetName: String(subject.subjectName || "当前企业").trim()
      })
      return
    }
    const fcId = String(wx.getStorageSync("fc_id") || "").trim()
    const guestId = String(wx.getStorageSync("guest_id") || "").trim()
    this.setData({
      currentTargetType: "personal",
      currentTargetId: fcId || guestId,
      currentTargetName: String(wx.getStorageSync("fc_nickname") || wx.getStorageSync("guest_nickname") || "个人身份").trim()
    })
  },

  hasCurrentTargetIdentity() {
    return !!String(this.data.currentTargetId || "").trim()
  },

  goRegisterForRelationshipInvite() {
    const redirect = `/pkg/base/invite/invite?token=${encodeURIComponent(this.data.inviteToken || "")}`
    wx.navigateTo({
      url: `/pages/register/register?mode=create&redirect=${encodeURIComponent(redirect)}`
    })
  },

  goCreateEntityForRelationshipInvite() {
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_apply_form/merchant_apply_form?inviteToken=${encodeURIComponent(this.data.inviteToken || "")}`
    })
  },

  async acceptRelationshipInvite() {
    if (this.data.accepting) return
    if (!this.hasCurrentTargetIdentity()) {
      this.goRegisterForRelationshipInvite()
      return
    }
    this.triggerImpactFeedback()
    this.setData({ accepting: true })
    try {
      const result = await relationshipInviteService.acceptInvite({
        token: this.data.inviteToken,
        targetType: this.data.currentTargetType,
        targetId: this.data.currentTargetId
      })
      wx.showModal({
        title: result.alreadyAccepted ? "已经加入" : "加入成功",
        content: "这是一条主体关系记录，不会自动改变你的收益绑定或当前身份。",
        showCancel: false,
        confirmText: "知道了"
      })
    } catch (error) {
      wx.showToast({ title: error.message || "加入失败", icon: "none" })
    } finally {
      this.setData({ accepting: false })
    }
  },

  buildPersonalInvitePath(fcId) {
    return "/pages/register/register?ref=" + encodeURIComponent(fcId || "")
  },

  buildStoreInvitePath(subject) {
    const query = activeSubjectService.buildStoreShareQuery(subject, "merchant_invite_user")
    if (!query) return this.buildPersonalInvitePath(this.data.fcId || wx.getStorageSync("fc_id") || "")

    return `/pages/register/register?${query}`
  },

  triggerImpactFeedback() {
    if (typeof wx.vibrateShort !== "function") return

    wx.vibrateShort({
      type: "medium",
      fail() {
        wx.vibrateShort()
      }
    })
  },

  loadInviteImages() {
    wx.cloud.getTempFileURL({
      fileList: [INVITE_COVER_FILE_ID, INVITE_SHARE_COVER_FILE_ID],
      success: (res) => {
        const fileList = Array.isArray(res.fileList) ? res.fileList : []

        const inviteCoverItem =
          fileList.find(item => item.fileID === INVITE_COVER_FILE_ID) || {}

        const shareCoverItem =
          fileList.find(item => item.fileID === INVITE_SHARE_COVER_FILE_ID) || {}

        this.setData({
          inviteCoverUrl: inviteCoverItem.tempFileURL || "",
          shareCoverUrl: shareCoverItem.tempFileURL || ""
        })
      },
      fail: (err) => {
        console.error("邀请页云图片获取失败", err)
        this.setData({
          inviteCoverUrl: "",
          shareCoverUrl: ""
        })
      }
    })
  },

  goBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack({
        delta: 1
      })
    } else {
      wx.switchTab({
        url: "/pages/base/base"
      })
    }
  },

  handleInvitePosterTap() {
    this.triggerImpactFeedback()

    if (!this.data.fcId) {
      wx.showToast({
        title: "邀请信息不存在",
        icon: "none"
      })
      return
    }

    if (this.data.posterLoading) return

    if (activeSubjectService.isStoreSubject(this.data.activeSubject)) {
      wx.showToast({
        title: "店铺邀请请先点发送邀请",
        icon: "none"
      })
      return
    }

    const fcId = this.data.fcId || wx.getStorageSync("fc_id") || ""

    this.setData({
      posterLoading: true
    })

    wx.cloud.callFunction({
      name: "generateInviteWxacode",
      data: {
        fcId
      },
      success: (res) => {
        console.log("generateInviteWxacode result:", res)

        const result = (res && res.result) || {}

        if (!result.success) {
          console.error("generateInviteWxacode failed result:", res)
          wx.showToast({
            title: "生成失败",
            icon: "none"
          })
          return
        }

        const fileID = result.data && result.data.fileID ? result.data.fileID : ""

        wx.showToast({
          title: "生成成功",
          icon: "success"
        })

        if (!fileID) return

        this.setData({
          posterVisible: true,
          posterWxacodeFileID: fileID,
          posterWxacodeImageUrl: fileID
        })

        wx.cloud.downloadFile({
          fileID,
          success: (downloadRes) => {
            if (downloadRes && downloadRes.tempFilePath) {
              this.setData({
                posterWxacodeImageUrl: downloadRes.tempFilePath
              })
            }
          },
          fail: (downloadErr) => {
            console.error("邀请小程序码下载失败：", downloadErr)
          }
        })
      },
      fail: (err) => {
        console.error("generateInviteWxacode call failed:", err)
        wx.showToast({
          title: "生成失败",
          icon: "none"
        })
      },
      complete: () => {
        this.setData({
          posterLoading: false
        })
      }
    })
  },

  closeInvitePoster() {
    this.triggerImpactFeedback()

    this.setData({
      posterVisible: false
    })
  },

  stopPosterTouchMove() {},

  saveInvitePoster() {
    this.triggerImpactFeedback()

    wx.showToast({
      title: "海报保存功能即将开放",
      icon: "none"
    })
  },

  handleShareButtonTap() {
    this.triggerImpactFeedback()
  },

  copyFcId() {
    if (!this.data.fcId) {
      wx.showToast({
        title: "FC-ID 不存在",
        icon: "none"
      })
      return
    }

    wx.setClipboardData({
      data: this.data.fcId,
      success: () => {
        wx.showToast({
          title: "FC-ID 已复制",
          icon: "success"
        })
      }
    })
  },

  onShareAppMessage() {
    const fcId = this.data.fcId || ""
    const activeSubject = this.data.activeSubject || activeSubjectService.getActiveSubject()
    const isStoreSubject = activeSubjectService.isStoreSubject(activeSubject)
    const isEntitySubject = activeSubjectService.isEntitySubject(activeSubject)

    const shareData = {
      title: "邀请你参加OPC轻创业平台内测",
      path: isEntitySubject
        ? (this.data.inviteLink || "/pkg/base/invite/invite")
        : isStoreSubject
        ? this.buildStoreInvitePath(activeSubject)
        : this.buildPersonalInvitePath(fcId)
    }

    if (this.data.shareCoverUrl) {
      shareData.imageUrl = this.data.shareCoverUrl
    }

    return shareData
  }
})
