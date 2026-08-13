const { buildNewbieTask } = require("../task-builder")

module.exports = buildNewbieTask({
  key: "treasure_where",
  sort: 3,
  tone: "orange",
  title: "一起去挖宝藏",
  rewardText: "+100金币",
  actionText: "去发现",
  routeType: "switchTab",
  url: "/pages/treasure/treasure",
  guideVariant: "detail",
  guideMark: "TREASURE",
  guideNameText: "Edison",
  guideSuffixText: "任务说明",
  guideLines: [
    "悄悄告诉你，在这里，刷单是没用的。每一个推荐值，都来自一个真实的信任节点。"
  ],
  guideSections: [
    {
      layout: "text",
      title: "任务目标",
      items: [
        "去 Treasure 页面看看宝藏从哪里来"
      ]
    },
    {
      layout: "text",
      title: "任务说明",
      items: [
        "点击下面的按键后，你会进入 Treasure 页面。这里展示的是每一位用户真实购买、真实体验、真实推荐出来的商品。你也可以通过有趣的分类，找到你认可的宝藏，并参与其中，成为平台级的信任节点。"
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
