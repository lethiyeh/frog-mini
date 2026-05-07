const goodsList = [
  {
    id: "demo-goods-1",
    name: "示例商品 A",
    price: "99.00",
    stock: 12,
    reviewStatus: "approved",
    status: "goods_list",
    category: "好吃的",
    coverText: "示例封面 A",
    imageUrls: ["示例封面 A"],
    visibility: "public",
    deliveryType: "pickup",
    rewardType: "fixed",
    bonusAmount: "5",
    updatedAt: "2026-04-20 10:00",
    intro: "用于演示商品编辑链路的上架商品。"
  },
  {
    id: "demo-goods-2",
    name: "示例商品 B",
    price: "58.00",
    stock: 0,
    reviewStatus: "pending",
    status: "",
    category: "好玩的",
    coverText: "示例封面 B",
    imageUrls: ["示例封面 B"],
    visibility: "private",
    deliveryType: "express",
    shippingScope: "mainland_most",
    shippingRegion: "中国大陆大部分地区可发，偏远地区下单前确认",
    rewardType: "percentage",
    bonusAmount: "10",
    updatedAt: "2026-04-20 11:00",
    intro: "用于演示待审核状态和上下架限制的商品。"
  },
  {
    id: "demo-goods-3",
    name: "示例商品 C",
    price: "128.00",
    stock: 6,
    reviewStatus: "draft",
    status: "",
    category: "好用的",
    coverText: "示例封面 C",
    imageUrls: ["示例封面 C"],
    visibility: "private",
    deliveryType: "pickup",
    rewardType: "fixed",
    bonusAmount: "3",
    updatedAt: "2026-04-20 12:00",
    intro: "用于演示多商品列表和详情参数传递。"
  }
]

const orderList = [
  {
    id: "demo-order-1",
    goodsName: "示例商品 A",
    amount: "99.00",
    status: "待处理",
    buyerName: "陈小满",
    orderTime: "2026-04-20 10:30"
  },
  {
    id: "demo-order-2",
    goodsName: "示例商品 B",
    amount: "58.00",
    status: "已完成",
    buyerName: "林青",
    orderTime: "2026-04-20 11:12"
  },
  {
    id: "demo-order-3",
    goodsName: "示例商品 C",
    amount: "128.00",
    status: "待处理",
    buyerName: "周安",
    orderTime: "2026-04-20 14:08"
  }
]

function cloneList(list) {
  return list.map(item => Object.assign({}, item))
}

function getDemoGoodsList() {
  return cloneList(goodsList)
}

function getDemoGoodsById(id) {
  return getDemoGoodsList().find(item => item.id === id) || null
}

function getDemoOrderList() {
  return cloneList(orderList)
}

function getDemoOrderById(id) {
  return getDemoOrderList().find(item => item.id === id) || null
}

module.exports = {
  getDemoGoodsList,
  getDemoGoodsById,
  getDemoOrderList,
  getDemoOrderById
}
