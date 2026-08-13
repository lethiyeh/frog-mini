function triggerHaptic() {
  try {
    wx.vibrateShort({ type: "medium" })
  } catch (error) {
    try { wx.vibrateShort() } catch (fallbackError) {}
  }
}

function canShowDemo() {
  try {
    const accountInfo = wx.getAccountInfoSync()
    return String(accountInfo && accountInfo.miniProgram && accountInfo.miniProgram.envVersion || "") !== "release"
  } catch (error) {
    return true
  }
}

const DEMO_APPLICATIONS = [
  {
    id: "DEMO-PARTNER-APPLY-001",
    name: "山野食集有限公司",
    shortName: "山",
    entId: "ENT-DEMO-1001",
    productId: "DEMO-GOODS-001",
    productName: "山野冷萃咖啡礼盒",
    productSpec: "12 袋装",
    rewardText: "按商品当前推荐奖励结算",
    timeText: "今天 10:26",
    unread: true,
    status: "pending"
  },
  {
    id: "DEMO-PARTNER-APPLY-002",
    name: "云岭生活方式工作室",
    shortName: "云",
    entId: "ENT-DEMO-1002",
    productId: "DEMO-GOODS-002",
    productName: "云南高山蜂蜜",
    productSpec: "500g",
    rewardText: "按商品当前推荐奖励结算",
    timeText: "昨天 18:40",
    unread: true,
    status: "pending"
  },
  {
    id: "DEMO-PARTNER-APPLY-003",
    name: "昆明青禾活动策划有限公司",
    shortName: "青",
    entId: "ENT-DEMO-1003",
    productId: "DEMO-GOODS-003",
    productName: "手作植物香氛",
    productSpec: "标准装",
    rewardText: "按商品当前推荐奖励结算",
    timeText: "07-16 14:12",
    unread: false,
    status: "pending"
  }
]

Page({
  data: {
    activeTab: "pending",
    showDemoNotice: false,
    pendingList: [],
    processedList: [],
    selectedIds: [],
    visibleList: []
  },

  onLoad() {
    if (!canShowDemo()) return
    const pendingList = DEMO_APPLICATIONS.map(item => Object.assign({}, item, { selected: false }))
    this.setData({ showDemoNotice: true, pendingList, visibleList: pendingList })
  },

  switchTab(event) {
    const key = event.currentTarget.dataset.key
    if (!key || key === this.data.activeTab) return
    triggerHaptic()
    this.setData({
      activeTab: key,
      selectedIds: [],
      visibleList: key === "pending" ? this.data.pendingList : this.data.processedList
    })
  },

  toggleSelection(event) {
    if (this.data.activeTab !== "pending") return
    const id = event.currentTarget.dataset.id
    const selectedIds = this.data.selectedIds.includes(id)
      ? this.data.selectedIds.filter(item => item !== id)
      : this.data.selectedIds.concat(id)
    const pendingList = this.data.pendingList.map(item => Object.assign({}, item, {
      selected: selectedIds.includes(item.id)
    }))
    triggerHaptic()
    this.setData({ selectedIds, pendingList, visibleList: pendingList })
  },

  toggleAll() {
    if (this.data.activeTab !== "pending") return
    const allIds = this.data.pendingList.map(item => item.id)
    const selectedIds = this.data.selectedIds.length === allIds.length ? [] : allIds
    const pendingList = this.data.pendingList.map(item => Object.assign({}, item, {
      selected: selectedIds.includes(item.id)
    }))
    triggerHaptic()
    this.setData({ selectedIds, pendingList, visibleList: pendingList })
  },

  showApplication(event) {
    const id = event.currentTarget.dataset.id
    const item = this.data.visibleList.find(record => record.id === id)
    if (!item) return
    triggerHaptic()
    wx.showModal({
      title: item.name,
      content: `申请企业：${item.entId}\n申请销售：${item.productName}\n商品规格：${item.productSpec}\n结算规则：${item.rewardText}\n\n同意后，仅获得该商品的销售合作资格。`,
      showCancel: false,
      confirmText: "知道了"
    })
  },

  approveSelected() {
    const selectedIds = this.data.selectedIds
    if (!selectedIds.length) return
    triggerHaptic()
    wx.showModal({
      title: "同意销售合作？",
      content: `将同意 ${selectedIds.length} 项商品销售申请。资格按申请企业和具体商品分别生效，本次只更新本地演示数据。`,
      confirmText: "同意申请",
      success: result => {
        if (!result.confirm) return
        const approved = this.data.pendingList
          .filter(item => selectedIds.includes(item.id))
          .map(item => Object.assign({}, item, { status: "approved", unread: false }))
        const pendingList = this.data.pendingList.filter(item => !selectedIds.includes(item.id))
        this.setData({
          pendingList,
          processedList: approved.concat(this.data.processedList),
          visibleList: pendingList,
          selectedIds: []
        })
        wx.showToast({ title: "演示申请已同意", icon: "success" })
      }
    })
  }
})
