function buildNewbieTask({
  key,
  sort,
  tone,
  title,
  rewardText = "+100金币",
  actionText = "我明白了",
  routeType = "",
  url = "",
  guideMark = "FROG COMM",
  guideNameText = "Edison",
  guideSuffixText = "的邀请",
  guideLines = [],
  guideImageSrc = "cloud://cloud1-8gi8g015cd3ae8de.636c-cloud1-8gi8g015cd3ae8de-1407129699/avatars/plain/edison.png"
}) {
  return {
    key: String(key || ""),
    moduleKey: "newbie",
    groupKey: "newbie",
    sort: Number(sort || 0),
    tone: String(tone || "purple"),
    title: String(title || ""),
    rewardText: String(rewardText || "+100金币"),
    actionText: String(actionText || "我明白了"),
    routeType: String(routeType || ""),
    url: String(url || ""),
    guideMark: String(guideMark || "FROG COMM"),
    guideNameText: String(guideNameText || "Edison"),
    guideSuffixText: String(guideSuffixText || ""),
    guideLines: Array.isArray(guideLines) ? guideLines : [],
    guideImageSrc: String(guideImageSrc || "")
  }
}

module.exports = {
  buildNewbieTask
}