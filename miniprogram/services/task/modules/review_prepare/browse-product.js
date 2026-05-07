const userStateService = require("../../../../shared/services/user-state-service")

const previewSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 384">
  <rect width="384" height="384" fill="#cfe9f7"/>

  <rect x="24" y="24" width="336" height="336" fill="#f3fbff"/>
  <rect x="34" y="34" width="316" height="316" fill="#deeff7"/>

  <rect x="48" y="48" width="288" height="288" fill="none" stroke="#ffffff" stroke-width="8"/>
  <rect x="60" y="60" width="264" height="264" fill="none" stroke="#bddae8" stroke-width="4"/>

  <rect x="82" y="96" width="220" height="148" fill="#ffffff" stroke="#1f2430" stroke-width="6"/>
  <rect x="94" y="108" width="196" height="124" fill="#edf8fd"/>

  <rect x="110" y="124" width="72" height="72" fill="#1cb0f6"/>
  <rect x="122" y="136" width="48" height="48" fill="#7ad6ff"/>
  <rect x="134" y="148" width="24" height="24" fill="#eafcff"/>

  <rect x="194" y="126" width="64" height="12" fill="#1f2430"/>
  <rect x="194" y="148" width="78" height="10" fill="#6f8391"/>
  <rect x="194" y="168" width="58" height="10" fill="#6f8391"/>

  <rect x="110" y="210" width="150" height="10" fill="#1f2430"/>
  <rect x="110" y="226" width="108" height="10" fill="#7b8b97"/>

  <rect x="236" y="266" width="54" height="54" fill="#1cb0f6"/>
  <rect x="248" y="278" width="30" height="8" fill="#ffffff"/>
  <rect x="248" y="292" width="22" height="8" fill="#ffffff"/>
  <rect x="248" y="306" width="26" height="8" fill="#ffffff"/>

  <rect x="96" y="278" width="118" height="10" fill="#b7d6e6"/>
  <rect x="116" y="294" width="78" height="10" fill="#d7edf8"/>
</svg>
`

module.exports = {
  key: "browse_product",
  moduleKey: "review_prepare",
  groupKey: "review_prepare",
  sort: 2,

  title: "浏览商品",
  desc: "去宝藏页浏览一个商品，先熟悉这里的宝物",
  tone: "blue",

  actionText: "去宝藏页",
  routeType: "switchTab",
  url: "/pages/treasure/treasure",

  rewardText: "+100金币",
  reward: {
    coin: 100
  },

  taskCard: {
    title: "浏览商品",
    subtitle: "去宝藏页浏览一个商品，先熟悉这里的宝物",
    rewardText: "+100金币",
    buttonText: "去宝藏页",

    shape: "square",
    frame: "pixel_line",
    radius: 0,
    tone: "blue",

    previewMode: "full_card",
    previewImagePath: "data:image/svg+xml;utf8," + encodeURIComponent(previewSvg),

    lockedText: "未收集",
    collectedText: "已收录"
  },

  showWhen() {
    return true
  },

  isDone() {
    const state = userStateService.getCachedUserState()
    return Number(state && state.taskStats && state.taskStats.purchaseCount || 0) > 0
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
