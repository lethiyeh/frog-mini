const CATEGORY_DETAIL_OPTIONS = [
  { key: "food", name: "好吃的", desc: "休闲零食、冲调饮品、粮油调味、生鲜特产、酒水饮料、滋补保健" },
  { key: "fun", name: "好玩的", desc: "玩具潮玩、手办模型、盲盒桌游、解压娱乐、户外玩具" },
  { key: "beauty", name: "好看的", desc: "男女服饰、鞋履箱包、时尚配饰、美妆护肤、彩妆香水、饰品珠宝" },
  { key: "useful", name: "好用的", desc: "家居日用、厨卫清洁、收纳整理、家纺床品、小家电、个护洗护、文具办公" },
  { key: "coupon", name: "省钱卡券", desc: "加油券、机票优惠、酒店券、会员权益、充值优惠、平台券包" },
  { key: "pet", name: "宠物用品", desc: "宠物主粮、宠物零食、宠物用品" },
  { key: "sport", name: "运动健身", desc: "运动装备、健身器材、户外用品、运动营养、瑜伽舞蹈" },
  { key: "study", name: "学习提升", desc: "课程、书籍、文具教辅、办公数码配件" },
  { key: "local", name: "本地生活", desc: "餐饮套餐、到店服务、家政维修、休闲体验" },
  { key: "service", name: "服务产品", desc: "企服、设计、软件、咨询、AI、媒体、会员、订阅" }
]

const CATEGORY_OPTIONS = CATEGORY_DETAIL_OPTIONS.map(item => item.name)

const LEGACY_CATEGORY_MAP = {
  好养的: "宠物用品",
  好学的: "学习提升",
  好动的: "运动健身",
  金币兑换: "省钱卡券",
  金币兑换处: "省钱卡券",
  虚拟服务: "服务产品",
  企业服务: "服务产品"
}

function normalizeCategory(value) {
  const category = String(value || "").trim()
  return LEGACY_CATEGORY_MAP[category] || category
}

module.exports = {
  CATEGORY_OPTIONS,
  CATEGORY_DETAIL_OPTIONS,
  normalizeCategory
}
