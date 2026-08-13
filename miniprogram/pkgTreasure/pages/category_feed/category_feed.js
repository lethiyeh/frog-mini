const CATEGORY_MAP = {
  food: {
    code: "food",
    index: "01",
    mark: "吃",
    title: "好吃的",
    kicker: "TASTY FIND",
    desc: "先看看，嘴巴会记得。",
    editorTitle: "今天想吃点什么",
    editorDesc: "从甜的、咸的、热的、冷的里面，挑一个愿意相信的味道。"
  },
  fun: {
    code: "fun",
    index: "02",
    mark: "玩",
    title: "好玩的",
    kicker: "FUN PICK",
    desc: "有些快乐，拆开才知道。",
    editorTitle: "把时间花得有意思",
    editorDesc: "游戏、玩具、展览和小活动，先留出一点好奇心。"
  },
  beauty: {
    code: "beauty",
    index: "03",
    mark: "看",
    title: "好看的",
    kicker: "VISUAL PICK",
    desc: "先被吸引，再慢慢挑。",
    editorTitle: "让颜色先带路",
    editorDesc: "衣物、饰品、摆件和漂亮小物，适合慢慢翻。"
  },
  useful: {
    code: "useful",
    index: "04",
    mark: "用",
    title: "好用的",
    kicker: "USEFUL FIND",
    desc: "用过之后，才知道值不值。",
    editorTitle: "真正省心的日常物",
    editorDesc: "能反复用、少踩坑、适合回购的东西，会被放到这里。"
  },
  care: {
    code: "care",
    index: "05",
    mark: "养",
    title: "好养的",
    kicker: "CARE PICK",
    desc: "给小家伙们挑点像样的。",
    editorTitle: "养护、陪伴和小生命",
    editorDesc: "宠物、植物、身体照顾，都是需要长期信任的东西。"
  },
  study: {
    code: "study",
    index: "06",
    mark: "学",
    title: "好学的",
    kicker: "LEARN PICK",
    desc: "有些东西，越看越想带走。",
    editorTitle: "把新东西学得轻一点",
    editorDesc: "书、工具、课程和知识小物，先从看得懂开始。"
  },
  active: {
    code: "active",
    index: "07",
    mark: "动",
    title: "好动的",
    kicker: "ACTIVE PICK",
    desc: "让身体和心情都动起来。",
    editorTitle: "出去走走也算发现",
    editorDesc: "运动、户外、体验类宝藏，会在这里慢慢长出来。"
  },
  coin: {
    code: "coin",
    index: "08",
    mark: "兑",
    title: "金币兑换处",
    kicker: "COIN EXCHANGE",
    desc: "把金币换成一点惊喜。",
    editorTitle: "奖励应该看得见",
    editorDesc: "以后这里会放金币兑换、会员权益和小礼物。"
  },
  newshop: {
    code: "newshop",
    index: "09",
    mark: "店",
    title: "新店入驻",
    kicker: "NEW SHOP",
    desc: "让猎人发现你的新坐标。",
    editorTitle: "刚刚开门的会员店",
    editorDesc: "新店先被看见，真实口碑再慢慢长出来。"
  }
}

const TILE_TONES = [
  "pink",
  "cream",
  "grass",
  "sprout",
  "mist",
  "sky",
  "purple",
  "gray",
  "peach"
]

function getDefaultCategory() {
  return CATEGORY_MAP.food
}

function buildTiles(category) {
  const names = [
    "编辑严选",
    "刚刚出现",
    "值得等一等",
    "新人友好",
    "大家在看",
    "小众发现",
    "适合送人",
    "口碑积累中",
    "下一批宝藏"
  ]

  return names.map((name, index) => ({
    key: `${category.code}-${index}`,
    title: name,
    tone: TILE_TONES[index % TILE_TONES.length]
  }))
}

function buildStories(category) {
  return [
    {
      tone: category.code,
      word: category.mark,
      title: `${category.title}里的第一批线索`,
      desc: "先用策展方式把方向搭出来，真实商品和店铺上线后，会慢慢替换这些位置。"
    },
    {
      tone: category.code,
      word: "NEW",
      title: "适合慢慢逛，不适合急着刷",
      desc: "这里更像一张主题选物志，重点不是数量，而是让用户知道为什么值得点进去。"
    }
  ]
}

function triggerLightHaptic() {
  if (!wx || typeof wx.vibrateShort !== "function") return

  try {
    wx.vibrateShort({ type: "medium" })
  } catch (error) {
    try {
      wx.vibrateShort()
    } catch (fallbackError) {
      // Ignore haptic failures in unsupported environments.
    }
  }
}

Page({
  data: {
    category: getDefaultCategory(),
    tiles: buildTiles(getDefaultCategory()),
    stories: buildStories(getDefaultCategory())
  },

  onLoad(options = {}) {
    const code = String(options.code || "food").trim()
    const category = CATEGORY_MAP[code] || getDefaultCategory()

    this.setData({
      category,
      tiles: buildTiles(category),
      stories: buildStories(category)
    })
  },

  handleTileTap() {
    triggerLightHaptic()
    wx.showToast({
      title: "真实宝藏整理中",
      icon: "none"
    })
  },

  handleStoryTap() {
    triggerLightHaptic()
    wx.showToast({
      title: "策展内容整理中",
      icon: "none"
    })
  }
})
