const { buildNewbieTask } = require("../task-builder")

module.exports = buildNewbieTask({
  key: "unique_identity",
  sort: 2,
  tone: "purple",
  title: "用信任兑换筹码",
  rewardType: "trust_chip",
  rewardAmount: 100,
  rewardText: "+100筹码",
  actionText: "去实名",
  routeType: "navigate",
  url: "/pkg/base/realname_verify/realname_verify",
  guideVariant: "detail",
  guideMark: "UNIQUE ID",
  guideNameText: "Edison",
  guideSuffixText: "任务说明",
  guideLines: [
    "先把身份入口立起来。后面的信任、筹码和记录，都会从这里开始。"
  ],
  guideSections: [
    {
      layout: "text",
      title: "任务目标",
      items: [
        "完成实名认证，领取你的信任筹码"
      ]
    },
    {
      layout: "text",
      title: "任务说明",
      items: [
        "Frog Mini 是一个由信任驱动的平台。信任筹码会记录你的真实身份和真实行为，用来保护消费者和商家双方的权益。请认真守住你的信任。"
      ]
    },
    {
      layout: "rewards",
      title: "任务奖励",
      items: [
        "领取你的100个信任筹码"
      ]
    }
  ]
})
