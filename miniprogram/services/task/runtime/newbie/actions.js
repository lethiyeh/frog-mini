const PROFILE_COLLECTION = "fc_user_profiles"
const COIN_RECORD_COLLECTION = "fc_coin_records"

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

async function findProfileDoc(db, { fcId = "", openid = "" }) {
  const queryList = []

  if (fcId) queryList.push({ fc_id: fcId })
  if (openid) {
    queryList.push({ openid })
    queryList.push({ _openid: openid })
  }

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
  const found = await findProfileDoc(db, { fcId, openid })
  if (found && found._id) return found

  const emptyState = buildState([], [])
  const data = {
    fc_id: fcId || "",
    openid: openid || "",
    coin_balance: 0,
    coinBalance: 0,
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
  await db.collection(COIN_RECORD_COLLECTION).add({
    data: {
      fc_id: fcId || "",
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
      balanceAfter,
      balance_after: balanceAfter,
      remark: "首次完成新手任务奖励",
      createdAt: db.serverDate(),
      updatedAt: db.serverDate()
    }
  })
}

function removeGuideDismissFlags(taskKey = "") {
  const safeTaskKey = String(taskKey || "").trim()
  const targetKeys = TASK_GUIDE_RESET_KEY_MAP[safeTaskKey] || []

  targetKeys.forEach(key => {
    wx.removeStorageSync(key)
  })
}

async function loadNewbieState({ db, fcId = "", openid = "" }) {
  if (!db) return buildState([], [])
  const profile = await findProfileDoc(db, { fcId, openid })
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
  const safeRewardAmount = Number((task && task.rewardAmount) || rewardAmount || 0)

  const profile = await ensureProfileDoc(db, { fcId, openid })
  const currentState = normalizeState(profile)

  const nextViewedKeys = uniqueStringList([...currentState.viewedKeys, safeTaskKey])

  let rewardGranted = false
  let nextRewardedKeys = currentState.rewardedKeys.slice()
  let nextBalance = getCoinBalance(profile)

  if (!currentState.rewardedKeys.includes(safeTaskKey)) {
    rewardGranted = true
    nextRewardedKeys = uniqueStringList([...currentState.rewardedKeys, safeTaskKey])
    nextBalance += safeRewardAmount
  }

  const nextState = buildState(nextViewedKeys, nextRewardedKeys)

  await db.collection(PROFILE_COLLECTION).doc(profile._id).update({
    data: {
      coin_balance: nextBalance,
      coinBalance: nextBalance,
      [STATE_FIELD]: nextState,
      [STATE_FIELD_ALT]: nextState,
      updatedAt: db.serverDate()
    }
  })

  if (rewardGranted) {
    await writeCoinRewardRecord(db, {
      fcId,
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
    rewardAmount: safeRewardAmount,
    balanceAfter: nextBalance
  }
}

async function resetNewbieTeaching({ db, fcId = "", openid = "", taskKey = "" }) {
  const safeTaskKey = String(taskKey || "").trim()
  removeGuideDismissFlags(safeTaskKey)

  if (!db) {
    return {
      state: buildState([], [])
    }
  }

  const profile = await ensureProfileDoc(db, { fcId, openid })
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
