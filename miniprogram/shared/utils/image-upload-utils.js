const DEFAULT_MAX_LONG_EDGE = 1600
const DEFAULT_JPEG_QUALITY = 0.82

function normalizePath(value) {
  return String(value || "").trim()
}

function getImageInfo(filePath) {
  return new Promise((resolve, reject) => {
    if (typeof wx === "undefined" || !wx || typeof wx.getImageInfo !== "function") {
      reject(new Error("wx.getImageInfo is unavailable"))
      return
    }

    wx.getImageInfo({
      src: filePath,
      success: resolve,
      fail: reject
    })
  })
}

function getTargetSize(info, maxLongEdge) {
  const width = Number(info && info.width) || 0
  const height = Number(info && info.height) || 0
  const longEdge = Math.max(width, height)

  if (!width || !height || !longEdge || longEdge <= maxLongEdge) {
    return { width, height, resized: false }
  }

  const scale = maxLongEdge / longEdge
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    resized: true
  }
}

function exportCanvasToTempFile(canvas, width, height, quality) {
  return new Promise((resolve, reject) => {
    const params = {
      canvas,
      width,
      height,
      destWidth: width,
      destHeight: height,
      fileType: "jpg",
      quality,
      success: res => {
        const tempFilePath = normalizePath(res && res.tempFilePath)
        if (tempFilePath) {
          resolve(tempFilePath)
        } else {
          reject(new Error("canvas export returned empty path"))
        }
      },
      fail: reject
    }

    if (typeof wx !== "undefined" && wx && typeof wx.canvasToTempFilePath === "function") {
      wx.canvasToTempFilePath(params)
      return
    }

    if (canvas && typeof canvas.toTempFilePath === "function") {
      canvas.toTempFilePath(params)
      return
    }

    reject(new Error("canvas export is unavailable"))
  })
}

function resizeWithOffscreenCanvas(filePath, width, height, quality) {
  return new Promise((resolve, reject) => {
    if (typeof wx === "undefined" || !wx || typeof wx.createOffscreenCanvas !== "function") {
      reject(new Error("wx.createOffscreenCanvas is unavailable"))
      return
    }

    const canvas = wx.createOffscreenCanvas({ type: "2d", width, height })
    const ctx = canvas && canvas.getContext && canvas.getContext("2d")
    const image = canvas && canvas.createImage && canvas.createImage()

    if (!canvas || !ctx || !image) {
      reject(new Error("offscreen canvas is unavailable"))
      return
    }

    image.onload = () => {
      try {
        ctx.clearRect(0, 0, width, height)
        ctx.drawImage(image, 0, 0, width, height)
        exportCanvasToTempFile(canvas, width, height, quality).then(resolve).catch(reject)
      } catch (error) {
        reject(error)
      }
    }
    image.onerror = reject
    image.src = filePath
  })
}

function compressWithWx(filePath, quality) {
  return new Promise((resolve, reject) => {
    if (typeof wx === "undefined" || !wx || typeof wx.compressImage !== "function") {
      reject(new Error("wx.compressImage is unavailable"))
      return
    }

    wx.compressImage({
      src: filePath,
      quality: Math.max(1, Math.min(100, Math.round(quality * 100))),
      success: res => {
        const tempFilePath = normalizePath(res && res.tempFilePath)
        if (tempFilePath) {
          resolve(tempFilePath)
        } else {
          reject(new Error("wx.compressImage returned empty path"))
        }
      },
      fail: reject
    })
  })
}

async function optimizeImageForDisplay(filePath, options) {
  const sourcePath = normalizePath(filePath)
  if (!sourcePath) return sourcePath

  const config = options || {}
  const maxLongEdge = Number(config.maxLongEdge) || DEFAULT_MAX_LONG_EDGE
  const quality = Number(config.quality) || DEFAULT_JPEG_QUALITY

  try {
    const info = await getImageInfo(sourcePath)
    const target = getTargetSize(info, maxLongEdge)
    if (!target.resized) return sourcePath

    try {
      return await resizeWithOffscreenCanvas(sourcePath, target.width, target.height, quality)
    } catch (canvasError) {
      console.warn("图片等比优化失败，尝试轻量优化：", canvasError)
      return await compressWithWx(sourcePath, quality)
    }
  } catch (error) {
    console.warn("图片信息读取失败，使用原图上传：", error)
    return sourcePath
  }
}

async function optimizeImagesForDisplay(paths, options) {
  const sourcePaths = Array.isArray(paths) ? paths : []
  const result = []
  for (let index = 0; index < sourcePaths.length; index += 1) {
    result.push(await optimizeImageForDisplay(sourcePaths[index], options))
  }
  return result
}

module.exports = {
  DEFAULT_MAX_LONG_EDGE,
  DEFAULT_JPEG_QUALITY,
  optimizeImageForDisplay,
  optimizeImagesForDisplay
}
