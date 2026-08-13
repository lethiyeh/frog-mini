const {
  REVIEW_REWARD_COINS,
  normalizeText,
  getSafeOrderId,
  getSafeProductId,
  getSafeUserFcId,
  getSafeIncomeStatus,
  isReviewDone
} = require("./review-utils")
const { syncSameProductReviewedOrders } = require("./review-order-service")
const { syncGoodsRecommend, rebuildGoodsTrustSummary } = require("./review-goods-service")
const userStateService = require("../../../shared/services/user-state-service")

async function submitReviewTask(params) {
  const {
    db,
    order,
    task
  } = params || {}

  if (!db || !order || !order._id || !task) {
    throw new Error("提交参数不完整")
  }

  const userState = await userStateService.refreshUserState()
  if (!userStateService.isRealnameVerified(userState)) {
    return {
      ok: false,
      message: "完成实名后，评价才会计入真实推荐值。"
    }
  }

  const selectedLevel = normalizeText(task.selectedLevel)
  const comment = normalizeText(task.comment)
  const prevLevel = normalizeText(order.review_level)
  const productId = getSafeProductId(order)
  const orderId = getSafeOrderId(order)
  const userFcId = getSafeUserFcId(order)

  if (!selectedLevel) {
    return {
      ok: false,
      message: "先选一个评价"
    }
  }

  if (!comment) {
    return {
      ok: false,
      message: "留一句参考"
    }
  }

  const now = Date.now()
  const reviewWasDone = isReviewDone(order)
  const updateData = {
    review_status: "done",
    review_level: selectedLevel,
    review_comment: comment,
    review_updated_at: now,
    updated_at: now,
    updateTime: now
  }

  if (!reviewWasDone) {
    updateData.review_submitted_at = now
  }

  if (getSafeIncomeStatus(order) !== "invalid") {
    updateData.income_status = "arrived"
    updateData.income_arrived_at = now
  }

  let rewardGranted = false
  if (!reviewWasDone) {
    updateData.coin_reward_amount = REVIEW_REWARD_COINS
    updateData.coin_reward_status = "granted"
    updateData.coin_reward_source = "review_task"
    updateData.coin_reward_title = "完成评价"
    updateData.coin_reward_granted_at = now
    rewardGranted = true
  }

  await db.collection("orders").doc(order._id).update({
    data: updateData
  })

  await syncSameProductReviewedOrders(db, order, {
    selectedLevel,
    comment,
    now
  })

  await syncGoodsRecommend(productId, prevLevel, selectedLevel, {
    orderId,
    userFcId
  })
  await rebuildGoodsTrustSummary(db, productId)

  return {
    ok: true,
    rewardGranted,
    rewardCoins: REVIEW_REWARD_COINS
  }
}

module.exports = {
  submitReviewTask
}
