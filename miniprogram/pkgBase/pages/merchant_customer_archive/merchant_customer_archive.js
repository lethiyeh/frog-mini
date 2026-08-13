const memberService = require("../../services/merchant-member-service")
const merchantAccessGuard = require("../../services/merchant-access-guard")

function normalizeNumber(value) {
  const number = Number(value || 0)
  return Number.isFinite(number) ? number : 0
}

function formatCustomerDate(timestamp) {
  const value = normalizeNumber(timestamp)
  if (!value) return "成交后成为客户"

  const date = new Date(value)
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  return `${year}年${month}月${day}日成为客户`
}

function normalizeCustomer(member = {}) {
  return Object.assign({}, member, {
    customerDateText: formatCustomerDate(member.firstActionTimestamp),
    treasureOrderCount: normalizeNumber(member.treasureOrderCount || member.orderCount),
    radarActivityCount: normalizeNumber(member.radarActivityCount || member.activityCount)
  })
}

function filterCustomers(customers, filterKey) {
  if (filterKey === "goods") return customers.filter(item => item.treasureOrderCount > 0)
  if (filterKey === "activities") return customers.filter(item => item.radarActivityCount > 0)
  return customers
}

function countRecent(customers, days) {
  const now = Date.now()
  const range = days * 24 * 60 * 60 * 1000
  return customers.filter(item => {
    const timestamp = normalizeNumber(item.firstActionTimestamp)
    return timestamp > 0 && now - timestamp <= range
  }).length
}

Page({
  data: {
    loading: true,
    customers: [],
    visibleCustomers: [],
    activeFilter: "all",
    customerTotal: 0,
    sevenDayNew: 0,
    thirtyDayNew: 0,
    goodsCustomerTotal: 0,
    activityCustomerTotal: 0,
    hasCustomers: false
  },

  async onLoad() {
    if (!(await this.ensureMerchantAccess())) return
    await this.loadCustomers()
  },

  ensureMerchantAccess(options = {}) {
    return merchantAccessGuard.ensureMerchantAccess(this, Object.assign({
      identityMessage: "更多功能请先登录",
      merchantMessage: "完成企业主体认证后，才能查看企业客户。"
    }, options))
  },

  async loadCustomers() {
    this.setData({ loading: true })

    try {
      const archive = await memberService.getMerchantMemberArchive()
      const customers = (archive.members || []).map(normalizeCustomer)

      this.setData({
        customers,
        visibleCustomers: filterCustomers(customers, this.data.activeFilter),
        customerTotal: customers.length,
        sevenDayNew: countRecent(customers, 7),
        thirtyDayNew: countRecent(customers, 30),
        goodsCustomerTotal: customers.filter(item => item.treasureOrderCount > 0).length,
        activityCustomerTotal: customers.filter(item => item.radarActivityCount > 0).length,
        hasCustomers: customers.length > 0,
        loading: false
      })
    } catch (error) {
      console.error("读取全部客户失败：", error)
      this.setData({
        customers: [],
        visibleCustomers: [],
        customerTotal: 0,
        sevenDayNew: 0,
        thirtyDayNew: 0,
        goodsCustomerTotal: 0,
        activityCustomerTotal: 0,
        hasCustomers: false,
        loading: false
      })
      wx.showToast({ title: "客户数据读取失败", icon: "none" })
    }
  },

  handleFilterTap(event) {
    const key = String(event.currentTarget.dataset.key || "all").trim()
    if (!["all", "goods", "activities"].includes(key) || key === this.data.activeFilter) return
    this.setData({
      activeFilter: key,
      visibleCustomers: filterCustomers(this.data.customers, key)
    })
  },

  handleCustomerTap(event) {
    const id = String(event.currentTarget.dataset.id || "").trim()
    if (!id) return

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_member_detail/merchant_member_detail?id=${encodeURIComponent(id)}`
    })
  }
})
