const moduleConfig = require("./module.config")

const welcomeTask = require("./tasks/welcome")
const uniqueIdentityTask = require("./tasks/unique_identity")
const treasureWhereTask = require("./tasks/treasure_where")
const radarGuessTask = require("./tasks/radar_guess")
const bubbleVisitTask = require("./tasks/bubble_visit")

const {
  buildNewbieItems,
  buildNewbieCollectionCards
} = require("./build-items")
const {
  loadNewbieState,
  completeNewbieTask,
  resetNewbieTeaching
} = require("./actions")

const tasks = [
  welcomeTask,
  uniqueIdentityTask,
  treasureWhereTask,
  radarGuessTask,
  bubbleVisitTask
]

module.exports = {
  ...moduleConfig,
  tasks,

  async loadState(options = {}) {
    return loadNewbieState(options)
  },

  async completeTask(options = {}) {
    return completeNewbieTask({
      tasks,
      rewardAmount: moduleConfig.rewardAmount || 100,
      ...options
    })
  },

  async resetTeaching(options = {}) {
    return resetNewbieTeaching(options)
  },

  buildItems(options = {}) {
    return buildNewbieItems({
      tasks,
      ...options
    })
  },

  buildCollectionCards(options = {}) {
    return buildNewbieCollectionCards({
      tasks,
      ...options
    })
  }
}
