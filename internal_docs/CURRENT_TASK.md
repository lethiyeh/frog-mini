# CURRENT_TASK

本文件只保留当前阶段有效状态。历史与完整回滚记录见：

- `internal_docs/99_HANDOFF_LOGS/2026-08-07_CURRENT_TASK_瘦身前完整归档.md`
- `internal_docs/99_HANDOFF_LOGS/2026-08-08_AI_开发提速阶段记录.md`

## 当前状态

- 模块：Bubble，统一异步私聊底座；首批只施工商品订单聊天。
- GitHub：已建立私有仓库 `lethiyeh/frog-mini`，本地 `origin` 已连接；首次推送前已排除 `.env.local / .cloudbase / .vscode / outputs` 等本机配置与产物。
- 真实聊天页：`miniprogram/pkgBubble/pages/private_chat/private_chat`。
- 真实会话列表页：`miniprogram/pkgBubble/pages/order_conversations/order_conversations`。
- 共享服务：`miniprogram/shared/services/private-chat-service.js`。
- 云函数：`cloudfunctions/private_chat_service`。
- 数据模型：`internal_docs/PRIVATE_CHAT_DATA_MODEL.md`。
- 功能登记：`bubble.private_chat / testing / release_enabled=false`。

## 强制边界

- 复用 `fc_private_conversations / fc_private_messages / private_chat_service`，不建立第二套聊天系统。
- 统一模型预留 `order / note / collaboration`，当前只允许创建 `order`。
- 当前在线身份不得由聊天流程自动切换。
- 买家使用真实订单快照中的 GUEST-ID 或 FC-ID；商家归属使用 ENT-ID，操作人只用于权限和审计。
- 不修改 `pkg/base/goods_messages`、`pages/message_center`，不接商品消息聚合与顶部红点。
- 首版只支持文字，不做图片、语音、群聊、营销消息、实时在线状态和逐条已读回执。

## 本阶段完成

- Base 注册页底部品牌文案分隔线后半句由“OPC轻创业社区”调整为“OPC轻创业+共创社区”，前半句不变。
- Base 注册页 `Frog Mini` 当前预览字标切换为用户选择的手作趣味字形：从用户 PNG 原始像素确定性裁边、去白底并改为米白色，输出透明 `637×173 / 10KB` 资产 `/images/brand/frog-mini-wordmark.png`；上一版正式字形与 Sarina 手写版分别保留为 `frog-mini-wordmark-formal.png / frog-mini-wordmark-sarina.png` 回滚资产。粗笔触字标展示框放大至 `500×136rpx`，上方青蛙足迹与现有入场动画不变。
- Base 注册首屏按钮按主次重构：左侧“注册账号”为鲜绿 `#00B86B` 主胶囊，右侧“已有账号”为透明白色描边次按钮；两者等宽、高 `84rpx`、白字 `32rpx`，避免底部米白色块与白色字标争夺视觉中心。
- Treasure 找商品首页阶段改版已完成：结构收敛为“官方正方形广告 → 昨日推荐榜 → 分类发现 → 新上架合作商品 → 新加入合作伙伴”，节点赛退场；模块采用浅绿／浅青柠品牌分区、常规字重标题与无黑框卡片。广告使用云端 10 张 `1:1` 素材和图片外分段进度条；分类横滑隐藏原生滚动条。
- 合作商品卡统一为直角 `1:1` 图片、名称两行预留、店铺名、`RMB：价格`，价格行右侧“推荐 ›”点击展开商家原始 `bonus_amount` 百分比；首页预览 6 件，专页每批追加 20 件并在结束时显示“没有更多内容”。
- 昨日推荐榜按前一天至少 1 条有效推荐入榜，每日快照最多 500 件，首页取 10、完整榜取 100；不足 5 件补明确演示空位。四项指标为总推荐、昨日新增、有效推荐官、完成且未退款销量，演示位显示“—”。
- 推荐榜首页与完整页四项统计标签由 `18rpx` 放大至 `22rpx`，文字灰度加深为 `#667782`；数值和四列结构不变，提升小屏可读性。
- 推荐榜真实商品卡统一改为“店铺 Logo（缺失时店名首字）／商品名称／合作伙伴名称／真实商品榜单图”；首页与完整榜单同步移除真实卡上的固定“会员店”、渐变占位图和大排名水印。`top_goods_query` 新增兼容返回商品记录中的 `logo_url / store_logo_url / shop_logo_url`，商品图沿用已返回的 `goodsImages.rankCover` 降级链；演示空位保持原样。
- Treasure 首页分类发现改为“类目固定、类目内商品轮播”：点击分类只切换当前类目并回到第 1 件；当前类目有多件商品时每 `3.6s` 自动循环，手动滑动与分页圆点同步。每幅轮播只展示同一件商品：1 张商品主图＋下方最多 3 张商品次图；当前类目有几件商品就有几幅和几个圆点。类目完全无商品时才显示一幅明确空位，商品不足 4 张图时标注“暂无更多图片”。图板从全部公开在售合作商品 `allGoods` 分类取数；卡片移除外层黑色描边及重复的类目标题／说明，主图名称下在商家填写时展示真实 `trace_intro` 溯源文案。四张真实图片具备按压缩放／变暗反馈，点击时轻触震动并进入该商品详情；缺图占位不响应。
- “新加入的合作伙伴”标题右侧误显示的 HTML 转义文本 `&gt;` 已删除，不再保留无明确动作的箭头。
- 分类商品图板移除与页面重复的 `26rpx` 内边距，主图和三张次图左右边线现与下方“新上架合作的宝藏商品”模块统一；轮播固定高度由 `890rpx` 收紧至图片实际占用的 `786rpx`，消除底部多余空白。
- 首页推荐榜与完整榜单的商品图由固定 `702rpx` 高度统一改为随容器宽度计算的 `1:1`；匹配商户正方形上传规范，真实图片继续使用 `aspectFill`，不再因屏宽变化显示成长方形或发生拉伸。
- 商品展示分类建立跨模块单一配置 `shared/config/goods-category-options.js`：发布页与 Treasure 首页分类轮播共同读取 10 个现行分类（好吃的、好玩的、好看的、好用的、省钱卡券、宠物用品、运动健身、学习提升、本地生活、服务产品），移除首页旧“好养的／好学的／好动的／金币兑换”硬编码；后续分类名称或顺序只需修改共享配置即可同步两端。
- 首页分类选中态改为白底、品牌绿色描边和绿色文字，不再使用整块绿色填充。
- 首页推荐榜及完整榜单的 `1:1` 商品展示图统一取消圆角，卡片容器样式保持不变。

- 锁定统一数据模型：一笔订单一条会话；会话 ID 包含订单文档 ID、买家身份和商家 ENT-ID。旧版按双方主体合并的咨询会话不自动迁移或混入订单会话。
- `private_chat_service` 新增可信 `open_order_conversation`：从真实 `orders` 解析买家、商品和店铺，再用 `fc_merchants` 解析 ENT-ID；只允许订单买家或当前 ENT-ID 的有效操作人打开。无法解析 ENT-ID 时拒绝创建，禁止退化为商家 FC-ID 或前端参数。
- 普通账号读取兼容 `fc_guest_profiles`；ENT 操作人校验兼容 `operator_openid / fc_id / operator_fc_id / guest_id / operator_guest_id` 且要求 `status=active`。
- 新增 `list_conversations`：普通用户／OPC 按 `buyer_participant_key`，合作伙伴按当前 `merchant_ent_id` 分页读取订单会话；稳定返回后续聚合页所需字段。
- `list_messages` 对 `schema_version=2 + order` 支持游标分页；旧会话保留最近 50 条兼容读取。会话和消息使用 `activity_sort_key / message_sort_key` 防止同毫秒数据漏页。
- 新订单消息只允许 1–500 字文字；微信 `security.msgSecCheck` 采取失败关闭。确定性消息 ID 与 `clientMessageId` 保证重复请求收敛到同一消息。
- 内容安全通过后，云端事务同时写消息、更新会话摘要／活动时间并递增接收方未读。新增当前身份订单未读总数查询与单会话幂等已读；并发新消息到达时不误清未读。
- 现有 `private_chat` 已改为订单聊天共用页，支持 `orderId` 可信打开和 `conversationId` 列表直达；具备上下文卡、首屏与历史分页、20 秒低频刷新、发送中、失败重试、加载／空／错误状态和安全区输入栏。旧商品卡消息只做文字摘要兼容，不再发送商品卡。
- 新增 `order_conversations` 会话列表页并在 Bubble 分包注册；具备加载、空、失败重试、下拉刷新、滚动分页、真实未读和会话直达。未改主包、tabBar、商品消息页或信息中心。
- 三个真实入口已接通：用户 `pkg/base/order_detail` 的“联系商家”按订单 ID 打开；商家 `merchant_orders` 的“订单消息”进入会话列表；商家 `merchant_order_detail` 原“联系买家”占位已替换为按订单 ID 打开。入口不传可信买家或 ENT 参数，权限仍由云端订单校验。
- 用户订单详情身份门槛已修正为真实 GUEST-ID 或 FC-ID 均可使用；商家订单详情与列表统一认可当前合作伙伴主体。当前会员店主体只有在携带真实 `entId` 时才映射为聊天责任主体 `entity:ENT-ID`，不改变在线身份；缺失 ENT-ID 仍由云端拒绝。

## 实际文件

新增：

- `miniprogram/components/treasure-latest-goods-preview/index.js / .json / .wxml / .wxss`
- `miniprogram/pkgTreasure/pages/cooperation_goods/cooperation_goods.js / .json / .wxml / .wxss`
- `internal_docs/PRIVATE_CHAT_DATA_MODEL.md`
- `miniprogram/pkgBubble/pages/order_conversations/order_conversations.js`
- `miniprogram/pkgBubble/pages/order_conversations/order_conversations.json`
- `miniprogram/pkgBubble/pages/order_conversations/order_conversations.wxml`
- `miniprogram/pkgBubble/pages/order_conversations/order_conversations.wxss`

修改：

- `cloudbaserc.json`
- `cloudfunctions/rank_daily_reset/index.js`
- `cloudfunctions/top_goods_query/index.js`
- `miniprogram/components/treasure-public-list/treasure-public-list.js / .wxml / .wxss`
- `miniprogram/pkgTreasure/pages/treasure_top100/treasure_top100.js / .json / .wxml`
- `miniprogram/pages/treasure/treasure.wxss`
- `miniprogram/pages/treasure/treasure.js / .wxml`
- `miniprogram/app.json`，仅增加 Treasure 合作商品分页页注册。
- `cloudfunctions/private_chat_service/index.js`
- `miniprogram/shared/services/private-chat-service.js`
- `miniprogram/pkgBubble/pages/private_chat/private_chat.js`
- `miniprogram/pkgBubble/pages/private_chat/private_chat.json`
- `miniprogram/pkgBubble/pages/private_chat/private_chat.wxml`
- `miniprogram/pkgBubble/pages/private_chat/private_chat.wxss`
- `miniprogram/app.json`，仅增加 Bubble 会话列表页注册。
- `miniprogram/pkg/base/order_detail/order_detail.js / .wxml / .wxss`
- `miniprogram/pkgBase/pages/merchant_orders/merchant_orders.js / .wxml / .wxss`
- `miniprogram/pkgBase/pages/merchant_order_detail/merchant_order_detail.js`
- `internal_docs/FEATURE_BUILD_REGISTRY.md`
- 本文件。

删除：无。

## 云端、字段与索引

- Treasure Banner：现有云环境 `cloud1-8gi8g015cd3ae8de` 的云存储目录 `treasure/banner/` 已上传 10 个文件，上传结果 `successCount=10 / failedCount=0`；本批未新增 collection、字段、索引或云函数。

- Treasure 推荐榜：已部署 `rank_daily_reset / top_goods_query`；新建 `fc_rank_daily_snapshots`（未写模拟榜单），新增每日 `00:00` 定时触发器 `previous-day-recommend-rank`，Cron 为 `0 0 0 * * * *`。快照新增 `publishedDateKey / source / maxCount`，列表最多 500 条。线上只读调用已返回 `ok=true / snapshotDateKey=2026-08-09 / total=0`，说明新版昨日快照查询可达；因旧表原先不存在，首份真实快照需等待下一次零点结算。
- 2026-08-11 已重新部署 `top_goods_query`，新增榜单商品的有效推荐官与完成销售件数只读汇总；部署后线上调用返回 `ok=true / snapshotDateKey=2026-08-10 / total=0`。当前昨日真实榜为空，因此接口主链可达，但两项聚合数仍需首个真实上榜商品出现后核对。
- 2026-08-11 修复零点触发延迟造成的榜单快照日期错位：`rank_daily_reset` 不再用“当前时间减 1 秒”推断榜单日期，改为明确读取中国时区前一天；代码已重新部署，白天未手动执行，避免提前清零当天推荐。

- 2026-08-10 已在 `cloud1-8gi8g015cd3ae8de` 创建 `fc_private_conversations / fc_private_messages`；部署后核对两表记录数均为 0，没有插入模拟会话或消息，也没有新建第三张聊天表。
- 会话新增核心字段：`schema_version / conversation_type / buyer_participant_key / merchant_participant_key / order_id / order_no / goods_id / store_id / merchant_ent_id / buyer_identity_type / buyer_identity_id / context_snapshot / buyer_unread_count / merchant_unread_count / buyer_last_read_* / merchant_last_read_* / last_message_* / activity_sort_key`。
- 消息新增核心字段：`conversation_type / receiver_participant_key / operator_guest_id / content_security_status / created_at_ms / message_sort_key`。
- 已创建并用 `listIndexes` 回读确认：
  - `buyer_order_activity`：`buyer_participant_key(1) + conversation_type(1) + status(1) + activity_sort_key(-1)`。
  - `merchant_order_activity`：`merchant_ent_id(1) + conversation_type(1) + status(1) + activity_sort_key(-1)`。
  - `conversation_message_page`：`conversation_id(1) + status(1) + message_sort_key(-1)`。
  - `conversation_sender_client_unique`：`conversation_id(1) + sender_participant_key(1) + client_message_id(1)`，唯一索引。
- 两个 collection 已通过腾讯云 `ModifySafeRule` 设置为 `ADMINONLY`，并用 `DescribeSafeRule` 逐表回读确认；小程序端不可直接读写，云函数可信请求不受 C 端安全规则限制。
- `private_chat_service` 新版代码已部署；线上状态 `Active / Available`，运行时 `Nodejs16.13`、内存 256 MB、超时 10 秒，代码更新时间 `2026-08-10 18:42:48`。
- 无 OPENID 的只读可达性调用成功到达新版函数并按预期返回 `NO_OPENID`；未写入会话或消息。

## 路由与接口

- 按订单打开：`/pkgBubble/pages/private_chat/private_chat?orderId=<订单ID>`。
- 按会话打开：`/pkgBubble/pages/private_chat/private_chat?conversationId=<会话ID>`。
- 会话列表：`/pkgBubble/pages/order_conversations/order_conversations`。
- 共享接口：`openOrderConversation / listConversations / listMessages / sendTextMessage / markConversationRead / getUnreadTotal`。

## 待实测与风险

- Treasure 推荐榜需在下一次零点后核对修正后的首份真实前日快照、当天推荐清零、次日名次、同票排序和下架即时退榜；本批未在白天手动执行结算，避免错误清零当天推荐。`fc_rank_daily_snapshots` 由云函数创建，仍需在控制台独立回读其客户端安全权限并确认仅云端可写。
- Treasure 合作商品专页尚需在开发者工具和真机验证首批／追加各 20 件、奖励展开、商品跳转、下拉刷新、触底加载与末尾“没有更多内容”。按 `status + visibility + onshelfTime` 排序可能需要组合索引；代码已在索引未就绪时降级为可用查询以避免展示空白，但正式上线前应创建索引并验证全量上架时间顺序。

- 云端代码、表、索引和权限已经就位，但尚未完成真实订单、双身份和真机主链验证，不能写成“聊天正式可用”，继续保持 `release_enabled=false`。
- 权限配置期间 CloudBase 旧版 Framework 生成了远端项目 `frog-mini-private-chat-acl`，其构建最终因本地插件加载缺陷失败；实际 ACL 已改由官方 `ModifySafeRule` API 完成并回读确认。该远端失败项目仅属控制台部署记录，后续可在确认无审计保留需求后清理，本批不做未经核对的删除。
- 必须验证目标云环境已开通 `security.msgSecCheck`；当前失败关闭，内容安全不可用时消息会明确发送失败。
- 必须用真实新／历史订单验证 GUEST 买家、FC 买家、ENT 有效／停用操作人、错误在线身份、缺失 ENT-ID 订单及并发重复打开。
- 必须验证事务消息幂等、接收方未读递增、未读聚合和发送／已读并发竞态。
- 开发者工具与真机待测：原生导航、键盘顶起、安全区、气泡方向、历史分页滚动位置、低频刷新、失败重试、会话列表分页与下拉刷新。
- 历史订单若无法用 `store_id / merchant_id` 解析真实 ENT-ID，将不能创建订单会话；需后续评估订单补写，禁止放宽权限。

## 下一步

1. 使用两个真实身份完成开发者工具与真机双端验证；通过前保持 `release_enabled=false`。
2. 真实发送文字以验证 `security.msgSecCheck`、事务、发送幂等、双方未读／已读和分页竞态。
3. 验证通过后再评估是否把 `build_status` 改为 `completed`；商品消息聚合与红点仍交回原窗口。

## 回滚点

- 会话列表回滚：移除 Bubble 分包页面注册和 `order_conversations` 四个文件。
- 聊天页回滚：恢复原 `private_chat` 四个文件；不会删除或改写云端数据。
- 服务／云函数回滚：恢复 `private-chat-service.js` 与 `private_chat_service/index.js`；新 `schema_version=2` 数据在部署后如需退场应先停止入口并保留审计，不直接物理删除。
- 线上旧版函数回滚包：`outputs/private_chat_service_predeploy_20260810`；需要回滚时用该目录重新部署 `private_chat_service`。两张表当前为空，但一旦开始实测产生数据，不直接删除 collection。
- 数据模型回滚：恢复 `FEATURE_BUILD_REGISTRY.md / CURRENT_TASK.md` 并移除 `PRIVATE_CHAT_DATA_MODEL.md`；不得用回滚文档掩盖已经写入的云端数据。
