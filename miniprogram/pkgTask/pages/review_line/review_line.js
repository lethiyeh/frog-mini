const {
  getTaskCenterTabs,
  buildTaskCenterState,
  getTaskCenterGroupMeta,
  getTaskCenterVisibleList
} = require("../../../services/task/task-service")

const {
  routeTaskCenterItem
} = require("../../../services/task/task-router")

Page({
  data: {
    overviewCard: {},
    currentTask: {},
    taskTabs: getTaskCenterTabs(),
    currentTaskTab: "all",
    activeTaskGroupTitle: "",
    activeTaskGroupSub: "",
    visibleTaskList: [],
    taskGroups: {
      all: [],
      prepare: [],
      review: [],
      done: []
    }
  },

  onLoad() {
    this.syncTaskCenterData()
  },

  onShow() {
    this.syncTaskCenterData()
  },

  syncTaskCenterData() {
    const {
      overviewCard,
      currentTask,
      taskGroups
    } = buildTaskCenterState()

    this.setData(
      {
        overviewCard,
        currentTask,
        taskGroups
      },
      () => {
        this.updateVisibleTaskList()
      }
    )
  },

  switchTaskTab(e) {
    const key =
      (e && e.detail && e.detail.key) ||
      (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.key) ||
      "all"

    this.setData(
      {
        currentTaskTab: key
      },
      () => {
        this.updateVisibleTaskList()
      }
    )
  },

  updateVisibleTaskList() {
    const visibleTaskList = getTaskCenterVisibleList(
      this.data.currentTaskTab,
      this.data.taskGroups
    )

    const groupMeta = getTaskCenterGroupMeta(
      this.data.currentTaskTab,
      visibleTaskList
    )

    this.setData({
      activeTaskGroupTitle: groupMeta.title,
      activeTaskGroupSub: groupMeta.sub,
      visibleTaskList
    })
  },

  findTaskByKey(key) {
    const safeKey = String(key || "").trim()
    if (!safeKey) return null

    const currentTask = this.data.currentTask || {}
    if (String(currentTask.key || "").trim() === safeKey) {
      return currentTask
    }

    const taskGroups = this.data.taskGroups || {}
    const groupKeys = Object.keys(taskGroups)

    for (let i = 0; i < groupKeys.length; i += 1) {
      const list = Array.isArray(taskGroups[groupKeys[i]]) ? taskGroups[groupKeys[i]] : []
      const matched = list.find(item => String((item && item.key) || "").trim() === safeKey)
      if (matched) {
        return matched
      }
    }

    return null
  },

  openCurrentTask() {
    routeTaskCenterItem(this.data.currentTask || {})
  },

  openTaskItem(e) {
    const key = (e && e.currentTarget && e.currentTarget.dataset && e.currentTarget.dataset.key) || ""
    const taskItem = this.findTaskByKey(key)
    routeTaskCenterItem(taskItem || {})
  },

  handleTaskListTap(e) {
    const item = (e && e.detail && e.detail.item) || {}
    routeTaskCenterItem(item)
  }
})