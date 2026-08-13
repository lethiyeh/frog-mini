const PROFILE_COLLECTION = "fc_user_profiles"
const COIN_RECORD_COLLECTION = "fc_coin_records"
const TRUST_CHIP_RECORD_COLLECTION = "fc_trust_chip_records"

const STATE_FIELD = "newbie_task_state"
const STATE_FIELD_ALT = "newbieTaskState"

const TASK_GUIDE_RESET_KEY_MAP = {
  welcome: [
    "fc_task_guide_auto_disabled"
  ],
  radar_guess: [
    "fc_radar_badman_modal_auto_disabled",
    "radarBadmanModalDismissed",
    "fc_task_guide_auto_disabled"
  ],
  bubble_visit: [
    "fc_bubble_edison_modal_auto_disabled",
    "bubbleEdisonModalDismissed",
    "fc_task_guide_auto_disabled"
  ]
}

function uniqueStringList(list) {
  return Array.from(
    new Set(
      (Array.isArray(list) ? list : [])
        .map(item => String(item || "").trim())
        .filter(Boolean)
    )
  )
}

function normalizeText(value) {
  return String(value || "").trim()
}

function buildState(viewedKeys = [], rewardedKeys = []) {
  return {
    viewedKeys: uniqueStringList(viewedKeys),
    rewardedKeys: uniqueStringList(rewardedKeys)
  }
}

function normalizeState(rawProfile = {}) {
  const raw = rawProfile[STATE_FIELD] || rawProfile[STATE_FIELD_ALT] || {}
  const viewedKeys = raw.viewedKeys || raw.viewed_keys || []
  const rewardedKeys = raw.rewardedKeys || raw.rewarded_keys || []

  return buildState(viewedKeys, rewardedKeys)
}

function getCoinBalance(profile = {}) {
  const candidateFields = [
    "coin_balance",
    "coinBalance",
    "coins",
    "coin_total",
    "coinTotal"
  ]

  for (let i = 0; i < candidateFields.length; i += 1) {
    const field = candidateFields[i]
    const value = Number(profile[field])
    if (Number.isFinite(value)) {
      return value
    }
  }

  return 0
}

function getTrustChipBalance(profile = {}) {
  const candidateFields = [
    "trust_chips",
    "trustChips",
    "trust_score",
    "trustScore"
  ]

  for (let i = 0; i < candidateFields.length; i += 1) {
    const field = candidateFields[i]
    const value = Number(profile[field])
    if (Number.isFinite(value)) {
      return value
    }
  }

  return 0
}

async function findProfileDoc(db, { fcId = "", openid = "" }) {
  const queryList = []
  const safeFcId = normalizeText(fcId)

  if (!safeFcId) return null
  queryList.push({ fc_id: safeFcId })

  for (let i = 0; i < queryList.length; i += 1) {
    try {
      const res = await db.collection(PROFILE_COLLECTION).where(queryList[i]).limit(1).get()
      const dataList = (res && res.data) || []
      if (dataList.length) return dataList[0]
    } catch (error) {
      console.error("findProfileDoc failed:", error)
    }
  }

  return null
}

async function ensureProfileDoc(db, { fcId = "", openid = "" }) {
  const safeFcId = normalizeText(fcId)
  if (!safeFcId) {
    throw new Error("TASK_REQUIRES_FC_ID")
  }

  const found = await findProfileDoc(db, { fcId: safeFcId, openid })
  if (found && found._id) return found

  const emptyState = buildState([], [])
  const data = {
    fc_id: safeFcId,
    openid: openid || "",
    coin_balance: 0,
    coinBalance: 0,
    trust_chips: 0,
    trustChips: 0,
    trust_score: 0,
    trustScore: 0,
    [STATE_FIELD]: emptyState,
    [STATE_FIELD_ALT]: emptyState,
    createdAt: db.serverDate(),
    updatedAt: db.serverDate()
  }

  const addRes = await db.collection(PROFILE_COLLECTION).add({ data })
  return {
    _id: addRes._id,
    ...data
  }
}

async function writeCoinRewardRecord(db, {
  fcId = "",
  openid = "",
  taskKey = "",
  taskTitle = "",
  amount = 100,
  balanceAfter = 0
}) {
  const safeFcId = normalizeText(fcId)
  if (!safeFcId) return false

  await db.collection(COIN_RECORD_COLLECTION).add({
    data: {
      fc_id: safeFcId,
      user_fc_id: safeFcId,
      openid: openid || "",
      direction: "in",
      type: "task_reward",
      bizType: "newbie_task",
      biz_type: "newbie_task",
      taskKey: taskKey || "",
      task_key: taskKey || "",
      title: `新手任务：${taskTitle} +${amount}`,
      sourceTitle: `新手任务：${taskTitle}`,
      amount,
      changeAmount: amount,
      change_type: "add",
      changeType: "add",
      source_type: "newbie_task",
      create_time: db.serverDate(),
      balanceAfter,
      balance_after: balanceAfter,
      remark: "首次完成新手任务奖励",
      createdAt: db.serverDate(),
      updatedAt: db.serverDate()
    }
  })
  return true
}

function removeGuideDismissFlags(taskKey = "") {
  const safeTaskKey = String(taskKey || "").trim()
  const targetKeys = TASK_GUIDE_RESET_KEY_MAP[safeTaskKey] || []

  targetKeys.forEach(key => {
    wx.removeStorageSync(key)
  })
}

async function writeTrustChipRewardRecord(db, {
  fcId = "",
  openid = "",
  taskKey = "",
  taskTitle = "",
  amount = 100,
  balanceAfter = 0
}) {
  const safeFcId = normalizeText(fcId)
  if (!safeFcId) return false

  await db.collection(TRUST_CHIP_RECORD_COLLECTION).add({
    data: {
      fc_id: safeFcId,
      user_fc_id: safeFcId,
      openid: openid || "",
      direction: "in",
      type: "task_reward",
      bizType: "newbie_task",
      biz_type: "newbie_task",
      taskKey: taskKey || "",
      task_key: taskKey || "",
      title: `新手任务：${taskTitle} +${amount}筹码`,
      sourceTitle: `新手任务：${taskTitle}`,
      amount,
      changeAmount: amount,
      change_type: "add",
      changeType: "add",
      source_type: "newbie_task",
      balanceAfter,
      balance_after: balanceAfter,
      remark: "首次完成新手任务奖励",
      create_time: db.serverDate(),
      createdAt: db.serverDate(),
      updatedAt: db.serverDate()
    }
  })
  return true
}

async function loadNewbieState({ db, fcId = "", openid = "" }) {
  if (!db) return buildState([], [])
  const safeFcId = normalizeText(fcId)
  if (!safeFcId) return buildState([], [])

  const profile = await findProfileDoc(db, { fcId: safeFcId, openid })
  if (!profile) return buildState([], [])
  return normalizeState(profile)
}

async function completeNewbieTask({
  db,
  fcId = "",
  openid = "",
  taskKey = "",
  tasks = [],
  rewardAmount = 100
}) {
  if (!db) {
    return {
      state: buildState([], []),
      rewardGranted: false,
      balanceAfter: 0
    }
  }

  const safeTaskKey = String(taskKey || "").trim()
  const task = (Array.isArray(tasks) ? tasks : []).find(item => String(item.key || "").trim() === safeTaskKey)
  const taskTitle = String((task && task.title) || safeTaskKey || "新手任务")
  const rewardType = String((task && task.rewardType) || "coin")
  const safeRewardAmount = Number((task && task.rewardAmount) || rewardAmount || 0)
  const safeFcId = normalizeText(fcId)

  if (!safeFcId) {
    return {
      state: buildState([], []),
      rewardGranted: false,
      rewardType,
      rewardAmount: safeRewardAmount,
      balanceAfter: 0,
      ok: false,
      needFcId: true
    }
  }

  const profile = await ensureProfileDoc(db, { fcId: safeFcId, openid })
  const currentState = normalizeState(profile)

  const nextViewedKeys = uniqueStringList([...currentState.viewedKeys, safeTaskKey])

  let rewardGranted = false
  let nextRewardedKeys = currentState.rewardedKeys.slice()
  let nextBalance = getCoinBalance(profile)
  let nextTrustChipBalance = getTrustChipBalance(profile)

  if (!currentState.rewardedKeys.includes(safeTaskKey)) {
    rewardGranted = true
    nextRewardedKeys = uniqueStringList([...currentState.rewardedKeys, safeTaskKey])
    if (rewardType === "trust_chip") {
      nextTrustChipBalance += safeRewardAmount
    } else {
      nextBalance += safeRewardAmount
    }
  }

  const nextState = buildState(nextViewedKeys, nextRewardedKeys)
  const rewardData = rewardType === "trust_chip"
    ? {
        trust_chips: nextTrustChipBalance,
        trustChips: nextTrustChipBalance,
        trust_score: nextTrustChipBalance,
        trustScore: nextTrustChipBalance
      }
    : {
        coin_balance: nextBalance,
        coinBalance: nextBalance
      }

  await db.collection(PROFILE_COLLECTION).doc(profile._id).update({
    data: {
      ...rewardData,
      [STATE_FIELD]: nextState,
      [STATE_FIELD_ALT]: nextState,
      updatedAt: db.serverDate()
    }
  })

  if (rewardGranted && rewardType === "trust_chip") {
    await writeTrustChipRewardRecord(db, {
      fcId: safeFcId,
      openid,
      taskKey: safeTaskKey,
      taskTitle,
      amount: safeRewardAmount,
      balanceAfter: nextTrustChipBalance
    })
  } else if (rewardGranted) {
    await writeCoinRewardRecord(db, {
      fcId: safeFcId,
      openid,
      taskKey: safeTaskKey,
      taskTitle,
      amount: safeRewardAmount,
      balanceAfter: nextBalance
    })
  }

  return {
    state: nextState,
    rewardGranted,
    rewardType,
    rewardAmount: safeRewardAmount,
    balanceAfter: rewardType === "trust_chip" ? nextTrustChipBalance : nextBalance
  }
}

async function resetNewbieTeaching({ db, fcId = "", openid = "", taskKey = "" }) {
  const safeTaskKey = String(taskKey || "").trim()
  const safeFcId = normalizeText(fcId)

  if (!safeFcId) {
    return {
      state: buildState([], []),
      ok: false,
      needFcId: true
    }
  }

  removeGuideDismissFlags(safeTaskKey)

  if (!db) {
    return {
      state: buildState([], [])
    }
  }

  const profile = await ensureProfileDoc(db, { fcId: safeFcId, openid })
  const currentState = normalizeState(profile)
  const nextViewedKeys = safeTaskKey
    ? currentState.viewedKeys.filter(item => item !== safeTaskKey)
    : []
  const nextState = buildState(nextViewedKeys, currentState.rewardedKeys)

  await db.collection(PROFILE_COLLECTION).doc(profile._id).update({
    data: {
      [STATE_FIELD]: nextState,
      [STATE_FIELD_ALT]: nextState,
      updatedAt: db.serverDate()
    }
  })

  return {
    state: nextState
  }
}

module.exports = {
  loadNewbieState,
  completeNewbieTask,
  resetNewbieTeaching
}
