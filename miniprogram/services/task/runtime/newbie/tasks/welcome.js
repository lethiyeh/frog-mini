const { buildNewbieTask } = require("../task-builder")

module.exports = buildNewbieTask({
  key: "welcome",
  sort: 1,
  tone: "blue",
  title: "欢迎来到Frog Mini",
  rewardAmount: 1000,
  rewardText: "+100金币",
  actionText: "100 X 10",
  routeType: "close",
  guideVariant: "detail",
  guideHeroSubtitle: "进入Frog Mini世界的第一课",
  guideMark: "NEW PLAYER GUIDE",
  guideNameText: "Edison",
  guideSuffixText: "任务说明",
  guideTitle: "欢迎来到Frog Mini，探索者",
  guideLines: [
    "我听查理说来了个新人，这个人就是你吧。按照老规矩，我们会给你100金币作为见面礼。不过，你能在这个时候进来，真让我开心，所以，我偷偷加了点料，千万不要告诉那个胖子。"
  ],
  guideSections: [
    {
      layout: "text",
      title: "领取奖励",
      items: [
        "领取100个金币。"
      ]
    },
    {
      layout: "tips",
      title: "小提醒",
      items: [
        "新手任务只能完成一次，重新开启只能查看任务，不能重复获得奖励。",
        "金币会自动传送至你的金库。",
        "后面的任务会继续带你认识这个世界。"
      ]
    }
  ]
})
