function safeRun(task, methodName, fallback) {
  if (!task || typeof task[methodName] !== "function") {
    return fallback
  }

  try {
    return task[methodName]()
  } catch (error) {
    return fallback
  }
}

module.exports = {
  safeRun
}