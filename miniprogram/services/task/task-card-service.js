const { getSafeString } = require("./task-cloud-service")

function getTaskCardConfig(task) {
  const config = task && task.taskCard
  return config && typeof config === "object" ? config : {}
}

function getTaskCardKey(task) {
  const taskCard = getTaskCardConfig(task)
  const customCardKey = getSafeString(taskCard.cardKey)

  if (customCardKey) {
    return customCardKey
  }

  const groupKey = getSafeString(task && (task.groupKey || task.moduleKey))
  const taskKey = getSafeString(task && task.key)

  if (!groupKey || !taskKey) {
    return ""
  }

  return `${groupKey}_${taskKey}`
}

function getTaskCardKeyFromCard(card) {
  if (!card || typeof card !== "object") {
    return ""
  }

  const customCardKey = getSafeString(card.cardKey)
  if (customCardKey) {
    return customCardKey
  }

  const groupKey = getSafeString(card.groupKey || card.moduleKey)
  const taskKey = getSafeString(card.key)

  if (!groupKey || !taskKey) {
    return ""
  }

  return `${groupKey}_${taskKey}`
}

module.exports = {
  getTaskCardConfig,
  getTaskCardKey,
  getTaskCardKeyFromCard
}