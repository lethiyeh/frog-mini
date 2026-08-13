const merchantCloudService = require("./merchant-cloud-service")

function normalizeText(value) {
  return String(value || "").trim()
}

function getCurrentStoreId() {
  return normalizeText(merchantCloudService.getLocalMerchantId && merchantCloudService.getLocalMerchantId())
}

function getCurrentFcId() {
  return normalizeText(merchantCloudService.getCurrentFcId && merchantCloudService.getCurrentFcId()) ||
    normalizeText(wx.getStorageSync("fc_id")) ||
    normalizeText(wx.getStorageSync("pkgbase_current_merchant_fc_id")) ||
    normalizeText(wx.getStorageSync("fc_merchant_id"))
}

async function verifyOrder(orderId, verifyCode) {
  const safeOrderId = normalizeText(orderId)
  const safeVerifyCode = normalizeText(verifyCode)

  if (!safeOrderId) throw new Error("订单不存在")
  if (!safeVerifyCode) throw new Error("核销码不正确")

  const result = await wx.cloud.callFunction({
    name: "order_verify_goods",
    data: {
      orderId: safeOrderId,
      verifyCode: safeVerifyCode,
      operatorFcId: getCurrentFcId(),
      merchantId: getCurrentStoreId(),
      storeId: getCurrentStoreId()
    }
  })

  const payload = result && result.result ? result.result : {}
  if (!payload.ok) {
    throw new Error(payload.message || "核销失败，请稍后再试")
  }

  return payload
}

module.exports = {
  verifyOrder
}
