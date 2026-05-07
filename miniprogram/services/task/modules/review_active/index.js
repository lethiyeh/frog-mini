const reviewTask = require("./review")

module.exports = {
  key: "review_active",
  text: "待评价",
  tone: "red",
  sort: 2,
  tasks: [
    reviewTask
  ]
}