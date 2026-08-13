function callBubbleNoteService(data = {}) {
  if (!wx.cloud || !wx.cloud.callFunction) {
    return Promise.reject(new Error("cloud_not_ready"))
  }

  return wx.cloud.callFunction({
    name: "bubble_note_service",
    data
  }).then(response => {
    const result = response && response.result
    if (!result || !result.ok) {
      const error = new Error((result && result.message) || "小纸条服务暂不可用")
      error.code = result && result.code
      throw error
    }
    return result
  })
}

function sendBubbleNote({ bubbleId, message, contact }) {
  return callBubbleNoteService({
    action: "send",
    bubbleId,
    message,
    contact
  })
}

function listReceivedBubbleNotes({ offset = 0, limit = 20 } = {}) {
  return callBubbleNoteService({
    action: "list",
    offset,
    limit
  })
}

module.exports = {
  sendBubbleNote,
  listReceivedBubbleNotes
}
