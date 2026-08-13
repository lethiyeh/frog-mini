# Frog Mini 统一私聊数据模型

## 1. 定位与本阶段边界

Frog Mini 只保留一套异步私聊底座，复用现有：

- `fc_private_conversations`
- `fc_private_messages`
- `private_chat_service`
- `miniprogram/shared/services/private-chat-service.js`
- `miniprogram/pkgBubble/pages/private_chat/private_chat`

统一模型预留三种业务会话：

- `order`：商品订单会话
- `note`：小纸条后续会话
- `collaboration`：合作意向会话

当前施工只允许创建和读取 `order` 会话。`note` 与 `collaboration` 只预留枚举和通用字段，不在本批接入口、写业务规则或制造演示数据。

## 2. 主体与参与方

统一参与主体：

```json
{
  "subject_type": "guest | personal | entity",
  "subject_id": "GUEST-ID | FC-ID | ENT-ID",
  "participant_key": "guest:<GUEST-ID> | personal:<FC-ID> | entity:<ENT-ID>",
  "subject_name_snapshot": "",
  "avatar_url_snapshot": ""
}
```

规则：

- 普通买家使用 `guest:GUEST-ID`。
- OPC 买家使用 `personal:FC-ID`。
- 商家统一使用 `entity:ENT-ID`，不以店铺或操作人作为订单聊天责任主体。
- `operatorFcId / operatorGuestId / operatorOpenid` 只用于权限校验与消息审计。
- 打开、读取或发送聊天不得改变当前在线身份。

## 3. 订单会话唯一性

一笔订单只允许一条正式订单会话：

```text
conversationId = sha256(
  "v2|order|<orderDocumentId>|<buyerIdentityType>|<buyerIdentityId>|<merchantEntId>"
)
```

- `orderDocumentId` 优先使用订单文档 `_id`，不使用可变展示标题。
- `buyerIdentityType` 沿用订单可信快照 `guest | fc`。
- 同一买家与同一商家的不同订单不得合并。
- 旧版按双方主体生成的会话不自动迁移为订单会话，也不与新会话合并。

## 4. `fc_private_conversations`

订单会话核心结构：

```json
{
  "_id": "<conversationId>",
  "conversation_id": "<conversationId>",
  "schema_version": 2,
  "conversation_type": "order",
  "status": "active | closed",

  "participant_keys": ["guest:GUEST-...", "entity:ENT-..."],
  "participants": [],
  "buyer_participant_key": "guest:GUEST-... | personal:FC-...",
  "merchant_participant_key": "entity:ENT-...",

  "order_id": "<orders._id>",
  "order_no": "",
  "goods_id": "",
  "store_id": "",
  "merchant_ent_id": "ENT-...",
  "buyer_identity_type": "guest | fc",
  "buyer_identity_id": "GUEST-... | FC-...",

  "context_snapshot": {
    "context_type": "order",
    "title": "商品名称",
    "image": "",
    "subtitle": "订单尾号 · 订单状态"
  },

  "buyer_unread_count": 0,
  "merchant_unread_count": 0,
  "buyer_last_read_at": null,
  "merchant_last_read_at": null,
  "buyer_last_read_message_id": "",
  "merchant_last_read_message_id": "",

  "last_message_id": "",
  "last_message_type": "text",
  "last_message_preview": "",
  "last_sender_key": "",
  "last_message_at": null,
  "last_message_at_ms": 0,

  "created_at": null,
  "created_at_ms": 0,
  "updated_at": null,
  "updated_at_ms": 0,
  "activity_sort_key": "<13位毫秒时间>:<conversationId>"
}
```

说明：

- 顶层订单字段用于权限校验、筛选和索引；不能只存进 `context_snapshot`。
- `context_snapshot` 只服务聊天页简洁展示，不替代订单真实数据。
- 会话列表按当前身份动态生成 `counterpartName / counterpartAvatar / unreadCount`，不额外复制一张会话列表表。
- 未读数必须由云函数更新，不读取本地 storage 作为事实来源。

## 5. `fc_private_messages`

首版只允许 `text`：

```json
{
  "_id": "<messageId>",
  "message_id": "<messageId>",
  "client_message_id": "<clientMessageId>",
  "conversation_id": "<conversationId>",
  "conversation_type": "order",

  "sender_subject_type": "guest | personal | entity",
  "sender_subject_id": "",
  "sender_subject_name_snapshot": "",
  "sender_participant_key": "",
  "receiver_participant_key": "",

  "operator_fc_id": "",
  "operator_guest_id": "",
  "operator_openid": "",

  "message_type": "text",
  "content": "",
  "content_security_status": "passed",
  "status": "normal | blocked | withdrawn",

  "created_at": null,
  "created_at_ms": 0,
  "updated_at": null,
  "updated_at_ms": 0,
  "message_sort_key": "<13位毫秒时间>:<messageId>"
}
```

规则：

- 正文去除首尾空白后为 1 至 500 字。
- `client_message_id` 由客户端生成，同一发送者在同一会话内幂等。
- 消息写入、会话摘要、最后消息时间和接收方未读递增必须在同一云端事务完成。
- 内容安全未通过时不写正常消息、不更新摘要、不递增未读。
- 发送失败消息只保留在页面临时状态，重试沿用同一 `client_message_id`，不能伪造云端成功消息。

## 6. 可信订单解析与权限

前端打开订单会话只提交：

```json
{
  "orderId": "",
  "actor": {
    "subjectType": "guest | personal | entity",
    "subjectId": ""
  }
}
```

云函数必须：

1. 从 `orders` 按 `_id` 优先读取真实订单，兼容 `order_no / orderNo / order_id / orderId / id` 查找。
2. 从订单读取并校验 `buyer_identity_type / buyer_identity_id`，兼容 `user_fc_id / user_guest_id`。
3. 从订单读取 `product_id / store_id / merchant_id`。
4. 用 `store_id / merchant_id` 查询 `fc_merchants`，解析 `ent_id / merchant_entity_id / entity_id`。
5. 无法解析真实 ENT-ID 时返回明确错误，禁止退化为商家 FC-ID、店铺 ID 或前端传入 ENT-ID。
6. 买家侧要求当前微信账号真实拥有订单买家身份。
7. 商家侧要求当前在线主体就是该 `merchant_ent_id`，且当前操作人在 `fc_entity_operators` 中仍为 `active`。

有效操作人兼容字段：

- `operator_openid`
- `fc_id / operator_fc_id`
- `guest_id / operator_guest_id`

## 7. 分页、未读与已读

- 消息分页：按云端生成的 `message_sort_key=<13位毫秒时间>:<messageId>` 倒序查询，接口返回从旧到新展示的数据和下一页游标。
- 会话分页：买家按 `buyer_participant_key`、商家按 `merchant_ent_id`，再按云端生成的 `activity_sort_key=<13位毫秒时间>:<conversationId>` 倒序。
- 买家发送：只递增 `merchant_unread_count`。
- 商家发送：只递增 `buyer_unread_count`。
- 买家进入会话：提交页面实际读到的 `lastReadMessageId`；事务内确认它仍是最新消息后，幂等清零 `buyer_unread_count` 并更新买家阅读游标。
- 商家进入会话：提交页面实际读到的 `lastReadMessageId`；事务内确认它仍是最新消息后，幂等清零 `merchant_unread_count` 并更新商家阅读游标。
- 标记已读期间若有新消息到达，云端返回 `cleared=false` 并保留未读，禁止误清并发到达的新消息。
- 首版不提供逐条“对方已读”展示。

## 8. 稳定返回结构

会话列表项至少返回：

```json
{
  "conversationId": "",
  "orderId": "",
  "orderNo": "",
  "goodsId": "",
  "storeId": "",
  "merchantEntId": "",
  "counterpartName": "",
  "counterpartAvatar": "",
  "lastMessageText": "",
  "lastMessageAt": null,
  "unreadCount": 0
}
```

后续 `note / collaboration` 可以追加上下文字段，但不得破坏以上订单会话返回结构。

## 9. 索引与权限

建议索引：

### `fc_private_conversations`

- `_id`：系统唯一索引，承接确定性 `conversationId`。
- `buyer_participant_key + conversation_type + status + activity_sort_key`：买家会话列表。
- `merchant_ent_id + conversation_type + status + activity_sort_key`：商家会话列表。
- `buyer_participant_key + conversation_type + buyer_unread_count`：买家未读汇总查询。
- `merchant_ent_id + conversation_type + merchant_unread_count`：商家未读汇总查询。
- `order_id + conversation_type`：订单反查；建议唯一索引，历史数据确认无冲突后再启用。

### `fc_private_messages`

- `conversation_id + status + message_sort_key`：消息分页。
- `conversation_id + sender_participant_key + client_message_id`：发送幂等；建议唯一索引。

权限：

- 两个 collection 均禁止小程序端直接读写。
- 所有查询、发送、已读操作只通过 `private_chat_service`。
- 云函数每次操作都重新校验当前账号、当前在线主体和会话参与权限，不能只信任历史页面参数。

## 10. 现有差距与迁移原则

- 当前订单已固化真实买家身份、商品和店铺字段，但尚未固化 `merchant_ent_id`。
- 当前私聊会话按双方主体合并，不能区分订单。
- 当前消息支持 `product` 卡片，本次订单聊天首版收口为文字；历史商品消息保留读取兼容，不再新增。
- 当前没有会话列表、分页游标、双方未读、幂等已读和内容安全。
- 新模型只对新建订单会话使用 `schema_version=2`；不批量改写旧数据。
- 正式开放前必须完成云函数部署、collection 与索引创建、权限配置、开发者工具和双端真机验证。
