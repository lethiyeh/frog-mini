Page({

  data: {

    products: [

      {
        id: "1001",
        title: "香茅草烤鱼",
        price: "88",
        image: "https://dummyimage.com/400x300/58cc02/ffffff&text=FROG"
      },

      {
        id: "1002",
        title: "傣味手抓饭",
        price: "68",
        image: "https://dummyimage.com/400x300/ff9600/ffffff&text=FROG"
      },

      {
        id: "1003",
        title: "版纳凉拌鸡",
        price: "48",
        image: "https://dummyimage.com/400x300/1cb0f6/ffffff&text=FROG"
      }

    ]

  },

  openProduct(e) {

    const id = e.currentTarget.dataset.id

    const ref = "FC-000001"

    const url = "/pages/product/product?id=" + id + "&ref=" + ref

    console.log("跳转URL:", url)

    wx.navigateTo({
      url: url
    })

  }

})