const db = wx.cloud.database()
const GOODS_COLLECTION = "fc_goods"
const userStateService = require("../../../shared/services/user-state-service")
const activeSubjectService = require("../../../shared/services/active-subject-service")
const merchantShareEntryService = require("../../../shared/services/merchant-share-entry-service")

Page({
  recommendTouchRecorded: false,

  data: {
    id: "",
    product: null,
    unavailableProduct: false,
    orderSourceEntry: false,
    unavailableProductDesc: "",
    loading: false,
    activeSection: "detail",
    sectionScrollTarget: "",
    reviewsExpanded: false,
    traceExpanded: false,
    rewardPanelVisible: false,
    mediaIndex: 0,
    purchaseSheetVisible: false,
    purchaseSheetTitle: "",
    purchaseSheetItems: [],
    buySheetVisible: false,
    buyQuantity: 1,
    buyQuantityMax: 1,
    selectedSkuId: "",
    selectedSku: null,
    buyDisplayPrice: "",
    buyDisplayImage: "",
    orderSubmitting: false,
    isRealnameVerified: false,
    contactPanelVisible: false,
    showSalesCooperation: false,
    canApplySalesCooperation: false,
    isOwnEnterpriseProduct: false
  },

  onLoad(options) {
    this._skipNextOnShowReload = true
    this.recommendTouchRecorded = false

    if (wx && typeof wx.hideShareMenu === "function") {
      wx.hideShareMenu({
        menus: ["shareAppMessage", "shareTimeline"]
      })
    }

    const id = this.normalizeText((options && (options.id || options.productId)) || "")
    const orderSourceEntry = this.normalizeText(options && options.source) === "order"
    const recommendTouchContext = this.getRecommendTouchContext(options, id)
    this.setData({
      id,
      orderSourceEntry,
      unavailableProductDesc: ""
    })
    this.captureMerchantGoodsShareEntry(options, id)
    this.loadProduct(id)
    this.recordGoodsRecommendTouch(recommendTouchContext)
  },

  captureMerchantGoodsShareEntry(options = {}, productId = "") {
    const safeProductId = this.normalizeText(productId || options.id || options.productId)
    const query = [
      safeProductId ? `id=${encodeURIComponent(safeProductId)}` : "",
      options.inviteOwnerType ? `inviteOwnerType=${encodeURIComponent(options.inviteOwnerType)}` : "",
      options.inviteOwnerId ? `inviteOwnerId=${encodeURIComponent(options.inviteOwnerId)}` : "",
      options.storeId ? `storeId=${encodeURIComponent(options.storeId)}` : "",
      options.merchantId ? `merchantId=${encodeURIComponent(options.merchantId)}` : "",
      options.operatorFcId ? `operatorFcId=${encodeURIComponent(options.operatorFcId)}` : "",
      options.inviteScene ? `inviteScene=${encodeURIComponent(options.inviteScene)}` : ""
    ].filter(Boolean).join("&")
    const sourcePath = `/pkgTreasure/pages/product/product${query ? `?${query}` : ""}`

    merchantShareEntryService.captureMerchantShareEntry(
      options,
      sourcePath,
      "merchant_goods_share"
    )
  },

  onShow() {
    this.refreshContactActionState()
    if (this._skipNextOnShowReload) {
      this._skipNextOnShowReload = false
      return
    }
    if (this.data.id) {
      this.loadProduct(this.data.id)
    }
  },

  onUnload() {
    if (this._rewardPanelTimer) {
      clearTimeout(this._rewardPanelTimer)
      this._rewardPanelTimer = null
    }
  },

  getRecommendTouchContext(options = {}, fallbackProductId = "") {
    const productId = this.normalizeText(options.productId || fallbackProductId || options.id)
    const orderId = this.normalizeText(options.orderId)
    const referrerFcId = this.normalizeText(options.referrer || options.referrerFcId)

    if (!productId || !orderId || !referrerFcId) return null

    return {
      productId,
      orderId,
      referrerFcId,
      visitorFcId: this.normalizeText(wx.getStorageSync("fc_id")),
      visitorTraceId: this.normalizeText(wx.getStorageSync("fc_visitor_trace_id"))
    }
  },

  recordGoodsRecommendTouch(context) {
    if (this.recommendTouchRecorded || !context) return

    this.recommendTouchRecorded = true

    wx.cloud.callFunction({
      name: "goods_recommend_touch",
      data: context
    }).then(res => {
      const result = res && res.result
      if (result && result.ok) return
      console.warn("商品推荐触达记录未生效：", result || res)
    }).catch(error => {
      console.warn("商品推荐触达记录失败：", error)
    })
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
        item.merchant_store_id ||
        item.merchantStoreId ||
        item.merchant_id ||
        item.merchantId
      )) || ""
    ).trim()
  },

  normalizeNumber(value, fallback = 0) {
    const num = Number(value)
    return Number.isFinite(num) ? num : fallback
  },

  formatCount(value) {
    const count = Math.max(0, Math.floor(this.normalizeNumber(value, 0)))
    if (count >= 10000) return `${Math.floor(count / 1000) / 10}万`
    return String(count)
  },

  normalizeText(value) {
    return String(value || "").trim()
  },

  normalizeProductSkuList(item = {}, fallbackImage = "") {
    const rawList = Array.isArray(item.sku_list)
      ? item.sku_list
      : (Array.isArray(item.skuList) ? item.skuList : [])

    return rawList.slice(0, 100).map((source, index) => {
      const skuId = this.normalizeText(source && (source.sku_id || source.skuId)) || `sku_${index}`
      const label = this.normalizeText(
        source && (
          source.label ||
          (Array.isArray(source.option_labels) ? source.option_labels.join(" / ") : "") ||
          (Array.isArray(source.optionLabels) ? source.optionLabels.join(" / ") : "")
        )
      ) || `规格${index + 1}`
      const rawStock = source && source.stock
      const stock = this.normalizeStock(rawStock)
      const image = this.getSafeStoredImage(source && (source.image_url || source.imageUrl)) ||
        this.getSafeStoredImage(fallbackImage)
      const status = this.normalizeLower(source && source.status) || "onshelf"
      const weight = this.normalizeText(source && source.weight)
      const weightUnit = this.normalizeText(source && (source.weight_unit || source.weightUnit)) === "g" ? "g" : "kg"

      return {
        skuId,
        label,
        price: this.normalizeText(source && source.price),
        stock,
        hasStockLimit: this.hasStockLimit(rawStock),
        stockText: this.hasStockLimit(rawStock) ? `${stock} 件` : "充足",
        specNote: this.normalizeText(source && (source.spec_note || source.specNote)),
        weight,
        weightUnit,
        weightText: weight ? `${weight}${weightUnit}` : "",
        image,
        status,
        canBuy: status === "onshelf" && (!this.hasStockLimit(rawStock) || stock > 0)
      }
    })
  },

  toTimestamp(value) {
    if (!value) return 0

    if (typeof value === "number") {
      return Number.isFinite(value) ? value : 0
    }

    if (value instanceof Date) {
      const time = value.getTime()
      return Number.isNaN(time) ? 0 : time
    }

    if (value && typeof value.toDate === "function") {
      const date = value.toDate()
      const time = date instanceof Date ? date.getTime() : 0
      return Number.isNaN(time) ? 0 : time
    }

    if (value && typeof value === "object") {
      const seconds = Number(value.seconds || value._seconds || 0)
      if (seconds > 0) {
        return seconds * 1000
      }
    }

    const text = this.normalizeText(value)
    if (!text) return 0

    const numeric = Number(text)
    if (Number.isFinite(numeric) && numeric > 0) {
      return numeric
    }

    const parsed = new Date(text).getTime()
    return Number.isNaN(parsed) ? 0 : parsed
  },

  normalizeLower(value) {
    return this.normalizeText(value).toLowerCase()
  },

  isUnavailableProduct(item = {}) {
    const status = this.normalizeLower(item.status)
    const visibility = this.normalizeLower(item.visibility || "public")
    const lifecycleStatus = this.normalizeLower(item.lifecycle_status || item.lifecycleStatus)

    return status !== "onshelf" ||
      visibility !== "public" ||
      item.isDeleted === true ||
      item.is_deleted === true ||
      status === "deleted" ||
      lifecycleStatus === "deleted"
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

  normalizeGoodsImageList(item, fallbackImage = "") {
    const sourceList = [
      item && (item.cover_url || item.coverUrl),
      ...(Array.isArray(item && item.image_urls) ? item.image_urls : []),
      ...(Array.isArray(item && item.imageUrls) ? item.imageUrls : []),
      item && item.goodsImages && item.goodsImages.cover,
      item && item.goodsImages && item.goodsImages.rankCover,
      item && item.goodsImages && item.goodsImages.freshCover,
      item && item.goodsImages && item.goodsImages.featuredCover
    ]
    const imageMap = {}

    sourceList.forEach(value => {
      const safeImage = this.getSafeStoredImage(value)
      if (safeImage) imageMap[safeImage] = true
    })

    const imageList = Object.keys(imageMap)
    if (!imageList.length && fallbackImage) imageList.push(fallbackImage)
    return imageList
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
      item.bonus_amount ||
      item.bonusAmount ||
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

  formatRewardText(config) {
    const reward = config || { mode: "none", value: 0 }
    const value = this.normalizeNumber(reward.value, 0)

    if (reward.mode === "percent" && value > 0) return `${value}%`
    if (reward.mode === "fixed" && value > 0) return `${value}元`
    return "待同步"
  },

  formatMoney(value) {
    const amount = this.normalizeNumber(value, 0)
    if (amount <= 0) return ""
    const rounded = Math.round(amount * 100) / 100
    return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(2)
  },

  buildRewardDecisionDisplay(config, priceValue, item = {}) {
    const reward = config || { mode: "none", value: 0 }
    const mode = this.normalizeText(reward.mode).toLowerCase()
    const value = this.normalizeNumber(reward.value, 0)
    const price = this.normalizePriceNumber(priceValue)
    const canDistribute = item.can_distribute === true || item.canDistribute === true
    const hasRewardValue = value > 0
    let estimatedAmount = 0

    if (mode === "fixed" && hasRewardValue) {
      estimatedAmount = value
    } else if (mode === "percent" && hasRewardValue && price > 0) {
      estimatedAmount = price * value / 100
    }

    const safeEstimatedAmount = estimatedAmount > 0
      ? Math.min(price > 0 ? price : estimatedAmount, estimatedAmount)
      : 0

    let statusText = "未开启"
    if (canDistribute || hasRewardValue) {
      statusText = "已开启"
    }
    if (safeEstimatedAmount >= 20 || (mode === "percent" && value >= 10)) {
      statusText = "高奖励宝藏"
    } else if (safeEstimatedAmount >= 8 || (mode === "percent" && value >= 5)) {
      statusText = "较高"
    }

    return {
      statusText,
      estimateText: safeEstimatedAmount > 0 ? `RMB ${this.formatMoney(safeEstimatedAmount)}` : "",
      settlementTip: statusText === "未开启" ? "当前暂无可展示的推荐奖励。" : "以有效成交和最终结算为准"
    }
  },

  buildTrustDecisionText(shareEligibility, isRealnameVerified) {
    const fcId = this.normalizeText(wx.getStorageSync("fc_id"))
    const eligibility = shareEligibility || {}

    if (!fcId) {
      return "创建 FC-ID 后可购买和分享。"
    }

    if (!isRealnameVerified) {
      return "可购买和普通分享；实名后评价和推荐值才会生效。"
    }

    if (eligibility.canFormalRecommend) {
      return "你的真实评价可计入推荐值。"
    }

    return "可分享推荐；购买体验后可提交真实评价。"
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

    try {
      const byDocIdRes = await db.collection(GOODS_COLLECTION).doc(goodsId).get()
      if (byDocIdRes && byDocIdRes.data) return byDocIdRes.data
    } catch (error) {
      console.error("按 _id 读取云商品失败：", error)
    }

    return null
  },

  normalizeDetailBlocks(value) {
    const list = Array.isArray(value) ? value : []

    return list
      .map((item, index) => {
        if (!item || !item.type) return null

        if (item.type === "text") {
          const text = this.normalizeText(item.text)
          return text ? {
            id: this.normalizeText(item.id) || `detail_text_${index}`,
            type: "text",
            text
          } : null
        }

        if (item.type === "image") {
          const url = this.getSafeStoredImage(item.url || item.image_url || item.src)
          return url ? {
            id: this.normalizeText(item.id) || `detail_image_${index}`,
            type: "image",
            url
          } : null
        }

        if (item.type === "divider") {
          return {
            id: this.normalizeText(item.id) || `detail_divider_${index}`,
            type: "divider"
          }
        }

        return null
      })
      .filter(Boolean)
  },

  getDeliveryLabel(value) {
    const map = {
      pickup: "到店自提",
      express: "快递发货",
      local: "同城配送",
      online: "线上自动发货"
    }

    return map[value] || "到店自提"
  },

  getDeliveryIcon(value) {
    const map = {
      pickup: "店",
      express: "递",
      local: "送",
      online: "券"
    }

    return map[value] || "店"
  },

  buildDeliverySummary(item, deliveryType) {
    const pickupAddress = this.normalizeText(item.pickup_address || item.pickupAddress)
    const pickupContactPhone = this.normalizeText(item.pickup_contact_phone || item.pickupContactPhone)
    const pickupTimeNote = this.normalizeText(item.pickup_time_note || item.pickupTimeNote)
    const expressFreight = this.normalizeText(item.express_freight || item.expressFreight)
    const shippingRegion = this.normalizeText(item.shipping_region || item.shippingRegion || item.shipping_scope || item.shippingScope)
    const deliveryFee = this.normalizeText(item.delivery_fee || item.deliveryFee)
    const freeShippingThreshold = this.normalizeText(item.free_shipping_threshold || item.freeShippingThreshold)
    const deliveryTimeNote = this.normalizeText(item.delivery_time_note || item.deliveryTimeNote)
    const excludedRegion = this.normalizeText(item.excluded_region || item.excludedRegion)
    const onlineDeliveryMethod = this.normalizeText(item.online_delivery_method || item.onlineDeliveryMethod)
    const onlineUseNote = this.normalizeText(item.online_use_note || item.onlineUseNote)
    const shippingScope = this.normalizeText(item.shipping_scope || item.shippingScope)

    if (deliveryType === "express") {
      let freightText = expressFreight || "运费以商家设置为准"
      if (expressFreight === "固定运费" && deliveryFee) {
        freightText = `固定运费 ¥${deliveryFee}`
      } else if (expressFreight === "满额包邮" && freeShippingThreshold) {
        freightText = `满 ¥${freeShippingThreshold} 包邮`
      }

      return [
        freightText,
        shippingRegion ? `配送范围：${shippingRegion}` : "",
        deliveryTimeNote ? `发货时效：${deliveryTimeNote}` : "",
        excludedRegion
          ? `${shippingScope === "specified" ? "指定地区" : "不配送"}：${excludedRegion}`
          : ""
      ].filter(Boolean).join(" · ")
    }

    if (deliveryType === "local") {
      return [
        shippingRegion ? `配送范围：${shippingRegion}` : "商家附近区域配送",
        deliveryFee ? `配送费：¥${deliveryFee}` : "",
        deliveryTimeNote ? `配送时效：${deliveryTimeNote}` : ""
      ].filter(Boolean).join(" · ")
    }

    if (deliveryType === "online") {
      return [
        onlineDeliveryMethod || "付款后由商家线上交付",
        onlineUseNote ? `使用说明：${onlineUseNote}` : ""
      ].filter(Boolean).join(" · ")
    }

    return [
      pickupAddress ? `自提地址：${pickupAddress}` : "到店后核销或领取",
      pickupTimeNote ? `自提时间：${pickupTimeNote}` : "下单后到店自提",
      pickupContactPhone ? `联系电话：${pickupContactPhone}` : ""
    ].filter(Boolean).join(" · ")
  },

  buildPurchaseLimitText(product = {}) {
    if (!product.purchaseLimitEnabled) return ""
    const scopeText = product.purchaseLimitScope === "verified_phone" ? "同一实名手机号" : "同一账号"
    const periodMap = {
      lifetime: "永久",
      daily: "每日",
      monthly: "每月"
    }
    const periodText = periodMap[product.purchaseLimitPeriod] || "永久"
    const totalLimit = Math.max(1, this.normalizeNumber(product.totalPurchaseLimit, 1))
    const perOrderLimit = Math.max(1, this.normalizeNumber(product.perOrderLimit, 1))
    return `${scopeText}${periodText}累计限购 ${totalLimit} 件，每单最多 ${perOrderLimit} 件`
  },

  buildPurchaseGuideRows(item, product = {}) {
    const deliveryType = this.normalizeText(product.deliveryType || item.delivery_type || item.deliveryType)
    const salesUnit = this.normalizeText(product.salesUnit || item.sales_unit || item.salesUnit) || "件"
    const rows = []
    const specItems = []

    if (product.isMultiSku) {
      specItems.push({
        label: "可选规格",
        value: product.skuList.map(sku => sku.label).filter(Boolean).join("、")
      })
      product.skuList.forEach(sku => {
        const parts = [
          `RMB ${sku.price}`,
          `库存${sku.stockText || "充足"}`,
          sku.weight ? `${sku.weight}${sku.weightUnit || "kg"}` : "",
          sku.specNote || ""
        ].filter(Boolean)
        specItems.push({
          label: sku.label,
          value: parts.join(" · ")
        })
      })
    } else {
      specItems.push({ label: "规格类型", value: "统一规格" })
      specItems.push({ label: "销售补充说明", value: product.sub || "商家未补充" })
      if (product.weight) {
        specItems.push({
          label: "重量",
          value: `${product.weight}${product.weightUnit || "kg"}`
        })
      }
    }
    specItems.push({ label: "销售单位", value: salesUnit })
    specItems.push({ label: product.isMultiSku ? "总库存" : "当前库存", value: product.stockText || "充足" })

    rows.push({
      key: "spec",
      title: "商品规格",
      summary: product.isMultiSku
        ? `${product.skuList.length}个规格可选`
        : (product.sub || "统一规格"),
      items: specItems
    })

    if (product.purchaseLimitEnabled) {
      const scopeText = product.purchaseLimitScope === "verified_phone" ? "同一实名手机号" : "同一账号"
      const periodMap = {
        lifetime: "永久",
        daily: "每日",
        monthly: "每月"
      }
      const periodText = periodMap[product.purchaseLimitPeriod] || "永久"
      const totalLimit = Math.max(1, this.normalizeNumber(product.totalPurchaseLimit, 1))
      const perOrderLimit = Math.max(1, this.normalizeNumber(product.perOrderLimit, 1))
      rows.push({
        key: "limit",
        title: "限购规则",
        summary: `${scopeText}${periodText}限购 ${totalLimit} 件`,
        items: [
          { label: "限购对象", value: scopeText },
          { label: "累计限购", value: `${periodText}最多购买 ${totalLimit} 件` },
          { label: "每单限购", value: `每单最多购买 ${perOrderLimit} 件` }
        ]
      })
    }
    const deliveryItems = []
    const addDeliveryItem = (label, value) => {
      const safeValue = this.normalizeText(value)
      if (safeValue) deliveryItems.push({ label, value: safeValue })
    }

    if (deliveryType === "express") {
      const shippingScope = this.normalizeText(item.shipping_scope || item.shippingScope)
      addDeliveryItem("配送方式", "快递配送")
      addDeliveryItem("配送范围", item.shipping_region || item.shippingRegion || item.shipping_scope || item.shippingScope)
      addDeliveryItem("运费政策", item.express_freight || item.expressFreight)
      addDeliveryItem("固定运费", item.delivery_fee || item.deliveryFee
        ? `RMB ${item.delivery_fee || item.deliveryFee}`
        : "")
      addDeliveryItem("包邮门槛", item.free_shipping_threshold || item.freeShippingThreshold
        ? `满 RMB ${item.free_shipping_threshold || item.freeShippingThreshold} 包邮`
        : "")
      addDeliveryItem("发货时效", item.delivery_time_note || item.deliveryTimeNote)
      addDeliveryItem(
        shippingScope === "specified" ? "指定配送地区" : "不配送地区",
        item.excluded_region || item.excludedRegion
      )
    } else if (deliveryType === "local") {
      addDeliveryItem("履约方式", "同城配送")
      addDeliveryItem("配送范围", item.shipping_region || item.shippingRegion || item.shipping_scope || item.shippingScope)
      addDeliveryItem("配送费用", item.delivery_fee || item.deliveryFee
        ? `RMB ${item.delivery_fee || item.deliveryFee}`
        : "")
      addDeliveryItem("配送时效", item.delivery_time_note || item.deliveryTimeNote)
    } else if (deliveryType === "online") {
      addDeliveryItem("履约方式", product.deliveryLabel || "线上交付")
      addDeliveryItem("发放方式", item.online_delivery_method || item.onlineDeliveryMethod)
    } else {
      addDeliveryItem("履约方式", product.deliveryLabel || "到店自提")
      addDeliveryItem("自提地址", item.pickup_address || item.pickupAddress)
      addDeliveryItem("自提时间", item.pickup_time_note || item.pickupTimeNote)
      addDeliveryItem("联系电话", item.pickup_contact_phone || item.pickupContactPhone)
    }

    if (!deliveryItems.length) {
      deliveryItems.push({
        label: "履约说明",
        value: product.deliverySummary || product.deliveryLabel || "以商品实际说明为准"
      })
    }
    rows.push({
      key: "delivery",
      title: "履约说明",
      summary: product.deliverySummary || product.deliveryLabel,
      items: deliveryItems
    })

    const onlineUseNote = this.normalizeText(item.online_use_note || item.onlineUseNote)
    if (deliveryType === "online" && onlineUseNote) {
      rows.push({
        key: "use",
        title: "使用说明",
        summary: onlineUseNote,
        items: [{ label: "使用说明", value: onlineUseNote }]
      })
    }

    const serviceNote = this.normalizeText(
      item.after_sale_note ||
      item.afterSaleNote ||
      item.refund_policy ||
      item.refundPolicy ||
      item.service_note ||
      item.serviceNote
    )
    if (serviceNote) {
      rows.push({
        key: "service",
        title: "服务与售后",
        summary: serviceNote,
        items: [{ label: "服务与售后", value: serviceNote }]
      })
    }

    return rows
  },

  normalizeGoodsItem(item) {
    if (!item) return null

    const id = this.getSafeGoodsId(item)
    if (!id) return null

    const image = this.pickSafeGoodsImage(
      item.cover_url,
      item.coverUrl,
      Array.isArray(item.image_urls) ? item.image_urls[0] : "",
      Array.isArray(item.imageUrls) ? item.imageUrls[0] : "",
      item.goodsImages?.cover,
      item.goodsImages?.rankCover,
      item.goodsImages?.freshCover,
      item.goodsImages?.featuredCover
    )
    const imageList = this.normalizeGoodsImageList(item, image)

    const stock = this.normalizeStock(item.stock)
    const orderType = this.normalizeProductOrderType(item)
    const deliveryType = String(item.delivery_type || item.deliveryType || "pickup").trim() || "pickup"
    const detailBlocks = this.normalizeDetailBlocks(item.detail_blocks || item.detailBlocks)
    const shopName = String(item.shop_name || item.shopName || "我的店铺").trim()
    const rewardConfig = this.normalizeRewardConfig(item)
    const skuMode = this.normalizeLower(item.sku_mode || item.skuMode) === "multi" ? "multi" : "single"
    const skuList = skuMode === "multi" ? this.normalizeProductSkuList(item, image) : []
    const skuPrices = skuList.map(sku => this.normalizePriceNumber(sku.price)).filter(value => value > 0)
    const minSkuPrice = skuPrices.length ? Math.min(...skuPrices) : 0
    const maxSkuPrice = skuPrices.length ? Math.max(...skuPrices) : 0
    const price = String(minSkuPrice || item.price || "0")
    const priceSuffix = skuMode === "multi" && maxSkuPrice > minSkuPrice ? "起" : ""
    const compactPrice = price.replace(/[^\d.]/g, "").length > 8
    const rewardDisplay = this.buildRewardDecisionDisplay(rewardConfig, price, item)
    const favoriteList = wx.getStorageSync("fc_favorite_goods") || []
    const isFavorite = Array.isArray(favoriteList) && favoriteList.some(favorite => {
      return String((favorite && favorite.id) || favorite).trim() === id
    })
    const product = {
      cloudId: String(item._id || item.cloudId || "").trim(),
      id,
      title: String(item.title || item.name || "未命名商品"),
      desc: String(item.intro || "这件商品还没有补充介绍。"),
      traceIntro: String(item.trace_intro || item.traceIntro || item.origin_intro || item.originIntro || item.intro || "商家还没有补充溯源说明。").trim(),
      traceExpandable: String(item.trace_intro || item.traceIntro || item.origin_intro || item.originIntro || item.intro || "").trim().length > 56,
      sub: skuMode === "multi" && skuList.length
        ? `${skuList.length}个规格可选`
        : String(item.spec_text || item.specText || item.subtitle || item.sub || "统一规格"),
      price,
      priceSuffix,
      compactPrice,
      image,
      imageList,
      imageCount: imageList.length,
      status: String(item.status || ""),
      stock,
      hasStockLimit: this.hasStockLimit(item.stock),
      stockText: this.hasStockLimit(item.stock) ? `${stock} 件` : "充足",
      salesUnit: this.normalizeText(item.sales_unit || item.salesUnit) || "件",
      weight: this.normalizeText(item.weight),
      weightUnit: this.normalizeText(item.weight_unit || item.weightUnit) === "g" ? "g" : "kg",
      weightText: this.normalizeText(item.weight)
        ? `${this.normalizeText(item.weight)}${this.normalizeText(item.weight_unit || item.weightUnit) === "g" ? "g" : "kg"}`
        : "",
      skuMode,
      isMultiSku: skuMode === "multi" && skuList.length > 0,
      skuList,
      purchaseLimitEnabled: item.purchase_limit_enabled === true || item.purchaseLimitEnabled === true,
      perOrderLimit: Math.max(1, this.normalizeNumber(item.per_order_limit || item.perOrderLimit || 1, 1)),
      totalPurchaseLimit: Math.max(1, this.normalizeNumber(item.total_purchase_limit || item.totalPurchaseLimit || item.per_order_limit || item.perOrderLimit || 1, 1)),
      purchaseLimitPeriod: this.normalizeText(item.purchase_limit_period || item.purchaseLimitPeriod || "lifetime"),
      purchaseLimitScope: this.normalizeText(item.purchase_limit_scope || item.purchaseLimitScope || "account"),
      shopName,
      shopInitial: shopName.slice(0, 1) || "店",
      isFavorite,
      storeId: this.getSafeStoreId(item),
      merchantId: String(item.merchant_id || item.merchantId || this.getSafeStoreId(item)).trim(),
      merchantEntityId: String(
        item.ent_id ||
        item.entId ||
        item.merchant_entity_id ||
        item.merchantEntityId ||
        item.entity_id ||
        item.entityId ||
        ""
      ).trim(),
      merchantFcId: String(
        item.merchant_fc_id ||
        item.merchantFcId ||
        item.owner_fc_id ||
        item.ownerFcId ||
        ""
      ).trim(),
      orderType,
      deliveryType,
      deliveryLabel: this.getDeliveryLabel(deliveryType),
      deliveryIcon: this.getDeliveryIcon(deliveryType),
      deliverySummary: this.buildDeliverySummary(item, deliveryType),
      visibilityText: String(item.visibility || "public").trim() === "private" ? "私域可见" : "公开可见",
      detailBlocks,
      rewardConfig,
      rewardText: this.formatRewardText(rewardConfig),
      rewardDisplay,
      goodsImages: {
        cover: this.getSafeStoredImage(item.cover_url || item.coverUrl || item.goodsImages?.cover),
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
    product.purchaseLimitText = this.buildPurchaseLimitText(product)
    product.purchaseGuideRows = this.buildPurchaseGuideRows(item, product)
    return product
  },

  isEffectiveSoldOrder(order) {
    const orderStatus = this.normalizeText(
      order.order_status || order.orderStatus || order.status
    ).toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_")
    const payStatus = this.normalizeText(
      order.pay_status || order.payStatus || order.payment_status || order.paymentStatus
    ).toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_")
    const refundStatus = this.normalizeText(
      order.refund_status || order.refundStatus || order.after_sale_status || order.afterSaleStatus
    ).toLowerCase().replace(/\s+/g, "_").replace(/-/g, "_")

    const invalidOrderStatuses = [
      "pending_pay", "unpaid", "cancelled", "canceled", "closed",
      "failed", "payment_failed", "已取消", "已关闭", "待付款"
    ]
    const invalidPayStatuses = ["unpaid", "failed", "payment_failed", "closed"]
    const fullRefundStatuses = [
      "refunded", "approved", "full_refund", "full_refunded", "fully_refunded"
    ]
    const isTestOrder = order.is_demo === true ||
      order.isDemo === true ||
      order.is_test === true ||
      order.isTest === true ||
      this.normalizeText(order.data_source || order.dataSource).toLowerCase() === "demo"

    return !isTestOrder &&
      !invalidOrderStatuses.includes(orderStatus) &&
      !invalidPayStatuses.includes(payStatus) &&
      !fullRefundStatuses.includes(refundStatus)
  },

  getOrderQuantity(order) {
    const quantity = this.normalizeNumber(
      order.quantity || order.count || order.num || 1,
      1
    )
    return Math.max(1, Math.floor(quantity))
  },

  getReferrerApplicantId(record) {
    return this.normalizeText(
      record.applicant_fc_id ||
      record.applicantFcId ||
      record.fc_id ||
      record.fcId ||
      record.applicant_id ||
      record.applicantId ||
      record._openid ||
      record._id
    )
  },

  isApprovedReferrerRecord(record) {
    const status = this.normalizeText(
      record.status || record.apply_status || record.applyStatus
    ).toLowerCase()
    return status === "approved"
  },

  async queryAllRecordsByField(collectionName, field, value) {
    const pageSize = 20
    const maxPages = 100
    const records = []

    for (let page = 0; page < maxPages; page += 1) {
      const result = await db.collection(collectionName)
        .where({ [field]: value })
        .skip(page * pageSize)
        .limit(pageSize)
        .get()
      const pageRecords = Array.isArray(result.data) ? result.data : []
      records.push(...pageRecords)
      if (pageRecords.length < pageSize) return records
    }

    console.warn(`${collectionName}.${field} 统计达到前端分页上限，请迁移到云端聚合`)
    return records
  },

  async queryProductReferrerRecords(productId) {
    const fields = ["product_id", "productId", "goods_id", "goodsId"]
    const results = await Promise.all(fields.map(field => {
      return this.queryAllRecordsByField(
        "fc_product_referrer_applications",
        field,
        productId
      )
    }))
    const recordMap = {}

    results.forEach(records => {
      records.forEach(record => {
        const recordId = this.normalizeText(
          record._id || record.id || record.application_id || record.applicationId
        )
        if (recordId) recordMap[recordId] = record
      })
    })

    return Object.keys(recordMap).map(recordId => recordMap[recordId])
  },

  async buildProductReferrerCount(productId) {
    if (!productId) return 0

    try {
      const records = await this.queryProductReferrerRecords(productId)
      const applicantMap = {}

      records.forEach(record => {
        if (!this.isApprovedReferrerRecord(record)) return
        const applicantId = this.getReferrerApplicantId(record)
        if (applicantId) applicantMap[applicantId] = true
      })

      return Object.keys(applicantMap).length
    } catch (error) {
      const message = `${this.normalizeText(error && error.errMsg)} ${this.normalizeText(error && error.message)}`
      const collectionMissing = message.includes("collection not exists") ||
        message.includes("Db or Table not exist") ||
        message.includes("DATABASE_COLLECTION_NOT_EXIST")
      if (collectionMissing) return 0
      console.error("读取商品推荐官数量失败：", error)
      return null
    }
  },

  async buildProductSaleStats(productId, product) {
    let soldCount = this.normalizeNumber(
      product.soldCount ||
      product.sold_count ||
      product.sales ||
      product.total_sales ||
      product.totalSales ||
      0
    )

    try {
      const orders = await this.queryAllRecordsByField(
        "orders",
        "product_id",
        productId
      )
      soldCount = orders
        .filter(item => this.isEffectiveSoldOrder(item))
        .reduce((total, item) => total + this.getOrderQuantity(item), 0)
    } catch (error) {
      console.error("读取商品销量失败：", error)
    }

    const referrerCount = await this.buildProductReferrerCount(productId)

    return {
      soldCount,
      soldCountText: this.formatCount(soldCount),
      referrerCount,
      referrerCountText: referrerCount === null ? "--" : this.formatCount(referrerCount)
    }
  },

  async refreshRealnameStatus() {
    try {
      const state = await userStateService.refreshUserState()
      const isRealnameVerified = userStateService.isRealnameVerified(state)
      this.setData({ isRealnameVerified })
      return isRealnameVerified
    } catch (error) {
      console.error("读取实名状态失败：", error)
      this.setData({ isRealnameVerified: false })
      return false
    }
  },

  async buildShareEligibility(productId, isRealnameVerified) {
    const fcId = this.normalizeText(wx.getStorageSync("fc_id"))
    if (!fcId || !productId) {
      return {
        canShare: false,
        canFormalRecommend: false,
        recommendOrderId: "",
        shareMode: "locked",
        shareButtonText: "分享商品",
        shareLockedText: "创建 FC-ID 后，可分享公开商品。实名并完成评价后，推荐值才会正式生效。"
      }
    }

    if (!isRealnameVerified) {
      return {
        canShare: true,
        canFormalRecommend: false,
        recommendOrderId: "",
        shareMode: "ordinary",
        shareButtonText: "分享商品",
        shareLockedText: "完成实名后，评价和推荐值才会正式生效。"
      }
    }

    try {
      const res = await db.collection("orders").where({
        product_id: productId,
        user_fc_id: fcId
      }).limit(50).get()
      const orders = Array.isArray(res.data) ? res.data : []
      const reviewedOrder = orders.find(item => this.isReviewDone(item))

      return {
        canShare: true,
        canFormalRecommend: !!reviewedOrder,
        recommendOrderId: reviewedOrder ? this.normalizeText(reviewedOrder._id || reviewedOrder.order_id || reviewedOrder.orderId || reviewedOrder.order_no || reviewedOrder.orderNo) : "",
        shareMode: reviewedOrder ? "formal_recommend" : "ordinary",
        shareButtonText: reviewedOrder ? "正式推荐" : "分享商品",
        shareLockedText: reviewedOrder ? "" : "购买并完成评价后，推荐值才会正式生效。"
      }
    } catch (error) {
      console.error("读取分享资格失败：", error)
      return {
        canShare: true,
        canFormalRecommend: false,
        recommendOrderId: "",
        shareMode: "ordinary",
        shareButtonText: "分享商品",
        shareLockedText: "暂时无法确认正式推荐资格，可先普通分享商品。"
      }
    }
  },

  loadProduct(id) {
    const safeId = String(id || "").trim()
    if (this._productLoadPromise && this._productLoadId === safeId) {
      return this._productLoadPromise
    }

    this._productLoadId = safeId
    const task = this.doLoadProduct(safeId)
    this._productLoadPromise = Promise.resolve(task).finally(() => {
      this._productLoadPromise = null
      this._productLoadId = ""
    })
    return this._productLoadPromise
  },

  async doLoadProduct(id) {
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
          product: null,
          unavailableProduct: this.data.orderSourceEntry,
          unavailableProductDesc: this.data.orderSourceEntry
            ? "商品已下架，暂时不能推荐"
            : ""
        })

        wx.showToast({
          title: "商品不存在",
          icon: "none"
        })
        return
      }

      if (this.isUnavailableProduct(rawProduct)) {
        this.setData({
          product: null,
          unavailableProduct: true,
          unavailableProductDesc: this.data.orderSourceEntry
            ? "商品已下架，暂时不能推荐"
            : "这个商品已下架或进入历史记录，暂时不能查看和购买。",
          activeSection: "detail",
          sectionScrollTarget: "",
          reviewsExpanded: false
        })
        return
      }

      const baseProduct = this.normalizeGoodsItem(rawProduct)
      const persistedTrustData = this.buildTrustDataFromPersisted(baseProduct)
      const trustDataTask = (async () => {
        if (!persistedTrustData) {
          return this.buildProductTrustData(baseProduct.id)
        }
        if (
          this.normalizeNumber(persistedTrustData.uniqueReviewUserCount, 0) > 0 &&
          (!Array.isArray(persistedTrustData.recentReviews) || !persistedTrustData.recentReviews.length)
        ) {
          persistedTrustData.recentReviews = await this.loadRecentReviews(baseProduct.id)
        }
        return persistedTrustData
      })()
      const [trustData, saleStats, isRealnameVerified] = await Promise.all([
        trustDataTask,
        this.buildProductSaleStats(baseProduct.id, rawProduct),
        this.refreshRealnameStatus()
      ])
      const shareEligibility = await this.buildShareEligibility(baseProduct.id, isRealnameVerified)
      const trustDecisionText = this.buildTrustDecisionText(shareEligibility, isRealnameVerified)
      const reviewCount = this.normalizeNumber(trustData.uniqueReviewUserCount, 0)
      const recommendCount = this.normalizeNumber(trustData.recommendCount, 0)

      this.setData({
        product: {
          ...baseProduct,
          ...trustData,
          ...saleStats,
          reviewCount,
          reviewCountText: this.formatCount(reviewCount),
          recommendCount,
          recommendCountText: this.formatCount(recommendCount),
          trustDecisionText,
          ...shareEligibility
        },
        unavailableProduct: false,
        unavailableProductDesc: "",
        activeSection: "detail",
        sectionScrollTarget: "",
        reviewsExpanded: false,
        traceExpanded: false,
        rewardPanelVisible: false,
        mediaIndex: 0,
        purchaseSheetVisible: false,
        purchaseSheetTitle: "",
        purchaseSheetItems: [],
        buySheetVisible: false,
        buyQuantity: 1,
        buyQuantityMax: 1,
        selectedSkuId: "",
        selectedSku: null,
        buyDisplayPrice: "",
        buyDisplayImage: "",
        orderSubmitting: false
      })
      this.refreshVisibleReviews()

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
    const deliveryType = this.normalizeText(
      product.delivery_type ||
      product.deliveryType ||
      product.fulfillment_type ||
      product.fulfillmentType ||
      product.shipping_type ||
      product.shippingType
    ).toLowerCase()
    const rawType = this.normalizeText(
      product.orderType ||
      product.order_type ||
      product.productType ||
      product.product_type ||
      product.tradeType ||
      ""
    ).toLowerCase()

    if (
      deliveryType === "pickup" ||
      deliveryType === "self_pickup" ||
      product.pickup === true ||
      rawType === "verify" ||
      rawType === "coupon" ||
      rawType === "onsite"
    ) {
      return "verify"
    }

    return "physical"
  },

  normalizeOrderDeliveryType(product, orderType) {
    const deliveryType = this.normalizeText(
      product.delivery_type ||
      product.deliveryType ||
      product.fulfillment_type ||
      product.fulfillmentType ||
      product.shipping_type ||
      product.shippingType
    ).toLowerCase()

    if (deliveryType) return deliveryType
    if (product.pickup === true || orderType === "verify") return "pickup"
    return "express"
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
      recommendCount: 0,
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
      recommendCount,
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

    const list = await this.queryAllRecordsByField(
      "orders",
      "product_id",
      productId
    )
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

  getReviewerLabel(order) {
    const nickname = String(
      order.user_nickname ||
      order.userNickname ||
      order.nickname ||
      ""
    ).trim()

    if (nickname) return nickname

    const fcId = String(order.user_fc_id || order.userFcId || "").trim()
    if (fcId) {
      return `FC 买家 ${fcId.slice(-4)}`
    }

    return "真实买家"
  },

  getReviewerAvatarText(label) {
    const safeLabel = String(label || "").trim()
    if (!safeLabel) return "买"
    return safeLabel.slice(0, 1).toUpperCase()
  },

  formatRecentTimeText(order) {
    const timestamp = this.getReviewTimestamp(order)
    if (!timestamp) return "时间待补充"

    const date = new Date(timestamp)
    const year = date.getFullYear()
    const month = String(date.getMonth() + 1).padStart(2, "0")
    const day = String(date.getDate()).padStart(2, "0")
    return `${year}-${month}-${day}`
  },

  buildRecentReviews(orders) {
    return (orders || []).slice(0, 30).map(item => {
      const reviewerLabel = this.getReviewerLabel(item)
      const levelKey = String(item.review_level || "").trim()

      return {
        id: String(item._id || item.order_no || Math.random()),
        reviewerLabel,
        avatarText: this.getReviewerAvatarText(reviewerLabel),
        levelKey,
        levelLabel: this.getLevelLabel(levelKey),
        comment: this.buildRecentReviewText(item),
        timeText: this.formatRecentTimeText(item)
      }
    })
  },

  async loadRecentReviews(productId) {
    try {
      const reviewedOrders = await this.fetchReviewedOrdersByProductId(productId)
      const latestMap = {}

      reviewedOrders.forEach(item => {
        const userKey = this.getUserKey(item)
        if (!userKey) return

        const previous = latestMap[userKey]
        if (!previous || this.getReviewTimestamp(item) > this.getReviewTimestamp(previous)) {
          latestMap[userKey] = item
        }
      })

      const effectiveOrders = Object.values(latestMap).sort((a, b) => {
        return this.getReviewTimestamp(b) - this.getReviewTimestamp(a)
      })
      return this.buildRecentReviews(effectiveOrders)
    } catch (error) {
      console.warn("读取商品评价正文失败：", error)
      return []
    }
  },

  refreshVisibleReviews() {
    const product = this.data.product
    if (!product) return

    const recentReviews = Array.isArray(product.recentReviews) ? product.recentReviews : []
    const visibleReviews = this.data.reviewsExpanded ? recentReviews : recentReviews.slice(0, 3)

    this.setData({
      "product.visibleReviews": visibleReviews,
      "product.hasMoreReviews": recentReviews.length > 3,
      "product.hiddenReviewCount": Math.max(0, recentReviews.length - visibleReviews.length)
    })
  },

  handleSectionTabTap(e) {
    const section = String((e.currentTarget.dataset && e.currentTarget.dataset.section) || "detail")
    this.setData({
      activeSection: section,
      sectionScrollTarget: `section-${section}`
    })
  },

  handleSummaryStatTap(e) {
    const section = String((e.currentTarget.dataset && e.currentTarget.dataset.section) || "").trim()
    if (!section) return

    this.setData({
      activeSection: section === "reviews" ? "reviews" : this.data.activeSection,
      sectionScrollTarget: `section-${section}`
    })
  },

  handleProductScroll() {
    if (this._sectionScrollTimer) return

    this._sectionScrollTimer = setTimeout(() => {
      this._sectionScrollTimer = null

      const query = wx.createSelectorQuery().in(this)
      query.selectAll(".section-anchor").boundingClientRect(rects => {
        const list = Array.isArray(rects) ? rects : []
        if (!list.length) return

        let activeSection = this.data.activeSection
        list.forEach(rect => {
          if (rect && rect.top <= 260) {
            const id = String(rect.id || "")
            activeSection = id.replace("section-", "") || activeSection
          }
        })

        if (activeSection && activeSection !== this.data.activeSection) {
          this.setData({ activeSection })
        }
      }).exec()
    }, 120)
  },

  handleReadMoreReviews() {
    this.setData({
      reviewsExpanded: true
    })
    this.refreshVisibleReviews()
  },

  handleTraceToggle() {
    const product = this.data.product
    if (!product || !product.traceExpandable) return
    this.setData({
      traceExpanded: !this.data.traceExpanded
    })
  },

  handleDetailImagePreview(event) {
    const current = this.normalizeText(
      event && event.currentTarget && event.currentTarget.dataset &&
      event.currentTarget.dataset.url
    )
    if (!current) return

    const product = this.data.product || {}
    const detailBlocks = Array.isArray(product.detailBlocks) ? product.detailBlocks : []
    const urls = detailBlocks
      .filter(item => item && item.type === "image")
      .map(item => this.normalizeText(item.url))
      .filter(Boolean)

    wx.previewImage({
      current,
      urls: urls.length ? urls : [current]
    })
  },

  handleMediaChange(event) {
    const current = Number(event && event.detail && event.detail.current)
    this.setData({
      mediaIndex: Number.isFinite(current) && current >= 0 ? current : 0
    })
  },

  handleMainImagePreview(event) {
    const product = this.data.product || {}
    const imageList = Array.isArray(product.imageList)
      ? product.imageList.filter(Boolean)
      : []
    const current = this.normalizeText(
      event && event.currentTarget && event.currentTarget.dataset &&
      event.currentTarget.dataset.url
    ) || imageList[this.data.mediaIndex] || product.image
    if (!current) return

    wx.previewImage({
      current,
      urls: imageList.length ? imageList : [current]
    })
  },

  openPurchaseGuideSheet(event) {
    const index = Number(
      event && event.currentTarget && event.currentTarget.dataset &&
      event.currentTarget.dataset.index
    )
    const product = this.data.product || {}
    const rows = Array.isArray(product.purchaseGuideRows) ? product.purchaseGuideRows : []
    const row = rows[index]
    if (!row) return

    this.setData({
      purchaseSheetVisible: true,
      purchaseSheetTitle: row.title || "购买说明",
      purchaseSheetItems: Array.isArray(row.items) ? row.items : []
    })
  },

  closePurchaseGuideSheet() {
    this.setData({
      purchaseSheetVisible: false,
      purchaseSheetTitle: "",
      purchaseSheetItems: []
    })
  },

  stopPurchaseGuideSheetTap() {},

  handleRewardPanelTap() {
    const product = this.data.product
    if (!product || !product.rewardDisplay || !product.rewardDisplay.estimateText) return

    if (this._rewardPanelTimer) {
      clearTimeout(this._rewardPanelTimer)
      this._rewardPanelTimer = null
    }

    const rewardPanelVisible = !this.data.rewardPanelVisible
    this.setData({ rewardPanelVisible })

    if (rewardPanelVisible) {
      this._rewardPanelTimer = setTimeout(() => {
        this._rewardPanelTimer = null
        this.setData({ rewardPanelVisible: false })
      }, 5000)
    }
  },

  handleBackTap() {
    if (getCurrentPages().length > 1) {
      wx.navigateBack()
      return
    }

    wx.switchTab({
      url: "/pages/treasure/treasure"
    })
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
      recommendCount,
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

  handleRecommendTap() {
    if (!this.ensureFcIdentity("创建 FC-ID 后，购买并完成评价才可分享推荐。")) {
      return
    }

    if (!this.ensureRealnameVerified()) {
      return
    }

    wx.showToast({
      title: "购买并完成评价后，实名推荐会计入真实推荐值",
      icon: "none"
    })
  },

  handleFavoriteTap() {
    if (!this.ensureFcIdentity()) return

    const product = this.data.product
    if (!product) return

    const storedList = wx.getStorageSync("fc_favorite_goods") || []
    const favoriteList = Array.isArray(storedList) ? storedList : []
    const isFavorite = !product.isFavorite
    const nextList = isFavorite
      ? [
        {
          id: product.id,
          title: product.title,
          image: product.image,
          price: product.price,
          shopName: product.shopName
        },
        ...favoriteList.filter(item => String((item && item.id) || item).trim() !== product.id)
      ]
      : favoriteList.filter(item => String((item && item.id) || item).trim() !== product.id)

    wx.setStorageSync("fc_favorite_goods", nextList)
    this.setData({
      "product.isFavorite": isFavorite
    })

    wx.showToast({
      title: isFavorite ? "已收藏" : "已取消收藏",
      icon: "none"
    })
  },

  async handleShopTap() {
    const product = this.data.product || {}
    let merchantEntityId = this.normalizeText(product.merchantEntityId)
    const storeId = this.normalizeText(product.storeId || product.merchantId)

    if (!merchantEntityId) {
      const merchantDoc = await this.fetchMerchantDocForIncome(product)
      merchantEntityId = this.normalizeText(
        merchantDoc && (
          merchantDoc.ent_id ||
          merchantDoc.entId ||
          merchantDoc.merchant_entity_id ||
          merchantDoc.merchantEntityId ||
          merchantDoc.entity_id ||
          merchantDoc.entityId
        )
      ) || merchantEntityId
    }

    const activeSubject = activeSubjectService.normalizeSubject(
      activeSubjectService.getActiveSubject()
    )
    const activeSubjectIds = [
      activeSubject && activeSubject.subjectId,
      activeSubject && activeSubject.entId,
      activeSubject && activeSubject.storeId,
      activeSubject && activeSubject.merchantId
    ].map(item => this.normalizeText(item)).filter(Boolean)
    const productSubjectIds = [merchantEntityId, storeId].filter(Boolean)
    const isCurrentEnterprise = activeSubjectService.isEntitySubject(activeSubject) ||
      activeSubjectService.isStoreSubject(activeSubject)
      ? activeSubjectIds.some(id => productSubjectIds.indexOf(id) !== -1)
      : false

    if (!isCurrentEnterprise) {
      wx.showToast({ title: "企业主页暂不可用", icon: "none" })
      return
    }

    wx.navigateTo({
      url: "/pkg/base/hunter_center/hunter_center?previewSelfAsVisitor=1&source=product"
    })
  },

  refreshContactActionState() {
    const activeSubject = activeSubjectService.getActiveSubject()
    const isPartnerSubject = activeSubjectService.isEntitySubject(activeSubject) ||
      activeSubjectService.isStoreSubject(activeSubject)
    const product = this.data.product || {}
    const currentSubjectIds = [
      activeSubject && activeSubject.subjectId,
      activeSubject && activeSubject.entId,
      activeSubject && activeSubject.storeId,
      activeSubject && activeSubject.merchantId
    ].map(item => this.normalizeText(item)).filter(Boolean)
    const productOwnerIds = [
      product.storeId,
      product.merchantId
    ].map(item => this.normalizeText(item)).filter(Boolean)
    const isOwnProduct = isPartnerSubject && currentSubjectIds.some(id => productOwnerIds.indexOf(id) !== -1)

    this.setData({
      showSalesCooperation: isPartnerSubject,
      canApplySalesCooperation: isPartnerSubject && !isOwnProduct,
      isOwnEnterpriseProduct: isOwnProduct
    })
  },

  showFullTitle() {
    const product = this.data.product || {}
    const title = this.normalizeText(product.title)
    if (!title) return

    wx.showModal({
      title: "商品名称",
      content: title,
      showCancel: false,
      confirmText: "知道了"
    })
  },

  handleContactTap() {
    this.refreshContactActionState()
    this.setData({ contactPanelVisible: true })
  },

  closeContactPanel() {
    this.setData({ contactPanelVisible: false })
  },

  stopContactPanelTap() {},

  async handleCustomerServiceTap() {
    const product = this.data.product || {}
    let merchantFcId = this.normalizeText(product.merchantFcId)
    let merchantEntityId = this.normalizeText(product.merchantEntityId)
    let merchantDoc = null

    if (!merchantFcId || !merchantEntityId) {
      merchantDoc = await this.fetchMerchantDocForIncome(product)
      merchantFcId = this.normalizeText(
        merchantDoc && (
          merchantDoc.fc_id ||
          merchantDoc.merchant_fc_id ||
          merchantDoc.merchantFcId
        )
      ) || merchantFcId
      merchantEntityId = this.normalizeText(
        merchantDoc && (
          merchantDoc.ent_id ||
          merchantDoc.merchant_entity_id ||
          merchantDoc.entity_id
        )
      ) || merchantEntityId
    }

    if (
      !merchantEntityId &&
      !this.normalizeText(product.storeId) &&
      !this.normalizeText(product.merchantId)
    ) {
      wx.showToast({ title: "客服暂时无法联系", icon: "none" })
      return
    }

    const entryPayload = {
      targetEntId: merchantEntityId,
      targetStoreId: this.normalizeText(product.storeId),
      targetMerchantId: this.normalizeText(product.merchantId),
      targetFcId: merchantFcId,
      targetName: this.normalizeText(product.shopName),
      product: {
        id: this.normalizeText(product.id),
        title: this.normalizeText(product.title),
        image: this.normalizeText(product.image),
        price: this.normalizeText(product.price),
        shopName: this.normalizeText(product.shopName)
      }
    }
    wx.setStorageSync("private_chat_entry_payload", entryPayload)
    this.closeContactPanel()
    wx.navigateTo({
      url: "/pkgBubble/pages/private_chat/private_chat"
    })
  },

  handleSalesCooperationTap() {
    if (!this.data.showSalesCooperation) return
    if (this.data.isOwnEnterpriseProduct) {
      wx.showToast({
        title: "这是本企业商品，无需申请合作",
        icon: "none"
      })
      return
    }
    if (!this.data.canApplySalesCooperation) return

    const product = this.data.product || {}
    this.closeContactPanel()
    wx.showModal({
      title: "申请销售合作",
      content: `申请将“${product.title || "这件商品"}”加入当前企业的合作销售商品。通过后不改变原商品、库存和收款主体。`,
      confirmText: "下一步",
      cancelText: "取消",
      success: (res) => {
        if (!res.confirm) return
        wx.showToast({
          title: "申请提交链路下一步接入",
          icon: "none"
        })
      }
    })
  },

  handleShareLockedTap() {
    if (!this.ensureFcIdentity("创建 FC-ID 后，才能参与推荐和评价记录。")) {
      return
    }

    const product = this.data.product || {}
    if (!this.data.isRealnameVerified) {
      this.showRealnameGuideModal()
      return
    }

    wx.showToast({
      title: product.shareLockedText || "购买并完成评价后，才能分享推荐",
      icon: "none"
    })
  },

  buildProductSharePath(product) {
    const productId = this.normalizeText(product.id || this.data.id)
    const activeSubject = activeSubjectService.getActiveSubject()
    const query = [`id=${encodeURIComponent(productId)}`]

    if (activeSubjectService.isStoreSubject(activeSubject)) {
      const storeQuery = activeSubjectService.buildStoreShareQuery(activeSubject, "merchant_goods_share")
      if (storeQuery) query.push(storeQuery)
    } else {
      const fcId = this.normalizeText(wx.getStorageSync("fc_id"))
      if (fcId) query.push(`referrer=${encodeURIComponent(fcId)}`)
      if (product.canFormalRecommend && product.recommendOrderId) {
        query.push(`orderId=${encodeURIComponent(product.recommendOrderId)}`)
      }
    }

    return `/pkgTreasure/pages/product/product?${query.filter(Boolean).join("&")}`
  },

  onShareAppMessage() {
    const product = this.data.product || {}
    if (!product.id || this.data.unavailableProduct) {
      return {
        title: "宝藏已经离开地图",
        path: "/pages/treasure/treasure"
      }
    }

    const activeSubject = activeSubjectService.getActiveSubject()
    const isStoreSubject = activeSubjectService.isStoreSubject(activeSubject)
    const title = isStoreSubject && product.title
      ? `${activeSubject.subjectName || "我的店铺"}分享：${product.title}`
      : (product.canFormalRecommend && product.title
        ? `我真实评价后推荐：${product.title}`
        : (product.title ? `我发现了一个宝藏：${product.title}` : "我发现了一个宝藏商品"))
    return {
      title,
      path: this.buildProductSharePath(product),
      imageUrl: product.image || ""
    }
  },

  buyProduct() {
    if (this.data.loading || this.data.orderSubmitting) return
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

    const hasBuyableSku = !product.isMultiSku || product.skuList.some(item => item.canBuy)
    if (!hasBuyableSku || (product.hasStockLimit && product.stock <= 0)) {
      wx.showToast({
        title: "库存不足",
        icon: "none"
      })
      return
    }

    if (!this.ensureFcIdentity()) return
    this.setData({
      buySheetVisible: true,
      buyQuantity: 1,
      buyQuantityMax: product.isMultiSku ? 1 : this.getBuyQuantityMax(product),
      selectedSkuId: "",
      selectedSku: null,
      buyDisplayPrice: product.price,
      buyDisplayImage: product.image
    })
  },

  getBuyQuantityMax(product = this.data.product, selectedSku = this.data.selectedSku) {
    if (!product) return 1
    const caps = [99]
    if (product.isMultiSku) {
      if (!selectedSku) return 1
      if (selectedSku.hasStockLimit) caps.push(Math.max(1, this.normalizeNumber(selectedSku.stock, 1)))
    } else if (product.hasStockLimit) {
      caps.push(Math.max(1, this.normalizeNumber(product.stock, 1)))
    }
    if (product.purchaseLimitEnabled) {
      caps.push(Math.max(1, this.normalizeNumber(product.perOrderLimit, 1)))
      caps.push(Math.max(1, this.normalizeNumber(product.totalPurchaseLimit, 1)))
    }
    return Math.max(1, Math.min(...caps))
  },

  handleSkuSelect(event) {
    if (this.data.orderSubmitting) return
    const skuId = this.normalizeText(event.currentTarget.dataset.skuId)
    const product = this.data.product
    if (!product || !product.isMultiSku || !skuId) return

    const selectedSku = product.skuList.find(item => item.skuId === skuId)
    if (!selectedSku) return
    if (!selectedSku.canBuy) {
      wx.showToast({ title: "该规格库存不足", icon: "none" })
      return
    }

    this.setData({
      selectedSkuId: selectedSku.skuId,
      selectedSku,
      buyDisplayPrice: selectedSku.price || product.price,
      buyDisplayImage: selectedSku.image || product.image,
      buyQuantity: 1,
      buyQuantityMax: this.getBuyQuantityMax(product, selectedSku)
    })
  },

  handleBuyQuantityChange(event) {
    if (this.data.orderSubmitting) return
    const delta = Number(event.currentTarget.dataset.delta || 0)
    if (!delta) return

    const max = this.getBuyQuantityMax()
    const next = Math.min(max, Math.max(1, this.normalizeNumber(this.data.buyQuantity, 1) + delta))
    if (next === this.data.buyQuantity) return
    this.setData({ buyQuantity: next })
  },

  closeBuySheet() {
    if (this.data.orderSubmitting) return
    this.setData({ buySheetVisible: false })
  },

  stopBuySheetTap() {},

  async confirmBuyProduct() {
    if (this.data.loading || this.data.orderSubmitting) return

    const product = this.data.product
    if (!product) return

    if (product.status !== "onshelf") {
      this.setData({ buySheetVisible: false })
      wx.showToast({ title: "这件商品暂未上架", icon: "none" })
      return
    }

    const selectedSku = product.isMultiSku ? this.data.selectedSku : null
    if (product.isMultiSku && !selectedSku) {
      wx.showToast({ title: "请先选择规格", icon: "none" })
      return
    }

    if ((selectedSku && selectedSku.hasStockLimit && selectedSku.stock <= 0) ||
      (!product.isMultiSku && product.hasStockLimit && product.stock <= 0)) {
      this.setData({ buySheetVisible: false })
      wx.showToast({ title: "库存不足", icon: "none" })
      return
    }

    if (!this.ensurePurchaseIdentity()) return

    const guestId = this.normalizeText(wx.getStorageSync("guest_id"))
    const fcId = guestId ? "" : this.normalizeText(wx.getStorageSync("fc_id"))
    const nickname = wx.getStorageSync("fc_nickname") || ""

    const orderNo = this.buildOrderNo()
    const orderType = this.normalizeProductOrderType(product)
    const deliveryType = this.normalizeOrderDeliveryType(product, orderType)
    const isVerifyOrder = orderType === "verify"
    const verifyCode = isVerifyOrder ? this.buildVerifyCode(orderNo) : ""
    const now = new Date()
    const quantity = Math.min(
      this.getBuyQuantityMax(product, selectedSku),
      Math.max(1, this.normalizeNumber(this.data.buyQuantity, 1))
    )
    const unitPrice = this.normalizePriceNumber(selectedSku ? selectedSku.price : product.price)
    const orderAmount = Number((unitPrice * quantity).toFixed(2))
    const safeOrderImage = selectedSku && selectedSku.image
      ? this.getSafeStoredImage(selectedSku.image)
      : this.getSafeOrderSnapshotImage(product)
    const productSubtitle = selectedSku
      ? `${selectedSku.label}${selectedSku.specNote ? ` · ${selectedSku.specNote}` : ""}`
      : (product.sub || "统一规格")

    const orderData = {
      order_no: orderNo,
      user_fc_id: fcId,
      user_guest_id: guestId,
      buyer_identity_type: fcId ? "fc" : "guest",
      buyer_identity_id: fcId || guestId,
      user_nickname: nickname,
      store_id: product.storeId || "",
      merchant_id: product.merchantId || product.storeId || "",
      shop_name: product.shopName || "我的店铺",
      product_id: product.id || "",
      product_title: product.title || "未命名商品",
      product_subtitle: productSubtitle,
      product_image: safeOrderImage,
      product_intro: product.desc || "",
      order_amount: orderAmount,
      unit_price: unitPrice,
      quantity,
      sku_id: selectedSku ? selectedSku.skuId : "",
      skuId: selectedSku ? selectedSku.skuId : "",
      sku_label: selectedSku ? selectedSku.label : "",
      skuLabel: selectedSku ? selectedSku.label : "",
      sku_snapshot: selectedSku ? {
        sku_id: selectedSku.skuId,
        label: selectedSku.label,
        price: unitPrice,
        image: safeOrderImage,
        spec_note: selectedSku.specNote || "",
        weight: selectedSku.weight || "",
        weight_unit: selectedSku.weightUnit || ""
      } : null,
      currency: "CNY",
      delivery_type: deliveryType,
      deliveryType,
      order_type: orderType,
      orderType,
      order_status: isVerifyOrder ? "to_verify" : "to_ship",
      orderStatus: isVerifyOrder ? "to_verify" : "to_ship",
      shipping_status: isVerifyOrder ? "none" : "pending",
      shippingStatus: isVerifyOrder ? "none" : "pending",
      verify_status: isVerifyOrder ? "unused" : "none",
      verifyStatus: isVerifyOrder ? "unused" : "none",
      refund_status: "none",
      verifyCode,
      verify_code: verifyCode,
      confirmCode: verifyCode,
      confirm_code: verifyCode,
      created_at: now,
      updated_at: now,
      source_page: "product",
      source_type: "buy_now"
    }

    this.setData({ orderSubmitting: true })

    wx.showLoading({
      title: "正在创建订单",
      mask: true
    })

    try {
      const res = await wx.cloud.callFunction({
        name: "create_goods_order",
        data: {
          productDocId: product.cloudId || "",
          skuId: selectedSku ? selectedSku.skuId : "",
          quantity,
          orderData
        }
      })
      const result = res && res.result ? res.result : null
      if (!result || result.ok !== true) {
        const orderError = new Error((result && result.message) || "下单失败")
        orderError.code = result && result.code
        throw orderError
      }
      wx.setStorageSync("fc_has_unread_message", true)

      const orderId = String(result.orderId || result.orderNo || orderNo)
      this.setData({ buySheetVisible: false })

      wx.showToast({
        title: "订单已创建",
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
        title: this.normalizeText(error && error.message) || "下单失败",
        icon: "none"
      })
    } finally {
      wx.hideLoading()
      this.setData({ orderSubmitting: false })
      this.loadProduct(this.data.id)
    }
  },

  ensureFcIdentity(message) {
    const fcId = this.normalizeText(wx.getStorageSync("fc_id"))
    const forceVisitorMode = userStateService.isForceVisitorMode()
    if (fcId && !forceVisitorMode) return true

    userStateService.showRegisterGuide({
      content: ""
    })

    return false
  },

  ensurePurchaseIdentity() {
    const guestId = this.normalizeText(wx.getStorageSync("guest_id"))
    const fcId = guestId ? "" : this.normalizeText(wx.getStorageSync("fc_id"))
    const forceVisitorMode = userStateService.isForceVisitorMode()
    if ((fcId || guestId) && !forceVisitorMode) return true
    userStateService.showRegisterGuide({ content: "" })
    return false
  },

  ensureRealnameVerified() {
    if (this.data.isRealnameVerified) return true
    this.showRealnameGuideModal()
    return false
  },

  showRealnameGuideModal() {
    wx.showModal({
      title: "需要完成实名",
      content: "完成实名后，评价、推荐值和正式推荐收益才会生效。手机号绑定只是账号安全能力，不等于实名。",
      confirmText: "去实名",
      cancelText: "稍后",
      success: (res) => {
        if (res.confirm) {
          wx.navigateTo({
            url: "/pkg/base/account_security/account_security"
          })
        }
      }
    })
  }
})
