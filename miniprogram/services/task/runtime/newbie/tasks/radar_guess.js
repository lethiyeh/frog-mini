const { buildNewbieTask } = require("../task-builder")

module.exports = buildNewbieTask({
  key: "radar_guess",
  sort: 4,
  tone: "purple",
  title: "走，出去玩吧",
  rewardText: "+100金币",
  actionText: "去现场",
  routeType: "switchTab",
  url: "/pages/radar/radar",
  guideVariant: "detail",
  guideMark: "RADAR",
  guideNameText: "Edison",
  guideSuffixText: "任务说明",
  guideLines: [
    "别只在屏幕里打转。真正有趣的线索，常常藏在线下的人、店和现场里。"
  ],
  guideSections: [
    {
      layout: "text",
      title: "任务目标",
      items: [
        "去 Radar 页面看看附近正在发生什么"
      ]
    },
    {
      layout: "text",
      title: "任务说明",
      items: [
        "点击下面的按键后，你会进入 Radar 页面。这里会放置线下活动、接龙、门店现场和城市里的真实任务。你可以从这里发现附近的人和事，也可以参与其中。"
      ]
    },
    {
      layout: "rewards",
      title: "任务奖励",
      items: [
        "完成这个任务，你将获得100个金币奖励。"
      ]
    }
  ]
})
