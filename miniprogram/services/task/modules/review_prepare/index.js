const verifyTask = require("./verify")
const browseProductTask = require("./browse-product")
const firstPurchaseTask = require("./first-purchase")

module.exports = {
  key: "review_prepare",
  text: "前置准备",
  tone: "green",
  sort: 1,
  tasks: [
    verifyTask,
    browseProductTask,
    firstPurchaseTask
  ]
}