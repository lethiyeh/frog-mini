const { buildNewbieTask } = require("../task-builder")

module.exports = buildNewbieTask({
  key: "unique_identity",
  sort: 2,
  tone: "purple",
  title: "用信任兑换筹码",
  rewardText: "+100金币",
  actionText: "去实名",
  routeType: "navigate",
  url: "/pkg/base/realname_verify/realname_verify",
  guideMark: "UNIQUE ID",
  guideNameText: "Edison",
  guideSuffixText: "的提示",
  guideLines: [
    "在这里，",
    "ID是唯一的，昵称是唯一的，",
    "你的身份也是唯一的，",
    "你所做的一切，",
    "都在为你搭建一块块信任的基石，",
    "随着时间的推移，",
    "你会看到信任复利带来的力量"
  ]
})
