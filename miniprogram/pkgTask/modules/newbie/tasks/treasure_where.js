const { buildNewbieTask } = require("../task-builder")

module.exports = buildNewbieTask({
  key: "treasure_where",
  sort: 3,
  tone: "orange",
  title: "一起去挖宝藏吧",
  rewardText: "+100金币",
  actionText: "去发现",
  routeType: "switchTab",
  url: "/pages/treasure/treasure",
  guideMark: "TREASURE",
  guideNameText: "Edison",
  guideSuffixText: "的线索",
  guideLines: [
    "这里是商家的会员商店",
    "他们会偏袒每一位老客户",
    "每一件商品来自于其他老客户的真实推荐",
    "真实的购买、真实的体验、真实的评价",
    "你也可以参与其中",
    "成为平台级的信任节点",
    "探索与发现的同时还能获得卖家的奖励"
  ]
})
