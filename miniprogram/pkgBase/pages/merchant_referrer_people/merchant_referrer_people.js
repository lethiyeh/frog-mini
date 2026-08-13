const merchantCloudService = require("../../services/merchant-cloud-service")

const APPLICATION_COLLECTION = "fc_product_referrer_applications"
const db = wx.cloud.database()

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeStatus(value) {
  return normalizeText(value).toLowerCase()
}

function getRecordId(record) {
  return normalizeText(record && (record._id || record.id || record.application_id || record.applicationId))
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

function getProductId(record) {
  return normalizeText(record && (
    record.product_id || record.productId || record.goods_id || record.goodsId
  ))
}

function getProductName(record) {
  return normalizeText(record && (
    record.product_name || record.productName || record.goods_name || record.goodsName || record.product_title
  )) || "商品信息待补充"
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

function canShowDemoData() {
  try {
    const accountInfo = wx.getAccountInfoSync()
    return normalizeText(accountInfo && accountInfo.miniProgram && accountInfo.miniProgram.envVersion) !== "release"
  } catch (error) {
    return true
  }
}

function buildDemoReferrerList() {
  return [
    {
      id: "demo-referrer-1",
      fcId: "",
      name: "林小满",
      avatarUrl: "",
      avatarText: "林",
      isDemo: true,
      products: [
        { id: "demo-product-1", name: "山野冷萃咖啡礼盒", coverUrl: "", isDemo: true },
        { id: "demo-product-2", name: "云南高山蜂蜜", coverUrl: "", isDemo: true },
        { id: "demo-product-3", name: "手作植物香氛", coverUrl: "", isDemo: true }
      ],
      productCount: 3,
      expanded: true
    },
    {
      id: "demo-referrer-2",
      fcId: "",
      name: "阿野",
      avatarUrl: "",
      avatarText: "野",
      isDemo: true,
      products: [
        { id: "demo-product-1", name: "山野冷萃咖啡礼盒", coverUrl: "", isDemo: true }
      ],
      productCount: 1,
      expanded: false
    },
    {
      id: "demo-referrer-3",
      fcId: "",
      name: "橙子同学",
      avatarUrl: "",
      avatarText: "橙",
      isDemo: true,
      products: [
        { id: "demo-product-2", name: "云南高山蜂蜜", coverUrl: "", isDemo: true },
        { id: "demo-product-4", name: "轻户外帆布包", coverUrl: "", isDemo: true }
      ],
      productCount: 2,
      expanded: false
    }
  ]
}

Page({
  data: {
    loading: true,
    keyword: "",
    activeFilter: "all",
    filters: [
      { key: "all", label: "全部" },
      { key: "single", label: "推荐 1 件" },
      { key: "multiple", label: "推荐多件" }
    ],
    referrerList: [],
    visibleReferrerList: [],
    totalCount: 0,
    relationCount: 0,
    multipleCount: 0,
    usingDemoData: false,
    expandedReferrerIds: {},
    swipedRelationKey: ""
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

  async loadApprovedApplications() {
    const storeId = normalizeText(merchantCloudService.getLocalMerchantId && merchantCloudService.getLocalMerchantId())
    if (!storeId) return []

    try {
      const fields = ["store_id", "storeId", "merchant_id", "merchantId"]
      const results = await Promise.all(fields.map(field => this.queryApplicationsByField(field, storeId)))
      const recordMap = {}
      ;[].concat(...results).forEach(record => {
        const id = getRecordId(record)
        if (id) recordMap[id] = record
      })
      return Object.keys(recordMap)
        .map(id => recordMap[id])
        .filter(record => normalizeStatus(record.status || record.apply_status || record.applyStatus) === "approved")
    } catch (error) {
      if (!isCollectionNotExists(error)) console.error("读取推荐官关系失败：", error)
      return []
    }
  },

  buildReferrerList(records) {
    const peopleMap = {}

    ;(records || []).forEach(record => {
      const applicantId = getApplicantId(record) || getRecordId(record)
      if (!applicantId) return

      if (!peopleMap[applicantId]) {
        const name = getApplicantName(record)
        peopleMap[applicantId] = {
          id: applicantId,
          fcId: normalizeText(record.applicant_fc_id || record.applicantFcId || record.fc_id || record.fcId),
          name,
          avatarUrl: normalizeText(record.avatar_url || record.avatarUrl || record.applicant_avatar || record.applicantAvatar),
          avatarText: name.slice(0, 1),
          productMap: {}
        }
      }

      const productId = getProductId(record) || getRecordId(record)
      if (!productId || peopleMap[applicantId].productMap[productId]) return
      peopleMap[applicantId].productMap[productId] = {
        id: productId,
        relationId: getRecordId(record),
        name: getProductName(record),
        coverUrl: normalizeText(
          record.product_image || record.productImage || record.goods_image || record.goodsImage || record.cover_url
        )
      }
    })

    return Object.keys(peopleMap).map(id => {
      const person = peopleMap[id]
      const products = Object.keys(person.productMap).map(productId => person.productMap[productId])
      return {
        id: person.id,
        fcId: person.fcId,
        name: person.name,
        avatarUrl: person.avatarUrl,
        avatarText: person.avatarText,
        products,
        productCount: products.length,
        expanded: false
      }
    }).sort((a, b) => b.productCount - a.productCount || a.name.localeCompare(b.name, "zh-CN"))
  },

  async loadPageData() {
    this.setData({ loading: true })
    try {
      const applications = await this.loadApprovedApplications()
      const realReferrerList = this.buildReferrerList(applications)
      const usingDemoData = !realReferrerList.length && canShowDemoData()
      const referrerList = usingDemoData ? buildDemoReferrerList() : realReferrerList
      this.setData({
        loading: false,
        referrerList,
        usingDemoData,
        totalCount: referrerList.length,
        relationCount: referrerList.reduce((sum, item) => sum + item.productCount, 0),
        multipleCount: referrerList.filter(item => item.productCount > 1).length,
        expandedReferrerIds: usingDemoData ? { "demo-referrer-1": true } : {}
      }, () => this.refreshVisibleList())
    } catch (error) {
      console.error("读取按推荐官目录失败：", error)
      this.setData({ loading: false, referrerList: [], visibleReferrerList: [] })
      wx.showToast({ title: "推荐官目录读取失败", icon: "none" })
    }
  },

  refreshVisibleList() {
    const keyword = normalizeText(this.data.keyword).toLowerCase()
    const activeFilter = this.data.activeFilter
    const expandedReferrerIds = this.data.expandedReferrerIds || {}
    const visibleReferrerList = (this.data.referrerList || []).filter(item => {
      if (activeFilter === "single" && item.productCount !== 1) return false
      if (activeFilter === "multiple" && item.productCount <= 1) return false
      if (!keyword) return true
      return item.name.toLowerCase().includes(keyword) ||
        item.products.some(product => product.name.toLowerCase().includes(keyword))
    }).map(item => Object.assign({}, item, { expanded: !!expandedReferrerIds[item.id] }))

    this.setData({ visibleReferrerList })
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

  handleReferrerExpand(event) {
    const id = normalizeText(event.currentTarget.dataset.id)
    if (!id) return
    triggerHaptic()
    const expandedReferrerIds = Object.assign({}, this.data.expandedReferrerIds)
    if (expandedReferrerIds[id]) delete expandedReferrerIds[id]
    else expandedReferrerIds[id] = true
    this.setData({ expandedReferrerIds }, () => this.refreshVisibleList())
  },

  handleProfileTap(event) {
    const fcId = normalizeText(event.currentTarget.dataset.fcId)
    const isDemo = event.currentTarget.dataset.demo === true || event.currentTarget.dataset.demo === "true"
    if (isDemo) {
      triggerHaptic()
      wx.showToast({ title: "这是演示推荐官", icon: "none" })
      return
    }
    if (!fcId) {
      wx.showToast({ title: "个人主页资料待补充", icon: "none" })
      return
    }
    triggerHaptic()
    wx.navigateTo({
      url: `/pkg/base/hunter_center/hunter_center?targetFcId=${encodeURIComponent(fcId)}`
    })
  },

  handleProductTap(event) {
    const id = normalizeText(event.currentTarget.dataset.id)
    if (!id) return
    const relationKey = normalizeText(event.currentTarget.dataset.key)
    if (relationKey && relationKey === this.data.swipedRelationKey) {
      this.setData({ swipedRelationKey: "" })
      return
    }
    const isDemo = event.currentTarget.dataset.demo === true || event.currentTarget.dataset.demo === "true"
    if (isDemo) {
      triggerHaptic()
      wx.showToast({ title: "这是演示商品", icon: "none" })
      return
    }
    triggerHaptic()
    wx.navigateTo({
      url: `/pages/product/product?id=${encodeURIComponent(id)}`
    })
  },

  handleProductTouchStart(event) {
    const touch = event.touches && event.touches[0]
    if (!touch) return
    this.productTouchState = {
      key: normalizeText(event.currentTarget.dataset.key),
      startX: Number(touch.clientX || 0),
      startY: Number(touch.clientY || 0)
    }
  },

  handleProductTouchMove(event) {
    const state = this.productTouchState
    const touch = event.touches && event.touches[0]
    if (!state || !touch || !state.key) return
    const deltaX = Number(touch.clientX || 0) - state.startX
    const deltaY = Number(touch.clientY || 0) - state.startY
    if (Math.abs(deltaX) < 24 || Math.abs(deltaX) <= Math.abs(deltaY)) return
    if (deltaX < 0 && this.data.swipedRelationKey !== state.key) {
      triggerHaptic()
      this.setData({ swipedRelationKey: state.key })
    } else if (deltaX > 0 && this.data.swipedRelationKey === state.key) {
      this.setData({ swipedRelationKey: "" })
    }
  },

  handleProductTouchEnd() {
    this.productTouchState = null
  },

  removeDemoQualification(referrerId, productId) {
    const referrerList = (this.data.referrerList || []).map(person => {
      if (person.id !== referrerId) return person
      const products = (person.products || []).filter(product => product.id !== productId)
      return Object.assign({}, person, { products, productCount: products.length })
    }).filter(person => person.productCount > 0)
    const expandedReferrerIds = Object.assign({}, this.data.expandedReferrerIds)
    if (!referrerList.some(person => person.id === referrerId)) delete expandedReferrerIds[referrerId]
    this.updateReferrerListAfterCancel(referrerList, expandedReferrerIds)
  },

  updateReferrerListAfterCancel(referrerList, expandedReferrerIds) {
    this.setData({
      referrerList,
      expandedReferrerIds,
      swipedRelationKey: "",
      totalCount: referrerList.length,
      relationCount: referrerList.reduce((sum, item) => sum + item.productCount, 0),
      multipleCount: referrerList.filter(item => item.productCount > 1).length
    }, () => this.refreshVisibleList())
  },

  handleCancelQualification(event) {
    const dataset = event.currentTarget.dataset || {}
    const referrerId = normalizeText(dataset.referrerId)
    const productId = normalizeText(dataset.productId)
    const referrerName = normalizeText(dataset.referrerName) || "该推荐官"
    const productName = normalizeText(dataset.productName) || "该商品"
    const relationId = normalizeText(dataset.relationId)
    const isDemo = dataset.demo === true || dataset.demo === "true"
    if (!referrerId || !productId) return
    triggerHaptic()
    wx.showModal({
      title: "取消推荐资格？",
      content: `确认取消${referrerName}对《${productName}》的推荐官资格？历史记录和已产生收益不受影响。`,
      cancelText: "暂不取消",
      confirmText: "取消资格",
      confirmColor: "#C8161D",
      success: result => {
        if (!result.confirm) return
        if (isDemo) {
          this.removeDemoQualification(referrerId, productId)
          wx.showToast({ title: "演示资格已取消", icon: "success" })
          return
        }
        console.info("待接入云端推荐资格取消：", relationId)
        wx.showToast({ title: "云端取消链路搭建中", icon: "none" })
      }
    })
  },

  handleCancelAllQualifications(event) {
    const dataset = event.currentTarget.dataset || {}
    const referrerId = normalizeText(dataset.id)
    const referrerName = normalizeText(dataset.name) || "该推荐官"
    const count = Math.max(0, Number(dataset.count || 0))
    const isDemo = dataset.demo === true || dataset.demo === "true"
    if (!referrerId || !count) return
    triggerHaptic()
    wx.showModal({
      title: "取消全部合作资格？",
      content: `确认取消${referrerName}在本企业的全部推荐官资格？将同时取消 ${count} 件商品的推荐资格，历史记录和已产生收益不受影响。`,
      cancelText: "暂不取消",
      confirmText: "全部取消",
      confirmColor: "#C8161D",
      success: result => {
        if (!result.confirm) return
        if (isDemo) {
          const referrerList = (this.data.referrerList || []).filter(person => person.id !== referrerId)
          const expandedReferrerIds = Object.assign({}, this.data.expandedReferrerIds)
          delete expandedReferrerIds[referrerId]
          this.updateReferrerListAfterCancel(referrerList, expandedReferrerIds)
          wx.showToast({ title: "演示合作已取消", icon: "success" })
          return
        }
        wx.showToast({ title: "云端取消链路搭建中", icon: "none" })
      }
    })
  }
})
