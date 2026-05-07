const mainlineModule = require("./modules/mainline/index")
const roleModule = require("./modules/role/index")

function getTaskModules() {
  return [mainlineModule, roleModule].sort((a, b) => {
    return Number(a.sort || 0) - Number(b.sort || 0)
  })
}

function getTaskModuleMap() {
  const modules = getTaskModules()
  return modules.reduce((map, moduleItem) => {
    const key = String((moduleItem && moduleItem.key) || "").trim()
    if (!key) return map
    map[key] = moduleItem
    return map
  }, {})
}

module.exports = {
  getTaskModules,
  getTaskModuleMap
}
