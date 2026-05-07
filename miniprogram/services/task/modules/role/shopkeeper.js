const userStateService = require("../../../../shared/services/user-state-service")

const avatarSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 250 250">
  <g>
    <path d="m238.6 90.9v-22.7h-11.3v-22.7h-11.4v-11.4h-11.4v-11.4h-22.7v-11.3h-22.7v-11.4h-68.2v11.4h-22.7v11.3h-22.7v11.4h-11.4v11.4h-11.4v22.7h-11.3v22.7h-11.4v68.2h11.4v22.7h11.3v22.7h11.4v11.4h11.4v11.4h22.7v11.3h22.7v11.4h68.2v-11.4h22.7v-11.3h22.7v-11.4h11.4v-11.4h11.4v-22.7h11.3v-22.7h11.4v-68.2z" fill="#231f20"/>
    <path d="m227.3 90.9v-22.7h-11.4v-22.7h-11.4v-11.4h-22.7v-11.4h-22.7v-11.3h-68.2v11.3h-22.7v11.4h-22.7v11.4h-11.4v22.7h-11.4v22.7h-11.3v68.2h11.3v22.7h11.4v22.7h11.4v11.4h22.7v11.4h22.7v11.3h68.2v-11.3h22.7v-11.4h22.7v-11.4h11.4v-22.7h11.4v-22.7h11.3v-68.2z" fill="#ffcc4d"/>
    <g fill="#fff">
      <path d="m34.1 102.3h34.1v22.7h-34.1z"/>
      <path d="m90.9 102.3h11.4v22.7h-11.4z"/>
      <path d="m147.7 102.3h11.4v22.7h-11.4z"/>
      <path d="m181.8 102.3h34.1v22.7h-34.1z"/>
    </g>
    <g fill="#ff92bc">
      <path d="m22.7 136.4h34.1v11.4h-34.1z"/>
      <path d="m193.2 136.4h34.1v11.4h-34.1z"/>
    </g>
    <g>
      <path d="m68.2 102.3h11.4v11.4h-11.4z" fill="#b2b2b2"/>
      <path d="m159.1 102.3h11.4v11.4h-11.4z" fill="#b2b2b2"/>
      <g fill="#231f20">
        <path d="m68.2 34.1h22.7v11.4h-22.7z"/>
        <path d="m159.1 34.1h22.7v11.4h-22.7z"/>
        <path d="m90.9 45.5h11.4v11.4h-11.4z"/>
        <path d="m147.7 45.5h11.4v11.4h-11.4z"/>
        <path d="m102.3 56.8h11.4v11.4h-11.4z"/>
        <path d="m136.4 56.8h11.4v11.4h-11.4z"/>
        <path d="m102.3 79.5h11.4v11.4h-11.4z"/>
        <path d="m136.4 79.5h11.4v11.4h-11.4z"/>
        <path d="m181.8 102.3h34.1v-11.4h-68.2v11.4h11.4 11.4v11.3h-11.4v11.4h-11.4v11.4h68.2v-11.4h-34.1v-11.4z"/>
        <path d="m102.3 136.4v-11.4h-11.4v-11.4-11.3h11.4v-11.4h-11.4-56.8v11.4h34.1 11.3v11.3h-11.3v11.4h-11.4-11.3-11.4v11.4z"/>
        <path d="m68.2 147.7h11.4v11.4h-11.4z"/>
        <path d="m125 147.7h-11.4v11.4h11.4 11.4v-11.4z"/>
        <path d="m170.5 147.7h11.4v11.4h-11.4z"/>
        <path d="m79.5 159.1h34.1v11.4h-34.1z"/>
        <path d="m136.4 159.1h34.1v11.4h-34.1z"/>
      </g>
    </g>
    <g fill="#edae3e">
      <path d="m79.5 45.5h11.4v11.4h-11.4z"/>
      <path d="m159.1 45.5h11.4v11.4h-11.4z"/>
      <path d="m90.9 56.8h11.4v11.4h-11.4z"/>
      <path d="m147.7 56.8h11.4v11.4h-11.4z"/>
      <path d="m102.3 125v11.4h45.4v-11.4-11.4h-45.4z"/>
      <path d="m22.7 125h11.4v11.4h-11.4z"/>
      <path d="m215.9 125h11.4v11.4h-11.4z"/>
      <path d="m22.7 170.5h11.4v11.4h-11.4z"/>
      <path d="m215.9 170.5h11.4v11.4h-11.4z"/>
      <path d="m34.1 193.2h11.4v11.4h-11.4z"/>
      <path d="m204.5 193.2h11.4v11.4h-11.4z"/>
      <path d="m45.5 204.5h22.7v11.4h-22.7z"/>
      <path d="m181.8 204.5h22.7v11.4h-22.7z"/>
      <path d="m68.2 215.9h22.7v11.4h-22.7z"/>
      <path d="m159.1 215.9h22.7v11.4h-22.7z"/>
      <path d="m90.9 227.3h68.2v11.4h-68.2z"/>
    </g>
  </g>
</svg>
`

const previewSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 384">
  <rect width="384" height="384" fill="#f2bf3a"/>

  <rect x="16" y="16" width="352" height="352" fill="#ffffff"/>
  <rect x="24" y="24" width="336" height="256" fill="#d9d9d9"/>

  <svg x="78" y="44" width="228" height="228" viewBox="0 0 250 250">
    ${avatarSvg}
  </svg>

  <rect x="24" y="280" width="336" height="80" fill="#f2bf3a"/>

  <text
    x="192"
    y="332"
    text-anchor="middle"
    font-size="34"
    font-weight="900"
    font-family="monospace"
    fill="#231f20"
  >
    职业商人
  </text>
</svg>
`

module.exports = {
  key: "shopkeeper",
  moduleKey: "role",
  groupKey: "role",
  sort: 2,

  title: "职业商人",
  desc: "申请成为职业商人，准备把你的宝物正式摆出来",
  tone: "orange",

  rewardText: "+100金币",
  reward: {
    coin: 100
  },

  actionText: "去申请",
  routeType: "navigate",
  url: "/pkgBase/pages/merchant_store_create/merchant_store_create",

  taskCard: {
    title: "职业商人",
    subtitle: "申请成为职业商人，准备把你的宝物正式摆出来",
    rewardText: "+100金币",
    buttonText: "去申请",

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
    return !!userStateService.getCachedUserState().hasMerchant
  },

  getProgressText() {
    return this.isDone() ? "1/1" : "0/1"
  },

  getProgressPercent() {
    return this.isDone() ? 100 : 0
  }
}
