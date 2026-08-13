const db = wx.cloud.database()

const {
  normalizeText
} = require("../../services/review/review-utils")

const {
  buildTaskFromOrder,
  fetchOrderById,
  normalizeOrder
} = require("../../services/review/review-order-service")

const {
  submitReviewTask
} = require("../../services/review/review-submit-service")

const REVIEW_NPC_INTRO_DISABLED_KEY = "review_task_npc_intro_disabled"

Page({
  data: {
    id: "",
    order: null,
    reviewTasks: [],
    statsCount: 0,
    loading: false,
    showReviewNpcIntro: false,
    levelOptions: [
      {
        key: "recommend",
        label: "值得推荐",
        shortTag: "推荐",
        desc: "愿意继续买，也愿意推荐给别人。"
      },
      {
        key: "hold",
        label: "先放一放",
        shortTag: "观察",
        desc: "不算差，但我还想再观察一下。"
      },
      {
        key: "not_recommend",
        label: "暂不推荐",
        shortTag: "谨慎",
        desc: "目前体验一般，我不会轻易推荐。"
      },
      {
        key: "blacklist",
        label: "直接拉黑",
        shortTag: "避开",
        desc: "这次体验不行，我会直接避开。"
      }
    ]
  },

  onLoad(options) {
    const id = normalizeText(options && (options.id || options.orderId))
    this.setData({ id })
    this.prepareReviewNpcIntro()
    this.loadOrder(id)
  },

  onShow() {
    if (this.data.id) {
      this.loadOrder(this.data.id)
    }
  },

  async loadOrder(id) {
    const safeId = normalizeText(id)
    if (!safeId) {
      this.setData({
        order: null,
        reviewTasks: [],
        statsCount: 0
      })
      return
    }

    this.setData({ loading: true })

    try {
      const rawOrder = await fetchOrderById(db, safeId)

      if (!rawOrder) {
        this.setData({
          order: null,
          reviewTasks: [],
          statsCount: 0
        })

        wx.showToast({
          title: "订单不存在",
          icon: "none"
        })
        return
      }

      const order = normalizeOrder(rawOrder)
      const task = buildTaskFromOrder(order, this.data.levelOptions)
      const reviewTasks = task ? [task] : []

      this.setData({
        order,
        reviewTasks,
        statsCount: reviewTasks.length
      })
    } catch (error) {
      console.error("读取订单失败：", error)
      wx.showToast({
        title: "订单读取失败",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  },

  updateTaskField(taskIndex, field, value) {
    const index = Number(taskIndex)
    if (!Number.isInteger(index) || index < 0) return

    this.setData({
      [`reviewTasks[${index}].${field}`]: value
    })
  },

  selectLevel(e) {
    const taskIndex = Number(e.currentTarget.dataset.taskIndex)
    const levelKey = normalizeText(e.currentTarget.dataset.levelKey)
    if (!levelKey) return

    this.updateTaskField(taskIndex, "selectedLevel", levelKey)
  },

  onCommentInput(e) {
    const taskIndex = Number(e.currentTarget.dataset.taskIndex)
    this.updateTaskField(taskIndex, "comment", normalizeText(e.detail.value))
  },

  handleResetTasks() {
    if (this.data.id) {
      this.loadOrder(this.data.id)
    }
  },

  noop() {},

  prepareReviewNpcIntro() {
    let disabled = false

    try {
      disabled = wx.getStorageSync(REVIEW_NPC_INTRO_DISABLED_KEY) === true
    } catch (error) {
      disabled = false
    }

    this.setData({
      showReviewNpcIntro: !disabled
    })
  },

  vibrateLight() {
    if (typeof wx === "undefined" || typeof wx.vibrateShort !== "function") return

    try {
      wx.vibrateShort({
        type: "medium"
      })
    } catch (error) {
      wx.vibrateShort()
    }
  },

  closeReviewNpcIntro() {
    this.vibrateLight()
    this.setData({
      showReviewNpcIntro: false
    })
  },

  disableReviewNpcIntro() {
    this.vibrateLight()

    try {
      wx.setStorageSync(REVIEW_NPC_INTRO_DISABLED_KEY, true)
    } catch (error) {
      console.warn("写入评价任务引导状态失败：", error)
    }

    this.setData({
      showReviewNpcIntro: false
    })
  },

  goBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack({
        delta: 1
      })
      return
    }

    wx.switchTab({
      url: "/pages/task/task"
    })
  },

  async submitReview(e) {
    if (this.data.loading) return

    this.vibrateLight()

    const taskIndex = Number(e.currentTarget.dataset.taskIndex)
    const task = (this.data.reviewTasks || [])[taskIndex]
    const order = this.data.order

    if (!task || !order || !order._id) return

    this.setData({ loading: true })

    try {
      const result = await submitReviewTask({
        db,
        order,
        task
      })

      if (!result || !result.ok) {
        wx.showToast({
          title: (result && result.message) || "提交失败，请重试",
          icon: "none"
        })
        return
      }

      await this.loadOrder(order._id)

      wx.showToast({
        title: result.rewardGranted ? `评价完成 +${result.rewardCoins}金币` : "评价已更新",
        icon: "none"
      })

      setTimeout(() => {
        this.goBack()
      }, 700)
    } catch (error) {
      console.error("提交评价失败：", error)
      wx.showToast({
        title: "提交失败，请重试",
        icon: "none"
      })
    } finally {
      this.setData({ loading: false })
    }
  }
})
