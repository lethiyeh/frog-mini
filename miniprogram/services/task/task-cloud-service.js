const CLOUD_PAGE_SIZE = 100
const TEMPLATE_CACHE_TTL = 10 * 60 * 1000
const TEMP_FILE_CACHE_TTL = 10 * 60 * 1000
const TEMPLATE_STORAGE_KEY = "fc_task_card_templates_cache_v1"

const templateStateCache = {
  expiresAt: 0,
  templateList: [],
  promise: null
}

const tempFilePathCache = Object.create(null)

function getSafeString(value) {
  if (value === undefined || value === null) {
    return ""
  }
  return String(value).trim()
}

function normalizeRoleValue(value) {
  return getSafeString(value).toLowerCase()
}

function isCloudFileId(value) {
  return /^cloud:\/\//.test(getSafeString(value))
}

function isPendingValue(value) {
  return normalizeRoleValue(value) === "pending"
}

function isActiveMerchantRecord(record) {
  if (!record || typeof record !== "object") {
    return false
  }

  if (record.is_active === true) {
    return true
  }

  return normalizeRoleValue(record.merchant_status) === "active"
}

function isHunterMerchantRecord(record) {
  const merchantKind = normalizeRoleValue(record && record.merchant_kind)
  const merchantType = normalizeRoleValue(record && record.merchant_type)

  return merchantKind === "hunter" || merchantType === "hunter"
}

function isMerchantStoreRecord(record) {
  if (!record || typeof record !== "object") {
    return false
  }

  if (isHunterMerchantRecord(record)) {
    return false
  }

  const merchantKind = normalizeRoleValue(record.merchant_kind)
  const merchantType = normalizeRoleValue(record.merchant_type)

  return Boolean(merchantKind || merchantType)
}

function normalizeCloudTemplateRecord(record) {
  if (!record || typeof record !== "object") {
    return null
  }

  const cardKey = getSafeString(record.card_key)
  if (!cardKey) {
    return null
  }

  return {
    id: getSafeString(record._id),
    cardKey,
    taskKey: getSafeString(record.task_key),
    moduleKey: getSafeString(record.module_key),
    groupKey: getSafeString(record.group_key),
    title: getSafeString(record.title),
    tone: getSafeString(record.tone),
    lockedText: getSafeString(record.locked_text),
    collectedText: getSafeString(record.collected_text),
    previewFileId: getSafeString(record.preview_file_id),
    previewUrl: getSafeString(record.preview_url),
    fullFileId: getSafeString(record.full_file_id),
    fullUrl: getSafeString(record.full_url),
    sort: Number(record.sort || 0),
    isActive: record.is_active !== false
  }
}

function normalizeCloudUserCardRecord(record) {
  if (!record || typeof record !== "object") {
    return null
  }

  const cardKey = getSafeString(record.card_key)
  if (!cardKey) {
    return null
  }

  return {
    id: getSafeString(record._id),
    cardKey,
    fcId: getSafeString(record.fc_id),
    taskKey: getSafeString(record.task_key),
    moduleKey: getSafeString(record.module_key),
    groupKey: getSafeString(record.group_key),
    isCollected: record.is_collected === true,
    isViewed: record.is_viewed === true,
    sourceType: getSafeString(record.source_type),
    sourceId: getSafeString(record.source_id),
    collectedAt: getSafeString(record.collected_at)
  }
}

async function fetchCloudList(db, collectionName, query = {}) {
  const safeName = getSafeString(collectionName)
  if (!safeName) {
    return []
  }

  const safeQuery = query && typeof query === "object" ? query : {}
  const hasQuery = Object.keys(safeQuery).length > 0

  let skip = 0
  let list = []

  while (true) {
    let request = db.collection(safeName)

    if (hasQuery) {
      request = request.where(safeQuery)
    }

    const res = await request
      .skip(skip)
      .limit(CLOUD_PAGE_SIZE)
      .get()

    const current = Array.isArray(res.data) ? res.data : []
    list = list.concat(current)

    if (current.length < CLOUD_PAGE_SIZE) {
      break
    }

    skip += current.length
  }

  return list
}

async function getTempUrlMap(fileIdList) {
  const now = Date.now()
  const safeList = Array.from(
    new Set(
      (fileIdList || [])
        .map(item => getSafeString(item))
        .filter(item => item && isCloudFileId(item) && !isPendingValue(item))
    )
  )

  if (!safeList.length) {
    return {}
  }

  const map = {}

  for (let i = 0; i < safeList.length; i += 1) {
    const fileID = safeList[i]
    const cached = tempFilePathCache[fileID] || null

    if (
      cached &&
      cached.path &&
      cached.expiresAt > now
    ) {
      map[fileID] = cached.path
      continue
    }

    try {
      const res = await wx.cloud.downloadFile({
        fileID
      })

      const tempFilePath = getSafeString(res && res.tempFilePath)

      if (fileID && tempFilePath) {
        map[fileID] = tempFilePath
        tempFilePathCache[fileID] = {
          path: tempFilePath,
          expiresAt: now + TEMP_FILE_CACHE_TTL
        }
      }
    } catch (error) {
      console.error("downloadFile failed:", {
        fileID,
        error
      })
    }
  }

  return map
}

async function attachTempUrlsToTemplateList(templateList) {
  const safeList = Array.isArray(templateList) ? templateList : []

  const fileIds = []
  safeList.forEach(item => {
    if (!item) return

    ;[
      item.previewUrl,
      item.previewFileId,
      item.fullUrl,
      item.fullFileId
    ].forEach(value => {
      if (isCloudFileId(value) && !isPendingValue(value)) {
        fileIds.push(value)
      }
    })
  })

  const tempUrlMap = await getTempUrlMap(fileIds)

  return safeList.map(item => {
    if (!item) return item

    const nextPreviewUrl = isCloudFileId(item.previewUrl)
      ? (tempUrlMap[item.previewUrl] || "")
      : item.previewUrl

    const nextPreviewFileId = isCloudFileId(item.previewFileId)
      ? (tempUrlMap[item.previewFileId] || "")
      : item.previewFileId

    const nextFullUrl = isCloudFileId(item.fullUrl)
      ? (tempUrlMap[item.fullUrl] || "")
      : item.fullUrl

    const nextFullFileId = isCloudFileId(item.fullFileId)
      ? (tempUrlMap[item.fullFileId] || "")
      : item.fullFileId

    return {
      ...item,
      previewUrl: nextPreviewUrl,
      previewFileId: nextPreviewFileId,
      fullUrl: nextFullUrl,
      fullFileId: nextFullFileId
    }
  })
}

function cloneTemplateList(templateList = []) {
  return (Array.isArray(templateList) ? templateList : []).map(item => ({
    ...item
  }))
}

function buildTemplateMap(templateList = []) {
  const templateMap = Object.create(null)
  ;(templateList || []).forEach(item => {
    if (!item || !item.cardKey) return
    templateMap[item.cardKey] = item
  })
  return templateMap
}

function readTemplateCacheFromStorage() {
  try {
    const raw = wx.getStorageSync(TEMPLATE_STORAGE_KEY)
    const expiresAt = Number(raw && raw.expiresAt)
    const templateList = Array.isArray(raw && raw.templateList)
      ? raw.templateList
      : []

    if (!expiresAt || expiresAt <= Date.now() || !templateList.length) {
      return null
    }

    return {
      expiresAt,
      templateList: cloneTemplateList(templateList)
    }
  } catch (error) {
    console.error("readTemplateCacheFromStorage failed:", error)
    return null
  }
}

function writeTemplateCacheToStorage(templateList = []) {
  try {
    wx.setStorageSync(TEMPLATE_STORAGE_KEY, {
      expiresAt: Date.now() + TEMPLATE_CACHE_TTL,
      templateList: cloneTemplateList(templateList)
    })
  } catch (error) {
    console.error("writeTemplateCacheToStorage failed:", error)
  }
}

async function loadTemplateListWithCache({
  db,
  forceRefresh = false
}) {
  const now = Date.now()

  if (
    !forceRefresh &&
    templateStateCache.templateList.length &&
    templateStateCache.expiresAt > now
  ) {
    return cloneTemplateList(templateStateCache.templateList)
  }

  if (!forceRefresh && templateStateCache.promise) {
    return templateStateCache.promise
  }

  const templatePromise = (async () => {
    let normalizedTemplates = []

    if (!forceRefresh) {
      const cached = readTemplateCacheFromStorage()
      if (cached && cached.templateList.length) {
        normalizedTemplates = cached.templateList
      }
    }

    if (!normalizedTemplates.length) {
      const templateRawList = await fetchCloudList(db, "fc_card_templates")
      normalizedTemplates = templateRawList
        .map(normalizeCloudTemplateRecord)
        .filter(item => item && item.cardKey && item.isActive !== false)

      writeTemplateCacheToStorage(normalizedTemplates)
    }

    const templateList = await attachTempUrlsToTemplateList(normalizedTemplates)
    templateStateCache.expiresAt = Date.now() + TEMPLATE_CACHE_TTL
    templateStateCache.templateList = cloneTemplateList(templateList)

    return cloneTemplateList(templateList)
  })().finally(() => {
    if (templateStateCache.promise === templatePromise) {
      templateStateCache.promise = null
    }
  })

  templateStateCache.promise = templatePromise
  return templatePromise
}

function resolveCloudPreviewImage(template, localPath) {
  const previewUrl = getSafeString(template.previewUrl)
  if (previewUrl && !isPendingValue(previewUrl) && !isCloudFileId(previewUrl)) {
    return previewUrl
  }

  const previewFileId = getSafeString(template.previewFileId)
  if (previewFileId && !isPendingValue(previewFileId) && !isCloudFileId(previewFileId)) {
    return previewFileId
  }

  return getSafeString(localPath)
}

function resolveCloudFullImage(template, localPath) {
  const fullUrl = getSafeString(template.fullUrl)
  if (fullUrl && !isPendingValue(fullUrl) && !isCloudFileId(fullUrl)) {
    return fullUrl
  }

  const fullFileId = getSafeString(template.fullFileId)
  if (fullFileId && !isPendingValue(fullFileId) && !isCloudFileId(fullFileId)) {
    return fullFileId
  }

  return getSafeString(localPath)
}

async function refreshTaskRoleStatusFromCloud({
  db,
  fcId = "",
  localOpenid = "",
  appOpenid = ""
}) {
  const safeFcId = getSafeString(fcId)
  const safeLocalOpenid = getSafeString(localOpenid)
  const safeAppOpenid = getSafeString(appOpenid)

  const query = {}

  if (safeFcId) {
    query.fc_id = safeFcId
  } else if (safeAppOpenid || safeLocalOpenid) {
    query._openid = safeAppOpenid || safeLocalOpenid
  } else {
    return {
      hasHunter: false,
      hasMerchant: false
    }
  }

  const res = await db.collection("fc_merchants").where(query).get()
  const records = Array.isArray(res.data) ? res.data : []
  const activeRecords = records.filter(isActiveMerchantRecord)

  return {
    hasHunter: activeRecords.some(isHunterMerchantRecord),
    hasMerchant: activeRecords.some(isMerchantStoreRecord)
  }
}

async function syncUserCardsToCloud({
  db,
  fcId = "",
  taskEntries = [],
  getTaskCardKey,
  safeRun
}) {
  const safeFcId = getSafeString(fcId)
  if (!safeFcId) {
    return
  }

  const userCardRawList = await fetchCloudList(db, "fc_user_cards", {
    fc_id: safeFcId
  })

  const userCardMap = Object.create(null)

  userCardRawList
    .map(normalizeCloudUserCardRecord)
    .filter(item => item && item.cardKey)
    .forEach(item => {
      userCardMap[item.cardKey] = item
    })

  const now = new Date().toISOString()
  const actions = []

  ;(taskEntries || []).forEach(entry => {
    const task = entry && entry.task
    const cardKey = typeof getTaskCardKey === "function" ? getTaskCardKey(task) : ""

    if (!cardKey) {
      return
    }

    const currentRecord = userCardMap[cardKey] || null
    const isCollected = typeof safeRun === "function" ? safeRun(task, "isDone", false) : false
    const nextCollectedAt = isCollected
      ? (
          currentRecord &&
          currentRecord.collectedAt &&
          !isPendingValue(currentRecord.collectedAt)
            ? currentRecord.collectedAt
            : now
        )
      : "pending"

    const basePayload = {
      fc_id: safeFcId,
      card_key: cardKey,
      task_key: getSafeString(task && task.key),
      module_key: getSafeString((task && task.moduleKey) || entry.moduleKey),
      group_key: getSafeString((task && (task.groupKey || task.moduleKey)) || entry.moduleKey),
      source_type: "task",
      source_id: getSafeString(task && task.key),
      is_collected: !!isCollected,
      updated_at: now
    }

    if (!currentRecord) {
      actions.push(
        db.collection("fc_user_cards").add({
          data: {
            ...basePayload,
            is_viewed: false,
            collected_at: nextCollectedAt,
            created_at: now
          }
        })
      )
      return
    }

    const shouldUpdate =
      currentRecord.isCollected !== !!isCollected ||
      getSafeString(currentRecord.taskKey) !== getSafeString(task && task.key) ||
      getSafeString(currentRecord.moduleKey) !== getSafeString((task && task.moduleKey) || entry.moduleKey) ||
      getSafeString(currentRecord.groupKey) !== getSafeString((task && (task.groupKey || task.moduleKey)) || entry.moduleKey) ||
      getSafeString(currentRecord.sourceType) !== "task" ||
      getSafeString(currentRecord.sourceId) !== getSafeString(task && task.key) ||
      getSafeString(currentRecord.collectedAt) !== nextCollectedAt

    if (!shouldUpdate || !currentRecord.id) {
      return
    }

    actions.push(
      db.collection("fc_user_cards").doc(currentRecord.id).update({
        data: {
          ...basePayload,
          collected_at: nextCollectedAt
        }
      })
    )
  })

  if (actions.length) {
    await Promise.all(actions)
  }
}

async function loadCloudCardState({
  db,
  fcId = "",
  includeUserCards = true,
  forceRefresh = false
}) {
  const safeFcId = getSafeString(fcId)

  const templateList = await loadTemplateListWithCache({
    db,
    forceRefresh
  })
  const templateMap = buildTemplateMap(templateList)

  const userCardMap = Object.create(null)

  if (includeUserCards && safeFcId) {
    const userCardRawList = await fetchCloudList(db, "fc_user_cards", {
      fc_id: safeFcId
    })

    userCardRawList
      .map(normalizeCloudUserCardRecord)
      .filter(item => item && item.cardKey)
      .forEach(item => {
        userCardMap[item.cardKey] = item
      })
  }

  return {
    templateMap,
    userCardMap
  }
}

function applyCloudTemplatesToTaskCards({
  cardList = [],
  templateMap = {},
  getTaskCardKeyFromCard
}) {
  return (cardList || []).map(card => {
    const cardKey =
      typeof getTaskCardKeyFromCard === "function"
        ? getTaskCardKeyFromCard(card)
        : ""

    const cloudTemplate = templateMap[cardKey] || null

    if (!cloudTemplate) {
      return card
    }

    return {
      ...card,
      iconPath: resolveCloudPreviewImage(cloudTemplate, card.iconPath || ""),
      fullImagePath: resolveCloudFullImage(cloudTemplate, card.fullImagePath || ""),
      lockedText: String(cloudTemplate.lockedText || card.lockedText || "未收集"),
      collectedText: String(cloudTemplate.collectedText || card.collectedText || "已收录")
    }
  })
}

function buildCollectionSectionsWithCloudMaps({
  modules = [],
  collectionModuleKeys = [],
  templateMap = {},
  userCardMap = {},
  getTaskCardConfig,
  getTaskCardKey,
  safeRun
}) {
  return (collectionModuleKeys || []).map(moduleKey => {
    const targetModule =
      (modules || []).find(item => String(item.key || "") === moduleKey) || {}
    const taskList = Array.isArray(targetModule.tasks) ? targetModule.tasks : []

    const cards = taskList
      .slice()
      .sort((a, b) => Number(a.sort || 0) - Number(b.sort || 0))
      .map(task => {
        const taskCard =
          typeof getTaskCardConfig === "function" ? getTaskCardConfig(task) : {}
        const cardKey =
          typeof getTaskCardKey === "function" ? getTaskCardKey(task) : ""

        const cloudTemplate = templateMap[cardKey] || null
        const cloudUserCard = userCardMap[cardKey] || null
        const isCollected =
          cloudUserCard
            ? !!cloudUserCard.isCollected
            : (typeof safeRun === "function" ? safeRun(task, "isDone", false) : false)

        return {
          key: `collection_${String(task.key || "")}`,
          cardKey,
          taskKey: String(task.key || ""),
          moduleKey: String(task.moduleKey || ""),
          groupKey: String(task.groupKey || task.moduleKey || ""),
          title: String((cloudTemplate && cloudTemplate.title) || taskCard.title || task.title || ""),
          seriesLabel: String(taskCard.seriesLabel || ""),
          tone: String((cloudTemplate && cloudTemplate.tone) || taskCard.tone || task.tone || targetModule.tone || "green"),
          iconPath: resolveCloudPreviewImage(cloudTemplate || {}, taskCard.previewImagePath || ""),
          fullImagePath: resolveCloudFullImage(cloudTemplate || {}, taskCard.fullImagePath || ""),
          isCollected,
          lockedText: String((cloudTemplate && cloudTemplate.lockedText) || taskCard.lockedText || "未收集"),
          collectedText: String((cloudTemplate && cloudTemplate.collectedText) || taskCard.collectedText || "已收录"),
          pendingText: String(taskCard.pendingText || task.desc || ""),
          doneText: String(taskCard.doneText || ""),
          shareText: String(taskCard.shareText || ""),
          routeType: String(task.routeType || ""),
          url: String(task.url || "")
        }
      })

    return {
      key: `${moduleKey}_collection`,
      title: moduleKey === "mainline" ? "主线任务" : "角色任务",
      cards
    }
  }).filter(item => Array.isArray(item.cards) && item.cards.length > 0)
}

module.exports = {
  getSafeString,
  resolveCloudPreviewImage,
  resolveCloudFullImage,
  refreshTaskRoleStatusFromCloud,
  syncUserCardsToCloud,
  loadCloudCardState,
  applyCloudTemplatesToTaskCards,
  buildCollectionSectionsWithCloudMaps
}
