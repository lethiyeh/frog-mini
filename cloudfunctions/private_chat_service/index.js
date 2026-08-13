const cloud = require("wx-server-sdk")
const crypto = require("crypto")

cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })

const db = cloud.database()
const CONVERSATION_COLLECTION = "fc_private_conversations"
const MESSAGE_COLLECTION = "fc_private_messages"
const PROFILE_COLLECTION = "fc_user_profiles"
const GUEST_PROFILE_COLLECTION = "fc_guest_profiles"
const ENTITY_OPERATOR_COLLECTION = "fc_entity_operators"
const ENTITY_COLLECTION = "fc_merchant_entities"
const MERCHANT_COLLECTION = "fc_merchants"
const ORDER_COLLECTION = "orders"

function text(value) {
  return String(value || "").trim()
}

function result(ok, data = {}) {
  return Object.assign({ ok }, data)
}

function hash(value) {
  return crypto.createHash("sha256").update(value).digest("hex")
}

function clampPageSize(value, fallback = 20, maximum = 50) {
  const parsed = Math.floor(Number(value))
  if (!Number.isFinite(parsed) || parsed <= 0) return fallback
  return Math.min(parsed, maximum)
}

function buildSortKey(timestamp, id) {
  const safeTimestamp = Math.max(0, Math.floor(Number(timestamp) || 0))
  return `${String(safeTimestamp).padStart(13, "0")}:${text(id)}`
}

async function checkTextContentSecurity(openid, content) {
  if (!cloud.openapi || !cloud.openapi.security || !cloud.openapi.security.msgSecCheck) {
    return result(false, {
      code: "CONTENT_SECURITY_UNAVAILABLE",
      message: "内容安全服务暂不可用，请稍后再试"
    })
  }
  try {
    const response = await cloud.openapi.security.msgSecCheck({
      content,
      version: 2,
      scene: 2,
      openid
    })
    const securityResult = response && response.result ? response.result : {}
    if (text(securityResult.suggest).toLowerCase() !== "pass") {
      return result(false, {
        code: "CONTENT_SECURITY_REJECTED",
        message: "消息内容未通过安全检查"
      })
    }
    return result(true)
  } catch (error) {
    console.error("[private_chat_service] msgSecCheck", error)
    return result(false, {
      code: "CONTENT_SECURITY_UNAVAILABLE",
      message: "内容安全检查失败，请稍后再试"
    })
  }
}

async function firstBy(collection, query) {
  const response = await db.collection(collection).where(query).limit(1).get()
  return response.data && response.data[0] ? response.data[0] : null
}

async function firstByFields(collection, fields, value) {
  const safeValue = text(value)
  if (!safeValue) return null
  for (let index = 0; index < fields.length; index += 1) {
    const found = await firstBy(collection, { [fields[index]]: safeValue })
    if (found) return found
  }
  return null
}

async function findDocument(collection, id) {
  const safeId = text(id)
  if (!safeId) return null
  return db.collection(collection).doc(safeId).get()
    .then(response => response && response.data)
    .catch(() => null)
}

async function getCurrentAccount(openid, actor = {}) {
  const response = await db.collection(PROFILE_COLLECTION)
    .where({ _openid: openid })
    .limit(20)
    .get()
  const profiles = response.data || []
  const actorType = text(actor.subjectType).toLowerCase()
  const actorId = text(actor.subjectId)
  let profile = profiles.find(item => {
    if (actorType === "personal") return text(item.fc_id) === actorId
    if (actorType === "guest") return text(item.guest_id || item.guestId) === actorId
    return false
  }) || profiles[0]
  let guestProfile = null
  if (actorType === "guest" && actorId) {
    guestProfile = await firstBy(GUEST_PROFILE_COLLECTION, {
      openid,
      guest_id: actorId
    })
  }
  if (!guestProfile && !profile) {
    guestProfile = await firstBy(GUEST_PROFILE_COLLECTION, { openid })
  }
  profile = profile || guestProfile
  if (!profile) return null
  return {
    openid,
    profile,
    fcId: text(profile.fc_id),
    guestId: text(profile.guest_id || profile.guestId),
    nickname: text(profile.nickname || profile.nickName) || "用户"
  }
}

async function validateActor(account, actor = {}) {
  const subjectType = text(actor.subjectType).toLowerCase()
  const subjectId = text(actor.subjectId)
  const subjectName = text(actor.subjectName)
  if (!subjectId) return null

  if (subjectType === "personal" && account.fcId && subjectId === account.fcId) {
    return {
      subjectType: "personal",
      subjectId,
      subjectName: subjectName || account.nickname,
      participantKey: `personal:${subjectId}`
    }
  }

  if (subjectType === "guest" && account.guestId && subjectId === account.guestId) {
    return {
      subjectType: "guest",
      subjectId,
      subjectName: subjectName || account.nickname,
      participantKey: `guest:${subjectId}`
    }
  }

  if (subjectType === "entity") {
    const conditions = [{
      ent_id: subjectId,
      operator_openid: account.openid,
      status: "active"
    }]
    if (account.fcId) {
      conditions.push({ ent_id: subjectId, fc_id: account.fcId, status: "active" })
      conditions.push({ ent_id: subjectId, operator_fc_id: account.fcId, status: "active" })
    }
    if (account.guestId) {
      conditions.push({ ent_id: subjectId, guest_id: account.guestId, status: "active" })
      conditions.push({ ent_id: subjectId, operator_guest_id: account.guestId, status: "active" })
    }
    let operator = null
    for (let index = 0; index < conditions.length; index += 1) {
      operator = await firstBy(ENTITY_OPERATOR_COLLECTION, conditions[index])
      if (operator) break
    }
    if (!operator) return null
    const entity = await firstByFields(
      ENTITY_COLLECTION,
      ["ent_id", "merchant_entity_id", "entity_id", "company_id"],
      subjectId
    )
    if (!entity || (text(entity.status) && text(entity.status) !== "active" && text(entity.status) !== "approved")) {
      return null
    }
    return {
      subjectType: "entity",
      subjectId,
      subjectName: subjectName || text(entity.enterprise_name || entity.entity_name || entity.name) || "合作伙伴",
      participantKey: `entity:${subjectId}`,
      operator
    }
  }

  if (subjectType === "store") {
    let merchant = await firstBy(MERCHANT_COLLECTION, { store_id: subjectId })
    if (!merchant) merchant = await firstBy(MERCHANT_COLLECTION, { merchant_id: subjectId })
    const ownerMatched = merchant && account.fcId && [
      merchant.fc_id,
      merchant.merchant_fc_id,
      merchant.owner_fc_id
    ].map(text).includes(account.fcId)
    if (!ownerMatched) return null
    return {
      subjectType: "store",
      subjectId,
      subjectName: subjectName || text(merchant.shop_name) || "店铺",
      participantKey: `store:${subjectId}`
    }
  }

  return null
}

async function findOrder(orderId) {
  const safeId = text(orderId)
  if (!safeId) return null
  const byDocumentId = await findDocument(ORDER_COLLECTION, safeId)
  if (byDocumentId) return byDocumentId
  return firstByFields(
    ORDER_COLLECTION,
    ["order_no", "orderNo", "order_id", "orderId", "id"],
    safeId
  )
}

function getOrderDocumentId(order = {}) {
  return text(order._id || order.id || order.order_id || order.orderId || order.order_no || order.orderNo)
}

function getOrderBuyer(order = {}) {
  const buyerType = text(order.buyer_identity_type).toLowerCase()
  const fcId = text(order.user_fc_id || order.userFcId || order.buyer_fc_id || order.buyerFcId)
  const guestId = text(order.user_guest_id || order.userGuestId || order.guest_id || order.guestId)
  const identityId = text(order.buyer_identity_id)
  if (buyerType === "guest" && (identityId || guestId)) {
    return { identityType: "guest", identityId: identityId || guestId, subjectType: "guest" }
  }
  if ((buyerType === "fc" || buyerType === "personal") && (identityId || fcId)) {
    return { identityType: "fc", identityId: identityId || fcId, subjectType: "personal" }
  }
  if (fcId) return { identityType: "fc", identityId: fcId, subjectType: "personal" }
  if (guestId) return { identityType: "guest", identityId: guestId, subjectType: "guest" }
  return null
}

async function resolveOrderMerchant(order = {}) {
  const storeId = text(order.store_id || order.storeId || order.merchant_store_id || order.merchantStoreId)
  const merchantId = text(order.merchant_id || order.merchantId)
  let merchant = null
  if (storeId) merchant = await firstByFields(MERCHANT_COLLECTION, ["store_id", "merchant_id"], storeId)
  if (!merchant && merchantId) merchant = await firstByFields(MERCHANT_COLLECTION, ["merchant_id", "store_id"], merchantId)
  if (!merchant) return null
  const entId = text(merchant.ent_id || merchant.merchant_entity_id || merchant.entity_id)
  if (!entId) return null
  const entity = await firstByFields(
    ENTITY_COLLECTION,
    ["ent_id", "merchant_entity_id", "entity_id", "company_id"],
    entId
  )
  if (!entity) return null
  return {
    entId,
    storeId: storeId || text(merchant.store_id || merchant.merchant_id),
    merchant,
    entity,
    name: text(merchant.shop_name || merchant.store_name || entity.enterprise_name || entity.entity_name || entity.name) || "合作伙伴",
    avatar: text(merchant.logo_url || merchant.shop_logo_url || entity.logo_url)
  }
}

function buildBuyerParticipant(order, buyer) {
  const name = text(
    order.buyer_name || order.buyerName || order.user_nickname || order.userNickname || order.nickname
  ) || "买家"
  const avatar = text(order.buyer_avatar || order.buyerAvatar || order.user_avatar || order.userAvatar)
  return {
    subjectType: buyer.subjectType,
    subjectId: buyer.identityId,
    subjectName: name,
    subjectNameSnapshot: name,
    avatarUrlSnapshot: avatar,
    participantKey: `${buyer.subjectType}:${buyer.identityId}`
  }
}

function buildMerchantParticipant(merchant) {
  return {
    subjectType: "entity",
    subjectId: merchant.entId,
    subjectName: merchant.name,
    subjectNameSnapshot: merchant.name,
    avatarUrlSnapshot: merchant.avatar,
    participantKey: `entity:${merchant.entId}`
  }
}

function getOrderStatusText(order = {}) {
  return text(order.order_status || order.orderStatus || order.status) || "订单处理中"
}

function getParticipant(conversation, participantKey) {
  const participants = Array.isArray(conversation && conversation.participants)
    ? conversation.participants
    : []
  return participants.find(item => text(item && item.participantKey) === participantKey) || null
}

function getCounterpart(conversation, actorKey) {
  const participants = Array.isArray(conversation && conversation.participants)
    ? conversation.participants
    : []
  return participants.find(item => text(item && item.participantKey) !== actorKey) || null
}

function toConversationListItem(conversation, actor) {
  const actorKey = actor.participantKey
  const counterpart = getCounterpart(conversation, actorKey) || {}
  const isMerchant = actor.subjectType === "entity" && text(conversation.merchant_ent_id) === actor.subjectId
  return {
    conversationId: text(conversation.conversation_id || conversation._id),
    conversationType: text(conversation.conversation_type),
    orderId: text(conversation.order_id),
    orderNo: text(conversation.order_no),
    goodsId: text(conversation.goods_id),
    storeId: text(conversation.store_id),
    merchantEntId: text(conversation.merchant_ent_id),
    counterpartName: text(
      counterpart.subjectNameSnapshot || counterpart.subjectName || counterpart.subject_name_snapshot
    ) || (isMerchant ? "买家" : "合作伙伴"),
    counterpartAvatar: text(
      counterpart.avatarUrlSnapshot || counterpart.avatar_url_snapshot || counterpart.avatarUrl
    ),
    context: conversation.context_snapshot || {},
    lastMessageText: text(conversation.last_message_preview),
    lastMessageAt: conversation.last_message_at || null,
    lastMessageAtMs: Number(conversation.last_message_at_ms || 0),
    unreadCount: Math.max(0, Number(
      isMerchant ? conversation.merchant_unread_count : conversation.buyer_unread_count
    ) || 0),
    activitySortKey: text(conversation.activity_sort_key)
  }
}

async function listConversations(account, event) {
  const actor = await validateActor(account, event.actor)
  if (!actor) return result(false, { code: "ACTOR_FORBIDDEN", message: "当前身份无权读取会话列表" })
  if (!["guest", "personal", "entity"].includes(actor.subjectType)) {
    return result(false, { code: "ACTOR_FORBIDDEN", message: "当前身份暂无订单会话" })
  }
  const pageSize = clampPageSize(event.pageSize)
  const cursor = text(event.cursor)
  const condition = actor.subjectType === "entity"
    ? { merchant_ent_id: actor.subjectId, conversation_type: "order", status: "active" }
    : { buyer_participant_key: actor.participantKey, conversation_type: "order", status: "active" }
  if (cursor) condition.activity_sort_key = db.command.lt(cursor)
  const response = await db.collection(CONVERSATION_COLLECTION)
    .where(condition)
    .orderBy("activity_sort_key", "desc")
    .limit(pageSize + 1)
    .get()
  const rows = response.data || []
  const hasMore = rows.length > pageSize
  const page = hasMore ? rows.slice(0, pageSize) : rows
  const conversations = page.map(item => toConversationListItem(item, actor))
  return result(true, {
    conversations,
    nextCursor: hasMore && page.length ? text(page[page.length - 1].activity_sort_key) : "",
    hasMore,
    actor
  })
}

function assertOrderConversationActor(conversation, actor) {
  if (!conversation || Number(conversation.schema_version) !== 2 || text(conversation.conversation_type) !== "order") {
    return null
  }
  const keys = Array.isArray(conversation.participant_keys) ? conversation.participant_keys : []
  if (!keys.includes(actor.participantKey)) return null
  const isMerchant = actor.subjectType === "entity" && text(conversation.merchant_ent_id) === actor.subjectId
  const isBuyer = text(conversation.buyer_participant_key) === actor.participantKey
  if (!isMerchant && !isBuyer) return null
  return {
    isMerchant,
    isBuyer,
    receiverParticipantKey: isMerchant
      ? text(conversation.buyer_participant_key)
      : text(conversation.merchant_participant_key)
  }
}

async function getUnreadTotal(account, event) {
  const actor = await validateActor(account, event.actor)
  if (!actor) return result(false, { code: "ACTOR_FORBIDDEN", message: "当前身份无权读取未读消息" })
  const isMerchant = actor.subjectType === "entity"
  if (!isMerchant && !["guest", "personal"].includes(actor.subjectType)) {
    return result(false, { code: "ACTOR_FORBIDDEN", message: "当前身份暂无订单会话" })
  }
  const match = isMerchant
    ? { merchant_ent_id: actor.subjectId, conversation_type: "order", status: "active" }
    : { buyer_participant_key: actor.participantKey, conversation_type: "order", status: "active" }
  const unreadField = isMerchant ? "$merchant_unread_count" : "$buyer_unread_count"
  const aggregate = db.command.aggregate
  const response = await db.collection(CONVERSATION_COLLECTION)
    .aggregate()
    .match(match)
    .group({ _id: null, total: aggregate.sum(unreadField) })
    .end()
  const row = response.list && response.list[0]
  return result(true, {
    unreadCount: Math.max(0, Number(row && row.total) || 0),
    actor
  })
}

async function markConversationRead(account, event) {
  const actor = await validateActor(account, event.actor)
  if (!actor) return result(false, { code: "ACTOR_FORBIDDEN", message: "当前身份无权标记已读" })
  const conversationId = text(event.conversationId)
  if (!conversationId) return result(false, { code: "CONVERSATION_REQUIRED", message: "会话编号缺失" })
  const conversation = await loadConversation(conversationId, actor.participantKey)
  const access = assertOrderConversationActor(conversation, actor)
  if (!access) return result(false, { code: "CONVERSATION_FORBIDDEN", message: "无权操作该订单会话" })
  const expectedLastMessageId = text(
    event.lastReadMessageId || event.last_read_message_id || conversation.last_message_id
  )
  const readResult = await db.runTransaction(async transaction => {
    const response = await transaction.collection(CONVERSATION_COLLECTION).doc(conversationId).get()
    const current = response && response.data
    const currentAccess = assertOrderConversationActor(current, actor)
    if (!currentAccess) {
      const error = new Error("无权操作该订单会话")
      error.code = "CONVERSATION_FORBIDDEN"
      throw error
    }
    const currentLastMessageId = text(current.last_message_id)
    if (currentLastMessageId !== expectedLastMessageId) {
      return {
        cleared: false,
        unreadCount: Math.max(0, Number(
          currentAccess.isMerchant ? current.merchant_unread_count : current.buyer_unread_count
        ) || 0),
        lastReadMessageId: expectedLastMessageId,
        latestMessageId: currentLastMessageId
      }
    }
    const now = db.serverDate()
    const nowMs = Date.now()
    const data = currentAccess.isMerchant
      ? {
          merchant_unread_count: 0,
          merchant_last_read_at: now,
          merchant_last_read_at_ms: nowMs,
          merchant_last_read_message_id: expectedLastMessageId,
          updated_at: now,
          updated_at_ms: nowMs
        }
      : {
          buyer_unread_count: 0,
          buyer_last_read_at: now,
          buyer_last_read_at_ms: nowMs,
          buyer_last_read_message_id: expectedLastMessageId,
          updated_at: now,
          updated_at_ms: nowMs
        }
    await transaction.collection(CONVERSATION_COLLECTION).doc(conversationId).update({ data })
    return {
      cleared: true,
      unreadCount: 0,
      lastReadMessageId: expectedLastMessageId,
      latestMessageId: currentLastMessageId
    }
  })
  return result(true, Object.assign({ conversationId }, readResult))
}

async function openOrderConversation(account, event) {
  const actor = await validateActor(account, event.actor)
  if (!actor) return result(false, { code: "ACTOR_FORBIDDEN", message: "当前身份不能打开订单会话" })
  const order = await findOrder(event.orderId)
  if (!order) return result(false, { code: "ORDER_NOT_FOUND", message: "订单不存在" })
  const orderId = getOrderDocumentId(order)
  const buyer = getOrderBuyer(order)
  if (!orderId || !buyer) {
    return result(false, { code: "ORDER_IDENTITY_INCOMPLETE", message: "订单买家身份不完整" })
  }
  const merchant = await resolveOrderMerchant(order)
  if (!merchant) {
    return result(false, { code: "ORDER_MERCHANT_ENTITY_MISSING", message: "订单未关联有效合作伙伴主体" })
  }

  const buyerParticipant = buildBuyerParticipant(order, buyer)
  const merchantParticipant = buildMerchantParticipant(merchant)
  const isBuyer = actor.participantKey === buyerParticipant.participantKey
  const isMerchant = actor.subjectType === "entity" && actor.subjectId === merchant.entId
  if (!isBuyer && !isMerchant) {
    return result(false, { code: "ORDER_CONVERSATION_FORBIDDEN", message: "无权打开该订单会话" })
  }

  const conversationId = hash([
    "v2",
    "order",
    orderId,
    buyer.identityType,
    buyer.identityId,
    merchant.entId
  ].join("|"))
  const existing = await findDocument(CONVERSATION_COLLECTION, conversationId)
  if (existing) {
    const existingKeys = Array.isArray(existing.participant_keys) ? existing.participant_keys : []
    const matchesOrderConversation = Number(existing.schema_version) === 2 &&
      text(existing.conversation_type) === "order" &&
      text(existing.order_id) === orderId &&
      text(existing.buyer_identity_type) === buyer.identityType &&
      text(existing.buyer_identity_id) === buyer.identityId &&
      text(existing.merchant_ent_id) === merchant.entId &&
      existingKeys.includes(buyerParticipant.participantKey) &&
      existingKeys.includes(merchantParticipant.participantKey)
    if (!matchesOrderConversation) {
      return result(false, { code: "CONVERSATION_CONFLICT", message: "订单会话记录冲突，请联系平台处理" })
    }
    return result(true, {
      conversationId,
      actor,
      target: isBuyer ? merchantParticipant : buyerParticipant,
      conversation: existing,
      created: false
    })
  }

  const now = db.serverDate()
  const nowMs = Date.now()
  const orderNo = text(order.order_no || order.orderNo || orderId)
  const goodsId = text(order.product_id || order.productId || order.goods_id || order.goodsId)
  const productTitle = text(order.product_title || order.productTitle || order.goods_name || order.goodsName || order.title) || "商品订单"
  const productImage = text(order.product_image || order.productImage || order.goods_image || order.goodsImage || order.image)
  const participantKeys = [buyerParticipant.participantKey, merchantParticipant.participantKey].sort()
  const data = {
    _id: conversationId,
    conversation_id: conversationId,
    schema_version: 2,
    conversation_type: "order",
    status: "active",
    participant_keys: participantKeys,
    participants: [buyerParticipant, merchantParticipant],
    buyer_participant_key: buyerParticipant.participantKey,
    merchant_participant_key: merchantParticipant.participantKey,
    order_id: orderId,
    order_no: orderNo,
    goods_id: goodsId,
    store_id: merchant.storeId,
    merchant_ent_id: merchant.entId,
    buyer_identity_type: buyer.identityType,
    buyer_identity_id: buyer.identityId,
    context_snapshot: {
      context_type: "order",
      title: productTitle,
      image: productImage,
      subtitle: `${orderNo ? `订单 ${orderNo.slice(-10)}` : "商品订单"} · ${getOrderStatusText(order)}`
    },
    buyer_unread_count: 0,
    merchant_unread_count: 0,
    buyer_last_read_at: null,
    merchant_last_read_at: null,
    buyer_last_read_message_id: "",
    merchant_last_read_message_id: "",
    last_message_id: "",
    last_message_type: "text",
    last_message_preview: "",
    last_sender_key: "",
    last_message_at: null,
    last_message_at_ms: 0,
    created_at: now,
    created_at_ms: nowMs,
    updated_at: now,
    updated_at_ms: nowMs,
    activity_sort_key: buildSortKey(nowMs, conversationId)
  }
  try {
    await db.collection(CONVERSATION_COLLECTION).add({ data })
  } catch (error) {
    const raced = await findDocument(CONVERSATION_COLLECTION, conversationId)
    if (!raced) throw error
    return result(true, {
      conversationId,
      actor,
      target: isBuyer ? merchantParticipant : buyerParticipant,
      conversation: raced,
      created: false
    })
  }
  return result(true, {
    conversationId,
    actor,
    target: isBuyer ? merchantParticipant : buyerParticipant,
    conversation: data,
    created: true
  })
}

async function resolveTarget(event = {}) {
  const targetEntId = text(event.targetEntId || event.targetEntityId)
  const targetStoreId = text(event.targetStoreId)
  const targetMerchantId = text(event.targetMerchantId)
  const targetFcId = text(event.targetFcId)
  let merchant = null

  if (targetStoreId) merchant = await firstBy(MERCHANT_COLLECTION, { store_id: targetStoreId })
  if (!merchant && targetMerchantId) merchant = await firstBy(MERCHANT_COLLECTION, { merchant_id: targetMerchantId })
  if (!merchant && targetFcId) merchant = await firstBy(MERCHANT_COLLECTION, { fc_id: targetFcId })
  if (!merchant && targetFcId) merchant = await firstBy(MERCHANT_COLLECTION, { merchant_fc_id: targetFcId })

  const entId = targetEntId || text(merchant && (
    merchant.ent_id ||
    merchant.merchant_entity_id ||
    merchant.entity_id
  ))
  const storeId = targetStoreId || text(merchant && (merchant.store_id || merchant.merchant_id))
  const subjectType = entId ? "entity" : "store"
  const subjectId = entId || storeId
  if (!subjectId) return null

  return {
    subjectType,
    subjectId,
    subjectName: text(event.targetName) || text(merchant && (merchant.shop_name || merchant.enterprise_name)) || "企业客服",
    participantKey: `${subjectType}:${subjectId}`,
    targetFcId: targetFcId || text(merchant && (
      merchant.fc_id ||
      merchant.merchant_fc_id ||
      merchant.owner_fc_id
    ))
  }
}

async function loadConversation(conversationId, actorKey) {
  if (!conversationId) return null
  const conversation = await db.collection(CONVERSATION_COLLECTION).doc(conversationId).get()
    .then(response => response && response.data)
    .catch(() => null)
  if (!conversation) return null
  const keys = Array.isArray(conversation.participant_keys) ? conversation.participant_keys : []
  return keys.includes(actorKey) ? conversation : null
}

async function openConversation(account, event) {
  const actor = await validateActor(account, event.actor)
  if (!actor) return result(false, { code: "ACTOR_FORBIDDEN", message: "当前身份不能发起该会话" })
  const target = await resolveTarget(event)
  if (!target) return result(false, { code: "TARGET_NOT_FOUND", message: "企业客服暂不可用" })
  if (actor.participantKey === target.participantKey) {
    return result(false, { code: "SELF_CHAT", message: "不能联系自己的企业" })
  }

  const participantKeys = [actor.participantKey, target.participantKey].sort()
  const conversationId = hash(participantKeys.join("|"))
  const now = db.serverDate()
  const existing = await db.collection(CONVERSATION_COLLECTION).doc(conversationId).get()
    .then(response => response && response.data)
    .catch(() => null)

  const data = {
    conversation_id: conversationId,
    participant_keys: participantKeys,
    participants: [actor, target],
    customer_subject: actor,
    service_subject: target,
    source_product: event.product || {},
    status: "active",
    updated_at: now
  }

  if (existing) {
    await db.collection(CONVERSATION_COLLECTION).doc(conversationId).update({ data })
  } else {
    await db.collection(CONVERSATION_COLLECTION).add({
      data: Object.assign({ _id: conversationId, created_at: now }, data)
    })
  }

  return result(true, {
    conversationId,
    actor,
    target,
    conversation: Object.assign({}, existing || {}, data)
  })
}

async function listMessages(account, event) {
  const actor = await validateActor(account, event.actor)
  if (!actor) return result(false, { code: "ACTOR_FORBIDDEN", message: "当前身份无权读取会话" })
  const conversation = await loadConversation(text(event.conversationId), actor.participantKey)
  if (!conversation) return result(false, { code: "CONVERSATION_FORBIDDEN", message: "无权读取该会话" })

  if (Number(conversation.schema_version) === 2 && text(conversation.conversation_type) === "order") {
    const pageSize = clampPageSize(event.pageSize, 30, 50)
    const cursor = text(event.cursor)
    const condition = { conversation_id: conversation._id, status: "normal" }
    if (cursor) condition.message_sort_key = db.command.lt(cursor)
    const response = await db.collection(MESSAGE_COLLECTION)
      .where(condition)
      .orderBy("message_sort_key", "desc")
      .limit(pageSize + 1)
      .get()
    const rows = response.data || []
    const hasMore = rows.length > pageSize
    const page = hasMore ? rows.slice(0, pageSize) : rows
    const messages = page.slice().reverse()
    return result(true, {
      messages,
      conversation,
      nextCursor: hasMore && page.length ? text(page[page.length - 1].message_sort_key) : "",
      hasMore
    })
  }

  const legacyResponse = await db.collection(MESSAGE_COLLECTION)
    .where({ conversation_id: conversation._id, status: "normal" })
    .orderBy("created_at", "desc")
    .limit(50)
    .get()
  const messages = (legacyResponse.data || []).reverse()
  return result(true, { messages, conversation, nextCursor: "", hasMore: false })
}

async function sendMessage(account, event) {
  const actor = await validateActor(account, event.actor)
  if (!actor) return result(false, { code: "ACTOR_FORBIDDEN", message: "当前身份无权发送消息" })
  const conversation = await loadConversation(text(event.conversationId), actor.participantKey)
  if (!conversation) return result(false, { code: "CONVERSATION_FORBIDDEN", message: "无权发送到该会话" })

  if (Number(conversation.schema_version) === 2 && text(conversation.conversation_type) === "order") {
    return sendOrderTextMessage(account, actor, conversation, event)
  }

  const messageType = text(event.messageType) === "product" ? "product" : "text"
  const content = text(event.content)
  const product = event.product && typeof event.product === "object" ? event.product : {}
  if (messageType === "text" && (!content || content.length > 500)) {
    return result(false, { code: "INVALID_MESSAGE", message: "请输入 1 到 500 字消息" })
  }
  if (messageType === "product" && !text(product.id)) {
    return result(false, { code: "INVALID_PRODUCT", message: "商品信息不完整" })
  }

  const clientMessageId = text(event.clientMessageId)
  if (clientMessageId) {
    const duplicate = await firstBy(MESSAGE_COLLECTION, {
      conversation_id: conversation._id,
      client_message_id: clientMessageId,
      sender_participant_key: actor.participantKey
    })
    if (duplicate) return result(true, { message: duplicate, duplicated: true })
  }

  const messageId = crypto.randomBytes(16).toString("hex")
  const now = db.serverDate()
  const message = {
    _id: messageId,
    message_id: messageId,
    client_message_id: clientMessageId,
    conversation_id: conversation._id,
    sender_subject_type: actor.subjectType,
    sender_subject_id: actor.subjectId,
    sender_subject_name: actor.subjectName,
    sender_participant_key: actor.participantKey,
    operator_fc_id: account.fcId,
    operator_openid: account.openid,
    message_type: messageType,
    content: messageType === "text" ? content : "",
    product: messageType === "product" ? product : {},
    status: "normal",
    created_at: now,
    updated_at: now
  }
  await db.collection(MESSAGE_COLLECTION).add({ data: message })
  await db.collection(CONVERSATION_COLLECTION).doc(conversation._id).update({
    data: {
      last_message_type: messageType,
      last_message_preview: messageType === "product" ? `[商品] ${text(product.title)}` : content.slice(0, 80),
      last_sender_key: actor.participantKey,
      last_message_at: now,
      updated_at: now
    }
  })
  return result(true, { message })
}

async function sendOrderTextMessage(account, actor, conversation, event) {
  const access = assertOrderConversationActor(conversation, actor)
  if (!access) return result(false, { code: "CONVERSATION_FORBIDDEN", message: "无权发送到该订单会话" })
  const content = text(event.content)
  if (!content || content.length > 500) {
    return result(false, { code: "INVALID_MESSAGE", message: "请输入 1 到 500 字消息" })
  }
  const clientMessageId = text(event.clientMessageId)
  if (!clientMessageId || clientMessageId.length > 100) {
    return result(false, { code: "CLIENT_MESSAGE_ID_REQUIRED", message: "消息发送标识无效，请重试" })
  }
  const messageId = hash([
    "v2",
    conversation._id,
    actor.participantKey,
    clientMessageId
  ].join("|"))
  const existing = await findDocument(MESSAGE_COLLECTION, messageId)
  if (existing) {
    const isSameMessage = text(existing.conversation_id) === conversation._id &&
      text(existing.sender_participant_key) === actor.participantKey &&
      text(existing.client_message_id) === clientMessageId
    if (!isSameMessage) {
      return result(false, { code: "MESSAGE_CONFLICT", message: "消息记录冲突，请重新发送" })
    }
    return result(true, { message: existing, duplicated: true })
  }

  const security = await checkTextContentSecurity(account.openid, content)
  if (!security.ok) return security
  const nowMs = Date.now()
  const sortKey = buildSortKey(nowMs, messageId)
  const transactionResult = await db.runTransaction(async transaction => {
    const conversationResponse = await transaction.collection(CONVERSATION_COLLECTION)
      .doc(conversation._id)
      .get()
    const currentConversation = conversationResponse && conversationResponse.data
    const currentAccess = assertOrderConversationActor(currentConversation, actor)
    if (!currentAccess) {
      const error = new Error("无权发送到该订单会话")
      error.code = "CONVERSATION_FORBIDDEN"
      throw error
    }
    const duplicateResponse = await transaction.collection(MESSAGE_COLLECTION)
      .doc(messageId)
      .get()
      .catch(() => null)
    if (duplicateResponse && duplicateResponse.data) {
      return { message: duplicateResponse.data, duplicated: true }
    }
    const now = db.serverDate()
    const message = {
      _id: messageId,
      message_id: messageId,
      client_message_id: clientMessageId,
      conversation_id: conversation._id,
      conversation_type: "order",
      sender_subject_type: actor.subjectType,
      sender_subject_id: actor.subjectId,
      sender_subject_name_snapshot: actor.subjectName,
      sender_participant_key: actor.participantKey,
      receiver_participant_key: currentAccess.receiverParticipantKey,
      operator_fc_id: account.fcId,
      operator_guest_id: account.guestId,
      operator_openid: account.openid,
      message_type: "text",
      content,
      content_security_status: "passed",
      status: "normal",
      created_at: now,
      created_at_ms: nowMs,
      updated_at: now,
      updated_at_ms: nowMs,
      message_sort_key: sortKey
    }
    await transaction.collection(MESSAGE_COLLECTION).add({ data: message })
    const update = {
      last_message_id: messageId,
      last_message_type: "text",
      last_message_preview: content.slice(0, 80),
      last_sender_key: actor.participantKey,
      last_message_at: now,
      last_message_at_ms: nowMs,
      updated_at: now,
      updated_at_ms: nowMs,
      activity_sort_key: buildSortKey(nowMs, conversation._id)
    }
    if (currentAccess.isMerchant) {
      update.buyer_unread_count = db.command.inc(1)
    } else {
      update.merchant_unread_count = db.command.inc(1)
    }
    await transaction.collection(CONVERSATION_COLLECTION).doc(conversation._id).update({ data: update })
    return { message, duplicated: false }
  })
  return result(true, transactionResult)
}

exports.main = async (event = {}) => {
  const openid = text(cloud.getWXContext().OPENID)
  if (!openid) return result(false, { code: "NO_OPENID", message: "未获取到微信身份" })

  try {
    const account = await getCurrentAccount(openid, event.actor)
    if (!account) return result(false, { code: "NO_ACCOUNT", message: "请先登录账号" })
    const action = text(event.action)
    if (action === "open_order_conversation") return await openOrderConversation(account, event)
    if (action === "list_conversations") return await listConversations(account, event)
    if (action === "get_unread_total") return await getUnreadTotal(account, event)
    if (action === "mark_conversation_read") return await markConversationRead(account, event)
    if (action === "open_conversation") return await openConversation(account, event)
    if (action === "list_messages") return await listMessages(account, event)
    if (action === "send_message") return await sendMessage(account, event)
    return result(false, { code: "INVALID_ACTION", message: "不支持的私聊操作" })
  } catch (error) {
    console.error("[private_chat_service]", error)
    return result(false, {
      code: "SERVICE_ERROR",
      message: error && error.message ? error.message : "私聊服务暂不可用"
    })
  }
}
