# Frog Mini 现行规则总索引

## 1. 文件定位

本文件是 Frog Mini 现行规则总索引。

新窗口和 Codex 开始任务前，必须先读本文件，再根据任务类型读取对应现行规则文件。

历史归档只用于查证，不得直接作为现行规则执行。

当前项目定位已更新：Frog Mini 不是泛社交、泛电商或轻游戏平台，而是辅助“一人公司”、互联网自由职业者、个人创业者、AI创业者和小团队完成商业变现闭环的小工具。

任何新窗口必须先理解“一人公司变现闭环”定位，再判断模块和施工范围。

## 2. 通用读取顺序

1. `AGENTS.md`
2. `internal_docs/00_INDEX.md`
3. `internal_docs/CURRENT_TASK.md`
4. 如涉及产品方向、模块定位、主叙事、功能取舍，读取 `internal_docs/02_BUSINESS_RULES.md`
5. 根据任务类型读取对应规则文件
6. 最后读取真实业务代码

## 3. 当前施工任务

当前施工任务文件：

- `internal_docs/CURRENT_TASK.md`

说明：

- `CURRENT_TASK.md` 只记录当前施工任务
- `CURRENT_TASK.md` 不是永久规则
- 每个小批次完成后更新当前状态；切换大任务、窗口交接或规则变化时必须同步压缩与归档

## 3.5 项目长期进度总账

项目长期进度总账文件：

- `internal_docs/PROJECT_PROGRESS_LEDGER.md`

说明：

- `PROJECT_PROGRESS_LEDGER.md` 记录多个窗口累计完成的重要工作
- 新窗口如果需要了解历史完成情况，应读取 `PROJECT_PROGRESS_LEDGER.md`
- `PROJECT_PROGRESS_LEDGER.md` 用于项目交接、进度回看、避免重复排查
- `PROJECT_PROGRESS_LEDGER.md` 不是当前施工指令
- 当前施工仍以 `CURRENT_TASK.md` 为准

## 3.6 功能施工与开放登记

现行登记文件：

- `internal_docs/FEATURE_BUILD_REGISTRY.md`

凡涉及“功能搭建中”、待接入、开发环境占位、正式环境隐藏、功能开关或恢复续建，必须读取并更新该文件。后续查询未完成功能时，以登记表中的 `build_status` 为准。

## 4. 身份 / ID 绑定 / 分账 / 推荐归因 / 收益结算

现行规则文件：

- `internal_docs/04_ID_REWARD_SETTLEMENT/ID_INVITE_BINDING_RULES.md`

凡涉及以下内容，必须先读该文件：

- FC-ID
- ID 绑定
- 绑定线索
- 绑定周期
- 商家来源绑定用户
- 商家来源绑定商家
- 商品主动推荐
- 临时归因
- 收益归属与绑定关系矩阵
- 个人 FC-ID / 普通用户
- 入口普通用户注册 / OPC 升级专项
- 店铺客户关系 vs 获利绑定关系
- root / FC-000001 归属边界
- 分账
- 收益
- 结算

其中“收益归属与绑定关系矩阵”见 `internal_docs/04_ID_REWARD_SETTLEMENT/ID_INVITE_BINDING_RULES.md` 第 18 节。普通用户注册、个人 FC-ID 字段、禁止项和后续 OPC 升级技术方案见第 18.5 节。

## 4.5 产品定位 / 一人公司变现闭环

现行规则文件：

- `internal_docs/02_BUSINESS_RULES.md`

凡涉及以下内容，必须先读该文件：

- Frog Mini 项目定位
- 一人公司变现闭环
- 一人公司挑战赛主叙事
- Treasure / Radar / Task / Base / Bubble 模块方向解释
- 新功能是否应该做
- 是否属于泛社交、泛电商、泛活动平台式扩张
- 商家分享商品 / 活动 / 店铺页形成关系入口
- 登录入口和当前在线身份口径

涉及身份 / ID 绑定 / 收益时，仍优先读取 `internal_docs/04_ID_REWARD_SETTLEMENT/ID_INVITE_BINDING_RULES.md`。

## 5. 商品 / Treasure / 藏宝箱 / 评价 / 推荐值

现行规则文件：

- 待整理

## 6. 活动 / Radar / 报名 / 核销 / 活动历史

现行规则文件：

- 待整理

## 7. Base / 商户后台 / 订单 / 会员管理

现行规则文件：

- 待整理

## 8. Task / 任务 / NPC 引导 / 评价任务页

现行规则文件：

- 待整理

## 8.5 UI / 资料主页头部身份区

现行规则文件：

- `internal_docs/UI_DEVELOPMENT_RULES.md`
- `internal_docs/PROFILE_HEADER_UI_RULES.md`

凡涉及页面视觉、布局、表单、卡片、按钮、导航、图标、颜色或交互反馈，读取 `UI_DEVELOPMENT_RULES.md`。涉及个人版 / 企业版资料主页顶部头像、昵称、主体名称、认证状态徽章、身份卡片上方信息行时，再读取 `PROFILE_HEADER_UI_RULES.md`。非 UI 任务不加载这两份文档。

## 9. 历史归档使用规则

- `internal_docs/_archive_import/` 是历史查证资料
- Codex 不得直接按历史文档施工
- 历史规则若要启用，必须先整理进 `internal_docs/` 的现行规则文件
- 历史规则与现行规则冲突时，以现行规则为准

阶段性交接记录：

- `internal_docs/99_HANDOFF_LOGS/2026-05-15-上线安全与游客实名推荐改造记录.md`

## 10. Codex 输出要求

每批任务必须输出：

- 新增清单
- 替换清单
- 删除清单
- 实际修改文件路径
- 是否涉及云数据库
- 涉及 collection 和字段
- 是否需要索引 / 权限 / 云函数
- 风险点
- 回滚点
