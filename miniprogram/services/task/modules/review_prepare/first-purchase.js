const userStateService = require("../../../../shared/services/user-state-service")

const previewSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 384">
  <rect width="384" height="384" fill="#d9c7f1"/>

  <rect x="24" y="24" width="336" height="336" fill="#f7f2ff"/>
  <rect x="34" y="34" width="316" height="316" fill="#e8def7"/>

  <rect x="48" y="48" width="288" height="288" fill="none" stroke="#ffffff" stroke-width="8"/>
  <rect x="60" y="60" width="264" height="264" fill="none" stroke="#c9b9e6" stroke-width="4"/>

  <rect x="86" y="100" width="212" height="136" fill="#ffffff" stroke="#1f2430" stroke-width="6"/>
  <rect x="98" y="112" width="188" height="112" fill="#f5f1fb"/>

  <rect x="114" y="128" width="64" height="64" fill="#8f6bff"/>
  <rect x="126" y="140" width="40" height="40" fill="#bfa9ff"/>
  <rect x="138" y="152" width="16" height="16" fill="#f3edff"/>

  <rect x="190" y="128" width="70" height="12" fill="#1f2430"/>
  <rect x="190" y="150" width="82" height="10" fill="#7b7191"/>
  <rect x="190" y="170" width="58" height="10" fill="#7b7191"/>

  <rect x="114" y="206" width="150" height="10" fill="#1f2430"/>
  <rect x="114" y="222" width="104" height="10" fill="#8f86a3"/>

  <rect x="226" y="254" width="70" height="70" fill="#ff9600"/>
  <rect x="238" y="266" width="46" height="46" fill="#ffd36c"/>
  <rect x="250" y="278" width="22" height="22" fill="#fff2bf"/>

  <rect x="242" y="240" width="8" height="20" fill="#1f2430"/>
  <rect x="272" y="240" width="8" height="20" fill="#1f2430"/>
  <rect x="242" y="236" width="38" height="8" fill="#1f2430"/>

  <rect x="100" y="278" width="112" height="10" fill="#cdbfe6"/>
  <rect x="118" y="294" width="76" height="10" fill="#e5dcf5"/>
</svg>
`

module.exports = {
  key: "first_purchase",
  moduleKey: "review_prepare",
  groupKey: "review_prepare",
  sort: 3,

  title: "第一次购买",
  desc: "先完成第一次购买，后面的评价步骤才会真正亮起",
  tone: "purple",

  actionText: "去宝藏页",
  routeType: "switchTab",
  url: "/pages/treasure/treasure",

  rewardText: "+100金币",
  reward: {
    coin: 100
  },

  taskCard: {
    title: "第一次购买",
    subtitle: "先完成第一次购买，后面的评价步骤才会真正亮起",
    rewardText: "+100金币",
    buttonText: "去宝藏页",

    shape: "square",
    frame: "pixel_line",
    radius: 0,
    tone: "purple",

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
