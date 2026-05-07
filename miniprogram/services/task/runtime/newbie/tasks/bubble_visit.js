const { buildNewbieTask } = require("../task-builder")

module.exports = buildNewbieTask({
  key: "bubble_visit",
  sort: 5,
  tone: "blue",
  title: "三个愿望",
  rewardText: "+100金币",
  actionText: "去泡泡",
  routeType: "switchTab",
  url: "/pages/bubble/bubble",
  guideMark: "BUBBLE",
  guideNameText: "Edison",
  guideSuffixText: "的邀请",
  guideLines: [
    "看起来还是一片混沌，",
    "但是已经有了生命。",
    "那里有一个泡泡，",
    "正在穿过空间裂缝。"
  ]
})
