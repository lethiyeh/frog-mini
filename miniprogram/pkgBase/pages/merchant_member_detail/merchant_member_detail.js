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
  return `${date.getFullYear()}年${String(date.getMonth() + 1).padStart(2, "0")}月${String(date.getDate()).padStart(2, "0")}日成为客户`
}

function normalizeMemberView(member) {
  if (!member) return null

  const treasureOrderCount = normalizeNumber(member.treasureOrderCount || member.orderCount)
  const radarActivityCount = normalizeNumber(member.radarActivityCount || member.activityCount)
  const validActionCount = normalizeNumber(member.validActionCount || treasureOrderCount + radarActivityCount)

  return Object.assign({}, member, {
    treasureOrderCount,
    radarActivityCount,
    validActionCount,
    totalPaidAmount: normalizeNumber(member.totalPaidAmount).toFixed(2),
    customerDateText: formatCustomerDate(member.firstActionTimestamp),
    recentOrders: Array.isArray(member.recentOrders) ? member.recentOrders : [],
    recentActivities: Array.isArray(member.recentActivities) ? member.recentActivities : []
  })
}

Page({
  data: {
    memberId: "",
    member: null,
    hasMember: false,
    loading: true,
    activeRecordTab: "orders",
    emptyTitle: "客户不存在",
    emptyDesc: "没有找到对应的真实客户资料，请返回客户列表重新进入。"
  },

  async onLoad(options) {
    if (!(await this.ensureMerchantAccess())) return
    const memberId = options && options.id ? decodeURIComponent(options.id) : ""
    await this.loadMember(memberId)
  },

  ensureMerchantAccess(options = {}) {
    return merchantAccessGuard.ensureMerchantAccess(this, Object.assign({
      identityMessage: "更多功能请先登录",
      merchantMessage: "完成企业主体认证后，才能查看企业客户资料。"
    }, options))
  },

  async loadMember(memberId) {
    this.setData({ memberId, loading: true })

    try {
      const member = normalizeMemberView(await memberService.getMerchantMemberById(memberId))
      this.setData({
        member,
        hasMember: !!member,
        loading: false,
        emptyTitle: "客户不存在",
        emptyDesc: "没有找到对应的真实客户资料，请返回客户列表重新进入。"
      })
    } catch (error) {
      console.error("读取客户详情失败：", error)
      this.setData({
        member: null,
        hasMember: false,
        loading: false,
        emptyTitle: "客户读取失败",
        emptyDesc: "当前没有读到真实客户资料，请稍后重试。"
      })
      wx.showToast({ title: "客户数据读取失败", icon: "none" })
    }
  },

  handleRecordTabTap(event) {
    const key = String(event.currentTarget.dataset.key || "").trim()
    if (!["orders", "activities"].includes(key) || key === this.data.activeRecordTab) return
    this.setData({ activeRecordTab: key })
  }
})
