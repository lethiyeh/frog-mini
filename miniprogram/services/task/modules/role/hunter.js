const userStateService = require("../../../../shared/services/user-state-service")

const iconSvg = `
<g id="_x31_3_archer_00000155136631178258575060000013362327410329342143_">
  <g>
    <path d="m180.71 481.88h240.94v30.12h-240.94z"/>
    <path d="m512 0v150.59h-60.24v-30.12h-30.11v30.12h-30.12v30.12h-30.12v30.11h30.12v30.12h30.12v60.24h30.11v120.47h30.12v30.11h30.12v60.24h-60.24v-30.12h-30.11v-30.12h-30.12v-30.11h-30.12v-90.36h-30.12v-30.11h-30.11v-30.12h-30.12v30.12h-30.12v30.11h-30.12v30.12h-30.11v120.47h-30.12v30.12h-60.24v-30.12h-30.11v-30.12h-30.12v-30.11h-30.12v-60.24h30.12v-30.12h120.47v-30.11h30.12v-30.12h30.11v-30.12h30.12v-30.12h-30.12v-30.11h-30.11v-30.12h-90.36v-30.12h-30.11v-30.12h-30.12v-30.11h-30.12v-60.24h60.24v30.12h30.11v30.12h120.47v30.11h60.24v30.12h30.12v30.12h30.11v-30.12h30.12v-30.12h30.12v-30.11h-30.12v-60.24z"/>
    <path d="m0 90.35h30.12v240.94h-30.12z"/>
  </g>
  <g>
    <g>
      <g>
        <path d="m150.59 391.53v90.35h-60.24v-60.23h-60.23v-60.24h90.35z" fill="#ff6379"/>
      </g>
    </g>
    <g>
      <g fill="#c8875b">
        <path d="m30.12 30.12h30.12v30.12h-30.12z"/>
        <path d="m60.24 60.24h30.11v30.11h-30.11z"/>
        <path d="m421.65 421.65h-30.12v-90.36l-30.12-30.11-15.06-26.413-103.198-112.653-32.332-11.524-30.11-30.12h-90.36v-30.12h120.47v30.12h60.24v30.12h30.12v30.12h30.11v30.11h30.12v30.12h30.12v60.24h30.12z"/>
        <path d="m451.76 451.76h30.12v30.12h-30.12z"/>
        <path d="m421.65 421.65h30.11v30.11h-30.11z"/>
      </g>
    </g>
    <g>
      <path d="m481.88 30.12v90.35h-30.12v-30.12l-30.11-30.11h-30.12v-30.12z" fill="#ffd944"/>
    </g>
    <g fill="#86bfec">
      <path d="m391.53 90.35h30.12v30.12h-30.12z"/>
      <path d="m361.41 120.47h30.12v30.12h-30.12z"/>
      <path d="m331.29 150.59h30.12v30.12h-30.12z"/>
      <path d="m240.94 240.94h30.12v30.12h-30.12z"/>
      <path d="m210.82 271.06h30.12v30.12h-30.12z"/>
      <path d="m180.71 301.18h30.11v30.11h-30.11z"/>
      <path d="m150.59 331.29h30.12v30.12h-30.12z"/>
    </g>
  </g>
  <g>
    <g fill="#c73c50">
      <path d="m120.47 361.41h30.12v30.12h-30.12z"/>
      <path d="m90.35 391.53h30.12v30.12h-30.12z"/>
    </g>
    <g fill="#8e562f">
      <path d="m361.41 301.18h30.12v30.11h-30.12z"/>
      <path d="m180.71 120.47h30.11v30.12h-30.11z"/>
      <path d="m361.41 301.18h-30.12v-30.12h-30.11v-30.12h-30.12v-30.12h-30.12v-30.11h-30.12v-30.12h60.24v30.12h30.12v30.11h30.11v30.12h30.12z"/>
    </g>
    <path d="m421.65 60.24h30.11v30.11h-30.11z" fill="#ff9000"/>
  </g>
</g>
`

const previewSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 384">
  <rect width="384" height="384" fill="#f1ddb0"/>
  <rect x="20" y="20" width="344" height="344" fill="#92a169"/>
  <rect x="30" y="30" width="324" height="324" fill="#efe7cf"/>
  <rect x="44" y="44" width="296" height="296" fill="#e5ddc4"/>

  <rect x="54" y="54" width="276" height="276" fill="none" stroke="#f8f3e2" stroke-width="8"/>
  <rect x="68" y="68" width="248" height="248" fill="none" stroke="#ece5d0" stroke-width="6"/>
  <rect x="82" y="82" width="220" height="220" fill="none" stroke="#ddd5ba" stroke-width="4"/>

  <rect x="132" y="294" width="120" height="12" fill="#d8d0b8" opacity="0.7"/>

  <svg x="88" y="88" width="208" height="208" viewBox="0 0 512 512">
    ${iconSvg}
  </svg>
</svg>
`

module.exports = {
  key: "hunter",
  moduleKey: "role",
  groupKey: "role",
  sort: 1,

  title: "猎人",
  desc: "申请成为宝藏猎人，准备寻找宝物",
  tone: "orange",

  rewardText: "+100金币",
  reward: {
    coin: 100
  },

  actionText: "去传送门",
  routeType: "navigate",
  url: "/pages/portal/portal",

  taskCard: {
    title: "猎人",
    subtitle: "申请成为宝藏猎人，准备寻找宝物",
    rewardText: "+100金币",
    buttonText: "去传送门",

    shape: "square",
    frame: "pixel_line",
    radius: 0,
    tone: "orange",

    previewMode: "full_card",
    previewImagePath: "data:image/svg+xml;utf8," + encodeURIComponent(previewSvg),

    lockedText: "未收集",
    collectedText: "已收录"
  },

  showWhen() {
    return !this.isDone()
  },

  isDone() {
    return !!userStateService.getCachedUserState().hasHunter
  },

  getProgressText() {
    return this.isDone() ? "1/1" : "0/1"
  },

  getProgressPercent() {
    return this.isDone() ? 100 : 0
  }
}
