const userStateService = require("../../../../shared/services/user-state-service")

function getInviteSuccessCount() {
  const state = userStateService.getCachedUserState()
  return Number(state && state.taskStats && state.taskStats.inviteSuccessCount || 0)
}

module.exports = {
  key: "friend",
  moduleKey: "mainline",
  groupKey: "mainline",
  sort: 1,

  title: "好朋友",
  desc: "去邀请一个新朋友加入FC",
  tone: "green",

  rewardText: "+100金币",
  reward: {
    coin: 100
  },

  actionText: "去邀请",
  routeType: "navigate",
  url: "/pkg/base/invite/invite",

  taskCard: {
    cardKey: "mainline_friend",

    title: "好朋友",
    seriesLabel: "像素卡系列",
    subtitle: "去邀请一个新朋友加入FC",
    buttonText: "去邀请",

    tone: "green",
    previewMode: "cloud_square",
    previewImagePath: "",
    fullImagePath: "",

    lockedText: "未收集",
    collectedText: "已收录",

    pendingText: "邀请一个和你同频的好朋友加入这个世界，即可获得100金币奖励和这张像素卡",
    doneText: "你已经完成了邀请新朋友的任务",
    shareText: "我又完成了一个任务，获得了一个像素图标"
  },

  showWhen() {
    return !this.isDone()
  },

  isDone() {
    return getInviteSuccessCount() > 0
  },

  getProgressText() {
    return this.isDone() ? "1/1" : "0/1"
  },

  getProgressPercent() {
    return this.isDone() ? 100 : 0
  },

  getStatus() {
    return this.isDone() ? "done" : "pending"
  },

  getStatusText() {
    return this.isDone() ? "已完成" : "未完成"
  }
}
