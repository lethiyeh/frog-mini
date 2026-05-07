const { getTaskModules } = require("./task-registry")
const { getSafeString } = require("./task-cloud-service")

function buildCollectionTaskEntries({
  collectionModuleKeys = [],
  getTaskCardConfig,
  getTaskCardKey
}) {
  const modules = getTaskModules()
  const moduleMap = {}

  ;(modules || []).forEach(item => {
    moduleMap[String(item.key || "")] = item || {}
  })

  const list = []

  ;(collectionModuleKeys || []).forEach(moduleKey => {
    const targetModule = moduleMap[moduleKey] || {}
    const taskList = Array.isArray(targetModule.tasks) ? targetModule.tasks : []

    taskList
      .slice()
      .sort((a, b) => Number(a.sort || 0) - Number(b.sort || 0))
      .forEach(task => {
        const taskCard =
          typeof getTaskCardConfig === "function" ? getTaskCardConfig(task) : {}

        list.push({
          moduleKey,
          moduleTitle: moduleKey === "mainline" ? "主线任务" : "角色任务",
          moduleTone: getSafeString(targetModule.tone || "green"),
          task,
          taskCard,
          cardKey:
            typeof getTaskCardKey === "function" ? getTaskCardKey(task) : ""
        })
      })
  })

  return list
}

function buildLocalCollectionSections({
  collectionModuleKeys = [],
  getTaskCardConfig,
  getTaskCardKey,
  safeRun
}) {
  const modules = getTaskModules()

  return (collectionModuleKeys || []).map(moduleKey => {
    const targetModule =
      (modules || []).find(item => String(item.key || "") === moduleKey) || {}
    const taskList = Array.isArray(targetModule.tasks) ? targetModule.tasks : []

    const cards = taskList
      .slice()
      .sort((a, b) => Number(a.sort || 0) - Number(b.sort || 0))
      .map(task => {
        const taskCard =
          typeof getTaskCardConfig === "function" ? getTaskCardConfig(task) : {}

        return {
          key: `collection_${String(task.key || "")}`,
          cardKey:
            typeof getTaskCardKey === "function" ? getTaskCardKey(task) : "",
          taskKey: String(task.key || ""),
          moduleKey: String(task.moduleKey || ""),
          groupKey: String(task.groupKey || task.moduleKey || ""),
          title: String(taskCard.title || task.title || ""),
          seriesLabel: String(taskCard.seriesLabel || ""),
          tone: String(taskCard.tone || task.tone || targetModule.tone || "green"),
          iconPath: String(taskCard.previewImagePath || ""),
          fullImagePath: String(taskCard.fullImagePath || ""),
          isCollected:
            typeof safeRun === "function" ? safeRun(task, "isDone", false) : false,
          lockedText: String(taskCard.lockedText || "未收集"),
          collectedText: String(taskCard.collectedText || "已收录"),
          pendingText: String(taskCard.pendingText || task.desc || ""),
          doneText: String(taskCard.doneText || ""),
          shareText: String(taskCard.shareText || ""),
          routeType: String(task.routeType || ""),
          url: String(task.url || "")
        }
      })

    return {
      key: `${moduleKey}_collection`,
      title: moduleKey === "mainline" ? "主线任务" : "角色任务",
      cards
    }
  }).filter(item => Array.isArray(item.cards) && item.cards.length > 0)
}

module.exports = {
  buildCollectionTaskEntries,
  buildLocalCollectionSections
}