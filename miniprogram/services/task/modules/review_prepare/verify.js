const previewSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 384">
  <rect width="384" height="384" fill="#dff1c6"/>

  <rect x="24" y="24" width="336" height="336" fill="#f5f9ef"/>
  <rect x="34" y="34" width="316" height="316" fill="#e7efd9"/>

  <rect x="48" y="48" width="288" height="288" fill="none" stroke="#ffffff" stroke-width="8"/>
  <rect x="60" y="60" width="264" height="264" fill="none" stroke="#cddab9" stroke-width="4"/>

  <rect x="94" y="102" width="196" height="148" fill="#ffffff" stroke="#1f2430" stroke-width="6"/>
  <rect x="106" y="114" width="172" height="124" fill="#eef6e6"/>

  <rect x="124" y="134" width="44" height="44" fill="#58cc02"/>
  <rect x="176" y="136" width="74" height="12" fill="#1f2430"/>
  <rect x="176" y="158" width="88" height="10" fill="#7b8b97"/>
  <rect x="176" y="178" width="64" height="10" fill="#7b8b97"/>

  <rect x="124" y="196" width="126" height="10" fill="#1f2430"/>
  <rect x="124" y="214" width="104" height="10" fill="#7b8b97"/>

  <rect x="228" y="270" width="56" height="56" fill="#58cc02"/>
  <rect x="240" y="292" width="12" height="12" fill="#ffffff"/>
  <rect x="252" y="304" width="12" height="12" fill="#ffffff"/>
  <rect x="252" y="292" width="12" height="12" fill="#ffffff"/>
  <rect x="264" y="280" width="12" height="12" fill="#ffffff"/>

  <rect x="98" y="280" width="110" height="10" fill="#c9d6be"/>
  <rect x="114" y="296" width="78" height="10" fill="#d7e3cd"/>
</svg>
`

const userStateService = require("../../../../shared/services/user-state-service")

function getIsVerified() {
  return !!userStateService.getCachedUserState().verified
}

module.exports = {
  key: "verify",
  moduleKey: "review_prepare",
  groupKey: "review_prepare",
  sort: 1,

  title: "实名",
  desc: "完成实名注册，点亮评价前置权限",
  tone: "green",

  actionText: "去实名",
  routeType: "navigate",
  url: "/pkg/base/realname_verify/realname_verify",

  rewardText: "+100金币",
  reward: {
    coin: 100
  },

  taskCard: {
    title: "实名",
    subtitle: "完成实名注册，点亮评价前置权限",
    rewardText: "+100金币",
    buttonText: "去实名",

    shape: "square",
    frame: "pixel_line",
    radius: 0,
    tone: "green",

    previewMode: "full_card",
    previewImagePath: "data:image/svg+xml;utf8," + encodeURIComponent(previewSvg),

    lockedText: "未收集",
    collectedText: "已收录"
  },

  showWhen() {
    return true
  },

  isDone() {
    return getIsVerified()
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
