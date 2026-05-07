const db = wx.cloud.database()
const GOODS_COLLECTION = "fc_goods"

Page({
  data: {
    id: "",
    product: null,
    loading: false
  },

  onLoad(options) {
    const id = String((options && options.id) || "").trim()
    this.setData({ id })
    this.loadProduct(id)
  },

  onShow() {
    if (this.data.id) {
      this.loadProduct(this.data.id)
    }
  },

  getSafeGoodsId(item) {
    return String(
      (item && (
        item.id ||
        item.goods_id ||
        item.product_id ||
        item._id
      )) || ""
    ).trim()
  },

  getSafeStoreId(item) {
    return String(
      (item && (
        item.store_id ||
        item.storeId ||
        item.merchant_id ||
        item.merchantId
      )) || ""
    ).trim()
  },

  normalizeNumber(value, fallback = 0) {
    const num = Number(value)
    return Number.isFinite(num) ? num : fallback
  },

  normalizeText(value) {
    return String(value || "").trim()
  },

  isCloudFileId(value) {
    return /^cloud:\/\//.test(this.normalizeText(value))
  },

  isHttpUrl(value) {
    return /^https?:\/\//i.test(this.normalizeText(value))
  },

  isLocalTempPath(value) {
    const text = this.normalizeText(value)
    if (!text) return false
    return text.startsWith("wxfile://") || text.includes("/__tmp__/") || text.includes("127.0.0.1")
  },

  isSignedTempUrl(value) {
    const text = this.normalizeText(value).toLowerCase()
    if (!text) return false
    return this.isHttpUrl(text) && (text.includes("sign=") || text.includes("tcb.qcloud.la/"))
  },

  getSafeStoredImage(value) {
    const text = this.normalizeText(value)
    if (!text) return ""

    if (this.isCloudFileId(text)) {
      return text
    }

    if (this.isLocalTempPath(text)) {
      return ""
    }

    if (this.isSignedTempUrl(text)) {
      return ""
    }

    if (this.isHttpUrl(text)) {
      return text
    }

    return ""
  },

  pickSafeGoodsImage(...values) {
    for (let i = 0; i < values.length; i += 1) {
      const safe = this.getSafeStoredImage(values[i])
      if (safe) return safe
    }

    return "https://dummyimage.com/800x600/58cc02/ffffff&text=FROG"
  },

  getSafeOrderSnapshotImage(product) {
    if (!product) return ""

    return this.getSafeStoredImage(
      product.goodsImages?.cover ||
      product.goodsImages?.rankCover ||
      product.goodsImages?.freshCover ||
      product.goodsImages?.featuredCover ||
      product.image
    )
  },

  normalizeRewardConfig(item) {
    const rawType = this.normalizeText(
      item.hunter_reward_type ||
      item.hunterRewardType ||
      item.reward_type ||
      item.rewardType ||
      item.recommend_reward_type ||
      item.recommendRewardType ||
      item.reward_mode ||
      item.rewardMode
    ).toLowerCase()

    const rawValue = this.normalizeNumber(
      item.hunter_reward_value ||
      item.hunterRewardValue ||
      item.reward_value ||
      item.rewardValue ||
      item.recommend_reward_value ||
      item.recommendRewardValue ||
      item.hunter_reward_amount ||
      item.hunterRewardAmount ||
      item.reward_amount ||
      item.rewardAmount ||
      0
    )

    const percentValue = this.normalizeNumber(
      item.hunter_reward_percent ||
      item.hunterRewardPercent ||
      item.reward_percent ||
      item.rewardPercent ||
      item.recommend_reward_percent ||
      item.recommendRewardPercent ||
      0
    )

    let mode = "none"
    let value = 0

    if (
      rawType === "percent" ||
      rawType === "percentage" ||
      rawType === "rate" ||
      rawType === "ratio"
    ) {
      mode = "percent"
      value = percentValue > 0 ? percentValue : rawValue
    } else if (
      rawType === "fixed" ||
      rawType === "amount" ||
      rawType === "cash"
    ) {
      mode = "fixed"
      value = rawValue
    } else if (percentValue > 0) {
      mode = "percent"
      value = percentValue
    } else if (rawValue > 0) {
      mode = "fixed"
      value = rawValue
    }

    return {
      mode,
      value: this.normalizeNumber(value, 0)
    }
  },

  async fetchCloudProductById(goodsId) {
    if (!goodsId) return null

    try {
      const byIdRes = await db.collection(GOODS_COLLECTION).where({
        id: goodsId
      }).limit(1).get()

      const byIdList = Array.isArray(byIdRes.data) ? byIdRes.data : []
      if (byIdList.length > 0) return byIdList[0]
    } catch (error) {
      console.error("按 id 读取云商品失败：", error)
    }

    try {
      const byGoodsIdRes = await db.collection(GOODS_COLLECTION).where({
        goods_id: goodsId
      }).limit(1).get()

      const byGoodsIdList = Array.isArray(byGoodsIdRes.data) ? byGoodsIdRes.data : []
      if (byGoodsIdList.length > 0) return byGoodsIdList[0]
    } catch (error) {
      console.error("按 goods_id 读取云商品失败：", error)
    }

    return null
  },

  normalizeGoodsItem(item) {
    if (!item) return null

    const id = this.getSafeGoodsId(item)
    if (!id) return null

    const image = this.pickSafeGoodsImage(
      item.goodsImages?.cover,
      item.goodsImages?.rankCover,
      item.goodsImages?.freshCover,
      item.goodsImages?.featuredCover
    )

    const stock = this.normalizeStock(item.stock)
    const orderType = this.normalizeProductOrderType(item)

    return {
      cloudId: String(item._id || item.cloudId || "").trim(),
      id,
      title: String(item.title || "未命名商品"),
      desc: String(item.intro || "这件商品还没有补充介绍。"),
      sub: String(item.specText || item.subtitle || item.sub || "默认规格"),
      price: String(item.price || "0"),
      image,
      status: String(item.status || ""),
      stock,
      hasStockLimit: this.hasStockLimit(item.stock),
      shopName: String(item.shop_name || item.shopName || "我的店铺"),
      storeId: this.getSafeStoreId(item),
      merchantId: String(item.merchant_id || item.merchantId || this.getSafeStoreId(item)).trim(),
      merchantFcId: String(
        item.merchant_fc_id ||
        item.merchantFcId ||
        item.owner_fc_id ||
        item.ownerFcId ||
        ""
      ).trim(),
      orderType,
      rewardConfig: this.normalizeRewardConfig(item),
      goodsImages: {
        cover: this.getSafeStoredImage(item.goodsImages?.cover),
        freshCover: this.getSafeStoredImage(item.goodsImages?.freshCover),
        featuredCover: this.getSafeStoredImage(item.goodsImages?.featuredCover),
        rankCover: this.getSafeStoredImage(item.goodsImages?.rankCover)
      },
      todayRecommend: this.normalizeNumber(item.todayRecommend || item.today_recommend || 0),
      totalRecommend: this.normalizeNumber(item.totalRecommend || item.total_recommend || 0),
      onshelfTime: this.normalizeNumber(item.onshelfTime || item.onshelf_time || 0),
      visibility: String(item.visibility || "public").trim(),
      persistedRecommendValue: this.normalizeNumber(item.recommend_value || item.recommendValue || 0),
      persistedTrustStatus: String(item.trust_status || item.trustStatus || "").trim(),
      persistedTrustSummary: String(item.trust_summary || item.trustSummary || "").trim(),
      persistedUniqueReviewUserCount: this.normalizeNumber(item.unique_review_user_count || item.uniqueReviewUserCount || 0),
      persistedReviewSampleStatus: String(item.review_sample_status || item.reviewSampleStatus || "").trim(),
      persistedRecommendCount: this.normalizeNumber(item.recommend_count || item.recommendCount || 0),
      persistedHoldCount: this.normalizeNumber(item.hold_count || item.holdCount || 0),
      persistedNotRecommendCount: this.normalizeNumber(item.not_recommend_count || item.notRecommendCount || 0),
      persistedBlacklistCount: this.normalizeNumber(item.blacklist_count || item.blacklistCount || 0)
    }
  },

  async loadProduct(id) {
    const safeId = String(id || "").trim()
    if (!safeId) {
      this.setData({ product: null })
      return
    }

    this.setData({
      loading: true
    })

    try {
      const rawProduct = await this.fetchCloudProductById(safeId)

      if (!rawProduct) {
        this.setData({
          product: null
        })

        wx.showToast({
          title: "商品不存在",
          icon: "none"
        })
        return
      }

      const baseProduct = this.normalizeGoodsItem(rawProduct)
      let trustData = this.buildTrustDataFromPersisted(baseProduct)

      if (!trustData) {
        trustData = await this.buildProductTrustData(baseProduct.id)
      }

      this.setData({
        product: {
          ...baseProduct,
          ...trustData
        }
      })

    } catch (error) {
      console.error("读取商品失败：", error)

      wx.showToast({
        title: "商品读取失败",
        icon: "none"
      })
    } finally {
      this.setData({
        loading: false
      })
    }
  },

  hasStockLimit(value) {
    if (value === undefined || value === null) return false
    return String(value).trim() !== ""
  },

  normalizeStock(value) {
    const num = Number(value)
    if (!Number.isFinite(num) || num < 0) return 0
    return num
  },

  normalizeProductOrderType(product) {
    const rawType = String(
      product.orderType ||
      product.order_type ||
      product.productType ||
      product.product_type ||
      product.deliveryType ||
      product.tradeType ||
      ""
    ).trim()

    if (rawType === "verify" || rawType === "coupon" || rawType === "onsite") {
      return "verify"
    }

    return "physical"
  },

  normalizePriceNumber(value) {
    if (typeof value === "number") {
      return Number(value.toFixed(2))
    }

    const text = String(value || "").replace(/[^\d.]/g, "")
    const num = Number(text)

    if (!Number.isFinite(num)) return 0
    return Number(num.toFixed(2))
  },

  buildOrderNo() {
    const now = new Date()
    const year = now.getFullYear()
    const month = `${now.getMonth() + 1}`.padStart(2, "0")
    const day = `${now.getDate()}`.padStart(2, "0")
    const hour = `${now.getHours()}`.padStart(2, "0")
    const minute = `${now.getMinutes()}`.padStart(2, "0")
    const second = `${now.getSeconds()}`.padStart(2, "0")
    const random = `${Math.floor(Math.random() * 10000)}`.padStart(4, "0")

    return `FC${year}${month}${day}${hour}${minute}${second}${random}`
  },

  buildVerifyCode(orderNo) {
    if (!orderNo) return ""
    return `FCV_${orderNo}`
  },

  async decreaseCloudStock(product) {
    if (!product || !product.id || !product.hasStockLimit) return

    const cloudProduct = await this.fetchCloudProductById(product.id)

    if (!cloudProduct || !cloudProduct._id) return

    const currentStock = this.normalizeStock(cloudProduct.stock)
    const nextStock = currentStock > 0 ? currentStock - 1 : 0

    await db.collection(GOODS_COLLECTION).doc(cloudProduct._id).update({
      data: {
        stock: String(nextStock),
        updated_at: Date.now(),
        updateTime: Date.now()
      }
    })
  },

  async fetchNicknameRecordByFcId(fcId) {
    const safeFcId = this.normalizeText(fcId)
    if (!safeFcId) return null

    try {
      const res = await db.collection("fc_nicknames")
        .where({
          fc_id: safeFcId
        })
        .limit(1)
        .get()

      const list = Array.isArray(res.data) ? res.data : []
      return list.length > 0 ? list[0] : null
    } catch (error) {
      console.error("读取昵称记录失败：", error)
      return null
    }
  },

  async fetchMerchantDocForIncome(product) {
    if (!product) return null

    const merchantFcId = this.normalizeText(product.merchantFcId)
    if (merchantFcId) {
      return {
        fc_id: merchantFcId
      }
    }

    const candidateIds = [
      this.normalizeText(product.merchantId),
      this.normalizeText(product.storeId)
    ].filter(Boolean)

    for (let i = 0; i < candidateIds.length; i += 1) {
      const candidate = candidateIds[i]

      try {
        const byMerchantIdRes = await db.collection("fc_merchants")
          .where({
            merchant_id: candidate
          })
          .limit(1)
          .get()

        const byMerchantIdList = Array.isArray(byMerchantIdRes.data) ? byMerchantIdRes.data : []
        if (byMerchantIdList.length > 0) {
          return byMerchantIdList[0]
        }
      } catch (error) {
        console.error("按 merchant_id 读取商户失败：", error)
      }

      try {
        const byStoreIdRes = await db.collection("fc_merchants")
          .where({
            store_id: candidate
          })
          .limit(1)
          .get()

        const byStoreIdList = Array.isArray(byStoreIdRes.data) ? byStoreIdRes.data : []
        if (byStoreIdList.length > 0) {
          return byStoreIdList[0]
        }
      } catch (error) {
        console.error("按 store_id 读取商户失败：", error)
      }

      try {
        const byDocIdRes = await db.collection("fc_merchants").doc(candidate).get()
        if (byDocIdRes && byDocIdRes.data) {
          return byDocIdRes.data
        }
      } catch (error) {
        console.error("按商户文档ID读取失败：", error)
      }
    }

    return null
  },

  normalizeLinkOwnerRole(user) {
    if (!user) return "none"

    const role = this.normalizeText(user.user_type).toLowerCase()
    if (role === "hunter") return "hunter"
    if (!role) return "none"
    return "user"
  },

  computeLinkOwnerIncomeSnapshot(product, orderAmount) {
    const config = product && product.rewardConfig ? product.rewardConfig : { mode: "none", value: 0 }
    const mode = this.normalizeText(config.mode).toLowerCase()
    const value = this.normalizeNumber(config.value, 0)

    let income = 0

    if (mode === "percent") {
      income = orderAmount * value / 100
    } else if (mode === "fixed") {
      income = value
    }

    if (!Number.isFinite(income) || income < 0) {
      income = 0
    }

    if (income > orderAmount) {
      income = orderAmount
    }

    return Number(income.toFixed(2))
  },

  async fetchTouchLogIdSnapshot(currentUserFcId, uplineFcId) {
    const boundFcId = this.normalizeText(currentUserFcId)
    const inviterFcId = this.normalizeText(uplineFcId)

    if (!boundFcId || !inviterFcId) return ""

    try {
      const res = await db.collection("fc_touch_logs")
        .where({
          inviter_fc_id: inviterFcId,
          bound_fc_id: boundFcId,
          bind_status: "bound"
        })
        .get()

      const list = Array.isArray(res.data) ? res.data : []
      if (!list.length) return ""

      list.sort((a, b) => {
        const aTime = this.toTimestamp(a.bind_time || a.updated_at || a.created_at)
        const bTime = this.toTimestamp(b.bind_time || b.updated_at || b.created_at)
        return bTime - aTime
      })

      return this.normalizeText(list[0] && list[0]._id)
    } catch (error) {
      console.error("读取触达记录快照失败：", error)
      return ""
    }
  },

  async buildOrderIncomeSnapshot(product, orderAmount, currentUserFcId) {
    const currentUser = await this.fetchNicknameRecordByFcId(currentUserFcId)
    const currentUplineId = this.normalizeText(
      currentUser && (
        currentUser.current_upline_id ||
        currentUser.currentUplineId
      )
    )
    const currentBindStatus = this.normalizeText(
      currentUser && (
        currentUser.bind_status ||
        currentUser.bindStatus
      )
    ).toLowerCase()

    let linkOwnerUser = null
    let linkOwnerFcIdSnapshot = ""
    let linkOwnerRoleSnapshot = "none"
    let linkOwnerIncomeSnapshot = 0

    if (currentUplineId && currentBindStatus === "bound") {
      linkOwnerFcIdSnapshot = currentUplineId
      linkOwnerUser = await this.fetchNicknameRecordByFcId(currentUplineId)
      linkOwnerRoleSnapshot = this.normalizeLinkOwnerRole(linkOwnerUser)
      linkOwnerIncomeSnapshot = this.computeLinkOwnerIncomeSnapshot(product, orderAmount)
    }

    const merchantDoc = await this.fetchMerchantDocForIncome(product)
    const merchantFcIdSnapshot = this.normalizeText(
      merchantDoc && (
        merchantDoc.fc_id ||
        merchantDoc.merchant_fc_id ||
        merchantDoc.merchantFcId
      )
    )

    const merchantIncomeSnapshot = Number(Math.max(0, orderAmount - linkOwnerIncomeSnapshot).toFixed(2))
    const incomeTotalSnapshot = Number((linkOwnerIncomeSnapshot + merchantIncomeSnapshot).toFixed(2))
    const touchLogIdSnapshot = await this.fetchTouchLogIdSnapshot(currentUserFcId, linkOwnerFcIdSnapshot)

    return {
      link_owner_fc_id_snapshot: linkOwnerFcIdSnapshot,
      link_owner_role_snapshot: linkOwnerRoleSnapshot,
      link_owner_income_snapshot: linkOwnerIncomeSnapshot,
      merchant_fc_id_snapshot: merchantFcIdSnapshot,
      merchant_income_snapshot: merchantIncomeSnapshot,
      income_total_snapshot: incomeTotalSnapshot,
      touch_log_id_snapshot: touchLogIdSnapshot,
      income_status: "pending",
      income_arrived_at: null,
      income_invalid_at: null,
      income_invalid_reason: ""
    }
  },

  goBack() {
    const pages = getCurrentPages()

    if (pages.length > 1) {
      wx.navigateBack({
        delta: 1
      })
      return
    }

    wx.switchTab({
      url: "/pages/treasure/treasure"
    })
  },

  buildEmptyTrustData(summaryText) {
    const tone = this.getTrustTone("normal_trust")

    return {
      recommendValue: 60,
      recommendValueText: "60",
      recommendRateText: "推荐率积累中",
      trustStatus: "normal_trust",
      trustStatusLabel: "评价积累中",
      trustSummary: summaryText || "这件宝物还在等第一批真实买家留下判断。",
      uniqueReviewUserCount: 0,
      reviewSampleStatus: "insufficient",
      sampleTip: "目前还没有形成可参考的真实样本",
      summaryBadges: ["等待第一批真实判断"],
      recentReviews: [],
      trustToneBg: tone.bg,
      trustToneText: tone.text
    }
  },

  getTrustTone(status) {
    const map = {
      high_trust: { bg: "#E9F8DD", text: "#4E9A06" },
      normal_trust: { bg: "#EEF4FF", text: "#4169E1" },
      mixed_feedback: { bg: "#FFF6E5", text: "#C47A00" },
      caution: { bg: "#FDECEE", text: "#C7424E" }
    }

    return map[status] || map.normal_trust
  },

  getTrustStatusLabel(status) {
    const map = {
      high_trust: "高信任",
      normal_trust: "正常信任",
      mixed_feedback: "反馈分化",
      caution: "谨慎观察"
    }

    return map[status] || "评价积累中"
  },

  buildReviewSampleStatus(uniqueCount) {
    if (uniqueCount >= 20) return "mature"
    if (uniqueCount >= 5) return "basic"
    return "insufficient"
  },

  buildSampleTip(sampleStatus, uniqueCount) {
    if (sampleStatus === "mature") {
      return `已有 ${uniqueCount} 位真实买家留下判断，样本更稳定了`
    }

    if (sampleStatus === "basic") {
      return `已有第一批真实判断，当前共 ${uniqueCount} 位买家参与`
    }

    return "评价还在积累中，先别急着把它神化"
  },

  buildTrustDataFromPersisted(product) {
    if (!product) return null

    const uniqueCount = Number(product.persistedUniqueReviewUserCount || 0)
    const trustStatus = String(product.persistedTrustStatus || "").trim()
    const trustSummary = String(product.persistedTrustSummary || "").trim()
    const reviewSampleStatus = String(product.persistedReviewSampleStatus || "").trim()
    const recommendValue = Number(product.persistedRecommendValue || 0)

    if (!trustStatus || !trustSummary || !reviewSampleStatus || recommendValue <= 0) {
      return null
    }

    const recommendCount = Number(product.persistedRecommendCount || 0)
    const holdCount = Number(product.persistedHoldCount || 0)
    const notRecommendCount = Number(product.persistedNotRecommendCount || 0)
    const blacklistCount = Number(product.persistedBlacklistCount || 0)
    const recommendDenominator = recommendCount + notRecommendCount + blacklistCount
    const recommendRateText = recommendDenominator > 0
      ? `${Math.round((recommendCount / recommendDenominator) * 100)}% 愿意推荐`
      : "推荐率积累中"

    const tone = this.getTrustTone(trustStatus)

    return {
      recommendValue,
      recommendValueText: String(recommendValue),
      recommendRateText,
      trustStatus,
      trustStatusLabel: this.getTrustStatusLabel(trustStatus),
      trustSummary,
      uniqueReviewUserCount: uniqueCount,
      reviewSampleStatus,
      sampleTip: this.buildSampleTip(reviewSampleStatus, uniqueCount),
      summaryBadges: this.buildSummaryBadges({
        recommendValue,
        recommendRateText,
        uniqueCount,
        recommendCount,
        holdCount,
        notRecommendCount,
        blacklistCount
      }),
      recentReviews: [],
      trustToneBg: tone.bg,
      trustToneText: tone.text
    }
  },

  async fetchReviewedOrdersByProductId(productId) {
    if (!productId) return []

    const res = await db.collection("orders").where({
      product_id: productId
    }).limit(200).get()

    const list = Array.isArray(res.data) ? res.data : []
    return list.filter(item => this.isReviewDone(item))
  },

  isReviewDone(order) {
    const reviewStatus = String((order && order.review_status) || "").trim()
    return reviewStatus === "done" || reviewStatus === "reviewed"
  },

  getUserKey(order) {
    return String(
      order.user_fc_id ||
      order.userFcId ||
      order.user_nickname ||
      order.userNickname ||
      ""
    ).trim()
  },

  getReviewTimestamp(order) {
    return this.toTimestamp(
      order.review_updated_at ||
      order.review_submitted_at ||
      order.updated_at ||
      order.created_at
    )
  },

  getLevelScore(level) {
    const map = {
      recommend: 100,
      hold: 60,
      not_recommend: 35,
      blacklist: 10
    }

    return map[level] || 60
  },

  getLevelLabel(level) {
    const map = {
      recommend: "值得推荐",
      hold: "先放一放",
      not_recommend: "暂不推荐",
      blacklist: "直接拉黑"
    }

    return map[level] || "先放一放"
  },

  resolveTrustStatus(payload) {
    const {
      uniqueCount,
      recommendValue,
      recommendCount,
      holdCount,
      notRecommendCount,
      blacklistCount
    } = payload

    if (uniqueCount === 0) return "normal_trust"

    const negativeCount = notRecommendCount + blacklistCount
    const negativeRate = uniqueCount > 0 ? negativeCount / uniqueCount : 0

    if (blacklistCount >= 2 || recommendValue < 45 || negativeRate >= 0.5) {
      return "caution"
    }

    if (recommendValue >= 80 && negativeRate < 0.2 && blacklistCount === 0) {
      return "high_trust"
    }

    if (negativeRate >= 0.3 || (recommendCount > 0 && holdCount > 0 && negativeCount > 0)) {
      return "mixed_feedback"
    }

    return "normal_trust"
  },

  buildTrustSummary(payload) {
    const {
      uniqueCount,
      sampleStatus,
      trustStatus,
      recommendCount,
      holdCount,
      notRecommendCount,
      blacklistCount
    } = payload

    if (uniqueCount === 0) {
      return "这件宝物还在等第一批真实买家留下判断。"
    }

    if (sampleStatus === "insufficient") {
      if (recommendCount > 0 && notRecommendCount === 0 && blacklistCount === 0) {
        return "刚有第一批买家愿意推荐，还在继续积累样本。"
      }

      if (blacklistCount > 0 || notRecommendCount > 0) {
        return "已经出现第一批谨慎反馈，下单前建议先判断。"
      }

      return "目前已有少量真实判断，平台还在继续观察。"
    }

    if (trustStatus === "high_trust") {
      return "多数买家当前愿意推荐，这件宝物的信任感已经立起来了。"
    }

    if (trustStatus === "caution") {
      return "近期负向反馈偏多，下单前建议先仔细判断。"
    }

    if (trustStatus === "mixed_feedback") {
      return "评价正在分化，有人愿意推荐，也有人选择保留。"
    }

    if (holdCount > 0 && recommendCount > 0) {
      return "整体反馈还不错，但也有人选择先放一放。"
    }

    return "整体反馈比较平稳，可以先看看再决定。"
  },

  buildSummaryBadges(payload) {
    const {
      recommendValue,
      recommendRateText,
      uniqueCount,
      recommendCount,
      holdCount,
      notRecommendCount,
      blacklistCount
    } = payload

    const badges = [
      `推荐值 ${recommendValue}`,
      `已有 ${uniqueCount} 位真实判断`,
      recommendRateText
    ]

    if (recommendCount > 0) badges.push(`${recommendCount} 人愿意推荐`)
    if (holdCount > 0) badges.push(`${holdCount} 人先放一放`)

    const negativeCount = notRecommendCount + blacklistCount
    if (negativeCount > 0) badges.push(`${negativeCount} 人保留或拉黑`)

    return badges.slice(0, 5)
  },

  buildRecentReviewText(order) {
    const level = String(order.review_level || "").trim()
    const rawComment = String(order.review_comment || "").trim()

    if (rawComment) return rawComment

    const map = {
      recommend: "这位买家当前愿意把它推荐给别人。",
      hold: "这位买家选择先放一放，再继续观察。",
      not_recommend: "这位买家当前给出了保留意见。",
      blacklist: "这位买家给出了更强的谨慎提醒。"
    }

    return map[level] || "这位买家留下了一条当前判断。"
  },

  formatRecentTimeText(order) {
    const diff = Date.now() - this.getReviewTimestamp(order)

    if (diff < 60 * 60 * 1000) return "刚刚"
    if (diff < 24 * 60 * 60 * 1000) return "今天"
    if (diff < 7 * 24 * 60 * 60 * 1000) return "近 7 天"
    return "更早"
  },

  buildRecentReviews(orders) {
    return (orders || []).slice(0, 3).map(item => ({
      id: String(item._id || item.order_no || Math.random()),
      levelLabel: this.getLevelLabel(String(item.review_level || "").trim()),
      comment: this.buildRecentReviewText(item),
      timeText: this.formatRecentTimeText(item)
    }))
  },

  async buildProductTrustData(productId) {
    const reviewedOrders = await this.fetchReviewedOrdersByProductId(productId)

    if (!reviewedOrders.length) {
      return this.buildEmptyTrustData()
    }

    const latestMap = {}

    reviewedOrders.forEach(item => {
      const userKey = this.getUserKey(item)
      if (!userKey) return

      const prev = latestMap[userKey]
      if (!prev || this.getReviewTimestamp(item) > this.getReviewTimestamp(prev)) {
        latestMap[userKey] = item
      }
    })

    const effectiveOrders = Object.values(latestMap).sort((a, b) => {
      return this.getReviewTimestamp(b) - this.getReviewTimestamp(a)
    })

    const uniqueCount = effectiveOrders.length
    if (!uniqueCount) {
      return this.buildEmptyTrustData()
    }

    let scoreTotal = 0
    let recommendCount = 0
    let holdCount = 0
    let notRecommendCount = 0
    let blacklistCount = 0

    effectiveOrders.forEach(item => {
      const level = String(item.review_level || "").trim()

      scoreTotal += this.getLevelScore(level)

      if (level === "recommend") recommendCount += 1
      else if (level === "hold") holdCount += 1
      else if (level === "not_recommend") notRecommendCount += 1
      else if (level === "blacklist") blacklistCount += 1
    })

    const baseAvg = scoreTotal / uniqueCount
    const sampleFactor = Math.min(1, uniqueCount / 5)
    const recommendValue = Math.round((baseAvg * sampleFactor + 60 * (1 - sampleFactor)) * 10) / 10

    const recommendDenominator = recommendCount + notRecommendCount + blacklistCount
    const recommendRate = recommendDenominator > 0
      ? Math.round((recommendCount / recommendDenominator) * 100)
      : 0

    const sampleStatus = this.buildReviewSampleStatus(uniqueCount)
    const trustStatus = this.resolveTrustStatus({
      uniqueCount,
      recommendValue,
      recommendCount,
      holdCount,
      notRecommendCount,
      blacklistCount
    })

    const trustSummary = this.buildTrustSummary({
      uniqueCount,
      sampleStatus,
      trustStatus,
      recommendCount,
      holdCount,
      notRecommendCount,
      blacklistCount
    })

    const tone = this.getTrustTone(trustStatus)
    const recommendRateText = recommendDenominator > 0
      ? `${recommendRate}% 愿意推荐`
      : "推荐率积累中"

    return {
      recommendValue,
      recommendValueText: String(recommendValue),
      recommendRateText,
      trustStatus,
      trustStatusLabel: this.getTrustStatusLabel(trustStatus),
      trustSummary,
      uniqueReviewUserCount: uniqueCount,
      reviewSampleStatus: sampleStatus,
      sampleTip: this.buildSampleTip(sampleStatus, uniqueCount),
      summaryBadges: this.buildSummaryBadges({
        recommendValue,
        recommendRateText,
        uniqueCount,
        recommendCount,
        holdCount,
        notRecommendCount,
        blacklistCount
      }),
      recentReviews: this.buildRecentReviews(effectiveOrders),
      trustToneBg: tone.bg,
      trustToneText: tone.text
    }
  },

  async buyProduct() {
    if (this.data.loading) return

    const product = this.data.product

    if (!product) {
      wx.showToast({
        title: "商品不存在",
        icon: "none"
      })
      return
    }

    if (product.status !== "onshelf") {
      wx.showToast({
        title: "这件商品暂未上架",
        icon: "none"
      })
      return
    }

    if (product.hasStockLimit && product.stock <= 0) {
      wx.showToast({
        title: "库存不足",
        icon: "none"
      })
      return
    }

    const fcId = wx.getStorageSync("fc_id") || ""
    const nickname = wx.getStorageSync("fc_nickname") || ""

    if (!fcId) {
      wx.showToast({
        title: "请先进入系统",
        icon: "none"
      })
      return
    }

    const orderNo = this.buildOrderNo()
    const orderType = String(product.orderType || "physical")
    const verifyCode = orderType === "verify" ? this.buildVerifyCode(orderNo) : ""
    const now = new Date()
    const orderAmount = this.normalizePriceNumber(product.price)
    const incomeSnapshot = await this.buildOrderIncomeSnapshot(product, orderAmount, fcId)
    const safeOrderImage = this.getSafeOrderSnapshotImage(product)

    const orderData = {
      order_no: orderNo,
      user_fc_id: fcId,
      user_nickname: nickname,
      store_id: product.storeId || "",
      merchant_id: product.merchantId || product.storeId || "",
      shop_name: product.shopName || "我的店铺",
      product_id: product.id || "",
      product_title: product.title || "未命名商品",
      product_subtitle: product.sub || "默认规格",
      product_image: safeOrderImage,
      product_intro: product.desc || "",
      order_amount: orderAmount,
      quantity: 1,
      currency: "CNY",
      order_type: orderType,
      order_status: orderType === "verify" ? "to_verify" : "to_ship",
      shipping_status: orderType === "verify" ? "none" : "pending",
      verify_status: orderType === "verify" ? "unused" : "none",
      refund_status: "none",
      verifyCode,
      verify_code: verifyCode,
      created_at: now,
      updated_at: now,
      source_page: "product",
      source_type: "buy_now",
      ...incomeSnapshot
    }

    this.setData({
      loading: true
    })

    wx.showLoading({
      title: "正在下单",
      mask: true
    })

    try {
      const res = await db.collection("orders").add({
        data: orderData
      })

      await this.decreaseCloudStock(product)
      wx.setStorageSync("fc_has_unread_message", true)

      const orderId = String((res && (res._id || res.id)) || orderNo)

      wx.showToast({
        title: "下单成功",
        icon: "success"
      })

      setTimeout(() => {
        wx.navigateTo({
          url: `/pkg/base/order_detail/order_detail?id=${orderId}`
        })
      }, 350)
    } catch (error) {
      console.error("创建订单失败：", error)

      wx.showToast({
        title: "下单失败",
        icon: "none"
      })
    } finally {
      wx.hideLoading()
      this.setData({
        loading: false
      })
      this.loadProduct(this.data.id)
    }
  }
})
