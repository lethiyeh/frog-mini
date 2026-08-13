# Codex 新窗口启动说明

## 1. 统一读取顺序

新 Codex 窗口、上下文压缩后恢复、或接手中断任务时，统一按以下顺序读取：

1. `AGENTS.md`
2. `internal_docs/00_INDEX.md`
3. `internal_docs/CURRENT_TASK.md`
4. 根据本次任务类型读取对应现行规则文件
5. 再读取真实运行的业务代码

不要跳过第 5 步。开发前必须确认当前真实运行页、真实入口、真实服务文件。

## 2. 按任务类型读取规则

### 商品 / Treasure

必读：

- `internal_docs/00_INDEX.md`
- `internal_docs/CURRENT_TASK.md`
- Treasure 相关现行规则文件，如果已整理
- 商品生命周期、评价、藏宝箱、推荐值、收益相关现行规则，如果已整理

当前如果现行规则尚未整理完成，可只把 `internal_docs/_archive_import/` 作为历史查证来源，不得直接执行历史口径。

### 活动 / Radar

必读：

- `internal_docs/00_INDEX.md`
- `internal_docs/CURRENT_TASK.md`
- Radar 相关现行规则文件，如果已整理
- 活动生命周期、报名、核销、历史记录相关现行规则，如果已整理

涉及报名、核销、订单、退款、活动状态时，必须说明云端 collection、字段、权限、索引和回滚点。

### 商家后台 / Base

必读：

- `internal_docs/00_INDEX.md`
- `internal_docs/CURRENT_TASK.md`
- Base 相关现行规则文件，如果已整理
- 商户后台、商品管理、订单、会员管理、收益中心相关现行规则，如果已整理

商户后台属于 Base 业务域下的 B 端经营系统，主要在 `pkgBase` 承接，不要把完整商户后台业务逻辑塞回 Base 首页。

### 身份 / 邀请 / 绑定 / 分账

必读：

- `internal_docs/04_ID_REWARD_SETTLEMENT/ID_INVITE_BINDING_RULES.md`
- 订单收益与结算规则，如果已整理
- 收益中心规则，如果已整理
- `internal_docs/CURRENT_TASK.md`

任何注册、登录、邀请、分享、商家入驻、绑定、收益归属改动，都不得绕开有效邀请来源校验。

收益归属与绑定关系矩阵见 `internal_docs/04_ID_REWARD_SETTLEMENT/ID_INVITE_BINDING_RULES.md` 第 18 节。涉及游客、基础 FC-ID、商家绑定收益、商品主动推荐、自然入口、店铺客户关系、root / FC-000001 时必须同步读取该节。

基础 FC-ID 后续应由独立 `registerBasicFcId` 专项承接；不得通过扩展 `registerByInvite` 绕过邀请触达校验，也不得让基础 FC-ID 自动产生上级、自动挂 root 或写入获利绑定。

### 任务 / Task

必读：

- `internal_docs/00_INDEX.md`
- `internal_docs/CURRENT_TASK.md`
- Task 相关现行规则文件，如果已整理
- 评价任务页规则、NPC 引导规则、金币奖励规则，如果已整理

任务进度、奖励领取、金币流水、卡片获得状态不能长期只依赖本地缓存。

## 3. 历史归档使用规则

`internal_docs/_archive_import/` 只作为历史查证。

禁止直接把历史归档里的规则当作现行规则执行。

如果某条历史规则需要重新启用，必须先整理进入 `internal_docs/` 下的现行规则文件，再按现行规则执行。

Codex 不得从历史文档里自行发明、恢复、拼接旧规则。

历史规则与现行规则冲突时，以现行规则文件和用户最新确认口径为准。

## 4. CURRENT_TASK.md 使用规则

`internal_docs/CURRENT_TASK.md` 只记录当前施工任务，不是永久规则。

每个小批次完成后都更新当前状态；以下情况还必须同步压缩与归档：

- 切换大任务或一个大模块完成
- Codex 上下文快满或新窗口交接前
- 规则方向发生变化

不要把长期规则塞进 `CURRENT_TASK.md`；长期规则应进入对应现行规则文件。

## 5. Codex 输出要求

每批任务完成后必须输出：

1. 新增清单
2. 替换清单
3. 删除清单
4. 实际修改文件路径
5. 是否涉及云数据库
6. 涉及 collection 和字段
7. 是否需要索引 / 权限 / 云函数
8. 风险点
9. 回滚点

如果本轮只改文档，也要明确说明未改业务代码、未涉及云数据库。

## 6. 上线前云端同步规则

凡涉及以下内容，不能只改前端：

- 商品
- 活动
- 订单
- 会员
- 核销
- 退款
- 评价
- 推荐值
- 收益
- 绑定关系

必须说明：

- 云端读写路径
- collection
- 新增或修改字段
- 是否需要权限调整
- 是否需要索引
- 是否影响旧数据
- 是否需要历史记录
- 是否需要云函数
- 回滚方式

没有云端闭环的前端状态，不得当作上线功能完成。
