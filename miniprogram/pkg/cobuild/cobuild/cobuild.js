Page({
  data: {
    cards: [
      {
        key: "suggestion",
        title: "提交建议",
        subtitle: "产品建议、规则建议、体验优化建议",
        tag: "IDEA"
      },
      {
        key: "join",
        title: "共建申请",
        subtitle: "合作意向、城市运营、资源接入与长期参与",
        tag: "JOIN"
      },
      {
        key: "feedback",
        title: "问题反馈",
        subtitle: "页面异常、流程问题、显示错误与使用障碍",
        tag: "FIX"
      },
      {
        key: "record",
        title: "共建记录",
        subtitle: "查看我提交过的建议、反馈与申请记录",
        tag: "LOG"
      }
    ]
  },

  goBack() {
    const pages = getCurrentPages()
    if (pages.length > 1) {
      wx.navigateBack({
        delta: 1
      })
    } else {
      wx.switchTab({
        url: "/pages/base/base"
      })
    }
  },

  openCard(e) {
    const key = e.currentTarget.dataset.key

    if (key === "suggestion") {
      wx.navigateTo({
        url: "/pkg/cobuild/cobuild_suggestion/cobuild_suggestion"
      })
      return
    }

    if (key === "feedback") {
      wx.navigateTo({
        url: "/pkg/cobuild/cobuild_feedback/cobuild_feedback"
      })
      return
    }

    if (key === "join") {
      wx.navigateTo({
        url: "/pkg/cobuild/cobuild_join/cobuild_join"
      })
      return
    }

    if (key === "record") {
      wx.navigateTo({
        url: "/pkg/cobuild/cobuild_record/cobuild_record"
      })
      return
    }
  }
})