const INVITE_COVER_FILE_ID =
  "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/illustrations/invite/invite-cover-512.PNG"

const INVITE_SHARE_COVER_FILE_ID =
  "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/illustrations/invite/invite-share-cover.PNG"

const CHARLES_AVATAR_SRC = "/images/npc/charlie.png"

Page({
  data: {
    fcId: "",
    charlesAvatarUrl: CHARLES_AVATAR_SRC,
    nickname: "",
    inviteText: "",
    inviteLink: "",
    inviteCoverUrl: "",
    shareCoverUrl: "",
    posterVisible: false,
    posterLoading: false,
    posterWxacodeFileID: "",
    posterWxacodeImageUrl: ""
  },

  onLoad() {
    this.buildInviteInfo()
    this.loadInviteImages()
  },

  onShow() {
    this.buildInviteInfo()
  },

  buildInviteInfo() {
    const fcId = this.data.fcId || wx.getStorageSync("fc_id") || ""
    const nickname = wx.getStorageSync("fc_nickname") || "FC 成员"
    const inviteText = "不是每个人，\n都能走到这道门前。"
    const inviteLink =
      "/pages/share_entry/share_entry?ref=" + encodeURIComponent(fcId)

    this.setData({
      fcId,
      nickname,
      inviteText,
      inviteLink
    })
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

        wx.cloud.getTempFileURL({
          fileList: [fileID],
          success: (urlRes) => {
            const fileList = Array.isArray(urlRes.fileList) ? urlRes.fileList : []
            const item = fileList[0] || {}

            if (item.tempFileURL) {
              this.setData({
                posterWxacodeImageUrl: item.tempFileURL
              })
            }
          },
          fail: (urlErr) => {
            console.error("邀请小程序码临时链接获取失败：", urlErr)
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

    const shareData = {
      title: "这是一次城市级实验，\n恭喜你获得内测邀请。",
      path: "/pages/share_entry/share_entry?ref=" + encodeURIComponent(fcId)
    }

    if (this.data.shareCoverUrl) {
      shareData.imageUrl = this.data.shareCoverUrl
    }

    return shareData
  }
})
