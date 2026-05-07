const previewSvg = `
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 384 384">
  <rect width="384" height="384" fill="#f6c5c5"/>

  <rect x="24" y="24" width="336" height="336" fill="#fff4f4"/>
  <rect x="34" y="34" width="316" height="316" fill="#f7dddd"/>

  <rect x="48" y="48" width="288" height="288" fill="none" stroke="#ffffff" stroke-width="8"/>
  <rect x="60" y="60" width="264" height="264" fill="none" stroke="#e7bcbc" stroke-width="4"/>

  <rect x="92" y="92" width="168" height="200" fill="#ffffff" stroke="#1f2430" stroke-width="6"/>
  <rect x="104" y="104" width="144" height="176" fill="#fff7f7"/>

  <rect x="124" y="128" width="92" height="12" fill="#1f2430"/>
  <rect x="124" y="150" width="108" height="10" fill="#8b6f74"/>
  <rect x="124" y="170" width="88" height="10" fill="#8b6f74"/>

  <rect x="124" y="200" width="78" height="10" fill="#1f2430"/>
  <rect x="124" y="218" width="102" height="10" fill="#8b6f74"/>
  <rect x="124" y="236" width="68" height="10" fill="#8b6f74"/>

  <rect x="234" y="220" width="62" height="62" fill="#ff6b6b"/>
  <rect x="246" y="232" width="38" height="38" fill="#ff9a9a"/>
  <rect x="256" y="242" width="18" height="18" fill="#fff1f1"/>

  <rect x="262" y="154" width="18" height="78" fill="#1f2430" transform="rotate(36 271 193)"/>
  <rect x="248" y="214" width="18" height="18" fill="#ffb36b" transform="rotate(36 257 223)"/>
  <rect x="279" y="144" width="10" height="18" fill="#ffd36c" transform="rotate(36 284 153)"/>

  <rect x="100" y="304" width="148" height="10" fill="#e7bcbc"/>
  <rect x="122" y="320" width="104" height="10" fill="#f1d4d4"/>
</svg>
`

const userStateService = require("../../../../shared/services/user-state-service")

function getEvalCount() {
  const state = userStateService.getCachedUserState()
  return Number(state && state.taskStats && state.taskStats.pendingReviewCount || 0)
}

module.exports = {
  key: "review",
  moduleKey: "review_active",
  groupKey: "review_active",
  sort: 1,

  title: "第一次评价",
  desc: "完成前面的几步后，真实评价入口才会在这里亮起来",
  tone: "red",

  actionText: "去评价",
  routeType: "navigate",
  url: "/pages/review_task/review_task",

  rewardText: "+100金币",
  reward: {
    coin: 100
  },

  taskCard: {
    title: "第一次评价",
    subtitle: "完成前面的几步后，真实评价入口才会在这里亮起来",
    rewardText: "+100金币",
    buttonText: "去评价",

    shape: "square",
    frame: "pixel_line",
    radius: 0,
    tone: "red",

    previewMode: "full_card",
    previewImagePath: "data:image/svg+xml;utf8," + encodeURIComponent(previewSvg),

    lockedText: "未收集",
    collectedText: "已收录"
  },

  showWhen() {
    return true
  },

  isDone() {
    return false
  },

  getProgressText() {
    const evalCount = getEvalCount()
    return evalCount > 0 ? `待处理 ${evalCount} 条` : "待解锁"
  },

  getProgressPercent() {
    const evalCount = getEvalCount()
    return evalCount > 0 ? 32 : 0
  },

  getStatus() {
    const evalCount = getEvalCount()
    return evalCount > 0 ? "active" : "locked"
  },

  getStatusText() {
    const evalCount = getEvalCount()
    return evalCount > 0 ? "待处理" : "待解锁"
  }
}
