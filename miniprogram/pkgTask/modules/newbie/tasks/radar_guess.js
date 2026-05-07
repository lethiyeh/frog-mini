const { buildNewbieTask } = require("../task-builder")

module.exports = buildNewbieTask({
  key: "radar_guess",
  sort: 4,
  tone: "purple",
  title: "不要把自己永远变成青蛙",
  rewardText: "+100金币",
  actionText: "呀呀",
  routeType: "switchTab",
  url: "/pages/radar/radar",
  guideMark: "RADAR",
  guideNameText: "Edison",
  guideSuffixText: "的邀请",
  guideLines: [
    "雷达还没有开启，",
    "我们正在征集奇怪的想法，",
    "让这个世界变得更有趣，",
    "如果你愿意去写下来，",
    "或许能够赢得那笔悬赏。"
  ]
})
