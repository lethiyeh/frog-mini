const hotKeywords = [
  "奶粉",
  "老年奶粉",
  "版纳烧烤",
  "香茅草烤鱼",
  "咖啡",
  "手作器物"
]

const recentKeywords = [
  "好吃的",
  "金币兑换处",
  "新发现的宝藏",
  "刚挖到"
]

const featuredShops = [
  {
    id: "f1",
    title: "雨林甄选",
    subtitle: "本周精选线索",
    desc: "从版纳味道到日常器物，这里先带你看值得先点开的宝藏。",
    tag: "平台精选",
    clue: "推荐值 268",
    image: "https://dummyimage.com/1200x720/58cc02/ffffff&text=FC+TREASURE"
  },
  {
    id: "f2",
    title: "今日热线索",
    subtitle: "最近被频繁提起",
    desc: "不是竞价往上顶，而是被更多人真实提到、真实推荐。",
    tag: "真实热度",
    clue: "关注 1,203",
    image: "https://dummyimage.com/1200x720/1cb0f6/ffffff&text=FROG+COMM"
  }
]

const newShops = [
  {
    id: "n1",
    name: "山野火塘",
    intro: "刚刚被发现的小店，来看看有没有你会想点开的见面礼。",
    badge: "刚刚加入",
    time: "2小时前加入",
    clue: "看看有没有新人见面礼",
    image: "https://dummyimage.com/1200x720/ff9600/ffffff&text=NEW+TREASURE"
  },
  {
    id: "n2",
    name: "青蛙器物所",
    intro: "偏生活与小趣味的新铺子，适合先来逛一圈。",
    badge: "刚刚加入",
    time: "今天加入",
    clue: "也许藏着小惊喜",
    image: "https://dummyimage.com/1200x720/8f6bff/ffffff&text=NEW+TREASURE"
  },
  {
    id: "n3",
    name: "版纳夜食局",
    intro: "夜里更想点开的那种店，先来看看今天刷不刷得到。",
    badge: "刚刚加入",
    time: "今天加入",
    clue: "也许有见面礼",
    image: "https://dummyimage.com/1200x720/f368e0/ffffff&text=NEW+TREASURE"
  }
]

const categoryCards = [
  {
    code: "fresh_pick",
    title: "刚挖到",
    desc: "最近冒头的新线索",
    emoji: "🪄"
  },
  {
    code: "tasty_find",
    title: "好吃的",
    desc: "先从味觉开始探路",
    emoji: "🍜"
  },
  {
    code: "fun_find",
    title: "好玩的",
    desc: "适合约人一起去试",
    emoji: "🎪"
  },
  {
    code: "useful_find",
    title: "好用的",
    desc: "把生活顺手升级一点",
    emoji: "🧰"
  },
  {
    code: "worth_watching",
    title: "值得看",
    desc: "展览、内容、灵感与发现",
    emoji: "🎬"
  }
]

const products = [
  {
    id: "1001",
    title: "香茅草烤鱼",
    price: "88",
    image: "https://dummyimage.com/800x600/58cc02/ffffff&text=FROG",
    shopName: "雨林火塘",
    todayRecommend: 12,
    totalRecommend: 268,
    clue3: "今日新上榜"
  },
  {
    id: "1002",
    title: "傣味手抓饭",
    price: "68",
    image: "https://dummyimage.com/800x600/ff9600/ffffff&text=FROG",
    shopName: "版纳食集",
    todayRecommend: 10,
    totalRecommend: 241,
    clue3: "本周热线索"
  },
  {
    id: "1003",
    title: "版纳凉拌鸡",
    price: "48",
    image: "https://dummyimage.com/800x600/1cb0f6/ffffff&text=FROG",
    shopName: "山野小馆",
    todayRecommend: 9,
    totalRecommend: 198,
    clue3: "最新发现"
  }
]

module.exports = {
  hotKeywords,
  recentKeywords,
  featuredShops,
  newShops,
  categoryCards,
  products
}