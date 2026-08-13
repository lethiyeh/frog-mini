const { buildNewbieTask } = require("../task-builder")

module.exports = buildNewbieTask({
  key: "welcome",
  sort: 1,
  tone: "blue",
  title: "第一“桶”金",
  rewardAmount: 1000,
  rewardText: "+100金币",
  actionText: "我知道了",
  routeType: "close",
  guideVariant: "detail",
  guideHeroSubtitle: "进入Frog Mini世界的第一课",
  guideMark: "NEW PLAYER GUIDE",
  guideNameText: "Edison",
  guideSuffixText: "任务说明",
  guideTitle: "欢迎来到Frog Mini，探索者",
  guideLines: [
    "查理说来了个新人，原来就是你啊。你的奖励我加了点东西，不要和那个胖子说。"
  ],
  guideSections: [
    {
      layout: "text",
      title: "任务目标",
      items: [
        "领取你的第一“桶”金"
      ]
    },
    {
      layout: "text",
      title: "任务说明",
      items: [
        "我们将通过很多有趣的任务，一步一步引导你学习怎样在这个世界成长。你只需要完成相应的任务，就能获得对应的奖励。"
      ]
    },
    {
      layout: "rewards",
      title: "任务奖励",
      items: [
        "完成这个任务，你将获得100个金币奖励，金币可以在Treasure页面的金币兑换处使用，按一定比例抵扣成现金购买商品。"
      ]
    }
  ]
})
