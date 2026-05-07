function getTaskModalBoardStyle() {
  let systemInfo = {}
  let menuRect = null

  try {
    if (typeof wx.getWindowInfo === "function") {
      systemInfo = wx.getWindowInfo() || {}
    }
  } catch (error) {
    systemInfo = {}
  }

  try {
    if (typeof wx.getMenuButtonBoundingClientRect === "function") {
      menuRect = wx.getMenuButtonBoundingClientRect()
    }
  } catch (error) {
    menuRect = null
  }

  const statusBarHeight = Number(systemInfo.statusBarHeight || 20)
  const windowHeight = Number(systemInfo.windowHeight || 812)
  const screenHeight = Number(systemInfo.screenHeight || windowHeight || 812)
  const safeArea = systemInfo.safeArea || null
  const safeBottomInset = safeArea ? Math.max(0, screenHeight - safeArea.bottom) : 0

  const menuTop = Number((menuRect && menuRect.top) || (statusBarHeight + 8))
  const menuHeight = Number((menuRect && menuRect.height) || 32)
  const menuBottom = menuTop + menuHeight

  const boardTop = Math.round(menuBottom + 24)
  const boardBottomGap = Math.max(22, safeBottomInset + 18)
  const boardHeight = Math.max(420, windowHeight - boardTop - boardBottomGap)

  return [
    `margin-top:${boardTop}px`,
    `height:${boardHeight}px`
  ].join(";")
}

module.exports = {
  getTaskModalBoardStyle
}
