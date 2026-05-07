const userStateService = require("../../shared/services/user-state-service")

const db = wx.cloud.database()

Page({
  data: {
    cards: [],
    pageReady: false
  },

  loadingPortalState: false,
  redirecting: false,

  onShow() {
    this.loadPortalState()
  },

  normalizeBool(value) {
    return value === true || value === "true" || value === 1 || value === "1"
  },

  isFounderNode() {
    const userType = wx.getStorageSync("user_type")
    const isRoot = wx.getStorageSync("is_root")
    return userType === "founder" || this.normalizeBool(isRoot)
  },

  normalizeStatus(value) {
    return String(value || "")
      .trim()
      .toLowerCase()
      .replace(/\s+/g, "_")
      .replace(/-/g, "_")
  },

  isDeletedStore(record) {
    if (!record) return false

    const merchantStatus = this.normalizeStatus(
      record.merchant_status ||
      record.status
    )

    const isDeleted =
      this.normalizeBool(record.is_deleted) ||
      this.normalizeBool(record.isDeleted)

    return isDeleted || merchantStatus === "deleted"
  },

  async checkVerifiedStatus() {
    try {
      const state = await userStateService.refreshUserState()
      return !!(state && state.verified)
    } catch (error) {
      console.error("检查实名认证状态失败：", error)
    }

    return false
  },

  getMerchantRoleLabel(type) {
    if (type === "hunter") return "寻宝猎人"
    if (type === "personal") return "流浪商人"
    if (type === "professional") return "职业商人"
    if (type === "chain") return "连锁商号"
    if (type === "entity") return "职业商人"
    if (type === "wander") return "流浪商人"
    return "宝藏商户"
  },

  normalizeCloudStore(record) {
    if (!record) return null
    if (this.isDeletedStore(record)) return null

    const applyType = record.merchant_type || record.merchant_kind || ""
    const roleLabel = this.getMerchantRoleLabel(applyType)
    const shopName = record.shop_name || ""
    const createdAt = record.created_at ? new Date(record.created_at).getTime() : 0
    const updatedAt = record.updated_at ? new Date(record.updated_at).getTime() : 0
    const merchantStatus = this.normalizeStatus(record.merchant_status || "active") || "active"

    if (!shopName && !applyType) {
      return null
    }

    return {
      storeId:
        record.merchant_id ||
        record._id ||
        `cloud_${shopName || roleLabel}_${updatedAt || createdAt || Date.now()}`,
      applyType,
      merchantKind: record.merchant_kind || "",
      roleLabel,
      logoUrl: record.logo_url || "",
      shopName:
        applyType === "hunter"
          ? `${record.nickname || wx.getStorageSync("fc_nickname") || "你"}的宝箱`
          : (shopName || roleLabel),
      industry: record.industry || "",
      city: record.city || "",
      submitTime: updatedAt || createdAt || 0,
      status: merchantStatus,
      visible: record.visible !== false && record.is_visible !== false
    }
  },

  async fetchCloudStores() {
    const fcId = wx.getStorageSync("fc_id") || ""
    if (!fcId) {
      return []
    }

    try {
      const res = await db.collection("fc_merchants").where({
        fc_id: fcId
      }).get()

      return Array.isArray(res.data) ? res.data : []
    } catch (error) {
      console.error("拉取云端角色失败：", error)
      return []
    }
  },

  sortStores(storeList) {
    const hunterList = []
    const merchantList = []

    storeList.forEach(item => {
      if (!item) return

      if ((item.applyType || item.merchantKind) === "hunter") {
        hunterList.push(item)
      } else {
        merchantList.push(item)
      }
    })

    merchantList.sort((a, b) => Number(b.submitTime || 0) - Number(a.submitTime || 0))

    return [...hunterList, ...merchantList]
  },

  buildVisibleStoreList(storeList) {
    return (storeList || []).filter(item => {
      if (!item) return false
      if (this.isDeletedStore(item)) return false
      return true
    })
  },

  async loadPortalState() {
    if (this.loadingPortalState || this.redirecting) return

    this.loadingPortalState = true

    this.setData({
      pageReady: false
    })

    try {
      const cloudStores = await this.fetchCloudStores()
      const normalizedStores = cloudStores
        .map(item => this.normalizeCloudStore(item))
        .filter(Boolean)

      const visibleStores = this.buildVisibleStoreList(normalizedStores)
      const sortedStores = this.sortStores(visibleStores)

      wx.setStorageSync("fc_merchant_store_list", sortedStores)

      if (!sortedStores.length) {
        const jumped = await this.goCreateRolePage(true)

        if (!jumped) {
          this.setData({
            cards: [],
            pageReady: true
          })
        }

        return
      }

      const cards = sortedStores.map(store => {
        const roleLabel = this.getMerchantRoleLabel(store.applyType || store.merchantKind || "")

        return {
          key: `merchant_${store.storeId}`,
          cardType: "merchant",
          storeId: store.storeId,
          title: store.shopName || roleLabel,
          desc:
            store.applyType === "hunter"
              ? "寻宝猎人 · 已开启，可进入你的宝箱"
              : `${roleLabel} · 已开启，可进入你的店`,
          active: true
        }
      })

      this.setData({
        cards,
        pageReady: true
      })
    } catch (error) {
      console.error("加载传送门状态失败：", error)
      this.setData({
        cards: [],
        pageReady: true
      })
    } finally {
      this.loadingPortalState = false
    }
  },

  goBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack({ delta: 1 })
      return
    }

    wx.switchTab({ url: "/pages/base/base" })
  },

  handleCardTap(e) {
    const key = e.currentTarget.dataset.key
    const storeId = e.currentTarget.dataset.storeid

    if (String(key).indexOf("merchant_") === 0) {
      wx.setStorageSync("fc_current_store_id", storeId || "")

      const url = storeId
        ? `/pkgBase/pages/merchant_home/merchant_home?storeId=${storeId}`
        : "/pkgBase/pages/merchant_store_list/merchant_store_list"

      wx.redirectTo({
        url,
        fail: () => {
          wx.navigateTo({ url })
        }
      })
      return
    }

    wx.showToast({
      title: "这条路还在搭",
      icon: "none"
    })
  },

  showVerifyGuideModal() {
    wx.showModal({
      title: "还差一步",
      content: "创建新角色前，需要先到“认证与安全”里完成实名认证。实名认证后，你的信任会跟随你本人，不会因为新开角色而重置。",
      confirmText: "去认证",
      cancelText: "稍后",
      success: (res) => {
        if (res.confirm) {
          wx.navigateTo({
            url: "/pkg/base/verify_center/verify_center",
            fail(err) {
              console.error("跳转 verify_center 失败：", err)
              wx.showToast({
                title: "打开认证页失败",
                icon: "none"
              })
            }
          })
        }
      },
      fail(err) {
        console.error("showModal 调用失败：", err)
      }
    })
  },

  jumpToCreateRole(useRedirect = false) {
    return new Promise(resolve => {
      const jump = useRedirect ? wx.redirectTo : wx.navigateTo

      this.redirecting = true

      jump({
        url: "/pkgBase/pages/merchant_store_list/merchant_store_list",
        success: () => {
          resolve(true)
        },
        fail: (err) => {
          console.error("跳转 merchant_store_list 失败：", err)
          this.redirecting = false
          wx.showToast({
            title: "打开申请页失败",
            icon: "none"
          })
          resolve(false)
        }
      })
    })
  },

  async goCreateRolePage(useRedirect = false) {
    const verified = await this.checkVerifiedStatus()

    if (!verified) {
      this.setData({
        pageReady: true
      })
      this.showVerifyGuideModal()
      return false
    }

    return this.jumpToCreateRole(useRedirect)
  },

  async handleCreateRole() {
    await this.goCreateRolePage(false)
  }
})
