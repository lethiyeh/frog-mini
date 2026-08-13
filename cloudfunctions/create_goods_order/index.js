const cloud = require("wx-server-sdk")

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const GOODS_COLLECTION = "fc_goods"
const ORDERS_COLLECTION = "orders"
const REALNAME_COLLECTION = "fc_realname_verifications"
const PROFILE_COLLECTION = "fc_user_profiles"
const GUEST_PROFILE_COLLECTION = "fc_guest_profiles"
const PURCHASE_LIMIT_COUNTERS_COLLECTION = "fc_goods_purchase_limit_counters"
const RECOMMEND_LOGS_COLLECTION = "fc_goods_recommend_logs"
const RECOMMENDER_SHARE_RATE = 0.6
const PLATFORM_SHARE_RATE = 0.4
const RECOMMEND_ATTRIBUTION_VALID_MS = 7 * 24 * 60 * 60 * 1000

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value, fallback = 0) {
  const number = Number(value)
  return Number.isFinite(number) ? number : fallback
}

function normalizePrice(value) {
  return Number(Math.max(0, normalizeNumber(value, 0)).toFixed(2))
}

function normalizeStock(value) {
  return Math.max(0, Math.floor(normalizeNumber(value, 0)))
}

function normalizeStatus(value) {
  return normalizeText(value).toLowerCase().replace(/-/g, "_")
}

function isOnShelf(goods) {
  const status = normalizeStatus(goods.status || goods.goods_status || goods.goodsStatus)
  return !status || ["onshelf", "on_shelf", "selling", "active", "published"].includes(status)
}

function hasStockLimit(source) {
  const value = source && source.stock
  return value !== undefined && value !== null && normalizeText(value) !== ""
}

function getSkuList(goods) {
  if (Array.isArray(goods.sku_list)) return goods.sku_list
  if (Array.isArray(goods.skuList)) return goods.skuList
  return []
}

function getSkuId(sku) {
  return normalizeText(sku && (sku.sku_id || sku.skuId || sku.id))
}

function getSkuLabel(sku) {
  return normalizeText(sku && (sku.label || sku.name || sku.spec_name || sku.specName || sku.spec))
}

function getImage(sku, goods) {
  return normalizeText(
    (sku && (sku.image || sku.image_url || sku.imageUrl)) ||
    goods.cover_url ||
    goods.coverUrl ||
    goods.image ||
    goods.cover
  )
}

function buildError(code, message) {
  const error = new Error(message)
  error.code = code
  return error
}

function buildPeriodKey(period, now = new Date()) {
  const chinaTime = new Date(now.getTime() + (8 * 60 * 60 * 1000))
  const year = chinaTime.getUTCFullYear()
  const month = String(chinaTime.getUTCMonth() + 1).padStart(2, "0")
  const day = String(chinaTime.getUTCDate()).padStart(2, "0")
  if (period === "daily") return `${year}-${month}-${day}`
  if (period === "monthly") return `${year}-${month}`
  return "lifetime"
}

function buildSafeDocId(value) {
  return normalizeText(value).replace(/[^0-9a-zA-Z_-]/g, "_").slice(0, 240)
}

function toTimestamp(value) {
  if (!value) return 0
  if (value instanceof Date) return value.getTime()
  if (typeof value.toDate === "function") return value.toDate().getTime()
  if (typeof value.toMillis === "function") return value.toMillis()
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? 0 : date.getTime()
}

function getRewardRate(goods) {
  const type = normalizeStatus(
    goods.reward_type ||
    goods.rewardType ||
    goods.recommend_reward_type ||
    goods.recommendRewardType
  )
  if (!["percent", "percentage", "rate", "ratio"].includes(type)) return 0
  return Math.min(100, Math.max(0, normalizeNumber(
    goods.bonus_amount ||
    goods.bonusAmount ||
    goods.reward_percent ||
    goods.rewardPercent ||
    goods.recommend_reward_percent ||
    goods.recommendRewardPercent,
    0
  )))
}

function getMerchantOwnerId(goods) {
  return normalizeText(
    goods.merchant_fc_id ||
    goods.merchantFcId ||
    goods.fc_id ||
    goods.fcId ||
    goods.merchant_id ||
    goods.merchantId ||
    goods.store_id ||
    goods.storeId
  )
}

async function buildIncomeSnapshot(transaction, goods, productId, buyerFcId, orderAmount) {
  const rewardRate = getRewardRate(goods)
  const configuredRewardPool = Number((orderAmount * rewardRate / 100).toFixed(2))
  let attribution = null

  if (buyerFcId && configuredRewardPool > 0) {
    const result = await transaction.collection(RECOMMEND_LOGS_COLLECTION)
      .where({
        productId,
        visitorFcId: buyerFcId,
        sourceType: "goods_order_share",
        touchStatus: "touched",
        convertStatus: "none"
      })
      .limit(20)
      .get()
    const list = Array.isArray(result && result.data) ? result.data : []
    attribution = list
      .filter(item => {
        const referrerFcId = normalizeText(item.referrerFcId || item.referrer_fc_id)
        const touchTime = toTimestamp(
          item.updatedAt || item.updated_at || item.createdAt || item.created_at
        )
        return (
          referrerFcId &&
          referrerFcId !== buyerFcId &&
          touchTime > 0 &&
          Date.now() - touchTime <= RECOMMEND_ATTRIBUTION_VALID_MS
        )
      })
      .sort((a, b) => (
        toTimestamp(b.updatedAt || b.updated_at || b.createdAt || b.created_at) -
        toTimestamp(a.updatedAt || a.updated_at || a.createdAt || a.created_at)
      ))[0] || null
  }

  const referrerFcId = normalizeText(
    attribution && (attribution.referrerFcId || attribution.referrer_fc_id)
  )
  const appliedRewardPool = referrerFcId ? configuredRewardPool : 0
  const recommenderIncome = Number((appliedRewardPool * RECOMMENDER_SHARE_RATE).toFixed(2))
  const platformIncome = Number((appliedRewardPool - recommenderIncome).toFixed(2))
  const merchantIncome = Number(Math.max(0, orderAmount - appliedRewardPool).toFixed(2))

  return {
    reward_type_snapshot: "percentage",
    reward_rate_snapshot: rewardRate,
    reward_pool_configured_snapshot: configuredRewardPool,
    reward_cost_amount: appliedRewardPool,
    reward_pool_snapshot: appliedRewardPool,
    platform_reward_income_snapshot: platformIncome,
    platform_reward_share_snapshot: PLATFORM_SHARE_RATE,
    link_owner_fc_id_snapshot: referrerFcId,
    link_owner_role_snapshot: referrerFcId ? "product_referrer" : "none",
    link_owner_income_snapshot: recommenderIncome,
    recommender_reward_share_snapshot: RECOMMENDER_SHARE_RATE,
    merchant_fc_id_snapshot: getMerchantOwnerId(goods),
    merchant_income_snapshot: merchantIncome,
    income_total_snapshot: Number(
      (merchantIncome + platformIncome + recommenderIncome).toFixed(2)
    ),
    touch_log_id_snapshot: normalizeText(attribution && attribution._id),
    attribution_source_snapshot: referrerFcId ? "goods_order_share" : "natural_purchase",
    income_status: "pending",
    income_arrived_at: null,
    income_invalid_at: null,
    income_invalid_reason: ""
  }
}

async function resolveBuyerIdentity(transaction, draft, openid) {
  const fcId = normalizeText(draft.user_fc_id || draft.userFcId)
  const guestId = normalizeText(draft.user_guest_id || draft.userGuestId || draft.guest_id || draft.guestId)
  if (fcId) {
    const result = await transaction.collection(PROFILE_COLLECTION).where({ _openid: normalizeText(openid), fc_id: fcId }).limit(1).get()
    const list = Array.isArray(result && result.data) ? result.data : []
    if (list.length) return { type: "fc", id: fcId, fcId, guestId: "" }
  }
  if (guestId) {
    const byOpenid = await transaction.collection(GUEST_PROFILE_COLLECTION).where({ openid: normalizeText(openid), guest_id: guestId }).limit(1).get()
    const list = Array.isArray(byOpenid && byOpenid.data) ? byOpenid.data : []
    if (list.length) return { type: "guest", id: guestId, fcId: "", guestId }
  }
  throw buildError("ACCOUNT_ID_MISMATCH", "当前账号身份已变化，请重新登录后再下单")
}

async function resolvePurchaseLimitIdentity(transaction, goods, buyer, openid) {
  const scope = normalizeText(goods.purchase_limit_scope || goods.purchaseLimitScope || "account")

  if (scope !== "verified_phone") {
    return {
      scope: "account",
      key: `${buyer.type}_${buyer.id}`,
      display: "同一账号"
    }
  }

  if (!buyer.fcId) throw buildError("REALNAME_REQUIRED", "该商品按实名手机号限购，请先完成实名认证")
  const result = await transaction.collection(REALNAME_COLLECTION)
    .where({
      fc_id: buyer.fcId,
      is_active: true,
      verify_status: "approved"
    })
    .limit(1)
    .get()
  const list = Array.isArray(result && result.data) ? result.data : []
  const record = list[0] || null
  const mobileHash = normalizeText(record && (record.mobile_hash || record.phone_hash))

  if (!mobileHash) {
    throw buildError("VERIFIED_PHONE_REQUIRED", "该商品按实名手机号限购，请先完成手机号实名确认")
  }

  return {
    scope: "verified_phone",
    key: `phone_${mobileHash}`,
    display: "同一实名手机号",
    openid: normalizeText(openid)
  }
}

exports.main = async event => {
  const wxContext = cloud.getWXContext()
  const productDocId = normalizeText(event && event.productDocId)
  const skuId = normalizeText(event && event.skuId)
  const quantity = Math.max(1, Math.floor(normalizeNumber(event && event.quantity, 1)))
  const draft = event && event.orderData && typeof event.orderData === "object" ? event.orderData : {}
  const orderNo = normalizeText(draft.order_no || draft.orderNo)
  const orderSortKey = `${String(Date.now()).padStart(13, "0")}_${orderNo}`

  if (!productDocId) {
    return { ok: false, code: "PRODUCT_ID_REQUIRED", message: "商品信息不完整" }
  }
  if (!orderNo) {
    return { ok: false, code: "ORDER_NO_REQUIRED", message: "订单编号缺失" }
  }

  try {
    const result = await db.runTransaction(async transaction => {
      try {
        const existing = await transaction.collection(ORDERS_COLLECTION).doc(orderNo).get()
        if (existing && existing.data) {
          return { orderId: orderNo, orderNo, duplicated: true }
        }
      } catch (error) {
        // The order does not exist yet.
      }

      let goods = null
      try {
        const goodsResult = await transaction.collection(GOODS_COLLECTION).doc(productDocId).get()
        goods = goodsResult && goodsResult.data
      } catch (error) {
        goods = null
      }

      if (!goods) throw buildError("PRODUCT_NOT_FOUND", "商品不存在或已删除")
      if (!isOnShelf(goods)) throw buildError("PRODUCT_OFF_SHELF", "商品已下架")
      const buyer = await resolveBuyerIdentity(transaction, draft, wxContext.OPENID)

      const purchaseLimitEnabled = goods.purchase_limit_enabled === true || goods.purchaseLimitEnabled === true
      const perOrderLimit = Math.max(1, Math.floor(normalizeNumber(
        goods.per_order_limit || goods.perOrderLimit,
        1
      )))
      const totalPurchaseLimit = Math.max(perOrderLimit, Math.floor(normalizeNumber(
        goods.total_purchase_limit || goods.totalPurchaseLimit,
        perOrderLimit
      )))
      const purchaseLimitPeriod = normalizeText(
        goods.purchase_limit_period || goods.purchaseLimitPeriod || "lifetime"
      )
      let purchaseLimitIdentity = null
      let purchaseLimitPeriodKey = ""
      let purchaseLimitCounterDocId = ""
      let purchaseLimitPurchasedQuantity = 0
      let purchaseLimitCounterCreatedAt = null

      if (purchaseLimitEnabled) {
        if (quantity > perOrderLimit) {
          throw buildError("PER_ORDER_LIMIT_EXCEEDED", `每单最多购买 ${perOrderLimit} 件`)
        }

        purchaseLimitIdentity = await resolvePurchaseLimitIdentity(
          transaction,
          goods,
          buyer,
          wxContext.OPENID
        )
        purchaseLimitPeriodKey = buildPeriodKey(purchaseLimitPeriod)
        purchaseLimitCounterDocId = buildSafeDocId([
          productDocId,
          purchaseLimitIdentity.key,
          purchaseLimitPeriodKey
        ].join("__"))

        try {
          const counterResult = await transaction.collection(PURCHASE_LIMIT_COUNTERS_COLLECTION)
            .doc(purchaseLimitCounterDocId)
            .get()
          purchaseLimitPurchasedQuantity = normalizeStock(
            counterResult && counterResult.data && counterResult.data.purchased_quantity
          )
          purchaseLimitCounterCreatedAt = counterResult && counterResult.data
            ? counterResult.data.created_at
            : null
        } catch (error) {
          purchaseLimitPurchasedQuantity = 0
        }

        if (purchaseLimitPurchasedQuantity + quantity > totalPurchaseLimit) {
          const remaining = Math.max(0, totalPurchaseLimit - purchaseLimitPurchasedQuantity)
          throw buildError(
            "TOTAL_PURCHASE_LIMIT_EXCEEDED",
            remaining > 0 ? `当前最多还可购买 ${remaining} 件` : "已达到该商品限购数量"
          )
        }
      }

      const skuList = getSkuList(goods)
      const skuMode = normalizeStatus(goods.sku_mode || goods.skuMode)
      const isMultiSku = skuMode === "multi" || skuMode === "multiple" || skuList.length > 0
      let selectedSku = null
      let nextSkuList = skuList

      if (isMultiSku) {
        if (!skuId) throw buildError("SKU_REQUIRED", "请选择商品规格")
        const skuIndex = skuList.findIndex(item => getSkuId(item) === skuId)
        if (skuIndex < 0) throw buildError("SKU_NOT_FOUND", "所选规格已不存在")

        selectedSku = skuList[skuIndex]
        const skuStatus = normalizeStatus(selectedSku.status)
        if (skuStatus && !["onshelf", "on_shelf", "selling", "active", "enabled"].includes(skuStatus)) {
          throw buildError("SKU_OFF_SHELF", "所选规格已下架")
        }
        if (hasStockLimit(selectedSku) && normalizeStock(selectedSku.stock) < quantity) {
          throw buildError("SKU_STOCK_NOT_ENOUGH", "所选规格库存不足")
        }

        nextSkuList = skuList.map((item, index) => {
          if (index !== skuIndex || !hasStockLimit(item)) return item
          return Object.assign({}, item, {
            stock: String(normalizeStock(item.stock) - quantity)
          })
        })
      }

      if (hasStockLimit(goods) && normalizeStock(goods.stock) < quantity) {
        throw buildError("STOCK_NOT_ENOUGH", "商品库存不足")
      }

      const unitPrice = selectedSku
        ? normalizePrice(selectedSku.price ?? selectedSku.sale_price ?? selectedSku.salePrice)
        : normalizePrice(goods.price ?? goods.sale_price ?? goods.salePrice)
      if (unitPrice <= 0) throw buildError("INVALID_PRICE", "商品价格无效")

      const now = db.serverDate()
      const skuLabel = selectedSku ? getSkuLabel(selectedSku) : ""
      const specNote = selectedSku
        ? normalizeText(selectedSku.spec_note || selectedSku.specNote || selectedSku.note)
        : normalizeText(goods.spec_note || goods.specNote || draft.product_subtitle)
      const weight = normalizeText(selectedSku ? selectedSku.weight : goods.weight)
      const weightUnit = normalizeText(
        selectedSku
          ? (selectedSku.weight_unit || selectedSku.weightUnit)
          : (goods.weight_unit || goods.weightUnit)
      )
      const salesUnit = normalizeText(goods.sales_unit || goods.salesUnit) || "件"
      const productImage = getImage(selectedSku, goods)
      const orderAmount = Number((unitPrice * quantity).toFixed(2))
      const incomeSnapshot = await buildIncomeSnapshot(
        transaction,
        goods,
        productDocId,
        buyer.id,
        orderAmount
      )
      const orderData = Object.assign({}, draft, {
        _openid: normalizeText(wxContext.OPENID),
        order_no: orderNo,
        order_sort_key: orderSortKey,
        buyer_identity_type: buyer.type,
        buyer_identity_id: buyer.id,
        user_fc_id: buyer.fcId,
        user_guest_id: buyer.guestId,
        product_id: normalizeText(goods.goods_id || goods.id || productDocId),
        store_id: normalizeText(goods.store_id || goods.storeId),
        merchant_id: normalizeText(goods.merchant_id || goods.merchantId || goods.store_id || goods.storeId),
        product_title: normalizeText(goods.title || goods.name || draft.product_title) || "未命名商品",
        product_subtitle: skuLabel
          ? `${skuLabel}${specNote ? ` · ${specNote}` : ""}`
          : (specNote || "统一规格"),
        product_image: productImage,
        unit_price: unitPrice,
        quantity,
        order_amount: orderAmount,
        sku_id: selectedSku ? getSkuId(selectedSku) : "",
        skuId: selectedSku ? getSkuId(selectedSku) : "",
        sku_label: skuLabel,
        skuLabel,
        spec_note_snapshot: specNote,
        weight_snapshot: weight,
        weight_unit_snapshot: weightUnit,
        sales_unit_snapshot: salesUnit,
        sku_snapshot: selectedSku ? {
          sku_id: getSkuId(selectedSku),
          label: skuLabel,
          price: unitPrice,
          image: productImage,
          spec_note: specNote,
          weight,
          weight_unit: weightUnit,
          sales_unit: salesUnit
        } : null,
        purchase_limit_identity_key: purchaseLimitIdentity ? purchaseLimitIdentity.key : "",
        purchase_limit_snapshot: purchaseLimitEnabled ? {
          enabled: true,
          scope: purchaseLimitIdentity.scope,
          scope_text: purchaseLimitIdentity.display,
          period: purchaseLimitPeriod,
          period_key: purchaseLimitPeriodKey,
          per_order_limit: perOrderLimit,
          total_purchase_limit: totalPurchaseLimit
        } : {
          enabled: false
        },
        ...incomeSnapshot,
        created_at: now,
        updated_at: now
      })
      delete orderData._id

      const goodsUpdate = {
        updated_at: now,
        updateTime: now
      }
      if (hasStockLimit(goods)) {
        goodsUpdate.stock = String(normalizeStock(goods.stock) - quantity)
      }
      if (isMultiSku) {
        goodsUpdate.sku_list = nextSkuList
      }

      await transaction.collection(GOODS_COLLECTION).doc(productDocId).update({
        data: goodsUpdate
      })
      if (purchaseLimitEnabled) {
        await transaction.collection(PURCHASE_LIMIT_COUNTERS_COLLECTION)
          .doc(purchaseLimitCounterDocId)
          .set({
            data: {
              product_doc_id: productDocId,
              product_id: normalizeText(goods.goods_id || goods.id || draft.product_id),
              identity_scope: purchaseLimitIdentity.scope,
              identity_key: purchaseLimitIdentity.key,
              period: purchaseLimitPeriod,
              period_key: purchaseLimitPeriodKey,
              purchased_quantity: purchaseLimitPurchasedQuantity + quantity,
              total_purchase_limit: totalPurchaseLimit,
              last_order_no: orderNo,
              updated_at: now,
              created_at: purchaseLimitCounterCreatedAt || now
            }
          })
      }
      await transaction.collection(ORDERS_COLLECTION).doc(orderNo).set({
        data: orderData
      })
      if (incomeSnapshot.touch_log_id_snapshot) {
        await transaction.collection(RECOMMEND_LOGS_COLLECTION)
          .doc(incomeSnapshot.touch_log_id_snapshot)
          .update({
            data: {
              convertStatus: "converted",
              convertedOrderNo: orderNo,
              convertedAt: now,
              updatedAt: now
            }
          })
      }

      return {
        orderId: orderNo,
        orderNo,
        duplicated: false,
        unitPrice,
        orderAmount,
        quantity,
        skuId: selectedSku ? getSkuId(selectedSku) : ""
      }
    })

    return Object.assign({ ok: true }, result)
  } catch (error) {
    console.error("create_goods_order failed", error)
    return {
      ok: false,
      code: normalizeText(error && error.code) || "CREATE_ORDER_FAILED",
      message: normalizeText(error && error.message) || "下单失败，请稍后重试"
    }
  }
}
