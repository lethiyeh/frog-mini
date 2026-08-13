function showPendingToast(title = "这条任务线还在搭") {
  wx.showToast({
    title,
    icon: "none"
  })
}

function openRoute(route, type) {
  const safeRoute = String(route || "").trim()
  const safeType = String(type || "").trim()

  if (!safeRoute) {
    showPendingToast()
    return
  }

  if (safeType === "switchTab") {
    wx.switchTab({
      url: safeRoute
    })
    return
  }

  wx.navigateTo({
    url: safeRoute
  })
}

function routeTaskHomeItem(item) {
  const taskItem = item || {}
  openRoute(taskItem.url, taskItem.routeType)
}

function routeTaskCenterItem(item) {
  const taskItem = item || {}
  const status = String(taskItem.status || "").trim()

  if (!taskItem || !taskItem.key) {
    showPendingToast()
    return
  }

  if (status === "locked") {
    showPendingToast("这一步还没解锁")
    return
  }

  openRoute(taskItem.url, taskItem.routeType)
}

function routeTaskCenterKey(key) {
  const taskKey = String(key || "").trim()

  if (taskKey === "verify") {
    wx.navigateTo({
      url: "/pkg/base/realname_verify/realname_verify"
    })
    return
  }

  if (taskKey === "browse_product" || taskKey === "first_purchase") {
    wx.switchTab({
      url: "/pages/treasure/treasure"
    })
    return
  }

  if (taskKey === "review") {
    wx.navigateTo({
      url: "/pages/review_task/review_task"
    })
    return
  }

  showPendingToast()
}

module.exports = {
  routeTaskHomeItem,
  routeTaskCenterItem,
  routeTaskCenterKey
}
