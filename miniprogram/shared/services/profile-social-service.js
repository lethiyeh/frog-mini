const subjectFollowService = require("./subject-follow-service")

function callProfileSocialService(data = {}) {
  if (!wx.cloud || !wx.cloud.callFunction) {
    return Promise.reject(new Error("cloud_not_ready"))
  }

  return wx.cloud.callFunction({
    name: "profile_social_service",
    data
  }).then(response => {
    const result = response && response.result
    if (!result || !result.ok) {
      const error = new Error((result && result.message) || "主页互动服务暂不可用")
      error.code = result && result.code
      throw error
    }
    return result
  })
}

function getFollowStatus(targetFcId) {
  return subjectFollowService.getFollowStatus("personal", targetFcId)
}

function toggleFollow(targetFcId) {
  return subjectFollowService.toggleFollow("personal", targetFcId)
}

function listFollowing() {
  return subjectFollowService.listFollowing().then(result => Object.assign({}, result, {
    followingFcIds: (result.followingSubjects || [])
      .filter(item => item && item.subjectType === "personal")
      .map(item => item.subjectId)
  }))
}

function sendProfileNote({ targetFcId, message }) {
  return callProfileSocialService({
    action: "send_profile_note",
    targetFcId,
    message
  })
}

module.exports = {
  getFollowStatus,
  toggleFollow,
  listFollowing,
  sendProfileNote
}
