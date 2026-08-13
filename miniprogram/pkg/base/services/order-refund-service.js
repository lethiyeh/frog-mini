const goodsOrderService = require("./goods-order-service")

function requestRefund(orderId, reason) {
  return goodsOrderService.requestRefund(orderId, reason)
}

function cancelUnpaidOrder(orderId) {
  return goodsOrderService.cancelUnpaidOrder(orderId)
}

module.exports = {
  requestRefund,
  cancelUnpaidOrder
}
