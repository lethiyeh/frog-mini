const MODULE_CARDS = [
  {
    code: "food",
    index: "01",
    mark: "吃",
    title: "好吃的",
    hint: "先看看，嘴巴会记得。",
    button: "去看看"
  },
  {
    code: "fun",
    index: "02",
    mark: "玩",
    title: "好玩的",
    hint: "有些快乐，拆开才知道。",
    button: "去看看"
  },
  {
    code: "beauty",
    index: "03",
    mark: "看",
    title: "好看的",
    hint: "先被吸引，再慢慢挑。",
    button: "去看看"
  },
  {
    code: "useful",
    index: "04",
    mark: "用",
    title: "好用的",
    hint: "用过之后，才知道值不值。",
    button: "去看看"
  },
  {
    code: "care",
    index: "05",
    mark: "养",
    title: "好养的",
    hint: "给小家伙们挑点像样的。",
    button: "去看看"
  },
  {
    code: "study",
    index: "06",
    mark: "学",
    title: "好学的",
    hint: "有些东西，越看越想带走。",
    button: "去看看"
  },
  {
    code: "active",
    index: "07",
    mark: "动",
    title: "好动的",
    hint: "让身体和心情都动起来。",
    button: "去看看"
  },
  {
    code: "coin",
    index: "08",
    mark: "兑",
    title: "金币兑换处",
    hint: "把金币换成一点惊喜。",
    button: "去兑换"
  },
  {
    code: "newshop",
    index: "09",
    mark: "店",
    title: "新店入驻",
    hint: "让猎人发现你的新坐标。",
    button: "去入驻"
  }
]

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

Component({
  data: {
    moduleCards: MODULE_CARDS
  },

  methods: {
    handleTap(e) {
      triggerLightHaptic()

      const { code, title } = e.currentTarget.dataset || {}
      this.triggerEvent("featuredtap", {
        code: code || "",
        title: title || ""
      })
    }
  }
})
