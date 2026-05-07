const { getTaskModules } = require("./task-registry")
const reviewPrepareModule = require("./modules/review_prepare/index")
const reviewActiveModule = require("./modules/review_active/index")
const userStateService = require("../../shared/services/user-state-service")

let taskUserState = null

function setTaskUserState(state) {
  taskUserState = state && typeof state === "object" ? state : null
}

function getTaskUserState() {
  return taskUserState || userStateService.getCachedUserState()
}

function getTaskStats() {
  const state = getTaskUserState()
  return (state && state.taskStats) || {}
}

function getEvalCount() {
  return Number(getTaskStats().pendingReviewCount || 0)
}

function getPurchaseCount() {
  return Number(getTaskStats().purchaseCount || 0)
}

function getInviteSuccessCount() {
  return Number(getTaskStats().inviteSuccessCount || 0)
}

function getRecommendSuccessCount() {
  return Number(getTaskStats().recommendSuccessCount || 0)
}

function getIsVerified() {
  return !!getTaskUserState().verified
}

function safeRun(task, methodName, fallback) {
  if (!task || typeof task[methodName] !== "function") {
    return fallback
  }

  try {
    return task[methodName]()
  } catch (error) {
    return fallback
  }
}

function getTaskCardConfig(task) {
  const config = task && task.taskCard
  return config && typeof config === "object" ? config : {}
}

function getTaskHomeTabs() {
  return [
    { key: "newbie", text: "新手任务", tone: "purple" },
    { key: "mainline", text: "主线任务", tone: "green" },
    { key: "role", text: "角色任务", tone: "orange" },
    { key: "honor", text: "卡片收藏", tone: "blue" }
  ]
}

function buildTaskCardFromTask(task, moduleItem) {
  const taskCard = getTaskCardConfig(task)

  return {
    key: String(task.key || ""),
    cardKey: String(taskCard.cardKey || ""),
    moduleKey: String(task.moduleKey || moduleItem.key || ""),
    groupKey: String(task.groupKey || task.moduleKey || moduleItem.key || ""),
    sort: Number(task.sort || 0),
    tab: String(moduleItem.key || ""),
    tone: String(taskCard.tone || task.tone || moduleItem.tone || "green"),

    title: String(taskCard.title || task.title || ""),
    seriesLabel: String(taskCard.seriesLabel || ""),
    desc: String(taskCard.subtitle || task.desc || ""),
    rewardText: String(task.rewardText || ""),
    actionText: String(taskCard.buttonText || task.actionText || "去完成"),

    routeType: String(task.routeType || ""),
    url: String(task.url || ""),

    iconPath: String(taskCard.previewImagePath || ""),
    fullImagePath: String(taskCard.fullImagePath || ""),

    lockedText: String(taskCard.lockedText || "未收集"),
    collectedText: String(taskCard.collectedText || "已收录"),

    pendingText: String(taskCard.pendingText || task.desc || ""),
    doneText: String(taskCard.doneText || ""),
    shareText: String(taskCard.shareText || ""),

    progressText: safeRun(task, "getProgressText", "0/1"),
    progressPercent: safeRun(task, "getProgressPercent", 0),

    done: safeRun(task, "isDone", false)
  }
}

function buildTaskHomeCards() {
  const modules = getTaskModules()
  const activeCards = []

  ;(modules || []).forEach(moduleItem => {
    const taskList = Array.isArray(moduleItem.tasks) ? moduleItem.tasks : []

    taskList.forEach(task => {
      const visible = safeRun(task, "showWhen", true)
      if (!visible) return

      const card = buildTaskCardFromTask(task, moduleItem)
      if (!card.done) {
        activeCards.push(card)
      }
    })
  })

  return activeCards.sort((a, b) => Number(a.sort || 0) - Number(b.sort || 0))
}

function getVisibleTaskHomeCards(tabKey, allTaskCards) {
  const safeKey = String(tabKey || "newbie").trim()
  const list = Array.isArray(allTaskCards) ? allTaskCards : []

  return list.filter(item => item.tab === safeKey)
}

function getTaskCenterTabs() {
  return [
    { key: "all", text: "全部步骤" },
    { key: "prepare", text: "前置准备" },
    { key: "review", text: "待评价" },
    { key: "done", text: "已完成" }
  ]
}

function pickCurrentTask(taskList) {
  const list = Array.isArray(taskList) ? taskList.slice() : []
  const activeTask = list.find(item => item.status === "active")
  if (activeTask) return activeTask

  const pendingTask = list.find(item => item.status === "pending")
  if (pendingTask) return pendingTask

  const lockedTask = list.find(item => item.status === "locked")
  if (lockedTask) return lockedTask

  return (
    list[0] || {
      id: "task-empty",
      key: "task-empty",
      title: "评价任务正在整理中",
      desc: "很快这里就会接入新的评价任务。",
      rewardText: "敬请期待",
      status: "coming",
      statusText: "未开放",
      actionText: "稍后再来",
      tone: "blue",
      routeType: "",
      url: "",
      sort: 0,
      progressText: "待开放",
      progressPercent: 0,
      done: false
    }
  )
}

function buildTaskCenterTaskFromModuleTask(task, options = {}) {
  const {
    groupLabel = "",
    moduleTone = "green",
    sort = 0
  } = options

  const done = safeRun(task, "isDone", false)
  const rawStatus = safeRun(task, "getStatus", "")
  let status = rawStatus || (done ? "done" : "pending")

  if (done) {
    status = "done"
  }

  let statusText = safeRun(task, "getStatusText", "")

  if (!statusText) {
    if (status === "done") statusText = "已完成"
    if (status === "pending") statusText = "未完成"
    if (status === "active") statusText = "待处理"
    if (status === "locked") statusText = "待解锁"
  }

  const taskCard = getTaskCardConfig(task)
  const title = String(taskCard.title || task.title || "")
  const desc = String(taskCard.subtitle || task.desc || "")
  const rewardText = String(task.rewardText || "")
  const routeType = String(task.routeType || "")
  const url = String(task.url || "")
  const progressText = safeRun(task, "getProgressText", done ? "1/1" : "0/1")
  const progressPercent = safeRun(task, "getProgressPercent", done ? 100 : 0)
  const tone = String(taskCard.tone || task.tone || moduleTone || "green").trim()

  let actionText = String(taskCard.buttonText || task.actionText || "去完成")

  if (status === "done") {
    actionText = "已完成"
  }

  if (status === "locked") {
    actionText = "等待解锁"
  }

  return {
    id: `task-${String(task.key || "")}`,
    key: String(task.key || ""),
    moduleKey: String(task.moduleKey || ""),
    groupKey: String(task.groupKey || task.moduleKey || ""),
    title,
    desc,
    rewardText,
    status,
    statusText,
    actionText,
    tone,
    sort,
    groupLabel,
    routeType,
    url,
    progressText,
    progressPercent,
    done
  }
}

function buildTaskCenterState() {
  const prepareTaskList = Array.isArray(reviewPrepareModule.tasks) ? reviewPrepareModule.tasks : []
  const reviewTaskList = Array.isArray(reviewActiveModule.tasks) ? reviewActiveModule.tasks : []

  const prepareTasks = prepareTaskList.map((task, index) =>
    buildTaskCenterTaskFromModuleTask(task, {
      groupLabel: "前置准备",
      moduleTone: reviewPrepareModule.tone || "green",
      sort: index + 1
    })
  )

  const reviewTasks = reviewTaskList.map((task, index) =>
    buildTaskCenterTaskFromModuleTask(task, {
      groupLabel: "待评价",
      moduleTone: reviewActiveModule.tone || "red",
      sort: prepareTasks.length + index + 1
    })
  )

  const doneTasks = [...prepareTasks, ...reviewTasks]
    .filter(item => item.status === "done")
    .map(item => ({
      ...item,
      actionText: "已完成"
    }))

  const allTasks = [
    ...prepareTasks,
    ...reviewTasks
  ]

  const currentTask = pickCurrentTask(
    [...prepareTasks, ...reviewTasks].filter(item => item.status !== "done")
  )

  const totalCount = allTasks.length
  const doneCount = allTasks.filter(item => item.status === "done").length
  const progressPercent = Math.max(
    0,
    Math.min(100, Math.round((doneCount / Math.max(totalCount, 1)) * 100))
  )

  const rewardText = Array.from(
    new Set(
      allTasks
        .map(item => String(item.rewardText || "").trim())
        .filter(Boolean)
    )
  ).join(" · ")

  const overviewCard = {
    title: "评价任务线",
    sub: "先把评价前的几步走通，真正的判断才会开始留下记录。",
    progressText: `${doneCount}/${totalCount}`,
    rewardText: rewardText || "等待接入",
    progressPercent,
    progressWidth: `${progressPercent}%`,
    statusText: currentTask.status === "coming" ? "未开放" : "进行中",
    actionText: currentTask.actionText || "稍后再来"
  }

  const taskGroups = {
    all: allTasks,
    prepare: prepareTasks,
    review: reviewTasks,
    done: doneTasks
  }

  return {
    overviewCard,
    currentTask,
    taskGroups
  }
}

function getTaskCenterGroupMeta(tabKey, visibleTaskList) {
  const safeKey = String(tabKey || "all").trim()
  const list = Array.isArray(visibleTaskList) ? visibleTaskList : []

  const groupMetaMap = {
    all: {
      title: "评价任务全览",
      sub: "先把前置步骤完成，再推进真正的评价任务。"
    },
    prepare: {
      title: "前置准备",
      sub: "这些步骤完成后，评价入口才会真正亮起。"
    },
    review: {
      title: "待评价",
      sub: "已经满足条件的评价任务，会收进这里。"
    },
    done: {
      title: "已完成",
      sub: list.length > 0 ? "这些步骤你已经完成了。" : "完成后的步骤会收进这里。"
    }
  }

  return groupMetaMap[safeKey] || {
    title: "任务列表",
    sub: ""
  }
}

function getTaskCenterVisibleList(tabKey, taskGroups) {
  const safeKey = String(tabKey || "all").trim()
  const groups = taskGroups || {}
  return groups[safeKey] || []
}

module.exports = {
  getEvalCount,
  getPurchaseCount,
  getInviteSuccessCount,
  getRecommendSuccessCount,
  getIsVerified,
  setTaskUserState,
  getTaskUserState,
  getTaskHomeTabs,
  buildTaskHomeCards,
  getVisibleTaskHomeCards,
  getTaskCenterTabs,
  buildTaskCenterState,
  getTaskCenterGroupMeta,
  getTaskCenterVisibleList
}
