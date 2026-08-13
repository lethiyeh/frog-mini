const TYPE_CONFIG = {
  PRODUCT: { key: "product", label: "商品推荐", icon: "袋" },
  GOODS: { key: "product", label: "商品推荐", icon: "袋" },
  ACTIVITY: { key: "activity", label: "活动参与", icon: "人" },
  RADAR: { key: "activity", label: "活动参与", icon: "人" },
  TASK: { key: "task", label: "任务完成", icon: "旗" },
  OPPORTUNITY: { key: "opportunity", label: "机会推荐", icon: "机" },
  PARTNER: { key: "partner", label: "合作连接", icon: "握" }
}

const TYPE_ORDER = [
  { key: "product", label: "商品推荐", icon: "袋" },
  { key: "activity", label: "活动参与", icon: "人" },
  { key: "task", label: "任务完成", icon: "旗" },
  { key: "opportunity", label: "机会推荐", icon: "机" },
  { key: "partner", label: "合作连接", icon: "握" }
]

function normalizeText(value) {
  return String(value || "").trim()
}

function normalizeNumber(value, fallback = 0) {
  const number = Number(value)
  if (!Number.isFinite(number)) return fallback
  return Math.max(0, Math.floor(number))
}

function formatCompactNumber(value) {
  const number = normalizeNumber(value, 0)
  if (number >= 10000) {
    const compact = Math.floor(number / 1000) / 10
    return `${compact}万`
  }
  return String(number)
}

function toDate(value) {
  if (!value) return null
  if (value instanceof Date) return value
  if (typeof value === "number" || typeof value === "string") {
    const parsed = new Date(value)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }
  if (value && value.$date) {
    const parsed = new Date(value.$date)
    return Number.isNaN(parsed.getTime()) ? null : parsed
  }
  return null
}

function formatDate(value) {
  const date = toDate(value)
  if (!date) return "最近"
  return `${date.getMonth() + 1}月${date.getDate()}日`
}

function resolveType(record = {}) {
  const rawType = normalizeText(record.recommend_type || record.recommendType || record.type).toUpperCase()
  return TYPE_CONFIG[rawType] || TYPE_CONFIG.OPPORTUNITY
}

function buildInitialTypeStats() {
  return TYPE_ORDER.map(item => ({
    ...item,
    count: 0
  }))
}

Page({
  data: {
    subjectType: "",
    subjectId: "",
    recommendValue: 0,
    recommendValueDisplay: "0",
    typeStats: buildInitialTypeStats(),
    recordList: [],
    loading: false
  },

  onLoad(options = {}) {
    const recommendValue = normalizeNumber(options.value, 0)
    this.setData({
      subjectType: normalizeText(options.subjectType),
      subjectId: normalizeText(options.subjectId),
      recommendValue,
      recommendValueDisplay: formatCompactNumber(recommendValue)
    })
    this.loadRecommendLogs()
  },

  async loadRecommendLogs() {
    if (!this.data.subjectId) return

    this.setData({ loading: true })
    try {
      const db = wx.cloud.database()
      const _ = db.command
      const subjectFilters = [
        { user_id: this.data.subjectId },
        { subject_id: this.data.subjectId },
        { recommender_subject_id: this.data.subjectId }
      ]

      if (this.data.subjectType) {
        subjectFilters.unshift({
          subject_type: this.data.subjectType,
          subject_id: this.data.subjectId
        })
      }

      const response = await db.collection("fc_recommend_logs")
        .where(_.and([
          { status: "completed" },
          _.or(subjectFilters)
        ]))
        .orderBy("created_at", "desc")
        .limit(50)
        .get()

      this.applyRecommendLogs(response && response.data ? response.data : [])
    } catch (error) {
      console.warn("[recommend-center] loadRecommendLogs failed", error)
      this.setData({
        typeStats: buildInitialTypeStats(),
        recordList: [],
        loading: false
      })
    }
  },

  applyRecommendLogs(list = []) {
    const counters = TYPE_ORDER.reduce((acc, item) => {
      acc[item.key] = 0
      return acc
    }, {})

    const recordList = list.map(record => {
      const type = resolveType(record)
      counters[type.key] = (counters[type.key] || 0) + 1
      return {
        id: normalizeText(record._id || record.id || `${type.key}-${record.created_at || Math.random()}`),
        dateText: formatDate(record.created_at || record.createdAt || record.create_time),
        title: normalizeText(record.target_title || record.targetTitle || record.title) || "完成一次推荐",
        typeLabel: type.label
      }
    })

    const recommendValue = recordList.length || this.data.recommendValue
    this.setData({
      recommendValue,
      recommendValueDisplay: formatCompactNumber(recommendValue),
      typeStats: TYPE_ORDER.map(item => ({
        ...item,
        count: counters[item.key] || 0
      })),
      recordList,
      loading: false
    })
  }
})
