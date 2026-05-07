function getSafeString(value) {
  if (value === undefined || value === null) {
    return ""
  }
  return String(value).trim()
}

function buildTaskItemModalData({
  item = {},
  template = {}
}) {
  const isDoneItem = item.done === true || item.stepState === "done"

  return {
    cardModalMode: isDoneItem ? "done" : "pending",
    currentModalCard: {
      title: getSafeString(item.title),
      seriesLabel: getSafeString(item.seriesLabel),
      imagePath: getSafeString(
        template.fullImagePath ||
        template.fullUrl ||
        template.fullFileId ||
        item.fullImagePath ||
        item.iconPath
      ),
      displayText: isDoneItem
        ? getSafeString(item.doneText || "你已经完成了这个任务")
        : getSafeString(item.pendingText || item.desc),
      actionText: isDoneItem ? "" : getSafeString(item.actionText || "去完成"),
      routeType: getSafeString(item.routeType),
      url: getSafeString(item.url),
      moduleKey: getSafeString(item.moduleKey),
      cardKey: getSafeString(item.cardKey)
    }
  }
}

function buildCollectionCardModalData({
  card = {},
  template = {}
}) {
  return {
    cardModalMode: "done",
    currentModalCard: {
      title: getSafeString(card.title),
      seriesLabel: getSafeString(card.seriesLabel),
      imagePath: getSafeString(
        template.fullImagePath ||
        template.fullUrl ||
        template.fullFileId ||
        card.fullImagePath ||
        card.iconPath
      ),
      displayText: getSafeString(card.doneText || "你已经完成了这个任务"),
      actionText: "",
      routeType: getSafeString(card.routeType),
      url: getSafeString(card.url),
      moduleKey: getSafeString(card.moduleKey),
      shareText: getSafeString(card.shareText || "我又完成了一个任务，获得了一个像素图标"),
      cardKey: getSafeString(card.cardKey)
    }
  }
}

module.exports = {
  buildTaskItemModalData,
  buildCollectionCardModalData
}