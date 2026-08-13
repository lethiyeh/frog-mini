function callPrivateChatService(data = {}) {
  if (!wx.cloud || !wx.cloud.callFunction) {
    return Promise.reject(new Error("私聊服务暂不可用"))
  }
  return wx.cloud.callFunction({
    name: "private_chat_service",
    data
  }).then(response => {
    const result = response && response.result
    if (!result || !result.ok) {
      const error = new Error((result && result.message) || "私聊服务暂不可用")
      error.code = result && result.code
      throw error
    }
    return result
  })
}

module.exports = {
  openOrderConversation(data) {
    return callPrivateChatService(Object.assign({ action: "open_order_conversation" }, data))
  },
  listConversations(data) {
    return callPrivateChatService(Object.assign({ action: "list_conversations" }, data))
  },
  getUnreadTotal(data) {
    return callPrivateChatService(Object.assign({ action: "get_unread_total" }, data))
  },
  markConversationRead(data) {
    return callPrivateChatService(Object.assign({ action: "mark_conversation_read" }, data))
  },
  sendTextMessage(data) {
    return callPrivateChatService(Object.assign({ action: "send_message", messageType: "text" }, data))
  },
  openConversation(data) {
    return callPrivateChatService(Object.assign({ action: "open_conversation" }, data))
  },
  listMessages(data) {
    return callPrivateChatService(Object.assign({ action: "list_messages" }, data))
  },
  sendMessage(data) {
    return callPrivateChatService(Object.assign({ action: "send_message" }, data))
  }
}
