const merchantCloudService = require("../../services/merchant-cloud-service")

const APPLICATION_COLLECTION = "fc_product_referrer_applications"
const db = wx.cloud.database()

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeStatus(value) {
  const status = normalizeText(value).toLowerCase()
  if (["approved", "rejected", "cancelled", "canceled"].includes(status)) return status
  return "pending"
}

function toTimestamp(value) {
  if (!value) return 0
  if (typeof value === "number") return value
  if (value instanceof Date) return value.getTime()
  if (value && typeof value.getTime === "function") return value.getTime()
  if (value && typeof value.seconds === "number") return value.seconds * 1000
  if (value && typeof value._seconds === "number") return value._seconds * 1000
  const timestamp = new Date(value).getTime()
  return Number.isFinite(timestamp) ? timestamp : 0
}

function formatDate(value) {
  const timestamp = toTimestamp(value)
  if (!timestamp) return "时间待补充"
  const date = new Date(timestamp)
  const month = String(date.getMonth() + 1).padStart(2, "0")
  const day = String(date.getDate()).padStart(2, "0")
  const hour = String(date.getHours()).padStart(2, "0")
  const minute = String(date.getMinutes()).padStart(2, "0")
  return `${month}-${day} ${hour}:${minute}`
}

function getRecordId(record) {
  return normalizeText(record && (record._id || record.id || record.application_id || record.applicationId))
}

function normalizeApplication(record) {
  const applicantName = normalizeText(
    record.applicant_name || record.applicantName || record.nickname || record.user_name || record.userName
  ) || "未命名申请人"
  const productName = normalizeText(
    record.product_name || record.productName || record.goods_name || record.goodsName || record.product_title
  ) || "商品信息待补充"
  const avatarUrl = normalizeText(record.avatar_url || record.avatarUrl || record.applicant_avatar || record.applicantAvatar)
  const productImage = normalizeText(
    record.product_image || record.productImage || record.goods_image || record.goodsImage || record.cover_url
  )
  const status = normalizeStatus(record.status || record.apply_status || record.applyStatus)
  const applicantFcId = normalizeText(record.applicant_fc_id || record.applicantFcId || record.fc_id || record.fcId)
  const productId = normalizeText(record.product_id || record.productId || record.goods_id || record.goodsId)

  return {
    id: getRecordId(record),
    applicantName,
    applicantFcId,
    avatarUrl,
    avatarText: applicantName.slice(0, 1),
    productId,
    productName,
    productImage,
    status,
    statusText: status === "approved" ? "已同意" : status === "rejected" ? "已拒绝" : "待审批",
    purchased: record.purchase_verified === true || record.purchaseVerified === true,
    unread: record.merchant_read !== true && record.merchantRead !== true,
    createdAt: record.created_at || record.createdAt || record.apply_time || record.applyTime,
    createdAtText: formatDate(record.created_at || record.createdAt || record.apply_time || record.applyTime)
  }
}

function isCollectionNotExists(error) {
  const message = `${normalizeText(error && error.errMsg)} ${normalizeText(error && error.message)}`
  return message.includes("collection not exists") ||
    message.includes("Db or Table not exist") ||
    message.includes("DATABASE_COLLECTION_NOT_EXIST") ||
    normalizeText(error && error.errCode) === "-502005"
}

function triggerHaptic() {
  if (!wx || typeof wx.vibrateShort !== "function") return
  try {
    wx.vibrateShort({ type: "medium" })
  } catch (error) {
    try {
      wx.vibrateShort()
    } catch (fallbackError) {
      // Ignore unsupported haptic feedback.
    }
  }
}

function canShowDemoData() {
  try {
    const accountInfo = wx.getAccountInfoSync()
    return normalizeText(accountInfo && accountInfo.miniProgram && accountInfo.miniProgram.envVersion) !== "release"
  } catch (error) {
    return true
  }
}

function buildDemoApplications() {
  return [
    {
      id: "demo-application-1",
      applicantName: "林小满",
      applicantFcId: "DEMO-FC-REFERRER-001",
      avatarUrl: "",
      avatarText: "林",
      productId: "demo-product-1",
      productName: "山野冷萃咖啡礼盒",
      productImage: "",
      status: "pending",
      statusText: "待审批",
      purchased: true,
      unread: true,
      createdAt: Date.now() - 12 * 60 * 1000,
      createdAtText: "今天 16:18",
      demoOrderCount: 1,
      isDemo: true
    },
    {
      id: "demo-application-2",
      applicantName: "阿野",
      applicantFcId: "DEMO-FC-REFERRER-002",
      avatarUrl: "",
      avatarText: "野",
      productId: "demo-product-2",
      productName: "云南高山蜂蜜",
      productImage: "",
      status: "pending",
      statusText: "待审批",
      purchased: true,
      unread: true,
      createdAt: Date.now() - 46 * 60 * 1000,
      createdAtText: "今天 15:44",
      demoOrderCount: 2,
      isDemo: true
    },
    {
      id: "demo-application-3",
      applicantName: "橙子同学",
      applicantFcId: "DEMO-FC-REFERRER-003",
      avatarUrl: "",
      avatarText: "橙",
      productId: "demo-product-3",
      productName: "手作植物香氛",
      productImage: "",
      status: "pending",
      statusText: "待审批",
      purchased: true,
      unread: false,
      createdAt: Date.now() - 2 * 60 * 60 * 1000,
      createdAtText: "今天 14:30",
      demoOrderCount: 3,
      isDemo: true
    }
  ]
}

Page({
  data: {
    loading: true,
    activeStatus: "pending",
    applications: [],
    visibleApplications: [],
    pendingCount: 0,
    processedCount: 0,
    usingDemoData: false,
    selectedIds: {},
    selectedCount: 0,
    allSelected: false
  },

  onLoad() {
    this.loadApplications()
  },

  async queryByField(field, value) {
    const safeValue = normalizeText(value)
    if (!safeValue) return []
    const result = await db.collection(APPLICATION_COLLECTION).where({ [field]: safeValue }).limit(100).get()
    return Array.isArray(result.data) ? result.data : []
  },

  async loadApplications() {
    const storeId = normalizeText(merchantCloudService.getLocalMerchantId && merchantCloudService.getLocalMerchantId())
    if (!storeId) {
      const usingDemoData = canShowDemoData()
      this.setData({
        applications: usingDemoData ? buildDemoApplications() : [],
        usingDemoData,
        loading: false
      }, () => this.refreshVisibleApplications())
      return
    }

    try {
      const fields = ["store_id", "storeId", "merchant_id", "merchantId"]
      const results = await Promise.all(fields.map(field => this.queryByField(field, storeId)))
      const recordMap = {}
      ;[].concat(...results).forEach(record => {
        const id = getRecordId(record)
        if (id) recordMap[id] = record
      })
      const realApplications = Object.keys(recordMap)
        .map(id => normalizeApplication(recordMap[id]))
        .sort((a, b) => toTimestamp(b.createdAt) - toTimestamp(a.createdAt))
      const usingDemoData = !realApplications.length && canShowDemoData()
      const applications = usingDemoData ? buildDemoApplications() : realApplications

      this.setData({ applications, usingDemoData, loading: false }, () => this.refreshVisibleApplications())
    } catch (error) {
      if (!isCollectionNotExists(error)) console.error("读取推荐官申请失败：", error)
      const usingDemoData = canShowDemoData()
      this.setData({
        applications: usingDemoData ? buildDemoApplications() : [],
        usingDemoData,
        loading: false
      }, () => this.refreshVisibleApplications())
    }
  },

  refreshVisibleApplications() {
    const applications = this.data.applications || []
    const activeStatus = this.data.activeStatus
    const visibleApplications = applications.filter(item => {
      return activeStatus === "pending" ? item.status === "pending" : item.status !== "pending"
    })
    const selectedIds = this.data.selectedIds || {}
    const selectedCount = visibleApplications.filter(item => selectedIds[item.id]).length
    const pendingCount = applications.filter(item => item.status === "pending").length
    const processedCount = applications.length - pendingCount

    this.setData({
      visibleApplications,
      pendingCount,
      processedCount,
      selectedCount,
      allSelected: !!visibleApplications.length && selectedCount === visibleApplications.length
    })
  },

  handleStatusTap(event) {
    const status = normalizeText(event.currentTarget.dataset.status)
    if (!["pending", "processed"].includes(status) || status === this.data.activeStatus) return
    triggerHaptic()
    this.setData({ activeStatus: status, selectedIds: {} }, () => this.refreshVisibleApplications())
  },

  handleToggleAll() {
    if (this.data.activeStatus !== "pending" || !this.data.visibleApplications.length) return
    triggerHaptic()
    const selectedIds = {}
    if (!this.data.allSelected) {
      this.data.visibleApplications.forEach(item => {
        selectedIds[item.id] = true
      })
    }
    this.setData({ selectedIds }, () => this.refreshVisibleApplications())
  },

  handleToggleItem(event) {
    const id = normalizeText(event.currentTarget.dataset.id)
    if (!id || this.data.activeStatus !== "pending") return
    triggerHaptic()
    const selectedIds = Object.assign({}, this.data.selectedIds)
    if (selectedIds[id]) delete selectedIds[id]
    else selectedIds[id] = true
    this.setData({ selectedIds }, () => this.refreshVisibleApplications())
  },

  handleApplicantAvatarTap(event) {
    const id = normalizeText(event.currentTarget.dataset.id)
    const application = (this.data.applications || []).find(item => item.id === id)
    if (!application) return

    const applicantFcId = normalizeText(application.applicantFcId)
    if (!applicantFcId) {
      wx.showToast({ title: "申请人主页资料暂不可用", icon: "none" })
      return
    }

    triggerHaptic()
    const query = [
      `targetFcId=${encodeURIComponent(applicantFcId)}`,
      `targetNickname=${encodeURIComponent(application.applicantName)}`
    ]
    wx.navigateTo({
      url: `/pkg/base/hunter_center/hunter_center?${query.join("&")}`
    })
  },

  handleApplicationTap(event) {
    triggerHaptic()
    const id = normalizeText(event.currentTarget.dataset.id)
    const application = (this.data.applications || []).find(item => item.id === id)
    if (!application) return

    const applicantFcId = normalizeText(application.applicantFcId)
    if (!applicantFcId) {
      wx.showToast({ title: "申请人订单身份暂不可用", icon: "none" })
      return
    }

    const query = [
      `buyerFcId=${encodeURIComponent(applicantFcId)}`,
      `buyerName=${encodeURIComponent(application.applicantName)}`,
      application.isDemo ? "demo=1" : "",
      application.isDemo ? `demoOrderCount=${Number(application.demoOrderCount || 1)}` : "",
      application.isDemo ? `demoProductName=${encodeURIComponent(application.productName)}` : ""
    ].filter(Boolean)

    wx.navigateTo({
      url: `/pkgBase/pages/merchant_orders/merchant_orders?${query.join("&")}`
    })
  },

  handleApproveSelected() {
    const count = Number(this.data.selectedCount || 0)
    if (!count) {
      wx.showToast({ title: "请先选择申请", icon: "none" })
      return
    }
    triggerHaptic()
    const selectedApplications = (this.data.applications || []).filter(item => this.data.selectedIds[item.id])
    if (selectedApplications.length && selectedApplications.every(item => item.isDemo)) {
      wx.showModal({
        title: `同意${count}项演示申请？`,
        content: "同意后，这些演示申请会移到“已处理”。本次仅修改当前页面本地状态，不写入云数据库。",
        cancelText: "再看看",
        confirmText: "同意",
        success: result => {
          if (!result.confirm) return
          const selectedIds = this.data.selectedIds || {}
          const applications = (this.data.applications || []).map(item => {
            if (!selectedIds[item.id]) return item
            return Object.assign({}, item, {
              status: "approved",
              statusText: "已同意",
              unread: false
            })
          })
          this.setData({ applications, selectedIds: {} }, () => this.refreshVisibleApplications())
          wx.showToast({ title: "演示申请已同意", icon: "success" })
        }
      })
      return
    }
    wx.showModal({
      title: `同意${count}项申请？`,
      content: "推荐官资格仅对各自申请的商品生效。审批提交与购买资格云端复核正在搭建中，本次不会写入审批结果。",
      showCancel: false,
      confirmText: "我知道了"
    })
  }
})
