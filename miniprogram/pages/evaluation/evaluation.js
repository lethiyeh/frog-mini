Page({
  data: {
    themeClass: "theme-light"
  },

  onLoad() {
    this.applyTheme();
  },

  // 应用主题：跟随系统或用户设置
  applyTheme() {
    const t = wx.getStorageSync("fc_theme") || "light";
    const isDark = t === "dark";
    this.setData({ themeClass: isDark ? "theme-dark" : "theme-light" });

    const bg = isDark ? "#0E1116" : "#F6F7FB";
    wx.setBackgroundColor({
      backgroundColorTop: bg,
      backgroundColorBottom: bg
    });

    wx.setNavigationBarColor({
      frontColor: isDark ? "#ffffff" : "#000000",
      backgroundColor: bg,
      animation: { duration: 0 }
    });
  },

  // 提交评价
  submitEvaluation() {
    wx.showToast({
      title: '评价成功！',
      icon: 'success',
      duration: 2000
    });

    // 这里你可以做后续的评价提交操作
  }
});