const GOODS_STATUS = {
  GOODS_LIST: "goods_list",
  WAREHOUSE: "warehouse",
  ONSHELF: "onshelf"
}

const GOODS_STATUS_TEXT = {
  goods_list: "商品列表",
  warehouse: "仓库中",
  onshelf: "在售中"
}

function normalizeGoodsStatus(status) {
  if (status === "offshelf") return "goods_list"
  return GOODS_STATUS_TEXT[status] ? status : ""
}

function getGoodsStatusLabel(status) {
  return GOODS_STATUS_TEXT[status] || "未入库"
}

module.exports = {
  GOODS_STATUS,
  GOODS_STATUS_TEXT,
  normalizeGoodsStatus,
  getGoodsStatusLabel
}
