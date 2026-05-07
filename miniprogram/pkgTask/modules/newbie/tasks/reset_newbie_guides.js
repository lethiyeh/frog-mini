const { buildNewbieTask } = require("../task-builder")

const previewSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 384">
  <rect width="384" height="384" fill="#dff1c6"/>
  <rect x="32" y="32" width="320" height="320" fill="#f7fbf1" stroke="#1f2430" stroke-width="6"/>
  <rect x="84" y="90" width="216" height="152" fill="#ffffff" stroke="#1f2430" stroke-width="6"/>
  <circle cx="192" cy="166" r="44" fill="#58cc02" stroke="#1f2430" stroke-width="6"/>
  <rect x="186" y="132" width="12" height="54" fill="#ffffff"/>
  <rect x="170" y="148" width="44" height="12" fill="#ffffff"/>
  <rect x="116" y="284" width="152" height="14" fill="#dbe9cd"/>
</svg>
`

module.exports = buildNewbieTask({
  key: "reset_newbie_guides",
  sort: 99,
  tone: "green",
  title: "重新开启新手教学",
  desc: "角色教学重新打开一次。",
  rewardText: "教学重启",
  actionText: "重新开启",
  progressText: "可重新开启",
  routeType: "reset_guides",
  previewImagePath: `data:image/svg+xml;utf8,${encodeURIComponent(previewSvg)}`
})