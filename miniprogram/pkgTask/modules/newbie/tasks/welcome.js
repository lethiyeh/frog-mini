const { buildNewbieTask } = require("../task-builder")

module.exports = buildNewbieTask({
  key: "welcome",
  sort: 1,
  tone: "blue",
  title: "Welcome",
  rewardText: "+100金币",
  actionText: "我明白了",
  routeType: "close",
  guideMark: "FROG COMM",
  guideNameText: "Edison",
  guideSuffixText: "的邀请",
  guideLines: [
    "欢迎来到 Frog Comm",
    "这个世界只做两件事情",
    "第一：帮助你买到，或者卖掉你的宝贝",
    "第二：帮助你赚钱，在这个世界活下去"
  ]
})