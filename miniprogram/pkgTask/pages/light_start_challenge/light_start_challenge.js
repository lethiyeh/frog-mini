const BUBBLE_PUBLISH_PATH = "/pkgBubble/pages/bubble_publish/bubble_publish"

Page({
  data: {
    guideRole: {
      name: "嗑豆",
      avatar: "/images/npc/kedou.png",
      text: "先拿一个小任务跑通闭环，不用一下子把公司做大。"
    },
    steps: [
      {
        no: "01",
        title: "选择任务",
        desc: "从一个商品、一条内容或一个合作需求开始。"
      },
      {
        no: "02",
        title: "完成推荐",
        desc: "把你的真实体验、理由和适合人群说清楚。"
      },
      {
        no: "03",
        title: "获得结果",
        desc: "记录反馈、成交和下一次可复用的动作。"
      }
    ],
    taskTypes: [
      {
        key: "goods",
        title: "推荐商品",
        desc: "选一个可推荐商品，写出适合谁。",
        color: "#F3D36B",
        actionText: "去看看"
      },
      {
        key: "content",
        title: "内容共创",
        desc: "把一次体验变成一条可传播内容。",
        color: "#CFE7F7",
        actionText: "先了解"
      },
      {
        key: "cooperation",
        title: "发布合作需求",
        desc: "说清你需要的人、资源或机会。",
        color: "#D8C8EA",
        actionText: "去发布"
      }
    ],
    featuredTasks: [
      {
        title: "推荐一个你真正愿意复购的商品",
        rewardText: "有效购买后产生奖励",
        difficulty: "新手",
        targetUser: "第一次做推荐的人",
        actionText: "领取任务"
      },
      {
        title: "写一条 100 字真实体验说明",
        rewardText: "获得内容共创记录",
        difficulty: "简单",
        targetUser: "内容型创业者",
        actionText: "开始写"
      },
      {
        title: "为一个线下活动找 1 位合适参与者",
        rewardText: "有效报名后记录结果",
        difficulty: "进阶",
        targetUser: "本地生活推荐者",
        actionText: "去尝试"
      },
      {
        title: "发布一个小合作需求",
        rewardText: "获得合作线索",
        difficulty: "新手",
        targetUser: "自由职业者和小团队",
        actionText: "发布需求"
      }
    ]
  },

  playFeedback() {
    if (typeof wx.vibrateShort !== "function") return

    wx.vibrateShort({
      type: "medium",
      fail() {
        wx.vibrateShort()
      }
    })
  },

  showPreparingToast(title = "挑战入口准备中") {
    wx.showToast({
      title,
      icon: "none"
    })
  },

  handleStartTap() {
    this.playFeedback()
    this.showPreparingToast("挑战入口准备中")
  },

  handleTypeTap(e) {
    const key = e.currentTarget.dataset.key || ""

    this.playFeedback()

    if (key === "cooperation") {
      wx.navigateTo({
        url: BUBBLE_PUBLISH_PATH,
        fail: () => {
          this.showPreparingToast("合作发布入口准备中")
        }
      })
      return
    }

    this.showPreparingToast("任务入口准备中")
  },

  handleTaskTap(e) {
    const index = Number(e.currentTarget.dataset.index || 0)
    const task = this.data.featuredTasks[index] || {}

    this.playFeedback()
    this.showPreparingToast(task.actionText || "任务入口准备中")
  }
})
