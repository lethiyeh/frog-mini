Page({
  onLoad(options) {
    const goodsId = String((options && options.id) || "").trim()
    const query = goodsId ? `?id=${goodsId}&mode=edit` : ""

    wx.redirectTo({
      url: `/pkgBase/pages/merchant_goods_publish/merchant_goods_publish${query}`
    })
  }
})
