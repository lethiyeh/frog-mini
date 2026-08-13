const GOODS_STATUS = {
  GOODS_LIST: "goods_list",
  WAREHOUSE: "warehouse",
  ONSHELF: "onshelf",
  DELETED: "deleted"
}

const GOODS_STATUS_TEXT = {
  goods_list: "商品列表",
  warehouse: "仓库中",
  onshelf: "在售中",
  deleted: "历史记录"
}

function normalizeGoodsStatus(status) {
  const text = String(status || "").trim().toLowerCase()
  if (text === "online" || text === "selling") return "onshelf"
  if (text === "offline" || text === "offsale" || text === "offshelf" || text === "unpublished") return "goods_list"
  if (text === "deleted") return "deleted"
  return GOODS_STATUS_TEXT[text] ? text : ""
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
