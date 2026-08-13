const goodsCloudService = require("../../services/goods-cloud-service")
const merchantCloudService = require("../../services/merchant-cloud-service")
const reviewConfig = require("../../config/goods-review-status")
const lifecycleConfig = require("../../config/goods-lifecycle-status")
const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")

function getPrivateIdentity() {
  const fcId = String(wx.getStorageSync("fc_id") || "").trim()
  const forceVisitorMode = userStateService.isForceVisitorMode()
  const activeSubject = activeSubjectService.readActiveSubject()
  const isPartnerSubject = activeSubjectService.isEntitySubject(activeSubject) ||
    activeSubjectService.isStoreSubject(activeSubject)
  return { fcId, forceVisitorMode, canUseFcIdentity: (!!fcId || isPartnerSubject) && !forceVisitorMode }
}

Page({
  data: {
    tabs: [
      { key: "onshelf", label: "在售" },
      { key: "goods_list", label: "未上架" },
      { key: "reviewing", label: "审核中" },
      { key: "draft", label: "草稿" }
    ],
    activeTab: "onshelf",
    searchKeyword: "",
    allGoodsList: [],
    allSearchGoodsList: [],
    goodsList: [],
    totalCount: 0,
    onshelfCount: 0,
    goodsListCount: 0,
    reviewingCount: 0,
    draftCount: 0,
    deletedCount: 0,
    morePanelVisible: false,
    activeGoodsId: "",
    deleteDialogVisible: false,
    pendingDeleteGoodsId: "",
    selectMode: false,
    selectedGoodsIds: []
  },

  async onLoad(options) {
    const selectMode = String(options && options.selectMode || "") === "decoration"
    const selectedGoodsIds = String(options && options.selected || "")
      .split(",")
      .map(item => String(item || "").trim())
      .filter(Boolean)
    this.setData({
      selectMode,
      selectedGoodsIds,
      activeTab: selectMode ? "onshelf" : this.data.activeTab
    })
    if (!(await this.ensureMerchantAccess())) return
    await this.loadGoodsList()
  },

  async onShow() {
    if (!(await this.ensureMerchantAccess({ silent: true }))) return
    await this.loadGoodsList()
  },

  showIdentityGuide(identity) {
    if (this.guardModalVisible) return
    this.guardModalVisible = true
    wx.showModal({
      title: "更多功能请先登录",
      content: "",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去登录",
      success: res => {
        if (res.confirm) {
          if (identity.forceVisitorMode && identity.fcId) userStateService.clearForceVisitorMode()
          wx.navigateTo({
            url: identity.forceVisitorMode && identity.fcId
              ? "/pages/register/register" : "/pages/register/register"
          })
          return
        }
        wx.navigateBack()
      },
      complete: () => {
        this.guardModalVisible = false
      }
    })
  },

  showMerchantRequiredGuide() {
    if (this.guardModalVisible) return
    this.guardModalVisible = true
    wx.showModal({
      title: "需要商户身份",
      content: "开通商户身份后，才能管理商品。",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去开通",
      success: res => {
        if (res.confirm) {
          wx.navigateTo({ url: "/pkgBase/pages/merchant_store_create/merchant_store_create" })
          return
        }
        wx.navigateBack()
      },
      complete: () => {
        this.guardModalVisible = false
      }
    })
  },

  showMerchantQualificationGuide() {
    if (this.qualificationModalVisible) return
    this.qualificationModalVisible = true
    wx.showModal({
      title: "请先完成主体认证",
      content: merchantCloudService.QUALIFICATION_REQUIRED_MESSAGE,
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去主体认证",
      success: res => {
        if (!res.confirm) return
        wx.navigateTo({
          url: "/pkgBase/pages/merchant_apply_form/merchant_apply_form"
        })
      },
      complete: () => {
        this.qualificationModalVisible = false
      }
    })
  },

  async ensureMerchantAccess(options = {}) {
    const identity = getPrivateIdentity()
    if (!identity.canUseFcIdentity) {
      this.setData({
        allGoodsList: [],
        allSearchGoodsList: [],
        goodsList: [],
        totalCount: 0,
        onshelfCount: 0,
        goodsListCount: 0,
        reviewingCount: 0,
        draftCount: 0,
        deletedCount: 0
      })
      if (!options.silent) this.showIdentityGuide(identity)
      return false
    }

    const profile = await merchantCloudService.getMerchantProfile()
    if (!profile) {
      this.setData({
        allGoodsList: [],
        allSearchGoodsList: [],
        goodsList: [],
        totalCount: 0,
        onshelfCount: 0,
        goodsListCount: 0,
        reviewingCount: 0,
        draftCount: 0,
        deletedCount: 0
      })
      if (!options.silent) this.showMerchantRequiredGuide()
      return false
    }

    return true
  },

  normalizeCover(item) {
    const imageUrls = Array.isArray(item.imageUrls) ? item.imageUrls : []
    return item.coverUrl || item.coverText || imageUrls[0] || ""
  },

  formatDate(value) {
    const text = String(value || "").trim()
    if (!text) return "今天"
    return text.slice(0, 10).replace(/-/g, "/")
  },

  getManageBucket(item) {
    if (item.isDeleted || item.status === "deleted" || item.lifecycleStatus === "deleted") return "deleted"
    if (item.reviewStatus === "draft") return "draft"
    if (item.reviewStatus === "pending" || item.reviewStatus === "rejected") return "reviewing"
    if (item.status === "onshelf") return "onshelf"
    return "goods_list"
  },

  buildGoodsView(item) {
    const reviewMeta = reviewConfig.getReviewStatusMeta(item.reviewStatus)
    const statusLabel = lifecycleConfig.getGoodsStatusLabel(item.status)
    const bucket = this.getManageBucket(item)
    const isOnshelf = bucket === "onshelf"
    const isPendingReview = item.reviewStatus === "pending"
    const isReviewFailed = item.reviewStatus === "rejected"
    const isGoodsList = bucket === "goods_list"
    const isDraft = bucket === "draft"
    const isDeleted = bucket === "deleted"

    return Object.assign({}, item, {
      manageBucket: bucket,
      isOnshelf,
      isPendingReview,
      isReviewFailed,
      isGoodsList,
      isDraft,
      isDeleted,
      canPreview: isOnshelf,
      canShowMore: isOnshelf,
      canDelete: isDraft || isGoodsList || isReviewFailed,
      canEdit: !isPendingReview,
      onshelfActionText: isGoodsList ? "再次上架" : "上架",
      cover: this.normalizeCover(item),
      selectedForDecoration: this.data.selectedGoodsIds.indexOf(item.id) !== -1,
      reviewStatusLabel: reviewMeta.label,
      reviewStatusDesc: reviewMeta.desc,
      statusLabel,
      addDateText: this.formatDate(item.createdAt || item.updatedAt),
      deliveryText: item.deliveryType === "express"
        ? "快递发货"
        : (item.deliveryType === "local" ? "同城配送" : "到店自提")
    })
  },

  async loadGoodsList() {
    const [sourceList, deletedSourceList] = await Promise.all([
      goodsCloudService.getGoodsList(),
      goodsCloudService.getDeletedGoodsList()
    ])
    const allGoodsList = sourceList
      .map(item => this.buildGoodsView(item))
      .filter(item => item.manageBucket !== "deleted")
    const deletedGoodsList = deletedSourceList.map(item => this.buildGoodsView(item))
    const searchGoodsMap = new Map()
    allGoodsList.concat(deletedGoodsList).forEach(item => {
      const key = String(item.id || item._id || item.goodsId || item.goods_id || "")
      if (!key || !searchGoodsMap.has(key)) searchGoodsMap.set(key || `deleted_${searchGoodsMap.size}`, item)
    })
    const allSearchGoodsList = Array.from(searchGoodsMap.values())

    this.setData({
      allGoodsList,
      allSearchGoodsList,
      totalCount: allGoodsList.length,
      onshelfCount: allGoodsList.filter(item => item.manageBucket === "onshelf").length,
      goodsListCount: allGoodsList.filter(item => item.manageBucket === "goods_list").length,
      reviewingCount: allGoodsList.filter(item => item.manageBucket === "reviewing").length,
      draftCount: allGoodsList.filter(item => item.manageBucket === "draft").length,
      deletedCount: deletedGoodsList.length
    }, () => {
      this.refreshVisibleList()
    })
  },

  refreshVisibleList() {
    const activeTab = this.data.activeTab
    const keyword = String(this.data.searchKeyword || "").trim().toLowerCase()
    const goodsList = keyword
      ? (this.data.allSearchGoodsList || []).filter(item => this.getGoodsSearchText(item).includes(keyword))
      : (activeTab === "deleted" ? this.data.allSearchGoodsList : this.data.allGoodsList || [])
        .filter(item => item.manageBucket === activeTab)
    this.setData({ goodsList })
  },

  getGoodsSearchText(item) {
    const skuList = Array.isArray(item && item.skuList)
      ? item.skuList
      : (Array.isArray(item && item.sku_list) ? item.sku_list : [])
    const skuText = skuList.map(sku => [
      sku && sku.name,
      sku && sku.label,
      sku && sku.spec,
      sku && sku.specName,
      sku && sku.spec_name,
      sku && sku.specNote,
      sku && sku.spec_note,
      sku && sku.skuId,
      sku && sku.sku_id
    ].filter(Boolean).join(" ")).join(" ")

    return [
      item && item.name,
      item && item.title,
      item && item.id,
      item && item._id,
      item && item.goodsId,
      item && item.goods_id,
      item && item.productId,
      item && item.product_id,
      item && item.specText,
      item && item.spec_text,
      skuText
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase()
  },

  handleSearchInput(e) {
    const searchKeyword = String(e && e.detail && e.detail.value || "")
    this.setData({ searchKeyword }, () => {
      this.refreshVisibleList()
    })
  },

  handleSearchConfirm(e) {
    const searchKeyword = String(e && e.detail && e.detail.value || this.data.searchKeyword || "")
    this.setData({ searchKeyword }, () => {
      this.refreshVisibleList()
    })
  },

  handleSearchClear() {
    this.setData({ searchKeyword: "" }, () => {
      this.refreshVisibleList()
    })
  },

  handleTabTap(e) {
    const key = e.currentTarget.dataset.key || "onshelf"
    this.setData({ activeTab: key }, () => {
      this.refreshVisibleList()
    })
  },

  async handleEditTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = e.currentTarget.dataset.id || ""
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_publish/merchant_goods_publish?id=${goodsId}&mode=edit`
    })
  },

  handlePreviewTap(e) {
    const goodsId = e.currentTarget.dataset.id || ""
    if (this.data.selectMode) {
      this.handleSelectGoodsTap(e)
      return
    }
    const goods = this.data.allGoodsList.find(item => item.id === goodsId)
      || this.data.allSearchGoodsList.find(item => item.id === goodsId)
    if (goods && goods.isDeleted) {
      wx.navigateTo({
        url: "/pkgBase/pages/merchant_goods_history/merchant_goods_history"
      })
      return
    }
    if (!goods || !goods.canPreview) return
    wx.navigateTo({
      url: `/pkgTreasure/pages/product/product?id=${goodsId}`
    })
  },

  handleSelectGoodsTap(e) {
    const goodsId = e.currentTarget.dataset.id || ""
    const goods = this.data.allGoodsList.find(item => item.id === goodsId)
    if (!goods || goods.manageBucket !== "onshelf") return

    const channel = this.getOpenerEventChannel && this.getOpenerEventChannel()
    if (channel && channel.emit) {
      channel.emit("goodsSelectedForDecoration", {
        goods
      })
    }

    const selectedGoodsIds = this.data.selectedGoodsIds.indexOf(goodsId) === -1
      ? this.data.selectedGoodsIds.concat(goodsId)
      : this.data.selectedGoodsIds
    this.setData({ selectedGoodsIds }, () => {
      const allGoodsList = this.data.allGoodsList.map(item => Object.assign({}, item, {
        selectedForDecoration: selectedGoodsIds.indexOf(item.id) !== -1
      }))
      this.setData({ allGoodsList }, () => this.refreshVisibleList())
    })
    wx.showToast({
      title: "已加入模块",
      icon: "success"
    })
  },

  async handleMoreTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = e.currentTarget.dataset.id || ""
    const goods = this.data.allGoodsList.find(item => item.id === goodsId)
    if (!goods || !goods.canShowMore) return
    this.setData({
      activeGoodsId: goodsId,
      morePanelVisible: true
    })
  },

  closeMorePanel() {
    this.setData({
      activeGoodsId: "",
      morePanelVisible: false
    })
  },

  stopMorePanelTap() {},

  handlePromotionTap() {
    wx.showToast({ title: "推广活动待接入", icon: "none" })
    this.closeMorePanel()
  },

  handlePinTap() {
    wx.showToast({ title: "置顶排序待接入", icon: "none" })
    this.closeMorePanel()
  },

  showOnshelfFailedGuide(reason, goodsId) {
    wx.showModal({
      title: "暂不能上架",
      content: reason || "商品暂不能上架，请先完成上架前检查。",
      showCancel: true,
      cancelText: "先返回",
      confirmText: "去检查",
      success: res => {
        if (!res.confirm || !goodsId) return
        wx.navigateTo({
          url: `/pkgBase/pages/merchant_goods_onshelf_check/merchant_goods_onshelf_check?id=${goodsId}`
        })
      }
    })
  },

  async handleOnshelfTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = e.currentTarget.dataset.id || ""
    if (!goodsId) {
      wx.showToast({ title: "缺少商品ID", icon: "none" })
      return
    }

    const goods = this.data.allGoodsList.find(item => item.id === goodsId)
    if (goods && goods.isDeleted) {
      wx.showToast({ title: "历史商品不能再次上架", icon: "none" })
      return
    }

    wx.showLoading({ title: "上架中..." })
    let result = null
    try {
      result = await goodsCloudService.relistGoods(goodsId)
    } catch (error) {
      wx.hideLoading()
      console.error("再次上架失败：", error)
      wx.showModal({
        title: "上架失败",
        content: String((error && (error.message || error.errMsg)) || "商品上架失败，请稍后重试。"),
        showCancel: false,
        confirmText: "我知道了"
      })
      return
    }
    wx.hideLoading()

    if (!result || !result.ok) {
      if (result && result.code === goodsCloudService.QUALIFICATION_REQUIRED_CODE) {
        this.showMerchantQualificationGuide()
        return
      }
      this.showOnshelfFailedGuide(result && result.reason, goodsId)
      return
    }

    await this.loadGoodsList()
    wx.showToast({ title: "已上架", icon: "none" })
  },

  async handleReviewStatusTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = e.currentTarget.dataset.id || ""
    wx.navigateTo({
      url: `/pkgBase/pages/merchant_goods_onshelf_check/merchant_goods_onshelf_check?id=${goodsId}`
    })
  },

  async handleOffShelfTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = e.currentTarget.dataset.id || ""

    wx.showModal({
      title: "确认下架",
      content: "下架后商品会进入未上架，不会删除。",
      confirmText: "下架",
      cancelText: "取消",
      success: async res => {
        if (!res.confirm) return

        await goodsCloudService.offShelfGoods(goodsId)
        await this.loadGoodsList()
        wx.showToast({ title: "已下架", icon: "none" })
      }
    })
  },

  async handleMoveToGoodsListTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = e.currentTarget.dataset.id || ""
    await goodsCloudService.moveToGoodsList(goodsId)
    await this.loadGoodsList()
    wx.showToast({ title: "已移到未上架", icon: "none" })
  },

  async handleDeleteTap(e) {
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = e.currentTarget.dataset.id || ""
    const goods = this.data.allGoodsList.find(item => item.id === goodsId)
    if (!goods || !goods.canDelete) return

    this.setData({
      pendingDeleteGoodsId: goodsId,
      deleteDialogVisible: true
    })
  },

  closeDeleteDialog() {
    this.setData({
      pendingDeleteGoodsId: "",
      deleteDialogVisible: false
    })
  },

  async confirmDeleteGoods() {
    if (!(await this.ensureMerchantAccess())) return
    const goodsId = this.data.pendingDeleteGoodsId
    if (!goodsId) return

    const result = await goodsCloudService.softDeleteGoods(goodsId)
    if (!result || !result.ok) {
      wx.showToast({ title: "删除失败，请重试", icon: "none" })
      return
    }

    this.closeDeleteDialog()
    await this.loadGoodsList()
    wx.showToast({ title: "已归入历史", icon: "none" })
  },

  async handlePublishTap() {
    if (!(await this.ensureMerchantAccess())) return
    wx.navigateTo({
      url: "/pkgBase/pages/merchant_goods_publish/merchant_goods_publish"
    })
  },

  handleBackHome() {
    if (this.data.selectMode) {
      wx.navigateBack()
      return
    }
    wx.navigateTo({
      url: "/pkg/base/hunter_center/hunter_center?scene=self"
    })
  }
})
