const moduleConfig = require("./module.config")
const newbieIntroTask = require("./tasks/newbie_intro")
const newbieStepsTask = require("./tasks/newbie_steps")
const newbieTradeTask = require("./tasks/newbie_trade")
const resetNewbieGuidesTask = require("./tasks/reset_newbie_guides")
const { buildNewbieItems } = require("./build-items")
const { markTaskViewed, resetGuides } = require("./actions")

const tasks = [
  newbieIntroTask,
  newbieStepsTask,
  newbieTradeTask,
  resetNewbieGuidesTask
]

module.exports = {
  ...moduleConfig,
  tasks,

  buildItems(options = {}) {
    return buildNewbieItems({
      tasks,
      ...options
    })
  },

  markTaskViewed,
  resetGuides
}