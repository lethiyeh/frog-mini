const goodsCloudService = require("../../services/goods-cloud-service")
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

function getApplicationProductId(record) {
  return normalizeText(record && (
    record.product_id || record.productId || record.goods_id || record.goodsId
  ))
}

function getApplicantId(record) {
  return normalizeText(record && (
    record.applicant_fc_id || record.applicantFcId || record.fc_id || record.fcId ||
    record.applicant_id || record.applicantId || record._openid
  ))
}

function getApplicantName(record) {
  return normalizeText(record && (
    record.applicant_name || record.applicantName || record.nickname || record.user_name || record.userName
  )) || "未命名推荐官"
}

function getRecordId(record) {
  return normalizeText(record && (record._id || record.id || record.application_id || record.applicationId))
}

function dedupeApplications(records) {
  const map = {}
  ;(records || []).forEach(record => {
    const id = getRecordId(record)
    if (id) map[id] = record
  })
  return Object.keys(map).map(id => map[id])
}

function isCollectionNotExists(error) {
  const message = `${normalizeText(error && error.errMsg)} ${normalizeText(error && error.message)}`
  return message.includes("collection not exists") ||
    message.includes("Db or Table not exist") ||
    message.includes("DATABASE_COLLECTION_NOT_EXIST") ||
    normalizeText(error && error.errCode) === "-502005"
}

function triggerHaptic() {
  if (typeof wx.vibrateShort !== "function") return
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

Page({
  data: {
    loading: true,
    keyword: "",
    activeFilter: "all",
    filters: [
      { key: "all", label: "全部" },
      { key: "active", label: "已有推荐官" },
      { key: "pending", label: "待审批" }
    ],
    goodsList: [],
    visibleGoodsList: [],
    totalCount: 0,
    activeCount: 0,
    pendingGoodsCount: 0,
    expandedGoodsIds: {}
  },

  async onLoad() {
    await this.loadPageData()
  },

  async queryApplicationsByField(field, value) {
    const safeValue = normalizeText(value)
    if (!safeValue) return []
    const result = await db.collection(APPLICATION_COLLECTION).where({ [field]: safeValue }).limit(100).get()
    return Array.isArray(result.data) ? result.data : []
  },

  async loadApplications() {
    const storeId = normalizeText(merchantCloudService.getLocalMerchantId && merchantCloudService.getLocalMerchantId())
    if (!storeId) return []

    try {
      const fields = ["store_id", "storeId", "merchant_id", "merchantId"]
      const results = await Promise.all(fields.map(field => this.queryApplicationsByField(field, storeId)))
      return dedupeApplications([].concat(...results))
    } catch (error) {
      if (!isCollectionNotExists(error)) console.error("读取商品推荐官关系失败：", error)
      return []
    }
  },

  buildReferrerList(records) {
    const map = {}
    ;(records || []).forEach(record => {
      if (normalizeStatus(record.status || record.apply_status || record.applyStatus) !== "approved") return
      const applicantId = getApplicantId(record) || getRecordId(record)
      if (!applicantId || map[applicantId]) return
      map[applicantId] = {
        id: applicantId,
        name: getApplicantName(record),
        avatarUrl: normalizeText(record.avatar_url || record.avatarUrl || record.applicant_avatar || record.applicantAvatar),
        avatarText: getApplicantName(record).slice(0, 1)
      }
    })
    return Object.keys(map).map(id => map[id])
  },

  async loadPageData() {
    this.setData({ loading: true })
    try {
      const [goodsRecords, applications] = await Promise.all([
        goodsCloudService.getGoodsList(),
        this.loadApplications()
      ])

      const applicationMap = {}
      applications.forEach(record => {
        const productId = getApplicationProductId(record)
        if (!productId) return
        if (!applicationMap[productId]) applicationMap[productId] = []
        applicationMap[productId].push(record)
      })

      const goodsList = (goodsRecords || []).map(goods => {
        const records = applicationMap[goods.id] || []
        const referrers = this.buildReferrerList(records)
        const pendingCount = records.filter(record => {
          return normalizeStatus(record.status || record.apply_status || record.applyStatus) === "pending"
        }).length
        return {
          id: goods.id,
          name: goods.name || "未命名商品",
          coverUrl: goods.coverUrl || (goods.imageUrls && goods.imageUrls[0]) || "",
          status: goods.status,
          statusText: goods.status === "onshelf" ? "在售" : "未上架",
          referrers,
          referrerCount: referrers.length,
          pendingCount,
          expanded: false
        }
      })

      this.setData({
        loading: false,
        goodsList,
        totalCount: goodsList.length,
        activeCount: goodsList.filter(item => item.referrerCount > 0).length,
        pendingGoodsCount: goodsList.filter(item => item.pendingCount > 0).length
      }, () => this.refreshVisibleList())
    } catch (error) {
      console.error("读取按商品推荐官目录失败：", error)
      this.setData({ loading: false, goodsList: [], visibleGoodsList: [] })
      wx.showToast({ title: "商品目录读取失败", icon: "none" })
    }
  },

  refreshVisibleList() {
    const keyword = normalizeText(this.data.keyword).toLowerCase()
    const activeFilter = this.data.activeFilter
    const expandedGoodsIds = this.data.expandedGoodsIds || {}
    const visibleGoodsList = (this.data.goodsList || []).filter(item => {
      if (keyword && !normalizeText(item.name).toLowerCase().includes(keyword)) return false
      if (activeFilter === "active" && item.referrerCount <= 0) return false
      if (activeFilter === "pending" && item.pendingCount <= 0) return false
      return true
    }).map(item => Object.assign({}, item, {
      expanded: expandedGoodsIds[item.id] === true
    }))
    this.setData({ visibleGoodsList })
  },

  handleKeywordInput(event) {
    this.setData({ keyword: event.detail.value || "" }, () => this.refreshVisibleList())
  },

  handleFilterTap(event) {
    const key = normalizeText(event.currentTarget.dataset.key)
    if (!key || key === this.data.activeFilter) return
    triggerHaptic()
    this.setData({ activeFilter: key }, () => this.refreshVisibleList())
  },

  handleGoodsTap(event) {
    const id = normalizeText(event.currentTarget.dataset.id)
    if (!id) return
    triggerHaptic()
    const expandedGoodsIds = Object.assign({}, this.data.expandedGoodsIds)
    expandedGoodsIds[id] = !expandedGoodsIds[id]
    this.setData({ expandedGoodsIds }, () => this.refreshVisibleList())
  },

  handlePendingTap() {
    triggerHaptic()
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_referrer_applications/merchant_referrer_applications"
    })
  },

  handleReferrerTap() {
    triggerHaptic()
    wx.showToast({ title: "推荐官详情正在搭建中", icon: "none" })
  }
})
