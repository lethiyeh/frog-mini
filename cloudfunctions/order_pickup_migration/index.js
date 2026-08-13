const cloud = require("wx-server-sdk")

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const ORDERS_COLLECTION = "orders"
const GOODS_COLLECTION = "fc_goods"
const MIGRATION_LOGS_COLLECTION = "fc_order_migration_logs"
const DEFAULT_PAGE_SIZE = 100
const DEFAULT_MAX_SCAN = 1000
const MAX_SCAN_LIMIT = 5000
const MAX_CANDIDATES = 50
const MIGRATION_FROM = "physical_to_pickup_verify"

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeLower(value) {
  return normalizeText(value).toLowerCase()
}

function normalizeNumber(value, fallback) {
  const num = Number(value)
  return Number.isFinite(num) ? num : fallback
}

function pickText(item, keys) {
  for (let i = 0; i < keys.length; i += 1) {
    const value = normalizeText(item && item[keys[i]])
    if (value) return value
  }

  return ""
}

function pickProductId(order) {
  return pickText(order, ["product_id", "productId", "goods_id", "goodsId"])
}

function getOrderId(order) {
  return normalizeText(
    order &&
    (
      order._id ||
      order.id ||
      order.order_id ||
      order.orderId ||
      order.order_no ||
      order.orderNo
    )
  )
}

function getOrderDocId(order) {
  return normalizeText(order && order._id)
}

function isDoneStatus(order) {
  const orderStatus = normalizeLower(order.order_status || order.orderStatus || order.status)
  const shippingStatus = normalizeLower(order.shipping_status || order.shippingStatus)
  const verifyStatus = normalizeLower(order.verify_status || order.verifyStatus)

  return ["done", "completed", "finished", "received", "已完成"].includes(orderStatus) ||
    shippingStatus === "received" ||
    verifyStatus === "verified"
}

function isRefundStatus(order) {
  const refundStatus = normalizeLower(order.refund_status || order.refundStatus || order.after_sale_status || order.afterSaleStatus)
  const orderStatus = normalizeLower(order.order_status || order.orderStatus || order.status)

  return ["refunded", "refunding", "已退款"].includes(refundStatus) ||
    ["refunded", "refunding", "已退款"].includes(orderStatus)
}

function isCanceledStatus(order) {
  const orderStatus = normalizeLower(order.order_status || order.orderStatus || order.status)

  return ["canceled", "cancelled", "closed", "已取消", "已关闭"].includes(orderStatus)
}

function isUnpaidStatus(order) {
  const orderStatus = normalizeLower(order.order_status || order.orderStatus || order.status)
  const payStatus = normalizeLower(order.pay_status || order.payStatus || order.payment_status || order.paymentStatus)

  return ["to_pay", "unpaid", "pending_pay"].includes(orderStatus) ||
    ["unpaid", "pending", "pending_pay"].includes(payStatus)
}

function isActivityOrder(order) {
  const productType = normalizeLower(
    order.productType ||
    order.product_type ||
    order.goods_type ||
    order.goodsType ||
    order.order_category ||
    order.orderCategory ||
    order.source_type ||
    order.sourceType
  )

  return ["offline_activity", "activity", "ticket", "event"].includes(productType)
}

function isFastDeliveryLikeOrder(order) {
  const orderType = normalizeLower(order.order_type || order.orderType || "physical")
  const orderStatus = normalizeLower(order.order_status || order.orderStatus || order.status)
  const shippingStatus = normalizeLower(order.shipping_status || order.shippingStatus)

  return orderType === "physical" &&
    orderStatus === "to_ship" &&
    shippingStatus === "pending"
}

function shouldSkipOrder(order) {
  return isDoneStatus(order) ||
    isRefundStatus(order) ||
    isCanceledStatus(order) ||
    isUnpaidStatus(order) ||
    isActivityOrder(order)
}

function isDeletedGoods(goods) {
  const status = normalizeLower(goods && goods.status)
  const lifecycleStatus = normalizeLower(goods && (goods.lifecycle_status || goods.lifecycleStatus))

  return !!goods &&
    (
      goods.is_deleted === true ||
      goods.isDeleted === true ||
      status === "deleted" ||
      lifecycleStatus === "deleted"
    )
}

function isPickupGoods(goods) {
  const deliveryType = normalizeLower(goods && (goods.delivery_type || goods.deliveryType))
  return deliveryType === "pickup" || deliveryType === "self_pickup"
}

function hasVerifyCode(order) {
  return !!normalizeText(
    order.verifyCode ||
    order.verify_code ||
    order.confirmCode ||
    order.confirm_code
  )
}

function pickVerifyCode(order) {
  return normalizeText(
    order.verifyCode ||
    order.verify_code ||
    order.confirmCode ||
    order.confirm_code
  )
}

function generateVerifyCode() {
  return String(Math.floor(100000 + Math.random() * 900000))
}

function isPaymentUncertain(order) {
  const payStatus = normalizeLower(order.pay_status || order.payStatus || order.payment_status || order.paymentStatus)
  const paidAt = order.paid_at || order.paidAt || order.pay_time || order.payTime

  return !payStatus && !paidAt
}

function buildSuggestedPatch(goodsDeliveryType, order) {
  const verifyCode = pickVerifyCode(order)

  return {
    delivery_type: goodsDeliveryType || "pickup",
    deliveryType: goodsDeliveryType || "pickup",
    order_type: "verify",
    orderType: "verify",
    order_status: "to_verify",
    orderStatus: "to_verify",
    verify_status: "unused",
    verifyStatus: "unused",
    shipping_status: "none",
    shippingStatus: "none",
    verifyCode: verifyCode || "GENERATE_ON_EXECUTE",
    verify_code: verifyCode || "GENERATE_ON_EXECUTE",
    confirmCode: verifyCode || "GENERATE_ON_EXECUTE",
    confirm_code: verifyCode || "GENERATE_ON_EXECUTE",
    migratedFrom: MIGRATION_FROM,
    migratedAt: "GENERATE_ON_EXECUTE"
  }
}

function buildExecutePatch(order, migratedAt) {
  const verifyCode = pickVerifyCode(order) || generateVerifyCode()

  return {
    delivery_type: "pickup",
    deliveryType: "pickup",
    order_type: "verify",
    orderType: "verify",
    order_status: "to_verify",
    orderStatus: "to_verify",
    verify_status: "unused",
    verifyStatus: "unused",
    shipping_status: "none",
    shippingStatus: "none",
    verifyCode,
    verify_code: verifyCode,
    confirmCode: verifyCode,
    confirm_code: verifyCode,
    migratedFrom: MIGRATION_FROM,
    migratedAt
  }
}

function buildOrderSnapshot(order) {
  return {
    delivery_type: order.delivery_type,
    deliveryType: order.deliveryType,
    order_type: order.order_type,
    orderType: order.orderType,
    order_status: order.order_status,
    orderStatus: order.orderStatus,
    status: order.status,
    verify_status: order.verify_status,
    verifyStatus: order.verifyStatus,
    shipping_status: order.shipping_status,
    shippingStatus: order.shippingStatus,
    verifyCode: order.verifyCode,
    verify_code: order.verify_code,
    confirmCode: order.confirmCode,
    confirm_code: order.confirm_code,
    migratedFrom: order.migratedFrom,
    migratedAt: order.migratedAt
  }
}

function buildCandidate(order, goods) {
  const goodsDeliveryType = normalizeText(goods.delivery_type || goods.deliveryType)

  return {
    orderDocId: getOrderDocId(order),
    orderId: getOrderId(order),
    productId: pickProductId(order),
    productTitle: normalizeText(order.product_title || order.productTitle || order.title || goods.title || goods.name),
    currentOrderType: normalizeText(order.order_type || order.orderType || "physical"),
    currentOrderStatus: normalizeText(order.order_status || order.orderStatus || order.status),
    currentShippingStatus: normalizeText(order.shipping_status || order.shippingStatus),
    currentVerifyStatus: normalizeText(order.verify_status || order.verifyStatus),
    goodsDeliveryType,
    hasVerifyCode: hasVerifyCode(order),
    suggestedPatch: buildSuggestedPatch(goodsDeliveryType, order)
  }
}

async function fetchOrdersPage(skip, limit) {
  const res = await db.collection(ORDERS_COLLECTION)
    .skip(skip)
    .limit(limit)
    .get()

  return Array.isArray(res.data) ? res.data : []
}

async function findGoodsById(productId, goodsCache) {
  const safeId = normalizeText(productId)
  if (!safeId) return null
  if (Object.prototype.hasOwnProperty.call(goodsCache, safeId)) return goodsCache[safeId]

  const fields = ["id", "goods_id", "_id"]

  for (let i = 0; i < fields.length; i += 1) {
    try {
      const res = await db.collection(GOODS_COLLECTION)
        .where({
          [fields[i]]: safeId
        })
        .limit(1)
        .get()

      const list = Array.isArray(res.data) ? res.data : []
      if (list.length) {
        goodsCache[safeId] = list[0]
        return list[0]
      }
    } catch (error) {
      // Continue compatible lookup.
    }
  }

  try {
    const docRes = await db.collection(GOODS_COLLECTION).doc(safeId).get()
    if (docRes && docRes.data) {
      goodsCache[safeId] = docRes.data
      return docRes.data
    }
  } catch (error) {
    // No-op; missing goods are counted by caller.
  }

  goodsCache[safeId] = null
  return null
}

async function runDryRun(event) {
  const maxScan = Math.min(
    Math.max(normalizeNumber(event.maxScan, DEFAULT_MAX_SCAN), 1),
    MAX_SCAN_LIMIT
  )
  const pageSize = Math.min(
    Math.max(normalizeNumber(event.pageSize, DEFAULT_PAGE_SIZE), 1),
    DEFAULT_PAGE_SIZE
  )
  const goodsCache = {}
  const candidates = []
  let totalScanned = 0
  let candidateCount = 0
  let missingGoodsCount = 0
  let deletedGoodsCount = 0
  let uncertainPaymentCount = 0

  while (totalScanned < maxScan) {
    const page = await fetchOrdersPage(totalScanned, Math.min(pageSize, maxScan - totalScanned))
    if (!page.length) break

    for (let i = 0; i < page.length; i += 1) {
      const order = page[i]
      totalScanned += 1

      if (shouldSkipOrder(order) || !isFastDeliveryLikeOrder(order)) continue

      if (isPaymentUncertain(order)) {
        uncertainPaymentCount += 1
      }

      const productId = pickProductId(order)
      const goods = await findGoodsById(productId, goodsCache)

      if (!goods) {
        missingGoodsCount += 1
        continue
      }

      if (isDeletedGoods(goods)) {
        deletedGoodsCount += 1
        continue
      }

      if (!isPickupGoods(goods)) continue

      candidateCount += 1
      if (candidates.length < MAX_CANDIDATES) {
        candidates.push(buildCandidate(order, goods))
      }
    }

    if (page.length < pageSize || totalScanned >= maxScan) break
  }

  return {
    ok: true,
    mode: "dryRun",
    totalScanned,
    candidateCount,
    missingGoodsCount,
    deletedGoodsCount,
    uncertainPaymentCount,
    candidates,
    migrationLogDesign: {
      collection: MIGRATION_LOGS_COLLECTION,
      fields: [
        "orderDocId",
        "orderId",
        "productId",
        "before",
        "after",
        "migratedFrom",
        "migratedAt",
        "operator",
        "dryRunId"
      ]
    }
  }
}

async function writeMigrationLog(logData) {
  return db.collection(MIGRATION_LOGS_COLLECTION).add({
    data: logData
  })
}

async function markMigrationLog(logId, patch) {
  if (!logId) return

  await db.collection(MIGRATION_LOGS_COLLECTION).doc(logId).update({
    data: patch
  })
}

async function migrateCandidate(order, goods) {
  const migratedAt = new Date()
  const candidate = buildCandidate(order, goods)
  const orderDocId = getOrderDocId(order)
  const before = buildOrderSnapshot(order)
  const after = buildExecutePatch(order, migratedAt)
  const baseLog = {
    orderDocId,
    orderId: candidate.orderId,
    productId: candidate.productId,
    productTitle: candidate.productTitle,
    before,
    after,
    migratedFrom: MIGRATION_FROM,
    migratedAt,
    operator: "order_pickup_migration",
    dryRunMatched: true
  }

  if (!orderDocId) {
    return {
      ok: false,
      failed: {
        orderDocId,
        orderId: candidate.orderId,
        productId: candidate.productId,
        productTitle: candidate.productTitle,
        reason: "missing_order_doc_id"
      }
    }
  }

  let logId = ""

  try {
    const logRes = await writeMigrationLog({
      ...baseLog,
      status: "pending"
    })
    logId = normalizeText(logRes && logRes._id)
  } catch (error) {
    return {
      ok: false,
      failed: {
        orderDocId,
        orderId: candidate.orderId,
        productId: candidate.productId,
        productTitle: candidate.productTitle,
        reason: "migration_log_create_failed",
        message: error && error.message ? error.message : String(error)
      }
    }
  }

  try {
    await db.collection(ORDERS_COLLECTION).doc(orderDocId).update({
      data: after
    })

    let logStatus = "success"
    try {
      await markMigrationLog(logId, {
        status: "success",
        updatedAt: new Date()
      })
    } catch (logError) {
      logStatus = "success_log_update_failed"
    }

    return {
      ok: true,
      migrated: {
        orderDocId,
        orderId: candidate.orderId,
        productId: candidate.productId,
        productTitle: candidate.productTitle,
        verifyCode: after.verifyCode,
        logId,
        logStatus
      }
    }
  } catch (error) {
    const message = error && error.message ? error.message : String(error)

    try {
      await markMigrationLog(logId, {
        status: "failed",
        failedAt: new Date(),
        failReason: message
      })
    } catch (logError) {
      // Keep the original update failure as the primary failure.
    }

    return {
      ok: false,
      failed: {
        orderDocId,
        orderId: candidate.orderId,
        productId: candidate.productId,
        productTitle: candidate.productTitle,
        reason: "order_update_failed",
        message,
        logId
      }
    }
  }
}

async function runExecute(event) {
  if (event.confirm !== true) {
    return {
      ok: false,
      mode: "execute",
      message: "execute 需要 confirm: true"
    }
  }

  const maxScan = Math.min(
    Math.max(normalizeNumber(event.maxScan, DEFAULT_MAX_SCAN), 1),
    MAX_SCAN_LIMIT
  )
  const pageSize = Math.min(
    Math.max(normalizeNumber(event.pageSize, DEFAULT_PAGE_SIZE), 1),
    DEFAULT_PAGE_SIZE
  )
  const goodsCache = {}
  const migrated = []
  const failed = []
  let totalScanned = 0
  let candidateCount = 0
  let skippedCount = 0
  let deletedGoodsCount = 0
  let missingGoodsCount = 0

  while (totalScanned < maxScan) {
    const page = await fetchOrdersPage(totalScanned, Math.min(pageSize, maxScan - totalScanned))
    if (!page.length) break

    for (let i = 0; i < page.length; i += 1) {
      const order = page[i]
      totalScanned += 1

      if (shouldSkipOrder(order) || !isFastDeliveryLikeOrder(order)) {
        skippedCount += 1
        continue
      }

      const productId = pickProductId(order)
      const goods = await findGoodsById(productId, goodsCache)

      if (!goods) {
        missingGoodsCount += 1
        skippedCount += 1
        continue
      }

      if (isDeletedGoods(goods)) {
        deletedGoodsCount += 1
        skippedCount += 1
        continue
      }

      if (!isPickupGoods(goods)) {
        skippedCount += 1
        continue
      }

      candidateCount += 1
      const result = await migrateCandidate(order, goods)

      if (result.ok) {
        migrated.push(result.migrated)
      } else {
        failed.push(result.failed)
      }
    }

    if (page.length < pageSize || totalScanned >= maxScan) break
  }

  return {
    ok: true,
    mode: "execute",
    totalScanned,
    candidateCount,
    migratedCount: migrated.length,
    skippedCount,
    failedCount: failed.length,
    missingGoodsCount,
    deletedGoodsCount,
    migrated,
    failed
  }
}

exports.main = async event => {
  const mode = normalizeText(event && event.mode) || "dryRun"

  if (mode !== "dryRun" && mode !== "execute") {
    return {
      ok: false,
      mode,
      message: "当前版本只支持 dryRun 或 execute。"
    }
  }

  try {
    if (mode === "execute") {
      return await runExecute(event || {})
    }

    return await runDryRun(event || {})
  } catch (error) {
    return {
      ok: false,
      mode,
      message: error && error.message ? error.message : String(error)
    }
  }
}
