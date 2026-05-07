function buildNewbieItems({
  tasks = [],
  state = {}
}) {
  const viewedSet = new Set(
    (Array.isArray(state.viewedKeys) ? state.viewedKeys : [])
      .map(item => String(item || "").trim())
      .filter(Boolean)
  )

  return (Array.isArray(tasks) ? tasks : [])
    .slice()
    .sort((a, b) => Number(a.sort || 0) - Number(b.sort || 0))
    .map(task => {
      const key = String(task.key || "").trim()
      const isViewed = viewedSet.has(key)

      return {
        key,
        title: String(task.title || ""),
        rowTone: String(task.tone || "purple"),
        rewardAmount: Number(task.rewardAmount || 0),
        rewardText: String(task.rewardText || "+100金币"),
        statusText: isViewed ? "已完成" : String(task.rewardText || "+100金币"),
        isViewed,
        canRestart: isViewed,
        restartText: "重新开启",
        actionText: String(task.actionText || "我明白了"),
        routeType: String(task.routeType || ""),
        url: String(task.url || ""),
        guideVariant: String(task.guideVariant || "simple"),
        guideHeroSubtitle: String(task.guideHeroSubtitle || ""),
        guideMark: String(task.guideMark || "FROG COMM"),
        guideNameText: String(task.guideNameText || "Edison"),
        guideSuffixText: String(task.guideSuffixText || ""),
        guideTitle: String(task.guideTitle || ""),
        guideLines: Array.isArray(task.guideLines) ? task.guideLines : [],
        guideSections: Array.isArray(task.guideSections) ? task.guideSections : [],
        guideImageSrc: String(task.guideImageSrc || "")
      }
    })
}

module.exports = {
  buildNewbieItems
}
