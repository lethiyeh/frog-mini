Page({
  data: {
    sourcePath: "",
    cropTitle: "拖动或双指缩放图片",
    cropDesc: "裁剪框固定为 1:1，确认后会导出正方形图片。",
    cropWidth: 300,
    cropHeight: 300,
    imageWidth: 300,
    imageHeight: 300,
    imageNaturalWidth: 0,
    imageNaturalHeight: 0,
    x: 0,
    y: 0,
    scale: 1,
    canvasWidth: 600,
    canvasHeight: 600
  },

  onLoad() {
    const cropPayload = wx.getStorageSync("pkgbase_image_crop_payload") || {}
    const sourcePath = cropPayload.sourcePath || wx.getStorageSync("pkgbase_square_crop_source") || ""
    if (!sourcePath) {
      wx.showToast({
        title: "未找到图片",
        icon: "none"
      })
      return
    }

    try {
      wx.removeStorageSync("pkgbase_image_crop_payload")
    } catch (error) {}

    let windowInfo = {}

    try {
      if (typeof wx.getWindowInfo === "function") {
        windowInfo = wx.getWindowInfo() || {}
      }
    } catch (error) {
      windowInfo = {}
    }

    const windowWidth = Number(windowInfo.windowWidth || 375)
    const windowHeight = Number(windowInfo.windowHeight || 667)
    const cropRatioWidth = Math.max(Number(cropPayload.cropWidth || 1), 1)
    const cropRatioHeight = Math.max(Number(cropPayload.cropHeight || 1), 1)
    const aspectRatio = cropRatioWidth / cropRatioHeight
    const maxCropWidth = Math.min(windowWidth - 48, 320)
    const maxCropHeight = Math.max(260, Math.min(windowHeight - 280, 520))
    let cropWidth = maxCropWidth
    let cropHeight = cropWidth / aspectRatio

    if (cropHeight > maxCropHeight) {
      cropHeight = maxCropHeight
      cropWidth = cropHeight * aspectRatio
    }

    wx.getImageInfo({
      src: sourcePath,
      success: info => {
        const imageRatio = info.width / info.height
        const imageWidth = imageRatio >= aspectRatio ? cropHeight * imageRatio : cropWidth
        const imageHeight = imageRatio >= aspectRatio ? cropHeight : cropWidth / imageRatio
        const x = (cropWidth - imageWidth) / 2
        const y = (cropHeight - imageHeight) / 2

        this.cropFrame = { x, y, scale: 1 }

        this.setData({
          sourcePath,
          cropTitle: String(cropPayload.title || "拖动或双指缩放图片"),
          cropDesc: String(cropPayload.desc || "裁剪框固定为 1:1，确认后会导出正方形图片。"),
          cropWidth,
          cropHeight,
          imageWidth,
          imageHeight,
          imageNaturalWidth: info.width,
          imageNaturalHeight: info.height,
          x,
          y,
          scale: 1,
          canvasWidth: Math.max(Number(cropPayload.exportWidth || 600), 300),
          canvasHeight: Math.max(Number(cropPayload.exportHeight || 600), 300)
        })
      },
      fail: () => {
        wx.showToast({
          title: "图片读取失败",
          icon: "none"
        })
      }
    })
  },

  handleMove(e) {
    this.cropFrame = Object.assign({}, this.cropFrame || {}, {
      x: e.detail.x,
      y: e.detail.y
    })
  },

  handleScale(e) {
    this.cropFrame = Object.assign({}, this.cropFrame || {}, {
      x: e.detail.x,
      y: e.detail.y,
      scale: e.detail.scale || 1
    })
  },

  handleCancel() {
    const eventChannel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (eventChannel && eventChannel.emit) {
      eventChannel.emit("cropcancel")
    }
    wx.navigateBack()
  },

  handleConfirm() {
    const cropFrame = this.cropFrame || {}
    const cropWidth = this.data.cropWidth
    const cropHeight = this.data.cropHeight
    const currentScale = Number(typeof cropFrame.scale === "number" ? cropFrame.scale : (this.data.scale || 1))
    const currentX = Number(typeof cropFrame.x === "number" ? cropFrame.x : (this.data.x || 0))
    const currentY = Number(typeof cropFrame.y === "number" ? cropFrame.y : (this.data.y || 0))
    const renderWidth = this.data.imageWidth * currentScale
    const renderHeight = this.data.imageHeight * currentScale
    const sourceWidth = this.data.imageNaturalWidth
    const sourceHeight = this.data.imageNaturalHeight
    const sx = Math.max(0, (0 - currentX) / renderWidth * sourceWidth)
    const sy = Math.max(0, (0 - currentY) / renderHeight * sourceHeight)
    const sw = Math.min(sourceWidth - sx, cropWidth / renderWidth * sourceWidth)
    const sh = Math.min(sourceHeight - sy, cropHeight / renderHeight * sourceHeight)
    const canvasWidth = this.data.canvasWidth
    const canvasHeight = this.data.canvasHeight
    const ctx = wx.createCanvasContext("cropCanvas", this)

    wx.showLoading({
      title: "裁剪中..."
    })
    ctx.clearRect(0, 0, canvasWidth, canvasHeight)
    ctx.drawImage(this.data.sourcePath, sx, sy, sw, sh, 0, 0, canvasWidth, canvasHeight)
    ctx.draw(false, () => {
      wx.canvasToTempFilePath({
        canvasId: "cropCanvas",
        width: canvasWidth,
        height: canvasHeight,
        destWidth: canvasWidth,
        destHeight: canvasHeight,
        fileType: "jpg",
        success: res => {
          wx.hideLoading()
          const eventChannel = this.getOpenerEventChannel && this.getOpenerEventChannel()
          if (eventChannel && eventChannel.emit) {
            eventChannel.emit("cropdone", {
              tempFilePath: res.tempFilePath
            })
          }
          wx.navigateBack()
        },
        fail: () => {
          wx.hideLoading()
          wx.showToast({
            title: "裁剪失败",
            icon: "none"
          })
        }
      }, this)
    })
  }
})
