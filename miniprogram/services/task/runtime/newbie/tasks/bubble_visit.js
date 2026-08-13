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
  guideVariant: "detail",
  guideMark: "BUBBLE",
  guideNameText: "Edison",
  guideSuffixText: "任务说明",
  guideLines: [
    "愿望不是许完就结束。被别人看见、回应和帮助，它才会真正开始往前走。"
  ],
  guideSections: [
    {
      layout: "text",
      title: "任务目标",
      items: [
        "去 Bubble 页面看看别人的愿望"
      ]
    },
    {
      layout: "text",
      title: "任务说明",
      items: [
        "点击下面的按键后，你会进入 Bubble 页面。这里是愿望池，你可以写下自己的愿望，也可以看看别人的挑战宣言，帮他们助力和祈福。"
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
