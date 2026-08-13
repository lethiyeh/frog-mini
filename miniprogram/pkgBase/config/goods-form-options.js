const {
  CATEGORY_OPTIONS,
  CATEGORY_DETAIL_OPTIONS,
  normalizeCategory
} = require("../../shared/config/goods-category-options")

const VISIBILITY_OPTIONS = [
  { label: "公开", value: "public" },
  { label: "私域", value: "private" }
]

const REWARD_TYPE_OPTIONS = [
  { label: "固定金额", value: "fixed", suffix: "元" },
  { label: "百分比", value: "percentage", suffix: "%" }
]

const DELIVERY_TYPE_OPTIONS = [
  { label: "到店自提", value: "pickup", desc: "顾客到店核销或领取" },
  { label: "快递发货", value: "express", desc: "普通实物商品发快递" },
  { label: "同城配送", value: "local", desc: "本地商家附近配送" },
  { label: "线上自动发货", value: "online", desc: "券码、链接、资料或服务" }
]

const EXPRESS_FREIGHT_OPTIONS = [
  { label: "包邮", value: "free" },
  { label: "固定运费", value: "fixed" },
  { label: "到付", value: "collect" },
  { label: "满额包邮", value: "threshold" }
]

const EXPRESS_REGION_OPTIONS = [
  { label: "全国可发", value: "nationwide" },
  { label: "全国大部分地区可发", value: "mainland_most" },
  { label: "仅指定地区", value: "specified" },
  { label: "不发偏远地区", value: "exclude_remote" }
]

const EXPRESS_TIME_OPTIONS = [
  { label: "24 小时内发货", value: "24h" },
  { label: "48 小时内发货", value: "48h" },
  { label: "72 小时内发货", value: "72h" },
  { label: "预售 / 约定时间发货", value: "preorder" }
]

const DEFAULT_SHIPPING_REGION = "全国大部分地区可发"
const DEFAULT_SHIPPING_SCOPE = "mainland_most"
const DEFAULT_EXPRESS_FREIGHT = "包邮"
const DEFAULT_EXPRESS_TIME_NOTE = "48 小时内发货"
const DEFAULT_LOCAL_REGION = "同城或附近区域"
const DEFAULT_LOCAL_FEE = "商家确认"
const DEFAULT_LOCAL_TIME_NOTE = "下单后联系确认配送时间"
const DEFAULT_PICKUP_TIME_NOTE = "下单后到店自提"

function findIndexByValue(list, value, fallbackIndex) {
  const index = list.findIndex(item => item.value === value)
  return index >= 0 ? index : fallbackIndex
}

function getLabelByValue(list, value, fallbackIndex) {
  const index = findIndexByValue(list, value, fallbackIndex)
  return list[index].label
}

function getRewardSuffix(value) {
  const index = findIndexByValue(REWARD_TYPE_OPTIONS, value, 0)
  return REWARD_TYPE_OPTIONS[index].suffix
}

module.exports = {
  CATEGORY_OPTIONS,
  CATEGORY_DETAIL_OPTIONS,
  normalizeCategory,
  VISIBILITY_OPTIONS,
  REWARD_TYPE_OPTIONS,
  DELIVERY_TYPE_OPTIONS,
  EXPRESS_FREIGHT_OPTIONS,
  EXPRESS_REGION_OPTIONS,
  EXPRESS_TIME_OPTIONS,
  DEFAULT_SHIPPING_REGION,
  DEFAULT_SHIPPING_SCOPE,
  DEFAULT_EXPRESS_FREIGHT,
  DEFAULT_EXPRESS_TIME_NOTE,
  DEFAULT_LOCAL_REGION,
  DEFAULT_LOCAL_FEE,
  DEFAULT_LOCAL_TIME_NOTE,
  DEFAULT_PICKUP_TIME_NOTE,
  findIndexByValue,
  getLabelByValue,
  getRewardSuffix
}
