const userStateService = require("../../../../shared/services/user-state-service")

function getIsVerified() {
  return !!userStateService.getCachedUserState().verified
}

module.exports = {
  key: "first_step",
  moduleKey: "mainline",
  title: "我有身份啦",
  desc: "先完成实名，真正的入口才会亮起。",
  tone: "purple",
  actionText: "去点亮",
  routeType: "navigate",
  url: "/pages/realname_verify/realname_verify",
  rewardText: "+100金币",
  reward: {
    coin: 100,
    badgeKey: "first_step_badge"
  },

  showWhen() {
    return true
  },

  isDone() {
    return getIsVerified()
  },

  getProgressText() {
    return getIsVerified() ? "1/1" : "0/1"
  },

  getProgressPercent() {
    return getIsVerified() ? 100 : 0
  }
}
