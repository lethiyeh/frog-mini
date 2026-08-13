function normalizeText(value) {
  return String(value || "").trim()
}

function normalizePartnerGoods(list = []) {
  return (Array.isArray(list) ? list : [])
    .filter(item => item && item.is_deleted !== true && item.isDeleted !== true)
    .map(item => ({
      id: normalizeText(item.goods_id || item.id || item._id),
      name: normalizeText(item.title || item.name) || "未命名商品",
      price: item.price || "0",
      coverUrl: normalizeText(
        item.cover_url ||
          item.coverUrl ||
          (Array.isArray(item.image_urls) ? item.image_urls[0] : "") ||
          (Array.isArray(item.imageUrls) ? item.imageUrls[0] : "")
      )
    }))
}

function createProfilePartnerGoodsService(options = {}) {
  const db = options.db
  const goodsCollection = options.goodsCollection || "fc_goods"
  const logger = options.logger || console
  if (!db || typeof db.collection !== "function") {
    throw new Error("profile-partner-goods-service requires a database instance")
  }

  async function queryGoods(field, subjectId) {
    const res = await db.collection(goodsCollection).where({
      [field]: subjectId,
      status: "onshelf",
      review_status: "approved"
    }).limit(100).get()
    return Array.isArray(res.data) ? res.data : []
  }

  async function fetchPartnerGoods(subjectId) {
    const safeSubjectId = normalizeText(subjectId)
    if (!safeSubjectId) return []
    try {
      let list = await queryGoods("store_id", safeSubjectId)
      if (!list.length) list = await queryGoods("merchant_id", safeSubjectId)
      return normalizePartnerGoods(list)
    } catch (error) {
      logger.error("读取企业主页商品失败：", error)
      return []
    }
  }

  return { fetchPartnerGoods }
}

module.exports = {
  normalizeText,
  normalizePartnerGoods,
  createProfilePartnerGoodsService
}
