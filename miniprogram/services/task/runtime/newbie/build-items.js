const NEWBIE_VISUAL_LABELS = {
  welcome: "F",
  unique_identity: "ID",
  treasure_where: "宝",
  radar_guess: "行",
  bubble_visit: "愿"
}
const NEWBIE_ICON_PATHS = {
  welcome: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/illustrations/task/newbie-icons/illustrationstasknewbie-iconsnewbie-welcome.png",
  unique_identity: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/illustrations/task/newbie-icons/illustrationstasknewbie-iconsnewbie-identity.png",
  treasure_where: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/illustrations/task/newbie-icons/illustrationstasknewbie-iconsnewbie-treasure.png",
  radar_guess: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/illustrations/task/newbie-icons/illustrationstasknewbie-iconsnewbie-radar.png",
  bubble_visit: "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/illustrations/task/newbie-icons/illustrationstasknewbie-iconsnewbie-bubble.png"
}

function normalizeNewbieTask(task = {}, isViewed = false, isRewarded = false) {
  const key = String(task.key || "").trim()

  return {
    key,
    moduleKey: "newbie",
    cardKey: `newbie:${key}`,
    title: String(task.title || ""),
    rowTone: String(task.tone || "purple"),
    tone: String(task.tone || "purple"),
    visualText: NEWBIE_VISUAL_LABELS[key] || "✓",
    iconPath: NEWBIE_ICON_PATHS[key] || "",
    rewardType: String(task.rewardType || "coin"),
    rewardAmount: Number(task.rewardAmount || 0),
    rewardText: String(task.rewardText || "+100金币"),
    statusText: isViewed ? "已完成" : String(task.rewardText || "+100金币"),
    isViewed,
    isRewarded,
    canRestart: false,
    restartText: "",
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
}

function buildNewbieItems({
  tasks = [],
  state = {},
  includeCompleted = false
}) {
  const viewedSet = new Set(
    (Array.isArray(state.viewedKeys) ? state.viewedKeys : [])
      .map(item => String(item || "").trim())
      .filter(Boolean)
  )

  return (Array.isArray(tasks) ? tasks : [])
    .slice()
    .sort((a, b) => Number(a.sort || 0) - Number(b.sort || 0))
    .filter(task => {
      if (includeCompleted) return true

      const key = String(task.key || "").trim()
      return !viewedSet.has(key)
    })
    .map(task => {
      const key = String(task.key || "").trim()
      const isViewed = viewedSet.has(key)

      return normalizeNewbieTask(task, isViewed)
    })
}

function buildNewbieCollectionCards({
  tasks = [],
  state = {}
}) {
  const viewedSet = new Set(
    (Array.isArray(state.viewedKeys) ? state.viewedKeys : [])
      .map(item => String(item || "").trim())
      .filter(Boolean)
  )
  const rewardedSet = new Set(
    (Array.isArray(state.rewardedKeys) ? state.rewardedKeys : [])
      .map(item => String(item || "").trim())
      .filter(Boolean)
  )

  return (Array.isArray(tasks) ? tasks : [])
    .slice()
    .sort((a, b) => Number(a.sort || 0) - Number(b.sort || 0))
    .map((task, index) => {
      const key = String(task.key || "").trim()
      const isCollected = viewedSet.has(key)
      const isRewarded = rewardedSet.has(key)

      return {
        ...normalizeNewbieTask(task, isCollected, isRewarded),
        isCollected,
        displayIndex: index + 1 < 10 ? `0${index + 1}` : String(index + 1),
        seriesLabel: "新手任务",
        doneText: isCollected
          ? "你已经完成了这个新手任务，可以在这里回看它教过你的内容。"
          : "完成这个新手任务后，卡片会在这里点亮。"
      }
    })
}

module.exports = {
  buildNewbieItems,
  buildNewbieCollectionCards
}
