const activeSubjectService = require("./active-subject-service")

function text(value) {
  return String(value || "").trim()
}

function getFollowerSubject() {
  const subject = activeSubjectService.readActiveSubject()
  if (activeSubjectService.isEntitySubject(subject)) {
    return { followerSubjectType: "entity", followerSubjectId: text(subject.entId || subject.subjectId) }
  }
  if (activeSubjectService.isStoreSubject(subject)) {
    return { followerSubjectType: "store", followerSubjectId: text(subject.storeId || subject.subjectId) }
  }
  return { followerSubjectType: "personal", followerSubjectId: text(wx.getStorageSync("fc_id")) }
}

function call(data = {}) {
  if (!wx.cloud || !wx.cloud.callFunction) return Promise.reject(new Error("cloud_not_ready"))
  return wx.cloud.callFunction({
    name: "subject_follow_service",
    data: Object.assign({}, getFollowerSubject(), data)
  }).then(response => {
    const result = response && response.result
    if (!result || !result.ok) {
      const error = new Error((result && result.message) || "关注服务暂不可用")
      error.code = result && result.code
      throw error
    }
    return result
  })
}

function getFollowStatus(targetSubjectType, targetSubjectId) {
  return call({ action: "follow_status", targetSubjectType, targetSubjectId })
}

function toggleFollow(targetSubjectType, targetSubjectId) {
  return call({ action: "toggle_follow", targetSubjectType, targetSubjectId })
}

function listFollowing() {
  return call({ action: "list_following" })
}

module.exports = { getFollowStatus, toggleFollow, listFollowing }
