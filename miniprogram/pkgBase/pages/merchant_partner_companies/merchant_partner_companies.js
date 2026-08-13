function triggerHaptic() {
  try { wx.vibrateShort({ type: "medium" }) } catch (error) {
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

const DEMO_COMPANIES = [
  { id: "ENT-DEMO-2001", name: "山野食集有限公司", shortName: "山", products: [{ id: "DEMO-GOODS-001", name: "山野冷萃咖啡礼盒", reward: "按商品当前推荐奖励结算", since: "2026-06-12" }, { id: "DEMO-GOODS-002", name: "云南高山蜂蜜", reward: "按商品当前推荐奖励结算", since: "2026-07-02" }], expanded: true },
  { id: "ENT-DEMO-2002", name: "云岭生活方式工作室", shortName: "云", products: [{ id: "DEMO-GOODS-003", name: "手作植物香氛", reward: "按商品当前推荐奖励结算", since: "2026-06-28" }], expanded: false },
  { id: "ENT-DEMO-2003", name: "昆明青禾商贸有限公司", shortName: "青", products: [{ id: "DEMO-GOODS-001", name: "山野冷萃咖啡礼盒", reward: "按商品当前推荐奖励结算", since: "2026-07-03" }], expanded: false }
]

Page({
  data: { keyword: "", showDemoNotice: false, companyList: [], visibleList: [], productCount: 0, multiProductCount: 0 },

  onLoad() {
    if (!canShowDemo()) return
    const productCount = DEMO_COMPANIES.reduce((total, item) => total + item.products.length, 0)
    const multiProductCount = DEMO_COMPANIES.filter(item => item.products.length > 1).length
    this.setData({ showDemoNotice: true, companyList: DEMO_COMPANIES, visibleList: DEMO_COMPANIES, productCount, multiProductCount })
  },

  handleKeywordInput(event) {
    const keyword = String(event.detail.value || "").trim()
    const visibleList = this.data.companyList.filter(item => !keyword || `${item.name}${item.id}${item.products.map(product => product.name).join("")}`.includes(keyword))
    this.setData({ keyword, visibleList })
  },

  toggleCompany(event) {
    const id = event.currentTarget.dataset.id
    triggerHaptic()
    const companyList = this.data.companyList.map(item => item.id === id ? Object.assign({}, item, { expanded: !item.expanded }) : item)
    const visibleIds = this.data.visibleList.map(item => item.id)
    this.setData({ companyList, visibleList: companyList.filter(item => visibleIds.includes(item.id)) })
  },

  showCompanyProfile(event) {
    const id = event.currentTarget.dataset.id
    const item = this.data.companyList.find(company => company.id === id)
    if (!item) return
    triggerHaptic()
    wx.showModal({ title: item.name, content: `演示企业主页待接入\n主体编号：${item.id}\n获准销售商品：${item.products.length} 件`, showCancel: false })
  },

  showProduct(event) {
    triggerHaptic()
    wx.showToast({ title: `演示商品：${event.currentTarget.dataset.name}`, icon: "none" })
  }
})
