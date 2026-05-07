const CATEGORY_OPTIONS = ["好吃的", "好玩的", "好看的", "好用的", "好养的", "好学的", "好动的"]

const VISIBILITY_OPTIONS = [
  { label: "公开", value: "public" },
  { label: "私域", value: "private" }
]

const REWARD_TYPE_OPTIONS = [
  { label: "固定金额", value: "fixed", suffix: "元" },
  { label: "百分比", value: "percentage", suffix: "%" }
]

const DELIVERY_TYPE_OPTIONS = [
  { label: "到店自提", value: "pickup" },
  { label: "快递发货", value: "express" }
]

const DEFAULT_SHIPPING_REGION = "中国大陆大部分地区可发，偏远地区下单前确认"
const DEFAULT_SHIPPING_SCOPE = "mainland_most"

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
  VISIBILITY_OPTIONS,
  REWARD_TYPE_OPTIONS,
  DELIVERY_TYPE_OPTIONS,
  DEFAULT_SHIPPING_REGION,
  DEFAULT_SHIPPING_SCOPE,
  findIndexByValue,
  getLabelByValue,
  getRewardSuffix
}
