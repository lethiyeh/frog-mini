function buildNewbieTask({
  key,
  sort,
  tone,
  title,
  rewardType = "coin",
  rewardAmount = 100,
  rewardText = "+100金币",
  actionText = "我明白了",
  routeType = "",
  url = "",
  guideVariant = "simple",
  guideHeroSubtitle = "",
  guideMark = "FROG COMM",
  guideNameText = "Edison",
  guideSuffixText = "的邀请",
  guideTitle = "",
  guideLines = [],
  guideSections = [],
  guideImageSrc = "/images/npc/edison.png"
}) {
  return {
    key: String(key || ""),
    moduleKey: "newbie",
    groupKey: "newbie",
    sort: Number(sort || 0),
    tone: String(tone || "purple"),
    title: String(title || ""),
    rewardType: String(rewardType || "coin"),
    rewardAmount: Number(rewardAmount || 0),
    rewardText: String(rewardText || "+100金币"),
    actionText: String(actionText || "我明白了"),
    routeType: String(routeType || ""),
    url: String(url || ""),
    guideVariant: String(guideVariant || "simple"),
    guideHeroSubtitle: String(guideHeroSubtitle || ""),
    guideMark: String(guideMark || "FROG COMM"),
    guideNameText: String(guideNameText || "Edison"),
    guideSuffixText: String(guideSuffixText || ""),
    guideTitle: String(guideTitle || ""),
    guideLines: Array.isArray(guideLines) ? guideLines : [],
    guideSections: Array.isArray(guideSections) ? guideSections : [],
    guideImageSrc: String(guideImageSrc || "")
  }
}

module.exports = {
  buildNewbieTask
}
