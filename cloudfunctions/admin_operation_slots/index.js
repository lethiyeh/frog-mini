const cloud = require("wx-server-sdk")

const SLOT_COLLECTION = "fc_operation_slots"
const ADMIN_FC_IDS = ["FC-000001"]
const DEFAULT_LIMIT = 50
const MAX_LIMIT = 100
const ALLOWED_STATUS = ["draft", "active", "paused", "expired"]

let db = null
let cloudReady = false

function initCloud() {
  if (!cloudReady) {
    cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
    cloudReady = true
  }
}

function getDb() {
  initCloud()

  if (!db) {
    db = cloud.database()
  }

  return db
}

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeLimit(value) {
  const num = Number(value || DEFAULT_LIMIT)
  if (!Number.isFinite(num) || num <= 0) return DEFAULT_LIMIT
  return Math.min(Math.floor(num), MAX_LIMIT)
}

function normalizePriority(value) {
  const num = Number(value || 1)
  if (!Number.isFinite(num)) return 1
  return Math.floor(num)
}

function normalizeStatus(value, fallback = "draft") {
  const status = normalizeText(value).toLowerCase()
  if (ALLOWED_STATUS.includes(status)) return status
  return fallback
}

function normalizeLabel(value) {
  const label = normalizeText(value)
  if (label.includes("广告")) return "赞助商广告"
  return label
}

function fail(code, message, detail = "") {
  return {
    ok: false,
    success: false,
    code,
    message,
    detail: normalizeText(detail),
    data: null
  }
}

function successAction(action, message, data = {}) {
  return {
    ok: true,
    success: true,
    code: "OK",
    action,
    message,
    ...data
  }
}

function healthCheck() {
  return {
    ok: true,
    success: true,
    code: "OK",
    action: "healthCheck",
    message: "admin_operation_slots alive"
  }
}

function ensureAdmin(adminFcId) {
  const safeAdminFcId = normalizeText(adminFcId)

  if (!safeAdminFcId || !ADMIN_FC_IDS.includes(safeAdminFcId)) {
    return fail("NO_PERMISSION", "无管理员权限")
  }

  return null
}

function normalizeSlot(item) {
  return {
    slotDocId: normalizeText(item._id),
    slot_type: normalizeText(item.slot_type),
    slot_title: normalizeText(item.slot_title),
    label: normalizeText(item.label),
    display_title: normalizeText(item.display_title),
    display_subtitle: normalizeText(item.display_subtitle),
    image_url: normalizeText(item.image_url),
    image_file_id: normalizeText(item.image_file_id),
    target_type: normalizeText(item.target_type || "none"),
    target_id: normalizeText(item.target_id),
    sponsor_merchant_id: normalizeText(item.sponsor_merchant_id),
    status: normalizeStatus(item.status, "draft"),
    start_at: item.start_at || "",
    end_at: item.end_at || "",
    priority: normalizePriority(item.priority),
    source: normalizeText(item.source),
    created_by: normalizeText(item.created_by),
    created_at: item.created_at || null,
    updated_at: item.updated_at || null
  }
}

function buildSlotData(slot, adminFcId, database) {
  const safeSlot = slot && typeof slot === "object" ? slot : {}
  const now = database.serverDate()

  return {
    slot_type: normalizeText(safeSlot.slot_type),
    slot_title: normalizeText(safeSlot.slot_title),
    label: normalizeLabel(safeSlot.label),
    display_title: normalizeText(safeSlot.display_title),
    display_subtitle: normalizeText(safeSlot.display_subtitle),
    image_url: normalizeText(safeSlot.image_url),
    image_file_id: normalizeText(safeSlot.image_file_id),
    target_type: normalizeText(safeSlot.target_type) || "none",
    target_id: normalizeText(safeSlot.target_id),
    sponsor_merchant_id: normalizeText(safeSlot.sponsor_merchant_id),
    status: normalizeStatus(safeSlot.status, "draft"),
    start_at: safeSlot.start_at || "",
    end_at: safeSlot.end_at || "",
    priority: normalizePriority(safeSlot.priority),
    source: "admin_manual",
    created_by: adminFcId,
    created_at: now,
    updated_at: now
  }
}

async function listSlots(event) {
  try {
    const database = getDb()
    const limit = normalizeLimit(event.limit)
    const where = {}
    const slotType = normalizeText(event.slotType || event.slot_type)
    const status = normalizeText(event.status).toLowerCase()

    if (slotType) {
      where.slot_type = slotType
    }

    if (status) {
      where.status = status
    }

    const res = await database.collection(SLOT_COLLECTION)
      .where(where)
      .orderBy("created_at", "desc")
      .limit(limit)
      .get()

    const rawList = Array.isArray(res.data) ? res.data : []
    const list = rawList.map(normalizeSlot)

    return {
      ok: true,
      success: true,
      code: "OK",
      action: "listSlots",
      message: "OK",
      count: list.length,
      list,
      data: {
        action: "listSlots",
        collection: SLOT_COLLECTION,
        filters: {
          slotType,
          status
        },
        limit,
        total: list.length,
        items: list
      }
    }
  } catch (error) {
    console.error("[admin_operation_slots] listSlots catch:", error && error.message)
    return fail(
      "DB_ERROR",
      "数据库操作失败",
      String(error && error.message ? error.message : error)
    )
  }
}

async function createSlot(event, adminFcId) {
  try {
    const database = getDb()
    const slotData = buildSlotData(event.slot, adminFcId, database)

    if (!slotData.slot_type) {
      return fail("MISSING_SLOT_TYPE", "缺少运营位类型")
    }

    if (!slotData.display_title) {
      return fail("MISSING_DISPLAY_TITLE", "缺少展示标题")
    }

    const res = await database.collection(SLOT_COLLECTION).add({
      data: slotData
    })

    const slotDocId = normalizeText(res._id || res.id)

    return successAction("createSlot", "运营位已创建", {
      slotDocId,
      data: {
        slotDocId,
        collection: SLOT_COLLECTION
      }
    })
  } catch (error) {
    console.error("[admin_operation_slots] createSlot catch:", error && error.message)
    return fail(
      "DB_ERROR",
      "数据库操作失败",
      String(error && error.message ? error.message : error)
    )
  }
}

async function updateSlotStatus(event, adminFcId) {
  try {
    const slotDocId = normalizeText(event.slotDocId || event._id)
    const status = normalizeText(event.status).toLowerCase()

    if (!slotDocId) {
      return fail("MISSING_SLOT_DOC_ID", "缺少运营位记录 ID")
    }

    if (!ALLOWED_STATUS.includes(status)) {
      return fail("INVALID_STATUS", "运营位状态不支持")
    }

    const database = getDb()
    const res = await database.collection(SLOT_COLLECTION)
      .doc(slotDocId)
      .update({
        data: {
          status,
          updated_at: database.serverDate(),
          updated_by: adminFcId
        }
      })

    return successAction("updateSlotStatus", "运营位状态已更新", {
      data: {
        slotDocId,
        status,
        updated: res && res.stats ? res.stats.updated : res && res.updated
      }
    })
  } catch (error) {
    console.error("[admin_operation_slots] updateSlotStatus catch:", error && error.message)
    return fail(
      "DB_ERROR",
      "数据库操作失败",
      String(error && error.message ? error.message : error)
    )
  }
}

exports.main = async (event = {}) => {
  try {
    const action = normalizeText(event.action)
    const adminFcId = normalizeText(event.adminFcId)

    console.log("[admin_operation_slots] request:", {
      action,
      adminFcId
    })

    if (action === "healthCheck") {
      return healthCheck()
    }

    if (action !== "listSlots" && action !== "createSlot" && action !== "updateSlotStatus") {
      return fail("UNSUPPORTED_ACTION", "当前版本只支持 healthCheck / listSlots / createSlot / updateSlotStatus")
    }

    const adminError = ensureAdmin(adminFcId)
    if (adminError) return adminError

    if (action === "listSlots") {
      return await listSlots(event)
    }

    if (action === "createSlot") {
      return await createSlot(event, adminFcId)
    }

    return await updateSlotStatus(event, adminFcId)
  } catch (error) {
    console.error("[admin_operation_slots] catch:", error && error.message)
    return fail(
      "DB_ERROR",
      "数据库操作失败",
      String(error && error.stack ? error.stack : error)
    )
  }
}
