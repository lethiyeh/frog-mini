const userStateService = require("../../../../shared/services/user-state-service")

function getRecommendSuccessCount() {
  const state = userStateService.getCachedUserState()
  return Number(state && state.taskStats && state.taskStats.recommendSuccessCount || 0)
}

module.exports = {
  key: "recommend",
  moduleKey: "mainline",
  title: "好东西值得分享",
  desc: "把你认可的好东西，认真推荐给别人。",
  tone: "blue",
  actionText: "去推荐",
  routeType: "switchTab",
  url: "/pages/treasure/treasure",
  rewardText: "+100金币",
  reward: {
    coin: 100,
    badgeKey: "recommend_badge"
  },

  showWhen() {
    return true
  },

  isDone() {
    return getRecommendSuccessCount() > 0
  },

  getProgressText() {
    return this.isDone() ? "1/1" : "0/1"
  },

  getProgressPercent() {
    return this.isDone() ? 100 : 0
  }
}
