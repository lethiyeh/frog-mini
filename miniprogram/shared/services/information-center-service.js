const activeSubjectService = require("./active-subject-service")
const userStateService = require("./user-state-service")
const merchantTodoService = require("./merchant-todo-service")

const CENTER_URL = "/pages/message_center/message_center"
const CHANNEL_DETAIL_URL = "/pages/message_channel/message_channel"
const CHANNEL_DEFS = [
  { key: "trade", name: "商品信息", icon: "/images/merchant-menu/view-orders.svg", tone: "amber", emptySummary: "订单动态与商家回复会显示在这里" },
  { key: "cooperation", name: "合作信息", icon: "/images/merchant-menu/business-cooperation.svg", tone: "violet", emptySummary: "商品与项目合作信息会显示在这里" },
  { key: "interaction", name: "小纸条与互动", icon: "/images/information/paper-plane.svg", tone: "pink", emptySummary: "小纸条、回复与互动信息会显示在这里" },
  { key: "activity", name: "活动信息", icon: "/images/tabbar/radar-active.svg", tone: "blue", emptySummary: "报名、审核与活动提醒会显示在这里" },
  { key: "task", name: "任务与奖励", icon: "/images/tabbar/task-active.svg", tone: "green", emptySummary: "任务进度和待领取奖励会显示在这里" },
  { key: "identity", name: "身份与安全", icon: "/images/merchant-menu/account-security.svg", tone: "ink", emptySummary: "身份资料与账户安全信息会显示在这里" },
  { key: "enterprise", name: "企业管理", icon: "/images/merchant-menu/customer-management.svg", tone: "gold", enterpriseOnly: true, emptySummary: "当前企业的经营待办会显示在这里" }
]

function text(value) {
  return String(value || "").trim()
}

function isEnterpriseSubject(subject) {
  return activeSubjectService.isEntitySubject(subject) || activeSubjectService.isStoreSubject(subject)
}

function getSubjectSnapshot() {
  const subject = activeSubjectService.getActiveSubject()
  const enterprise = isEnterpriseSubject(subject)
  const subjectName = text(subject.subjectName || subject.enterpriseName || subject.shopName) ||
    (enterprise ? "当前企业" : text(wx.getStorageSync("fc_nickname")) || "个人身份")

  return {
    subject,
    subjectType: enterprise ? "enterprise" : "personal",
    subjectName,
    subjectId: text(subject.entId || subject.storeId || subject.subjectId || subject.operatorFcId)
  }
}

function buildItem(id, channelKey, module, title, desc, route, actionText = "去处理") {
  return { id, channelKey, module, title, desc, route, actionText, status: "todo", timeText: "待处理" }
}

async function loadPersonalItems(snapshot) {
  const items = []
  const guest = activeSubjectService.isGuestSubject(snapshot.subject)
  const fcId = text(wx.getStorageSync("fc_id"))

  if (guest || !fcId) {
    items.push(buildItem(
      "personal-create-opc",
      "identity",
      "Base",
      "创建我的 OPC",
      "完成个人身份升级后，可以发布、合作、推荐和获得个人权益。",
      "/pkg/base/opc_create/opc_create",
      "去创建"
    ))
    return items
  }

  try {
    const state = await userStateService.refreshUserState()
    if (!userStateService.isRealnameVerified(state)) {
      items.push(buildItem(
        "personal-realname",
        "identity",
        "Base",
        "完成实名认证",
        "补齐个人身份信息，正式承接收益、推荐关系和账户安全能力。",
        "/pkg/base/account_security/account_security",
        "去完善"
      ))
    }
  } catch (error) {
    console.warn("读取个人信息待办失败：", error)
  }

  return items
}

async function loadEnterpriseItems() {
  const items = []
  try {
    const summary = await merchantTodoService.loadMerchantTodoSummary()
    if (summary.referrerApplications) {
      items.push(buildItem(
        "enterprise-referrer-applications",
        "enterprise",
        "Treasure",
        "有新的推荐官申请",
        "查看申请资料并决定是否授权推荐商品。",
        "/pkgBase/pages/merchant_referrer_applications/merchant_referrer_applications",
        "查看申请"
      ))
    }
    if (summary.partnerApplications) {
      items.push(buildItem(
        "enterprise-partner-applications",
        "cooperation",
        "Bubble",
        "有新的销售合作申请",
        "查看合作企业与商品信息并处理申请。",
        "/pkgBase/pages/merchant_partner_applications/merchant_partner_applications",
        "处理合作"
      ))
    }
  } catch (error) {
    console.warn("读取企业信息待办失败：", error)
  }
  return items
}

async function loadSnapshot() {
  const subject = getSubjectSnapshot()
  const todoItems = subject.subjectType === "enterprise"
    ? await loadEnterpriseItems()
    : await loadPersonalItems(subject)

  const newItems = []
  const completedItems = []
  const allItems = [...todoItems, ...newItems, ...completedItems]
  const channels = CHANNEL_DEFS
    .filter(channel => !channel.enterpriseOnly || subject.subjectType === "enterprise")
    .map(channel => {
      const channelItems = allItems.filter(item => item.channelKey === channel.key)
      const todoCount = channelItems.filter(item => item.status === "todo").length
      const unreadCount = channelItems.filter(item => item.unread).length
      const latest = channelItems[0]
      return {
        ...channel,
        summary: latest ? latest.title : channel.emptySummary,
        timeText: latest ? latest.timeText : "",
        todoCount,
        unreadCount,
        hasSignal: todoCount > 0 || unreadCount > 0
      }
    })

  return {
    ...subject,
    todoItems,
    newItems,
    completedItems,
    allItems,
    channels,
    todoCount: todoItems.length,
    unreadCount: 0,
    hasSignal: todoItems.length > 0
  }
}

async function loadChannel(channelKey) {
  const snapshot = await loadSnapshot()
  const channel = snapshot.channels.find(item => item.key === channelKey) || CHANNEL_DEFS.find(item => item.key === channelKey)
  return {
    ...snapshot,
    channel: channel || CHANNEL_DEFS[0],
    items: snapshot.allItems.filter(item => item.channelKey === channelKey)
  }
}

function openCenter() {
  wx.navigateTo({
    url: CENTER_URL,
    fail: () => wx.showToast({ title: "信息中心暂时无法打开", icon: "none" })
  })
}

module.exports = {
  CENTER_URL,
  CHANNEL_DETAIL_URL,
  CHANNEL_DEFS,
  getSubjectSnapshot,
  loadSnapshot,
  loadChannel,
  openCenter
}
