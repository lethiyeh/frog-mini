# CURRENT_TASK

本文件只记录当前阶段有效口径和最近施工状态。详细历史后续可另写进 `internal_docs/PROJECT_PROGRESS_LEDGER.md`。本文件不再保存被后续规则替代的旧方案、旧按钮文案、旧店铺流程、旧调试流水。

## 最近排查与修复

- 2026-08-07 Base“我的资料／账号与安全”重叠只读审计：确认两个真实入口分别为 `pkg/base/identity/identity` 与 `pkg/base/account_security/account_security`。账号与安全现有昵称修改走 `identityPasswordAuth.changeNickname`，会校验当前密码、全平台昵称唯一性并同步昵称池；密码修改同样走云函数，实名和手机号走 `realname_verify_service`。但“我的资料”仍保留旧式 `编辑 OPC 通行证 + 高级设置` 大页面：基础页可直接修改同一个昵称，并由客户端直接写 `fc_user_profiles` 和本地 storage，以本机 `fc_nickname_last_changed_at` 实现30天限制，绕过密码校验、`fc_nicknames` 唯一约束和正式昵称事务；同时混存 `gender/profile_gender`、`region/profile_region`、`birthday/profile_birthday`、`nickname/profile_nickname` 等新旧双字段，保存时还会回写当前页面未展示的旧 `mobile/email`。其“高级设置”再次包含账号与安全、实名认证、支付、银行卡、商家认证、消息、规则等跨域入口，其中多数只显示“整理中”，实名认证还指向旧 `realname_verify` 页面，与当前账号安全实名主链重复。建议下一批将“我的资料”收敛为纯公开个人主页资料（职业／身份、公开性别、所在地、OPC角色、简介、头像、背景），昵称只读并统一从账号与安全修改；完整移除“高级设置”旧聚合层，将账号所有权信息仅保留在账号与安全，其他功能回归各自模块。随后再盘点旧 `realname_verify`、旧联系方式字段和客户端直写通道，确认引用后退场。本批只读检查 `identity`、`account_security`、头像、实名及密码云函数相关代码，未修改业务文件、`app.json`、云数据库、collection、字段、索引、权限或云函数。待用户确认信息架构后分小批重构。风险点：在修复前，“我的资料”仍可能绕过正式昵称安全链并造成昵称池与个人资料不一致；回滚点：本批无业务代码变更，仅删除本条记录。

- 2026-08-07 Base 个人版增加访客视角预览：个人主页本身已支持 `previewSelfAsVisitor=1` 正式访客视角，本批不新建第二套预览页面，只在“个人功能 → 身份与账户”中将“预览主页”加入“账号与安全”下方，复用企业版已新增的紫色主页图标和同一跳转处理。普通用户与 OPC 均可从当前个人身份查看别人访问自己主页时的样子；进入前同样清理可能残留的企业主页预览草稿，避免当前身份展示被旧临时资料覆盖。修改 `miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml` 与本文件；未新增或删除文件，未修改 `app.json`，未涉及云数据库、collection、字段、索引、权限或云函数。按用户要求暂不真机测试，待基本功能完成后一并验证普通用户、OPC、合作伙伴三种预览及返回行为。风险点低；回滚点为移除个人功能页该行，并将共享处理条件恢复为仅企业预览。

- 2026-08-07 Base 企业主页预览入口外移：确认真实企业功能页为 `pkg/base/hunter_center/hunter_center` 的“企业功能选择”抽屉，基础设置页为 `pkgBase/pages/merchant_profile/merchant_profile`。本批将“预览主页”从基础设置内部移除，新增到企业功能页“设置”分组并紧跟“基础设置”之后；新增紫色主页图标，点击继续进入既有 `hunter_center?previewSelfAsVisitor=1` 访客视角主链。由于入口已离开表单，预览改为展示已保存的正式主页，并在进入前清除旧 `merchant_profile_public_home_preview_draft`，避免残留草稿覆盖正式资料；旧设置页预览处理方法、专用草稿写入及孤立样式同时退场。新增 `miniprogram/images/merchant-menu/preview-home.svg`；修改 `miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml`、`miniprogram/pkgBase/pages/merchant_profile/merchant_profile.js/.wxml/.wxss` 与本文件。未修改 `app.json`，未涉及云数据库、collection、字段、索引、权限或云函数。按用户要求本阶段暂不真机测试，待基本功能完成后一并验证企业功能顺序、正式主页数据和返回行为。风险点低；回滚点为恢复基础设置内预览节点、处理方法、草稿写入和样式，并移除企业功能页新入口与图标。

- 2026-08-07 个人／企业统一正式云关注关系：发现此前页面虽存在个人关注代码，但线上 `fc_profile_follows` collection 实际不存在，因此旧个人关注从未形成可迁移的正式云数据；企业“加入收藏”则只写本机 `fc_favorite_stores`，也不等于关注。本批不绕过问题，新增统一云函数 `subject_follow_service`、客户端 `subject-follow-service` 与云 collection `fc_subject_follows`，以当前在线主体记录 `personal + FC-ID`、`entity + ENT-ID` 或必要时 `store + storeId` 的关注关系，操作者 openid／FC-ID／GUEST-ID 仅作审计；关系使用确定性 ID 防重复，取消关注改为 `cancelled`，支持状态查询、切换和关注列表，并维护主体关注数／粉丝数。个人主页原关注入口、企业／店铺公开页原“加入收藏”、Bubble“关注”动态全部切换到统一云主链；旧 `profile_social_service` 只保留小纸条能力，旧个人关注动作及本机企业收藏兼容逻辑已退场。云函数已从真实函数目录用 COS 正确部署，`profile_social_service` 同步重新部署；未修改 `app.json`。新增 `cloudfunctions/subject_follow_service/index.js/package.json`、`miniprogram/shared/services/subject-follow-service.js`；修改 `cloudfunctions/profile_social_service/index.js`、`miniprogram/shared/services/profile-social-service.js`、`miniprogram/pages/bubble/bubble.js`、`miniprogram/pkgBase/pages/merchant_profile/merchant_profile.js/.wxml`、`miniprogram/pkgBase/pages/merchant_store_decoration/merchant_store_decoration.js/.wxml`、`internal_docs/04_ID_REWARD_SETTLEMENT/ID_INVITE_BINDING_RULES.md`、`AGENTS.md` 与本文件。数据库涉及 `fc_subject_follows` 及上述核心字段，需要发起方和目标方复合索引；客户端不直写，无需开放 collection 权限。待开发者工具用个人、企业和店铺当前身份分别验证关注／取消、粉丝数、关注动态及自关注拦截。风险点：普通用户尚无 FC-ID 时不能以个人主体关注；关注列表当前最多返回 100 条；历史本地收藏因语义不同不会自动转成关注。回滚点为恢复三处客户端旧入口并重新部署上一版两个云函数；已有统一关系数据不得直接删除，应先停写并保留审计。

- 2026-08-07 Radar／找活动独立搜索：确认真实运行页 `pages/radar/radar` 原常驻搜索框已接 `fc_offline_activities`，但每输入一个字就重复云查询且与前两模块交互不一致。本批将左上胶囊扩展为“信息 → 搜索 → 发布”，保持左边缘不变并向右扩展；首页常驻搜索框退场，活动票夹继续保留在分类区上方。点击放大镜后进入独立活动搜索状态，原分类和首页内容隐藏，显示“返回箭头＋输入框＋清除＋搜索”；提交后按真实公开活动的名称、主办方、地点、状态、参与方式、分类及起止时间匹配，再复用原活动列表和详情跳转，未提交时显示搜索引导，查询中显示轻量加载文字，无结果使用简洁空态。结果数量按真实活动去重计数，多日活动仍可按原日期展开；新增请求序号，避免连续搜索或返回后旧请求覆盖当前页面。首页分类筛选恢复后不受搜索关键词残留影响，原底部刷新改用独立刷新动作。实际修改 `miniprogram/pages/radar/radar.js/.wxml/.wxss` 与本文件；复用既有 `images/navigation/search.svg`，未修改 `app.json`、云数据库数据、collection、字段、索引、权限或云函数。JS 语法检查通过。待开发者工具真机验证三图标胶囊、搜索键盘、活动字段匹配、结果详情、返回恢复分类和活动票夹位置。风险点：搜索仍基于 `fc_offline_activities` 一次最多 100 条公开活动，规模扩大后需迁移服务端分页搜索；回滚点为恢复常驻搜索框、两图标胶囊和原输入即查询逻辑。

- 2026-08-07 Bubble 搜索逻辑修正：补齐贴纸／机会／发现中文栏目同义词映射，其中 `idea/sticker` 统一可由“贴纸／想法／小纸条”搜索，`need/cooperation` 可由“机会／需求／合作／找合作”搜索，`result` 可由“发现／成果／项目展示”搜索，兼容旧记录内部枚举。新增稳定相关度排序：标题完整匹配 → 标题包含 → 正文完整匹配 → 正文／展示行包含 → 结构化字段 → 发布者 → 栏目同义词 → 兼容字段；同级继续保留数据库 `createdAt desc` 原顺序。搜索提交后重新按全部匹配结果读取 `fc_bubble_bless_logs`，每 20 个内容 ID 分批查询后合并真实加油状态，并以请求序号阻止快速返回或重复搜索造成旧异步结果覆盖。实际修改 `miniprogram/pages/bubble/bubble.js` 与本文件；未修改 WXML、WXSS、`app.json`、云数据库数据、collection、字段、索引、权限或云函数。JS 语法检查通过。搜索范围仍为主页已加载的最新 80 条有效内容；规模扩大后需迁移服务端分页搜索。风险点：加油状态查询会按每 20 条结果增加一次集合读取，当前最多四批；回滚点为恢复原简单包含过滤和沿用首页加油映射。

- 2026-08-07 Bubble 搜索逻辑只读核查：确认搜索基于主页真实读取的 `fc_bubbles`，约束为 `status=active`、按 `createdAt desc`、最多 80 条；搜索覆盖当前 `bubble_publish_service` 正式写入的正文、标题、展示行、发布者昵称，以及需求 `needWhat/needWho/budgetOrExchange/timeRequirement`、成果 `finishedWhat/timeUsed/resultValue/nextStep`、合作 `doingWhat/lookingFor/iCanOffer/needPartnerOffer/cooperationWay` 全部结构化字段，结果点击继续使用当前 `visibleCards` 索引进入真实详情。发现三项待修：一是“贴纸／机会／发现”中文栏目词没有统一作为搜索同义词，部分旧记录搜索栏目名会漏结果；二是结果只沿用 `createdAt` 新到旧，没有相关度排序；三是首页仅查询当前分类的加油记录，跨分类搜索结果可能暂时显示错误的“未加油”状态。另有规模限制：只搜索最新 80 条，不是全库分页搜索。本批仅检查并记录，未修改业务代码、`app.json`、云数据库数据、collection、字段、索引、权限或云函数；云数据库 CLI 样本查询因命令参数解析失败未取得额外线上样本，字段结论改由正式发布云函数与页面读取链交叉确认。下一步应修复分类同义词、相关度排序和搜索结果加油状态后再真机验证。风险点即漏搜栏目词、排序相关性不足和互动状态短暂失真；回滚点：本批无代码变更，仅删除本条记录。

- 2026-08-07 Bubble 搜索展开方式统一：用户真机指出首版把搜索框直接压进“贴纸／机会／发现”标签行，形成了不同于已确认 Treasure 搜索的新交互。现改为与找商品同源结构：点击顶部胶囊放大镜后，顶部胶囊保持不动，分类标签收起，下面独立出现“原生风格返回箭头＋完整输入框＋搜索”工具行；未提交关键词时显示简洁搜索起始态，提交后才切换真实结果和空态。输入、清除、真实 `fc_bubbles` 匹配、结果卡和详情跳转逻辑不变。实际修改 `miniprogram/pages/bubble/bubble.js/.wxml/.wxss` 与本文件；未修改 `app.json`、云数据库数据、collection、字段、索引、权限或云函数。JS 语法检查通过。风险点仅为不同机型自定义导航高度需真机确认；回滚点为恢复首版内嵌标签行搜索结构。

- 2026-08-07 Bubble／找合作真实内容搜索：确认当前真实运行页为 `pages/bubble/bubble`，内容统一来自云集合 `fc_bubbles` 中 `status=active` 的记录，贴纸／机会／发现只是同一批记录的分类视图。本批将左上胶囊扩展为“信息 → 搜索 → 发布”，保持左边缘不变并向右增加宽度；点击放大镜后在原分类行位置展开页内搜索栏，支持自动聚焦、清空、键盘确认、右侧“搜索”和左箭头返回。搜索范围覆盖已加载的最多 80 条真实有效记录，匹配贴纸正文、内容卡标题、结构化字段、分类、标签及发布者昵称；结果继续复用原贴纸／机会／发现卡片和详情打开主链，无结果只显示简短空态。实际修改 `miniprogram/pages/bubble/bubble.js/.wxml/.wxss` 与本文件；复用既有 `images/navigation/search.svg`，未修改 `app.json`、云数据库数据、collection、字段、索引、权限或云函数。JS 语法检查通过。待开发者工具真机验证三图标胶囊宽度、输入法弹起、中文关键词、跨分类结果、返回恢复原分类和结果卡详情。风险点：当前搜索基于首页一次最多读取 80 条记录，规模扩大后需迁移为服务端分页搜索；回滚点为移除本批搜索状态、方法、WXML/WXSS 节点并将胶囊宽度恢复为原生胶囊宽度。

- 2026-08-07 Treasure 搜索结果正式排序：搜索服务新增稳定相关度排序，优先级固定为“商品标题完整匹配 → 商品标题包含关键词 → 标签／分类匹配 → 店铺／商户／品牌名称匹配 → 商品说明匹配 → 其他兼容字段匹配”。同一相关度内先按真实累计推荐数 `totalRecommend/total_recommend` 降序，再按上架时间 `onshelfTime/onshelf_time` 降序，仍相同则保留原始查询顺序，避免结果抖动。活动类商品排除、公开上架筛选、最多 30 条页面截取及单双列展示均不变。实际修改 `miniprogram/shared/services/treasure_goods_search_service.js` 与本文件；未修改页面、`app.json`、云数据库数据、collection、字段、索引、权限或云函数。JS 语法、六级相关度、推荐数、上架时间和稳定顺序测试通过。风险点：当前仍是首页最多 200 条商品内的前端排序，规模扩大后应迁移服务端搜索；回滚点为移除相关度映射和排序，恢复原过滤顺序。

- 2026-08-07 Treasure 搜索商品卡字段来源只读核查：以真实商品 `fc_goods.goods_id = pkgbase_goods_1783988665167` 为样本核对当前搜索卡。卡片图片取 `image_urls[0]`（该商品与 `cover_url` 相同），标题取 `title`，说明优先取 `trace_intro`、其次 `intro/category`、最后前端兜底，价格取字符串字段 `price`，店铺取 `shop_name`、其次 `merchant_name`、最后“会员店”。结果数量为前端匹配后的 `searchResults.length`；搜索范围由 `status=onshelf + visibility=public` 云查询先筛选，再排除活动类商品，并按标题、说明、标签、分类、店铺/商户名称做包含匹配，最多展示 30 条。当前没有显式排序，沿用首页最多 200 条云查询的返回顺序；单列／双列只改变布局，不改变数据。未展示销量、库存、SKU、配送、原价、推荐数或评价数。实际只读查询 `fc_goods`，并检查 `pages/treasure/treasure.js/.wxml` 与搜索服务；本批未修改代码、`app.json`、云数据库数据、collection、字段、索引、权限或云函数。下一步需决定正式商品卡信息层级与排序口径。回滚点：本批无代码变更，仅删除本条记录。

- 2026-08-07 Treasure 搜索卡伪信任状态删除：根据只读核查结论，搜索结果中的“正常信任”来自前端默认值而非商品真实数据，本批先从搜索商品卡完整删除信任展示，包括图片角标和卡片右下角状态；同步移除搜索结果映射中的默认 `badge` 以及不再使用的 `time/clue` 字段和专用 WXSS。商品图片、名称、说明、价格、店铺、单列／双列切换和真实详情跳转均不变；其他非搜索区域的评价逻辑暂不扩改。实际修改 `miniprogram/pages/treasure/treasure.js/.wxml/.wxss` 与本文件；未修改 `app.json`、云数据库数据、collection、字段、索引、权限或云函数。JS 语法与差异检查通过。风险点低；回滚点为恢复搜索卡 `badge` 映射、节点和样式。

- 2026-08-07 Treasure “正常信任”来源只读核查：只读查询真实商品“中石化加油优惠福利券礼包”（`fc_goods.goods_id = pkgbase_goods_1783988665167`），该记录没有 `trust_status / trustStatus / trust_summary / recommend_value / total_recommend / unique_review_user_count` 等信任与评价字段。页面显示“正常信任”来自 `pages/treasure/treasure.js` 的前端默认值：`mergeRecommendStats` 在 `trustStatus` 为空时强制补 `normal_trust`，再映射为“正常信任”；搜索卡片 `badge` 直接使用该默认标签。因此该文案不是数据库真实结论，存在把“尚无评价数据”误写成“正常信任”的产品风险。本批仅只读核查并记录，未修改代码、`app.json`、云数据库数据、collection、字段、索引、权限或云函数。下一步建议取消默认 `normal_trust`，无真实状态时显示“评价积累中”或不显示。回滚点：本批无代码变更，仅删除本条记录。

- 2026-08-07 Treasure 搜索子状态补返回：在展开后的搜索栏左侧新增无底色、无方框的微信原生风格左箭头，作为找商品页内部搜索状态回退；点击会调用现有 `closeTreasureSearch`，清空关键词和结果并返回找商品首页。该箭头不创建自定义页面导航栏，顶部消息／搜索胶囊和微信原生右侧胶囊均不变。实际修改 `miniprogram/pages/treasure/treasure.wxml/.wxss` 与本文件；未修改 JS、搜索服务、`app.json`、云数据库、collection、字段、索引、权限或云函数。差异检查通过。风险点低；回滚点为删除返回节点及样式。

- 2026-08-07 Treasure 搜索栏右侧动作纠正：右侧文字由“取消”改为“搜索”，点击后使用输入框当前关键词执行既有真实商品搜索并主动收起键盘；输入框内叉号继续只负责清空，键盘搜索确认仍保持可用。为避免移除“取消”后无法退出，再次点击顶部胶囊放大镜会关闭搜索并返回找商品首页。实际修改 `miniprogram/pages/treasure/treasure.js/.wxml/.wxss` 与本文件；未修改搜索服务、商品数据、`app.json`、云数据库、collection、字段、索引、权限或云函数。JS 语法与差异检查通过。风险点低；回滚点为恢复旧右侧动作及文案。

- 2026-08-07 Treasure 搜索标题精简：删除搜索结果标题上方重复的英文 `SEARCH`，保留“搜索到的宝藏”、结果数量及单列／双列切换。实际修改 `miniprogram/pages/treasure/treasure.wxml` 与本文件；未修改样式、JS、搜索逻辑、`app.json`、云数据库、collection、字段、索引、权限或云函数。差异检查通过。风险点低；回滚点为恢复英文标签节点。

- 2026-08-07 Treasure 搜索商品卡商城化与布局切换：按真实商城参考重做搜索结果展示，但保持 Frog Mini 白底、植物绿和低噪音风格。默认单列改为无厚边框／无硬阴影的横向商品行，展示方形主图、商品名、两行说明、突出价格、店铺和信任状态；新增结果标题右上角布局切换按钮，可在单列与双列之间即时切换。双列采用正方形大图、两行商品名、价格和店铺，隐藏次要说明与信任文字以控制密度；切换只影响当前页面展示，不改变搜索数据或排序。实际修改 `miniprogram/pages/treasure/treasure.js/.wxml/.wxss` 与本文件；未新增图片资源，未修改 `app.json`、云数据库、collection、字段、索引、权限或云函数。JS 语法与差异检查通过。待真机验证不同标题长度、缺图商品、单列／双列点击详情与多结果滚动。风险点：当前真实样本较少，双列长店铺名会省略显示；回滚点为恢复原单一横向旧卡和移除 `searchLayoutMode`。

- 2026-08-07 Treasure 搜索结果页收尾精简：真机确认搜索状态仍沿用首页旧收尾逻辑，有结果和无结果都会继续出现“这就是现在的全部内容／共创开发团队名单／刷新”，造成层级重复；无结果还叠加 `SEARCH / 0件` 与厚边框空卡。现将首页收尾严格限定在非搜索首页；有结果时只显示搜索标题、数量和真实商品卡片，无结果时只保留居中的“没有找到相关宝藏／换个商品、店铺或关键词试试”，移除 0 件标题、卡片背景、边框和阴影。实际修改 `miniprogram/pages/treasure/treasure.wxml/.wxss` 与本文件；未修改 JS、搜索数据、商品详情路由、`app.json`、云数据库、collection、字段、索引、权限或云函数。差异检查通过。风险点低；回滚点为恢复搜索状态下的首页收尾及旧空卡样式。

- 2026-08-07 Treasure 真实商品搜索主链修复：通过云数据库只读查询确认 `fc_goods` 当前有 8 条 `status=onshelf + visibility=public` 真实商品样本，实际推荐字段为 `total_recommend / totalRecommend`，样本值均为 0 或尚未建立；线上数据及发布、推荐写入链均不存在 `searchEligible/public_search_status/recommendQualified` 等候选搜索资格字段。现有 `top_goods_query` 的实验期 100 次／公域期 1000 次推荐门槛只用于 TOP100 排名，不再错误套用到普通商品搜索。搜索服务改为以“公开 + 上架（页面云查询已约束）+ 非活动商品”为正式可搜索口径，并继续匹配商品标题、介绍、标签、分类、店铺及商户名称；修复搜索结果卡片从 `dataset.id` 读取真实商品 ID 并跳转商品详情。实际修改 `miniprogram/shared/services/treasure_goods_search_service.js`、`miniprogram/pages/treasure/treasure.js` 与本文件；未修改 `app.json`、云数据库数据、collection、字段、索引、权限或云函数。已完成真实字段只读核查、JS 语法、服务样本搜索、结果路由与差异检查。风险点：当前首页一次最多加载 200 条公开上架商品，超过规模后应改为服务端分页搜索；回滚点为恢复旧资格字段过滤和旧结果点击方法。

- 2026-08-07 Treasure 放大镜真实搜索链只读核查：放大镜点击、搜索面板展开、输入自动聚焦、键盘 `confirm-type=search`、组件事件传递以及 `fc_goods` 上架公开商品读取均已接通，但完整真实搜索尚未跑通。阻断点一：`normalizeGoodsItem` 未保留 `searchEligible/publicSearchEligible/search_status/trustPassed/recommendQualified` 等任何公域搜索资格字段，而 `searchTreasureGoods` 强制要求至少一个资格字段，因此标准化后的真实商品会全部被过滤。阻断点二：结果卡片 ID 位于 `event.currentTarget.dataset.id`，`openSearchResult` 却复用仅读取 `event.detail.id` 的 `openNewGoods`，即使出现结果也无法正常进入商品详情。本批仅只读检查并记录结论，未修改页面、服务、`app.json`、数据库、collection、字段、索引、权限或云函数。下一步应先确定 `fc_goods` 唯一正式公域搜索资格字段，再修复字段透传和结果点击 ID；风险点是直接取消资格过滤会让未达到公开搜索条件的商品进入公域。回滚点：本批无代码变更，仅删除本条排查记录。

- 2026-08-07 Treasure 搜索入口胶囊化：只调整真实运行找商品页 `pages/treasure/treasure`。删除首页长期占位的常驻搜索框，将左上胶囊扩展为与微信原生胶囊同宽的“信息 → 搜索”双入口，新增用户指定的线框放大镜资源。点击搜索后展开独立搜索状态，输入框自动聚焦并唤起键盘，支持商品／店铺／关键词输入、清空、键盘确认、结果卡片和取消返回；搜索结果继续复用现有 `searchTreasureGoods` 与 `fc_goods` 已加载数据，不另建搜索后端。分类关键词和个人主页扫码带入搜索也统一打开该搜索状态。实际新增 `miniprogram/images/navigation/search.svg`；修改 `miniprogram/pages/treasure/treasure.js/.wxml/.wxss`、`miniprogram/components/treasure-top-bar/treasure-top-bar.js/.wxml`、`miniprogram/components/treasure-search-bar/treasure-search-bar.js/.wxml` 与本文件；未修改 `app.json`、云数据库结构、collection、字段、索引、权限或云函数。待开发者工具真机验证胶囊宽度、自动键盘、取消返回、分类词和扫码搜索。风险点：当前搜索仍基于首页已加载的最多 200 条上架公开商品；回滚点为恢复常驻搜索工具栏、单消息短胶囊并删除搜索 SVG 和搜索开关状态。

- 2026-08-07 Treasure 重复订单入口退场：确认找商品首页搜索栏右侧“宝藏盒”按钮实际跳转到与“个人功能 → 我的订单”相同的订单页，属于重复入口。现删除该按钮，搜索框自动占满释放宽度；同步移除顶部组件 `cart` 事件、`cartCount` 属性、页面 `openGoodsOrderCenter` 跳转方法及全部专用样式。经全项目引用盘点后删除无调用资源 `images/treasure/treasure-box.svg`，订单主链统一保留在个人功能。实际修改 `miniprogram/components/treasure-top-bar/treasure-top-bar.js/.wxml/.wxss`、`miniprogram/pages/treasure/treasure.js/.wxml` 与本文件；删除上述 SVG；未修改 `app.json`、订单页、云数据库、collection、字段、索引、权限或云函数。JS 语法与差异检查通过。风险点低；回滚点为恢复顶部按钮、事件、跳转方法、样式和 SVG。

- 2026-08-07 信息频道详情身份提示精简：身份归属仅在“信息中心”总入口确认，交易信息、合作信息、小纸条与互动、活动信息、任务与奖励等频道详情页不再重复显示“个人／企业 · 主体名称”。统一移除频道详情模板顶部身份行及分隔线，并收回对应布局空间；频道标题、信息卡片、处理动作、身份取数和信息归属逻辑均不变。实际修改 `miniprogram/pages/message_channel/message_channel.wxml/.wxss` 与本文件；未修改 JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。差异检查通过。风险点低；回滚点为恢复 `channel-subject` 节点与样式。

- 2026-08-06：在 Treasure／找商品与 Radar／找活动两个主页面补齐顶部单消息胶囊。两页此前均使用微信原生空标题导航，本批分别将 `pages/treasure/treasure`、`pages/radar/radar` 单页切换为 `navigationStyle: custom`，按微信胶囊实际位置重建白色安全顶部层；左侧短胶囊与右侧微信胶囊等高、边距镜像，复用双点消息图标，消息暂不接点击、红点或数据。导航高度和短胶囊宽度按机型动态计算，屏幕尺寸变化时重新同步；商品搜索／扫码／订单入口、活动搜索／发布／票夹、分类、列表数据和底栏均不变。实际修改 `miniprogram/pages/treasure/treasure.js/.json/.wxml/.wxss`、`miniprogram/pages/radar/radar.js/.json/.wxml/.wxss` 与本文件；未修改 `app.json`、数据库、collection、字段、索引、权限或云函数。两个 JS 均通过 `node --check`，两个页面 JSON 解析与定向差异检查通过。待真机确认两页消息胶囊位置、状态栏、搜索工具栏顶部间距及不同机型安全区。风险点：页面级自定义导航需要覆盖刘海／灵动岛和安卓机型真机矩阵；回滚点为移除两页自定义顶部节点和布局方法，并删除各自 JSON 的 `navigationStyle: custom`。

- 2026-08-06：在 Task／做任务主页顶部加入单消息胶囊。由于该页此前使用微信原生空标题导航，页面内容无法进入胶囊同行，本批将 `pages/task/task` 单页切换为 `navigationStyle: custom`，按 `getMenuButtonBoundingClientRect()` 重建与原生胶囊等高、左右边距镜像的白色顶部层；左侧使用短胶囊，仅放已确认的双点消息图标，消息暂不接点击、红点或数据。导航高度按机型动态计算，屏幕尺寸变化时重新同步；任务轮播、任务分类、数据、跳转和底栏均不变。实际修改 `miniprogram/pages/task/task.js/.json/.wxml/.wxss` 与本文件，复用 `miniprogram/images/navigation/message-center.svg`；未修改 `app.json`、数据库、collection、字段、索引、权限或云函数。JS 已通过 `node --check`，定向差异检查通过。待真机确认消息短胶囊位置、右侧微信胶囊镜像关系、状态栏和轮播顶部间距。风险点：从原生空标题导航切换为页面级自定义导航后，必须重点验证不同刘海／灵动岛安卓机型安全区；回滚点为移除自定义顶部节点和布局方法，并删除 `task.json` 的 `navigationStyle: custom`。

- 2026-08-06：完成 Bubble／找合作主页顶部两层结构试版。真实运行页 `pages/bubble/bubble` 将“贴纸／机会／发现”从微信胶囊同行整体下移到第二层；第一层左侧新增与微信胶囊运行时同宽同高的“消息＋加号”胶囊，消息固定第一位且暂不接点击，加号继续调用原 `openPublishPanel` 发布面板。胶囊使用白底、轻边框、轻阴影和 `12rpx` 图标间距；删除原独立祖母绿圆形加号及其未使用样式。导航总高度按微信胶囊实际位置、第二层标签高度和底部留白动态计算，贴纸列表内容仅顺延，不改数据和交互。实际修改 `miniprogram/pages/bubble/bubble.js/.wxml/.wxss` 与本文件，复用 `miniprogram/images/navigation/message-center.svg`；未修改 `app.json`、Bubble 发布/分类业务逻辑、数据库、collection、字段、索引、权限或云函数。JS 已通过 `node --check`，定向差异检查通过。待真机确认左右胶囊对称、第二层标签垂直位置、首张贴纸顶部间距和加号点击。风险点：导航增加一层后首屏少显示少量贴纸内容；回滚点为恢复标签与加号同层及原绿色圆形加号样式。

- 2026-08-06：将用户主页左侧胶囊第二项“方块星标”由线框版替换为用户提供的实心版，使其与第一项实心消息气泡保持同一图形语言；图标尺寸、间距、白色深色主题滤镜、点击功能和红点均不变。仅替换 `miniprogram/images/navigation/feature-hub.svg` 并更新本文件；未修改 WXML、WXSS、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。差异检查通过。待真机确认两个实心图标的视觉重量；风险点低，回滚点为恢复上一版线框 SVG。

- 2026-08-06：同步深色主页顶部的左侧胶囊主题。深绿／合作伙伴／自定义背景图模式下，“消息＋功能”两个图标统一转为白色，胶囊由近纯白改为半透明深灰底、轻白边和深色轻阴影，与右侧微信原生胶囊在深色背景上的综合色关系一致；浅色主页背景仍保留深色图标和白色胶囊，避免白底不可见。仅修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss` 与本文件；未修改 SVG 源文件、WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。定向差异检查通过。待真机确认两个白色图标、红点和左右胶囊的透明度。风险点：不同背景图明暗差异较大，统一半透明深底可能存在综合色变化；回滚点为删除深色主题胶囊与图标滤镜覆盖。

- 2026-08-06：根据用户主页真机反馈恢复顶部与身份区的背景连续性。白色胶囊层会在头像顶部形成明显断层，使头像看起来被白色区域压住；现保留左侧“消息＋功能”胶囊和右侧微信胶囊不变，将自定义导航背景恢复为当前主页背景色，默认深绿 `#003C24` 与下方身份区无缝连接。使用自定义主页背景图时，顶部导航段与身份段重新按同一图片连续裁切；系统状态栏根据深色／浅色背景恢复白字或黑字。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml/.wxss` 与本文件；未修改消息/功能图标、胶囊尺寸、头像数据、`app.json`、数据库、collection、字段、索引、权限或云函数。JS 已通过 `node --check`，定向差异检查通过。待真机确认深绿连续面、头像顶部视觉空间、白色双胶囊和状态栏可读性。风险点：用户选择非常浅的自定义背景图时状态栏仍按“有背景图”使用白字，沿用现有判断；回滚点为恢复白色全局顶部和黑色状态栏。

- 2026-08-06：按用户最终选定图标替换 Base 用户主页左侧胶囊。第一项消息改为用户提供的双点实心气泡；第二项原三横菜单改为方块星标“功能集合”图标，点击仍调用原个人／企业功能菜单。删除胶囊内部竖分隔线，增加 `12rpx` 图标间留白，两图标统一 `40rpx`，消息固定第一位，现有待办红点继续归属消息右上角。实际新增 `miniprogram/images/navigation/feature-hub.svg`，替换 `miniprogram/images/navigation/message-center.svg`，修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss` 与本文件；清理不再使用的三横线样式，未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。JS 复检及定向差异检查通过。待真机确认实心消息与线框功能图标的综合色重量、两图标间距和红点位置。风险点：方块星标为线框图形，若真机显得弱于实心消息，可在不换图形的前提下小幅加粗描边；回滚点为恢复上一版消息 SVG、三横菜单节点和竖分隔线。

- 2026-08-06：根据用户主页双胶囊真机图收口图标重量与红点归属。左右胶囊结构确认成立；消息图标由 `38rpx` 增至 `42rpx`，三横线宽度由 `46rpx` 收至 `40rpx`，避免菜单明显压过消息。原 `hasMerchantTodo` 待办红点从第二项三横菜单移到第一项消息入口右上角，并由 `28rpx` 缩小为 `18rpx`、边框缩至 `2rpx`，使顶部待办统一由消息入口承接，避免用户误判胶囊右上角红点归属。仅修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss` 与本文件；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。定向差异检查通过。待真机确认两图标重量和红点位置。风险点：当前红点数据仍只沿用已有企业待办 `hasMerchantTodo`，尚不是完整消息中心未读聚合；回滚点为恢复原图标尺寸并把红点放回三横菜单。

- 2026-08-06：按用户确认将 Base 用户主页顶部改为左侧自定义双图标胶囊试版。撤销三横菜单下移到绿色身份区及头像横向避让，恢复身份区原高度和头像昵称原布局；白色全局顶部左侧新增与微信右侧胶囊读取同一 `getMenuButtonBoundingClientRect()` 宽高的胶囊，内部固定顺序为“消息｜三横菜单”，带轻边框、白底、轻阴影和中间分隔线。消息当前仅展示，三横菜单继续打开原个人／企业功能页；顶部状态栏统一改为白底黑字，避免深色身份背景导致白色系统状态图标落在白色全局层上。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml/.wxss` 与本文件，沿用 `miniprogram/images/navigation/message-center.svg`；未修改 `app.json`、其他页面、数据库、collection、字段、索引、权限或云函数。JS 已通过 `node --check`，定向差异检查通过。待真机确认左右胶囊同宽同高、图标居中、分隔线和顶部状态栏颜色。风险点：部分机型微信胶囊宽度较窄，双图标横向空间需真机观察；回滚点为恢复上一版顶部独立消息图标及绿色区内三横菜单。

- 2026-08-06：根据用户主页首轮真机图修正顶部层级。首版将三横菜单单独占据绿色身份区一整行，造成菜单悬空、头像下坠和头部过高；现改为第二层同一横排“菜单 → 头像 → 昵称”，四项数据仍位于下一行，撤销自有主页额外 `86rpx` 顶部扩高。顶部消息气泡由 `48rpx` 放大为 `56rpx`，提升与微信胶囊的视觉平衡。仅修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss` 与本文件；未修改 WXML、JS、`app.json`、消息点击、红点、数据库、collection、字段、索引、权限或云函数。定向差异检查通过。待真机确认菜单、头像、昵称同排后的横向间距及消息图标重量。风险点低；回滚点为恢复三横菜单独立行与消息图标 `48rpx`。

- 2026-08-06：完成统一顶部消息入口的 Base 用户主页第一轮真机试版。真实运行页确认是 `pkg/base/hunter_center/hunter_center`，不是主包旧壳 `pages/base/base`。自有个人／合作伙伴主页顶部胶囊层改为白底，左侧加入深色“三条信息线气泡”消息图标；原三横功能菜单从胶囊同层下移到绿色身份区第一行，头像昵称和四项数据整体下移一个层级。消息本批仅展示，不接页面、点击、红点或数据；公开访问他人主页仍保留原返回箭头，且不增加自有主页专用留白。实际新增 `miniprogram/images/navigation/message-center.svg`，修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss` 与本文件；未修改 JS、`app.json`、其他四个模块、数据库、collection、字段、索引、权限或云函数。定向 `git diff --check` 通过。待真机确认白色胶囊层高度、消息图标大小、绿色身份区新增一行后的整体高度，以及三横菜单与头像昵称的间距。风险点：自有主页首屏身份区增加约 `86rpx` 高度，后续需观察是否压缩推荐内容首屏曝光；回滚点为删除消息 SVG、恢复顶部背景连续和三横菜单原胶囊同行位置。

- 2026-08-06：根据真机结果撤回底部六项“消息飞鸟”试放。六等分使既有五个入口的图标、文字和留白明显拥挤，因此删除两张临时飞鸟 SVG，移除消息视觉项，底栏恢复“做任务 → 找商品 → 找合作 → 找活动 → 更多”五等分；“更多”抽屉索引及 Base 高亮恢复为第5项。实际删除 `miniprogram/images/tabbar/message-bird-idle.svg`、`miniprogram/images/tabbar/message-bird-active.svg`，修改 `miniprogram/custom-tab-bar/index.js/.wxml/.wxss` 与本文件；未修改 `app.json`、页面、数据库、collection、字段、索引、权限或云函数。JS 已通过 `node --check`，定向差异检查通过。消息统一入口需改用不增加底栏项的方案；风险点为消息入口仍未确定，回滚点为恢复上一批六项纯视觉试放。

- 2026-08-06：按用户要求进行底部“消息”图标纯视觉试放。在现有“找活动”与“更多”之间新增实心飞鸟图标及“消息”文字，底栏由五等分改为六等分；本批不新增消息页面、不接点击内容、不显示红点，也未修改 `app.json`，微信底层仍维持原五个注册 Tab。“更多”视觉索引由第5项后移为第6项，原 Base 页传入的 Tab 索引继续通过组件内部映射高亮“更多”，抽屉打开逻辑同步后移，避免图标插入后误触。实际新增 `miniprogram/images/tabbar/message-bird-idle.svg`、`miniprogram/images/tabbar/message-bird-active.svg`，修改 `miniprogram/custom-tab-bar/index.js/.wxml/.wxss` 与本文件；未删除文件，未涉及云数据库、collection、字段、索引、权限或云函数。JS 已通过 `node --check`，定向 `git diff --check` 通过。待开发者工具和真机确认六项宽度、飞鸟尺寸、文字间距及“更多”抽屉点击。风险点：消息当前为无响应视觉占位，不能随正式版本发布；回滚点为删除两张飞鸟 SVG、移除消息列表项并恢复底栏五等分与“更多”索引4。

- 2026-08-06：将主核心真实运行的 Bubble／找合作页顶部左侧发布“＋”入口，由白底深色字轻边框按钮改为参考商品快捷添加入口的绿色实心圆按钮：祖母绿 `#00755A` 底、白色加号、无描边、轻绿色阴影；按钮位置、原生胶囊适配尺寸、点击发布面板和按压反馈均不变。实际修改 `miniprogram/pages/bubble/bubble.wxss` 与本文件；未修改 WXML、JS、`app.json`、路由、发布逻辑、数据库、collection、字段、索引、权限或云函数。待真机确认按钮与顶部标签的垂直居中及绿色亮度。风险点低；回滚点为恢复白底、轻边框和深色加号样式。

- 2026-08-06：不改变“我 → OPC → 合作伙伴 → 更多内容”的功能顺序，仅交替抽屉图标色位，避免金桂黄与琥珀橙两个暖色相邻。当前顺序改为石青蓝 `#3E82D8` → 金桂黄 `#D7B53A` → 蓝墨紫 `#6E5AA6` → 琥珀橙 `#E9A23B`；即合作伙伴改用蓝墨紫，更多内容改用琥珀橙。实际修改 `miniprogram/shared/components/more-drawer/assets/alien-partner.svg`、`assets/alien-more.svg`、`AGENTS.md` 与本文件；未修改布局、WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认冷暖交替效果。风险点低；回滚点为交换两个 SVG 的色值。

- 2026-08-06：根据真机反馈将“更多”抽屉的“合作伙伴”图标由露莓粉 `#E978A7` 改为琥珀橙 `#E9A23B`。原因是粉色在当前身份入口中过于轻快，琥珀橙更稳重且不与底部绿色导航重复；朱柿红继续保留给警告/异常语义。其余三项颜色、布局、交互和抽屉逻辑不变。实际修改 `miniprogram/shared/components/more-drawer/assets/alien-partner.svg`、`AGENTS.md` 与本文件；未修改 JS、WXML、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认橙色与金桂黄相邻时的区分度。风险点：OPC 黄与合作伙伴橙同属暖色，需观察小屏区分度；回滚点为恢复合作伙伴 SVG 的上一色值。

- 2026-08-06：将“更多”抽屉图标从临时灰蓝／灰草黄双色切换为项目原有“角色蜡笔 8 色”体系，并明确草黄 `#D9F77E`、浅蓝 `#BDEBFA` 只用于页面辅助卡片、提示区和场景背景，不用于小图标。当前抽屉固定映射为“我”石青蓝 `#3E82D8`、“OPC”金桂黄 `#D7B53A`、“合作伙伴”露莓粉 `#E978A7`、“更多内容”蓝墨紫 `#6E5AA6`；因底部导航已承担绿色品牌锚点，抽屉暂不使用孔雀绿和叶影青。移除 CSS 综合色滤镜，改由 SVG 源文件直接承载准确色值。实际修改 `miniprogram/shared/components/more-drawer/index.wxss`、`assets/alien-opc.svg`、`assets/alien-partner.svg`、`AGENTS.md` 与本文件；未修改 WXML、JS、`app.json`、交互、数据库、collection、字段、索引、权限或云函数。待真机确认四个角色色在白底上的辨识度与综合色平衡。风险点低；回滚点为恢复上一版双色滤镜和原 SVG 填充色。

- 2026-08-06：用户通过个人功能页与“更多”抽屉真机对照，确认抽屉打开后保留双色图标优于恢复统一深绿。现将灰蓝约 `#4F9DB4`（我、合作伙伴）与灰草黄约 `#91A63A`（OPC、更多内容）从试色方向正式记入抽屉现行规则：白底、无图标底色块、瑾瑜文字和青白按压反馈保持不变，禁止扩展成四种高饱和杂色。实际修改 `AGENTS.md` 与本文件；业务样式已在上一批写入，本批未再修改小程序代码、`app.json`、数据库、collection、字段、索引、权限或云函数。待后续不同手机屏幕持续观察综合色差。风险点低；回滚点为恢复抽屉统一翠虬图标规则并删除现有双色滤色覆盖。

- 2026-08-06：调整主核心底部五个 Tab 的固定顺序为“做任务 → 找商品 → 找合作 → 找活动 → 更多”。同步重排 `app.json` 的真实 Tab 注册顺序和自定义导航数据，标签改为直接读取 `item.text`；页面高亮索引同步更新为 Task=0、Treasure=1、Bubble=2、Radar=3、Base=4，并按新索引重新映射原有图标尺寸，避免任务、叶子和莲花图标因换位产生尺寸变化。实际修改 `miniprogram/app.json`、`miniprogram/custom-tab-bar/index.js/.wxml/.wxss`、`miniprogram/pages/task/task.js`、`miniprogram/pages/treasure/treasure.js`、`miniprogram/pages/radar/radar.js`、`AGENTS.md` 与本文件；未新增/删除页面，未改变页面路径、业务逻辑、数据库、collection、字段、索引、权限或云函数。需要微信开发者工具重新编译并逐一点击五个 Tab，确认跳转、高亮、返回及“更多”抽屉。风险点：任何遗漏的硬编码索引都会导致高亮错位；回滚点为恢复旧 Tab 顺序及 Task=3、Treasure=0、Radar=1。

- 2026-08-06：根据抽屉双色图标真机反馈继续降低饱和度。第1/3项蓝色由明亮青蓝约 `#3FA6C8` 调整为更自然的灰蓝约 `#4F9DB4`，第2/4项草黄由偏荧光约 `#9EBB24` 调整为灰草黄约 `#91A63A`；双色分配、白底、文字和布局不变。实际修改 `miniprogram/shared/components/more-drawer/index.wxss` 与本文件；未修改 SVG、WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认柔和度及与祖母绿 Tab 选中态的协调性。风险点低；回滚点为恢复上一组两条滤色参数。

- 2026-08-06：底部“更多”抽屉进行无底色块的双色图标真机试色。保持白底、原图形、文字和行布局不变，仅通过 CSS 滤色让第1/3项“我、合作伙伴”使用加深浅蓝约 `#3FA6C8`，第2/4项“OPC、更多内容”使用加深草黄约 `#9EBB24`；没有直接使用过浅的 `#BDEBFA / #D9F77E`，避免白底辨识度不足。实际修改 `miniprogram/shared/components/more-drawer/index.wxss` 与本文件；未修改 SVG、WXML、JS、`app.json`、抽屉交互、数据库、collection、字段、索引、权限或云函数。待真机确认两色对比、图标抗锯齿综合色差及与祖母绿 Tab 选中态的协调性。风险点：双色交替可能显得偏活泼，当前仅为试色；回滚点为删除两个 `nth-child` 滤色覆盖，恢复统一深绿图标。

- 2026-08-06：记录新的辅助色方向。现行 UI 色彩规则新增草黄 `#D9F77E` 与浅蓝 `#BDEBFA`：草黄用于任务完成、成长阶段、活动亮点和推荐奖励等轻快场景，浅蓝用于教学、行程活动、服务信息和空状态；两色可作为并列功能卡背景，搭配瑾瑜文字及翠虬/祖母绿锚点，但不替代品牌主色、青白分隔或深绿主按钮，不在同一卡内混成渐变，也不立即全局替换。后续先选择一个活动页或任务页小范围真机试色。实际修改 `AGENTS.md` 与本文件；未修改小程序业务代码、`app.json`、数据库、collection、字段、索引、权限或云函数。风险点：辅助色若大面积无差别铺开会削弱品牌统一性；回滚点为删除两项辅助色及第14条使用规则。

- 2026-08-06：按用户要求进行底部五个主导航选中态真机试色。选中文字由翠虬 `#003C24` 替换为祖母绿 `#00755A`，五个 active SVG 图标通过统一选中态滤色映射到同一祖母绿色，保留原始 SVG 文件便于快速回滚；未选中灰色、通知红点、更多抽屉、页面主按钮及其他深绿色区域均不变。实际修改 `miniprogram/custom-tab-bar/index.wxss` 与本文件；未修改图标源文件、WXML、JS、`app.json`、路由、数据库、collection、字段、索引、权限或云函数。待五个 Tab 真机逐一确认颜色一致性和亮屏辨识度。风险点：CSS 滤色在不同 SVG 抗锯齿边缘可能存在极轻微综合色差；回滚点为恢复文字 `#003C24` 并将 active dual 图标滤色恢复为 `none`。

- 2026-08-04：加大底部“更多”身份抽屉四个入口的上下留白。共享组件 `more-drawer` 的单行最小高度由 `108rpx` 提升至 `124rpx`，使“我、OPC、合作伙伴、更多内容”四行不再拥挤；图标、文字字号、左右间距、分隔线、底部导航、点击和身份切换逻辑均不变。实际修改 `miniprogram/shared/components/more-drawer/index.wxss` 与本文件；未修改 WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待个人版和企业版真机确认抽屉总高度及小屏显示。风险点：抽屉总高度增加 `64rpx`；回滚点为恢复 `108rpx`。

- 2026-08-04：企业“基础设置”页同步功能菜单的精简分隔线规则。移除每一行固定的底部细线，改为只在同一 `.basic-settings-group` 的第二行及后续行顶部显示一条低透明度浅灰线；因此基础资料六行仅保留五条内部行间线，“客服微信”末尾不留线，企业资质认证和预览主页两个单行模块不再显示细线，模块边界仅由 `38rpx` 浅绿色分组带承担。实际修改 `miniprogram/pkgBase/pages/merchant_profile/merchant_profile.wxss` 与本文件；未修改 WXML、JS、`app.json`、内容、跳转、保存逻辑、数据库、collection、字段、索引、权限或云函数。待真机确认基础资料内部线条清晰度。风险点低；回滚点为恢复每行固定底边线并删除相邻行选择器。

- 2026-08-04：精简个人/企业功能菜单的细分隔线。绿色分组条已承担模块边界，因此移除每个 `.profile-settings-list` 的顶部和底部细线；只在同一模块存在第二行及后续行时保留一条透明度更低的浅灰行间线，单行模块与退出登录不再出现额外细线。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss` 与本文件；未修改 WXML、JS、`app.json`、菜单内容、跳转、数据库、collection、字段、索引、权限或云函数。待真机确认双行模块的唯一行间线清晰度。风险点低；回滚点为恢复列表上下边框和原行间线透明度。

- 2026-08-04：个人功能菜单如法统一为绿色分组标题条。“身份与账户、交易、关系、设置”现与企业菜单一致，直接显示在 `38rpx` 的 `#EAF8E2` 通栏分组条中，顶部“身份与账户”同步补齐绿色条；原企业专用样式类重命名为个人/企业共用的 `profile-settings-section-title--banded`，不改变普通用户条件显示、身份切换、退出登录或各入口跳转。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss` 与本文件；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机验证普通用户与 OPC 两种个人菜单的分组条显示。风险点低；回滚点为移除个人标题的共用分组条类并恢复企业类名。

- 2026-08-04：企业功能选择页的分组小标题并入浅绿色分隔带。“商品、经营、合作、设置”现直接显示在 `38rpx` 的 `#EAF8E2` 通栏分组条内，顶部“商品”同步新增同款绿色分组条，不再使用“绿色空带＋下方独立小标题”的双层结构；该样式通过企业专用类限定，不影响个人功能菜单。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss` 与本文件；未修改 JS、`app.json`、菜单内容、跳转、数据库、collection、字段、索引、权限或云函数。待真机确认小标题垂直居中和首个商品分组条与导航栏的间距。风险点低；回滚点为移除企业专用标题类和样式。

- 2026-08-04：统一企业功能选择页与基础设置页的模块分隔带高度。真实运行页 `pkg/base/hunter_center` 中商品、经营、合作、设置及退出登录前的浅绿色分隔带由 `16rpx` 加高为 `38rpx`，并同步上移定位，避免加高后压住下一组标题；菜单内容、行高、红点、跳转和退出逻辑不变。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss` 与本文件；未修改 WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认各组分隔带及底部退出区域。风险点低；回滚点为恢复 `16rpx` 高度及原 `top` 定位。

- 2026-08-04：继续对齐企业功能选择页的紧凑列表比例，将企业“基础设置”页各列表行最小高度由表单规格 `104rpx` 收紧为 `96rpx`；浅灰行分隔线和浅绿色模块分隔带保持不变。实际修改 `miniprogram/pkgBase/pages/merchant_profile/merchant_profile.wxss` 与本文件；不涉及 WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认文字与 Logo 垂直居中。风险点低；回滚点为恢复 `104rpx`。

- 2026-08-04：企业“基础设置”页参照企业功能选择列表取消逐项圆角外框。基础资料、企业资质认证和预览主页统一改为白底列表行，仅保留 `#D7DDDA` 浅灰底部分隔线及青白按压反馈；两条 `38rpx` 浅绿色模块分隔带继续保留。实际修改 `miniprogram/pkgBase/pages/merchant_profile/merchant_profile.wxss` 与本文件；未修改 WXML、JS、`app.json`、字段内容、跳转、保存逻辑、数据库、collection、索引、权限或云函数。待开发者工具和真机确认列表线清晰度及行间密度。风险点低；回滚点为恢复行级边框、圆角和 `20rpx` 下边距。

- 2026-08-04：继续按真机视觉反馈，将企业“基础设置”页浅绿色模块分隔带在 `28rpx` 基础上再增加约三分之一，最终高度调整为 `38rpx`；其他间距、内容和逻辑不变。实际修改 `miniprogram/pkgBase/pages/merchant_profile/merchant_profile.wxss` 与本文件；不涉及 WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。风险点低；回滚点为恢复 `28rpx`。

- 2026-08-04：按真机视觉反馈将企业“基础设置”页两条浅绿色模块分隔带由 `14rpx` 加高一倍至 `28rpx`，基础资料、企业资质认证和预览主页的内容、顺序、跳转及保存逻辑不变。实际修改 `miniprogram/pkgBase/pages/merchant_profile/merchant_profile.wxss` 与本文件；未修改 WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认加高后的模块层级。风险点低；回滚点为将分隔带高度恢复为 `14rpx`。

- 2026-08-04：调整企业“基础设置”真实运行页的内容分区。保留企业资质认证入口，不再把它视为可移除的重复资料；现按“基础资料 → 企业资质认证 → 预览主页”分成三块，并在基础资料与资质、资质与预览之间各加入一条 `#EAF8E2` 浅绿色通栏分隔带。原字段、认证状态、预览、跳转和保存逻辑均不变。实际修改 `miniprogram/pkgBase/pages/merchant_profile/merchant_profile.wxml/.wxss` 与本文件；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数，无需部署。待开发者工具和真机确认两条分隔带宽度、上下留白及底部按钮遮挡情况。风险点低；回滚点为删除两个分隔节点并恢复链接区和预览区原上边距。

- 2026-08-04：删除合作伙伴资料独立字段修改页的重复正文标题。该修改视图由 `merchant_apply_form?view=field` 共用，微信原生导航栏已按字段显示“修改主体名称／修改信用代码／修改企业登录密码／修改法人授权密码”等标题，正文再次显示字段名造成重复；现统一移除正文 `.form-section__title`，修改页直接显示输入框，字段提示词、校验和底部“确认修改”保持不变。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxml` 与本文件；未修改 JS、WXSS、`app.json`、数据库、collection、字段、索引、权限或云函数，无需部署。待开发者工具验证所有共用字段修改页顶部留白和输入框位置。风险点低；回滚点为恢复该标题节点。

- 2026-08-03：只读确认营业执照 OCR 当前可接入，但尚不具备立即启用的完整条件。现有 `cloudfunctions/merchant_license_ocr` 已实现云文件下载、腾讯云 `BusinessLicenseOCR` TC3签名调用和主体类型、信用代码、主体名称、法人／经营者、注册地址、成立日期字段归一化；`merchant_entity_service` 与前端服务也已预留 OCR 原始结果、字段快照和来源字段。真实申请页 `pkgBase/pages/merchant_apply_form` 目前未调用该云函数，上传成功后仍只显示图片，不会自动回填；线上函数未配置 `TENCENT_SECRET_ID / TENCENT_SECRET_KEY`，因此调用会返回 `OCR_NOT_CONFIGURED`。接通需要先在腾讯云为该项目创建最小权限 OCR 调用凭证，并只在云函数环境变量配置密钥（不得写入代码、前端或聊天记录），随后补申请页上传成功自动调用、字段回填/人工确认、识别失败降级手填及提交前主体名称/信用代码/法人姓名一致性复核。实际仅修改本任务记录，未修改业务代码、云函数、`app.json`、数据库、collection、字段、索引或权限，未部署。风险点：OCR仅识别图片文字，不能证明证照真实或提交人身份；回滚点：本批仅文档记录，无业务回滚。

- 2026-08-03：完成企业版上线前四项阻断修复。`merchant_entity_service` 不再把客户端 `guestId/fcId` 当作可信身份：仍允许同一微信选择自己的多个昵称账号，但云端按编号读取档案后必须严格比较档案 `openid/_openid` 与当前 `WXContext.OPENID`，不匹配时仅按当前 openid 查企业操作权限，切断伪造本地编号冒充操作人的旁路，且不新增组合索引依赖。企业信用代码+密码登录新增按“信用代码+当前 openid”哈希隔离的15分钟失败窗口，连续5次失败锁定15分钟，成功登录清零；记录沿用 `fc_auth_attempts`。已有企业的法人授权密码修改改为当前密码、新密码、再次确认三项，云端先限流验证当前密码，再校验新旧不同且不等于企业登录密码，最终重新生成 PBKDF2-SHA256 私有摘要。附加操作人保存改为幂等：已存在有效操作人返回成功，前端每成功一项立即标记 `saved/id`，中途失败后可继续重试。实际修改 `cloudfunctions/merchant_entity_service/index.js`、`miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js/.wxml`、`miniprogram/pkgBase/services/merchant-cloud-service.js` 与本文件；未修改 `app.json`，未新增或删除页面。三个 JS 通过 `node --check`，定向 `git diff --check` 通过。CloudBase CLI 首次 COS 更新出现云端 `UpdateFailed`，随后改用已授权微信开发者工具端口16167部署成功；最终线上 `Status=Active / ModTime=2026-08-03 23:24:24`，CodeInfo 已确认四项修复标记。涉及既有 `fc_user_profiles / fc_entity_operators / fc_merchant_entities / fc_merchant_entity_credentials / fc_auth_attempts`；`fc_auth_attempts` 新增/使用 `scope=entity_enterprise_login / credit_code_hash / failure_count / window_started_at_ms / locked_until_ms / last_failed_at / cleared_at / updated_at`，不保存信用代码或openid原文；沿用既有TTL即可，无需新增 collection、权限或组合索引。待开发者工具与双微信真机验证：伪造其他账号编号拒绝、错误密码第5次锁定和15分钟恢复、法人密码修改后旧密码失效/新密码生效、2—5名操作人中途失败后继续提交。风险点：当前营业执照仍未接OCR/人工核验且 `AUTO_APPROVE_PARTNER_FOR_TEST=true`，认证口径问题不属于本批安全修复；回滚点为恢复上述四个业务文件并重新部署上一版云函数，但会重新暴露身份伪造和暴力破解风险，不建议回滚。

- 2026-08-03：完成企业版申请、登录、找回与操作人授权主链的上线前只读审计，当前结论为“暂不可上线，需先修复安全阻断项”。已确认真实运行申请页为 `pkgBase/pages/merchant_apply_form/merchant_apply_form`，企业登录页为 `pkg/base/register/register`，旧 `merchant_qualification` 路径在小程序业务代码中已无残留；四个核心 JS 均通过 `node --check`，`app.json` 可正常解析。阻断项一：`merchant_entity_service.findCurrentProfile()` 直接信任客户端传入的 `guestId/fcId`，未校验其归属当前微信 `openid`，随后操作人授权查询优先使用该编号，存在伪造本地参数冒充企业操作人的风险。阻断项二：统一社会信用代码+企业密码登录尚无失败次数、时间窗和锁定限制，6位最低密码可被持续尝试。功能高风险项：已有主体页面把法人授权密码显示为“修改”，但云端现有更新逻辑只把该输入当作当前授权密码验证，不能真正设置新授权密码；附加操作人逐条保存且非幂等，前一人成功、后一人失败后整体报错，重试可能被已存在记录卡住。运营与合规项：云端仍启用 `AUTO_APPROVE_PARTNER_FOR_TEST=true`，营业执照 OCR 未配置，当前“已认证”实际是自填资料登记而非平台核验；协议同意只在前端推断回显，未持久化协议版本与同意时间；无短信能力时，全部授权操作人失去微信访问后没有自助找回路径，需要上线前建立后台人工恢复流程。涉及既有 `fc_user_profiles / fc_merchant_entities / fc_merchant_entity_credentials / fc_entity_operators / fc_auth_attempts / fc_system / fc_nicknames`，本批未修改业务代码、数据库结构、collection、字段、索引、权限或云函数，仅更新本任务记录；线上云函数详情读取因沙箱禁止创建 `C:\Users\Lenovo\.config\.cloudbase` 未完成，需在开发者工具复核部署版本。下一步建议按顺序修复服务端身份绑定、企业登录限流、法人授权密码真实修改和操作人幂等保存，再做真机矩阵回归。风险点为上述安全漏洞和认证口径；回滚点：本批仅文档记录，无业务代码回滚。

- 2026-08-03：修复企业基础设置错误显示“未认证”。根因是 `getMerchantProfile()` 合并当前 ENT-ID 主体资料与旧 `fc_merchants` 店铺展示资料时，后合并的旧店铺空认证字段覆盖了新 `fc_merchant_entities` 已通过状态。现改为并行读取当前店铺资料和当前账号可管理的经营主体列表，按当前 ENT-ID 精确匹配，企业名称、店铺名称、Logo、联系方式等继续取店铺展示资料，但 `merchantQualificationStatus / businessLicenseStatus` 强制以经营主体记录为准；基础设置状态文字及商品发布资格判断因此与新“申请成为合作伙伴”主链一致。实际修改 `miniprogram/pkgBase/services/merchant-cloud-service.js` 与本任务记录；未修改页面、`app.json`、数据库结构、collection、字段、索引、权限或云函数。读取既有 `fc_merchant_entities / fc_entity_operators / fc_merchants`，无需新增索引。待开发者工具和真机验证已通过、审核中、驳回三种状态，以及旧店铺资料与当前 ENT-ID 的匹配。风险点：加载基础设置新增一次经营主体列表云调用；回滚点为恢复原单次店铺资料合并，但会重新出现状态被旧字段覆盖。

- 2026-08-03：旧经营主体认证通道完成第4、5、6步正式退场。全项目业务引用盘点确认五处入口均已迁移到 `pkgBase/pages/merchant_apply_form/merchant_apply_form`，旧路径只剩 `app.json` 页面注册；现已从 Base 分包移除 `pages/merchant_qualification/merchant_qualification` 注册，并物理删除旧页面的 JS、JSON、WXML、WXSS 四个文件。新的合作伙伴申请／资料页成为唯一主体认证资料入口，旧认证表单不再打入小程序包。实际修改 `miniprogram/app.json`、删除 `miniprogram/pkgBase/pages/merchant_qualification/merchant_qualification.js/.json/.wxml/.wxss`，并更新本任务记录；未新增文件，未涉及云数据库、collection、字段、索引、权限或云函数。待微信开发者工具完整编译，重点验证基础设置、申请状态、商品发布、上架检查和在售商品五条跳转。风险点：历史缓存或外部旧路径若直接打开会提示页面不存在，但项目内已无调用；回滚点为恢复四个旧文件及 `app.json` 注册，不过不建议恢复双通道。

- 2026-08-03：旧经营主体认证通道第三步退场。商品发布页、商品上架检查页和在售商品管理页的“请先完成主体认证”确认跳转，全部由旧 `pkgBase/pages/merchant_qualification/merchant_qualification` 迁移到统一的新 `pkgBase/pages/merchant_apply_form/merchant_apply_form`。至此已知五处业务入口（基础设置、申请状态及三处商品资格引导）均不再进入旧认证表单；本批暂不删除旧页面文件和 `app.json` 注册，下一步先执行全项目引用盘点。实际修改 `miniprogram/pkgBase/pages/merchant_goods_publish/merchant_goods_publish.js`、`miniprogram/pkgBase/pages/merchant_goods_onshelf_check/merchant_goods_onshelf_check.js`、`miniprogram/pkgBase/pages/merchant_onshelf_goods/merchant_onshelf_goods.js` 与本任务记录；未修改 WXML、WXSS、`app.json`，未涉及云数据库、collection、字段、索引、权限或云函数。待开发者工具分别验证三处资格不足弹窗及确认跳转。风险点低；回滚点为恢复三处旧路径。

- 2026-08-03：旧经营主体认证通道第二步退场。“认证申请状态”页中的主体认证跳转由旧 `pkgBase/pages/merchant_qualification/merchant_qualification` 改为统一的新 `pkgBase/pages/merchant_apply_form/merchant_apply_form`；用户从申请状态页补充或修改认证资料时不再进入旧表单。商品发布、上架检查和在售商品等资格引导本批暂不调整，旧页面与 `app.json` 注册继续保留。实际修改 `miniprogram/pkgBase/pages/merchant_apply_status/merchant_apply_status.js` 与本任务记录；未修改 WXML、WXSS、`app.json`，未涉及云数据库、collection、字段、索引、权限或云函数。待开发者工具验证申请状态页跳转及返回后的状态刷新。风险点低；回滚点为恢复该页旧跳转地址。

- 2026-08-03：旧经营主体认证通道第一步退场。企业“基础设置”中的“企业资质认证”入口保留现有名称和认证状态显示，但点击目标由旧 `pkgBase/pages/merchant_qualification/merchant_qualification` 改为统一的新 `pkgBase/pages/merchant_apply_form/merchant_apply_form`，已有主体现在直接进入刚完成的合作伙伴资料／认证主链。商品发布、上架检查、申请状态等其他旧页引用本批不动，继续按小批次迁移；旧页面和 `app.json` 注册暂不删除。实际修改 `miniprogram/pkgBase/pages/merchant_profile/merchant_profile.js` 与本任务记录；未修改 WXML、WXSS、`app.json`，未涉及云数据库、collection、字段、索引、权限或云函数。待真机验证基础设置入口、已有资料回显、修改后返回及认证状态刷新。风险点低；回滚点为恢复该处理函数的旧跳转地址。

- 2026-08-03：只读确认旧“经营主体认证”页与新“申请成为合作伙伴”页的关系。产品与数据职责上，`pkgBase/pages/merchant_qualification` 已被 `pkgBase/pages/merchant_apply_form` 覆盖：新页已统一承接主体类型、资质类型、资质图片、主体名称、统一社会信用代码、法人／经营者信息、企业登录密码和操作人关系，并通过 `merchant_entity_service` 写入同一经营主体及 `merchant_qualification_status / business_license_status` 状态字段，因此基础设置中的“企业资质认证”继续进入旧页会形成重复资料入口和两套维护口径。旧页目前仍不能直接物理删除，因为 `merchant_profile`、`merchant_apply_status`、商品发布、商品上架检查和在售商品页仍有真实跳转引用，且 `app.json` 仍注册该页。正确退场顺序应为：先把基础设置及所有资格引导统一改到 `merchant_apply_form`，验证新页能承接已有主体资料与发布资格状态，再移除旧页面引用和 `app.json` 注册，最后删除 `merchant_qualification.js/.json/.wxml/.wxss`。本批仅只读检查并更新任务记录，未修改业务代码、页面、`app.json`、数据库、collection、字段、索引、权限或云函数。风险点：现在直接删旧页会导致多个商品管理入口跳转失败；回滚点：本批无代码回滚。

- 2026-08-03：企业／个人既有账号登录的协议交互改为“首次主动同意，后续自动勾选”。创建账号模式仍以未勾选开始并要求用户主动勾选《社区规则》；进入既有账号登录模式时，根据该账号已经完成过受协议约束的注册这一事实默认显示勾选，企业登录页继续保留协议入口和提交前校验，用户仍可主动取消。企业找回密码态不重复显示勾选。该实现替代本批稍早“企业登录隐藏协议行”的临时方案。合规依据：首次不得用默认勾选代替用户自主明确同意；已有有效同意且处理目的、方式、个人信息种类未变化时无需每次登录重复征求，发生实质变化或协议版本要求重新确认时必须再次主动同意。当前仅按账号是否进入既有登录态推断历史同意，后续正式版本应增加协议版本号与同意时间的云端审计字段。实际修改 `miniprogram/pkg/base/register/register.js/.wxml` 与本任务记录；未修改 `app.json`，未新增数据库字段、索引、权限或云函数。待真机验证首次注册未勾选、既有个人／企业登录自动勾选、主动取消后阻止登录、企业找回密码不显示协议行。风险点：当前没有协议版本级云端记录，协议升级时不能自动精确要求重新同意；回滚点为把既有登录 `agreeChecked` 恢复为 `false`。

- 2026-08-03：修复企业登录与合作伙伴申请的三处直接闭环断点。现有主体点击“修改企业登录密码”进入独立页后，除新密码和再次确认外，必须同时输入法人授权密码；确认后把三项一并回写申请页，最终保存可通过现有云端法人授权校验。合作伙伴申请的统一社会信用代码收口为18位字母或数字，删除“暂无”口径，前端与 `merchant_entity_service` 同步校验，保证创建的企业账号具备统一登录凭证。企业登录协议交互随后按最终口径调整为“既有账号自动回显勾选、首次注册主动勾选”。保留“当前微信必须是已授权操作人”的安全规则；单企业单会话挤下机制本批未做伪前端实现，后续需要服务端会话令牌覆盖全部企业接口。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js/.wxml`、`miniprogram/pkg/base/register/register.js/.wxml`、`cloudfunctions/merchant_entity_service/index.js` 与本任务记录；未修改 WXSS、`app.json`。涉及既有 collection `fc_merchant_entity_credentials / fc_merchant_entities / fc_entity_operators`，未新增字段或索引；`merchant_entity_service` 已通过微信开发者工具 CLI 成功部署至 `cloud1-8gi8g015cd3ae8de`。待开发者工具和真机验证密码修改三输入、错误授权拒绝、18位代码创建／登录及既有账号协议自动勾选。风险点：历史信用代码为“暂无”或非18位的主体需要平台补录真实代码后才能登录；回滚点为恢复信用代码宽松校验和旧协议交互，但不建议。

- 2026-08-03：只读核对企业登录页与当前合作伙伴申请／账号安全链。已确认登录凭证口径一致：前端输入统一社会信用代码和企业登录密码，云端从私有表 `fc_merchant_entity_credentials` 校验 PBKDF2 密码，并继续校验当前微信是否存在于 `fc_entity_operators`；忘记密码已连接“统一社会信用代码＋法人授权密码＋企业新密码／确认密码”，云端同样要求当前微信为已授权操作人。发现三个未闭环点：①申请页允许信用代码填写“暂无”，登录云端却强制18位字母数字，此类主体无法使用企业账号登录；②现有主体从资料页修改企业密码后，最终保存仍要求法人授权密码，但当前独立密码修改页只收新密码与确认密码，主申请页也没有承接本次授权凭证，会保存失败；③此前讨论的“企业账号同一时间只允许一个操作人在线，后登录者挤下前一个”尚无服务端会话／令牌／失效校验实现。另有产品口径待确认：登录页每次仍要求勾选《社区规则》，虽然用户注册时已同意；以及法人只有被绑定为平台操作人后才能用代码＋密码登录，单有法人资料并不会自动获得登录权限。本批仅只读检查并更新任务记录，未修改页面、JS、`app.json`、数据库结构、collection、字段、索引、权限或云函数。下一步建议优先补密码修改授权闭环，再统一无信用代码主体的登录凭证政策，最后决定是否在1.0实现单会话。风险点：当前界面会让用户误以为企业密码已可直接修改；回滚点：本批无代码回滚。

- 2026-08-03：Base 法人／经营者信息修改页删除重复正文标题。页面原生导航栏已经显示“修改法人／经营者信息”，正文中的“法人／经营者（个体工商户）信息”再次重复且占用首屏空间，现已移除，页面直接从姓名资料行开始。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxml` 与本任务记录；未修改 JS、WXSS、`app.json`，未涉及云数据库、collection、字段、索引、权限或云函数。风险点低；回滚点为恢复该正文标题节点。

- 2026-08-03：Base 企业登录密码设置区改为明确的已设置资料行。已有经营主体或当前已输入密码时，主申请页显示“企业登录密码｜••••••｜修改 ›”，不再显示两个无法判断状态的空密码框；点击后进入独立密码修改页，必须输入新密码和再次确认，校验6-24位、禁止空格且两次一致后才回写申请页。新申请且尚未设置密码时仍直接显示首次设置与确认输入框。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js/.wxml/.wxss` 与本任务记录；未修改 `app.json`，未涉及云数据库结构、collection、字段、索引、权限或云函数。待开发者工具和真机验证已有主体圆点状态、新申请首次设置、独立修改页双输入及返回不保存。风险点：独立修改页确认后仍需在主申请页点击“保存认证资料”才会提交新密码；回滚点为恢复密码区两个持续显示的输入框。

- 2026-08-03：Base 法人／经营者信息页的已保存状态改为明确资料行。已存在的姓名显示当前姓名，身份证号和手机号显示脱敏值，已设置的法人授权密码显示固定 `••••••`；四项末尾均显示“修改”，点击后进入对应单项修改页。只有尚未登记的字段才继续显示输入提示词，避免用户无法判断资料是否已经保存。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxml/.wxss` 与本任务记录；未修改 JS、`app.json`，未涉及云数据库、collection、字段、索引、权限或云函数。待开发者工具和真机验证脱敏值回显、修改入口宽度及未设置授权密码的初始输入态。风险点：授权密码只以固定圆点表示设置状态，不代表向前端返回密码原文；回滚点为恢复该页四个持续显示的输入框。

- 2026-08-03：Base 合作伙伴申请页顶部两个枚举资料项交互简化。已选择的“主体类型”和“资质类型”继续按“字段名｜当前值｜›”显示，但整行重新由微信原生 `picker` 承接；点击后直接弹出底部选择抽屉，不再进入独立修改页。主体名称、信用代码等文字输入项仍进入独立修改页并由底部“确认修改”回写。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxml` 与本任务记录；未修改 JS、WXSS、`app.json`，未涉及云数据库、collection、字段、索引、权限或云函数。待开发者工具和真机验证两个原生选择抽屉及选中值即时更新。风险点低；回滚点为恢复两个资料行的 `handleEditField` 跳转。

- 2026-08-03：Base 合作伙伴申请资料行修改入口进一步收口。已完成资料行末尾的“修改”文字全部替换为轻量右箭头 `›`；点击整行后通过同一已注册页面的新页面栈进入独立字段修改视图，保留微信原生返回键，仅展示当前字段的输入框或选择器，底部固定“确认修改”。确认后只回写上一页对应字段并返回，不直接提交认证资料；未填写项目仍在申请页显示原提示词。字段修改视图禁止写入整页草稿，避免空白编辑页覆盖申请资料。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js/.wxml/.wxss` 与本任务记录；复用既有注册页，未修改 `app.json`，未涉及云数据库、collection、字段、索引、权限或云函数。待实测各资料行进入、原值回显、选择项确认、密码掩码及原生返回不保存。风险点：当前独立修改页的“确认修改”只更新本地申请表，最终仍需点击主页面“保存认证资料／提交认证申请”才写云端；回滚点为恢复资料行内直接编辑逻辑。

- 2026-08-03：Base 合作伙伴申请表单完成态展示统一。主体类型、资质类型、主体名称、统一社会信用代码、法人／经营者姓名、身份证号、手机号、法人授权密码及企业登录密码等固定资料项，在未填写时继续显示明确提示词；填写或选择完成并离开输入框后，切换为“字段名称｜当前内容｜修改”的资料行，点击“修改”才重新展开输入控件。身份证号和密码仅显示“已填写／已设置／已确认”，不回显敏感原文。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js/.wxml/.wxss` 与本任务记录；未修改 `app.json`，未涉及云数据库、collection、字段、索引、权限或云函数。待开发者工具和真机验证输入失焦切换、修改回填、长主体名称省略及密码二次确认。风险点：输入框需失焦后才切换资料行，符合先完成填写再确认的交互；回滚点为恢复各项持续显示输入框的 WXML，并移除 `editingFields` 和 `completed-field-row` 样式。

- 2026-07-29：完成普通用户购买与订单管理双身份主链修复。Treasure 商品详情购买不再强制 FC-ID，当前普通用户使用 GUEST-ID 下单；`create_goods_order` 云端分别校验当前 openid 对应的 `fc_guest_profiles` 或 `fc_user_profiles`，订单新增 `buyer_identity_type / buyer_identity_id / user_guest_id`，继续保留 `user_fc_id` 兼容 OPC 与历史订单；账号限购键按 `guest_` 或 `fc_` 隔离，实名手机号限购仍要求实名。`goods_order_service` 已支持普通用户查询订单、取消未付款订单、申请退款和确认收货，并按云端档案校验所有权；Base 前端订单服务与用户任务统计同步支持 GUEST-ID。删除现行规则中“普通用户不能购买”的旧口径，明确实名、OPC、合作伙伴升级均为自愿权益升级。实际修改 `cloudfunctions/create_goods_order/index.js`、`cloudfunctions/goods_order_service/index.js`、`miniprogram/pkgTreasure/pages/product/product.js`、`miniprogram/pkg/base/services/goods-order-service.js`、`miniprogram/shared/services/user-state-service.js`、`internal_docs/02_BUSINESS_RULES.md`、`internal_docs/04_ID_REWARD_SETTLEMENT/ID_INVITE_BINDING_RULES.md` 与本文件；未修改 `app.json`。涉及 collection：`orders / fc_guest_profiles / fc_user_profiles / fc_goods_purchase_limit_counters / fc_realname_verifications`；订单新增字段 `buyer_identity_type / buyer_identity_id / user_guest_id`，OPC 继续使用 `user_fc_id`。五个 JS 均通过 `node --check`；`create_goods_order` 与 `goods_order_service` 已自动部署成功，线上修改时间分别为 `2026-07-29 10:52:59 / 10:54:36`，CodeInfo 已确认包含普通用户字段。建议为 `orders(user_guest_id,order_sort_key)` 建组合索引，保留现有 `orders(user_fc_id,order_sort_key)`。待真机用全新普通用户完成下单、订单详情、列表、取消/退款/确认收货测试。风险点：普通用户经商品分享形成的推荐日志是否完整使用 GUEST-ID、企业推荐关系是否被订单结算消费仍需下一批核查；回滚点为回退本批五个业务文件和两云函数，但会重新阻断普通用户购买。

- 2026-07-29：微信开发者工具 CLI 自动部署故障最终解决。根因为 Clash Verge 同时开启系统代理与全局模式，腾讯云上传链路经境外节点后在 TLS 建连前被 `ECONNRESET`；切换为规则模式并让微信 / 腾讯云 / CloudBase / COS 域名直连、Codex 继续走代理后，使用新版开发者工具端口 16167 自动部署 `relationship_invite_service` 成功，结果 `success=true / filesCount=2 / packSize=3.3KB`。随后读取线上 CodeInfo 确认修改时间 `2026-07-29 10:37:01`，90 天企业归因、有效上级保护、企业奖励标记和绑定历史代码均存在。本批仅更新记录，未新增业务代码或数据库变更。后续 Codex 云函数部署统一保持 Clash 规则分流，禁止切回全局代理。风险点：规则订阅更新可能覆盖自定义 DIRECT 规则；回滚点：本批无业务回滚。

- 2026-07-29：用户升级微信开发者工具后，安全页新增 CLI 访问令牌且服务端口由 22314 变为 16167。新版已消除原 `getCloudAPISignedHeader ret=41002` 签名故障；Codex 自动部署现能完成授权、环境查询和线上函数识别，但上传前 TLS 连续两次被 `ECONNRESET`，系统环境无代理、WinHTTP 为直连，属于当前 CLI 网络上传链路问题。用户已手动部署 `relationship_invite_service`；随后通过 TCB 读取线上 CodeInfo 验证，线上修改时间为 `2026-07-29 10:19:13`，已包含 `RELATION_BIND_VALID_DAYS`、`ACTIVE_UPLINE_EXISTS`、`affects_reward_binding: true` 和 `fc_binding_history`，确认 90 天企业推荐归因版本正式生效。本批仅更新排查记录，未新增业务代码或数据库变更。待处理仍为索引与真实邀请场景验证，以及订单奖励结算链是否消费企业关系。风险点：Codex CLI 自动上传仍不稳定，但不影响本次已上线版本；回滚点：本批仅记录，无业务回滚。

- 2026-07-29：继续排查 Codex 无法通过微信开发者工具 CLI 部署云函数。已确认服务端口、允许获取登录票据、自动化默认信任项目均开启并重启；GUI 与 CLI 均来自 `D:\微信web开发者工具`，当前进程路径一致，项目 AppID 与云环境可识别，CLI 能读取线上函数并进入上传准备阶段，但 `getCloudAPISignedHeader` 持续返回微信侧 `ret=41002 system error`。因此故障已排除项目代码、路径、端口和开关，定位为当前开发者工具自动化云 API 的登录签名通道异常；GUI 手动部署使用不同交互授权链，故仍可成功。未修改业务代码、数据库、collection、字段、索引、权限或云函数线上版本。下一步优先在开发者工具中退出并重新登录后复测；仍失败则升级或干净重装官方稳定版开发者工具。风险点：本地 90 天企业归因代码尚未上线；回滚点：本批仅诊断记录，无业务回滚。

- 2026-07-29：修正企业邀请加入的归因规则与云函数实现。企业可用当前 ENT-ID 邀请个人或企业，邀请令牌有效 30 天，接受后分别形成 `entity_invited_personal / entity_invited_entity` 的 90 天推荐上下线关系；同类型有效期内保护首次企业来源，同一来源允许续期，绑定与续期写入 `fc_binding_history`。关系标记 `affects_reward_binding=true`，后续符合奖励规则的收益归邀请方 ENT-ID 对公结算账户，操作人仅审计；不授予企业管理权限或具体商品销售合作资格。实际修改 `cloudfunctions/relationship_invite_service/index.js`、`internal_docs/02_BUSINESS_RULES.md`、`internal_docs/04_ID_REWARD_SETTLEMENT/ID_INVITE_BINDING_RULES.md`、`internal_docs/FEATURE_BUILD_REGISTRY.md` 与本文件。涉及 `fc_relationship_invites / fc_node_relations / fc_binding_history`；新增或启用字段 `binding_status / affects_reward_binding / bind_valid_days / bind_started_at / bind_expires_at / action`。建议唯一索引 `fc_relationship_invites.token`、`fc_node_relations.relation_key`，并为 `fc_node_relations(relation_type,target_subject_type,target_subject_id,status)` 建组合索引。JS 语法检查通过；通过开发者工具端口 22314 连续部署两次，均在微信云 API 签名阶段返回 `getCloudAPISignedHeader ret=41002 system error`，因此线上尚未更新。待手动部署或云服务恢复后部署，并真机验证首次绑定、跨企业覆盖拦截、同源续期和到期换绑。风险点：线上当前仍是 `affects_reward_binding=false` 的旧版本，订单奖励结算链也尚需继续核对是否消费该关系；回滚点为回退本批云函数与规则，但不得恢复“企业关系永不参与推荐归因”的错误口径。

## 当前阶段目标

- 收口 Base 的“我 / OPC / 企业版资料主页 / 合作伙伴认证”链路。
- 保证个人版和企业版是两套前台系统，身份切换后页面、菜单、入口、权限一起切换。
- 保证主体认证资料、企业简介、身份卡、卡背面图等需要持久化的数据上云。

## 最近施工记录

- 2026-08-03：修复真机法人／经营者信息页提示词空白。该子页面的姓名、身份证、手机号、法人授权密码及再次确认密码五个输入框统一增加 `placeholder-class=form-input-placeholder`，复用深灰 `#7B8580` 真机提示词样式；已有真实值和脱敏占位逻辑不变。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxml` 与本文件；未修改 JS、WXSS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机重新编译验证；回滚点为移除五处 placeholder 类。

- 2026-08-03：修复真机新增操作人输入提示词不可见。为附加操作人的昵称、手机号输入框明确设置 `placeholder-class=form-input-placeholder`，提示词固定使用真机可辨的深灰 `#7B8580`、不透明显示，避免微信真机默认 placeholder 接近白色；角色选择仍使用正常文字色。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxml/.wxss` 与本文件；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机重新编译验证；回滚点为移除 placeholder 专用类。

- 2026-08-03：合作伙伴申请表增加模块分隔。`merchant_apply_form` 各同级 `.form-section` 之间新增横向浅绿色 `#EAF8E2` 分隔带，并增加模块间距，形成与个人功能页一致的分区层级；模块内部标题、输入框、卡片和业务逻辑不变。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxss` 与本文件；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待重新编译后真机确认基本信息、操作人信息、企业密码模块之间的分隔宽度和留白；回滚点为移除相邻 `.form-section` 的伪元素与额外间距。

- 2026-08-03：合作伙伴申请表分组标题居中。`merchant_apply_form` 的“基本信息”“操作人信息”“企业登录密码设置”及同级 `.form-section__title` 统一增加水平居中，输入框、卡片和业务逻辑不变。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxss` 与本文件；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待重新编译后真机确认标题与表单中轴关系；回滚点为移除 `text-align: center`。

- 2026-08-03：删除企业主资料页重复的“法人授权验证”卡片。法人授权密码继续只在新申请的法人／经营者信息区设置，已有企业统一进入“修改法人／经营者信息”验证；验证成功后，云端按当前 ENT-ID + 当前 openid 在 `fc_auth_attempts.authorized_until_ms` 发放 10 分钟短期授权，期间返回主资料页可保存企业关键资料或添加操作人，不再重复输入密码，过期后重新验证。历史企业首次设置授权密码时也同步签发短期授权。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js/.wxml`、`cloudfunctions/merchant_entity_service/index.js`、两份现行规则与本文件；未修改 `app.json`，未新增或删除文件。两个 JS 通过 `node --check`，差异检查通过；云函数已部署。涉及 `fc_auth_attempts.authorized_until_ms`，无需新增 collection、索引或权限。待真机验证法人页验证后返回保存、10 分钟过期提示及新增操作人。风险点：授权窗口内持有当前微信会话的人可执行已授权操作，因此窗口保持短时且按 ENT-ID/openid 隔离；回滚点为恢复主页面密码框并取消短期授权字段。

- 2026-08-03：再次修正企业操作人表单语义。申请人已经通过当前个人账号提交，系统后台自动写入首个企业操作关系，因此“操作人信息”不再默认显示申请人昵称、手机号和角色，也不再作为必填项；页面初始只显示“添加操作人 ＋”。额外操作人完全选填，点击后原位展开昵称、手机号和角色，最多额外添加 5 人。前端按附加数组数量限制 5 人，云端按 `is_primary_operator=false` 或存在授权来源的有效记录计数；首次创建记录新增 `is_primary_operator=true`，额外记录写入 `is_primary_operator=false`。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js/.wxml`、`cloudfunctions/merchant_entity_service/index.js`、两份现行规则与本文件；未修改 `app.json`，未新增或删除文件。三个 JS 通过 `node --check`，差异检查通过；`merchant_entity_service` 已部署。涉及 `fc_entity_operators.is_primary_operator`，无需新增 collection 或权限，建议继续建立 `fc_entity_operators(ent_id,operator_nickname)` 组合唯一索引。待真机验证零附加操作人提交、一次添加 1—5 人和第 6 人拦截。风险点：历史首个操作人没有 `is_primary_operator` 字段，但因不存在 `authorized_by_operator_id` 会按主记录兼容；回滚点为恢复默认操作人字段，但会重新造成“申请人必须重复填写”的错误体验。

- 2026-08-03：修正合作伙伴资质图片上传按钮宽度。`merchant_apply_form` 的“上传资质证明 / 重新上传”按钮增加 `width/min-width: 100%`、取消最大宽度并按卡片横向拉伸，使按钮与资质图片卡片内容区等宽，不再显示为居中窄按钮；未修改上传逻辑、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxss` 与本文件；待开发者工具重新编译后真机确认上传前后两种状态。风险点仅为按钮视觉宽度；回滚点为移除上传按钮的强制拉伸样式。

- 2026-08-03：修正企业首位操作人身份字段。首位操作人不再自由填写姓名，企业表单自动读取当前个人账号唯一昵称并以只读输入框显示；提交时同时发送 `contactNickname`，云函数通过 `fc_nicknames` 校验昵称对应的 GUEST-ID / FC-ID 确实属于当前登录身份，再写入 `fc_entity_operators.operator_nickname`。附加操作人字段同步取消自由姓名，只保留平台昵称、手机号和角色，`operator_name` 当前兼容写入昵称，真实姓名继续以个人实名资料为准。实际修改 `cloudfunctions/merchant_entity_service/index.js`、`miniprogram/pkgBase/services/merchant-cloud-service.js`、`miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js/.wxml`、两份现行规则及本文件；未修改 `app.json`，未新增或删除文件。三个 JS 通过 `node --check`，差异检查通过；云函数已部署。涉及 `fc_nicknames / fc_entity_operators / fc_merchant_entities`，新增或启用字段 `contactNickname / operator_nickname`；无需新增权限，沿用操作人组合索引建议。待真机验证普通用户与 OPC 两种首位申请、昵称不匹配拦截及附加操作人绑定。风险点：历史企业的 `contact_name` 可能仍保存真实姓名，当前操作人重新保存后会逐步迁移为昵称；回滚点为恢复自由姓名输入，但会重新产生无法证明账号归属的操作人记录。

- 2026-08-03：补齐企业多操作人闭环并按真机反馈修正布局。企业申请 / 企业资料表单在第一位“操作人信息”下方直接显示“添加操作人 ＋”，点击后原位增加昵称、姓名、手机号和角色字段组；包含首次申请操作人在内，同一 ENT-ID 最多 5 个有效操作人，前端与云端双重限制。撤销此前错误的“操作人管理”卡片及 `view=operators` 独立界面。新增操作人必须使用对方已注册的个人唯一昵称，云端通过 `fc_nicknames` 解析真实 GUEST-ID / FC-ID 与 openid，并在保存主体资料后写入 `fc_entity_operators`；被添加者登录自己的个人账号即可切换企业。实际修改 `cloudfunctions/merchant_entity_service/index.js`、`miniprogram/pkgBase/services/merchant-cloud-service.js`、`miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js/.wxml/.wxss`、两份现行规则和本文件；未新增或删除文件，未修改 `app.json`。三个 JS 已通过 `node --check`，差异检查通过；云函数已重新部署。涉及 `fc_nicknames / fc_entity_operators / fc_merchant_entity_credentials / fc_auth_attempts`，新增或使用字段 `operator_nickname / authorized_by_openid / authorized_by_operator_id / authorized_at`。建议为 `fc_entity_operators(ent_id,operator_nickname)` 建组合唯一索引；待真机测试首次申请一次添加多名操作人、已有企业继续追加、第 6 人拦截及被添加账号切换企业。风险点：批量保存是主体资料成功后逐个绑定，若中途网络失败，前面已成功的操作人会保留，用户重新进入后可继续补齐；回滚点为移除内联追加字段和批量绑定调用，保留第一位操作人主链。

- 2026-08-03：完成企业登录闭环的当前阶段法人授权方案。合作伙伴首次申请除企业登录密码外，必须设置并确认独立的法人授权密码；已有企业第一次修改关键资料时补设，之后修改法人资料、企业认证资料、操作人资料或企业登录密码均须验证。企业密码找回改为“统一社会信用代码 + 当前微信有效操作人 + 法人授权密码 + 新企业密码”，不再只按操作人角色放行；多个有效操作人允许并发使用同一 ENT-ID，不做后一人登录挤掉前一人。法人授权密码仅存 `fc_merchant_entity_credentials`，采用 PBKDF2-SHA256、随机盐、120000 次迭代；`fc_merchant_entities` 只保存已设置布尔状态。验证失败写入 `fc_auth_attempts`，连续 5 次锁定 15 分钟。实际修改 `cloudfunctions/merchant_entity_service/index.js`、`miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js/.wxml`、`miniprogram/pkgBase/services/merchant-cloud-service.js`、`miniprogram/pkg/base/register/register.js/.wxml`、`internal_docs/02_BUSINESS_RULES.md`、`internal_docs/04_ID_REWARD_SETTLEMENT/ID_INVITE_BINDING_RULES.md` 与本文件；未修改 `app.json`。四个 JS 已通过 `node --check`，差异检查通过；云函数已部署，线上修改时间 `2026-08-03 15:44:13`，CodeInfo 已确认新企业创建参数、授权密码哈希和失败锁定逻辑。待开发者工具 / 真机验证新企业创建、历史企业补设、错误 5 次锁定、操作人凭正确授权密码改资料及企业密码找回。风险点：当前法人授权密码是未接短信 / 人脸阶段的临时主体授权凭证，不等同于权威实名核验；已知该密码的有效操作人可执行高风险操作。回滚点为回退本批前端、云函数及规则文档，但不得把授权密码明文写入资料表。

- 2026-07-28 Base 推荐宝藏空状态图标比例校准：空槽卡片宽度为 `292rpx`，原青蛙图标容器仅 `112rpx`，叠加 SVG 自身安全留白后实际可见图形只占卡片约 31%，真机显得小气。首次放大到 `148rpx` 后仍偏图标感，根据真机反馈二次调整为 `188rpx`，使实际可见青蛙约占卡片宽度 52%，成为明确空状态主视觉，同时保留四周呼吸空间；不改变空槽尺寸、点击逻辑及有商品卡片。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss` 与本任务记录；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认连续空槽的视觉重量与商品图协调。风险点仅为小屏设备上的主观视觉差异；回滚点为恢复 `148rpx` 或最初的 `112rpx`。

- 2026-07-28 Base 身份卡无样式闪屏防护：真机偶发进入主页时 OPC / 合作伙伴身份卡正面与上传背面上下同时出现，数秒后恢复。截图同时出现导航白底和三横线样式缺失，确认是体积较大的 `hunter_center` 页面（约 191KB JS、50KB WXML、67KB WXSS）在按需代码加载时发生 WXML 先渲染、关键 WXSS 后生效的 FOUC，而非云端卡片数据重复。本批把固定导航背景、身份卡舞台、卡体、正反面绝对定位、裁切、透明度与点击隔离写入 WXML 首帧关键内联样式；即使完整 WXSS 短暂晚到，正反面也不会进入普通文档流上下排列，导航图片加载前以当前背景色托底而不是白屏。个人 OPC 卡与企业合作伙伴卡同步处理。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml` 与本任务记录；未修改 `app.json`、数据库、collection、字段、索引、权限或云函数。已通过 `git diff --check`，关联 JS 通过 `node --check`。待开发者工具清缓存后多次冷进个人/企业主页、身份切换及正反面默认展示测试。风险点：该修复先保证首帧稳定，页面文件仍偏大；后续应把菜单、身份头、身份卡和内容区拆成 Base 分包组件以降低解析成本。回滚点为移除新增内联关键样式，但会恢复偶发无样式闪屏。

- 2026-07-28 Base 自定义背景吸顶栏连续显示：定位到资料主页滚动超过 `navBarHeight` 后，旧逻辑会主动停止渲染导航背景图片并切回默认翠虬 `#003C24`，导致用户自定义主页在滑动时突然恢复平台默认色。本批取消该阈值切换，固定吸顶导航始终显示用户背景图的顶部切片，并继续沿用现有亮度压暗以保证状态栏、菜单和胶囊按钮可读；同时移除无效的滚动状态 `profileNavImageSolid`，减少一次阈值 `setData`。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml` 与本任务记录；未修改 `app.json`，未涉及数据库、collection、字段、索引、权限或云函数。已通过 `node --check` 与 `git diff --check`。待真机验证个人/企业、自定义背景长短滚动、返回顶部及复杂明暗图片下的图标可读性。风险点：背景顶部本身非常亮时仍依赖现有压暗滤镜；回滚点为恢复 `profileNavImageSolid` 阈值判断及 WXML 条件渲染，但会重新出现默认绿色跳变。

- 2026-07-28 Treasure 首页首帧缓存优化：确认“远山咖啡”主视觉始终即时出现的原因是数据直接来自页面同步 `mock-data`，图片 `/images/brand/1.jpg`（约 382KB）随小程序主包下载，首屏不等待数据库或云文件临时地址。动态会员店与新品列表改为 10 分钟本地元数据快照优先渲染、云端后台刷新；`fc_goods` 与 `fc_merchants` 查询改为并行，结果合并为一次主要 `setData`，减少空白等待、串行延时和分段刷新。仅缓存展示元数据与稳定图片地址，不缓存图片二进制，实际图片继续使用微信本地缓存。实际修改 `miniprogram/pages/treasure/treasure.js` 与本任务记录；未修改 `app.json`，未新增 collection、字段、索引、权限或云函数。已通过 `node --check` 与 `git diff --check`。待开发者工具清缓存后分别验证首次冷启动、第二次进入、10 分钟内后台更新和搜索。风险点：10 分钟内可能短暂显示旧列表，价格与下单仍以详情页云端数据为准；固定本地图适合少量主视觉，不应大量加入主包。回滚点为移除 `treasure_home_snapshot_v1` 的恢复/保存逻辑并恢复商品与店铺串行读取。

- 2026-07-28：完成“企业邀请加入”可测试主链。企业功能菜单的合作分组新增“邀请加入”；邀请页按当前在线身份区分个人旧邀请与企业主体邀请。企业邀请由新增云函数 `relationship_invite_service` 校验当前操作人对 ENT-ID 的授权后签发 30 天令牌，受邀者可按当前个人身份接受形成 `entity_invited_personal`，或按当前经营主体接受形成 `entity_invited_entity`；没有账号可先注册普通用户并回跳邀请页，没有企业可先创建经营主体并在创建成功后接受。关系只写 `fc_node_relations`，明确 `affects_reward_binding=false`，不覆盖个人上级、不写 `fc_relation_bindings`、不授予企业权限或具体商品销售合作资格。同步更新现行业务规则，废止“企业不需要邀请入口”的旧口径；`merchant_invite_user` 继续仅作历史兼容，没有被扩展。实际新增 `cloudfunctions/relationship_invite_service/index.js/package.json`、`miniprogram/shared/services/relationship-invite-service.js`；修改 `hunter_center.js/.wxml`、`invite.js/.wxml/.wxss`、个人注册跳转白名单、经营主体申请页与服务，以及三份内部规则文档。涉及新增 collection `fc_relationship_invites`、使用 `fc_node_relations`；新增邀请字段 `token/source_subject_type/source_subject_id/source_subject_name/status/accept_count/expires_at`，关系字段 `relation_key/relation_type/source_subject_*/target_subject_*/invitation_token/operator_*/affects_reward_binding`。建议索引：`fc_relationship_invites.token` 唯一、`fc_node_relations.relation_key` 唯一。云函数需读 `fc_user_profiles/fc_merchant_entities/fc_entity_operators`，读写邀请与关系集合。已通过 7 个 JS 的 `node --check` 与差异检查；待部署、索引创建和开发者工具/真机验证。风险点：部署或索引未完成前企业入口不可正式开放；关系接受与主体创建是两个云调用，主体创建成功但接受失败时需回邀请页重试。回滚点：隐藏企业菜单邀请行、恢复邀请页个人专用逻辑、移除注册回跳白名单和新云函数；关系集合可保留审计记录，不应直接物理删除。

- 2026-07-28：启动“个人 / 企业统一邀请加入”改造并完成第一批安全变更。个人菜单“邀请好友”统一更名为“邀请加入”，邀请页原乱码导航标题同步改为“邀请加入”。深入核对后确认企业入口暂不能直接复用旧邀请页：现有 `registerByInvite` 仍强制邀请来源必须解析为个人 FC-ID，`merchant_invite_user` 仅支持 `invite_owner_type=store` 且依赖 `operator_fc_id`；直接把企业 ENT-ID 接入会错误回退到操作人个人归属，也无法支持无 FC-ID 企业操作人和企业→企业关系。因此本批没有提前显示错误的企业邀请按钮，完整施工继续拆为主体邀请令牌、企业→个人关系、企业→企业关系及注册/企业创建后的安全落库。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml`、`miniprogram/pkg/base/invite/invite.json` 与本任务记录；未修改 `app.json`、数据库、collection、字段、索引、权限或云函数。待施工涉及现有 `fc_touch_logs / fc_relation_bindings / fc_merchant_entities / fc_entity_operators`，预计需要新增主体邀请记录或等价的安全令牌结构及云函数权限校验。风险点：当前企业菜单尚未开放“邀请加入”，这是为避免错误关系归属的主动保护；回滚点为恢复个人旧文案和邀请页旧标题，但不建议。

- 2026-07-28：完成个人版三横菜单第一轮重构。标题由“设置”改为“个人功能”，结构与企业版统一为任务分组：`身份与账户` 显示动态“身份升级 / 我的资料”和“账号与安全”；OPC 显示 `交易`（我的订单、收入资产）与 `关系`（邀请好友）；有可切换 ENT-ID 时才显示 `设置 / 切换到企业版`；退出登录继续单独置底。删除只有“功能整理中”提示的假入口“支付与结算”。普通用户点击“身份升级”使用原生操作表明确分流到“创建我的 OPC”或“成为合作伙伴”；OPC“我的资料”进入现有 OPC 资料编辑页；订单、金库、邀请均复用现有真实链路，普通用户不显示依赖 FC-ID 的三项功能。图标先复用企业菜单现有模块资产并保持同组色彩体系，未新增资源。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml` 与本任务记录；未修改 `app.json`，不涉及数据库、collection、字段、索引、权限或云函数。已通过 `node --check` 与 `git diff --check`。待开发者工具实测普通用户两条升级分流、OPC 四组菜单、收入资产实名引导、订单/邀请跳转、存在与不存在 ENT-ID 两种设置分组。风险点：现有 `identity/identity` 页面仍以“编辑 OPC 通行证”为主，后续个人资料信息架构可能还需重构；当前图标为第一轮复用，视觉语义可在功能确认后再逐个换成个人版专属图标。回滚点为恢复原个人单组 WXML 和 `paymentSettlement` Toast 分支。

- 2026-07-28：只读盘点个人版三横菜单的现有功能与下一步 UI 方向。真实运行页仍为 `pkg/base/hunter_center`：`账号与安全` 已进入 `pkg/base/account_security`，`邀请好友` 已进入 `pkg/base/invite`，身份切换仅在当前账号确有可切换 ENT-ID 时显示，`退出登录` 已真实生效；但 `支付与结算` 当前仅弹出“功能整理中”，不是可交付功能。产品判断：个人菜单不应继续作为单一“账户设置”列表，也不应为了与企业版视觉对称保留假入口；后续宜改为“个人功能”并按真实任务分组，优先承接个人资料/身份、订单与资产、邀请关系、设置与身份切换，未接通的支付结算入口应隐藏或等真实链路完成后再开放。本批未修改业务代码、`app.json`、数据库、collection、字段、索引、权限或云函数。风险点：直接添加“我的订单 / 收入资产 / 身份升级”等行前，必须逐项确认普通用户与 OPC 权限及真实运行路径，避免把企业资产或未完成结算能力误开放给个人。回滚点：本批无代码回滚。

- 2026-07-28：只读核对“无企业 ENT-ID 时点击身份切换”的当前行为。真实运行逻辑会先查询当前账号可管理的 `fc_merchant_entities`；若没有有效经营主体，也没有通过当前账号归属校验的历史企业主体，`showIdentitySwitch` 会设为 `false`，因此个人设置中不会显示“切换到企业版”这一行，用户正常情况下没有可点击入口，也不会进入切换白屏或企业申请页。只有存在有效企业主体时才显示“切换到企业版”；代码中保留的 `openPartnerApply` 分支当前没有由该无 ENT-ID 状态生成。未修改业务代码、`app.json`、数据库、collection、字段、索引、权限或云函数。风险点：如果产品希望无 ENT-ID 用户也在这里看到“成为合作伙伴”，需把“身份切换”与“创建经营主体”明确分成两个动作，不能假装切换到不存在的身份；回滚点：本批无代码回滚。

- 2026-07-28：只读排查“身份切换后加载等候界面”。当前项目没有可直接复用的身份切换专用等候页或全局加载组件；真实切换链 `pkg/base/hunter_center` 目前只有本轮新增的纯白全屏 `identity-transition-blank`，入口桥接页 `pages/register/register` 也只是纯白跳转页。项目内另有 Bubble 贴纸墙局部加载动效（旋转圈或“正在整理贴纸墙”），但属于 Bubble 业务内容加载，不应直接混入 Base 身份切换。未修改业务代码、`app.json`、数据库、collection、字段、索引、权限或云函数。下一步如需恢复有品牌感的切换等待状态，应在 Base 内把现有白屏升级为轻量统一过渡层，而不是复用 Bubble 业务加载样式。风险点：未经用户确认前不应擅自增加动画或人为延长切换时间；回滚点：本批无代码回滚。

- 2026-07-28：修复个人版与企业版切换时先闪现原身份页面、随后才变为目标身份的问题。根因是页面模块初始 data 仍保留旧身份快照，而真实当前身份需异步同步。现在仅在实际切换发生时立即显示纯白全屏过渡层，完成本地与云端当前身份写入后携带 `identityTransitioning=1` 重启资料主页；目标身份的 `loadPublicProfile()` 完成后再一次性撤掉白屏，同时过渡期间不渲染底部导航。企业申请等非切换动作不触发白屏。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml/.wxss` 与本任务记录；未修改 `app.json`，不涉及数据库结构、collection、字段、索引、权限或云函数。待实测个人→企业、企业→个人、弱网云端同步及目标资料加载失败时白屏是否能正常释放。风险点：弱网下会看到更长的空白，但不会暴露错误身份内容；回滚点为删除 `identityTransitioning` 状态、路由参数和白屏节点。

- 2026-07-28：澄清上一枚新 SVG 的用途：它用于“退出登录”，不是身份切换。已恢复紫色 `#6E5AA6` 的身份卡切换图标；新增红色 `#D23918` 退出登录图标，并同时用于企业版和个人版退出登录行。实际新增 `miniprogram/images/merchant-menu/logout.svg`，恢复 `switch-identity.svg`，修改 `hunter_center.wxml` 与本任务记录；不涉及 JS、WXSS、数据库、索引、权限、云函数或 `app.json`。待真机确认个人设置页新增图标后的行内对齐。风险点低；回滚点为移除两处 logout image 节点并删除新增资产。

- 2026-07-28：修正企业功能菜单身份切换图标的模块色。该入口属于“设置”分组，因此不使用全局翠虬，改为与同组“基础设置”齿轮一致的紫色 `#6E5AA6`，保持“一个模块一个色彩系列”的菜单识别规则。实际修改 `miniprogram/images/merchant-menu/switch-identity.svg` 与本任务记录；不涉及业务逻辑、数据库、索引、权限、云函数或 `app.json`。风险点低；回滚点为恢复图标填充色。

- 2026-07-28：为企业功能选择“设置”分组中的“切换到个人版”新增身份切换图标。图形采用用户提供的双身份卡切换语义，转换为项目固定 SVG 资产并统一使用翠虬 `#003C24`，尺寸复用企业菜单现有 `46rpx` 图标规格；个人版设置列表继续保持无图标的纯文字结构，避免只有切换行单独出现图标而破坏该页一致性。新增 `miniprogram/images/merchant-menu/switch-identity.svg`，修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml` 与本任务记录；未修改 JS、WXSS、`app.json`、数据库、索引、权限或云函数。待真机确认图标细线在高分屏上的清晰度及与基础设置齿轮的视觉重量。风险点低；回滚点为删除新增 SVG 和切换行的 image 节点。

- 2026-07-28：按最终菜单层级修正企业版身份切换入口。“切换到个人版”从底部独立退出区域移入企业功能选择的“设置”分组，并排列在“基础设置”上方，作为设置内容的一部分；底部独立区域恢复为只显示“退出登录”。个人版入口保持在个人设置的“退出登录”上一行。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml` 与本任务记录；未修改 JS、WXSS、`app.json`、数据库、索引、权限或云函数。待实测企业菜单设置分组的分隔线、点击切换与底部退出区留白。风险点低；回滚点为把企业切换行移回 `.profile-settings-list--logout`。

- 2026-07-28：身份切换入口从资料主页顶部移入设置菜单。个人版“设置”中在“退出登录”上一行显示原动态入口（已有经营主体时为“切换到企业版”，未完成入驻时继续沿用原申请文案与动作）；企业版“企业功能选择”中在独立退出区的“退出登录”上一行显示“切换到个人版”。删除顶部身份切换胶囊及全部专用 WXSS，切换时沿用原当前身份持久化、权限校验和重载逻辑，并在执行前关闭设置层，避免申请页返回后遮罩残留。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml/.wxss` 与本任务记录；未修改 `app.json`，不涉及数据库 collection、字段、索引、权限或云函数。待实测：普通用户无企业、个人已有企业、企业切回个人三条路径，以及切换后菜单标题和主页内容同步。风险点：身份切换入口层级变深一次点击，这是本次降低低频功能视觉权重的明确产品取舍。回滚点为恢复顶部胶囊节点/样式并删除两处设置行。

- 2026-07-28：已复核云端环境 `cloud1-8gi8g015cd3ae8de` 的 `merchant_entity_service`，云端修改时间为 `2026-07-28 11:33:16`，实际 `CodeInfo` 已同时包含 `updateProfileBackground`、`profile_background_type`、`profile_background_image_url`、`profile_background_color`。经营主体主页背景保存链现已完成部署，可进入开发者工具/真机验证更换图片、恢复默认与重新进入回显。本批仅做云端只读核验并更新任务记录，未修改业务代码、`app.json`、数据库结构、索引或权限。涉及既有 collection `fc_merchant_entities` 及上述三个背景字段；风险点仅剩真机媒体选择、上传网络和当前操作人授权数据。回滚点为回退云端 `merchant_entity_service` 版本，但会重新失去经营主体背景更新能力，不建议回滚。

- 2026-07-28：排查经营主体主页不能更换背景。真实运行页 `pkg/base/hunter_center` 已具备本人右上角透明热区、选图、云存储上传和 `merchant_entity_service.updateProfileBackground` 保存链；云函数本地代码也已包含操作人权限校验，并写入 `fc_merchant_entities.profile_background_type / profile_background_image_url / profile_background_color`。云端审计确认当前已部署版本不含 `updateProfileBackground` 与背景字段处理，因此前台会返回“不支持的经营主体身份操作”。本批将云函数包版本升至 `1.0.2`，并把 `wx-server-sdk` 从不稳定的 `latest` 收口为项目通用的 `~3.0.1`；连续 COS 部署因当前网络每次超过平台 60 秒上传限制而失败，ZIP 部署因依赖包超过 1.5MB 被平台拒绝，云端版本尚未更新。实际修改 `cloudfunctions/merchant_entity_service/package.json` 与本任务记录；页面、`app.json`、数据库结构均未改。涉及 collection `fc_merchant_entities`，沿用上述三个现有背景字段；无需新增索引或权限，但必须成功部署 `merchant_entity_service` 后功能才真正可用。待实测：云函数部署成功后，经营主体更换图片、恢复默认、重新进入页面回显及无权限操作人拒绝。风险点：当前云端仍是旧版本，不能把本批视为已上线。回滚点：仅需恢复 package 版本和 SDK 版本；不应删除本地背景更新动作。

- 2026-07-28：修复个人 OPC 资料主页未同步企业版顶部模块的两处遗留。第一，删除 `hunter-center-body` 个人版专用 `24rpx` 浅绿占位及渐变，导航与头像/数据区现在无断带连续衔接；个人深绿导航增加与企业版相同的 `4rpx` 同色合成接缝覆盖。第二，个人主页默认背景不再使用旧 `profile_banner_color` 随机/历史色，统一改为翠虬 `#003C24`；恢复默认背景也写回翠虬，个人本人及公开 OPC 资料无自定义图片时均使用翠虬。同步新增个人深色顶部状态：菜单/返回、名称、统计标签与数值使用白色层级，身份切换按钮改为青白 `#D7FFB8` 托底。用户自定义背景图片仍正常读取和展示；本批未删除任何历史图片。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml/.wxss` 与本任务记录；未修改 `app.json`，不涉及数据库 collection、字段、索引、权限或云函数。待真机确认状态栏、胶囊、三横菜单、切换按钮、顶部圆角和不同机型单像素接缝。风险点：历史仅设置纯色但未设置图片的个人主页会被新统一默认翠虬覆盖；当前产品口径是统一默认色，后续如恢复用户自定义纯色，应新增明确 `custom_color` 类型而不是复用旧 banner 色。回滚点为恢复个人 `24rpx` 浅绿占位、旧 banner 色回退和黑色文字层级。

- 2026-07-28：补齐个人 OPC 资料主页排版，使其与昨日已调整的企业版信息界面使用同一阅读顺序。OPC 卡从个人顶部背景色块内部移出，改为放在头像/名称与四项数据之后、“我推荐的宝藏”之前；顶部个人信息色块现在只承担头像、名称和数据，卡片成为独立展示层。OPC 卡同步使用企业卡相同的约 `1.59:1` 比例、约 `24rpx` 屏幕边距及展示区间距，正反面翻转、背面上传/重新上传功能不变。并保留本批前一步的统一默认面规则：每次进入资料主页先显示平台默认正面，点击后查看自定义背面，刚上传完成时立即翻到背面；不会删除历史背面图片。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml/.wxss` 与本任务记录；本批之前已替换的两张正面 SVG 保持不变；未修改 `app.json`，不涉及数据库、collection、字段、索引、权限或云函数。已通过 `node --check`、目标结构唯一性检查和 `git diff --check`。待开发者工具/真机确认个人顶部色块收短后的圆角阴影、OPC 卡与色块/宝藏标题间距、正反面裁切及不同自定义主页背景颜色。风险点：个人自定义背景若颜色很亮，顶部文字对比度属于既有背景系统问题，本批未扩展自动对比色；回滚点为把 OPC 卡节点移回 `.profile-identity-zone` 并恢复 `24rpx` 内缩与旧高度。

- 2026-07-28：已按最终标准替换 Base 真实资料主页的 OPC / PARTNER 默认正面卡。两张卡统一为约 `1.59:1`、翠虬径向深绿满版底、完整置于卡内的现代中粗英文标题（分别为 `OPC / PARTNER`）、右下越界草绿色青蛙脚印；删除旧 OPC 浅色卡、企业三角形、`OPC ALLIANCE / ONE PERSON COMPANY` 等旧装饰。左下信息改为 WXML 动态两行：OPC 显示真实 `FC-ID + MEMBER SINCE YYYY.MM`，企业显示真实 `ENT-ID + MEMBER SINCE YYYY.MM`；加入年月分别沿用个人 `created_at / createdAt / join_date` 与企业 `approvedAt / qualificationApprovedAt / createdAt`。清除个人卡加入时间的 `2026.03 / 2026.04` 假兜底，缺失时显示 `--`。两张卡现有点击翻转、背面上传/重新上传、自定义图片与默认展示面逻辑全部保留。实际修改 `miniprogram/images/base/opc-card-front.svg`、`miniprogram/images/base/partner-card-front.svg`、`miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml/.wxss` 与本任务记录；未修改 `app.json`，未新增或变更数据库 collection、字段、索引、权限或云函数。已通过 `node --check`、两张 SVG XML 解析和 `git diff --check`。待微信开发者工具/真机确认：两张正面标题字体回退效果、OPC 新比例、动态年月、右下脚印裁切、翻转及背面图片裁切。风险点：微信 SVG 字体按终端回退，可能与概念图字体略有差异；历史主体缺少创建时间时会显示 `--`。回滚点为恢复两张旧 SVG、OPC 原高度与两类旧元数据定位；翻转和上传逻辑无需回滚。

- 2026-07-28：身份卡左下信息口径确认：第一行必须显示当前真实身份 ID，OPC 卡使用动态 `FC-ID`，企业 PARTNER 卡使用动态 `ENT-ID`；第二行显示该身份加入平台的真实年月，不只显示年份。推荐英文格式统一为 `MEMBER SINCE YYYY.MM`，例如 `MEMBER SINCE 2026.07`，避免中英文混排并保持微型信息区紧凑。ID 和加入年月均不得烘焙进背景 SVG / 图片，正式实现应由 WXML 动态叠加，并分别读取 OPC 创建时间与企业主体创建时间。当前仅确认产品与设计口径，未修改业务代码、正式卡面、`app.json`、数据库、collection、字段、索引、权限或云函数。下一步实现前需核对现有个人与企业记录的真实创建时间字段及历史数据完整性。风险点：若历史主体缺少可靠创建时间，不得用当前日期伪造，应建立明确兼容口径；回滚点仅为恢复上一版年份示意。

- 2026-07-28：按同一身份卡视觉系统生成 OPC 版预览，仅将顶部英文由 `PARTNER` 替换为 `OPC`；字体、卡面比例、深绿材质底、右下越界脚印和左下信息布局均保持一致，确保个人 OPC 与企业 PARTNER 属于同一品牌系列。当前只是对话内预览，未修改个人 OPC 正式卡面、业务代码或 `app.json`，不涉及数据库、collection、字段、索引、权限或云函数。预览图按用户要求保留原左下示意信息；正式 OPC 卡实现时必须继续显示真实动态 FC-ID，不得把 ENT-ID 烘焙进个人卡资产。下一步等待用户确认后再读取个人 OPC 真实卡面实现文件并替换。风险点是生成图不能直接承担动态身份数据；回滚点仅为放弃本版预览方向。

- 2026-07-28：根据概念稿反馈调整企业身份卡视觉动作：卡面只允许右下青蛙脚印越界，`PARTNER` 不再裁切，完整置于卡内并保留明确顶部、左右安全边距；标题去掉 `A` 内蛙趾切口和偏卡通粗体，改为中粗、略窄、精确字距的现代 neo-grotesk / 瑞士编辑字体方向。其余深绿材质背景、左下 `ENT-000001 / MEMBER SINCE 2026` 与右下越界脚印保持不变。当前仅生成对话内预览图，未修改正式 SVG、业务代码或 `app.json`，不涉及数据库、collection、字段、索引、权限或云函数。下一步等待用户确认标题字形和尺寸后再确定性实现；回滚点仅为放弃本版预览方向。

- 2026-07-28：生成企业身份卡高级化概念稿。卡面继续使用约 `1.59:1` 与翠虬深绿满版底；`PARTNER` 改为顶部轻微裁切的超大窄体字标，并在 `A` 内加入极小蛙趾切口；标题使用大绿 `#58CC02`。右下青蛙脚印放大并越出卡面约两成，使用草绿色 `#18D18E`；左下信息收口为 `ENT-000001 / MEMBER SINCE 2026`，使用青白系微型字与加大字距；背景仅保留极弱明暗材质变化。当前为对话内预览稿，未写入项目资产、业务代码或 `app.json`，不涉及数据库、collection、字段、索引、权限或云函数。下一步需先确认字标切口、脚印裁切和 `MEMBER SINCE` 口径，再以确定性 SVG 实现，并保持 ENT-ID 为 WXML 动态数据。风险点：生成稿中的文字与脚印不能直接作为动态正式卡面；回滚点仅为放弃本版概念方向。

- 2026-07-28：继续收口企业身份卡正面概念稿。删除 `FROG MINI` 和全部中文，仅保留 `PARTNER / ENT-000001 / VALID 04/2029` 与右下青蛙脚印；最新方向将 `PARTNER` 重新放大约两成并上移，让字形顶部轻微越出卡面形成自然裁切，同时保留左右安全边距和卡片下半部留白。卡号和完整四位年份继续使用紧凑小字；概念图外圈白边已移除，实际卡面应由深绿背景铺满资产画布。当前仍为对话内预览稿，未替换项目 `partner-card-front.svg`，未修改业务代码、`app.json`、数据库、collection、字段、索引、权限或云函数。下一步等待用户确认后，以现有青蛙脚印 SVG 和确定性文字坐标实现正式卡面。风险点是图片生成稿不可直接作为需要动态 ENT-ID 的正式资产；正式实现必须让卡号继续由 WXML 动态叠加。回滚点仅为放弃本版概念方向。

- 2026-07-28：完成企业 `PARTNER` 身份卡正面概念稿，暂未替换项目资产。设计方向为：取消三角形，以放大的 `PARTNER` 作为主视觉；左上保留 `FROG MINI`，左下放 `合作伙伴 / ENT-000001 / VALID 04/29`，右下放草绿色青蛙脚印；不引入银行卡芯片、支付网络图形、余额或金融功能。本批只生成对话内预览图并更新任务记录，未修改 `partner-card-front.svg`、业务代码、`app.json`、数据库、collection、字段、索引、权限或云函数。下一步等待用户确认字号、信息位置和脚印大小后，再用项目现有 SVG 脚印确定性重绘正面卡。风险点：概念图中的大绿文字面积较强，真机需确认是否抢过主页内容；回滚点仅为放弃该概念方向。

- 2026-07-28：根据第二次真机对照修正企业身份卡横向尺寸。上一批 `1.59:1` 银行卡比例本身保留，当前不协调来自页面正文 `40rpx` 内边距与卡片自身 `16rpx` 外边距叠加，导致卡片每侧约空 `56rpx`。现将企业卡横向 margin 改为 `-16rpx`，使最终距离屏幕约 `24rpx/边`，并同步修正百分比高度计算，保持约 `1.59:1` 不变。仅修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss` 与本任务记录；不影响个人 OPC 卡、图片裁剪、翻转和上传逻辑，不涉及 `app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认卡片与手机安全边缘、圆角及下方标题的视觉关系。风险点低；回滚点为恢复 `margin: 28rpx 16rpx 0` 与上一版高度计算。

- 2026-07-28：按 PayPal 实体卡参考调整企业 `PARTNER` 身份卡比例。确认原企业卡展示容器、默认正面 SVG 和背面图片裁剪均为 `2:1`，视觉偏横幅；现三处同步改为约 `1.59:1` 的银行卡比例，保持页面横向宽度不变并增加卡片高度。默认 SVG 画布由 `1200×600` 调整为 `1200×755`，内部标志和文字重新纵向定位；企业背面新上传图片同步使用 `159:100`、导出 `1200×755`。个人 OPC 卡保持原状。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.js/.wxss`、`miniprogram/images/base/partner-card-front.svg` 与本任务记录；未修改 WXML、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认新高度、翻转动画、ENT-ID 位置及旧 `2:1` 背面图片的居中裁切。风险点：历史企业背面图仍是 `2:1`，在新容器中使用 `aspectFill` 时左右可能少量裁切；重新上传后会按新比例保存。回滚点为恢复企业卡 `50%` 高度、`2:1` 裁剪和 `1200×600` 默认 SVG。

- 2026-07-28：按真机反馈隐藏资料主页右上角的可见相机按钮。本人主页仍在身份背景区右上角保留 `112rpx × 96rpx` 透明点击热区，点击继续调用原“更换背景图 / 恢复默认背景”动作；访客不生成热区。删除相机图形、黑色圆底及对应 WXSS，不改变上传、保存、设置页入口和个人/企业背景字段。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss` 与本任务记录；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认透明热区不遮挡名称或其他顶部操作。风险点低；回滚点为恢复相机子节点和原可见按钮样式。

- 2026-07-28：用户确认将多邻国式两级绿色纳入 Frog Mini 现行色彩系统。大绿由 `#328630` 调整为 `#58CC02`，负责任务完成、成果反馈、成长阶段和最需要活力的重点视觉；青白由 `#D6EEDD` 调整为 `#D7FFB8`，负责成功反馈托底、选中卡片浅底、轻提示和局部分隔；草绿色 `#18D18E` 保留，继续用于 Logo、输入焦点、进度、认证及小面积清爽功能状态。同一组件不得同时堆叠大绿与草绿色。实际修改 `AGENTS.md` 与本任务记录；本批不批量替换历史页面，不修改业务代码、`app.json`、数据库、collection、字段、索引、权限或云函数。下一步按任务反馈、浅底选中态等页面组小批次迁移并真机验证。风险点是大绿饱和度较高，大面积连续出现会抢夺主行动层级；回滚点为恢复大绿 `#328630`、青白 `#D6EEDD` 的上一版规则。

- 2026-07-28：只读核对多邻国截图中的两级绿色。高饱和主绿约为 `#58CC02`，项目内已有零散使用：`app.json` 的历史 `selectedColor`、`store_settings.wxml` 两处图标及 Task 校验示意 SVG；但它不属于现行 Frog Mini 五级植物绿色卡，且底部自定义导航现行规则要求使用翠虬 `#003C24`，不能据此继续扩散。截图中的浅黄绿色背景约为 `#D7FFB8`，项目未发现同色使用；现行最接近的青白 `#D6EEDD` 更灰、更冷，视觉作用相似但观感不同。本批未修改业务代码、样式、`app.json`、数据库、collection、字段、索引、权限或云函数。下一步如要借鉴，应先做一个页面的小批次真机试色，不直接加入全局色卡。风险点是新增近似亮绿会与草绿色 `#18D18E`、大绿 `#328630` 争夺层级；回滚点仅为删除本条排查记录。

- 2026-07-27：实现主页背景双入口第一版闭环。真实资料主页顶部本人可见相机入口，点击可“更换背景图 / 恢复默认背景”；个人编辑资料新增“主页背景”，企业基础设置新增“主页背景”，两处统一跳回同一主页背景动作，不维护重复上传逻辑。新增独立字段 `profile_background_type / profile_background_image_url / profile_background_color`：个人写入 `fc_user_profiles`，企业通过新增 `merchant_entity_service.updateProfileBackground` 权限校验后写入 `fc_merchant_entities`；字段与 `fc_partner_cards` 企业产品卡背面完全分离。本人和访客主页均读取同一背景字段，顶部导航与身份信息区共同渲染背景图片并加深色蒙层；个人上传图片后状态栏自动切换白色前景，恢复默认则回到主体默认色。实际修改 `cloudfunctions/merchant_entity_service/index.js/package.json`、`miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml/.wxss`、`miniprogram/pkg/base/identity/identity.js/.wxml`、`miniprogram/pkg/base/store_settings/store_settings.js/.wxml` 与本任务记录；未修改 `app.json`。涉及 collection：`fc_user_profiles`、`fc_merchant_entities`；新增兼容字段：`profile_background_type / profile_background_image_url / profile_background_color`；无需索引。`merchant_entity_service` 已部署到环境 `cloud1-8gi8g015cd3ae8de`（云端更新时间 `2026-07-28 00:07:52`）。待实测：个人/企业主页直接更换、两种设置入口、恢复默认、身份切换后分别读取、访客不显示入口、长图裁切与顶部两段视觉衔接。风险点：当前个人端沿用既有 `fc_user_profiles` 客户端写权限，企业端走云函数授权；顶部结构后续仍应进一步物理收口为单一背景容器，以彻底避免复杂图片在 fixed 导航与滚动资料区之间产生裁切差异。回滚点为移除三处入口和背景渲染、删除三个新字段写入及云函数 action；不会影响产品卡图片。

- 2026-07-27：只读盘点“主页右上角快捷换背景 + 设置页换背景”双入口。确认个人资料链 `pkg/base/identity` 已支持 `fc_user_profiles.profile_banner_color / profileBannerColor` 的本地与云端保存，但尚无背景图片字段；企业基础设置 `pkg/base/store_settings` 已有 LOGO 选图、云存储上传和 `persistStorePatch` 保存链，但尚无主页背景字段。企业 `PARTNER` 卡背面图当前由 `merchant_entity_service.updatePartnerCardBack` 独立保存，只属于主推品牌/产品卡，不能复用为顶部主页背景。正式实现应新增独立的主页背景类型、颜色、图片字段，主页快捷入口与设置页必须调用同一服务；个人按 FC-ID 保存，企业按当前 ENT-ID/店铺主体保存，访客只读。当前仅完成代码盘点并记录，未修改业务代码、WXML、WXSS、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。下一步先把状态栏、导航、头像名称和数据收口为统一顶部背景模块，再接双入口与上传保存，避免图片裁切断层。风险点：若直接复用产品卡背面字段会导致主页背景和主推内容互相覆盖；回滚点仅为删除本条排查记录。

- 2026-07-27：按企业主页连续两次真机反馈修正企业 Logo 过度贴边。首轮将企业头像/名称整组由距模块边缘 `4rpx` 收进至 `24rpx`，真机仍显贴边；现最终调整为左右各 `48rpx`，使企业 Logo 接近上方三横菜单的左安全线。Logo 尺寸、名称字号、数据区和个人版均未修改。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss` 并更新本任务记录；未修改 WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认长企业名称的剩余宽度。风险点低；回滚点为恢复企业标题行较小的水平定位。

- 2026-07-27：继续消除企业主页深绿导航与深绿信息区之间残留的单像素细线。确认上一批 `24rpx` 浅绿留白已移除，当前细线来自 fixed 自定义导航与原生 `scroll-view` 两个渲染层的合成接缝；企业导航新增向下覆盖 `2rpx`、总高 `4rpx` 的同色翠虬伪元素，只遮住接缝，不改变导航和正文的实际高度、点击区域或滚动位置。个人版不应用该覆盖。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss` 并更新本任务记录；未修改 WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认不同像素密度设备不再出现横线。风险点低；回滚点为删除 `.profile-custom-nav--partner::after`。

- 2026-07-27：去除企业主页同属顶部信息的导航区与身份数据区之间浅绿断带。断层来源是共用正文容器固定的 `24rpx` 顶部留白和浅绿渐变；现为企业版增加 `hunter-center-body--partner` 修饰类，仅在企业身份下取消该顶部留白与渐变，使翠虬导航和翠虬企业信息区连续衔接。个人版继续保留原 `24rpx` 空间和浅绿结构。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss` 并更新本任务记录；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认不同刘海屏和微信胶囊高度下顶部仍无缝衔接。风险点低；回滚点为移除企业正文修饰类及其两条覆盖样式。

- 2026-07-27：参考同色系紫色界面的“深底 + 浅色按钮 + 同系列文字”关系，调整企业主页顶部“切换到个人版”。企业深绿导航仍使用翠虬 `#003C24`，切换按钮由半透明白色改为青白 `#D6EEDD` 实底、祖母绿 `#00755A` 文字，并增加克制的深绿柔影；不再使用脱离绿色系列的橙色或纯白方案。仅企业版样式变化，个人版、按钮事件、身份切换逻辑和其他顶部元素不变。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss` 并更新本任务记录；未修改 WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认青白按钮在深绿顶部的亮度和祖母绿文字辨识度。风险点低；回滚点为恢复半透明白色按钮与白字。

- 2026-07-27：修正企业主页深绿试版顶部仍残留浅绿导航带的问题。企业版自定义导航和状态栏区域现与身份信息区统一使用翠虬 `#003C24`，三横菜单与访客返回箭头改为白色，“切换到个人版”调整为半透明白色描边与白字；系统状态栏前景通过 `wx.setNavigationBarColor` 动态切换为白色，个人版继续恢复黑色状态栏与原浅绿导航。企业数据区、主推卡和商品区沿用上一批结构。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss/.js` 并更新本任务记录；未修改 `app.json`、数据库、collection、字段、索引、权限或云函数。JS 已执行 `node --check`。待真机确认微信右上角原生胶囊与深绿背景的边界、状态栏图标切换，以及企业/个人身份来回切换后的颜色恢复。风险点：原生胶囊外观由微信控制，仍会保持系统白色胶囊；回滚点为移除导航企业修饰类和 `syncTopNavigationTheme` 调用，恢复固定浅绿顶部。

- 2026-07-27：按用户要求先试换企业主页顶部信息区底色。仅企业版 `.profile-identity-zone--partner` 由浅绿改为最深品牌绿翠虬 `#003C24`，企业名称与四项数据数字同步改为白色，数据标签使用 `rgba(255,255,255,0.62)`，纵向分隔线使用低透明白色，保证深底可读且不抢主信息。顶部导航、独立主推品牌/产品卡、“我推荐的宝藏”、底部导航和个人版均未修改。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss` 并更新本任务记录；未修改 WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认深绿信息区与可能同为绿色的主推图片是否过重，以及白色名称和数据在不同屏幕亮度下的层级。风险点：企业主推图若长期为深绿色，连续两段深色可能显重；回滚点为恢复企业信息区浅绿背景和原深色文字、分隔线。

- 2026-07-27：按企业主页真机反馈移除企业名称右侧重复表达身份的“企业已认证”绿色盾牌。企业主体已经由当前在线合作伙伴身份和整页内容明确表达，批准态不再额外占用名称行；审核中、未通过等非批准状态的必要文字提示继续保留。同步清理仅供该盾牌使用的 WXSS 和确认无其他引用后的 `enterprise-verified.svg`。个人版未修改。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss`，删除 `miniprogram/images/profile-badges/enterprise-verified.svg`，并更新本任务记录；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认长企业名称获得更多可用宽度。风险点低；回滚点为恢复批准态盾牌节点、两段样式和 SVG 文件。

- 2026-07-27：按用户确认的企业主页阅读顺序，仅调整真实运行页 `pkg/base/hunter_center` 的企业版布局。企业 `PARTNER` 身份卡 / 自定义背面品牌产品图从浅绿身份信息区移出，改为放在企业头像名称与四项数据之后、“我推荐的宝藏”之前，形成“企业身份 → 数据 → 主推品牌/产品图 → 推荐商品”的连续内容关系；企业卡翻面、背面上传和重新上传事件保持原实现。个人版 OPC 卡仍保留在个人信息区原位置，结构、尺寸和交互均未修改。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss`；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认企业信息区收短后的留白、主推卡与推荐标题间距，以及正反面图片裁切。风险点低；回滚点为将企业卡节点移回 `.profile-identity-zone` 内、恢复无 `--showcase` 修饰类的原位置。

- 2026-07-27：读取用户指定参考页“企业功能选择”的真实运行样式后，将飞碟“更多”抽屉由目测值改为同源精确值：每行 `108rpx`、图标 `46rpx`、图文间距 `30rpx`、文字 `32rpx / 1.2 / 500`。参考来源为 `miniprogram/pkg/base/hunter_center/hunter_center.wxss` 的 `.profile-settings-row / __icon / __text`，因此不再沿用上一试版 `112 / 42 / 24 / 30 / 400` 的估算值。翠虬单色图标、瑾瑜文字、青白按压反馈、文案、路由和交互不变。实际修改 `miniprogram/shared/components/more-drawer/index.wxss` 与本任务记录；未修改参考页、SVG、WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认同源尺寸在无箭头的四行抽屉中是否仍保持舒适。风险点低；回滚点为恢复上一试版估算值。

- 2026-07-27：参考用户确认“舒服”的企业功能列表比例，再次收轻飞碟“更多”抽屉。四枚图标由上一试版 `52rpx` 收至 `42rpx`，文字由 `32rpx / 500` 调整为 `30rpx / 400`，图文间距由 `26rpx` 收至 `24rpx`，每行高度由 `126rpx` 收至 `112rpx`；仍保留充足点击面积。翠虬图标、瑾瑜文字、青白按压反馈、文案、路由和交互均不变。实际修改 `miniprogram/shared/components/more-drawer/index.wxss` 与本任务记录；未修改 SVG、WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认普通字重是否受系统字体影响过轻，以及复杂合作伙伴图标在 `42rpx` 下是否仍可辨。风险点低；回滚点为恢复上一试版 `52rpx / 32rpx / 500 / 126rpx`。

- 2026-07-27：根据真机反馈降低飞碟“更多”抽屉的视觉重量。四枚图标统一由 `64rpx` 缩至 `52rpx`，图文间距由 `30rpx` 收至 `26rpx`；栏目文字由 `34rpx / 700` 调整为 `32rpx / 500`，取消粗体感。每行 `126rpx` 点击高度、翠虬图标、瑾瑜文字、青白按压反馈、文案、路由和交互均保持不变。实际修改 `miniprogram/shared/components/more-drawer/index.wxss` 与本任务记录；未修改 SVG、WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认四枚图标因原始轮廓不同产生的视觉大小差异，以及中等字重在不同安卓字体上的显示。风险点低；回滚点为恢复 `64rpx / 30rpx / 34rpx / 700`。

- 2026-07-27：先统一飞碟“更多”抽屉的颜色系统，造型后续再逐个筛选。四枚现有 SVG 保留原始文件，但在抽屉组件显示层统一先压成单色并映射为翠虬 `#003C24`，因此原蓝、亮绿、粉、黄、紫等内置颜色不再显示，后续替换新 SVG 也会自动遵守同一颜色；栏目文字继续使用瑾瑜 `#1E2732`，按压浅底由临时近白 `#F8FBF7` 改为正式青白 `#D6EEDD`。同步更新 `AGENTS.md`，明确飞碟抽屉属于统一外星探索视觉系统。实际修改 `miniprogram/shared/components/more-drawer/index.wxss`、`AGENTS.md` 与本任务记录；未修改抽屉文案、事件、路由、JS、SVG 原文件、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认滤镜后的翠虬与底部飞碟颜色是否一致，以及复杂合作伙伴图标单色后是否糊成色块。风险点：CSS 滤镜为显示映射，颜色在不同渲染内核上可能有极小偏差；最终图标定稿后可再把 SVG 源文件填色直接固化为 `#003C24`。回滚点为删除图标滤镜并恢复旧按压底色。

- 2026-07-27：继续修复底部莲花 / 跃蛙与第五项反复切换后抽屉弹出即关闭。问题扩展到两个业务页后确认根因不是 Radar 专属，而是 `setTabState()` 将“页面选中态 / 主题同步”与“抽屉关闭”错误耦合：目标 TabBar 实例补同步 selected 或 theme 时，会覆盖用户刚打开的抽屉。现彻底解耦两套状态：`setTabState()` 只同步 selected、theme 并释放导航锁，不再写入 `drawerOpen` 或清除遮罩手势保护。抽屉只允许由第五项再次点击、遮罩点击、抽屉选项导航和普通 Tab 导航显式关闭。实际修改 `miniprogram/custom-tab-bar/index.js` 与本任务记录；已执行 `node --check` 和差异检查。未修改五个业务页面、图标素材、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机连续复测“莲花↔飞碟”“跃蛙↔飞碟”以及五项随机快速点击。风险点：若小程序从后台恢复时此前抽屉仍打开，它会保持原状态；这符合抽屉状态归自身控制原则，如产品要求后台恢复强制关闭，应在应用隐藏 / 显示生命周期单独处理，不能塞回 `setTabState()`。回滚点为恢复 `setTabState` 对抽屉的联动关闭。

- 2026-07-27：根据真机截图仅校准主核心底部导航图标视觉尺寸，不更换素材、不改颜色、文字、路由或布局。统一基础尺寸仍为 `58rpx`；“找活动”莲花调整为 `63rpx`（约放大 8%）以补偿内部镂空造成的偏轻；“找合作”眼睛调整为 `55rpx`（约缩小 5%）以降低实心面积过强；“做任务”跃蛙调整为 `65rpx`（约放大 12%）以改善灰色状态下轮廓偏小。叶子和飞碟保持 `58rpx`。实际修改 `miniprogram/custom-tab-bar/index.wxss` 与本任务记录；未修改 SVG、WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认五项视觉重量、跃蛙是否靠近文字以及选中态额外 `scale(1.06)` 后是否过大。风险点：跃蛙选中后理论外框接近 `69rpx`，略超过 `68rpx` 图标容器但允许可见溢出；如与文字过近，优先降至 `63rpx`，不整体缩小所有图标。回滚点为删除三组 `.tab-icon--tone-*` 尺寸覆盖。

- 2026-07-27：按用户提供的跃蛙侧身 SVG 将底部“做任务”由草丛替换为跃蛙，强化任务的行动、探险与 Frog Mini 品牌语义；分别生成灰色 `#7B8490` 未选中版与翠虬 `#003C24` 选中版，保留 `task-idle.svg / task-active.svg` 路径，不修改 TabBar 配置、WXML 或 JS。同步更新 `AGENTS.md` 的五项图形语义为“叶子 / 莲花 / 眼睛 / 跃蛙 / 飞碟”。实际替换 `miniprogram/images/tabbar/task-idle.svg`、`task-active.svg`，并更新规则与本任务记录；两份 SVG 已通过 XML 解析。未修改 `app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认跃蛙横向轮廓在 `58rpx` 下是否清晰，以及与飞碟图标的视觉重量是否平衡。风险点：该图形细腿与腹部留白较多，小尺寸可能略轻；回滚点为恢复上一版简洁草丛 SVG。

- 2026-07-27：用用户随后提供的简洁 `24×24` 草丛 SVG 覆盖底部“做任务”上一版复杂 `512×512` 草丛。新版减少高叶片和底部分支，分别生成灰色 `#7B8490` 未选中版与翠虬 `#003C24` 选中版，更适合 `58rpx` 导航图标。实际替换 `miniprogram/images/tabbar/task-idle.svg`、`task-active.svg` 并更新本任务记录；两份 SVG 已通过 XML 解析。未修改 TabBar 配置、WXML、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认其横向草丛轮廓是否需要略微放大。风险点是任务语义仍需结合文字理解；回滚点为恢复上一版复杂草丛或更早的蛙印。

- 2026-07-27：按用户提供的雨林叶片 SVG 精确替换底部“找商品”临时叶子图标，分别生成灰色 `#7B8490` 未选中版与翠虬 `#003C24` 选中版；保留原 `treasure-idle.svg / treasure-active.svg` 路径，不修改 TabBar 配置、WXML 或 JS。莲花、眼睛、蛙印与飞碟均未动。实际替换 `miniprogram/images/tabbar/treasure-idle.svg`、`treasure-active.svg` 并更新本任务记录；两份 SVG 已通过 XML 解析。未修改 `app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认叶脉镂空在 `58rpx` 下是否清晰，以及叶片斜向轮廓与其他图标的视觉重量。风险点：路径细节较多，低分辨率设备可能合并部分叶脉；回滚点为恢复上一版临时简化叶子 SVG。

- 2026-07-27：按用户提供的莲花 SVG 精确替换底部“找活动”临时花朵图标，分别生成灰色 `#7B8490` 未选中版与翠虬 `#003C24` 选中版；保留原 `radar-idle.svg / radar-active.svg` 路径，因此无需修改 TabBar 配置、WXML 或 JS。眼睛、飞碟、叶子与蛙印均未改动。实际替换 `miniprogram/images/tabbar/radar-idle.svg`、`radar-active.svg` 并更新本任务记录；两份 SVG 已通过 XML 解析。未修改 `app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认莲花在 `58rpx` 下的线条留白与其他实心图标重量是否协调；风险点是该图形内部镂空较多，小屏可能比眼睛和飞碟略轻；回滚点为恢复上一版临时多瓣花 SVG。

- 2026-07-27：将主核心底部导航图形收口为 Frog Mini 雨林世界观。保留用户确认无需改动的“找合作＝眼睛”“更多＝飞碟”；原“找商品＝爪印”替换为叶子，表达雨林中的发现与宝藏；原“找活动＝太阳”替换为花，表达聚集、发生与绽放；原“做任务＝清单”替换为品牌蛙印，表达一步一步完成行动。三组均同步生成灰色 `#7B8490` 未选中版与翠虬 `#003C24` 选中版，路径、文件名和 Tab 路由不变。同步更新 `AGENTS.md` 固定五项图形语义。实际替换 `miniprogram/images/tabbar/treasure-idle.svg`、`treasure-active.svg`、`radar-idle.svg`、`radar-active.svg`、`task-idle.svg`、`task-active.svg`，并更新规则与本任务记录；未修改 WXML、WXSS、JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认叶子、花、蛙印在 `58rpx` 下的辨识度与视觉重量，尤其蛙印细分支是否糊连。风险点：花的多瓣实心轮廓可能在小尺寸下略重，蛙印路径细节较多；回滚点为恢复原爪印、太阳与清单六份 SVG。

- 2026-07-27：根据用户进一步确认“只有太阳 Radar 切换后出现抽屉弹出即缩回”，收窄根因并修正。上一批 `setTabState()` 无条件写入 `drawerOpen: false`，Radar 页发生重复 Tab 状态同步时会把用户刚打开的第五项抽屉关闭；现改为只有 `selected`、`theme` 确实变化或仍存在导航锁时，才清理导航锁并关闭旧抽屉。相同选中项与相同主题的重复同步不再产生 `setData`，因此不会干扰已经打开的抽屉；80ms 同手势遮罩保护继续保留。实际修改 `miniprogram/custom-tab-bar/index.js` 与本任务记录；已执行 `node --check` 和差异检查。未修改 Radar 业务数据、五个路由、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机重点复测切至太阳页后立即 / 多次点击第五项，以及 Radar 数据刷新期间保持抽屉打开。风险点低；回滚点为恢复 `setTabState` 无条件重置交互状态的实现。

- 2026-07-27：修复 Radar“太阳”Tab 多次点击后再点第五项时抽屉弹出即缩回。根因是上一批完全取消遮罩关闭保护后，第五项打开抽屉所创建的新遮罩可能接收到同一次触摸尾部并立即触发 `closeMoreDrawer`。本批只为遮罩关闭增加 `80ms` 同手势回流保护：该保护仅忽略抽屉刚打开瞬间由新遮罩收到的关闭事件；再次点击第五项仍可立即关闭，80ms 后点击遮罩也可正常关闭，不恢复旧 260ms / 280ms 的抽屉开关锁。页面同步和第五项直接关闭时同步清空保护时间。实际修改 `miniprogram/custom-tab-bar/index.js` 与本任务记录；已执行 `node --check` 和差异检查。未修改业务模块、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机重点复测太阳 Tab 连点后打开第五项、立即再次点第五项关闭、以及打开后点遮罩关闭。风险点低；如个别低帧率机型同手势回流超过 80ms，应优先改为触摸序列标识而不是继续扩大时间窗；回滚点为删除 `DRAWER_MASK_GESTURE_GUARD` 与 `drawerMaskCloseReadyAt` 判断。

- 2026-07-27：修复主核心自定义底部导航连续切换与第五项抽屉反复点击失效。`miniprogram/custom-tab-bar/index.js` 的普通 Tab 重复点击判断改为只依据当前真实 route，不再依赖可能滞后的 `selected`；导航前乐观同步选中项，失败时恢复旧选中项。删除第五项抽屉原 260ms 遮罩关闭拒绝与 280ms 再次打开锁，抽屉改为幂等即时开关。新增统一导航锁：导航 success / fail 立即释放，另设 1500ms 安全超时；目标页调用 `setTabState` 时强制关闭旧抽屉并清除残留导航锁，组件销毁时清理计时器。第五项仍保持“点击弹出抽屉”，抽屉内“更多内容”仍切换至 Base，五个路由与业务模块均未改变。实际修改 `miniprogram/custom-tab-bar/index.js` 与本任务记录；已执行 `node --check` 和差异检查。未修改 `app.json`，未涉及数据库、collection、字段、索引、权限或云函数。待真机重点连续测试 1→2→3→4→5、5 连续开关、抽屉打开后直接点 1–4、导航中快速连点及导航失败恢复。风险点：1500ms 超时只负责防止永久锁死，不代表导航超时失败；回滚点为恢复旧 selected 判断、抽屉时间锁和 success 后 220ms 延迟释放。

- 2026-07-27：只读排查主核心自定义底部导航连续切换失效。真实问题集中在 `miniprogram/custom-tab-bar/index.js` 与第五项 `more-drawer` 状态协作：① 普通 Tab 的重复点击判断使用 `currentIsTabPage && index === this.data.selected`，依赖可能滞后的组件选中态，而不是直接以当前真实 route 判断；目标页 `onShow` 若取得 TabBar 实例稍晚，可能把本应切换的点击误判为当前项并直接 `return`。② 第五项打开抽屉后设置 `moreDrawerTransitionLocked` 280ms，快速关闭后再次点击仍会被锁直接吞掉；遮罩关闭函数还会拒绝抽屉打开后 260ms 内的关闭请求，形成明确的无响应窗口。③ `isSwitching` 只依赖导航 success / fail 回调释放，success 后还额外延迟 220ms；没有页面显示时强制复位或独立超时兜底，一旦连续导航、组件切换或回调时序异常，旧实例可能持续拒绝点击。抽屉遮罩没有覆盖底栏本身，不是主要阻断原因；五个路由和 `app.json` 注册正确。本批未修改业务代码、数据库、collection、字段、索引、权限、云函数或 `app.json`。建议下一批集中修复：用真实 route 判断同页；`setTabState` 在目标页显示时同步清掉旧导航锁与抽屉态；取消 260/280ms 吞点击窗口，改为幂等开关；给导航锁增加可清理的安全超时，并在组件销毁时清理全部计时器。风险点：修复时必须保留第五项“弹抽屉而非直接切到 Base”的产品行为；回滚点为恢复当前 `custom-tab-bar/index.js`。

- 2026-07-27：按最新品牌锚点规则统一主核心底部导航选中态。真实自定义 TabBar 的五枚 active SVG 由旧亮绿 `#00B86B` 全部改为翠虬 `#003C24`，light / dark / radar 三类主题下的选中文字也统一为翠虬；未选中灰色图标与文字、图标形状、按压反馈、更多抽屉和五个路由均保持不变。同步更新 `AGENTS.md`：底部主导航不再使用草绿色，草绿色仅保留给页内小状态、进度与认证。实际修改 `miniprogram/custom-tab-bar/index.wxss`、五枚 `miniprogram/images/tabbar/*-active.svg`、`AGENTS.md` 和本任务记录；未修改 JS 或 `app.json`，未涉及数据库、collection、字段、索引、权限或云函数。待微信开发者工具 / 真机确认翠虬图标在白底以及 dark 主题下的清晰度；风险点：dark 主题为近黑底，翠虬对比度可能不足，如真实仍使用该主题应为其单独提供浅色反白方案；回滚点为恢复五枚 active SVG 与三类主题文字的旧亮绿色。

- 2026-07-27：按新植物绿色彩规则调整真实登录页 `miniprogram/pkg/base/register/register`。个人与企业登录态的“忘记密码？”以及《社区规则》链接由非异常红色 `#E95A4F` 改为祖母绿 `#00755A`，协议勾选态由旧孔雀绿 `#1FAD83` 改为草绿色 `#18D18E`；正式口径由《社群规则》统一为《社区规则》，四处未勾选校验提示同步改为“请先同意社区规则”。翠虬大主按钮、登录校验、跳转和提交逻辑均未改变。实际修改 `miniprogram/pkg/base/register/register.wxml/.wxss/.js`；JS 已执行 `node --check`。未涉及数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认祖母绿链接在白底上的辨识度及草绿色勾选态亮度。风险点低；回滚点为恢复两处红色链接、旧勾选色和旧“社群规则”文案。

- 2026-07-27：补充 Frog Mini 大主按钮统一规则。参考深色系 App 以最深品牌色稳定承接主行动的做法，页面底部通栏主按钮、表单提交大按钮、注册 / 登录 / 验证大按钮及其他唯一主行动大按钮，统一使用翠虬 `#003C24` 实底、白字；祖母绿 `#00755A` 下调为身份入口、中号功能按钮与次一级确认；大绿 `#328630` 继续用于最需要色彩的大型视觉区域，不作为默认通栏按钮色。禁用态继续使用中性灰，危险 / 删除 / 拒绝等不可逆行动继续使用辅助红色。本批只修改 `AGENTS.md` 和本任务记录，未修改任何业务页面、数据库、collection、字段、索引、权限、云函数或 `app.json`。待后续按页面组逐批迁移并真机验证；风险点是历史页面仍保留旧按钮色，迁移完成前会暂时存在新旧视觉差异；回滚点为恢复上一版“翠虬或祖母绿均可承接大主按钮”的规则。

- 2026-07-27：正式更新 Frog Mini 植物绿色彩系统规则。新核心色阶确定为：翠虬 `#003C24` 负责最深品牌锚点；大绿 `#328630` 负责最需要色彩存在感的重点卡片、主视觉和成长成果；祖母绿 `#00755A` 负责主按钮、身份入口与稳定交互；草绿色 `#18D18E` 负责 Logo、顶部 / 底部选中图标、输入焦点、进度和认证等小面积鲜亮强调；青白 `#D6EEDD` 只负责浅提示、空状态、模块分隔和柔和背景。原碧山 `#779649`、翠微 `#00B86B`、春辰 `#58B878`、欧碧 `#EAF8E2` 退出新增页面核心色阶，历史页面暂不全局替换，后续按启动页、主 Tab、白底管理页等页面组逐批真机迁移。同步更新 `AGENTS.md` 内表单焦点、场景映射、按钮和底部导航规则。本批只修改规则文档，未修改业务页面、数据库、collection、字段、索引、权限、云函数或 `app.json`。待实测事项：优先比较启动页 Logo、底部选中图标及重点大色块的真机层级；风险点：草绿色大面积使用可能显荧光，大绿与祖母绿同屏堆叠可能造成层级混乱；回滚点为恢复上一版五级色卡规则。

- 2026-07-27：修正启动页底部脚注中间竖线左右视觉间距不一致。原分隔符使用字体字符 `▏`，字符自身字面框留白不对称；现改为独立 `2rpx × 24rpx` 的 `view` 竖线，两侧严格使用相同 `16rpx` margin，并保留原低对比透明度。实际修改 `miniprogram/pkg/base/register/register.wxml/.wxss`；未修改 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认竖线垂直居中和两侧视觉间距。风险点低；回滚点为恢复字符分隔符。

- 2026-07-27：统一启动页“已有账号 / 注册账号”两处点击触感。原两处虽均有震动，但“已有账号”走公共方法、“注册账号”单独写 `medium`；现统一调用 `vibrateAction()`，触感调整为更克制的 `light`，不支持类型参数时继续 fallback 到 `wx.vibrateShort()`。两处继续保留既有按压透明度反馈和 `0.15` 音量轻声蛙鸣，业务切换逻辑不变。实际修改 `miniprogram/pkg/base/register/register.js`，已执行 `node --check`。未涉及数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认不同机型触感强度。风险点低；回滚点为恢复 `medium` 和注册入口独立震动调用。

- 2026-07-27：下调启动页“已有账号 / 注册账号”点击青蛙叫音量，由 `0.55` 最终调整为轻量反馈 `0.15`；启动音乐音量、震动、播放时机、注册与登录逻辑均不变。实际修改 `miniprogram/pkg/base/register/register.js`，已执行 `node --check`。未涉及数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认安静环境和外放环境下呈现轻轻一声蛙鸣且仍可辨识。风险点低；回滚点为恢复 `0.55`。

- 2026-07-27：修正启动页底部品牌脚注层级与正式口径。左侧“为我们的信念一跃”由高亮白调整为与右侧相同的 `rgba(255,255,255,0.68)` 和 `500` 字重，避免左右颜色跳跃；右侧文案由误写的 `OPC轻创业社群` 纠正为正式口径 `OPC轻创业社区`。中间低对比分隔线保持不变。实际修改 `miniprogram/pkg/base/register/register.wxml/.wxss`；未修改 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认左右两段视觉重量一致。风险点低；回滚点为恢复左侧高亮与旧文案，但旧“社群”口径不建议恢复。

- 2026-07-27：彻底移除底部五模块首次进入的新手炫技提示通道，并把原提示音复用到启动页入口。删除自定义 TabBar 的全屏遮罩、黄色气泡、关闭按钮、手指动画、目标热区及全部 WXSS；删除 `MODULE_ENTRY_GUIDES`、`fc_module_entry_guide_seen_v2_*` Storage 判断、提示步骤状态、强制展示、音频上下文和专用导航函数。同步清理 Bubble 壳页为隐藏该提示而保留的兼容调用。确认全项目业务代码无引用后，物理删除 `miniprogram/images/guide/guide-hand-tap.png`。原 `npc-dialogue-blip.mp3` 作为青蛙叫保留，并接入启动页“已有账号”和“注册账号”点击：与现有震动同时异步播放，音量 `0.55`，不等待播放结束、不改变原页面切换和注册 / 登录逻辑，页面卸载时销毁音频上下文。实际修改 `miniprogram/custom-tab-bar/index.js/.wxml/.wxss`、`miniprogram/pages/bubble/bubble.js`、`miniprogram/pkg/base/register/register.js`，删除手指 PNG；三个 JS 均通过 `node --check`。未涉及数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认首次进入五个 Tab 不再出现任何遮罩提示，以及两个启动入口点击时青蛙叫音量、静音开关和连续点击表现。风险点：旧设备 Storage 中可能残留 `fc_module_entry_guide_seen_v2_*` 键，但代码已完全不再读取，对运行无影响；点击后快速切换页面时短音效可能被系统截断。回滚点为恢复 TabBar 提示代码、Bubble 兼容调用和手指图片，并移除启动页入口音频方法。

- 2026-07-27：只读排查启动页注册 / 登录点击青蛙叫反馈。方案合理：应在点击“已有账号”或“注册账号”时异步播放一次短促音效，同时保留现有震动并立即执行原页面状态切换，不等待音频结束。当前项目 `miniprogram/audio/` 仅发现 `npc-dialogue-blip.mp3` 与 `opc-startup-logo.mp3`，没有文件名可明确识别为青蛙叫；前者已用于底部模块新手引导，后者用于启动音乐。本批未修改业务代码、音频资产、数据库、collection、字段、索引、权限、云函数或 `app.json`。下一步需用户确认青蛙叫对应现有哪份音频，或提供目标音频文件，再接入 `register.js` 并在 `onUnload` 销毁音频上下文。风险点：若直接复用启动音乐或较长音频，会与启动音重叠或在页面切换时被截断；回滚点仅为删除本条排查记录。

- 2026-07-27：调整启动页登录操作区顺序与文案。“我已有账号”精简为“已有账号”，从注册按钮下方移动到注册按钮上方，并改用与蛙印一致的翠微 `#00B86B` 小号纯文字入口；与白色“注册账号”主按钮间距设为 `28rpx`，不增加边框或底色，注册按钮继续保持唯一主行动。原 `tapExistingAccountEntry` 和 `goCreateIdentityFromIntro` 事件、延迟出现动画及底部定位均不变。实际修改 `miniprogram/pkg/base/register/register.wxml/.wxss`；未修改 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认翠微文字在翠虬背景上的辨识度、点击热区和与主按钮的视觉主次。风险点：纯文字入口的实际点击区域高度仅由行高承接，如真机操作不易点击，应后续增加透明内边距而非视觉底色。回滚点为恢复原文案与按钮下方顺序。

- 2026-07-27：进一步精简启动页品牌层级。中央 Logo 下方删除 `OPC轻创业社区`，中央现仅保留蛙印与 `Frog Mini`；底部由单独口号改为同一行“为我们的信念一跃 ▏ OPC轻创业社群”，并拆分为口号、低对比分隔线、产品定位三段，使用不同白色透明度形成主次。底部字号由 `30rpx` 收至 `24rpx`，字间距由 `8rpx` 收至 `2rpx`，避免长文案在小屏拥挤。实际修改 `miniprogram/pkg/base/register/register.wxml/.wxss`；未修改 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认小屏单行宽度、分隔线垂直位置和底部安全区。风险点：本批按用户最新文案将产品定位由“社区”改为“社群”，如后续品牌统一口径仍为“社区”需再收口。回滚点为恢复中央副标题及底部单独口号。

- 2026-07-27：完成启动页中央品牌与登录停留态第一版。新增翠微色蛙印 SVG `miniprogram/images/brand/frog-footprint.svg`，真实入口页中央由会淡出的“大字口号”替换为竖向常驻的“蛙印 / Frog Mini / OPC轻创业社区”；Logo 以轻量上浮缩放进入并在音乐结束后保持显示。注册账号与“我已有账号”不再停留在屏幕中部，改为固定在底部口号“为我们的信念一跃”上方，并继续按原 `2700ms` 节奏延迟出现；注册、已有账号、音乐播放和跳转函数均未改动。同步删除旧中央口号淡出动画和未使用的底部脚注入场关键帧。实际修改 `miniprogram/pkg/base/register/register.wxml/.wxss`，新增 `miniprogram/images/brand/frog-footprint.svg`；SVG 已通过 XML 解析，相关文件通过 `git diff --check`。未修改 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待微信开发者工具 / 真机确认刘海屏与小屏下 Logo、按钮、底部口号的间距，以及音乐结束与按钮出现时机。风险点：当前蛙印沿用原始复杂轮廓，小尺寸真机可能仍略像皇冠；极矮屏幕可能需要通过媒体查询进一步压缩 Logo 和按钮间距。回滚点为恢复旧中央口号 WXML / 淡出动画、原按钮居中定位并删除新增 SVG。

- 2026-07-27：生成启动页中央品牌标志第一张预览概念稿，方向为翠虬深绿背景、翠微亮绿“蛙印 + Frog Mini”横向主标、下方白色小字“OPC轻创业社区”；本批仅用于判断标志结构和字形方向，生成图保留在 Codex 预览目录，尚未作为项目资产写入，也未修改启动页 WXML / WXSS / JS。未涉及数据库、collection、字段、索引、权限、云函数或 `app.json`。下一步待用户确认蛙印轮廓、文字字形、颜色与间距后，再用项目原生 SVG / WXML / WXSS 落地，避免直接使用位图文字。风险点：生成稿的蛙印仍略有皇冠感，且生成图存在轻微质感效果，不代表最终应使用渐变或阴影。回滚点仅为删除本条预览记录。

- 2026-07-27：启动页品牌结构调整第一小步，仅将真实运行入口页 `miniprogram/pkg/base/register/register.wxml` 最底部小字由“OPC轻创业社区”替换为“为我们的信念一跃”；中央现有大文案、注册 / 已有账号入口、动画、样式和业务逻辑暂不调整，等待下一批设计“蛙印 + Frog Mini / OPC轻创业社区”中央主标志。实际修改 `register.wxml`；未修改 JS、WXSS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待微信开发者工具确认底部口号显示完整。风险点：下一批中央主标志完成前，页面会暂时同时出现中央和底部两处相同口号；这是分步施工的短暂状态。回滚点为将底部小字恢复为“OPC轻创业社区”。

- 2026-07-26：统一主核心壳层底部导航选中态。真实自定义 TabBar 此前为 Treasure 紫、Radar 红、Bubble 粉、Task 橙、Base 蓝，并通过 WXSS 再次按模块染色；本批删除模块专属选中滤镜与文字色，五枚 active SVG 统一使用更鲜明的翠微 `#00B86B`，五项选中文字统一使用稳重的翠虬 `#003C24`，形成“亮图标 + 深文字”的同系层级。未选中灰色状态、图标形状、Tab 路由、抽屉和点击逻辑均保持不变。实际修改 `miniprogram/custom-tab-bar/index.wxss`、`miniprogram/images/tabbar/treasure-active.svg`、`radar-active.svg`、`bubble-active.svg`、`task-active.svg`、`base-active.svg`；五个 SVG 均通过 XML 解析，相关文件通过 `git diff --check`。未修改 JS 或 `app.json`，未涉及数据库、collection、字段、索引、权限或云函数。待微信开发者工具 / 真机检查五个 Tab 在 light / dark / radar 主题下的绿色情况及更多抽屉打开状态。风险点：翠微在部分高亮屏幕上可能偏亮，如实测刺眼应优先在现有色卡内比较春辰 `#58B878`，不恢复模块多色或临时引入新绿。回滚点为恢复五枚 active SVG 原色及 `index.wxss` 的 tone 专属色块。

- 2026-07-26：按用户确认方向收口 Base 资料主页顶部比例与层级。企业头像由 `150rpx` 缩至 `112rpx`，名称与认证状态改为同一水平信息行；企业身份卡去掉内部 `24rpx` 缩进，按素材原始 `2:1` 比例等比铺满内容区，并为卡片、正反面和背面图片统一增加约 `24rpx` 圆角。页面层级反转为顶部浅绿身份区承担底部 `32rpx` 圆角及向下柔和阴影，下方“我推荐的宝藏”取消自身顶部大圆角，恢复平整白色内容区。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss`；未修改 WXML / JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。已完成目标样式唯一性检查和 `git diff --check`。待微信开发者工具 / 真机确认企业长名称省略、认证徽章同行、身份卡正反面翻转圆角、个人版顶部阴影与宝藏区衔接。风险点：顶部立体层同时作用于个人版和企业版，需确认个人版原有舒适比例未被阴影层级破坏；背面用户图片仍使用 `aspectFill`，极端比例图片可能被裁切。回滚点为恢复本批 `hunter_center.wxss` 中身份头、企业卡和宝藏区容器样式。

- 2026-07-26：只读复核 Base 企业版资料主页顶部身份区比例。真实样式中企业头像为 `150rpx × 150rpx`，名称 `34rpx`，身份卡容器采用 `padding-bottom: calc(52% + 48rpx)` 且卡片 `inset: 24rpx`，形成接近横幅图的宽扁比例；头像 / 名称靠左上，身份卡则独立缩进，三者没有共享对齐基线，截图中因此出现头像偏大、名称偏轻、认证徽章另起一行以及卡片横向过宽的失衡。后续建议把顶部头像收至约 `112–120rpx`，名称与认证徽章回到同一水平信息行，并把身份卡按固定约 `1.58–1.65:1` 的品牌卡比例居中、宽度略收窄。本批未修改业务代码、数据库、collection、字段、索引、权限、云函数或 `app.json`。待用户确认调整方向后仅修改 `hunter_center.wxss`，并同步核对个人版避免身份切换跳动。风险点：身份卡正反面图片已按现有容器裁切，改比例后需真机确认 `aspectFill` 是否截掉边缘内容；回滚点仅为删除本条排查记录。

- 2026-07-26：统一 Base 资料主页“我推荐的宝藏”空槽视觉。新增用户选定的青蛙线稿占位资产 `miniprogram/images/base/frog-empty.svg`，空槽由原来的米黄 / 浅蓝 / 浅紫三色、“空”字和内圈，统一改为浅灰绿 `#E7EEE9`、灰绿线稿 `#AEBBB4` 与轻边框；真实商品图片、无图非空商品文字、点击管理和横向列表逻辑均保持不变。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss`，新增 `miniprogram/images/base/frog-empty.svg`；SVG 已通过 XML 解析检查。未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待微信开发者工具和真机确认本地 SVG 渲染、图标大小及个人版 / 企业版空槽效果。风险点：部分基础库或真机环境若本地 SVG `<image>` 渲染异常，需要改为 PNG 资产；回滚点为恢复原“空”字和彩色空槽样式并删除新增 SVG。

- 2026-07-26：只读复核企业版资料主页截图，确认真实运行页为 `miniprogram/pkg/base/hunter_center/hunter_center`，当前“我推荐的宝藏”白色大圆角横向卡片与上方浅绿企业身份主视觉存在明显割裂：容器圆角、背景层级、彩色空槽和横向裁切同时过强，导致宝藏区像外插的另一套组件。建议后续仅在 Base 该真实页内收口为浅绿背景上的轻分区，弱化大白卡外壳与空槽色块，并保持现有宝藏管理业务逻辑不变。本批未修改业务代码、数据库、collection、字段、索引、权限、云函数或 `app.json`；待用户确认后再施工。风险点：仅凭截图尚未覆盖个人版及有真实商品数据状态，修改前需同时检查两种身份和非空态。回滚点仅为删除本条排查记录。

- 2026-07-25：升级 Treasure 商品详情加载状态。删除大边框卡片、固定假进度条和“正在把这个宝藏挖出来”重文案，改为白底大留白、中部植物绿/贴纸浅色动态宝箱、轻量闪光和随浮动变化的阴影；加载文案改为“宝藏正在打开…”与“正在准备商品图片和购买信息”。动效完全由 WXML/WXSS 实现，不新增图片资源、网络请求或 JS 定时器，不增加真实加载耗时。实际修改 `pkgTreasure/pages/product/product.wxml/.wxss`；未涉及商品读取逻辑、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认不同屏幕高度下的视觉居中、动画流畅度及加载完成后的无闪跳切换。回滚点为恢复原加载卡片和进度条节点/样式。

- 2026-07-25：修正商品管理“历史删除”状态栏逻辑。此前该项视觉上与其他状态并列，实际却调用独立历史页跳转，因此不参与 `activeTab`，点击后没有绿色重点底线；现改为真正的第五个本页状态页签，点击后设置 `activeTab = deleted`，在当前商品管理页直接读取并展示历史删除商品，绿色重点底线与其他状态一致。删除不再使用的 `handleHistoryTap` 跳转处理。实际修改 `merchant_onshelf_goods.js/.wxml`；未新增数据库、collection、字段、索引、权限、云函数或 `app.json`，复用既有历史删除数据读取结果。需执行 JS 语法检查并待真机确认底线、历史列表和返回其他状态。风险点：历史商品整行点击仍沿用既有历史页只读入口；回滚点为恢复独立 `handleHistoryTap`。

- 2026-07-25：调整商品管理卡片底部“更多 / 编辑 / 下架”三个操作按钮。复用 Bubble 贴纸现有三种浅色：更多为浅黄 `#FFF176`、编辑为浅蓝 `#BFE8F8`、下架为浅绿 `#CFF3B2`，统一使用瑾瑜深色文字；对应边框改为真机可辨的同色系深一档颜色。三按钮继续严格等宽，横向间距由 `12rpx` 统一为 `16rpx`，操作区上下内边距统一为 `20rpx`，并清除微信 button 默认伪元素边框，避免双线框。实际修改 `merchant_onshelf_goods.wxss`；未涉及 WXML、JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认三个浅色与贴纸色系一致、边框清晰及按钮间距均匀。回滚点为恢复深绿编辑按钮和原危险色下架按钮。

- 2026-07-25：删除商品管理无数据时的大型空状态卡（“管 / 暂无在售商品 / 发布商品……”）。页面底部已有固定“添加商品”主按钮，大卡片重复引导且抢占首屏；现在各状态商品数量为 0 或搜索无结果时均保持干净留白。同步删除全部空状态专用样式，不影响商品列表、搜索、状态切换和发布入口。实际修改 `merchant_onshelf_goods.wxml/.wxss`；未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认各空栏目与搜索无结果状态留白正常。回滚点为恢复 `empty-state` 节点及样式。

- 2026-07-25：精简商品管理“更多”底部操作层。删除独立“取消”栏，保留“推广活动”和“置顶”；用户点击操作层上方的灰色遮罩即可关闭，操作层内部点击继续阻止事件冒泡。同步清理 `.more-cancel` 样式，并让最后一个操作项不再显示底边线。实际修改 `merchant_onshelf_goods.wxml/.wxss`；未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认点击遮罩关闭及两个操作项点击正常。回滚点为恢复“取消”节点和 `.more-cancel` 样式。

- 2026-07-25：删除商品管理按状态栏目浏览时重复的商品状态标签。例如处于“在售”栏目时，商品卡不再重复显示“在售”；未上架、审核中和草稿栏目同理。只有输入关键词进入跨生命周期搜索结果时，才显示独立颜色的状态标签，满足混合结果辨识需求。实际修改 `merchant_onshelf_goods.wxml`；未涉及 JS、样式数据、数据库、collection、字段、索引、权限、云函数或 `app.json`。回滚点为移除外层 `searchKeyword` 条件。

- 2026-07-25：继续精简商品管理列表分隔。删除每件商品外层的上下边线及全部外框，只保留商品之间 `14rpx` 欧碧浅绿通栏底色带；商品内部信息区与操作按钮区仍保留必要的细横线，避免操作层级混淆。仅修改 `merchant_onshelf_goods.wxss`；未涉及业务逻辑、数据库、collection、字段、索引、权限、云函数或 `app.json`。回滚点为恢复 `.goods-card` 外层边框。

- 2026-07-25：根据真机截图撤销商品状态项之间的竖分隔线。竖线会把平铺导航切成多个小线框，与用户确认的 Treasure 顶部导航样式冲突；现只保留状态栏整体上下横线、正常留白和当前项绿色底部短横线。仅修改 `merchant_onshelf_goods.wxss`；未涉及业务逻辑、数据库、collection、字段、索引、权限、云函数或 `app.json`。回滚点为重新添加 `.tab-item` 右边框，但不建议。

- 2026-07-25：删除 Base 商品管理列表中的独立分享图标及复制链接处理。只读确认 Treasure 商品详情真实运行页已实现 `onShareAppMessage()`，会生成包含商品 ID、当前主体/推荐归因信息的正式分享路径；因此管理页点击在售商品进入详情后使用微信右上角胶囊分享即可，避免管理操作与用户分享入口重复。实际修改 `merchant_onshelf_goods.js/.wxml/.wxss`；未修改 Treasure 分享逻辑、数据库、collection、字段、索引、权限、云函数或 `app.json`。需执行 JS 语法检查，并待真机确认在售商品整行点击进入详情、胶囊转发正常。风险点：非在售商品不能进入公开详情，也不应分享。回滚点为恢复管理页分享图标和 `handleShareTap`，但不建议重复入口。

- 2026-07-25：按现有“企业功能选择”页的分隔体系重构商品管理列表视觉。纠正此前将每件商品做成独立悬浮圆角卡片的方向：商品行现在左右通栏，使用清晰上下横线界定信息区，取消左右边框、圆角和投影；每件商品之间增加 `14rpx` 欧碧浅绿通栏隔带，底部操作区继续通过横线与商品信息分开。页面背景恢复纯白，使商品管理与企业后台其他列表保持同源。实际修改 `merchant_onshelf_goods.wxss`；未涉及 WXML、JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机检查浅绿隔带、首件商品顶部线及最后一件与底部留白。回滚点为恢复圆角卡片边框、阴影与页面浅灰背景。

- 2026-07-25：根据商品管理真机截图强化状态导航分隔。保持首屏三项的大字号横向滑动结构，在每个状态项之间增加真机可辨的 `2rpx #E3E8E5` 竖分隔线；右侧“›”提示区由 `48rpx` 加宽到 `56rpx` 并增加左侧间距，避免箭头贴住“审核中”文字。仅修改 `merchant_onshelf_goods.wxss`；未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认分隔线清晰但不过重。回滚点为移除 `.tab-item` 右边框并恢复箭头宽度。

- 2026-07-25：强化商品管理搜索结果的状态辨识度。此前未上架、审核中、草稿和历史删除使用接近的灰色标签，搜索多个生命周期商品时不易区分；现改为独立状态样式：在售浅绿、未上架中性灰、审核中浅蓝、审核未通过浅红、草稿浅黄、历史删除深灰，并为非在售状态增加清晰轻边框。实际修改 `merchant_onshelf_goods.wxml/.wxss`；未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认弱视环境下的文字对比度。回滚点为恢复共用 `.goods-status-text`。

- 2026-07-25：商品管理搜索范围扩展为当前商户的全部商品生命周期。页面加载时并行读取正常商品 `getGoodsList()` 与历史删除商品 `getDeletedGoodsList()`，建立仅供搜索的去重列表；输入关键词后不再受当前状态栏限制，统一匹配在售、未上架、审核中、草稿和历史删除，清空关键词后恢复当前状态列表。历史结果显示“历史删除”状态标签，不展示编辑/上下架操作，点击进入现有历史删除只读页；历史导航数量也改为独立历史接口的真实条数，修复正常商品接口可能不返回删除记录时数量恒为 0 的问题。实际修改 `merchant_onshelf_goods.js/.wxml/.wxss`；未新增 collection、字段、索引、权限、云函数或 `app.json`。需执行 JS 语法与差异检查，待真机实测跨状态同名商品、历史删除搜索、清空恢复和历史结果点击。风险点：两个商品接口仍各自存在兼容查询的 `limit(200)`，超大商户后需服务端统一搜索和分页；历史结果当前进入历史列表而非单件历史详情，因为现有项目未提供历史商品详情页。回滚点为移除 `allSearchGoodsList` 和历史接口并行加载，恢复仅当前状态本地搜索。

- 2026-07-25：Base 商品管理页“搜索商品”从视觉占位升级为真实模块内搜索。搜索框改为原生 `<input>`，支持即时输入、键盘搜索确认和一键清空；查询范围严格使用当前商户已经通过身份归属加载到 `allGoodsList` 的商品，不读取其他商户数据。搜索与在售、未上架、审核中、草稿状态联动并在切换状态时保留关键词，匹配商品名称、商品文档/业务编号、商品级规格说明以及多规格名称、编号和补充说明；无结果时显示独立搜索空态。实际修改 `merchant_onshelf_goods.js/.wxml/.wxss`；未修改商品查询权限、collection、字段、索引、云函数或 `app.json`。需执行 JS 语法和差异检查，并在真机测试中文名称、编号、规格、清空和跨状态筛选。风险点：当前仍基于商品服务已加载数据本地匹配，底层兼容查询存在单次 `limit(200)`，超大商品库后需升级为带主体权限、状态、关键词和游标的服务端搜索；历史删除使用独立历史页，本搜索不混入已删除商品。回滚点为恢复搜索占位 `<view>` 并移除 `searchKeyword` 与搜索方法。

- 2026-07-25：商品管理横向状态导航右侧新增“›”滑动提示，使用白色渐变托底覆盖在导航边缘，不占用状态项宽度、不承载点击事件，用于明确提示后面还有“草稿 / 历史删除”等栏目；装修选择模式下不显示。实际修改 `merchant_onshelf_goods.wxml/.wxss`；未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认箭头不遮挡第三项文字。回滚点为删除 `.tabs-more-hint`。

- 2026-07-25：只读检查 Base 商品管理页“搜索商品”。当前 WXML 使用普通 `<view>` 和占位文字，不是 `<input>`，没有关键词状态、输入事件或清空事件；JS 的 `refreshVisibleList()` 只按当前状态 `manageBucket` 过滤，完全没有名称、商品编号或规格关键词匹配，因此当前搜索框不能真实搜索。现有页面已经加载本商户商品到 `allGoodsList`，可先实现当前状态内的本地即时搜索；历史删除使用独立历史接口和页面，不应在普通商品列表中假装跨库搜索。数据规模扩大后再把关键词、状态和游标放到服务端商品管理查询。本批只读排查，未修改页面、JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。下一步建议把占位 `<view>` 改为真实 `<input>`，支持商品名称、商品编号和规格关键词，带清空按钮并在切换状态时保留关键词。风险点：当前商品服务每个兼容查询有 `limit(200)`，纯本地搜索无法保证覆盖超大商品库。回滚点：本批无代码回滚。

- 2026-07-25：继续按用户补充的 Treasure 顶部导航比例校准商品管理状态栏。每个状态项固定为页面安全内容宽度的三分之一 `calc((100vw - 60rpx) / 3)`，首屏完整显示三个大标签，后两项横向滑动出现；标签字号提升至 `28rpx`，保持与参考图接近的可读性和选中横线比例。仅修改 `merchant_onshelf_goods.wxss`；无业务、数据或页面注册变化。待真机确认不同屏宽下首屏恰好三项。回滚点为恢复固定 `210rpx` 项宽。

- 2026-07-25：商品管理五栏状态导航撤销强行压缩。根据真机反馈，恢复与参考页相同的正常字号和触控宽度：每个普通状态固定约 `210rpx`，“历史删除”约 `230rpx`，整体改用横向 `scroll-view`，首屏显示主要状态，草稿和历史删除通过左右滑动查看；继续保留白底、绿色选中文字和底部短横线，不恢复卡片式外框。实际修改 `merchant_onshelf_goods.wxml/.wxss`；未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认滑动手感和最后一项右侧留白。回滚点为恢复五等分压缩布局。

- 2026-07-25：商品管理状态导航根据反馈再次统一。“查看历史记录”不再单独占据导航下方一行，而是与在售、未上架、审核中、草稿并列为第五栏，前台名称改为“历史删除”；新增 `deletedCount`，直接根据商品生命周期 `deleted` 状态显示真实历史删除数量，点击仍复用现有历史商品只读页。实际修改 `merchant_onshelf_goods.js/.wxml/.wxss`；未新增页面、collection、字段、索引、权限、云函数或 `app.json`。需执行 JS 语法检查并在真机确认五等分文字宽度。风险点：历史删除数量依赖现有商品列表服务是否返回已删除记录；如服务端未来默认过滤删除商品，数量需由历史接口单独返回。回滚点为移除第五栏和 `deletedCount`，恢复独立历史入口。

- 2026-07-25：根据真机反馈继续收口 Base 商品管理状态导航。撤销“商品状态”整块卡片式模块，改为与 Treasure 商品详情顶部导航同源的平铺样式：白底四等分、未选中灰字、当前项深绿字并显示翠微绿底部短横线；移除外层圆角、厚边框和阴影。“历史记录”保留为导航下方右对齐轻入口，不再与状态项挤在同一个卡片模组。实际修改 `merchant_onshelf_goods.wxml/.wxss`；未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认状态数字、选中横线和历史入口间距。回滚点为恢复上一版 `.status-section / .tabs-row` 卡片样式。

- 2026-07-25：开始 Base“商品管理”真实运行页第一轮 UI 收口，确认页面为 `pkgBase/pages/merchant_onshelf_goods/merchant_onshelf_goods`，未新建替代页面。四个商品状态由横向滚动卡片改为通栏四等分，解决真机右侧状态被裁切；“历史记录”独立为状态区右上轻入口。搜索区增加清晰搜索图形，商品卡统一使用真机可辨轻线框与阴影，并把商品图片、名称、RMB 价格、状态标签和底部操作区分层；各商品保持一件一栏、卡片之间有明确间隔。底部“添加商品”继续使用安全区通栏主按钮，同时修复装修选择模式下“完成选择”和“发布新商品”可能同时出现的条件渲染问题。实际修改 `miniprogram/pkgBase/pages/merchant_onshelf_goods/merchant_onshelf_goods.wxml/.wxss`；未修改 JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。已完成 WXML 结构复核和相关文件 `git diff --check`。待微信开发者工具检查四等分状态栏、长商品名、四类状态卡、装修选择模式及底部安全区。风险点：搜索区当前沿用原页面占位展示，尚未接入关键词筛选，本批不把视觉占位误报为已完成搜索功能。回滚点为恢复原横向状态滚动区及旧商品卡样式。

- 2026-07-24：完成用户订单详情与用户订单动作的服务端安全收口。新增云函数 `goods_order_service` 和客户端服务 `pkg/base/services/goods-order-service`，提供 `get_order / cancel_unpaid / request_refund / confirm_receive` 四个动作；每次调用先验证当前微信 `_openid` 确实拥有客户端声明的 `fc_id`，再验证 `orders` 的 `user_fc_id` 属于该账号。取消订单仅允许未支付状态；退款申请仅允许待发货、待核销等可退款状态；确认收货仅允许已发货/待收货且无进行中售后的订单；重复取消、重复退款申请和重复确认收货按幂等结果处理。用户订单详情不再直接读取 `orders`，确认收货不再客户端直写；用户侧共用 `order-refund-service` 已改为调用新云函数，因此订单详情和订单列表的取消/退款入口同时切断直写旁路。实际新增 `cloudfunctions/goods_order_service/index.js/package.json`、`miniprogram/pkg/base/services/goods-order-service.js`，替换 `miniprogram/pkg/base/services/order-refund-service.js`、`miniprogram/pkg/base/order_detail/order_detail.js`。未修改 `app.json`，未新增 collection 或字段；云函数需要读 `fc_user_profiles / orders` 并更新 `orders`。部署前需安装依赖并部署 `goods_order_service`，建议确认 `fc_user_profiles(_openid, fc_id)` 组合索引及历史兼容查询字段 `orders.order_no / orderNo` 索引。已完成四个 JS 的 `node --check`、package JSON 解析和相关差异检查。待实测本人订单读取、猜测他人订单 ID、身份切换、未支付取消、不可取消状态、重复退款、售后中确认收货及快速重复点击。风险点：本批只收口用户订单详情和用户取消/退款/收货动作；用户订单列表目前仍有客户端查询 `orders`，商户订单详情、商户退款审批、发货与核销属于另一条商户权限链，需分别迁移到验证 ENT/店铺操作权限的云函数，不能复用买家权限。回滚点为恢复订单详情和退款服务的客户端数据库读写，但会重新产生越权读取、任意改状态和绕过状态机风险，不建议上线回滚。

- 2026-07-24：完成 Treasure 下单信息与用户订单详情的第一批一致性收口。`create_goods_order` 在服务端订单快照中新增或明确写入 `spec_note_snapshot / weight_snapshot / weight_unit_snapshot / sales_unit_snapshot`，多规格的 `sku_snapshot` 同步保留销售单位；用户真实订单详情页 `pkg/base/order_detail/order_detail` 不再只显示一个合并副标题，新增独立展示所选规格、规格补充说明、成交单价、购买数量、订单金额、单件重量及限购规则，历史订单缺少新快照时继续使用兼容字段或隐藏对应选填项。实际修改 `cloudfunctions/create_goods_order/index.js`、`miniprogram/pkg/base/order_detail/order_detail.js/.wxml`；未新增页面、collection、索引、权限或 `app.json`，需随上一批一起重新部署 `create_goods_order`。已完成两个 JS 的 `node --check` 和相关文件 `git diff --check`。待开发者工具分别用统一规格、多规格、无重量、有限购和历史旧订单检查展示。风险点：当前订单详情仍由客户端直接读取 `orders`，取消、确认收货和部分售后动作也存在客户端直写；正式上线前必须改为校验订单归属和状态机的订单云函数，避免通过猜测订单 ID 越权读取或修改。回滚点为移除订单详情新增栏目和四个服务端快照字段，原订单创建与基础详情仍可运行。

- 2026-07-24：登记后续“完成结算系统”强制提醒项。当前订单创建阶段只生成服务端不可篡改的推荐奖励快照，`income_status=pending`，不得视为真实到账。下次用户提出“完成结算系统 / 接入结算 / 做奖励到账”时，必须主动提醒并同步完成后半段闭环：微信支付成功回调后确认待结算奖励；未支付、支付失败或取消订单不产生奖励；履约完成且售后期结束后才转为可结算；退款、部分退款和售后成功必须按原订单快照撤销或比例冲减推荐人、平台及商户收入；建立幂等的结算流水、状态流转、重复回调防护、异常补偿与审计记录；最终到账和提现不得由客户端触发或修改。该工作必须复用订单内 `reward_rate_snapshot / reward_pool_snapshot / platform_reward_income_snapshot / link_owner_income_snapshot / merchant_income_snapshot / touch_log_id_snapshot` 等服务端快照，不得按商品后续变更重新计算历史订单。本批仅更新任务留痕，未修改业务代码、云数据库、collection、字段、索引、权限、云函数或 `app.json`。风险点：真实支付接入前只能保持 `pending`，禁止提前展示为可提现收益。回滚点：删除本条留痕，但不影响现有代码。

- 2026-07-24：Treasure 正式下单风险继续收口到 `create_goods_order` 服务端事务。累计限购不再只限制本单：云函数按商品、限购身份（同一 FC 账号或已认证手机号）、日/月/永久周期生成唯一计数器，在库存扣减和订单创建的同一事务内读取、校验并累计，订单写入 `purchase_limit_identity_key / purchase_limit_snapshot`；新增集合 `fc_goods_purchase_limit_counters`，字段包括 `product_doc_id / product_id / identity_scope / identity_key / period / period_key / purchased_quantity / total_purchase_limit / last_order_no / created_at / updated_at`。推荐收益也不再接受客户端金额：客户端停止生成收入快照，云函数验证当前微信 `_openid` 确实拥有订单 `user_fc_id`，只读取 `fc_goods` 当前百分比奖励和 `fc_goods_recommend_logs` 中该买家、该商品 7 天内尚未转化的有效临时触达记录，以服务端成交金额重算奖励池；自然购买和自己推荐自己不生成推荐收益，有有效商品推荐来源时按现行规则平台 40%、推荐人 60% 写入订单快照，商户收入为成交额减奖励池。同一触达只归因下一笔订单，事务成功时同步把触达改为 `convertStatus=converted` 并记录 `convertedOrderNo / convertedAt`，不能永久占用后续订单。新增或覆盖订单字段 `reward_type_snapshot / reward_rate_snapshot / reward_pool_configured_snapshot / reward_cost_amount / reward_pool_snapshot / platform_reward_income_snapshot / platform_reward_share_snapshot / link_owner_fc_id_snapshot / link_owner_role_snapshot / link_owner_income_snapshot / recommender_reward_share_snapshot / merchant_fc_id_snapshot / merchant_income_snapshot / income_total_snapshot / touch_log_id_snapshot / attribution_source_snapshot / income_status`。实际修改 `cloudfunctions/create_goods_order/index.js`、`miniprogram/pkgTreasure/pages/product/product.js`。未修改 `app.json`。部署前需创建 `fc_goods_purchase_limit_counters` 并部署云函数；建议为 `fc_user_profiles(_openid, fc_id)`、`fc_realname_verifications(fc_id, is_active, verify_status)`、`fc_goods_recommend_logs(productId, visitorFcId, sourceType, touchStatus, convertStatus)`建立组合索引。待实测同账号重复下单、实名手机号跨账号限购、日/月周期切换、并发点击、自然购买、自己分享给自己、有效/过期/已转化推荐触达和奖励四舍五入。风险点：上线前已有的历史有效订单不会自动回填新计数器，正式环境若已有真实订单必须先按限购身份和周期初始化计数；当前只形成不可篡改的订单奖励快照，真实到账、退款失效和结算流水仍需后续结算云函数消费该快照。回滚点为恢复客户端收入快照并移除计数器事务，但会重新引入累计限购绕过、奖励金额篡改和并发风险，不建议上线回滚。

- 2026-07-24：Treasure 商品详情“名称与价格同一行”完成长内容防溢出收口。保持用户确认的同一行结构和中间竖分隔线；价格固定不换行、禁止被标题压缩，常规 `RMB 9999.99` 保持现有 `32rpx` 字号，纯数字部分超过 8 位时自动切换 `27rpx` 紧凑字号，给更高金额和推荐奖励箭头预留空间。商品名称继续占据剩余宽度，最多显示两行并截断，增加明确换词 / 溢出规则；点击商品信息区仍调用现有完整名称弹窗，不丢失长标题内容。仅修改 Treasure 商品详情 JS/WXML/WXSS；未修改商品发布价格上限、名称字段、云数据库、collection、索引、权限、云函数或 `app.json`。待开发者工具使用 `RMB 8 / 9999.99 / 999999.99` 和 1 / 2 / 3 行标题组合检查；风险点：商品发布目前没有明确价格最大值，极端异常金额仍应在发布校验专项限制。回滚点为删除 `compactPrice / product-price--compact` 并恢复价格弹性样式。

- 2026-07-24：Treasure 商品详情主图完成第一批升级。真实运行页 `pkgTreasure/pages/product/product` 将单张主图替换为满宽 `swiper`，从封面、`image_urls / imageUrls` 及兼容 `goodsImages` 中清洗有效云存储 / HTTPS 图片并去重，真实生成 `imageList / imageCount`；多图可左右循环滑动，右上角页码随滑动更新为“当前张 / 总张数”，点击任意主图调用微信原生 `wx.previewImage` 全屏预览并可浏览整组图片，支持长按图片菜单。单图不显示多余页码，收藏心形位置与逻辑不变；未修改名称价格、购买说明、下单、云数据库、collection、字段、索引、权限、云函数或 `app.json`。待开发者工具分别用单图、多图、重复图、失效临时图商品检查顺序、裁切、滑动和全屏预览。风险点：历史商品若只保存失效临时地址会继续使用现有占位图；回滚点为恢复单张 `<image>` 并删除 `imageList / mediaIndex` 相关逻辑。

- 2026-07-24：根据用户补充的 6 张正式电商详情参考图，进一步收口 Treasure 商品详情购买决策区方案。参考结构确认应采用“页面单行摘要 + 点击底部详情层”，而不是把物流、服务、规格、参数全部铺在正文：主图支持多图滑动 / 页码 / 全屏；基础信息下方按商品类型动态显示 `履约 / 服务 / 规格 / 参数` 摘要行；履约点击显示发货地、运费、时效，收货地址放入购买确认而不是详情页默认暴露；服务点击显示真实退换 / 退款条件；规格点击进入 SKU + 数量选择层；参数点击显示品牌、产地、适用范围等结构化字段。三类商品必须分流：实物商品展示快递 / 地址 / 退换；到店核销展示门店 / 有效期 / 核销 / 取消；线上券或虚拟商品展示发券方式 / 使用范围 / 有效期 / 未使用退款规则。当前测试商品属于券类，不能机械显示“48 小时发货 / 7 天无理由退货”。底部继续保留单一“立即购买”，暂不复制购物车和领券促销；购买按钮可显示当前实付价，但必须以购买确认层最终金额为准。本批仍为只读方案确认，未修改业务代码、页面、`app.json` 或云数据库。下一步建议先实现类型化摘要区和三个只读详情层，再实现规格数量购买层。

- 2026-07-24：只读审查 Treasure 商品详情页，对照当前真实运行页、用户提供的正式电商参考图及成熟 PDP 基础能力。当前视觉骨架已具备满宽主图、标题价格、推荐奖励、真实推荐 / 已售 / 推荐官、溯源、详情 / 购买说明 / 评价、店铺 / 联系 / 分享 / 立即购买，但购买决策与交易闭环仍不完整。最高优先级缺口为：主图真实多图轮播与点击预览；价格作为首要决策锚点；规格 / 数量选择；在详情长图之前展示库存、履约方式、预计时效、运费和售后退换规则；点击立即购买先进入购买确认层并校验规格、数量、配送 / 自提、地址及最终金额，而不是直接创建订单。当前 `buyProduct()` 仍由客户端直接创建订单、生成状态并扣减库存，支付、地址、优惠、订单金额确认、云端库存原子校验和退款 / 售后未形成正式电商闭环，必须在对外开放前专项修正。建议保留 Frog Mini 的推荐、溯源、合作与私聊差异化，不照搬购物车、促销券、倒计时、猜你喜欢等泛电商堆叠；购物车仅在真实多商品合并结算成立后再做。本批未修改业务代码、页面、`app.json` 或云数据库。下一步建议先做“购买决策区第一批”：主图轮播 / 预览、规格数量入口、履约售后摘要、购买确认层 UI；风险是现有“立即购买”会让用户误以为已完成正式支付下单。回滚点：本批仅文档留痕，无代码回滚。

- 2026-07-23：删除商品详情“联系与合作”面板中“联系客服”标题下方的说明小字，仅保留单行标题和右侧箭头；“申请销售合作”的说明保持不变。仅修改 Treasure 商品详情 WXML，不涉及 JS、云数据库、collection、字段、索引、权限、云函数或 `app.json`。回滚点为恢复客服说明文字。

- 2026-07-23：调整商品详情“联系与合作”面板的本企业商品提示时机。合作伙伴当前身份下始终展示“申请销售合作”完整入口，便于保持双入口排版一致；不再在面板打开时直接显示“这是本企业商品，无需申请合作”。用户点击合作入口后才校验商品归属，本企业商品提示无需申请，其他企业商品继续进入申请确认；普通用户和 OPC 仍不显示合作入口。仅修改 Treasure 商品详情 JS/WXML/WXSS，不涉及云数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机检查双入口排版及本企业点击提示；回滚点为恢复打开面板即显示拦截说明。

- 2026-07-23：全平台私聊第一条主链完成本地代码搭建，纠正商品客服经企业主页“小纸条”的错误方向。私聊归属 Bubble，新增 `pkgBubble/pages/private_chat/private_chat`；Treasure 商品详情“联系 → 联系客服”现在写入一次性入口上下文并直接进入私聊页，页面展示企业信息、进入企业主页、会话消息区、固定商品卡片、发送商品和文字输入。新增共享 `private-chat-service` 与云函数 `private_chat_service`，会话按双方主体键确定，同一主体与同一企业复用一个会话；支持 `guest / personal / entity / store` 当前身份校验，企业 / 店铺操作必须验证 `fc_entity_operators` 或真实商户操作人关系，消息写入记录当前主体和实际 `operatorFcId / openid`，客户端不能直接任意读写会话集合。新增集合设计 `fc_private_conversations / fc_private_messages`；第一版支持打开会话、读取最近 50 条、文字消息、商品卡片、客户端消息幂等和 5 秒前台刷新。因新增真实页面，已在 `app.json` 的 Bubble 分包注册 `pages/private_chat/private_chat`，不改主包或 tabBar。销售合作身份分流继续保留，但真实申请仍未接入。当前仅完成本地代码，云函数尚需在微信开发者工具安装依赖并部署，云端需创建两集合；内容安全、已读未读、会话列表、实时 `watch`、企业客服端、拉黑举报、图片消息和小纸条继续私聊尚未完成，因此登记 `bubble.private_chat / building / release_enabled=false`，正式发布前必须隐藏。待实测普通用户、OPC、合作伙伴、商品所属企业、历史无 ENT-ID 商户及双端收发。风险点：未部署前页面无法建立会话；旧商户主体字段混用时会暂以店铺主体建立会话；5 秒轮询只用于第一版，不是最终实时方案。回滚点为注销 Bubble 私聊页、删除新增页面 / 服务 / 云函数，并把商品客服入口恢复为占位。

- 2026-07-23：Treasure 商品详情页底部“店铺”入口改为复用现有企业公开主页 `pkg/base/hunter_center/hunter_center`，不新建或重做店铺页。点击后优先使用商品快照中的 `merchant_fc_id`，缺失时按现有 `fc_merchants` 商户记录补查企业操作人 FC-ID，再通过 `targetFcId` 进入企业主页，由现有主页继续承载企业资料、商品及其他公开内容；无法确认企业操作人时明确提示“企业主页暂不可用”，不再误入内部“店面装修 / 基础设置”页。已撤回本轮临时加到 `pkgBase/pages/merchant_profile` 的 `publicGoodsMode / 全部商品` 特殊模式，保留该页原有职责。本批未新增页面、未改 `app.json`，不写云数据库；只读 `fc_merchants` 既有 `merchant_id / store_id / fc_id / merchant_fc_id` 兼容字段。待开发者工具用真实商品验证能进入正确企业公开主页；风险是历史商户若完全没有操作人 FC-ID 将无法打开，需后续按身份认领规则补齐真实关系，禁止写假 FC-ID。回滚点为恢复商品页原店铺跳转；`merchant_profile` 无新增模式可回滚。

- 2026-07-23：Treasure 商品详情页顶部主图收口为统一“商品媒体区”。真实运行页为 `pkgTreasure/pages/product/product`；媒体区取消左右留边、边框和圆角，贴满页面宽度，下方商品信息继续保留原安全边距。当前仍只显示商品图片，未新增视频上传或播放逻辑；后续可在同一容器扩展图片 / 视频轮播，无需重做页面骨架。本批仅修改 WXSS，不改商品数据、购买逻辑、路由或 `app.json`；不涉及云数据库、collection、字段、索引、权限或云函数。待开发者工具与真机确认主图裁切效果；回滚点为恢复 `.page-body` 的顶部内边距和 `.product-media` 的边框、圆角及常规宽度。

- 2026-07-23：基础设置页底部“保存设置”操作区完成风格收口。真实运行页为 `pkgBase/pages/merchant_profile/merchant_profile`；通过更高优先级的页面专属样式阻断旧 `.merchant-button` 粗黑边框、硬投影和大幅下压覆盖，改为翠虬 `#003C24` 通栏按钮、白字、轻阴影、轻按压反馈及 `36rpx` 安全边距。仅修改 WXSS，不改表单、保存逻辑、路由或 `app.json`；不涉及云数据库、collection、字段、索引、权限或云函数。待开发者工具与真机确认底部安全区和按压反馈；回滚点为删除本批末尾四组基础设置专属覆盖样式。

- 2026-07-22：共享“更多”抽屉的“更多内容”图标由带圆圈闪电替换为用户选定的无外框纯闪电，继续使用蓝墨紫 `#6E5AA6`；只替换本地 SVG 图形，不改抽屉结构、文字、尺寸、跳转或身份逻辑。本批不涉及云数据库、collection、字段、索引、权限、云函数或 `app.json`。待开发者工具与真机确认缩小后的辨识度；回滚点为恢复上一版圆形闪电 SVG。

- 2026-07-22：将当前唯一共享“更多”抽屉中 `我 / OPC / 合作伙伴 / 更多内容` 四个纯色色块替换为用户指定的四个角色图标：蓝色外星人、绿色 OPC 外星人、彩色合作伙伴外星人、紫色闪电。图标以本地 SVG 放在 `shared/components/more-drawer/assets`，抽屉文字、身份跳转、按压反馈和四种原身份色不变；删除该组件内已无引用的旧 CSS 绘制图标样式。本批不涉及云数据库、collection、字段、索引、权限、云函数或 `app.json`。待开发者工具与真机检查四个 SVG 的清晰度和视觉大小；回滚点为恢复 `index.wxml / index.wxss` 的旧纯色色块结构并删除四个 SVG。

- 2026-07-22：排查微信开发者工具提示“需要重新登录”。当前判断为开发者工具账号登录态过期，与小程序业务代码、基础库 3.14.3、云数据库 collection 无关；需在开发者工具重新登录后再编译。未修改业务文件、云数据库、索引、权限或云函数；若重新登录后仍报错，再排查工具缓存与账号权限。

- 2026-07-19：清理 `pkgBase/pages/merchant_home` 内残留的第二套企业功能抽屉。已删除旧抽屉完整 WXML、`homeCards / merchantSettingsOpen` 状态、开关 / 跳转方法及全部 `merchant-settings-*` 样式；旧企业主页三横线现直接 `redirectTo` 当前真实页 `pkg/base/hunter_center/hunter_center?scene=self&openMenu=1`，由唯一的 `profile-settings` 菜单承接。`merchant_home` 页面暂未物理删除，因为商品发布、商品管理、订单、收入等历史返回链仍引用它；后续需逐条迁移这些返回地址后再注销 `app.json` 页面并删除目录。本批不涉及云数据库；两份 JS 已通过 `node --check`。回滚点为恢复旧抽屉四类代码并把三横线重新绑定 `openMerchantSettings`。

- 2026-07-19：确立普通白底管理页“清晰轻线框”标准：主要可点击卡片统一使用 `2rpx #BFC7C3`、`0 7rpx 18rpx rgba(30,39,50,0.10)`，普通箭头 `#7B8580`，说明文字 `#69746F`；输入框、选中态、危险态和普通内容分隔线继续按各自语义处理，不做机械同色替换。全项目初查约 613 处边框声明，发现明显沿用过淡主卡片线色的 Base 文件 3 个；本批先完成真实运行的客户 / 推荐官 / 合作伙伴管理页，后续分批迁移客户列表和客户详情。仅修改 WXSS 与项目规则，不涉及云数据库；回滚点为恢复本页旧灰线和阴影值。

- 2026-07-19：补齐合作伙伴待审批提醒链。开发版存在 3 条本地销售合作演示申请时，合作伙伴管理内“销售合作申请”、客户管理底部“合作伙伴”、企业功能选择“客户管理”和企业主页三条横线同步显示红点；上层继续汇总为一个总待办红点，不区分推荐官或合作伙伴来源。当前仍为本地演示状态，不写云数据库；正式申请集合落地后需切换为真实待审批统计。回滚点为移除 `hasPendingPartnerApplications`、WXML 两处红点及共享待办服务中的 `partnerApplications` 汇总。

- 2026-07-19：客户管理底部切换到合作伙伴栏目时，页面标题由“合作伙伴”改为“合作伙伴管理”，与销售合作申请和销售合作关系管理的真实功能一致。仅修改 `merchant_members.js`，不涉及云数据库；回滚点为恢复原标题。

- 2026-07-19：客户管理底部切换到推荐官栏目时，页面标题由“推荐官设置”改为“推荐官管理”，与申请审批、按商品管理和按推荐官管理的真实功能一致。仅修改 `merchant_members.js`，不涉及云数据库；回滚点为恢复原标题。

- 2026-07-19：客户管理底部第三栏由“合作企业”统一改名为“合作伙伴”，与普通用户 / OPC（个人）和合作伙伴（企业）的身份口径对齐；图标改为最新“双箭头笑脸”，推荐官改用上一版带双手微笑图标。修改两组 SVG、`merchant_members.wxml/js`，不涉及云数据库。JS 已安排语法检查；回滚点为恢复原握手图标与“合作企业”文案。

- 2026-07-19：纠正底部图标归属。客户保留带水滴细节的圆脸图标；推荐官改为用户最新提供的“双箭头笑脸”SVG。两者均保留选中翠虬、未选中灰色，导航结构、红点和点击逻辑未改。不涉及云数据库；回滚点为恢复原推荐官人像图标。

- 2026-07-19：按用户提供的新 SVG 再次替换客户管理底部“客户”图标，新版增加完整外轮廓、双手和微笑造型；选中 / 未选中颜色及原导航交互保持不变。仍仅修改两份客户 SVG，不涉及云数据库。回滚点为上一版圆脸客户图标。

- 2026-07-19：客户管理底部导航“客户”图标替换为新的个性化圆脸图形；选中态使用翠虬 `#003C24`，未选中态使用灰色 `#A1AAA6`，导航结构、点击逻辑和红点提醒均未改变。修改文件：`pkgBase/assets/icons/customer-tab-active.svg`、`customer-tab-idle.svg`。不涉及云数据库；待开发者工具和真机检查 SVG 清晰度。回滚点为恢复原多人头像 SVG。

- 2026-07-19：将“合作企业”从泛企业合作收口为按具体商品申请销售合作。申请方企业无需购买，审批通过后仅获得所申请商品的销售资格；本地申请演示页现显示申请企业、ENT-ID、具体商品、规格和奖励口径，管理页按企业展开获准销售商品。当前只改本地演示，不写云数据库，正式版入口仍关闭。
- 本批修改：`pkgBase/pages/merchant_members/merchant_members.wxml`、`merchant_partner_applications/*`、`merchant_partner_companies/*`、`02_BUSINESS_RULES.md`、`FEATURE_BUILD_REGISTRY.md`。待微信开发者工具实测批量审批、已处理切换、企业展开和商品搜索。
- 下一步：在商品详情为合作伙伴身份设计“申请销售合作”入口，再确定真实 collection、按商品审批、资格取消和奖励归因。风险：演示批准只改页面内存，刷新即恢复；回滚可恢复两张演示页和入口原文案。

- 2026-07-19：调整企业功能选择的待办红点位置。`客户管理` 红点不再紧跟标题文字，改为位于行末箭头前，便于与“待处理后进入”语义关联；继续复用顶层 `hasCustomerManagementTodo`，提醒来源、刷新和跳转逻辑不变。
- 2026-07-19：只读排查多条云存储图片的 `net::ERR_CACHE_READ_FAILURE`。商品图片 `pkgbase/goods/1784254909785-969.jpg` 经独立 HTTP 请求确认返回 `200 OK / image/jpeg / 51274 bytes`；随后另一条 `partner_cards/ENT-000001/back/...jpg` 也出现完全相同错误，确认不是单个文件或上传链损坏，而是微信开发者工具 Chromium 网络图片磁盘缓存异常。不涉及数据库集合、字段、权限或图片重新上传；待执行“清缓存 → 全部清除”并彻底重启开发者工具，仍失败时再清理开发者工具用户目录中的 Cache / Code Cache，不能先改业务代码规避。
- 2026-07-18：合作企业模块增加两套开发版本地演示页。“合作企业申请”提供 3 条 ENT-ID 企业申请，展示企业名称、地区、经营类别、合作方式与合作意向，支持待审批 / 已处理、单选、全选、本地同意和申请详情；“合作企业管理”提供 3 家已合作企业、6 个合作项目和 3 种合作方式，支持搜索、展开企业合作内容和本地企业资料提示。两个入口已从客户管理底部“合作企业”真实接入；演示数据不写云数据库，正式 `release` 入口仍按功能登记隐藏。因新增页面，仅在 Base 分包注册 `merchant_partner_applications / merchant_partner_companies`，未改主包和 tabBar。
- 2026-07-18：推荐官“按推荐官管理”增加双层取消资格交互。展开推荐官后，每件商品关系可左滑露出红色 `取消资格`，确认文案明确到“推荐官 + 商品”；推荐官目录顶部增加 `取消全部合作资格`，确认时显示将取消的商品资格数量。开发版演示数据会真实从本地列表移除并同步重算推荐官人数、商品关系数和多商品人数；取消最后一件商品后，该用户不再出现在当前企业推荐官目录，但 OPC 身份不变。真实云端关系本批只做确认与“云端取消链路搭建中”提示，不伪造成功、不直接由客户端改库；后续必须由云函数按关系 ID 撤销、保留历史佣金并记录操作审计。
- 2026-07-18：修正企业订单卡终态操作重复。已完成、已取消、已退款订单不再同时显示“详情 / 查看详情”，统一只保留一个通栏 `查看订单`；待付款、待处理、待发货、待自提及退款申请仍保留 `订单详情 + 当前业务操作` 双按钮。演示订单点击查看订单继续显示本地演示明细，真实订单继续进入商家订单详情页。
- 2026-07-18：修复企业功能选择点击后先闪回企业主页、再进入目标页的问题。真实原因是入口处理先把 `profileMenuOpen` 设为 `false`，主页立即重新显示后才调用 `wx.navigateTo`；现改为先发起页面跳转，仅在跳转成功回调中收起功能选择层，发布商品、商品管理、查看订单、客户管理、收入资产、商务合作和基础设置均直接进入目标页，跳转失败时继续保留当前功能选择页并提示错误。
- 2026-07-18：推荐官申请名单正文由说明弹窗改为进入申请人的“本企业订单”列表；头像仍单独进入公开主页。订单页新增按 `buyerFcId` 聚焦客户的入口参数，先按当前店铺读取订单，再仅保留该申请人的订单，显示订单笔数、订单号、商品、数量、实付和履约状态，点击真实订单继续进入现有商家订单详情。3 位开发版演示申请人分别配 1 / 2 / 3 笔带独立演示订单号的本地订单，方便测试列表与单笔证据，不写云数据库，正式版不生成演示订单。
- 2026-07-18：推荐官申请名单的申请人头像接入 OPC 公开主页。仅点击头像跳转，勾选框继续负责审批选择，点击名单正文继续查看本次申请信息，避免整行多种操作语义冲突。真实申请按 `applicant_fc_id / applicantFcId` 打开对应公开主页；3 条开发版演示申请补充本地演示 FC-ID，并传递申请人昵称生成本地公开主页预览，全程不写云数据库。
- 2026-07-18：修正企业待办提醒最上两级真机不显示。企业主页三横线和企业功能选择“客户管理”不再依赖 WXML 内的嵌套对象 / 循环项派生状态，改为与下级页面一致的顶层布尔值 `hasMerchantTodo / hasCustomerManagementTodo`；待办服务返回后一次性写入，降低真机视图更新差异。
- 2026-07-18：建立企业待办提醒向上汇总链。新增 Base 待办汇总服务 `merchant-todo-service`；当前推荐官待审批会同步显示在企业主页左上角三横线、企业功能选择“客户管理”、客户管理底部“推荐官”以及“推荐官申请”具体入口，用户无需逐层寻找。主页 `onShow` 和打开企业功能选择时均刷新状态，处理完成返回后整条提醒链同步消失。汇总结构预留 `orderPendingShipment / goodsManagement`，本批没有伪造待发货数据。
- 2026-07-18：补齐推荐官待办红点的信息路径。底部“推荐官”栏目出现待审批红点时，进入推荐官设置后，“推荐官申请”标题右侧同步显示同源红点，明确指出具体待办入口；两处统一使用 `hasPendingReferrerApplications`，待审批清空后同时消失，不新增第二套判断。
- 2026-07-18：修正客户管理页推荐官红点与顶部黑条。推荐官图标红点由 `17rpx` 放大为 `27rpx`，向图标右上角外移并增加轻微红色阴影，避免真机上难以识别；页面根容器增加 `1rpx` 顶部内边距，阻止首个卡片的顶部外边距塌陷到页面外、暴露深色系统底色形成黑条，原卡片间距和原生导航不变。
- 2026-07-18：客户管理底部“推荐官”栏目增加待审批红点。页面进入或从审批页返回时，按当前企业主体读取 `fc_product_referrer_applications`；存在未处理申请时在推荐官图标右上角显示小红点，全部处理后消失。开发版在没有任何真实申请时与本地 3 条演示申请保持一致显示演示红点，正式 `release` 版本不会因演示数据显示。红点仅表示真实待办，不作为装饰。
- 2026-07-18：为“推荐官申请”页增加 3 条开发版本地演示申请，分别展示申请人、具体商品、真实购买已核验和未读状态；仅在没有真实申请且不是正式 `release` 版本时出现。支持单选、全选、查看演示详情及本地同意；同意后演示记录会移入“已处理”，便于完整测试审批操作，但不写云数据库。真实申请存在时优先显示真实数据，正式版自动隐藏演示数据。
- 2026-07-18：为推荐官“按推荐官管理”增加开发版空数据演示。仅当当前企业没有真实已通过推荐官关系、且小程序不是正式 `release` 版本时，本地展示 3 名演示推荐官、4 件演示商品和 6 条关系，首位推荐官默认展开以便直接理解“人 → 商品”的管理方式；页面明确标记“演示数据”，点击演示主页或商品只给提示，不跳转、不写云库。真实数据一旦存在即优先显示真实目录，正式版完全不出现演示数据。
- 2026-07-18：新增推荐官“按推荐官管理”第一版页面 `merchant_referrer_people`，并从推荐官设置真实接入。页面按当前企业主体读取 `fc_product_referrer_applications` 中已审批通过的关系，以推荐官为第一层聚合其获得资格的商品；支持推荐官总数、商品推荐关系数、推荐多件人数统计，按推荐官或商品名称搜索，全部 / 推荐 1 件 / 推荐多件筛选，点击推荐官展开商品目录。头像或姓名可进入该 OPC 公开主页，商品可进入详情页；无真实关系时只显示空态，不造测试名单。取消资格仍应按单个“推荐官 + 商品”关系实现，本批未写库。因新增真实页面，仅在 Base 分包 `app.json` 增加页面注册，不改主包和 tabBar。
- 2026-07-18：修复推荐官“按商品管理”页 WXML 编译失败。推荐官空态后的 `wx:else` 原与 `wx:for` 写在同一节点，微信编译器无法找到对应 `wx:if`；现改为 `block wx:else` 包裹推荐官循环，页面可继续编译。日志中的 `SharedArrayBuffer` 与 `reportRealtimeAction:fail not support` 均为开发工具内核提示，不是业务故障。另发现 `fc_merchants.ent_id` 查询存在索引建议，本批未改数据库。
- 2026-07-18：删除推荐官设置中已经接入真实页面的“推荐官申请 / 按商品管理”右侧过期 `待接入` 状态，只保留进入箭头；尚未接入的“按推荐官管理”继续保留 `待接入`，“推荐官协作群”继续保留 `筹备中`，避免施工状态误导。
- 2026-07-18：新增推荐官“按商品管理”第一版页面 `merchant_referrer_goods`，并从推荐官设置真实接入。页面复用 `goods-cloud-service.getGoodsList()` 读取当前企业主体真实商品，尝试按当前店铺读取 `fc_product_referrer_applications`，按 `product_id / goods_id` 聚合已通过推荐官和待审批数量；支持全部 / 已有推荐官 / 待审批筛选、商品名称搜索及点击商品原位展开已通过推荐官名单。待审批数量可进入现有申请审批页；推荐官详情与取消资格仍标记施工中。因新增真实页面，本批仅在 Base 分包 `app.json` 增加页面注册，不改主包和 tabBar。
- 2026-07-18：企业客户管理底部由“客户 / 推荐官”双栏目扩展为“客户 / 推荐官 / 合作企业”三栏目；合作企业使用本轮提供的握手实心 SVG，并补齐选中深绿、未选中灰色两套素材。合作企业第一层暂分为“合作企业申请 / 合作企业管理”，点击继续提示功能搭建中，不伪造合作数据。业务边界明确为 ENT-ID 与 ENT-ID 的企业主体合作，不与按商品推荐官或客户关系混用；功能登记为 `base.partner_company_management / planned / release_enabled=false`。
- 2026-07-18：新增推荐官申请审批第一版页面 `merchant_referrer_applications` 并从推荐官设置的“推荐官申请”接入。页面不造假申请人，尝试按当前店铺读取真实 `fc_product_referrer_applications`，集合不存在或暂无数据时显示真实空态；已完成待审批 / 已处理切换、未读点、申请人 + 具体商品信息、购买核验状态、全选、逐项选择和固定底部同意按钮。申请详情及批量审批写库尚未接通，点击明确提示施工中且不会伪造审批成功。因新增真实页面，本批仅在 Base 分包 `app.json` 新增该页面注册，不改主包与 tabBar。
- 2026-07-18：补充推荐官与评价的边界：推荐官必须来自真实购买并完成真实履约 / 体验，但不强制先评价，也不要求评价为好评、高评分或勾选“值得推荐”。评价继续承载真实体验和不同意见；用户主动提交某件商品的推荐官申请，本身即代表其当前愿意推荐。不得以资格为条件要求用户修改或删除真实评价。
- 2026-07-18：确认推荐官制度硬门槛：申请人必须真实购买过正在申请的那一件商品；购买本店其他商品不能替代，未购买不得申请，企业也不得绕过购买记录直接批准。审批时必须由云端再次校验有效支付订单，取消、关闭、支付失败、全额退款和测试订单不作为资格凭证；最小关系单位固定为 `申请人 + 商品`。该规则已写入 `02_BUSINESS_RULES.md`。
- 2026-07-18：只读核对推荐官设置中的 `推荐官申请` 入口。当前真实绑定仍是通用 `handleTodoTap`，点击只提示“功能正在搭建中”，没有进入审批页，也没有推荐官申请数据读取或同意 / 拒绝链。现存 `pkgBase/pages/merchant_promotion_apply` 是企业向 Frog Mini 平台提交推广 / 合作意向的旧业务页，由 `merchant_home` 的旧“合作任务”入口使用；它不是 OPC 针对具体商品申请成为推荐官后供企业审批的页面，后续禁止误复用为推荐官审批页。
- 2026-07-18：推荐官设置栏目删除顶部重复的 `推荐合作` 标题及“推荐资格按商品独立申请、独立生效”说明，原生导航栏 `推荐官设置` 已承担页面标题；下方施工入口本批暂不调整。
- 2026-07-18：客户管理页原生导航栏标题改为随内部栏目切换：客户栏目保持 `客户管理`，推荐官栏目显示 `推荐官设置`。推荐官设置同步登记为 `base.referrer_management / building / release_enabled=false`，开发环境保留施工入口，正式环境后续必须隐藏未开放栏目。
- 2026-07-18：建立统一 `FEATURE_BUILD_REGISTRY.md`。以后所有未完成入口不再只靠页面文案记忆，而是登记 `feature_key / build_status / release_enabled / 真实入口 / 剩余工作`；开发环境可以显示“功能搭建中”，正式提审与发布环境必须隐藏 `release_enabled=false` 的整个入口。施工状态和正式开放状态分离，禁止用一个开关把半成品误带入正式版。首项已登记 `base.member_management`。
- 2026-07-18：客户管理第一层暂时关闭 `会员管理` 对外入口。点击后保留按压与震动反馈，并提示“功能搭建中”，不再进入会员等级设置页；已完成的动态等级、真实订单 / 活动聚合、自动等级计算及折扣规则配置代码全部保留，`app.json` 页面注册也保留，作为后续接通云端等级持久化、商品会员价、订单优惠快照、支付、退款与分账链的明确续建点。
- 2026-07-18：复核会员等级与折扣真实运行链。客户档案当前会按店铺读取 `orders` 与 `fc_offline_activity_orders`，排除取消、关闭、退款、失败、未支付等记录后，汇总已支付购买次数、活动参与次数和累计实付金额，并在打开客户档案时按等级规则即时计算等级；该等级目前属于动态聚合结果，尚未形成支付成功后持久化更新客户等级的统一事件链。会员折扣当前仅完成 `fc_store_member_rules.levels[]` 配置保存和规则转换，商品详情、购物车、订单创建、支付金额、优惠快照、退款及分账均未消费该折扣字段，因此打开开关目前不会让客户在支付时实际享受折扣，也不存在可核销的“折扣码”。
- 2026-07-18：会员等级设置中的折扣开关标题由 `会员折扣` 改为 `开启会员折扣`；说明删除与开关语义重复的“可选”，现显示为“仅适用于本企业自营商品”。折扣字段和适用范围逻辑不变。
- 2026-07-18：会员升级条件暂时移除 `有效互动`。该指标当前只是重复合并购买与活动参与，和下方两项含义重叠；页面不再展示，等级规则读取、保存和自动升级转换统一把 `min_valid_actions / minActionCount` 置为 `0`，避免历史旧值继续暗中影响升级。当前保留购买次数、活动参与、累计消费三项，字段仅作兼容保留。
- 2026-07-18：会员等级的 `升级条件` 改名为 `升级条件设置`，当前保留的三项条件由双列改为逐项单行：左侧展示条件名和真实统计口径说明，右侧使用加深 `2rpx` 边框的数值输入框及 `次 / 元` 单位。购买次数说明为成功支付订单，活动参与和累计消费分别说明企业活动次数及商品 / 活动累计实付金额。
- 2026-07-18：调整会员等级名称字段对齐方式：`等级名称` 标签独立左对齐，下一行将等级标记与名称输入框横向并列；未保存的新配置不再把 `新客` 作为深色已填值，而改为浅灰 `例如：新客` placeholder，用户实际输入后才显示深色。保存时留空仍按默认名称 `新客` 处理。
- 2026-07-18：删除会员等级设置页重复的 `自定义会员等级` 分区标题及其占位留白；页面在自动升级分隔后直接进入第一级设置，等级增删、条件和折扣逻辑不变。
- 2026-07-18：纠正动态会员等级首版对 V1 的错误简化。按用户确认，V1 也必须保留与后续新增等级相同的升级条件，不显示“基础等级无需条件”；自动升级开启时 V1-V5 每一级都必须至少设置一项当前有效条件。等级增删和可选自营商品折扣结构不变。
- 2026-07-18：会员等级设置按本轮业务口径改为动态等级。新配置和未修改的旧固定 V1-V5 模板只显示一个不可删除的 V1 等级（默认新客并保留完整升级条件），企业可按需添加 V2-V5，也可删除 V2 以上等级；自动升级开启时，每个等级必须至少设置一个升级条件。每级新增可选会员折扣，折扣范围固定记录为 `self_operated_goods`，未开启折扣时只用于客户分层；页面明确提示合作推荐商品不适用。本批已将折扣配置写入 `fc_store_member_rules.levels[].discount_enabled / discount_rate / discount_scope` 并向客户等级规则转换结果透出，但暂未接入商品详情、下单、退款和分账价格计算，避免未完成订单快照前形成账实差异。
- 2026-07-18：会员等级设置页顶部自动升级区域删除解释文字，只保留 `自动升级` 标题与开关，并同步收紧设置行高度和上下内边距；自动计算开关及保存逻辑不变。
- 2026-07-18：会员等级设置页取消等级规则卡外层左右留边。浅绿等级列表继续横向铺满，V1-V5 白色规则卡改为通屏宽度并移除左右边框和外圆角，卡内仍保留与页面一致的 `36rpx` 安全内边距；双列升级条件和等级名称输入框因此获得更多有效宽度，字段及保存逻辑不变。
- 2026-07-18：资料主页推荐展示架的数值价格统一显示为 `RMB 8` 格式；兼容原始纯数字、`¥ / ￥ / RMB / CNY / 元` 前后缀并避免重复货币符号，免费等非数字文案保持原样。仅改变前台展示，不修改商品价格字段、币种或结算逻辑。
- 2026-07-18：纠正企业公开主页推荐展示架标题。该区域无论被访问主体是普通用户、OPC 还是企业，内容性质都属于推荐展示架：本人显示 `我推荐的宝藏`，他人显示 `TA推荐的宝藏`；仅右侧动作按主体区分，企业为 `进入店铺`，普通用户 / OPC 为 `查看更多`。商品清单分流逻辑不变。
- 2026-07-18：修复他人资料主页 `查看更多` 的主体和商品清单错误，并按身份分流。原入口错误传入当前查看者 `fcId`，现携带被访问主页真实 `personal / entity / store` 主体类型及主体 ID。普通用户 / OPC 进入个人公开推荐清单，合并主页展示位与本人额外公开推荐的宝藏；企业 / 店铺进入其商品店铺，展示该主体审核通过且公开在售的自营商品，并合并企业公开展示架中的非自营合作推荐商品。两类清单均按商品 / 活动去重，并保留原有大图双列 / 横向列表切换。企业本人后台原有自营 / 合作推荐管理结构不变。
- 2026-07-18：企业会员等级设置页按统一内容分隔原则完成第二轮 UI 收口。`自动升级` 保持独立白色设置区；其下使用欧碧 `#EAF8E2` 横向分隔带区分等级规则；等级标题与规则提示保持白底说明区；V1-V5 改为置于浅绿间隔底上的独立白色规则卡，移除卡片阴影并加强轻边框，避免自动设置、规则说明和五个等级表单视觉糊成一整块。会员条件、权益字段、云端读取和保存逻辑不变。
- 2026-07-18：纠正资料主页浅绿顶部衔接方式。导航与身份信息之间原有 `24rpx` 布局间距恢复保留，避免头像 / LOGO 和主体名称被固定导航覆盖；该间距改用欧碧 `#EAF8E2` 填充，而不是删除间距或由固定导航覆盖。同步移除 OPC / PARTNER 身份卡原有的大范围绿色投影，解决卡片周围出现异常浅色矩形阴影的问题。资料统计数值改为纯黑粗体，三条统计分隔线改为清晰深色；主页面纵向 `scroll-view` 关闭系统滚动条，去除真机上下滑动时右侧出现的竖线。浅绿身份区与下方白色内容区改为白色内容层向上叠合，并增加左右上角弧度，形成清晰、柔和的页面转场。宝藏展示架空位不再复用身份区浅绿，改为杏奶白、空雾蓝、藤雾紫三种低饱和基础蜡笔色循环显示，真实商品图片保持不变；他人访问公开主页时，空展示位只保留色块，不显示“空”字与内部圆圈，主页主人仍保留空位提示用于管理。
- 2026-07-18：个人 / 企业资料主页顶部进一步调整为完整浅绿身份区。从状态栏与顶部导航开始，到头像 / LOGO、名称、资格徽章、OPC / PARTNER 身份卡及信任值、推荐值、粉丝、关注数据结束，统一使用欧碧 `#EAF8E2`；取消身份卡外重复的浅绿圆角框，保留卡片 `24rpx` 内缩，使深色身份卡直接突出在连续浅绿背景上。推荐宝藏及以下内容切回白底。
- 2026-07-18：个人 / 企业资料主页身份卡完成浅绿托底试版。顶部导航、头像 / LOGO、名称、资格徽章及信用数据继续保持白底；仅在 OPC / PARTNER 身份卡外增加欧碧 `#EAF8E2` 托底、`24rpx` 四周留白、轻边界和内层高光，深色企业卡与个人卡素材本身不改色，避免深绿色卡片与未来深色主页背景融合，并让身份卡成为顶部唯一的大面积视觉核心。
- 2026-07-18：修复客户管理第一层“会员管理”作为最后一张选中卡片时底部边框缺失的问题。原因是最后一行通用边框规则覆盖了选中态的边框表现；现选中卡片明确使用四边完整的 `2rpx #008F55` 边框，并为最后一张卡片单独保持绿色底边，全部客户和会员管理的选中态规格统一。
- 2026-07-18：统一企业客户管理中“推荐官”与“客户”两个分类的入口层级。推荐官申请、按商品管理、按推荐官管理、推荐官协作群不再共用一个连体列表框，改为与客户页一致的四张独立轻卡片，使用 `18rpx` 间距、轻边框、圆角、淡阴影和按压反馈；推荐资格规则、状态文案及待接入提示不变。
- 2026-07-18：修复企业主页已显示新 LOGO、再次进入基础设置却退回文字占位的问题。根因是 `merchant-cloud-service.getMerchantProfile()` 在当前主体为 ENT 时直接返回由身份快照临时生成的资料，没有继续读取同一 ENT-ID 已保存到 `fc_merchants` 的完整经营资料；现企业主体会先按当前主体读取云端经营资料，再与身份基础资料合并，LOGO、封面、店铺名称及其他设置可在重新进入页面时正确回填，且查询仍锁定当前主体 ID。
- 2026-07-18：修复个人 / 企业资料主页“商品”分类商品封面不是正方形并发生裁切的问题。原商品卡图片高度固定为 `260rpx`，与响应式双列卡片宽度不一致；现增加按卡片宽度 `1:1` 撑开的正方形媒体容器，商品图片和空态均完整占据该方形区域，卡片列表、商品跳转和图片 `aspectFill` 展示逻辑不变。
- 2026-07-18：修复个人 / 企业资料主页内容分类栏吸顶触发明显滞后。原逻辑只依赖页面初次测量的固定滚动阈值，异步资料和内容模块完成布局后锚点位置可能变化；现保留初始阈值作为即时判断，并在滚动时节流读取标签锚点的实时屏幕位置，以锚点是否到达原生导航栏下沿决定吸顶和释放，同时动态校正阈值。标签内容、分类切换和固定栏样式不变。
- 2026-07-18：个人版与企业版资料主页统一加入浅绿内容分区。真实运行页仍为共用的 `pkg/base/hunter_center`：身份数据与推荐宝藏、推荐宝藏与个人/企业简介、简介与下方商品/贴纸/活动/任务/合作内容区之间，统一使用欧碧 `#EAF8E2` 横向分隔带；保留原页面数据、身份切换、宝藏管理、简介入口、内容分类和底部导航逻辑不变。
- 2026-07-18：企业资料主页名称下方的 `已认证` 文字改为可扩展的资格徽章栏。企业认证通过时显示翠微绿 `#00B86B` 实心盾牌对勾 SVG，不再显示“已认证”文字；徽章栏支持后续横向追加能力、服务和平台资格徽章。审核中、需补充、未通过仍保留状态文字，避免把未获得的资格误画成徽章。素材放在主包 `/images/profile-badges/` 以保证真机加载。
- 2026-07-18：企业功能选择的 `基础设置` 入口接入用户提供的实心齿轮 SVG，素材放在主包 `/images/merchant-menu/`，使用统一中性深灰 `#3C4654`、`46rpx` 尺寸和 `30rpx` 图文间距；企业基础资料页面跳转逻辑不变。
- 2026-07-18：企业功能选择的 `商务合作` 入口接入用户提供的实心扩音器 SVG，用于表达企业发布合作需求、对外招募和商务沟通；素材放在主包 `/images/merchant-menu/`，使用统一中性深灰 `#3C4654`、`46rpx` 尺寸和 `30rpx` 图文间距，原商务合作页面跳转不变。
- 2026-07-18：企业功能选择的 `收入资产` 入口接入用户提供的实心资产流转 SVG，素材放在主包 `/images/merchant-menu/`，使用统一中性深灰 `#3C4654`、`46rpx` 尺寸和 `30rpx` 图文间距；收入中心跳转与企业资质校验逻辑不变。
- 2026-07-18：企业功能选择的 `客户管理` 入口接入用户提供的“客户 + 编辑”实心 SVG，素材放在主包 `/images/merchant-menu/` 以保证真机加载，使用统一中性深灰 `#3C4654`、`46rpx` 尺寸和 `30rpx` 图文间距；客户管理跳转逻辑不变。
- 2026-07-18：修复企业功能选择商品组三枚 SVG 在开发者工具可见、真机不可见的问题。根因是 `hunter_center` 位于 `pkg` 分包，却跨分包读取 `pkgBase/assets`，开发工具兼容但真机不加载；三枚 SVG 已迁移到主包公共目录 `/images/merchant-menu/`，WXML 同步改用主包路径，并删除原 `pkgBase` 重复素材。继续使用 SVG，不转 PNG，不增加位图容量。
- 2026-07-18：企业功能选择的商品组三个入口图标完成首轮统一：发布商品使用孵化图标、商品管理使用打开的商品箱、查看订单使用订单卡，均为用户选定的实心 SVG，统一显示 `46rpx`。按用户要求暂不使用模块彩色，三枚图标统一改为中性霁蓝深灰 `#3C4654`；图标与文字间距拉开至 `30rpx`，三项文字保持同一左起线。
- 2026-07-18：企业功能选择菜单进一步增强分组感。参考用户提供的商品详情页模块分隔方式，在商品、经营、合作、设置以及退出登录之间加入横向铺满内容区的浅品牌绿分隔带，颜色使用欧碧 `#EAF8E2`；各组内部继续保持白底和细线列表，不增加悬浮卡片或深色块。
- 2026-07-18：企业功能选择菜单按真实经营场景重新分组。`商品`组保留发布商品、商品管理、查看订单；`经营`组放客户管理、收入资产（原会员店收入）；删除合作任务入口及其动作映射；`合作`组将经营指南改为商务合作并保留原业务页面；`设置`组仅放基础设置；退出登录独立放在菜单最底部。当前只修改真实运行的 `hunter_center` 企业菜单，旧 `merchant_home` 副本待主链确认后另行盘点退场。
- 2026-07-18：按用户要求删除会员等级设置页顶部整块说明卡（`给不同客户设置不同等级 / 自动分层说明 / 默认 V1-V5 状态`），并清理对应样式；页面现在直接从 `自动升级` 设置开始，不保留空白占位，等级与保存逻辑不变。
- 2026-07-18：企业会员等级设置页完成第一轮 UI 收口。保留自动升级、V1-V5 四项任一达标条件、权益说明和云端保存逻辑不变；移除米色整页背景、英文角标、粗黑描边、硬阴影和亮绿色大按钮，改为白底大留白、浅绿说明区、轻设置行、白色等级卡、统一灰绿输入框、小型深绿等级标记及底部深绿通栏保存按钮。
- 2026-07-18：增强企业客户管理底部 `客户 / 推荐官` 双入口的清晰度。底栏高度增至 `122rpx`，加深顶部边界并增加轻托底阴影；两项之间加入竖向分隔线，图标放大至 `50rpx`、文字放大至 `27rpx`、未选中灰色加深。选中项增加浅绿整块底色和顶部翠微绿指示条，不再只靠微弱文字颜色区分。
- 2026-07-18：企业客户管理底部 `推荐官` 入口替换为用户提供的“个人 + 商品目录”实心 SVG，新增灰色未选中版和翠虬深绿选中版 Base 本地素材。至此客户管理底部两个入口统一为同尺寸双色 SVG，不再使用 CSS 自绘图标或圆圈荐字。
- 2026-07-18：企业客户管理底部 `客户` 入口替换为用户提供的多人客户 SVG，新增灰色未选中版和翠虬深绿选中版两份 Base 本地素材；保留原 `客户 / 推荐官` 切换、文字和按压反馈不变。
- 2026-07-18：继续收口企业客户管理第一层入口。修正 `客户数据分析` 与 `全部客户` 共用同一跳转的错位逻辑：数据分析按既定范围暂不开发，点击仅提示正在搭建；只有 `全部客户` 进入真实客户列表。`会员管理` 和底部 `推荐官` 分类不受影响。
- 2026-07-18：已通过 CloudBase CLI 直接清理开发期旧藏宝箱数据。云环境 `cloud1-8gi8g015cd3ae8de` 的 `fc_user_profiles` 清理前有 2 条资料包含藏宝展示架 / 仓库及关联字段，批量清空 `treasure_showcase_slots / treasure_storage_slots` 并移除旧藏宝店名、主体锚点和容量字段后，二次统计有效旧数据为 0。账号、身份、企业、商品和订单未删除。同步将藏宝展示即时缓存键升级为 `fc_treasure_showcase_sync_cache_v2`，避免开发者工具旧本地缓存重新回填云端已清空内容。
- 2026-07-18：修复个人主体与企业主体展示架串数据的重大错误。藏宝箱保存新增 `treasure_subject_type / treasure_subject_id` 主体锚点，本地即时同步缓存同步记录主体类型；个人主页读取展示架时必须同时匹配个人主体，并且展示商品必须真实存在于该个人自己的 `treasure_storage_slots`，否则按空位处理。企业 / 店铺展示架继续按当前 ENT-ID / STORE-ID 独立读取，自营商品不再因为同一操作人而回落到个人 FC-ID。历史已错写的企业商品会立即从个人主页隐藏，个人下一次保存藏宝箱时会按隔离后的槽位覆盖清理。
- 2026-07-18：继续收紧企业经营数据主体隔离。`goods-cloud-service` 在当前身份为 ENT / STORE 时只按当前主体 ID 查询商品，关闭“查不到企业商品就回退 operator FC-ID”和本地旧商品合并，并对按 ID 编辑商品增加当前主体所有权校验；`merchant-member-service` 的企业活动客户来源也关闭操作人 FC-ID 回退，只按当前店铺 / 企业活动归集。个人旧商户兼容仅保留在非企业当前身份路径。
- 2026-07-18：完成本批主体归属审计：企业订单页、企业收入汇总和客户档案当前均按 `store_id / merchant_id / merchant_store_id` 锁定当前 STORE / ENT 主体，没有使用操作人 FC-ID 作为归属回退；`operatorFcId / operatorOpenid` 仅保留在企业身份发现、授权和操作审计用途。仍存在的旧 `fc_id / owner_fc_id` 商户字段只作为历史会员店迁移兼容，后续迁移时不得重新用于 ENT / 个人之间的数据归属。
- 2026-07-18：入口启动画面中间主标语 `为我们的信念一跃` 增加轻微 `4rpx` 字间距，并用同值首行缩进保持视觉居中；字号、位置、淡出动画和入口逻辑不变。
- 2026-07-17：提高入口启动画面底部 `OPC轻创业社区` 的可读性；字号从 `24rpx` 放大到 `30rpx`，行高调整为 `42rpx`，字重提升到 `600`，增加 `8rpx` 字间距并略微提高白色对比度。启动流程、动画和入口逻辑不变。
- 2026-07-17：修复从主导航“更多”抽屉进入个人 / 企业资料主页后底部主导航消失的问题。根因是 `hunter_center` 属于分包普通页面，清理旧复制导航后不会由微信自动挂载 tabBar；现改为该页查看自己时直接复用唯一的 `/custom-tab-bar/index` 组件并选中第五项，访问他人主页不显示，设置全屏态暂时隐藏。资料正文补齐主导航与安全区留白；未恢复任何旧导航代码，切换其他四个模块继续走主核心导航。
- 2026-07-17：统一 Treasure `找商品` 与 Radar `找活动` 首屏顶部工具栏基准。两边现在统一使用顶部 `32rpx`、左右 `26rpx`、搜索框 / 操作按钮高 `82rpx`、按钮宽 `82rpx`、组间距 `14rpx`、按钮间距 `12rpx`、`3rpx #4C8045` 边框和 `14rpx` 圆角；移除 Treasure 组件额外右下内边距，并把 Radar 票券图标收口到与 Treasure 功能图标一致的 `48rpx`，减少模块切换时的上下和横向跳动。
- 2026-07-17：继续按角色蜡笔色卡精确调整底部导航：`做任务` 从金桂黄改为琥珀橙 `#E9A23B`，最后一项 `更多` 从藻影青改为石青蓝 `#3E82D8`；选中图标与文字同步换色，业务路由和抽屉逻辑不变。
- 2026-07-17：底部第四项 `做任务` 的选中图标和文字从蓝墨紫改为金桂黄 `#D7B53A`；当前前三项及任务项依次为爪印紫、太阳红、合作粉、任务黄，第五项更多仍为藻影青，导航逻辑不变。
- 2026-07-17：调整主核心底部导航前两项选中色：`找商品`爪印从朱柿红改为蓝墨紫 `#6E5AA6`，`找活动`太阳改用原爪印的朱柿红 `#E95A4F`；图标与文字同步换色，其他三项和全部导航逻辑不变。
- 2026-07-17：Radar 首页右上角“活动票夹”图标从眼睛扫描框替换为用户提供的星标票券 SVG，入口语义与活动票券更一致；保留原 `handleMyRadarTap`、待处理 / 已完成状态角标、按压和震动逻辑，仅替换本地图形素材。
- 2026-07-17：Treasure 首页右侧购物车图形替换为用户提供的实心礼物盒，并将该入口前台无障碍名称收口为 `宝藏盒`；保留原 `handleCartTap → cart` 事件、数量角标、按压和震动，底层购物车 / 结算逻辑不变。本批不批量修改其他页面的购物车文案。
- 2026-07-17：Radar 首页右上角“活动票夹”从旧 WXSS 自绘票券替换为用户提供的眼睛扫描框 SVG；保留原 `handleMyRadarTap` 点击入口、按压反馈以及待处理 / 已完成状态红点，仅替换图形并统一为瑾瑜黑。
- 2026-07-17：Treasure 首页顶部扫码按钮替换为用户提供的扫描框 SVG，真实运行组件为 `components/treasure-top-bar`；移除旧多层 WXSS 自绘扫码结构，保留原按钮尺寸、按压、震动和 `handleScanTap → scan` 事件链。
- 2026-07-17：底部第一项 `找商品` 从普通购物袋替换为用户提供的实心爪印 SVG，用“寻宝足迹”强化探索感和图标个性；未选中使用深灰 `#7B8490`，选中使用朱柿红 `#E95A4F`，文字和导航逻辑不变。
- 2026-07-17：底部第五项 `更多` 从普通用户圆形图标替换为用户提供的实心UFO SVG，增强平台入口的个性与记忆点；未选中使用深灰 `#7B8490`，选中使用藻影青 `#3F8F6B`，“更多”抽屉及跳转逻辑不变。
- 2026-07-17：按用户选择，底部第三项 `找合作` 从握手图标替换为眼睛 SVG；未选中使用深灰 `#7B8490`，选中使用露莓粉 `#E978A7`，文字和导航逻辑不变。
- 2026-07-17：按用户最终选择，底部第二项 `找活动` 从徽章形图标替换为太阳 SVG；未选中使用深灰 `#7B8490`，选中继续使用金桂黄 `#D7B53A`，文字和导航逻辑不变。
- 2026-07-17：底部第四项 `做任务` 从线性文件勾选改为用户提供的实心任务板 SVG，使视觉重量与前三个面性图标一致；未选中为深灰 `#7B8490`，选中为蓝墨紫 `#6E5AA6`，导航逻辑不变。
- 2026-07-17：主核心五个底部入口启用原“角色蜡笔8色”的模块识别色：`找商品=朱柿红 #E95A4F`、`找活动=金桂黄 #D7B53A`、`找合作=露莓粉 #E978A7`、`做任务=蓝墨紫 #6E5AA6`、`更多=藻影青 #3F8F6B`。未选中仍统一深灰，选中时图标与文字同步使用模块色，兼顾统一感和模块记忆。
- 2026-07-17：底部第二项 `找活动` 更换为用户提供的太阳 / 徽章 SVG；未选中使用深灰 `#7B8490`，选中使用原角色主色金桂黄 `#D7B53A`。其余四个导航图标及跳转逻辑不变。
- 2026-07-17：确认并清理 Base 分包内长期遗留的第二套底部导航。删除 `hunter_center`、`merchant_home`、`merchant_store_list` 三个页面各自复制的旧 `base-tabbar` WXML、数据列表、点击处理器和 WXSS；`hunter_center` 同步移除重复 `more-drawer` 组件注册及旧底栏占位。主核心 `custom-tab-bar` 成为唯一底部导航与“更多”抽屉入口；同时移除主导航对五张旧像素 PNG 的兼容引用，并在确认无调用后删除旧文件。分包业务页不再自行绘制另一套导航。未改页面业务数据与云端逻辑。
- 2026-07-17：主页面“更多”抽屉四个入口前的淡色块改回项目原“角色蜡笔8色”体系：`我=石青蓝 #3E82D8`、`OPC=孔雀绿 #1FAD83`、`合作伙伴=金桂黄 #D7B53A`、`更多内容=蓝墨紫 #6E5AA6`，增强入口区分度；抽屉结构与跳转逻辑不变。
- 2026-07-17：收紧主核心底部导航高度与图标文字间距；去框后遗留的透明图标容器从 `76rpx` 缩至 `68rpx`，图标本体继续保持 `58rpx`，标题由 `top: 72rpx` 上移至 `62rpx`，导航内容高度从 `112rpx` 降至 `100rpx`。共享“更多”抽屉同步使用新避让高度，避免再次遮挡。
- 2026-07-17：修复主页面第五项“更多”抽屉底部被新版文字导航栏遮挡的问题；共享 `more-drawer` 的 tabbar 变体底部避让从旧固定 `128rpx` 改为与当前导航一致的 `112rpx + safe-area-inset-bottom`，遮罩边界同步调整。抽屉内容、点击和跳转逻辑不变。
- 2026-07-17：按用户提供的用户圆形 SVG 替换底部第五个 `更多` 图标；生成本地深灰未选中版与翠微绿选中版。至此五个主导航入口均已使用用户提供的新图形，并统一为无方框、未选中深灰、选中翠微绿的双色状态。
- 2026-07-17：按用户提供的文件勾选 SVG 替换底部第四个 `做任务` 图标；生成本地深灰未选中版与翠微绿选中版，并接入统一双色切换机制。其他导航和模块逻辑不变。
- 2026-07-17：按用户提供的握手 SVG 替换底部第三个 `找合作` 图标；生成本地深灰未选中版与翠微绿选中版，并接入统一双色切换机制。其他导航和模块逻辑不变。
- 2026-07-17：按用户提供的日历 SVG 试换底部第二个 `找活动` 图标；生成本地深灰未选中版与翠微绿选中版，并接入与第一项相同的双色切换机制。其他导航和模块逻辑不变。
- 2026-07-17：按用户提供的 MIT 购物袋 SVG 先试换底部第一个 `找商品` 图标；生成本地深灰未选中版与翠微绿选中版，第一项按选中状态直接切换两份 SVG，其他四项暂时保持原图，便于先确认尺寸和视觉方向。未改导航跳转逻辑。
- 2026-07-17：主核心底部导航视觉改为双色状态；复用现有五个透明 PNG 轮廓，未选中统一深灰，选中统一翠微绿 `#00B86B`，文字同步变绿；删除原选中方框、白底和硬阴影，仅保留轻微图标放大及原按压反馈。未新增图片素材，不改变导航和“更多”抽屉逻辑。
- 2026-07-17：主核心底部导航补齐轻创业场景名称，五个入口依次显示 `找商品 / 找活动 / 找合作 / 做任务 / 更多`；标题改为 WXML 固定渲染。真机复测确认问题来自底栏固定高度与 `safe-area-inset-bottom` 共用盒模型，安全区从内容高度中继续扣除；现改为 `112rpx 内容高度 + 底部安全区` 的总高度，图标恢复原 `58rpx` 清晰尺寸和 `76rpx` 选中容器。二次截图显示标题只露出底部笔画，进一步把标题改为相对每个入口绝对定位在 `top: 72rpx`，使其脱离纵向弹性布局并避开系统安全区遮挡。未更换图标素材，不修改五个业务模块内部逻辑、路由注册或云端数据。
- 2026-07-17：修复主核心底部导航第五项“更多”抽屉在连续切换模块后立即缩回或点击无效的问题；根因是抽屉出现后同一次触摸可能继续命中新插入的遮罩层，随即触发关闭，同时旧时间防抖又吞掉后续点击。`custom-tab-bar` 改为短时开合状态锁和抽屉初始遮罩保护，补齐切换模块、进入抽屉页面及组件销毁时的状态清理；第五项再次点击现在可明确关闭抽屉。未修改五个模块业务页、路由注册或云端数据。
- 2026-07-17：企业基础设置页补回底部保存入口；`merchant_profile` 私有编辑态新增底部通栏 `保存设置` 按钮，直接绑定现有 `handleSave` 完整保存链路，并为页面正文增加底部安全留白，避免填写后没有明确保存动作。未新增云字段或修改保存规则。
- 2026-07-17：区分推荐宝藏展示格入口与 `管理` 入口；从展示架某一格进入仓库时，导航标题改为 `选择展示宝藏`，页面显示 `正在选择第 N 个展示位` 提示，并支持选择空白位保持该展示位不展示。`管理` 入口仍进入总仓库，用于切换自营 / 合作推荐、调整展示勾选和列表视图。
- 2026-07-17：仓库&宝藏店页面移除重复店名修改入口；该页不再显示 `xxx的宝藏店 / 修改` 行，店铺名称修改统一回到企业基础设置等外部入口，仓库页聚焦商品选择与展示架管理。
- 2026-07-17：微调公开主页访客行动按钮选中感；`加入关注` 加回浅绿底色，`已关注` 使用更明确的浅绿选中底，小纸条保持轻底，避免按钮过淡不像可点击区域。
- 2026-07-17：修复资料主页推荐宝藏渲染中断；`hunter_center` 的推荐官角标判断调用了缺失的 `normalizeLower`，导致 `loadTreasureShowcaseSlots` 报错并停止渲染展示架。已补齐 `normalizeLower`，展示架可继续解析 `treasure_showcase_slots`。
- 2026-07-17：继续修复企业推荐宝藏选择后主页仍显示空位；仓库保存展示架成功后写入本地同步缓存，资料主页返回刷新时优先读取同一企业主体 5 分钟内的缓存展示位，避免云端读取延迟或主体 profile 同步不及时导致刚替换仍显示空位。同步保留云端 `fc_user_profiles.treasure_showcase_slots` 为最终主存储。
- 2026-07-17：继续修复企业推荐宝藏替换后主页不显示；企业 / 合作伙伴仓库读写展示架时改为使用当前企业主体 ID（ENT / store / subject）对应的 `fc_user_profiles` 记录，资料主页读取展示架也同步优先读取当前企业主体 ID，避免仓库写到个人 `fc_id`、主页按企业主体展示时读不到。
- 2026-07-17：修复替换推荐宝藏后主页展示架仍不显示的问题；资料主页读取 `treasure_showcase_slots` 时展示位数量兜底从旧 `0` 调整为 `12`，避免旧资料没有 `treasure_showcase_limit` 或值为 0 时，把已经写入的展示位重新当作未解锁空位。
- 2026-07-17：继续修复企业 / 合作伙伴仓库勾选体验；展示勾选改为先本地即时变更，再保存 `treasure_showcase_slots`，保存失败再回退，避免点击后长时间无反馈。同步放大右上角勾选框点击区域，降低点不中的概率。
- 2026-07-17：修复企业 / 合作伙伴仓库商品缺少展示勾选的问题；企业仓库自营 / 合作推荐商品卡补上右上角展示勾选框，展示状态从 `treasure_showcase_slots` 反推。从主页展示架空位进入仓库时，点击企业商品或勾选框会确认替换当前展示位；从普通管理进入时，勾选会放入第一个空展示位，取消勾选会从展示架移除。访客 / 预览只读状态不显示勾选，也不能写入。
- 2026-07-17：推荐宝藏展示架空位方块去圆角；空展示格外框和背景层圆角改为 0，保留内部圆形装饰用于空位识别。
- 2026-07-17：企业公开主页封面卡片圆角收口；企业主体大封面 / 卡背图的 `partner-passport-card / face / back-image` 圆角改为 0，让封面更贴近参考商家主页的硬朗商品展示感。未影响个人 / OPC 卡片。
- 2026-07-17：继续降低公开主页访客行动区视觉权重；`加入关注` 从深绿实底改为白底浅绿边和绿字，`已关注` 改为浅绿底，避免行动按钮在企业主页首屏过于抢眼。未改交互逻辑。
- 2026-07-17：企业 / 公开主页访客行动区视觉微调；`加入关注 / 小纸条` 行增大按钮高度、字号和左右间距，并拉开与数值区、推荐宝藏区的上下距离，让按钮更像独立行动区而不是插入控件。未改关注或小纸条逻辑。
- 2026-07-17：企业 / 公开主页层级调整一轮；访客视角的 `加入关注 / 小纸条` 从推荐宝藏展示架下方移动到数值区下方，让公开主页顺序更接近“身份信息 → 主视觉 → 数据 → 行动按钮 → 推荐内容”的商家主页结构。仅调整 WXML 顺序，不改关注或小纸条逻辑。
- 2026-07-17：修复企业公开主页 LOGO 外框变大但图片仍小的问题；补齐企业 LOGO 内部 `image / letter` 尺寸覆盖，从旧 76rpx 同步放大到 148rpx，避免大头像区域里只显示小图。
- 2026-07-17：继续校准企业公开主页 LOGO 与参考商家主页比例；企业 LOGO 从 120rpx 放大到 150rpx，头部预留高度同步调整到 180rpx，使 LOGO 接近参考图中商家方形 LOGO 的视觉重量。
- 2026-07-17：企业公开主页头部继续参考商家公开主页调整；企业 LOGO 改为 120rpx 方形大图，企业名称与认证信息拆成右侧两行，认证徽标放第二行并保留后续扩展空间。普通用户 / OPC 头部不受影响。
- 2026-07-17：企业公开主页细节调整第一步；只放大企业主体顶部 LOGO，从 78rpx 提升到 96rpx，并通过 `isPartnerSubject` 单独加企业样式，避免影响普通用户 / OPC 头像。
- 2026-07-17：继续做公开主页只读安全检查；修复预览模式从主页进入宝藏店时因目标 FC-ID 等于自己而误回管理态的问题，`hunter_center` 跳转宝藏店时传递 `previewSelfAsVisitor=1`，`treasure_box` 收到后强制按访客视角打开并关闭展示位选择模式。补齐 `treasure_box.saveTreasureSlots / replaceShowcaseSlotWithItem / clearSelectedShowcaseSlot` 的非本人写入拦截，以及 OPC 卡背面上传 / 保存函数的 `isSelf` 防线。
- 2026-07-16：企业基础设置页继续收口；移除 `所在城市` 前台入口，保留旧 `city` 字段兼容历史数据。经营类目弹层补齐 `catchtouchmove` 拦截和固定滚动区域，避免滑动时底层页面滚动。`预览主页` 移到底部单独分组，去掉 `查看别人看到的样子` 说明文案，并在点击预览时写入当前草稿；公开预览无装修模块时默认渲染企业门面卡，避免空白页。
- 2026-07-16：企业基础设置页经营类目口径调整；`经营类目` 不再沿用商品端 `好吃的 / 好玩的 / 好看的` 用户语言，改为正常电商 / 工商经营分类：餐饮美食、食品生鲜、服饰鞋包、美妆个护、家居日用、数码家电、母婴亲子、宠物用品、运动户外、学习培训、本地生活、旅游出行、卡券权益、文化娱乐、企业服务、其他。选择 `其他` 时弹出输入框，可自行填写企业实际经营内容；旧值会在读取时映射到新分类，避免历史数据继续显示旧口径。
- 2026-07-16：优化 Base 资料主页刷新时企业版闪回个人资料的问题；页面首帧初始化改为优先读取本地 `current_active_subject`，如果当前身份是企业 / 店铺主体，直接用企业名称、企业 LOGO、企业 tab、企业菜单和 `切换到个人版` 渲染，再等待云端资料安静刷新，减少每次进入页面时先显示个人版几秒的跳变。
- 2026-07-16：修复企业 LOGO 切页后还原问题；旧经营资料保存服务 `saveMerchantProfile` 支持当前企业主体没有个人 FC-ID 时按 ENT-ID / 操作人 guest 口径写入 `fc_merchants.logo_url`，并保留同步当前 active subject 的 `active_logo_url`。基础设置页上传 LOGO 后改为等待云端保存完成再提示 `LOGO已保存`，避免只本地预览成功但未持久化。
- 2026-07-16：企业基础设置页拆分企业名称与店铺名称；`企业名称` 改为只读展示主体 / 认证名称，`店铺名称` 作为可编辑的对外展示名继续保存到 `shop_name / form.shopName`。默认店铺名称为空时使用企业名称兜底，但用户修改店铺名称不会改变企业主体名称。
- 2026-07-16：Base 资料主页顶部身份切换胶囊颜色调整；`切换到个人版 / 切换到企业版` 改为与企业 `已认证` 徽标一致的浅红底、红色文字风格，仅调整视觉样式，不改变身份切换逻辑。
- 2026-07-13：修正个人版三条线菜单标题误显示企业文案；Base 资料主页设置层标题改为按 `profileSettingsMode` 分流，企业版显示 `企业功能选择`，个人版显示 `设置`。
- 2026-07-13：补齐企业 LOGO 外层同步；`active-subject-service` 支持在当前企业 / 店铺身份中保存 `logoUrl / logo_url`，基础设置页上传并保存企业 LOGO 成功后，会同步写回本地与云端当前 active subject。企业资料主页顶部“店”图标读取 active subject 后可显示新 LOGO，不再只保存到旧 `fc_merchants.logo_url`。
- 2026-07-13：修正企业主页头像入口误入个人头像选择；Base 资料主页顶部图标点击在企业主体下改为进入 `/pkgBase/pages/merchant_profile/merchant_profile` 基础设置，用于修改企业 LOGO。普通用户 / OPC 仍进入个人头像选择页。基础设置页对应字段文案从 `主页头像` 改为 `企业LOGO`。
- 2026-07-13：企业功能选择菜单顺序调整；将 `基础设置` 从经营功能中部移动到 `退出登录` 上方，作为倒数第二项，保留跳转目标 `/pkgBase/pages/merchant_profile/merchant_profile` 不变。
- 2026-07-13：企业 `店铺管理` 收口为 `基础设置`；企业功能选择菜单中 `店铺管理` 改名为 `基础设置`，外层移除单独 `企业资质认证` 入口，改放入基础设置页。`merchant_profile` 页面标题改为 `基础设置`，旧 `STORE MANAGEMENT / 基础资料 / 快捷动作` 卡片式 UI 改为输入框样式行和点击行：对外名称、主页头像、所在城市、经营类目、联系电话、客服微信、预览主页、企业资质认证。名称、城市、类目、电话、微信及头像上传后沿用原 `saveMerchantProfile` 保存链路。
- 2026-07-13：订单列表页按真实电商待办场景收口结构；删除大头部 `MERCHANT ORDER / 商家订单`、筛选 / 管理图标按钮和 `订单看板` 大卡片，顶部只保留搜索框与今日收入小提示，下方直接进入订单状态筛选和订单列表 / 空态。空态文案改为 `暂无订单`，说明改为有买家下单后处理发货、自提和售后。订单读取、搜索、状态筛选、核销和订单操作逻辑未改。
- 2026-07-13：订单列表页 UI 先迁移一轮；`merchant_orders` 去掉米色整页背景、厚黑边、硬投影和旧像素按压感，改为白底、浅绿清晰线框、轻阴影、植物绿状态和深绿主按钮。订单读取、搜索、状态筛选、核销和订单操作逻辑未改。
- 2026-07-13：商品管理页顶部说明文案删除；去掉 `发布、预览、上下架和审核统一在这里处理。` 说明区，并清理对应未使用样式，让页面从搜索框直接开始。
- 2026-07-13：商品管理页底部操作收口；普通商品管理态去掉底部 `返回后台`，只保留通栏 `添加商品`。装修选择模式仍保留 `完成选择` 业务按钮。
- 2026-07-13：商品管理页线条 UI 先迁移一轮；`merchant_onshelf_goods` 去掉厚黑边、硬投影和旧像素按压感，改为白底、浅绿清晰边框、轻阴影、植物绿选中状态和深绿主按钮。商品管理逻辑、状态筛选、上下架、删除、发布入口未改。
- 2026-07-13：商品发布页图文详情编辑层顶部收口；打开图文详情时微信导航栏标题切换为 `图文详情`，关闭后恢复发布页标题。移除编辑层内部重复的返回键、`商品图文` 标题和右上角保存，只保留底部通栏保存按钮，避免双导航和双保存。
- 2026-07-13：商品发布页快递运费设置继续补齐；当快递运费选择 `固定运费` 时，下方显示固定运费金额输入；选择 `满额包邮` 时，下方显示满额包邮门槛输入。新增 `freeShippingThreshold / free_shipping_threshold` 独立字段，避免与固定运费 `deliveryFee / delivery_fee` 混用。
- 2026-07-13：企业版功能菜单文案调整；资料主页三条线进入企业功能菜单后，顶部标题从 `设置` 改为 `企业功能选择`，并去掉列表上方 `企业版` 分组字样，让该页更像经营功能入口而不是普通设置页。
- 2026-07-13：商品发布页快递发货表单调整；将快递发货下的运费、发货范围、发货时效从自由输入改为 picker 选项行，默认 `包邮 / 全国大部分地区可发 / 48 小时内发货`，仅保留不配送地区为可选输入框，提交字段仍复用原 `expressFreight / shippingRegion / deliveryTimeNote / excludedRegion`。
- 2026-07-13：商品发布页奖励类型行视觉对齐；将 `奖励类型` 从左侧拼接 `奖励类型：固定金额` 改为左侧字段名、右侧浅色当前值的结构，与 `发货方式` 行保持一致。
- 2026-07-13：商品发布页到店自提字段调整；删除自提时间说明输入框，将自提地址占位改为 `请输入自提详细地址`，新增 `pickupContactPhone / pickup_contact_phone` 联系电话字段，并在发布校验中要求到店自提必须填写自提详细地址和联系电话。
- 2026-07-13：商品发布页销售设置区域感加强；加深销售设置模块浅绿底色和绿色边框，并加入轻微内边界，让该区域一眼可识别为独立设置区。
- 2026-07-13：商品发布页发货方式摘要收口；发货方式选择行右侧只显示当前选中的方式名称，不再拼接配送范围、费用、交付方式等细节，细节仅在下方展开表单中确认。
- 2026-07-13：商品发布页发货方式文案微调；将发货方式中的 `线上交付` 显示名改为 `线上自动发货`，内部 `online` 类型值不变。
- 2026-07-13：商品发布页发货方式交互再次收口；发货方式不再展示四个大卡片，改回一行 picker 选择项，选中后仅在下方展开对应填写项，保留页面内确认能力但减少销售设置区占用空间。
- 2026-07-13：商品发布页发货方式改为表单内展开；取消发货方式底部弹层，在销售设置区直接显示 `到店自提 / 快递发货 / 同城配送 / 线上自动发货` 四个选项，选中后在下方展开对应输入项，便于发布前直接确认。新增 `onlineDeliveryMethod / onlineUseNote` 字段用于线上自动发货说明。
- 2026-07-13：商品发布页商品分类口径调整；商品分类保留 `好吃的 / 好玩的 / 好看的 / 好用的` 四个通用品类，新增 `省钱卡券`，并将原 `好养的 / 好动的 / 好学的` 调整为 `宠物用品 / 运动健身 / 学习提升`，同时补充 `本地生活 / 虚拟服务`，发布页提交的 `form.category` 将按新名称保存。
- 2026-07-13：商品发布页分类弹层可读性增强；放大商品分类弹层中的分类名称、说明文字和勾选符号，并增加分类卡片高度与内边距，让分类内容更清楚易读。
- 2026-07-13：修复商品发布页商品分类弹层滚动穿透；分类弹层打开后遮罩和面板拦截 `touchmove`，分类面板使用固定高度并让内部 `scroll-view` 独立滚动，避免滑动分类选项时底层发布商品页面跟着滚动。
- 2026-07-13：企业版设置菜单顺序微调；将 `企业资质认证` 从企业版设置第一项移动到 `退出登录` 上方，降低低频资料修改入口的视觉优先级，保留发布商品、商品管理、订单、店铺等常用经营入口在前。
- 2026-07-13：商品发布页底部表单间距继续调整；销售设置中的奖励类型和奖励金额从左右双列改为上下两行，并拉开溯源输入框、图文详情入口和底部固定操作栏之间的距离，避免底部区域挤在一起。
- 2026-07-13：商品发布页上传商品图区域放大；将横向图片格从小尺寸放大到约一屏显示两个半，提升上传后商品图预览可见性，同时同步放大上传按钮文字和计数。
- 2026-07-13：商品发布页统一输入框占位规则；新增通用 `focusedField`，主表单、发货设置弹层和图文编辑输入项在获得焦点时隐藏 placeholder，失焦后恢复；同时补齐价格 / 库存双列输入组与商品规格之间的下方留白。
- 2026-07-13：商品发布页价格和库存移出设置弹窗；主表单直接显示 `价格 / 库存` 两个输入框，直接写入 `form.price / form.stock`，发布前无需再进入二级面板确认。旧价格库存弹窗逻辑暂保留但主表单不再调用。
- 2026-07-13：商品发布页溯源区文案修正；将原 `商品详细图文` 分区标题改为 `溯源`，下方输入框占位提示改为 `一句话介绍产品优势`，避免和后续图文详情入口重复。
- 2026-07-13：商品发布页分区标题微调；`销售设置` 标题改为居中展示，`商品图文` 改为 `商品详细图文` 并居中，强化两个下方区域的分区标题感。
- 2026-07-13：商品发布页销售设置区增加浅底色区域；将 `销售设置` 和可见范围、发货方式、奖励配置包成独立浅绿底区域，强化其作为重要规则区的分组感。
- 2026-07-13：商品发布页主表单框线和留白加强；将主输入框 / 选择框边框统一加深，并拉开商品名称、价格库存、规格、分类等字段之间的垂直间距，参考输入表单的清晰分隔感。
- 2026-07-13：商品发布页主表单继续输入框化；将 `商品规格 / 奖励类型 / 奖励金额 / 溯源` 等外部字段名收到输入框或选择框内部，并统一加深主表单框线，减少标签堆叠。
- 2026-07-13：商品发布页继续减标题；去掉首屏 `基础信息` 分组标题，保留价格库存、规格、分类等字段，让发布表单更直接。
- 2026-07-13：商品发布页商品名称输入框交互微调；点击进入商品名称输入框时隐藏占位提示，失焦后恢复 `请输入商品名称` 提示，减少输入时的视觉干扰。
- 2026-07-13：商品发布页商品名称输入框微调；占位文案改为 `请输入商品名称`，并加深商品名称输入框边框，让首屏主输入项更明显。
- 2026-07-13：商品发布页首屏继续收口；将上传商品图移动到最上方，去掉 `商品名称 / 商品图片` 两个显性标题，商品名称输入框加高，让首屏更像直接填写的发布表单。
- 2026-07-13：商品发布页表单继续减字；基础信息、销售设置、商品图文区去掉大卡片感和多余说明文字，改成“分组标题 + 独立输入框 / 选择框”的表单样式。选择类字段仍沿用原面板 / picker 逻辑，只调整视觉层级。
- 2026-07-13：商品发布页商品图片区继续简化；去掉商品图片外层大卡片和说明小字，只保留横向滑动的小图片框。图片上传位按顺序出现，满屏后可横滑继续查看 / 添加；商品图上限从 10 张收口为 6 张，并同步 JS 上传限制。
- 2026-07-13：商品发布页商品名称区继续简化；去掉商品名称输入框外层卡片和内部字段套层，改为 `商品名称` 标题下方直接放一个清晰边框输入框。字段绑定、输入事件和发布逻辑未改。
- 2026-07-13：继续调整商品发布页首屏边界；将原 `图片和标题` 混合区拆成 `商品名称` 与 `商品图片` 两个独立区块，商品名称上移为页面第一个输入卡片；商品图片单独成卡。同步加深卡片边框、输入框边框和内容分割线，增强页面分区感。发布逻辑和 JS 提交流程未改。
- 2026-07-13：商品发布页先做一轮 UI 风格迁移；只调整 `merchant_goods_publish` 的页面标题和 WXSS，去掉旧像素网格背景、厚黑边、硬阴影和旧绿色按钮，改为白底、轻线框、植物绿主按钮、柔和卡片和轻按压反馈。发布商品的 WXML 结构、字段、事件和 JS 提交流程未改。
- 2026-07-13：取消旧“必须先开通商户 / 会员店”访问门槛；`merchant-cloud-service` 在当前 active subject 为企业主体时，直接用 ENT-ID 生成兼容经营 profile，不再要求先创建 `fc_merchants` 旧会员店记录。商品发布、商品管理、订单、收入、店铺资料和公共 merchant access guard 的身份判断同步允许企业主体进入。当前未写入云数据库，只是让旧经营模块按企业主体打开。
- 2026-07-13：按新企业主体口径先迁移经营入口；企业版资料主页三条线菜单新增并接入旧会员店后台入口：`发布商品 / 商品管理 / 查看订单 / 店铺管理 / 会员管理 / 合作任务 / 经营指南 / 会员店收入`。其中 `店铺管理` 不再进入 `merchant_store_list` 选择会员店页，先改为进入旧 `merchant_profile` 店铺资料页。旧后台页面内部仍可能把缺少店铺资料引导到 `merchant_store_list`，后续逐模块继续收口。
- 2026-07-13：临时接回企业版设置页 `店铺管理` 旧接口用于复查；`partnerStores` 从企业资料主页跳转改回 `/pkgBase/pages/merchant_store_list/merchant_store_list`，并移除旧店铺列表页 `onLoad / onShow` 中强制重定向回企业资料主页的截断逻辑。当前只是恢复旧会员店界面供讨论，不代表新经营主链重新改回会员店模式。
- 2026-07-12：只读复查企业版设置页 `店铺管理` 旧逻辑；当前入口 `partnerStores` 已重定向回企业资料主页，旧 `merchant_store_list / merchant_store_create / merchant_home` 仍保留 ENT 下创建 / 选择 / 激活 `fc_merchants` 会员店的历史链路，商品后台、旧商户主页等仍大量按 `store_id / merchant_id` 读取。现行规则仍以“企业主体就是经营入口、旧会员店主链绕开”为准。
- 2026-07-12：恢复企业 / 机构宝藏店名修改入口；企业主体修改的是宝藏店展示名，按当前主体 key 单独保存到 `fc_user_profiles.treasure_shop_names`，不覆盖个人宝藏店名。
- 2026-07-12：修正 Base 资料主页内容 tab 吸顶前后宽度跳变；原位 tab 横向拉满到与 fixed 吸顶层一致，并统一内部最大宽度和底部分隔线，避免吸顶瞬间突然变宽。
- 2026-07-10：推荐官仓库企业主体视图先拆分为 `自营商品 / 合作推荐` 两个模块；企业进入时不再读取个人 `treasure_storage_slots`，避免个人购买商品混入企业宝藏店。自营商品先按当前主体 ID 从 `fc_goods` 尝试读取，合作推荐先保留空态。
- 2026-07-10：修正企业 / 机构身份进入推荐官仓库时的宝藏店默认名；当前主体为合作伙伴时，默认店名优先使用当前企业 / 机构注册主体名称，不再沿用个人昵称或个人宝藏店名。
- 2026-07-10：修复推荐官仓库双列商品区空状态位溢出；空状态位在网格模式下强制限制在自己的格子内，文字最多两行，避免压到右侧商品卡。
- 2026-07-10：继续调整 Base 资料主页 OPC / 企业简介区；简介区横向改为顶满页面两侧，内部文字仍保留原安全边距，让区域边界更像完整信息带。
- 2026-07-10：继续加强 Base 资料主页简介区边界；简介区上下分隔线加深，并加入极浅底色，使 OPC / 企业简介区域更清晰但不变成卡片。
- 2026-07-10：调整 Base 资料主页 OPC / 企业简介区视觉；简介区增加上分隔线和略深的下分隔线，并加大上下内边距，让简介成为独立信息区域，不再悬浮在推荐展示架与内容 tab 之间。
- 2026-07-10：收紧 Base 资料主页推荐官展示架空位高度；空展示位不再预留商品名和价格区域，只有有商品时才保留完整卡片高度，减少展示架与 OPC 简介之间的空白。
- 2026-07-10：落地宝藏店公开展示开关；仓库商品新增 `showInTreasureShop` 状态，默认不公开。自己视角每个商品右上角显示白色勾选框，双列模式在商品图右上角，列表模式在整条卡右上角；勾选后别人可在宝藏店看到，取消后从宝藏店隐藏并清空匹配展示位。从主页展示架格子选择商品时自动勾选公开。
- 2026-07-10：修正推荐官仓库 `空状态位` 位置；空位不再放在商品区上方，而是进入商品选择区并排在第一个，作为“保持该展示位为空”的可选展示项。双列模式下显示为商品卡大小，列表模式下显示为横向选项卡。
- 2026-07-10：调整推荐官仓库管理卡样式；去掉店名卡里的 `宝藏店名` 提示词，仅显示店名和 `修改`，并将说明卡、店名卡、空状态位统一加强为明显绿色边框，店名编辑状态仍保持白底。
- 2026-07-10：推荐官仓库 / 宝藏店商品工具条增加吸顶；`共 X 个宝藏 + 展示模式切换` 上滑到页面顶部后保持 sticky，方便浏览商品时切换视图。
- 2026-07-10：推荐官仓库页新增自定义宝藏店名；自己视角显示可点击的 `宝藏店名` 设置卡，保存后写入 `fc_user_profiles.treasure_shop_name`。他人视角顶部优先显示自定义店名，未设置时按 OPC 昵称 / 企业名称生成 `xxx的宝藏店`。
- 2026-07-10：区分仓库页自己 / 他人视角；自己标题改为 `我的仓库&宝藏店`，他人进入时动态显示 `用户名称的宝藏店`，名称兼容 OPC 昵称和企业 / 商户名称字段。他人视角去掉管理提示卡和空状态位，只展示宝藏数量、切换按钮和商品列表。
- 2026-07-10：推荐官仓库 / 宝藏店新增商品数量和展示模式切换；有商品时顶部显示宝藏数量，右侧按钮可在双列商品卡和横向列表之间切换，默认双列卡片展示，并沿用植物绿推荐官角标规则。
- 2026-07-10：调整推荐官商品角标规则；资料主页推荐展示架和仓库列表只在商品数据明确 `isRecommendOfficer` 或推荐官状态为通过 / 授权时，才在商品图左上角显示植物绿 `推荐官` 标签。旧仓库商品继续显示，但默认不带推荐官标签。
- 2026-07-10：将推荐官仓库 `空状态位` 从普通细框改回提示卡风格；保留一行文案，左侧增加浅色装饰标识，整体使用浅绿底和深绿边框。
- 2026-07-10：推荐官仓库说明卡参考提示卡样式加入呱西西 NPC 图标；左侧使用 `/images/npc/guaxixi.png`，右侧保留仓库说明，让规则提示更像角色引导。
- 2026-07-10：按截图调整推荐官仓库页标题层级；将页面导航标题从 `???` 改为 `我的仓库和宝藏店`，绿色说明卡去掉重复标题，只保留仓库说明文字。
- 2026-07-10：调整推荐官仓库顶部文案；标题改为 `仓库&宝藏店`，说明改为 `这里保存着你发现的商品与活动，同时也是你自己对外展示的宝藏店`。
- 2026-07-10：简化推荐官仓库 `空状态位` 展示；去掉左侧 `空` 图标、标题和多行说明，仅保留一行文案 `可以选择它让该位置保持空白`。
- 2026-07-10：补齐推荐官仓库的 `空状态位`；普通进入仓库时也固定显示一个 `空` 卡位，说明从主页推荐位进入后可选择它让该推荐位不展示。从具体推荐位进入仓库时，点击 `空状态位` 会弹窗确认并清空对应展示位。
- 2026-07-10：将 `pkg/base/treasure_box` 先改为推荐官仓库 / 推荐官商城 V1；自己进入时显示规则说明和已成为推荐官的商品 / 活动列表，不再显示旧 12 格展示架操作区、100 个仓库空格、解锁统计。外部主页 12 个推荐位点击后带 `slotIndex` 进入仓库选择，仓库顶部提供 `空` 选项，选择商品会确认替换对应推荐位，选择空会清空该推荐位。别人点 `更多` 进入推荐官商城列表，点击商品进入详情购买。当前仍复用 `fc_user_profiles.treasure_storage_slots / treasure_showcase_slots`，后续再切正式推荐官关系表。
- 2026-07-10：只读复查当前藏宝箱规则；现有链路仍是订单完成且已评价且商品公开在售后，可从订单页加入 `fc_user_profiles.treasure_storage_slots` 仓库，再在 `treasure_box` 页面手动移动到 `treasure_showcase_slots` 展示架。当前规则未接入“申请推荐官 / 商家审核 / 推荐官通过后才可展示”的新口径，后续需要调整。
- 2026-07-10：加强 Base 资料主页推荐展示方块空位视觉；空格不再使用淡灰底，改为参考图二方向的浅绿底、碧山绿边框和轻内圈装饰，使空位也有展示架装饰作用，同时仍显示 `空` 字。
- 2026-07-10：修正推荐展示区前台文案；内部模块名仍为 `推荐官展示架`，但页面不直接显示该内部名。自己主页标题显示 `我推荐的宝藏`，他人主页标题显示 `TA推荐的宝藏`。
- 2026-07-10：继续调整 Base 资料主页 `推荐官展示架`；从“有商品列表 + 空态说明”改为固定 12 个商品推荐方块横向滑动展示。每个格子保持商品推荐卡大小，已有商品显示图片、`推荐官推荐` 角标、标题和价格；没有商品的格子显示 `空` 字。点击自己主页空格进入对应藏宝箱槽位设置，点击他人空格提示该位置为空。
- 2026-07-10：调整 Base 资料主页 `推荐官展示架` 为常驻模块；即使当前没有展示商品也显示轻空态，让访客知道该功能存在。自己主页空态提示可成为商品推荐官后加入展示架，并提供 `去藏宝箱添加` 入口；他人主页空态提示 `TA还没有展示推荐官商品`，不展示操作入口。
- 2026-07-10：调整 Base 资料主页个人 / OPC 简介标题提示词；普通个人简介编辑默认标题为 `个人简介`，OPC 简介编辑默认标题为 `OPC简介`，入口文案统一为 `OPC简介`，不再使用企业口径 `关于我们`。
- 2026-07-10：将 Base 资料主页个人 / OPC 简介从旧 `wx.showModal` 弹窗改为企业简介同款全屏编辑层；点击 `OPC 简介` 后进入 `编辑简介` 页面，支持标题输入、500 字正文、底部通栏 `保存简介`，保存后写入 `fc_user_profiles.opc_intro_title / opc_intro / profile_intro` 并同步页面摘要和本地快照。
- 2026-07-09：将资料主页头部推荐商品横排正式命名为 `推荐官展示架`；按参考图调整为大图横滑商品推荐区，单卡接近一屏两张半到三张露出的比例，保留左上角 `推荐官推荐` 角标，并补充展示位已有 `price / priceText` 价格行。
- 2026-07-09：在 Base 资料主页头部新增“推荐宝贝展示架”V1；位置位于数值区之后、简介入口之前，复用 `fc_user_profiles.treasure_showcase_slots` 中已填充的商品展示位，最多展示 6 个横滑商品卡；有展示商品才显示，无展示商品不占位。自己看自己标题为 `我推荐的宝贝`，他人查看标题为 `TA推荐的宝贝`，商品卡显示 `推荐官推荐` 角标。
- 2026-07-09：补充后续商家会员体系方向：产品推荐官第一阶段只定义为商品级授权推荐关系；后续设计商家会员资格时，再允许商家按商品、品牌、推荐效果、维护质量等条件给推荐官配置会员权益，权益体系不塞进推荐官 V1。
- 2026-07-09：补充产品推荐官商品页按钮状态机口径：未申请显示 `申请成为推荐官`；已提交显示 `推荐官申请中`；商家通过后按钮改为 `取消推荐`，并在页面状态提示 `你已成为本商品推荐官`；点击取消推荐时弹窗确认 `你确定取消该商品的推荐官资格吗？`；取消后状态为 `推荐官资格已取消`。主页区块文案为 `TA推荐的宝贝`，商品角标为 `推荐官推荐`。
- 2026-07-09：继续讨论“产品推荐官”真实业务规则；推荐官建议采用“用户申请 + 商家同意”的授权制，而不是购买后自动获得。用户购买并认可商品后可申请成为该商品推荐官，商家同意后才获得商品级推荐官状态，并可一键导入自己的藏宝箱 / 推荐展示架；商家可因用户未维护品牌、推荐内容不当等原因取消该商品推荐官资格。该状态仍为商品级公开背书身份，不改变普通用户 / OPC / 合作伙伴三类前台身份。
- 2026-07-09：讨论 OPC / 普通用户宝箱推荐化方向；前台展示建议从“藏宝箱”仓库感转为“TA推荐的宝贝 / TA推荐的宝藏”信任感。“推荐官”暂定义为用户对具体商品的产品级公开背书状态：买过、完成有效评价 / 推荐、主动公开展示后，成为该商品的推荐官；不新增第四类前台身份，不自动形成长期绑定或收益归属。
- 2026-07-09：只读排查 OPC 藏宝箱机制和参考图展示方式；确认当前链路为 `base_orders` 将已完成且已评价商品写入 `fc_user_profiles.treasure_storage_slots`，`treasure_box` 再把仓库物品移动到 `treasure_showcase_slots`，`hunter_center` 的宝箱 tab 只展示前 12 个公开展示位。参考图更接近“主页热门商品推荐横滑区”。
- 2026-07-09：按截图和参考图修正 Base 我的页 `OPC 简介 / 企业简介` 入口样式；去掉简介入口外框线和卡片框感，改为无边框信息区，标题单独一行、箭头靠标题行，摘要默认两行显示、第二行后省略。
- 2026-07-09：修正 Base 我的页贴纸流尺寸对齐 Bubble 原始贴纸；移除贴纸区额外左右内边距，卡片改回 `calc((100vw - 58rpx) / 2)` 正方形规格，并同步 pin、内边距、圆角和阴影，避免用户发出的贴纸在个人主页变小。
- 2026-07-09：按截图要求继续收口 Base 我的页内容 tab 吸顶；`hunter_center` 页面改为 100vh 内部滚动，保证 `scroll-view bindscroll` 可稳定触发；吸顶分类栏 fixed 层左右边距调整为与内容区对齐。
- 2026-07-09：继续修复 Bubble 贴纸详情层底部栏闪现；`onHide` 在 `selectedCard / publishPanelVisible` 仍存在时不再恢复自定义 tabbar，避免点击发布者昵称跳转和返回时底部栏短暂露出。
- 2026-07-09：Bubble 贴纸详情层从发布者主页返回后，`onShow` 同步自定义 tabbar 时会把底部栏重新显示；已在 `miniprogram/pages/bubble/bubble.js` 的 `syncCustomTabBar` 中保留 `selectedCard / publishPanelVisible` 隐藏状态，避免详情层底部动作被 tabbar 遮挡。
- Base 资料主页内容 tab 已从 scroll-view 原生 sticky 改为“原位占位 + 滚动测量 fixed 接管”吸顶方案，避免小程序 scroll-view 内 sticky 不稳定。
- `hunter_center` 主滚动容器已增加 `bindscroll`，内容 tab 到达顶部导航下方后固定显示；切换 tab 后会重新测量。
- 已通过 `node --check miniprogram/pkg/base/hunter_center/hunter_center.js` 和 `git diff --check`；本批未涉及云数据库、云函数、权限或索引。

## 当前身份口径

- 普通用户：唯一昵称 + `guest_id`；可多账号，不按 `openid` / 手机号限制。
- 实名用户：实名资料锚定个人；同一身份证只能绑定一个昵称账号。
- OPC：实名个人上的推荐增强身份，沿用个人身份和 `FC-ID`。
- 合作伙伴 / 企业版：以执照 / 资质和 `ENT-ID` 为企业主体锚点。
- 微信号、手机号、设备、`openid` 只作特殊找回或辅助核验，不作为日常身份归属、权益、收益、企业归属锚点。

前台系统：

- 个人版：普通用户 / 实名用户 / OPC。
- 企业版：合作伙伴 / ENT。

切换文案：

- 个人版进入企业版：`切换到企业版`
- 企业版回到个人版：`切换到个人版`
- 不再使用：`切换到OPC`、`切换到合作商家`、`切换到合作伙伴`、`合作伙伴审核中`、`补充认证资料`、`认证未通过`

## 合作伙伴展示规则

- 已提交主体认证并能按当前 `guest_id` / `fc_id` / 有效企业操作人授权查到 ENT，个人版显示 `切换到企业版`。
- 企业版显示企业名称、企业认证状态、企业卡 / 卡背面、企业简介、企业功能菜单。
- 审核中可进入企业版主页，但经营发布能力必须拦截。
- 当前阶段企业主体就是经营入口，不再要求创建或选择会员店。
- 店铺列表 / 店铺创建 / 旧会员店主页为旧经营通道，暂保留数据，主链绕开。
- `openid` 不能单独恢复企业版入口。

## 当前真实运行页

### 个人 / OPC / 企业版资料主页

- `miniprogram/pkg/base/hunter_center/hunter_center.js`
- `miniprogram/pkg/base/hunter_center/hunter_center.wxml`
- `miniprogram/pkg/base/hunter_center/hunter_center.wxss`

职责：

- 个人 / OPC / 企业资料展示。
- 身份切换胶囊。
- 三条线设置菜单。
- 底部“更多”抽屉。
- OPC 卡、企业卡、卡背面图。
- OPC / 企业简介入口、编辑页、只读页。
- 数值区：信任值 / 推荐值 / 粉丝 / 关注。

### 合作伙伴主体资质认证页

- `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js`
- `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxml`
- `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxss`
- `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.json`

职责：

- 主体资质认证资料填写 / 修改。
- 资质证明上传、压缩、预览、旧文件安全清理。
- 企业登录密码设置 / 修改。
- 提交后提示：`您的资料已提交`。

### 相关云函数

- `cloudfunctions/merchant_entity_service/index.js`
  - 主体创建 / 更新。
  - 资质资料保存。
  - 企业简介保存。
  - 企业卡包读写。
- `cloudfunctions/upgradeGuestToFcId/index.js`
  - OPC 升级。
  - OPC 卡包读写。

## 最近完成

- 2026-07-19：企业功能选择抽屉的 7 个功能 SVG 图标统一改为石青蓝 `#3E82D8`；仅修改图标本身，栏目文字、菜单文字、箭头、红点和退出登录状态色均保持不变。

- 2026-07-18：检查访客主页“关注 / 给TA发小纸条”交互反馈：两个按钮均已配置 `hover-class`，按下时缩放至 `0.985` 并降低透明度；关注成功链与打开小纸条面板均调用 `playLightFeedback()`，通过 `wx.vibrateShort({ type: "medium" })` 提供短震动，不支持参数时回退到 `wx.vibrateShort()`。预览模式或身份校验未通过时不触发震动，避免产生已执行动作的误导。
- 2026-07-18：访客主页关系操作区调整：关注按钮去掉加号，未关注文案由“加入关注”统一改为“关注”；私密沟通入口改为“给TA发小纸条”。两个按钮不再等宽，关注使用较窄的 `0.78fr`，发小纸条使用较宽的 `1.22fr`，突出主动沟通这一高价值动作。按钮色彩同步试调：关注采用白底、碧山绿轻边框和深绿文字；发小纸条采用翠虬 `#003C24` 实底、白字，与顶部欧碧浅绿形成克制的深浅对比。小纸条原聊天气泡图标替换为 Phosphor `paper-plane-tilt-fill` 实心纸飞机，以内嵌 SVG data URI 保持矢量清晰度且不增加独立图片资源。
- 2026-07-18：企业公开主页“企业介绍 / 关于我们”模块取消底部横线，仅保留浅绿模块间隔和内容留白，避免同一区域出现双重分隔；OPC 简介入口暂不受影响。
- 2026-07-18：新增长期协作判断规则：面对用户提出的产品、商业、运营、投资或 UI 方案，Codex 不再默认附和，必须从产品合伙人、商业经营者、投资人和技术负责人四个角度独立判断；存在问题时明确提出不同意、风险与替代方案，同时区分审美偏好、短期试验和产品原则。

- 2026-07-17：全部客户第二层顶部分类收口为真实来源筛选 `全部 / 商品客户 / 活动客户`。商品客户按 `treasureOrderCount > 0`，活动客户按 `radarActivityCount > 0`，点击后即时切换真实客户列表和对应空态；未加入会员、推荐官、回访、高价值或流失等重复/主观分类。未新增 collection、字段或云函数。
- 2026-07-17：客户栏目三个入口增加单选卡片状态。默认 `客户数据分析` 显示浅绿底；点击 `客户数据分析 / 全部客户 / 会员管理` 中任一项后，仅当前项切换为浅绿底和绿色边框，其他项恢复白底。跳转前先保存本页选中状态，返回后继续显示最后点击项；按压和震动保持不变。
- 2026-07-17：按客户后台参考结构重做 Base 客户详情第一版。页面标题从“会员详情”改为“客户详情”，顶部显示头像、昵称和成为客户时间；累计数据只保留商品购买次数、累计消费、活动参与、最近行为和当前会员等级；下方以 `商品订单 / 活动记录` 双 tab 展示真实聚合记录。删除旧商家备注、权益记录、来源摘要及 `发权益 / 加标签 / 设为核心会员 / 写备注` 四个占位操作。准入统一改用 `merchant-access-guard`，兼容当前合作伙伴主体入口；未新增 collection、字段或云函数。
- 2026-07-17：客户管理顶部浅绿卡从“成交客户数 + 数量”改为纯入口 `客户数据分析`，删除重复数字；客户数量只保留在下方“全部客户”卡片中。入口箭头、按压、震动和现有跳转保持不变。
- 2026-07-17：客户管理第一层暂按现代公益 App 的轻表单选项感调整：顶部成交客户数改为浅绿选中卡，`全部客户 / 会员管理` 拆为两张独立白色线框卡片。三张卡均增加轻阴影和按下下沉反馈；点击继续调用现有 `wx.vibrateShort({ type: "medium" })` 震动增强，跳转逻辑不变。
- 2026-07-17：按 Frog Mini 现行视觉规则继续收口客户管理第一层 UI。缩短顶部深植物绿成交客户入口，统一白底大留白、轻边框、深色标题与柔和说明文字；调整 `全部客户 / 会员管理` 行高、字号和箭头；底部 `客户 / 推荐官` 导航减轻边线和图标重量，推荐官图标改为清晰的“荐”字圆形标识。业务数据、跳转和栏目结构不变。
- 2026-07-17：删除客户栏目第一层“客户”分组标题，收紧成交客户数区域与 `全部客户 / 会员管理` 入口之间的间距。
- 2026-07-17：继续精简客户栏目第一层，只保留 `全部客户 / 会员管理` 两个入口。全部客户进入第二层真实客户列表；会员管理进入现有会员等级设置页。删除最近新增、需要回访、客户工具和重复客户分层入口。推荐官继续保留在独立底部栏目，不与客户、会员体系混合。
- 2026-07-17：删除客户管理第一层底部重复的整块“客户列表”及其加载/空态展示。第一层只保留成交客户数入口、客户分类和客户工具；客户明细统一从“成交客户数”或“全部客户”进入第二层 `merchant_customer_archive` 查看，避免同一份客户名单在两层重复展示。
- 2026-07-17：接通客户管理第二层“全部客户”列表。复用已注册但当前无入口的旧 `merchant_customer_archive` 页面并将其从“老客户资料”收口为“全部客户”，未新增页面、未修改 `app.json`。客户管理顶部成交客户数入口与“全部客户”行均跳转该页；页面复用 `merchant-member-service` 的订单/活动真实聚合数据，展示客户总数、7日新增、30日新增、商品购买客户数及客户列表，点击客户进入现有客户详情。旧页面原 `merchant-customer-service` 店铺档案逻辑已退出该入口，避免两套客户列表继续并存。
- 2026-07-17：客户栏目顶部经营数据区按参考 APP 调整为整块深植物绿入口，只保留 `成交客户数` 和当前真实聚合数量，移除回头客户、最近新增等其他顶部指标。右侧保留白色箭头表示后续可进入客户数据页；当前点击仅提示功能搭建中，未新增客户数据详情页或统计接口。
- 2026-07-17：客户管理页新增内部双栏目底部导航 `客户 / 推荐官`。默认进入客户栏目，只展示客户概况、客户分类、客户工具和客户列表；切换推荐官栏目后，只展示推荐资格说明、申请审核、按商品管理、按推荐官管理和协作群入口。客户顶部第三项摘要同步从“待审推荐官”改为“最近新增”，避免两套体系继续混排。栏目切换只发生在当前页面内部，不新增主 tabBar、不修改 `app.json`，推荐官数据链路仍待后续接入。
- 2026-07-17：继续调整客户管理第一层的推荐合作结构。明确提示“推荐资格按商品独立申请、独立生效”，入口拆为 `推荐官申请 / 按商品管理 / 按推荐官管理 / 推荐官协作群`。按商品视角用于查看每件商品的推荐官目录，按推荐官视角用于查看每位 OPC 认可的商品范围。本批只调整入口名称、说明和信息层级，仍显示“待接入 / 筹备中”，未新增页面、数据表或推荐官业务逻辑。
- 2026-07-17：根据外部客户管理后台参考图，继续重做 Base 客户管理第一层。删除首页大段客户经营说明、四块旧概览、五块彩色客户等级和三组重点提醒；改为顶部 `全部客户 / 回头客户 / 待审推荐官` 三项摘要，下方按 `客户 / 推荐合作 / 客户工具` 分组。全部客户、最近新增、需要回访使用现有真实聚合数据计算；推荐官申请、商品推荐官、推荐官协作群尚无真实数据链路，明确显示“待接入 / 筹备中”，不伪造数量。客户列表继续保留在页面下方，客户详情和旧分层规则入口保持可用。
- 2026-07-17：完成 Base 客户管理第一版界面收口。企业功能选择与旧企业后台入口的“会员管理”统一改为“客户管理”；真实运行页导航标题、空态、客户概览、客户分层和客户列表同步改名。列表页改为白底、轻边框、植物绿品牌锚点，并新增“推荐官申请 / 商品推荐官”两个推荐合作入口，目前只显示搭建中，不伪造申请数量或审核数据。保留原订单与活动实时聚合、客户详情跳转和旧等级规则读取逻辑，未改云端数据与结算规则。
- 2026-07-17：只读检查企业功能选择页“会员管理”现有逻辑。确认入口指向 `pkgBase/pages/merchant_members`，当前会员并非独立会员档案，而是按旧本地 `storeId / merchantId` 从 `orders` 与 `fc_offline_activity_orders` 实时聚合；会员等级规则保存于 `fc_store_member_rules`。发现会员列表/详情仍要求个人 `fc_id` 并调用旧 `getMerchantProfile()`，与当前 ENT-ID 合作伙伴主体及“无 FC-ID 也可先创建 ENT-ID”规则冲突；数据层还存在 `store_id / merchant_id / FC-ID` 混查，详情页权益、标签、核心会员、备注均为占位，自动升级关闭也未真正阻止等级计算。本批未修改业务代码，后续应先确定“客户档案 / 会员资格 / 获利绑定”三者边界，再按 ENT-ID 收款主体 + storeId 经营空间重构。
- 2026-07-14：删除 Treasure 商品详情中重复的整块“信任与推荐”信息卡，包括推荐奖励状态、参与规则、当前推荐值、信任状态、重复真实评价数和说明提示。顶部“愿意推荐”点击改为直接定位真实评价列表。仅删除前台重复展示，未改变推荐奖励、评价、推荐值计算或结算逻辑。
- 2026-07-14：调整 Base 资料主页内容栏默认选中规则：当前在线身份为合作伙伴 / 企业主体时，首次进入默认展示“商品”；普通用户和 OPC 首次进入默认展示“贴纸”。个人版与企业版发生真实身份切换时同步重置到各自默认栏目；同一身份内手动切换栏目仍保持用户选择。
- 2026-07-14：调整 Treasure 商品详情顶部“愿意推荐 / 已售 / 真实评价”横向间距；统计栏向商品摘要卡左右各扩展 `14rpx`，三个栏目补充独立横向内边距，使数值不再集中在中间。未改变数据、点击定位或业务逻辑。
- 2026-07-14：收口 Treasure 商品详情顶部三项数据口径与交互。原“推荐值”实际展示 `recommend_count`，现改名为“愿意推荐”，表示已购买并完成真实评价且选择值得推荐的去重人数；“已售”继续表示排除取消、退款后的有效订单数；“真实评价”表示完成评价的去重买家人数。点击“愿意推荐”定位到信任与推荐区，点击“真实评价”定位到下方评价列表，“已售”仅展示数量。未改变评价计算、推荐值算法或订单统计逻辑。
- 2026-07-14：统一盘点全项目导航返回实现。8 个 `navigationStyle: custom` 页面中，注册页、Bubble 主入口、Base 资料主页和商家后台入口属于无返回语义首屏，按规则保留；Bubble 发布页与旧新建店铺页已恢复微信原生导航栏并删除自绘返回结构、样式及无用导航高度计算。Bubble 贴纸样式步骤原页内回退改为正文业务动作“返回修改内容”。旧 `merchant_store_list` 同时承载主入口菜单与旧入驻返回，且当前经营主链已绕开，本批不扩大重构，留待旧店铺通道退场时处理。
- 2026-07-14：只读排查商品详情页返回键与微信胶囊视觉不齐问题；确认 `pkgTreasure/pages/product/product` 使用微信原生导航栏，`app.json` 未全局启用 `navigationStyle: custom`，该返回键的位置和图形由微信客户端 / 基础库控制，页面 WXML/WXSS 无法单独调整。项目统一方向仍应是后续页面使用原生导航栏并清理自绘返回键，而不是为了几像素视觉差异新增自绘导航。
- 2026-07-14：完成 Treasure 商品详情页第一轮 UI 结构收口；修复导航栏标题 `????` 为“商品详情”，主图改为轻边框无重阴影，商品标题支持两行，价格改为深植物绿；商品摘要、信任与推荐、溯源、详情、购买说明和真实评价统一为白底轻边框分区；页内 tab 改为轻量下划线选中；底部购买按钮改为翠虬深绿白字。未改变购买、分享、收藏、推荐、评价及奖励逻辑。
- 2026-07-14：修复企业主页商品接入造成的跨分包启动错误。`pkg/base/hunter_center` 不再同步 `require` 另一分包 `pkgBase/services/goods-cloud-service`，改用当前页面已有 `wx.cloud.database()` 按当前在线 ENT / 店铺主体 ID 直接查询 `fc_goods.store_id / merchant_id`，继续限定 `status=onshelf + review_status=approved`。解决 `module pkgBase/services/goods-cloud-service.js is not defined`。
- 2026-07-14：修复企业主页“商品”tab 永远显示空态的问题；确认原 WXML 仅为写死占位，没有任何商品读取链路。现已接入 `pkgBase/services/goods-cloud-service`，企业本人主页读取当前主体 `fc_goods`，只展示 `review_status=approved + status=onshelf` 的有效在售商品，显示商品图、名称、价格并可进入 Treasure 商品详情。未新增 collection 或字段。
- 2026-07-14：再次修复商品发布页“溯源”输入框真机被键盘移出可视区的问题。该字段限定 30 字且业务上为一句话，已从原生多行 `textarea` 改为单行 `input`，移除与 iPhone 键盘冲突的内部定向滚动和手动关闭系统移位逻辑，保留聚焦时隐藏底部操作栏。字段名、校验、草稿和云端保存逻辑不变。
- 2026-07-14：修正商品草稿与未上架商品的业务分组。商品发布新建入口检测当前主体最新草稿，提示“继续编辑 / 新建商品”；商品管理新增独立“草稿”tab，`review_status=draft` 不再归入“未上架”；“未上架”文案明确为已上架商品主动下架后的承接区。复用 `fc_goods.review_status / status`，未新增 collection 或字段。
- 2026-07-14：只读排查商品草稿未自动恢复问题；确认“保存草稿”会写入云端 `fc_goods` 并返回 `goods_id`，当前发布页只有入口携带 `id` 时才读取并回填商品。“添加商品 / 发布商品”入口均不带 `id`，所以再次进入会初始化空白新商品；已保存草稿当前归入商品管理“未上架”，需从对应商品“编辑”进入才能恢复。未修改业务代码。
- 2026-07-14：继续修复 Base 商品发布页真机填写“溯源”时输入框被自动移出可视区的问题；关闭该原生 `textarea` 的系统自动移位，聚焦后由页面内部滚动区定向滚到“溯源”卡片，同时保留键盘适配和聚焦时隐藏底部操作栏。修改 `merchant_goods_publish.wxml / merchant_goods_publish.js`，未改变商品字段、保存逻辑或云端链路。
- 2026-07-09：推荐值中心顶部推荐值信息卡加强绿色边框和浅绿底色，贴近参考图的选中卡片视觉。
- 2026-07-09：推荐值中心 UI 调整为浅灰底、清晰线框和一行一个推荐成果卡，去掉成果区图标化展示。
- 2026-07-09：推荐值中心去掉顶部青蛙 / 圆圈装饰，推荐成果卡片去掉小圆图标，仅保留标题和数值。
- 2026-07-09：新增 `推荐值` 点击入口和推荐值中心 V1 页面，读取 `fc_recommend_logs` 展示推荐总数、分类统计、最近记录和空态。
- 2026-07-09：资料主页数值区去掉上下两条横线，仅保留四项之间的竖向分隔线。
- 2026-07-09：资料主页数值区左右外扩，避免和身份卡同宽造成页面瘦长感。
- 2026-07-08：企业简介编辑页改为全屏编辑：顶部 `编辑简介`，底部通栏 `保存简介`，标题默认 `关于我们`，正文上限 500 字。
- 2026-07-08：企业简介查看页改为全屏只读：顶部显示用户自定义标题，下方直接显示正文，不显示编辑文案、字数或保存按钮。
- 2026-07-08：`merchant_entity_service.updatePartnerIntro` 简介上限同步为 500，写入 `fc_merchant_entities.intro_title / enterprise_intro / updated_at`。
- 2026-07-08：资料主页数值区收口为 `信任值 / 推荐值 / 粉丝 / 关注`。
- 2026-07-08：看他人主页时，数值区下方新增 `加入关注 / 小纸条` 双按钮；自己看自己不显示。
- 2026-07-08：底部“更多”抽屉收口为 `shared/components/more-drawer` 单一组件，首项文案统一为 `我`。
- 2026-07-08：合作伙伴资质证明上传前增加本地压缩，目标 1MB 以内。
- 2026-07-08：资质证明重新上传后，保存成功再清理旧云文件。
- 2026-07-08：主体资质认证提交成功提示收口为 `您的资料已提交`。
- 2026-07-07：企业版设置菜单删除重复 `切换到个人版` 和重复主体资料入口，仅保留 `企业资质认证`。
- 2026-07-07：企业卡 / OPC 卡完成卡包化方向：正面固定模板，背面可上传图片并从云端恢复。
- 2026-07-07：合作伙伴主体资质认证页支持已有资料编辑回填，空密码表示不修改密码。
- 2026-07-16：修复真机预览页企业 LOGO / 封面不稳定显示；基础设置页展示前把 `cloud://` 图片转为临时 HTTPS，保存字段仍保留云文件 ID。
- 2026-07-16：继续补齐企业主页头像链路；企业主页顶部 LOGO 使用 `avatarDisplayUrl` 展示，预览草稿同步携带已转换的 LOGO / 封面临时链接。
- 2026-07-16：修正企业 LOGO 真机不同步根因；基础设置保存时同步 `fc_merchant_entities` 的店铺名称 / LOGO / 封面等公开展示字段，企业主页头像来源合并云端企业主体记录。
- 2026-07-16：企业主页 LOGO 增加旧店铺表兜底；当 `fc_merchant_entities` 还没有 LOGO 时，按 ENT-ID 从 `fc_merchants` 读取历史保存的 LOGO。
- 2026-07-16：修正基础设置“预览主页”定义；入口不再跳店铺模块预览卡片页，改为进入 `hunter_center` 企业主页访客预览模式，并用当前基础设置草稿覆盖店名 / LOGO。
- 2026-07-16：修复主页访客预览只切外观不加载内容的问题；新增 `shouldLoadOwnProfileData`，预览模式按自己的主体加载商品、贴纸、推荐宝藏等数据，但页面仍按访客视角隐藏管理入口。
- 2026-07-16：基础设置 `预览主页` 明确收口为开发期入口；新增 `SHOW_PUBLIC_PROFILE_PREVIEW` 开关，正式上线前改为 `false` 即可隐藏。
- 2026-07-16：开发期继续固定显示基础设置 `预览主页`，避免条件开关在当前构建下导致入口不可见；上线前再统一隐藏。
- 2026-07-16：修复企业主页预览模式仍可更换企业卡背面图的问题；企业伙伴卡背面上传 / 重传入口和保存逻辑补齐 `isSelf` 限制。
- 2026-07-16：补齐主页访客 / 预览只读防线；非本人不能触发简介编辑保存、身份切换、升级入口等写操作，预览模式不会真实关注、发送小纸条或增加贴纸浏览量。

### 2026-07-18 推荐官待办红点向上冒泡

- 已确认真实运行页为 `pkg/base/hunter_center/hunter_center`，不是旧 `pkgBase/pages/merchant_home/merchant_home`。
- 推荐官待审批状态现已关联四级入口：`推荐官申请` 行 → 客户管理底部 `推荐官` → 企业功能选择 `客户管理` → 企业主页三横线。
- 本批新增统一企业待办摘要服务 `shared/services/merchant-todo-service.js`，当前只接入推荐官申请；已预留待发货、商品管理等后续待办字段。服务必须位于 `shared`，避免 Base 分包跨包引用 `pkgBase` 导致真机模块未定义。
- 已清理误接在旧 `merchant_home` 页的重复红点读取和展示，避免两套主页继续并存同一提醒逻辑。
- 本地测试阶段不再查询尚未创建的 `fc_product_referrer_applications`，红点直接跟随开发版三条模拟申请；正式 release 构建不显示模拟红点。未新增或修改 collection、字段、索引、权限和云函数。
- 待实测：企业身份进入主页时三横线应显示红点；打开企业功能选择后“客户管理”同行应显示红点；处理完全部申请并回到页面后四级红点应同步消失。
- 风险点：当前红点只代表开发版三条本地模拟申请，不代表云端真实待办；待申请创建、审批和集合正式落地后，再把共享服务切换为真实云端统计。
- 回滚点：移除 `hunter_center` 对 `shared/services/merchant-todo-service` 的引用、两个待办布尔值、两处红点 WXML/WXSS，并删除该服务文件即可恢复。

### 2026-07-19 旧企业主页正式退场

- 已确认合作伙伴当前唯一主页为 `pkg/base/hunter_center/hunter_center?scene=self`；旧 `pkgBase/pages/merchant_home/merchant_home` 不再承担企业主页或返回落点。
- 已把商品发布、收入资产、在架商品、企业资料、商务合作、店铺选择及仓库商品页面中指向旧主页的返回 / 重定向统一迁移到新主页。
- 已把注册登录回跳白名单由旧主页替换为新主页，并从 `app.json` 注销旧页面；确认小程序代码内 `merchant_home` 引用为 0 后，物理删除旧页面 JS / JSON / WXML / WXSS。
- 未涉及云数据库、collection、字段、索引、权限或云函数。
- 待实测：从上述页面分别执行返回主页、店铺选择完成和发布完成，均应直接到新合作伙伴主页，不应闪现或落入旧抽屉页。
- 风险点：个别页面仍沿用 `navigateTo` 形成新页面栈，但落点已统一；若真机发现返回栈过深，再单独按业务场景改为 `redirectTo`，本批不扩大交互语义。
- 回滚点：恢复 `app.json` 旧页面注册及 `pkgBase/pages/merchant_home` 四个文件，并把本批 9 处新主页路径恢复为旧路径。

### 2026-07-19 企业功能图标颜色调整

- 企业功能选择页 7 个功能图标不再统一使用单一颜色，现按栏目分色：商品 3 项使用琥珀橙 `#E9A23B`，经营 2 项使用石青蓝 `#3E82D8`，合作使用露莓粉 `#E978A7`，设置使用蓝墨紫 `#6E5AA6`。红色保留给待办红点、错误和退出等状态语义；本批仅修改 SVG 图标颜色，不修改文字、红点、分隔线和页面结构。
- 未涉及 JS、主链、云数据库、collection、字段、索引、权限或云函数。
- 待实测：真机查看四类图标是否能增强栏目识别而不显杂乱，重点确认商品橙与待办红点不会混淆。
- 回滚点：将 `images/merchant-menu` 下 7 个 SVG 的覆盖色统一恢复为露莓粉 `#E978A7`，或恢复此前任一单色方案。

## 当前待实测

- 会员等级设置首次进入是否只显示 V1；添加 V2-V5、删除中间等级后是否连续重排；自动升级开启时空条件是否阻止保存，关闭时是否允许纯手动分层；折扣开关、0.1-9.9 折校验、重新进入回显及仅自营商品提示是否正确。
- 分别从普通用户 / OPC / 企业的他人资料主页点击推荐商品区入口：普通用户 / OPC 应进入其公开推荐清单，企业应进入企业店铺；确认主页已展示商品在目标清单中可见，并验证大图双列 / 横向列表两种视图切换及商品详情跳转。
- 从主页面第五项“更多”分别进入 `我 / OPC / 合作伙伴 / 更多内容` 后，确认分包页面底部不再出现旧像素导航；使用页面返回链回到主页面后，唯一主导航的新双色图标、文字和抽屉状态仍正常。
- 主页面五个底部图标未选中时是否统一清晰深灰，选中后是否切换为翠微绿且不再出现方框；浅色、深色和 Radar 主题下文字与图标状态是否一致。
- 主页面五个底部入口是否完整显示 `找商品 / 找活动 / 找合作 / 做任务 / 更多`，在不同机型安全区、浅色 / 深色 / Radar 主题下是否不截断，并确认原选中态和跳转不变。
- 主页面依次反复切换 Treasure / Radar / Bubble / Task 后点击第五项“更多”，连续测试 10 至 20 轮；确认抽屉不再立即缩回、点击不再失效，点击遮罩可关闭、再次点击第五项可关闭，并检查从抽屉进入页面再返回后的状态。
- Treasure 商品详情删除“信任与推荐”卡后，上下内容是否自然衔接；点击“愿意推荐”和“真实评价”是否都能定位到真实评价列表。
- 企业身份进入 Base 资料主页是否默认选中“商品”；普通用户 / OPC 是否默认选中“贴纸”；切换个人版与企业版时默认栏目是否正确，同一身份内手动切换其他栏目是否正常。
- Treasure 商品详情顶部“愿意推荐 / 已售 / 真实评价”数据是否与订单评价一致；点击“愿意推荐”是否定位信任区，点击“真实评价”是否定位评价列表，且不会再触发商品全标题弹窗。
- Bubble 发布页原生返回键、动态导航标题和贴纸样式步骤“返回修改内容”是否正常；旧新建店铺页原生返回是否能回到正确来源页。首屏 custom 导航页不应出现重复原生导航。
- Treasure 商品详情页导航标题、商品标题两行展示、信任信息区、溯源、详情 tab 和底部购买栏在真机上的层级与点击反馈；购买、分享、收藏、联系、店铺跳转是否保持原逻辑。
- 企业本人主页“商品”tab 是否能显示刚发布且处于 `approved / onshelf` 的商品；点击商品卡是否进入正确详情页。当前他人访问企业主页的主体商品查询尚未接入，本批不做跨主体扩展。
- 保存一条未完成商品草稿后，再从任一“发布商品 / 添加商品”入口进入，是否弹出“继续编辑 / 新建商品”；继续编辑是否完整恢复文字、图片和图文详情，新建商品是否保持空白。
- 商品管理“草稿”tab 是否只显示 `review_status=draft` 的未完成商品；“未上架”是否不再出现草稿，并继续显示正式下架商品。
- 商品发布页真机点击底部“溯源”后，输入框是否保持在键盘上方且可连续输入；收起键盘后“保存草稿 / 提交审核”底栏是否正常恢复。
- 企业基础设置页上传企业 LOGO 后，返回企业资料主页顶部“店”图标是否立即变为新 LOGO；重新进入小程序后云端当前身份是否仍能恢复该 LOGO。
- 企业功能选择页是否只显示 `基础设置`，不再单独显示 `企业资质认证`；进入基础设置后，对外名称、头像、城市、类目、电话、微信、预览主页和企业资质认证入口是否正常。
- 订单列表页顶部是否只保留搜索和今日收入小提示；状态筛选是否直接位于顶部工具区下方；空态文案是否为 `暂无订单`。
- 订单列表页空态 / 有订单态、搜索、筛选、管理、状态 tab、核销弹窗视觉是否符合新白底轻线框风格，原订单操作逻辑是否正常。
- 商品管理页顶部是否已从搜索框开始，不再显示旧说明文案。
- 商品管理页普通态底部是否只显示通栏 `添加商品`，点击后仍进入发布商品页；装修选择模式下 `完成选择` 是否仍可用。
- 商品管理页 `在售 / 未上架 / 审核中 / 历史记录` 切换、空态、底部 `返回后台 / 添加商品` 按钮视觉是否符合新线条 UI，且原有上下架、编辑、删除、分享动作不受影响。
- 商品发布页打开 `图文详情` 后，顶部是否只显示微信导航栏 `图文详情`，页面内不再出现重复返回 / 右上保存，底部保存是否能正常关闭并回写摘要。
- 商品发布页快递发货下，`固定运费` 是否显示并保存固定运费金额；`满额包邮` 是否显示并保存包邮门槛金额；切回 `包邮 / 到付` 后金额字段是否清空。
- Base 个人版 / OPC / 企业版主页上滑时，内容 tab 是否吸顶在顶部导航下方，且底部抽屉不被固定层遮挡。
- 推荐值中心在无 `fc_recommend_logs` / 有推荐记录两种情况下的展示和跳转。
- 企业简介编辑保存后刷新回显。
- 他人查看企业简介时，顶部标题为用户自定义标题，正文直接显示。
- `merchant_entity_service` 部署后 500 字保存是否生效。
- 资质证明重新上传后旧云文件是否在保存成功后清理。
- 企业卡和 OPC 卡背面图上传、刷新恢复、默认展示面。
- 底部“更多”抽屉在 Treasure / Radar / Bubble / Task / Base 中是否完全一致。

## 最近排查记录（2026-07-23）

- 已修正 Treasure 商品详情底部“店铺”入口：不再误跳到内部 `merchant_store_decoration` 店面装修页，现进入消费者公开店铺 `pkgBase/pages/merchant_profile/merchant_profile?public=1&goods=1`。公开店铺从该入口进入时使用“店铺商品模式”，展示店铺资料和 `fc_goods` 中该 `store_id` 的全部公开在售商品；导航标题使用店铺名称，商品卡可继续进入 Treasure 商品详情。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.js`、`miniprogram/pkgBase/pages/merchant_profile/merchant_profile.js`、`merchant_profile.wxml`；未改 `app.json`，未写云数据库。继续只读 `fc_goods` 的 `store_id / status / visibility / title / price / image_urls` 等现有字段；未新增 collection、字段、索引、权限或云函数。待真机验证商品所属店铺参数、店铺资料、空商品状态、全部公开商品及商品回跳；回滚时恢复商品详情旧装修页路径，并移除 `publicGoodsMode / public_all_goods` 模块与通用商品卡点击绑定。
- 只读核对 Treasure 商品详情主图右下角心形逻辑：当前代表“收藏商品”，点击前必须通过 `ensureFcIdentity()`，只有存在 FC-ID 且不处于强制访客模式时才能操作；收藏后把商品 `id / title / image / price / shopName` 写入本机 storage `fc_favorite_goods`，再次点击从本机列表删除，空心 / 红色实心 SVG 分别表示未收藏 / 已收藏。
- 当前收藏不写云数据库、不计入“值得推荐 / 已售 / 推荐官”、不形成推荐归因，也没有发现其他页面消费 `fc_favorite_goods`。现存风险：storage key 未按账号隔离，同一设备切换不同 FC 账号可能共享收藏状态；更换设备或清缓存会丢失；普通用户轻身份因没有 FC-ID 当前无法收藏。此次只排查，未修改代码或数据。后续若正式建设收藏，应先确定普通用户权限、账号级云端集合和收藏列表入口，再迁移本机兼容数据。
- 推荐奖励侧滑横条文案已统一为 `推荐奖励：RMB XX`；固定金额直接显示 RMB 金额，比例奖励按当前商品价格换算为预计 RMB 金额。只有能计算出真实奖励金额时价格后才显示箭头，避免配置不完整时出现空横条。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.wxml`、`product.js`、`product.wxss`；未涉及云数据库写入、collection、字段、索引、权限或云函数。回滚时恢复 `rewardText` 展示和 `¥` 估算口径即可。
- 已为开启推荐奖励的商品增加价格侧滑交互：价格显示 `RMB 金额 ›`，点击后浅暖色“推荐奖励”横条从商品信息区右侧滑入，显示商户设置的固定金额 / 比例和“以有效成交和最终结算为准”；再次点击或点击横条可收回，展开 5 秒后自动收回。未开启奖励的商品不显示箭头和横条。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.wxml`、`product.js`、`product.wxss`；未改 `app.json`，未涉及云数据库写入、collection、字段、索引、权限或云函数，继续读取商品现有奖励字段。待真机验证长商品名、窄屏、固定金额和比例奖励的滑入位置与动画；回滚时移除价格奖励 class / 箭头 / `reward-slide` 节点、`rewardPanelVisible / handleRewardPanelTap / onUnload` 及对应样式。
- 已精简 Treasure 商品详情真实评价空态文案：由“还没有买家完成评价，第一批真实判断会显示在这里。”改为“还没有买家完成评价”，删除多余后半句。
- 实际仅修改 `miniprogram/pkgTreasure/pages/product/product.wxml`；未涉及 JS、WXSS、`app.json`、云数据库、collection、字段、索引、权限或云函数。回滚时恢复原空态文案即可。
- 已为 Treasure 商品详情图文区图片接入微信原生全屏预览：点击任意详情图片调用 `wx.previewImage`，支持全屏查看、双指缩放；详情包含多张图片时可左右滑动切换，并允许长按使用微信原生图片菜单。商品主图和其他模块未改。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.wxml`、`product.js`；未改 `app.json`，未涉及云数据库、collection、字段、索引、权限或云函数。待真机验证云文件和普通图片地址的预览、缩放、左右切换及长按菜单；回滚时移除详情图片绑定属性和 `handleDetailImagePreview` 即可。
- 已清理改用浅绿模块分隔带后残留的旧灰黑横线：商品主信息容器边框全部移除，吸顶栏目底部旧细线移除；页面只保留欧碧浅绿模块分隔带、统计栏白色栏间隔和当前栏绿色选中线。
- 实际仅修改 `miniprogram/pkgTreasure/pages/product/product.wxss`；未涉及 WXML、JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。回滚时恢复 `.product-card` 边框和 `.section-tabs` 底边线即可。
- 已参照企业功能选择页的模块分组方式，重做 Treasure 商品详情模块分隔：商品主信息、溯源、商品详情、购买说明、真实评价之间统一插入 `14rpx` 通栏欧碧浅绿 `#EAF8E2` 分隔带；取消溯源和三块内容模块外围灰色框线、圆角及叠加上边距，模块内部字段与评价条目原有分隔保留。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.wxml`、`product.wxss`；未涉及 JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。待真机确认浅绿分隔带连续通栏、吸顶栏顶部衔接和各锚点定位；回滚时删除四个 `module-divider` 节点及样式，移除 `content-section--joined` 并恢复信息容器边框。
- 已隐藏 Treasure 商品详情右侧灰色滚动指示线：为主 `scroll-view` 启用增强模式并关闭 `show-scrollbar`，同时补充 WebKit 滚动条隐藏样式；页面上下滚动、锚点滚动和栏目吸顶逻辑保持。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.wxml`、`product.wxss`；未涉及 JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。待真机确认滚动条消失且 sticky 吸顶、滚动动画正常；回滚时移除 `enhanced / show-scrollbar` 和 `.page-scroll::-webkit-scrollbar` 即可。
- 已将可展开溯源模块的“溯源”标题恢复为整栏居中；右侧 `查看全部 / 收起` 改为绝对定位，不再参与标题排版，因此有无展开按钮时标题都保持在页面正中。
- 实际仅修改 `miniprogram/pkgTreasure/pages/product/product.wxss`；未涉及 WXML、JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。回滚时恢复 `.trace-card__head / .trace-card .section-head / .trace-card__action` 上一版布局即可。
- 已把 Treasure 商品详情“溯源”从固定边框卡改为独立通栏信息模块：取消左右框线和圆角；溯源正文超过 56 字时默认最多展示三行，右侧显示 `查看全部`，点击模块可原位展开完整内容并切换为 `收起`。短溯源不显示展开入口。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.wxml`、`product.js`、`product.wxss`；未改 `app.json`，未涉及云数据库写入、collection、字段、索引、权限或云函数。待真机测试短文案、长文案三行截断、展开与收起；回滚时恢复原 `info-card` 两节点结构，移除 `traceExpanded / traceExpandable / handleTraceToggle` 和 `.trace-card*` 样式。
- 已增强 Treasure 商品详情各模块之间的边界：`溯源 / 商品详情 / 购买说明 / 真实评价` 所在信息容器统一使用真机可辨的 `2rpx solid #BFC7C3` 轻线框，替换原接近白底的半透明 `1rpx` 细线；模块内容、间距和吸顶逻辑未改。
- 实际仅修改 `miniprogram/pkgTreasure/pages/product/product.wxss`；未涉及 WXML、JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。回滚时恢复信息容器原边框值即可。
- 已增强 Treasure 商品详情商品名与 `RMB` 价格之间的竖向分割线：由 `1rpx #BFC7C3` 改为真机更清晰的 `2rpx #7B8580`，仅提高边界识别度，不改变商品名、价格和统计栏布局。
- 实际仅修改 `miniprogram/pkgTreasure/pages/product/product.wxss`；未涉及 WXML、JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。回滚时恢复 `.product-divider` 原宽度和颜色即可。
- 已将 Treasure 商品详情顶部三项正式改为 `值得推荐 / 已售 / 推荐官` 并接入真实统计口径：值得推荐读取每位买家最新有效评价中 `review_level=recommend` 的去重人数；已售按有效订单 `quantity` 求和，排除待付款、取消、关闭、支付失败、全额退款和测试订单；推荐官读取 `fc_product_referrer_applications` 中当前商品 `approved` 关系并按申请人去重。
- 商品订单和推荐官关系统计已改为分页读取，避免原固定条数截断；前端设置 2000 条安全上限，达到上限会警告后续迁移云端聚合。推荐官集合尚未创建时真实显示 `0`；权限或其他读取异常时显示 `--`，不把未知状态伪装成零。开发版推荐官演示数据不会进入商品详情统计。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.wxml`、`product.js`；未改 `app.json`，未写云数据库。读取 collection：`orders`、`fc_product_referrer_applications`；涉及订单字段 `product_id / quantity / order_status / pay_status / payment_status / refund_status / is_demo / is_test / data_source / review_status / review_level / user_fc_id`，推荐官字段 `product_id / productId / goods_id / goodsId / status / apply_status / applicant_fc_id / fc_id / applicant_id / _openid`。
- 本批不新增索引、权限或云函数；现有集合需允许商品详情读取必要的公开统计字段。风险点：当前统计仍在客户端聚合，大销量商品应迁移为云端聚合快照；旧订单若缺少支付字段，会沿用当前订单链按未取消、未退款有效订单计入。回滚点：恢复 WXML 第三项“真实评价”，恢复旧 `buildProductSaleStats` 按订单笔数统计并移除推荐官查询及分页辅助方法。
- 已重做 Treasure 商品详情顶部三项统计栏的边界：移除圆角小卡片和细外框，改为横向通栏欧碧浅绿 `#EAF8E2` 底带；三项之间使用白色间隔带明确分栏。数字和标签统一降为 `600` 字重，与上方商品名、`RMB` 价格的清爽字重一致；统计数据、跳转与点击反馈逻辑未改。
- 实际仅修改 `miniprogram/pkgTreasure/pages/product/product.wxss`；未涉及 WXML、JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。待真机确认浅绿底带、白色栏间距及文字清晰度；回滚时恢复 `.trust-stats / .trust-stat / .trust-stat__value / .trust-stat__label` 上一版覆盖即可。
- 已收紧 Treasure 商品详情主信息行左右边距：商品主信息容器扩展到视口两侧，取消外层卡片左右边框和圆角，只保留单层 `28rpx` 安全边距，避免页面边距与卡片内边距叠加；商品名更靠左、`RMB` 价格更靠右，中间分割线及下方统计保留。
- 实际仅修改 `miniprogram/pkgTreasure/pages/product/product.wxss`；未涉及 WXML、JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。待真机确认长商品名和价格在窄屏下不拥挤；回滚时恢复 `.product-card` 原仅 `padding-top: 30rpx` 的覆盖即可。
- 已调整 Treasure 商品详情主信息行：商品名和价格取消重粗字，改用更清爽的 `600` 字重；价格展示口径由 `¥8` 改为 `RMB 8`；恢复商品名与价格之间的浅灰绿色竖向分割线，并让价格垂直居中、右对齐。下方统计和购买逻辑未改。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.wxml`、`product.wxss`；未涉及 JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。待真机确认长商品名两行时分割线高度及 `RMB` 价格空间；回滚时恢复 `¥{{product.price}}` 并移除本批主信息行覆盖即可。
- 已将 Treasure 商品详情四个居中模块标题 `溯源 / 商品详情 / 购买说明 / 真实评价` 统一改为翠虬深绿 `#003C24`，与深灰正文形成明确区分，同时避免使用过亮绿色抢夺商品内容。
- 实际仅修改 `miniprogram/pkgTreasure/pages/product/product.wxss`；未涉及 WXML、JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。待真机确认深绿标题识别度；回滚时移除居中标题规则中的 `color: #003C24` 即可。
- 已删除 Treasure 商品详情真实评价区的副标题“买家留下的真实判断”，同时清理对应专用样式；保留居中的“真实评价”主标题和下方评价 / 空态内容。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.wxml`、`product.wxss`；未涉及 JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。回滚时在评价列表前恢复 `review-stream-title` 节点及其样式即可。
- 已修复“真实评价”标题因 `trust-head` 内层收缩导致视觉仍靠左的问题：评价标题现按整栏真正居中，副标题“买家留下的真实判断”同步居中并改为较柔和的说明色；空评价文案进一步降低字重和颜色，形成标题瑾瑜黑、副标题中灰、空态浅灰三层层级。
- 实际仅修改 `miniprogram/pkgTreasure/pages/product/product.wxss`；未涉及 WXML、JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。待真机确认评价标题居中及三层文字区分；回滚时移除 `.trust-card` 本批四组覆盖规则即可。
- 已将 Treasure 商品详情四个区块标题统一居中：`溯源 / 商品详情 / 购买说明 / 真实评价` 居中建立模块识别，具体溯源说明、详情正文、购买字段和评价内容继续左对齐，避免降低长内容可读性。
- 实际仅修改 `miniprogram/pkgTreasure/pages/product/product.wxss`；未涉及 WXML、JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。待真机确认四个标题居中后模块层级清楚；回滚时移除 `.info-card .section-head, .content-section .section-head` 覆盖即可。
- 已将 Treasure 商品详情的吸顶栏目改为视口通栏：`商品详情 / 购买说明 / 真实评价` 整体扩展到屏幕左右边缘，吸顶时使用完整白底遮住下方商品图，不再从两侧露底；栏目切换、吸顶和选中线逻辑未改。
- 实际仅修改 `miniprogram/pkgTreasure/pages/product/product.wxss`；未涉及 JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。待真机确认不同屏宽下吸顶栏无左右缝隙；回滚时移除 `.section-tabs` 新增的宽度和左右边距覆盖即可。
- 已按真机截图把 Treasure 商品详情的“商品详情”模块改为左右满格：模块容器扩展到视口两侧，详情图片取消内缩和圆角并铺满整行；标题与纯文字详情保留 `28rpx` 阅读边距。购买说明、真实评价及其他 Treasure 页面未改。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.wxml`、`product.wxss`；未涉及 JS、`app.json`、云数据库、collection、字段、索引、权限或云函数。
- 待实测：带单张和多段图文详情的商品，确认图片左右贴边、图片原比例完整显示，文字段落仍可读；回滚时移除 `content-section--detail` 类及对应覆盖样式即可。
- 已确认 Treasure 商品详情真实运行页为 `miniprogram/pkgTreasure/pages/product/product`，主包 `pages/product/product` 仅负责桥接跳转；本批只收口主媒体区与收藏心形。
- 商品主媒体区现明确使用视口内容宽度加两侧补偿实现横向满宽，移除卡片边距、圆角、边框和阴影；保留统一媒体容器供后续视频能力接入，本批未开发视频。
- 收藏心形已由设备字体字符改为本页固定 SVG：未收藏为圆润粗线空心，已收藏为洛神珠红实心；点击、身份校验、收藏存储和提示逻辑均未改变。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.wxml`、`product.wxss`，新增 `miniprogram/pkgTreasure/pages/product/assets/heart-outline.svg`、`heart-filled.svg`；未修改 `app.json`，未涉及云数据库、collection、字段、索引、权限或云函数。
- 已通过 `node --check miniprogram/pkgTreasure/pages/product/product.js` 与 `git diff --check`；待微信开发者工具和真机确认主图确实贴合屏幕两侧、两态心形比例与右下角位置。
- 风险点：不同基础库对 SVG 本地资源与 `calc()` 的渲染仍需真机确认；若目标基础库表现异常，回滚到明确固定宽度或改用 PNG 资源。
- 回滚点：恢复收藏区文字心形并删除两个 SVG；将媒体区宽度恢复为 `width: auto; margin: 0 -28rpx 24rpx`。
- 已强化 Treasure 商品详情“购买说明”三栏区分：商品规格、当前库存、履约方式仍归属同一组，但各自使用独立白底整行、12rpx 欧碧分隔带与更舒展的上下间距；标题使用瑾瑜黑，说明使用柔和灰，不新增图标或多套颜色。
- 已将 Treasure 商品详情“购买说明”各栏文字改为顶格对齐：隐藏该区域左侧缩进图标，使规格、库存、履约方式与“购买说明”标题共用左边缘；浅绿栏间分隔保持不变。
- 已把 Treasure 商品详情“购买说明”调整为逐栏展示：商品规格、当前库存、履约方式各占一栏，栏间使用欧碧浅绿底纹带分隔；仅调整 UI，不改变商品字段读取与履约逻辑。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.wxss`；未新增页面、未改 `app.json`、未涉及云数据库。
- 已完成 Treasure 商品详情第一版购买信息补齐：商品主信息区新增规格、库存展示；购买说明按到店自提、快递、同城配送、线上自动交付读取发布时保存的真实字段；移除消费者不应看到的“内测订单”开发说明。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.wxml`、`product.js`、`product.wxss`；未改发布流程、未新增页面、未改 `app.json`。
- 未改云数据库结构或数据；继续读取商品记录现有 `stock / specText / fulfillmentType / pickup* / express* / delivery* / shippingRegion / excludedRegion / online*` 字段。
- 已通过 `node --check miniprogram/pkgTreasure/pages/product/product.js` 与 `git diff --check`；待开发者工具分别用自提、快递、同城、线上商品实测文案回显。
- 已升级 Treasure 商品详情“购买说明”：原固定展示内容改为可点击的信息行，当前按真实商品数据生成 `商品规格 / 履约说明 / 使用说明 / 服务与售后`；点击任一行后从底部弹出对应详情，支持内容较多时纵向滚动，点击遮罩或关闭按钮退出。
- 履约详情按 `pickup / express / local / online` 分别读取现有自提地址、自提时间、联系电话、配送范围、运费、包邮门槛、发货时效、不配送地区、线上发放方式和使用说明。发布端尚未提供的七天退货、极速退款、商品参数等内容不伪造；只有商品记录已有真实售后说明时才显示“服务与售后”。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.js`、`product.wxml`、`product.wxss`；未新增页面、未修改 `app.json`，未写云数据库，未新增 collection、字段、索引、权限或云函数。
- 已通过 `node --check miniprogram/pkgTreasure/pages/product/product.js` 与本批三个页面文件的 `git diff --check`。待开发者工具分别实测四种履约类型、长说明滚动、遮罩关闭及底部安全区；风险点是发布链目前没有正式售后政策与结构化商品参数字段，因此对应入口会按真实数据缺省隐藏。回滚时恢复购买说明原固定 WXML，移除 `buildPurchaseGuideRows / openPurchaseGuideSheet` 及 `purchase-guide / purchase-sheet` 样式即可。
- 已升级 Treasure 商品详情“真实评价”：标题下新增 `值得推荐人数 / 评价买家数` 摘要；评价列表保留买家身份、已购买标识、真实评价日期、推荐态度和评价正文，并由旧卡片样式改为清爽的通栏分隔列表；超过三条时显示“查看其余评价”并在本页展开。
- 已修复评价正文加载闭环：商品存在持久化评价汇总时，过去会跳过订单评价正文读取，导致顶部有评价数量而列表显示空态；现在会按商品读取已完成评价订单、按买家保留最新有效评价并按时间倒序展示。评价日期改为明确的 `YYYY-MM-DD`。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.js`、`product.wxml`、`product.wxss`；未新增页面、未修改 `app.json`，未写云数据库。读取 collection：`orders`；沿用字段 `product_id / review_status / review_level / review_comment / review_time / reviewed_at / user_fc_id / user_nickname`，未新增字段、索引、权限或云函数。
- 已通过 `node --check miniprogram/pkgTreasure/pages/product/product.js` 与本批页面文件 `git diff --check`。待开发者工具实测无评价、1—3 条评价、超过 3 条评价、汇总存在但正文需要补载四种状态；风险点是订单集合读取权限不足时评价正文会安全降级为空列表并输出警告。回滚时移除评价摘要 WXML、`loadRecentReviews` 补载逻辑及本批评价样式覆盖即可。
- 已重做 Treasure 商品详情底部“店铺 / 联系”图标：移除临时文字图标“店”和“...”，替换为同一套深色圆角线性 SVG；店铺使用门店屋檐图形，联系使用三点对话气泡，统一为 `42rpx`，原点击、跳转和联系面板逻辑不变。
- 新增 `miniprogram/pkgTreasure/pages/product/assets/storefront.svg`、`contact-chat.svg`；实际修改 `product.wxml`、`product.wxss`。未修改 JS、`app.json`，未涉及云数据库、collection、字段、索引、权限或云函数。
- 已通过本批 WXML、WXSS、SVG 的 `git diff --check`。待开发者工具和真机确认本地 SVG 渲染、线条粗细及两个图标的视觉居中；风险点是极旧基础库可能存在本地 SVG 兼容差异。回滚时恢复原文字节点并删除两个新增 SVG 即可。
- 已继续升级 Treasure 商品详情底部购买操作区：点击“立即购买”不再直接创建订单，先从底部打开“确认购买”抽屉，集中展示商品缩略图、商品名、RMB 价格、规格、数量、履约方式和履约说明，用户点击“确认下单”后才进入原订单创建链路。
- 新增独立 `orderSubmitting` 状态与按钮文案 `正在提交 / 正在提交订单`，防止连续点击重复创建订单；商品下架和库存不足在打开确认层前与最终提交时各校验一次。提交过程中禁止关闭确认层，提交成功后关闭并进入原订单详情。
- 已核对底部另外两条主链：店铺继续进入现有企业资料主页，不新增店铺页；联系继续打开 `联系客服 / 申请销售合作` 选择层，个人身份只显示联系客服，企业身份才显示合作入口。底部已包含安全区内边距，正文使用 `210rpx` 底部预留避免遮挡。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.js`、`product.wxml`、`product.wxss`；未新增页面、未修改 `app.json`。本批没有写云数据库结构或新增字段；确认提交仍沿用原 `orders` 写入与 `fc_goods.stock` 扣减链，不新增 collection、索引、权限或云函数。
- 已通过 `node --check miniprogram/pkgTreasure/pages/product/product.js` 与本批页面文件 `git diff --check`。待开发者工具实测确认层打开/关闭、长商品名、四种履约说明、缺货、下架、连续点击和底部安全区。风险点：当前原订单链仍是前端创建订单后扣库存，并非云端事务，本批只增加前端防重复，不能替代并发库存事务。回滚时把 `buyProduct` 恢复为直接下单并移除 `buySheetVisible / orderSubmitting`、确认抽屉 WXML 和 `.buy-sheet*` 样式。
- 已修复 Treasure 商品详情“店铺”入口的主页身份状态：商品入口现在显式携带 `viewMode=public&source=product`，企业主页即使发现目标企业负责人 FC-ID 与当前用户相同，也强制按公开访客视图展示，不再出现企业本人使用的三横线管理菜单，顶部改为已有的返回箭头，点击返回商品详情。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.js`、`miniprogram/pkg/base/hunter_center/hunter_center.js`；未新增页面、未修改 `app.json`，未涉及云数据库、collection、字段、索引、权限或云函数。Base 页只增加商品入口的公开视图判定，其他入口的本人/访客规则不变。
- 已逐个通过两个 JS 文件的 `node --check` 与 `git diff --check`。待开发者工具分别使用企业负责人本人、其他登录用户和未登录访客从商品页进入企业主页，确认均显示返回箭头且无管理入口。风险点：公开主页当前仍以企业负责人 FC-ID 加载公开主体资料，这是既有企业主页数据口径，本批未重构主体查询。回滚时移除商品跳转参数和 `forcePublicView` 判定即可。
- 上一条“店铺入口”修正仍错误使用企业负责人 `FC-ID`，实际会打开个人主页；本批已纠正主体链路：商品详情优先传商品所属 `store_id`，企业主页再由店铺记录解析 `ENT-ID`，按现有企业主页布局加载企业资料、企业身份状态和该店商品；没有店铺 ID 时才直接使用商品的 `ENT-ID`。不再把企业负责人个人 ID 当作店铺主页主体。
- 企业公开主页新增 `targetPublisherIdType=store/entity` 的真实分流：读取 `fc_merchants` 店铺记录与 `fc_merchant_entities` 企业主体记录，构建公开企业 subject；页面保持访客态返回箭头、隐藏三横线管理菜单和身份切换。公开企业商品区改为按解析后的 `storeId / merchantId` 读取当前企业商品。
- 实际修改仍为 `miniprogram/pkgTreasure/pages/product/product.js`、`miniprogram/pkg/base/hunter_center/hunter_center.js`；未新增页面、未修改 `app.json`，未写云数据库。读取 collection：`fc_merchants`、`fc_merchant_entities`、`fc_goods`；沿用字段 `store_id / merchant_id / ent_id / merchant_entity_id / entity_id / enterprise_name / shop_name / status / review_status`，未新增字段、索引、权限或云函数。
- 已逐个通过两个 JS 文件的 `node --check` 与 `git diff --check`。待开发者工具确认从商品页进入后显示企业名称、企业认证样式、企业商品 tab 和返回箭头，而不是负责人个人昵称与 OPC 页面。风险点：历史商品若同时缺少有效 `store_id / merchant_id / ent_id`，仍只能提示企业主页不可用；需后台补齐商品主体归属。回滚时恢复商品入口按 `targetFcId` 跳转并移除 `loadPublicPartnerProfile` 及公开企业商品读取分支。
- 经真机截图确认，上述 `loadPublicPartnerProfile` 仍是一套另行拼装的公开企业模板，未复用企业本人主页完整数据链，导致真实 LOGO、主页模块配置和商品没有回显；该方向已撤销。商品入口不再进入该独立装配分支。
- 已只读核对云端真实记录：当前中石化商品 `pkgbase_goods_1783988665167` 的 `store_id / merchant_id` 均为 `ENT-000001`；企业主体 `fc_merchant_entities.ENT-000001` 有真实企业资料，`fc_merchants` 对应店铺有真实 `logo_url`，`fc_goods` 商品状态为 `onshelf / approved`。数据本身存在，问题确定为跳转绕开原主页数据链。
- 当前修正：当商品所属 `store_id / ENT-ID` 与当前在线企业主体一致时，店铺入口直接打开现有 `hunter_center` 的 `previewSelfAsVisitor=1` 状态。该状态复用企业本人主页原有的 LOGO、企业卡、简介、商品和模块配置加载，只把本人三横线管理入口切换为访客返回箭头；不再创建或维护另一套企业主页模板。
- 实际修改 `miniprogram/pkgTreasure/pages/product/product.js`，并从 `miniprogram/pkg/base/hunter_center/hunter_center.js` 撤回上一批新增的 `forcePublicView / loadPublicPartnerProfile / 公开企业商品分支`。未新增页面、未修改 `app.json`、未写云数据库；本批只读查询 `fc_goods / fc_merchants / fc_merchant_entities`，未新增字段、索引、权限或云函数。
- 已逐个通过两个 JS 文件的 `node --check` 与 `git diff --check`。待开发者工具从当前企业商品点击店铺，确认显示与企业自己进入时完全同一主页内容，仅顶部变为返回箭头。风险点：现有项目尚无“其他用户按任意 ENT-ID 打开同一企业主页”的通用公开路由；本批先修当前企业商品进入真实主页，不再用空模板伪装已完成。回滚时恢复商品入口上一个跳转实现即可。
- 最近只读排查商品发布页限购配置位置：真实运行页为 `miniprogram/pkgBase/pages/merchant_goods_publish/merchant_goods_publish`；“销售设置”当前顺序是 `可见范围 → 发货方式及动态履约字段 → 奖励类型/金额`。限购属于购买资格与数量政策，不应放在顶部价格/库存旁，也不应嵌入某一种发货方式内部。
- 已确定下一步 UI 位置：在完整发货方式动态区域之后、奖励设置之前新增单行入口 `限购规则`，默认摘要 `不限购`；点击打开独立设置层。设置层建议包含 `每单最多购买 / 累计限购 / 限购周期 / 限购依据`，加油券使用 `每单 1 件 + 永久累计 1 件 + 同一实名手机号`。本批只读未修改代码、`app.json` 或云数据库。
- 已完成商品限购第一版字段与 UI：发布页“销售设置”在发货详情之后、奖励设置之前新增 `限购规则` 入口，默认关闭并显示 `不限购`；商家主动开启后可设置 `每单最多 / 累计最多 / 每日、每月或永久 / 账号或实名手机号`。提交时校验正整数，累计上限不得小于每单上限。
- 商品详情确认购买层已加入数量加减：默认不限购商品显示 `− 1 +`，最大数量取库存与前端安全上限 99 的较小值；限购商品同时受每单上限和累计配置上限约束，上限为 1 时只显示数字 `1`，不显示加减按钮；订单 `quantity / unit_price / order_amount` 与库存扣减改为使用实际购买数量。
- 实际修改 `miniprogram/pkgBase/pages/merchant_goods_publish/merchant_goods_publish.js/.wxml/.wxss`、`miniprogram/pkgBase/services/goods-cloud-service.js`、`miniprogram/pkgTreasure/pages/product/product.js/.wxml/.wxss`；未新增页面、未修改 `app.json`。保存商品时会在 `fc_goods` 新增/更新字段：`purchase_limit_enabled / per_order_limit / total_purchase_limit / purchase_limit_period / purchase_limit_scope`；本批没有直接写云端现有商品数据，不需要索引。
- 已逐个通过三个 JS 文件的 `node --check` 与全部相关文件 `git diff --check`。待开发者工具实测默认不限购、每单限 1、每单限 5、库存少于限购上限及编辑商品回显。风险点：当前只完成配置、前端数量控制和订单数量金额联动；累计历史购买量与实名手机号尚未由云端原子校验，不能视为防绕过闭环。下一批需要把订单创建和库存扣减迁移到云函数，并按有效历史订单校验累计限购。回滚时移除上述五个商品字段、发布页限购面板和商品详情数量控件，恢复订单数量与库存扣减固定为 1。
- 已按确认购买截图把 `购买数量` 调整为信息区第一行，`商品规格` 移到第二行；实际仅修改 `miniprogram/pkgTreasure/pages/product/product.wxml`，未涉及 JS、`app.json` 或云数据库，已通过 `git diff --check`。
- 已确认当前商品发布的 `spec_text / specText` 只是单条展示文案，不能承载服装颜色、尺码等可选择规格，也不能表达不同规格价格、库存和图片。后续 SKU 不应硬编码颜色，而应采用通用结构：`sku_mode(single/multi)`、`spec_groups[{name, values}]`、`sku_list[{sku_id, option_value_ids, price, stock, image_url, status}]`；订单必须快照 `sku_id / sku_label / sku_price`。发布页建议把现有“商品规格”升级为 `规格与库存` 入口，默认仍为单规格，多规格时生成组合表逐项设置价格和库存。
- SKU 尚未施工。确认购买层后续保持购买数量第一行；多规格商品的“商品规格”行改为可点击选择，切换 SKU 后按该 SKU 库存重新计算数量上限，必要时自动把已选数量收紧到新上限。
- 已完成 SKU 与购买者填写信息的方案确认（只读设计，尚未施工）：SKU 只表达会改变价格、库存或具体货品的选项组合，例如颜色、尺码、容量；手机号、充值账号、车牌号、姓名等不属于 SKU，统一作为商品级“下单填写信息 / 履约信息字段”。商品需兼容 `单规格且无需填写 / 多规格选择 / 单规格但需填写 / 多规格且需填写` 四种组合。
- 多规格建议使用通用 `spec_groups + sku_list` 结构，每个 SKU 独立价格、库存、图片与上下架状态；买家必须选完整组合后才能确认下单，切换 SKU 后按该 SKU 库存和商品限购规则重新收紧数量。下单填写信息建议使用 `order_input_fields` 配置字段，支持文本、手机号、数字等基础类型以及必填、提示、校验、隐私说明；订单必须保存填写值快照，敏感信息不得用于前台公开展示。
- 本批未修改业务代码、`app.json` 或云数据库。后续施工预计涉及 `fc_goods` 新增 `sku_mode / spec_groups / sku_list / order_input_fields`，订单新增 SKU 与履约信息快照；需要云函数完成 SKU 价格、库存、限购和输入校验，不能只信任前端。
- 已结合用户提供的真实商家发布端参考图进一步收口交互：借鉴“单规格直接填写价格库存、多规格进入独立规格设置页、规格值可绑定图片、组合生成后批量设置价格库存”的主流程，但不照搬“统一型号 / 单级型号 / 多级型号”术语，前台统一为更易理解的 `单规格 / 多规格`。第一版多规格限制最多 2 个规格组，每组可新增多个规格值，自动生成 SKU 组合；支持规格值图片、组合价格、库存、商家编码和上下架，成本价与重量暂不作为首版必填项。
- 加油券等无 SKU 但需买家填写资料的商品，发布页在履约设置中增加独立 `下单信息` 入口，不占用规格结构；可配置实名手机号、充值手机号、姓名、车牌号、账号和备注等标准字段。若限购依据为实名手机号，限购身份字段必须读取实名资料，不能用买家自由填写的充值手机号代替。
- 已对照当前真实发布页截图完成改版范围判断：保留图片、名称、分类、销售设置、溯源、图文详情和底部草稿/审核主链；顶部现有固定 `价格 + 库存 + 商品规格文本` 需升级为动态 `规格与库存` 模块。默认单规格时继续直接填写价格、库存和销售单位/包装说明；选择多规格后改为 `价格和库存 去设置 >`，返回后只显示价格区间、SKU 数量和总库存，商品总库存由可售 SKU 求和，不允许另填一份总库存。
- 发布页还需补充轻量 `商品形态`（实物商品 / 卡券商品 / 服务商品）用于决定默认履约与下单信息模板，但不照搬参考 App 的普通商品、众筹预售等平台专属类型。销售设置顺序建议收口为 `可见范围 → 发货/履约方式及详情 → 下单信息 → 限购规则 → 推荐奖励`；现有自由文本 `商品规格` 不再承担 SKU，单规格下改名为 `销售单位/包装说明`。
- 已完成商品发布端 SKU 第一版：现有发布页新增 `单规格 / 多规格` 切换。单规格继续直接填写价格、库存与销售单位/包装说明；多规格打开同页全屏 `规格与库存` 编辑层，可添加最多 2 个规格组、每组最多 12 个规格值，第一组规格值可绑定图片，系统自动生成最多 100 个 SKU 组合，并支持逐项或批量填写价格库存、选填商家编码。
- 多规格保存时自动计算最低价格、价格区间摘要与总库存，发布表单的 `price / stock / specText` 同步生成兼容值；编辑旧商品默认回显为单规格，编辑新多规格商品可恢复规格组和 SKU 组合。实际修改 `miniprogram/pkgBase/pages/merchant_goods_publish/merchant_goods_publish.js/.wxml/.wxss`、`miniprogram/pkgBase/services/goods-cloud-service.js`。
- 本批未新增页面、未修改 `app.json`，已写入 `fc_goods` 新字段映射：`sku_mode / spec_groups / sku_list`；无需新增 collection 或索引，当前仍沿用商品 collection 权限。已通过两个 JS 文件 `node --check` 与相关文件 `git diff --check`。
- 待开发者工具实测：单/多规格切换、规格组和值增删、规格值图片上传、组合保值、批量设置、草稿保存、编辑回显及 100 组合上限。风险点：买家端 SKU 选择、订单 SKU 快照及云端按 SKU 原子扣库存尚未接入；多规格商品在这些闭环完成前不应正式对外成交。回滚时移除发布页 SKU 编辑层及 `sku_mode / spec_groups / sku_list` 映射，旧商品字段不受影响。
- 真机截图发现规格编辑层重复绘制了第二套标题和返回键，形成双导航；已移除编辑层自绘导航，统一保留微信原生导航栏，编辑层底部改为 `返回发布 / 保存` 双操作区。实际修改 `merchant_goods_publish.wxml/.wxss`，未涉及 JS、数据库或 `app.json`。
- 已按真实电商发布模式把原两种规格调整为三种：`统一规格 / 单层规格 / 组合规格`。统一规格直接填写一套价格库存；单层规格只允许 1 个规格分类；组合规格允许最多 2 个规格分类并生成笛卡尔组合。新增持久化字段 `sku_structure=uniform|single_level|multi_level`，原 `sku_mode=single|multi` 继续作为底层兼容字段；旧多规格商品按规格组数量自动识别层级。
- 实际修改 `merchant_goods_publish.js/.wxml`、`goods-cloud-service.js` 和本文件；未新增页面、未修改 `app.json`，未新增 collection 或索引。待实测三种类型切换，尤其是组合规格切换为单层规格时的二次确认与第二组数据清理。回滚时恢复两项规格选择并移除 `sku_structure` 映射即可。
- 已按真机反馈删除规格与库存编辑页顶部“添加颜色、尺码、容量等规格……”浅绿色说明条，只保留实际操作入口；修改 `merchant_goods_publish.wxml`，未涉及 JS、数据库或 `app.json`。
- 已按用户提供的单层规格参考调整 SKU 明细：保留规格值图片、规格名称、价格、库存、重量、添加规格值与批量设置；删除界面中的商家编码，并明确不加入划线价、商品编码、成本价、编码勾选和“可售卖”入口。批量设置现依次支持价格、每组合库存和选填重量。
- 实际修改 `merchant_goods_publish.js/.wxml/.wxss`、`goods-cloud-service.js`；`fc_goods.sku_list[]` 新增/读取 `weight`，不再生成 `merchantSkuCode`。未新增页面、collection、索引或云函数，未修改 `app.json`。待实测重量输入、批量重量留空和编辑回显。
- 已纠正上一批对参考图的误解并重做单层规格排版：单层规格不再展示“规格分类标签＋组合表”，而是直接展示 `型号列表`；每个型号为独立纵向表单，包含型号图片、型号名称、价格、库存、重量和删除操作；列表下方保留 `添加型号`，底部固定操作区按参考改为 `批量设置 / 保存`。用户明确不要的划线价、商品编码、成本价、编码勾选和可售卖入口均未加入。
- 实际修改 `merchant_goods_publish.js/.wxml/.wxss`；沿用现有 `spec_groups + sku_list` 数据结构，未新增数据库字段、页面、索引、权限或云函数，未修改 `app.json`。待实测空列表添加、连续添加、图片替换、删除、批量设置和保存回显。组合规格页面仍使用规格组与组合表，不受单层布局调整影响。
- 已修正单层规格首次进入的多余步骤：选择或再次打开单层规格时，如果尚无型号，系统自动创建并直接展示第一张通用型号表单；商家可立即填写，只有需要更多型号时才点击“添加型号”。实际仅修改 `merchant_goods_publish.js`，未涉及数据库结构、页面注册或 `app.json`。
- 已把 SKU 单位设计落地到发布页：新增商品级 `销售单位` 选择（件、个、盒、瓶、袋、份、套、张），统一规格及各 SKU 库存后缀跟随该单位；SKU 重量支持 `g/kg` 切换，并增加选填包装尺寸 `长×宽×高 cm`。单层型号图片由小缩略图放大为 `144rpx × 144rpx` 清晰上传区，组合规格同步支持重量单位与包装尺寸。
- 数据映射新增 `fc_goods.sales_unit`，`fc_goods.sku_list[]` 新增 `weightUnit / packageLength / packageWidth / packageHeight`（云端规范字段仍存于数组对象内）；实际修改 `merchant_goods_publish.js/.wxml/.wxss`、`goods-cloud-service.js`。未新增 collection、索引、权限、云函数或页面，未修改 `app.json`。待实测不同销售单位切换、g/kg 回显、尺寸输入和大图上传显示。
- 已完成 SKU 单位场景判断（本批只读设计）：真实实物 SKU 除重量外还可能需要包装尺寸（长/宽/高，统一 cm）用于物流计费；重量本身应支持 g/kg。商品销售单位（件、个、盒、瓶、份、张等）属于商品级字段，库存显示应跟随销售单位，不应固定写“件”。容量/净含量（ml、L、g、kg）通常应作为规格值或商品参数，不与物流重量混用；卡券、数字商品和服务商品不显示重量尺寸。
- 已将发布商品的“规格与库存”从页内全屏覆盖层改为 Base 分包内的真实独立页面 `merchant_goods_sku_editor`，并在 `app.json` 注册。发布页通过 `navigateTo + eventChannel` 传入当前 SKU 草稿；新页保存后回传规格组、SKU 列表、价格、库存和摘要，顶部微信原生返回键现在只返回上一级“发布商品”，不再退出到主页。旧页内 SKU WXML 覆盖层已删除，页面保留单层 / 组合规格编辑、大图、价格、库存、重量单位和包装尺寸。本批不涉及云数据库写入、collection、字段、索引、权限或云函数；待开发者工具实测原生返回、保存回传和发布表单保留。风险点：未点击保存直接返回会丢弃本次 SKU 页内修改，符合常规编辑页语义；回滚点为注销新页面并恢复发布页旧覆盖层。
- 已统一修正企业功能选择菜单的返回落点。真实菜单位于 `pkg/base/hunter_center/hunter_center`；发布商品、商品管理、查看订单、客户管理、收入资产、商务合作、基础设置原本均使用 `navigateTo`，但跳转成功时会主动关闭背后的三条横线菜单，导致目标页返回后只看到企业主页。现已取消这七个入口的自动关菜单行为，目标页继续使用微信原生返回，返回后直接恢复到已打开的“企业功能选择”位置；未给各业务页新增重复返回代码，也未改变页面路由。仅修改 `hunter_center.js`，不涉及 `app.json`、云数据库、collection、字段、索引、权限或云函数；待开发者工具逐项进入并返回验证。风险点：停留在业务页期间菜单状态会保留在上一页内存，属于本需求预期；回滚点为恢复两个 `navigateTo.success` 中的 `profileMenuOpen: false`。
- 已按正式商家发布端参考重排组合规格（多级型号）填写顺序，纠正当前只有一个规格分类时就提前生成价格库存列表的逻辑错误。组合规格现在分为两步：第一步必须完成两个规格分类，并给每个分类添加至少一个规格值；第一组规格值提供更清楚、更大的图片入口。仅在两组都完成后，第二步才生成笛卡尔 SKU 组合并显示逐组合价格、库存和批量设置。按钮不再使用“添加＋分类名”的模糊文案，统一为“添加规格值”，并增加第一 / 第二规格分类、进度说明及组合数量。旧的一组分类残留数据重新进入页面时会自动按新规则清空错误生成的 SKU 列表，等待补齐第二组；底层继续沿用 `spec_groups + sku_list`，未修改数据库字段、collection、索引、权限、云函数或 `app.json`。实际修改 `merchant_goods_sku_editor.js/.wxml/.wxss`；待实测颜色＋尺码、2×3 组合、图片上传、删除规格值后的组合重算、批量设置和保存回传。风险点：历史上被错误保存为 `multi_level` 但只有一组分类的草稿需补齐第二组后才能再次保存；回滚点为恢复原 `rebuildSkuList` 完成条件和原组合规格 WXML/WXSS。
- 已完成规格术语第一批统一：发布页前台“单层规格”改为用户确认的“单一规格”；单一规格编辑页不再混用“型号”，统一显示为“规格列表 / 规格名称 / 添加规格 / 规格组合”，规格名称输入提示最终收口为更直观的“如：红色、L码、500ml”，相关校验和批量库存提示同步使用“规格”。内部 `single_level`、`skuStructure`、`spec_groups`、`sku_list` 等兼容字段不改；历史单一规格组名称若为“型号”，进入新编辑页时会无损规范为“规格”。实际修改 `merchant_goods_publish.js`、`merchant_goods_sku_editor.js/.wxml`；未修改数据库结构、collection、索引、权限、云函数或 `app.json`。待实测发布页三种规格名称、旧草稿回显和单一规格保存；回滚点为恢复前台旧文案并移除历史名称兼容映射。
- 已补齐组合规格的重量与包装尺寸入口，同时避免每个组合默认重复填写。组合规格的每个可售组合继续独立填写价格和库存；新增“重量与包装尺寸”区，默认统一填写一次并实时应用到全部 SKU。商家开启“各组合分别设置”后，重量单位 `g/kg` 和包装尺寸 `长×宽×高 cm` 才会在每个组合内展开；从分别设置切回统一设置时会二次确认，并以第一组数据覆盖全部组合。历史 SKU 若物流数据不同，进入页面会自动识别并打开分别设置。图片继续绑定第一组选项，不在每个笛卡尔组合重复上传。实际修改 `merchant_goods_sku_editor.js/.wxml/.wxss`；继续使用既有 `sku_list[].weight / weightUnit / packageLength / packageWidth / packageHeight`，未新增 collection、字段、索引、权限、云函数或 `app.json`。待实测统一填写同步、分别设置切换、取消覆盖确认、旧数据识别和保存回传。风险点：切回统一设置并确认会主动覆盖各组合原物流差异；回滚点为移除物流模式状态和组合规格新增物流区。
- 已删除组合规格页三处多余流程说明：规格图片说明，以及添加第一 / 第二个商品选项后的绿色下一步提示块；图片入口、添加商品选项按钮和真实 SKU 逻辑均保留。仅修改 `merchant_goods_sku_editor.wxml/.wxss`，不涉及数据库、字段、索引、权限、云函数或 `app.json`；回滚点为恢复对应说明节点及样式。
- 已纠正组合规格被强制要求两个商品选项的错误限制。参考正式商家发布端，组合规格现在添加一组选项及其可选内容后即可生成 SKU 并设置价格库存；第二组选项为可选，商家确有颜色＋尺码等需求时再继续添加，系统随后重新生成笛卡尔组合。页面按钮明确显示“继续添加商品选项（可选）”，保存校验恢复为至少一组完整选项。实际修改 `merchant_goods_sku_editor.js/.wxml`；不涉及数据库、字段、collection、索引、权限、云函数或 `app.json`。待实测单组选项直接保存，以及新增第二组选项后的组合重算。回滚点为恢复多级规格固定两组的 `requiredGroupCount` 校验。

## 当前风险点

- 会员折扣本批只完成规则配置和云端存储，尚未进入商品可售价格、订单优惠明细、实付金额、退款及分账链路；在价格快照和优惠承担规则完成前，不得把该折扣文案显示为已生效的成交优惠。
- 主核心“更多”抽屉已消除代码层的同次触摸穿透和旧防抖冲突，但微信开发者工具与真机的触摸事件时序可能不同，仍需按连续切换场景进行真机复测。
- 企业公开店铺的合作推荐商品，本版只读取企业明确放入公开展示架且不属于其自营商品的条目；当前尚无独立的企业合作推荐授权清单，因此不能把操作人个人推荐、浏览或历史缓存自动并入企业店铺。后续接入完整合作销售关系时需新增明确的数据来源和授权校验。
- 企业 LOGO 当前同时写入旧经营资料 `fc_merchants.logo_url` 与当前身份快照 `fc_user_profiles.current_active_subject.logoUrl`；后续 ENT 主体资料正式表设计完成后，需要统一真实主存储字段，避免双写长期存在。
- 基础设置仍沿用旧 `fc_merchants` / `saveMerchantProfile` 存储链路；企业主体完全替代旧会员店后，需继续把基础设置字段迁移或同步到 ENT 主体口径。
- `fc_recommend_logs` 未创建或权限未开时，推荐中心会显示空态；后续真实推荐行为接入后需要补索引和权限。
- `merchant_entity_service` 未部署最新版本时，企业简介 500 字、资质保存、企业卡背面保存可能失败。
- `upgradeGuestToFcId` 未部署最新版本时，OPC 卡背面保存可能误落到旧升级逻辑。
- 云环境若没有自动建集合权限，`fc_partner_cards` 或 `fc_opc_cards` 需要在云开发控制台手动创建。
- 当前测试期曾启用自动审核 / 旧 active 企业兼容开关，正式审核后台上线前必须关闭。
- 旧 `fc_merchants` 会员店数据暂保留但主链绕开，不能直接物理删除，否则可能影响历史商品、订单、会员、收入数据。
- 旧测试数据如果只绑定 `openid` 或错误 `FC-ID`，不应通过前端兜底恢复，需要后台修正或重新提交。
- 企业密码变更后的“企业会话过期”规则已确定，但仍需代码检查和落地。

## 下一步建议

1. 部署 `merchant_entity_service` 并实测企业简介 500 字保存。
2. 真机测试企业简介编辑页和只读页。
3. 检查企业 / OPC 卡包 collection 是否存在并能写入。
4. 继续收口企业版经营入口权限：审核中只看资料，不允许发布商品、活动、任务。
5. 后续如需记录完整历史，写入 `PROJECT_PROGRESS_LEDGER.md`，不要再塞回本文件。

## 回滚点

- 商品详情购买信息补齐回滚：移除 `product.wxml` 的 `product-purchase-meta`，恢复原购买说明固定结构；移除 `product.js` 的 `stockText`、线上履约分支及新增履约摘要；删除 `product.wxss` 对应规格库存样式。
- 动态会员等级设置回滚：恢复 `merchant-member-rule-service.js` 固定五级默认数组和 `level_count: 5` 归一化，恢复会员规则页固定 V1-V5 WXML，并移除等级增删及折扣字段；已保存的新折扣字段可暂留但旧页面不会读取。
- 资料主页商品入口身份分流回滚：恢复 `hunter_center.js` 原 `handleTreasureBoxTap` 的 `targetFcId` 跳转，并移除 `treasure_box.js` 的 `targetSubjectId / targetSubjectType`、企业公开店铺合并逻辑；会同时恢复原主体错传和主页商品缺失问题，仅用于紧急回滚。
- 主核心底部导航双色状态回滚：恢复 `custom-tab-bar/index.wxss` 的三个 `.icon-shell--*.active` 方框样式，移除 `.tab-icon` 灰色 / 绿色滤镜及 Radar 文字选中样式。
- 主核心底部导航文案回滚：把 `custom-tab-bar/index.js` 五个 `list[].text` 恢复为空字符串即可隐藏文字，图标和跳转逻辑不受影响。
- 主核心“更多”抽屉修复回滚：移除 `custom-tab-bar/index.js` 的 `moreDrawerOpenedAt / moreDrawerTransitionLocked / moreDrawerUnlockTimer` 保护与第五项再次点击关闭分支，恢复原 `lastMoreDrawerTapAt` 时间防抖。
- 商品详情“信任与推荐”卡回滚：从 Git 历史恢复 `product.wxml` 的 `section-trust` 整块结构，并把顶部“愿意推荐”的 `data-section` 恢复为 `trust`。
- Base 默认内容栏回滚：移除 `getNextProfileTabForSubject`，把 `activeProfileTab` 初始值恢复为 `sticker`，并把相关调用恢复为 `getValidProfileTabForSubject(subject, this.data.activeProfileTab)`。
- 商品详情顶部统计回滚：把“愿意推荐”恢复为“推荐值”，移除两个统计项的 `catchtap / data-section`、`section-trust` 锚点、`handleSummaryStatTap` 和链接态 WXSS。
- 原生导航统一回滚：为 `bubble_publish.json / merchant_store_create.json` 恢复 `navigationStyle: custom`，并恢复对应 WXML 自绘导航结构、WXSS 导航样式及 `merchant_store_create.js` 导航高度计算与自绘返回事件。
- Treasure 商品详情 UI 回滚：恢复 `product.json` 原导航标题，并移除 `product.wxss` 底部“商品详情页 2026 轻量视觉收口”覆盖样式。
- 企业主页商品区回滚：移除 `hunter_center.js` 的 `goodsCloudService / partnerGoodsList / loadPartnerGoods / handlePartnerGoodsTap`，并把 `hunter_center.wxml` 商品 tab 恢复为固定空态，删除对应 WXSS 商品卡样式。
- 商品草稿分组回滚：移除发布页 `offerLatestDraft` 检测；移除商品管理“草稿”tab 和 `draftCount / isDraft` 分组，把 `review_status=draft` 恢复到默认 `goods_list` 分组。
- 商品发布页“溯源”输入回滚：把 `merchant_goods_publish.wxml` 的单行 `input.trace-field__input` 恢复为原多行 `textarea.trace-field__textarea`，同步恢复对应 WXSS；如需回滚整个键盘适配，再恢复底部操作栏常驻显示。
- 推荐值中心回滚：从 `app.json` 移除 `base/recommend_center/recommend_center`，删除 `miniprogram/pkg/base/recommend_center`，并恢复 `hunter_center` 推荐值点击入口前状态。
- 企业简介回滚：恢复 `hunter_center` 简介编辑 / 查看相关 WXML、WXSS、JS，以及 `merchant_entity_service.updatePartnerIntro` 字数上限。
- 更多抽屉回滚：恢复 `custom-tab-bar` 和 `hunter_center` 原本抽屉结构。
- 资质上传回滚：恢复 `merchant_apply_form` 上传压缩和旧文件清理前逻辑。
- 企业 / OPC 卡回滚：恢复 `hunter_center` 单面卡展示，并移除相关卡包 action。
- 文档瘦身回滚：从 Git 历史恢复本文件上一版本。

## 本批瘦身说明

- 删除旧调试流水、已被后续规则替代的身份按钮口径、旧店铺流程细节、卡片样式微调历史。
- 保留当前真实运行页、当前身份规则、当前风险点、待测事项和回滚点。
## 2026-07-23 新窗口交接：Treasure 商品详情页

- 当前施工模块：`Treasure`。
- 当前目标：继续逐项调整商品详情页，只处理商品详情页，不扩展到其他模块或视频后台。
- 新窗口启动后先确认真实运行文件，重点检查：
  - `miniprogram/pkgTreasure/pages/product/product.wxml`
  - `miniprogram/pkgTreasure/pages/product/product.wxss`
  - `miniprogram/pkgTreasure/pages/product/product.js`
  - `miniprogram/pkgTreasure/pages/product/product.json`
- 已确认的产品与 UI 规则：
  1. 商品主图 / 主媒体区进入详情页后应横向满屏展示，不留左右卡片边距，不使用卡片圆角；该结构要为以后上传和播放商品视频留出空间，但本阶段不开发视频功能。
  2. “购买说明”不是随意文案，应展示发布商品时商家填写、但主详情区尚未展示的真实字段：商品规格、当前库存、发货方式，以及发货方式对应的自提地址或配送说明。
  3. 商品图、商品名、价格、溯源、图文详情已在其他区域展示，不要在购买说明里重复堆放。
  4. 购买说明每个字段独占一行，标题与内容左对齐，使用浅绿色底纹或分隔带形成清楚分区。
  5. 商品详情、购买说明、真实评价是三个独立模块，必须通过留白、分隔底纹和容器层级清楚区分。
  6. 主图右下角收藏心形要圆润、丰满、有识别度，不能细瘦或局促；继续施工时优先核对真机效果，再决定使用固定 SVG 还是 CSS 图形。
  7. 用户要求继续“一处一处调整”，下一步先处理当前商品详情页主图和收藏心形的最终视觉，不要顺手修改其他页面。
- 云数据库：本批交接不涉及。
- collection / 字段：本批交接未新增、未修改。
- 索引 / 权限 / 云函数：不需要。
- 待实测：主图满宽、收藏心形、购买说明字段及三个模块分隔在微信开发者工具和真机上的显示。
- 风险点：上下文已经多次压缩，新窗口不得依据文件名或本段描述直接覆盖代码，必须重新读取上述真实运行文件后再修改。
- 回滚点：本段仅为交接记录，可删除本节回滚。

## 2026-07-24 商品发布组合规格流程

- 当前施工模块已切换为 `Base` 商品发布工具；本批仅调整发布商品的组合规格配置，不改 Treasure 商品详情页。
- 组合规格改为清晰的两步流程：第一步添加商品选项（如颜色、尺码、容量）并进入独立“规格内容”页批量填写；规格内容可同时绑定图片，图片只由第一组选项承载。商家完成一组选项即可下一步，第二、第三组选项均为可选，不再强制填写第二组选项。
- 第二步按第一组选项提供筛选标签，再逐项显示完整组合名称（例如 `口味：火腿月饼 / 数量：10个`），分别设置价格和库存，避免只显示 `10个 / 20个` 导致不知道正在编辑哪个商品类型。重量和包装尺寸继续默认统一设置，也可切换为各组合分别设置。
- 组合规格最多 3 个商品选项、最多生成 100 个可售组合；底层继续使用 `spec_groups + sku_list`，没有改变发布及保存的数据结构。
- 新增并注册 Base 分包页面 `pkgBase/pages/merchant_goods_spec_values/merchant_goods_spec_values`；实际修改 `miniprogram/app.json`、`merchant_goods_sku_editor.js/.wxml/.wxss`，新增 `merchant_goods_spec_values.js/.json/.wxml/.wxss`。
- 云数据库：本批不直接读写数据库；未新增 collection 或字段。索引、权限和云函数均不需要调整。
- 已完成两个 JS 文件 `node --check`、`app.json` / 页面 JSON 解析及相关文件 `git diff --check`。
- 待实测：新增一组选项直接下一步、继续添加第二/第三组选项、规格内容多行输入与图片上传、筛选切换后价格库存保持、返回规格再进入价格页、批量设置、统一/分别物流和保存回传。
- 风险点：规格图片在选择时即时上传云存储，用户中途取消可能留下未引用文件，后续应统一纳入草稿图片清理；买家端 SKU 选择、订单 SKU 快照和云端原子扣减库存仍需后续闭环。
- 回滚点：从 `app.json` 注销并删除 `merchant_goods_spec_values` 页面，恢复 `merchant_goods_sku_editor` 原一屏式组合编辑逻辑。
- 最近规则核对：组合规格不会天然破坏推荐体系，但必须限定为“同一商品的不同可选规格”。推荐奖励当前属于商品级规则：固定金额按一笔有效归因订单奖励一次，比例按该笔订单实际商品金额计算；订单必须快照实际 `sku_id / sku_label / sku_price`。推荐值 / 值得推荐继续按商品聚合，同一实名买家对同一商品只形成一次有效推荐判断，SKU 仅作为评价与经营分析明细，不因购买多个规格重复累计。若两个内容需要不同奖励、不同推荐评价或独立经营数据，应发布为两个商品，不能作为同一商品的 SKU。后续发布页应补充这条边界提示，并评估是否需要 `sku_list[].reward_override`；当前不建议立即开放 SKU 独立奖励，以免分账和商家配置复杂度失控。本次只读核对现行规则和代码，未修改业务代码、数据库、collection、字段、索引、权限或云函数。
- 最终产品决策已调整：当前发布商品只保留 `统一规格 / 单一规格`，删除前台“组合规格”入口和组合规格编辑主链。单一规格允许商家把组合信息直接写成清楚的规格名称，例如 `红色-L码 / 蓝色-M码 / 10个装`，每项独立设置图片、价格、库存、重量和包装尺寸；整件商品继续共用商品级推荐奖励、推荐值和评价口径。
- 本批已从 `app.json` 注销并删除临时新增的 `merchant_goods_spec_values` 四个页面文件；`merchant_goods_sku_editor` 已收口为纯单一规格编辑页，组合规格 WXML、JS 交互和 WXSS 已清除。发布页规格类型只剩两项。为避免历史草稿丢数据，读取旧 `multi_level` 或多规格组数据时只做兼容识别，并把已有可售组合平铺成单一规格后再编辑；保存后统一写回 `single_level`。
- 实际修改 `miniprogram/app.json`、`merchant_goods_publish.js`、`merchant_goods_sku_editor.js/.wxml/.wxss`，删除 `merchant_goods_spec_values.js/.json/.wxml/.wxss`；已通过两个 JS 的 `node --check`、`app.json` 解析和相关文件 `git diff --check`。未新增数据库 collection 或字段，不需要索引、权限或云函数。
- 待实测：发布页只显示两种规格类型；单一规格新增、删除、图片、价格库存、重量尺寸和批量设置；旧组合规格草稿自动平铺后的名称、价格、库存和图片保留情况。风险点：历史组合数据平铺后不再保留颜色、尺码的分组筛选能力，但每个原 SKU 仍作为独立规格保留。回滚点：恢复组合规格入口、组合编辑逻辑及 `merchant_goods_spec_values` 页面注册和文件。
- 最近只读审查确认：当前“单一规格”逻辑仍不能保证规格属于同一商品。规格名称是任意文本，提示中还允许 `套餐A`，商家可以实际填入不同商品、不同口味、不同套餐或不同功能；保存只校验名称非空、不重复、价格和库存有效，没有校验允许的差异类型。因此当前结构虽然删除了组合规格，但产品约束仍未完成。
- 下一步建议把单一规格改为“手动添加 SKU，但差异维度受控”：先选择本商品允许的差异类型，建议白名单为 `颜色 / 尺码或尺寸 / 容量或净含量 / 数量或包装`，最多选择两类；每条规格分别填写相应属性值，例如 `颜色=红色、尺码=L`，系统生成展示名称但不自动生成笛卡尔组合。规格只允许覆盖图片、价格、库存、重量和包装尺寸，不能拥有独立商品名、分类、详情、履约、奖励或评价。不同口味、型号、功能、内容、套餐、奖励规则或需要独立评价的对象必须分别发布为商品。还需增加商家确认与审核规则；仅靠前端无法识别两张图片是否真为同一商品。本批未修改业务代码、数据库、collection、字段、索引、权限或云函数。
- 2026-07-24 最新产品决策再次调整：发布页把前台“单一规格”更名为“多规格”。多规格仍属于同一个商品，但每个 SKU 允许独立设置价格、库存和推荐奖励；商品先设置默认奖励，SKU 未开启单独奖励时继承商品默认值，开启后可选择固定金额或成交金额比例并填写覆盖值。固定奖励不得高于该 SKU 售价，比例不得超过 100%。商品评价、值得推荐人数和推荐官人数仍按商品聚合，不因购买多个 SKU 重复累计。
- 本批已完成发布端第一版：`merchant_goods_publish` 向规格编辑页传递商品默认奖励；`merchant_goods_sku_editor` 每个规格增加奖励继承状态和可选独立奖励设置；`goods-cloud-service` 保留 `sku_list[].rewardOverrideEnabled / rewardType / bonusAmount`。实际修改 `merchant_goods_publish.js`、`merchant_goods_sku_editor.js/.wxml/.wxss`、`goods-cloud-service.js`。未修改 `app.json`，未新增 collection、索引、权限或云函数。
- 待实测：统一规格与多规格切换、默认奖励继承提示、固定金额 / 比例覆盖、奖励上限校验、草稿回显、保存后重新编辑。风险点：当前仅完成发布与存储配置，购买确认、订单 SKU 奖励快照、归因结算和退款回滚尚未消费 SKU 独立奖励字段，正式开放前必须补齐；回滚点为恢复“单一规格”文案，移除编辑页奖励覆盖控件及 `normalizeSkuList` 三个奖励子字段。
- 多规格编辑页底部操作区已按最新 UI 要求收口：删除可见的“批量设置”按钮，保存按钮改为左右通栏单主操作，使用 `36rpx` 安全边距、`96rpx` 高度和底部安全区。仅修改 `merchant_goods_sku_editor.wxml/.wxss`，规格、库存及奖励数据逻辑未改；待开发者工具和真机检查按钮宽度与安全区。回滚点为恢复双按钮结构和原 `.actions` flex 样式。
- 推荐奖励规则已进一步收口：统一规格允许选择固定金额或百分比；多规格强制使用百分比。由固定金额切换到多规格时会清空原奖励值并提示重新填写比例，历史多规格固定奖励草稿重新打开时也按相同规则清空，避免静默换算。多规格每项可继承商品默认比例或单独设置比例，页面随规格价格和比例实时显示“预计奖励 RMB XX”；默认比例和规格覆盖比例均不得超过 100%。实际修改 `merchant_goods_publish.js/.wxml`、`merchant_goods_sku_editor.js/.wxml/.wxss`；继续沿用 `fc_goods.reward_type / bonus_amount` 和 `sku_list[].rewardOverrideEnabled / rewardType / bonusAmount`，未新增 collection、索引、权限、云函数或 `app.json`。待实测固定金额切换多规格、历史草稿回显、默认比例继承、单项覆盖与预计金额刷新。风险点仍是订单 SKU 奖励快照与结算消费尚未闭环；回滚点为恢复多规格奖励类型选择及移除强制百分比校验。
- 新建商品的推荐奖励方式已默认设为百分比，初始前台显示“百分比 / %”；历史商品和草稿仍按各自已保存的奖励方式回显。同时修正本批多规格新增逻辑的内部枚举值，统一使用项目现行 `percentage`，避免误写 `percent` 导致读取和结算识别不一致。实际修改 `merchant_goods_publish.js`、`merchant_goods_sku_editor.js`；未改数据库结构、collection、索引、权限、云函数或 `app.json`。回滚点为把新建表单默认奖励恢复为 `fixed`，但不应回滚 `percentage` 枚举修正。
- 多规格卡片已删除推荐奖励标题下方的继承说明小字，保留标题、单独设置开关及有结果时的预计奖励金额。实际修改 `merchant_goods_sku_editor.wxml/.wxss`；无数据层影响。回滚点为恢复 `.reward-hint` 节点和样式。
- 多规格卡片字段标题由“规格名称”精简为“规格”，仅改前台文案，输入、校验和存储字段不变。实际修改 `merchant_goods_sku_editor.wxml`；无数据层影响。
- 多规格卡片已删除“包装尺寸（长×宽×高）”整行及对应 WXSS。历史 `sku_list[].packageLength / packageWidth / packageHeight` 字段继续由兼容层保留，不做数据库破坏性删除，新页面不再要求填写。实际修改 `merchant_goods_sku_editor.wxml/.wxss`；无 collection、索引、权限、云函数或 `app.json` 变化。回滚点为恢复包装尺寸节点及 `.size-fields` 样式。
- 发布商品页统一规格的库存输入框已删除右侧单位，避免与下方独立“销售单位”设置重复；库存数值、销售单位选择和保存字段均未改。实际修改 `merchant_goods_publish.wxml`；无数据层影响。回滚点为恢复库存输入框内的 `form.salesUnit` 后缀节点。
- 统一规格已补充可选“重量”输入和 `g/kg` 单位选择，与多规格的逐 SKU 重量能力保持一致。统一规格重量保存到 `fc_goods.weight / weight_unit`；多规格继续使用 `sku_list[].weight / weightUnit`，商品顶层重量在多规格模式下置空。实际修改 `merchant_goods_publish.js/.wxml/.wxss`、`goods-cloud-service.js`；未新增 collection、索引、权限、云函数或 `app.json`。待实测新建、草稿保存、编辑回显及 g/kg 切换。风险点：下单物流当前尚未按重量计算运费；回滚点为移除统一规格重量 UI、表单字段及云端映射。
- 统一规格的价格与库存由左右双列改为上下两行通栏输入框，仅调整发布页布局，不改变字段与校验。实际修改 `merchant_goods_publish.wxml/.wxss`；无数据层影响。回滚点为移除 `.uniform-price-stock` 单列覆盖样式。
- 原“销售单位/包装说明”字段已改为所有规格类型共用的“销售补充说明”，统一规格与多规格均显示并要求填写。多规格编辑页保存后不再用自动生成的规格名称覆盖 `specText`，保护商家填写内容。继续沿用 `fc_goods.spec_text`，未新增字段。实际修改 `merchant_goods_publish.js/.wxml`；无 collection、索引、权限、云函数或 `app.json` 变化。待实测多规格进入编辑页前后说明内容保持。回滚点为恢复单规格条件显示及 `skuSaved` 对 `form.specText` 的覆盖。
- 发布页“销售单位”已由固定选项改为商家直接输入，最多 6 个字符，适配件、盒、瓶、公斤、平方米等不同计量口径；新商品不再默认写入“件”，提交前必须填写。继续沿用 `fc_goods.sales_unit`，未新增字段。实际修改 `merchant_goods_publish.js/.wxml/.wxss`、`goods-cloud-service.js`；无 collection、索引、权限、云函数或 `app.json` 变化。待实测输入、草稿保存和编辑回显。回滚点为恢复单位 picker、固定选项及“件”默认值。
- 商品发布页推荐奖励入口文案由“奖励类型”改为“设置推荐奖励”，统一规格与多规格两种状态同步修改；奖励方式、比例/固定金额逻辑及存储字段均不变。实际修改 `merchant_goods_publish.wxml`；无数据层影响。回滚点为恢复原入口文案。
- 统一规格库存输入框恢复固定单位“件”，继续使用数字键盘，并新增提交校验：库存只能为大于等于 0 的整数。下方商家自填“销售单位”仍保留，用于商品前台计量描述，不改变库存统一按件计数的口径。实际修改 `merchant_goods_publish.js/.wxml`；无数据库结构变化。待实测数字键盘、整数校验和单位显示。回滚点为移除库存“件”后缀及统一规格整数校验。
- 多规格编辑页已删除每个规格卡片内的“推荐奖励 / 单独设置 / 预计奖励”整套交互；推荐奖励只在外层商品发布页统一设置，多规格商品外层继续强制使用百分比。保存多规格时会清空历史 SKU 级奖励覆盖值，`goods-cloud-service` 不再规范化或回写 `sku_list[]` 的奖励覆盖字段；商品级仍沿用 `fc_goods.reward_type / bonus_amount`。同时多规格库存单位固定显示“件”。实际修改 `merchant_goods_sku_editor.js/.wxml/.wxss`、`merchant_goods_publish.js`、`goods-cloud-service.js`；未新增 collection、字段、索引、权限、云函数或 `app.json`。待实测多规格编辑保存、外层百分比奖励和历史草稿清理。风险点仍是订单奖励快照与结算闭环尚待接入；回滚点为恢复 SKU 级奖励 UI、校验和三个覆盖字段。
- 商品推荐奖励已统一为百分比，不再区分固定金额与百分比。发布页原两行“设置推荐奖励 + 奖励比例”合并为一行输入，右侧固定 `%`；统一规格、多规格使用同一商品级比例。允许填写 `0.01–100` 且最多两位小数，例如 `0.03`、`12.5`。编辑历史固定金额商品时旧金额不会被误当比例，会清空并要求重新填写；保存统一写入 `fc_goods.reward_type = percentage`、比例继续使用 `bonus_amount`。实际修改 `merchant_goods_publish.js/.wxml/.wxss`、`goods-cloud-service.js`；未新增 collection、索引、权限、云函数或 `app.json`。待实测小数输入、历史商品编辑与草稿回显。风险点：订单奖励仍应按实际支付金额乘比例并采用高精度累计；回滚点为恢复奖励类型选择器和固定金额分支。
- 快递发货范围已按选择结果联动底部地区输入：`全国可发 / 全国大部分地区可发 / 不发偏远地区` 不显示额外输入框，只有 `仅指定地区` 显示“请输入指定地区”并在提交时必填。切换离开指定地区会清空旧输入；范围 picker 现在同时写入 `shippingScope` 选项值和 `shippingRegion` 展示文字，修复此前只改展示文字的问题。指定地区内容暂继续复用现有 `excluded_region` 兼容字段，未新增数据库字段。实际修改 `merchant_goods_publish.js/.wxml`；无 collection、索引、权限、云函数或 `app.json` 变化。待实测四种范围切换、草稿回显与指定地区校验。回滚点为恢复常驻“不配送地区”输入框及原 picker 回调。
- 多规格的每张规格卡片底部新增选填“补充说明”，用于说明该规格与其他规格的具体区别，最多 50 字；商品外层“销售补充说明”继续描述整件商品，两者职责分开。规格说明保存到现有 `fc_goods.sku_list[].specNote`（云端兼容读取 `spec_note`），未新增 collection。实际修改 `merchant_goods_sku_editor.js/.wxml`、`goods-cloud-service.js`；无需新增索引、权限、云函数或 `app.json`。待实测多规格保存、草稿/编辑回显及规格切换展示。风险点：买家端 SKU 选择与订单快照后续需同步展示并保存该说明；回滚点为移除规格卡片说明输入和 `normalizeSkuList` 映射。
- 补充说明位置最终收口：统一规格在商品发布页价格、库存下填写一份“销售补充说明”；多规格不再显示外层说明，改为每个规格卡片内分别填写“补充说明”。统一规格提交时外层说明必填，多规格不校验外层 `specText`，保存时会把商品级 `spec_text / specText` 置空，避免历史公共说明残留；规格差异继续保存到 `sku_list[].specNote`。实际修改 `merchant_goods_publish.js/.wxml`、`goods-cloud-service.js`；未新增 collection、索引、权限、云函数或 `app.json`。待实测统一/多规格切换、草稿保存和编辑回显。回滚点为恢复外层说明常驻显示与所有规格类型必填。
- 统一规格与多规格的补充说明占位示例已改为完整语句“例如：一盒包含12个”，删除容易被误解为规格名称的“单件 / 500g / 1盒装”。实际修改 `merchant_goods_publish.wxml`、`merchant_goods_sku_editor.wxml`；无数据层影响。回滚点为恢复原占位文案。
- 统一规格的“销售补充说明”已从库存下方移动到重量下方，使统一规格与多规格卡片的字段顺序一致为 `价格 → 库存 → 重量 → 补充说明`。仅调整 `merchant_goods_publish.wxml` 排版，不改变校验或存储。回滚点为把说明输入框移回价格库存组后。
- 商品分类入口已从顶部基础商品信息卡移动到“销售设置”的第一项，分类选择面板、校验和 `fc_goods.category` 存储逻辑保持不变；原基础信息卡的“销售单位”同步收口为最后一项。实际修改 `merchant_goods_publish.wxml`；无数据库结构、索引、权限、云函数或 `app.json` 变化。待实测真机分隔线与分类面板打开。回滚点为把商品分类入口移回基础信息卡末尾。
- 发布页前台文案将“商品分类 / 选择商品分类”统一改为“展示分类 / 选择展示分类”，明确 `好吃的、好玩的、好看的` 等属于平台自定义展示栏目，而非标准商品类目。底层继续使用 `form.category` 与 `fc_goods.category`，不迁移历史数据。实际修改 `merchant_goods_publish.wxml`；无数据层影响。回滚点为恢复原两处文案。
- 统一规格与多规格的重量栏排版已对齐：统一规格取消 `330rpx` 固定窄输入框，改为与多规格相同的 `116rpx` 标签宽度、输入区占满剩余空间，并统一输入框高度和字号；两处继续使用相同的 `g / kg` 单位选择，不改变重量字段、校验或保存逻辑。实际修改 `merchant_goods_publish.wxml/.wxss`；无数据库、索引、权限、云函数或 `app.json` 变化。待真机确认两种规格页面的左右对齐。回滚点为恢复 `.weight-entry` 固定宽度及原字号高度。
- 多规格卡片内的“补充说明”改用统一规格外层相同的整行输入框设计：删除左侧独立标签，输入框通栏显示“补充说明，例如：一盒包含12个”，让统一规格和多规格的填写方式保持一致。字段仍为 `sku_list[].specNote`，不改变校验与存储。实际修改 `merchant_goods_sku_editor.wxml/.wxss`；无数据库结构、索引、权限、云函数或 `app.json` 变化。待真机确认输入框高度和卡片间距。回滚点为恢复左标签加右输入框的 `.row` 结构。
- 最近排查记录：已逐项对照 Base 商品发布字段与 Treasure 真实运行详情页 `pkgTreasure/pages/product/product`。主图、商品名、商品级价格、统一规格补充说明、库存、履约信息、推荐奖励、溯源和图文详情已有读取或展示；展示分类、可见范围属于分发/访问控制字段，不应机械展示在详情正文。当前关键断点是多规格：详情页未读取 `sku_mode / sku_list`，没有买家规格选择，也未使用各规格的图片、价格、库存、重量和 `specNote`；统一规格及多规格的重量、销售单位也未在购买说明展示；限购虽限制本单数量，但规则未展示，累计限购未见按历史订单扣减。下一步应先补多规格选择与订单规格快照，再补购买说明字段，避免只做展示不形成下单闭环。本批只读排查，未修改业务代码、数据库或页面注册；风险点是多规格商品当前可能按商品级汇总价格/库存下单。
- Treasure 多规格购买第一项已形成真实主链：商品详情读取 `sku_mode / sku_list`，主价格显示最低规格价及必要的“起”，购买确认层必须先选择可售规格，并随选择切换规格图、价格、库存、补充说明和购买数量上限；订单保存 `sku_id / sku_label / sku_snapshot`，其中包含成交规格价格、图片、说明和重量信息。新增云函数 `create_goods_order`，把服务端商品/规格状态校验、权威价格计算、商品与规格库存扣减、订单创建放进同一个数据库事务，旧的客户端减库存方法已删除，避免先建订单后扣库存失败及并发超卖。实际修改 `miniprogram/pkgTreasure/pages/product/product.js/.wxml/.wxss`，新增 `cloudfunctions/create_goods_order/index.js/package.json`；未修改 `app.json`。涉及 `fc_goods` 读取及更新 `stock / sku_list / updated_at / updateTime`，涉及 `orders` 新建并新增或使用 `sku_id / skuId / sku_label / skuLabel / sku_snapshot`。无需新增索引；云函数需部署并具备读写 `fc_goods / orders` 的权限。已完成两个 JS 的 `node --check` 与相关文件 `git diff --check`。待实测：无规格商品、多规格切换、售罄规格、库存边界、快速重复点击、订单详情规格摘要和真机规格列表滚动。风险点：推荐收益快照仍由现有客户端逻辑生成，累计限购仍未收口到服务端事务，这两项需要后续逐项上线化；未部署新云函数时详情页会下单失败。回滚点：恢复商品详情直接写 `orders` 的逻辑并移除多规格选择 UI，同时删除 `create_goods_order` 云函数；但这会恢复客户端非原子扣库存风险，不建议作为长期方案。
- Treasure“购买说明”已与发布字段对齐：统一规格展示销售补充说明、重量、销售单位和库存；多规格展示全部可选规格，并逐项展示价格、规格库存、重量和补充说明；启用限购时新增独立“限购规则”，展示对象、周期、累计数量和每单数量。购买确认层同步展示所选规格说明、重量、销售单位和限购摘要，避免确认下单时丢失关键信息。快递为“仅指定地区”时，原兼容字段 `excluded_region` 在详情端改按“指定配送地区”解释，不再错误显示成“不配送地区”。实际修改 `miniprogram/pkgTreasure/pages/product/product.js/.wxml`；未新增 collection、字段、索引、权限、云函数或 `app.json`。已完成 JS `node --check` 和相关文件 `git diff --check`。待实测：统一/多规格购买说明抽屉、规格较多时的长列表、g/kg、指定配送地区及限购摘要换行。风险点：累计限购当前仍缺少按历史有效订单的服务端累计扣减，本批只把商家已配置规则准确展示并继续执行现有单笔数量上限；正式开放累计限购商品前必须把累计计数并入 `create_goods_order` 事务。回滚点：恢复原仅显示商品规格、当前库存与履约说明的 `buildPurchaseGuideRows`，并移除购买确认层新增字段。
- 用户订单列表已从客户端直接读取 `orders` 收口到 `goods_order_service.list_orders`：云函数先校验当前微信 `_openid + fc_id`，再只返回该账号名下订单，并兼容历史 `user_fc_id / userFcId / buyer_fc_id / buyerFcId` 归属字段。列表页同时删除“无真实订单时展示 5 条演示订单”的回退，上线后无订单只显示真实空态。实际修改 `cloudfunctions/goods_order_service/index.js`、`miniprogram/pkg/base/services/goods-order-service.js`、`miniprogram/pkg/base/base_orders/base_orders.js`；未修改 `app.json`、未新增 collection 或字段。涉及读取 `fc_user_profiles` 与 `orders`；需部署更新后的 `goods_order_service`，云函数需具备两表读取权限。当前查询不在服务端排序，无强制新增索引；数据量增长后建议为四种历史归属字段逐步收口，只保留规范字段 `orders.user_fc_id`，并建立该字段索引。已完成三个 JS 的 `node --check`。待实测：真实空态、各订单状态筛选、历史字段订单兼容、非本人 FC-ID 拒绝访问。风险点：列表当前一次最多返回最近 200 条，尚未做游标分页；商户订单链仍需按 ENT/店铺操作人权限单独收口，不能复用买家权限。回滚点：恢复 `fetchCloudOrders` 客户端直查，但不得恢复演示订单回退。
- 用户订单列表已增加渐进加载与加载状态：安全云函数返回的订单先按当前筛选条件匹配，首屏只渲染 20 条，内部 `scroll-view` 触底后每次追加 20 条；加载中、可继续加载和已到底均有明确状态，切换状态标签或搜索会自动回到该条件的第一页。实际修改 `miniprogram/pkg/base/base_orders/base_orders.js/.wxml/.wxss`；未新增 collection、字段、索引、权限、云函数或 `app.json`。已完成 JS `node --check` 与相关文件 `git diff --check`。待实测：超过 20 条订单触底追加、切换标签重置、搜索重置、加载期间空态不闪现。风险点：本批是客户端渐进渲染，云端仍有单次最多 200 条的上限；超过 200 条的真正游标分页需在历史订单归属字段统一为 `orders.user_fc_id` 后实施，避免四套兼容字段分页产生遗漏或重复。回滚点：移除 `ORDER_PAGE_SIZE`、触底事件和状态提示，恢复一次渲染全部安全返回订单。
- 用户订单列表的 200 条上限已完成服务端稳定游标分页：订单归属统一按规范字段 `orders.user_fc_id` 查询，新订单写入唯一且可排序的 `order_sort_key = 时间毫秒_订单号`；`goods_order_service.list_orders` 使用 `user_fc_id + order_sort_key` 复合条件倒序取 `pageSize + 1` 条并返回 `nextCursor / hasMore`，客户端在本地 20 条渐进渲染耗尽后继续拉取下一云端分页并去重追加。云端真实数据审计共 14 条订单，14 条均已使用 `user_fc_id`，历史别名字段为 0；已为这 14 条历史订单补齐 `order_sort_key`，并创建复合索引 `buyer_order_cursor`（`user_fc_id` 升序、`order_sort_key` 降序）。`create_goods_order` 与 `goods_order_service` 已部署到环境 `cloud1-8gi8g015cd3ae8de`，并通过云端 `CodeInfo` 复核：前者已包含 `order_sort_key`，后者已包含 `order_sort_key / nextCursor`。实际修改 `cloudfunctions/create_goods_order/index.js/package.json`、`cloudfunctions/goods_order_service/index.js/package.json`、`miniprogram/pkg/base/services/goods-order-service.js`、`miniprogram/pkg/base/base_orders/base_orders.js`，新增运维辅助脚本 `tools/tcb-nosql-exec.js`；两个函数包版本升至 `1.0.1` 用于部署缓存失效；未修改 `app.json`。涉及 collection：`orders`；新增字段：`order_sort_key`；新增索引：`buyer_order_cursor`。已完成五个 JS 的 `node --check`、`git diff --check`、历史迁移计数和索引查询验证。待实测：开发者工具内连续触底跨云端分页、切换状态与搜索后游标重置、分页过程中新增订单不重复。风险点：状态筛选仍在客户端执行，未来单页订单密集且当前状态匹配很少时，空筛选页可进一步升级为服务端状态过滤或自动续拉；支付完成、取消和退款对累计限购及推荐收益的最终状态回滚仍需结算系统阶段补齐。回滚点：恢复 `list_orders` 单次查询与客户端一次同步；数据库可删除 `orders.order_sort_key` 并删除索引 `buyer_order_cursor`，但会重新出现 200 条上限，不建议回滚。
- 买家订单状态标签的“假空页”风险已补齐：进入页面或切换 `可推荐 / 待评价 / 待付款 / 待发货 / 待收货 / 待核销 / 退款售后` 标签后，如果当前已加载云端页不足 20 条匹配记录且仍有后续页，页面会沿现有稳定游标自动续拉，直到凑够当前标签首屏或确认云端已经到底；自动续拉期间隐藏空态并统一显示“订单加载中”，避免目标订单在后续分页却错误提示暂无订单。考虑到“可推荐、待评价、售后”均为商品状态、评价状态和订单状态组合结果，本批未新增易失真的数据库冗余状态字段。实际修改 `miniprogram/pkg/base/base_orders/base_orders.js/.wxml`；未修改云函数、collection、字段、索引、权限或 `app.json`。已完成 JS `node --check` 与相关文件 `git diff --check`。待实测：历史订单超过 50 条时切换稀疏状态标签、连续自动跨页、快速切换标签及真正无匹配订单的空态。风险点：搜索仍只搜索当前已加载订单，后续应单独建设服务端订单搜索，避免输入每个字符时扫描全部历史订单。回滚点：移除 `isOrderAutoFilling / ensureCurrentViewCoverage` 及 WXML 自动加载状态判断，恢复仅手动触底读取下一页。
- 买家订单搜索已升级为服务端全历史搜索：前台停止输入 350ms 后才发起搜索，请求携带关键词并重置到云端第一页；`goods_order_service.list_orders` 在通过当前微信与 `fc_id` 归属校验后，沿 `user_fc_id + order_sort_key` 现有安全游标扫描该买家的历史订单，匹配订单号、商品名、店铺名和规格摘要，只返回匹配订单及下一游标。单次云函数最多扫描 10 批、每批 100 条，超过后由现有自动续拉继续，避免海量历史订单导致单次函数超时；快速连续输入时会丢弃旧关键词结果并等待最新搜索。实际修改 `cloudfunctions/goods_order_service/index.js/package.json`、`miniprogram/pkg/base/services/goods-order-service.js`、`miniprogram/pkg/base/base_orders/base_orders.js`；云函数版本升至 `1.0.2`，已部署环境 `cloud1-8gi8g015cd3ae8de`，并通过云端 `CodeInfo` 确认包含 `keyword / MAX_SEARCH_SCAN_BATCHES / nextCursor`。未新增 collection、字段、索引、权限或 `app.json`。已完成三个 JS 的 `node --check`、package JSON 解析和相关文件 `git diff --check`。待实测：订单号、商品名、店铺名、规格搜索，清空搜索，快速连续输入，以及匹配项位于 1000 条之后的自动续拉。风险点：当前为账号分区内的包含搜索，超大规模时应升级专用搜索索引；现阶段无需为 14 条真实订单提前引入额外搜索服务。回滚点：移除 `keyword` 参数、云端扫描匹配函数与前台 350ms 搜索刷新，恢复仅搜索已加载订单。
- 最近复核记录：对照旧“发布字段—商品详情”审计表再次检查真实运行页 `pkgTreasure/pages/product/product`、发布页 `pkgBase/pages/merchant_goods_publish` 及下单云函数。旧表中的多规格列表/图片/价格/库存/补充说明、重量、销售单位、指定配送地区和限购说明均已完成详情展示或下单使用；展示分类与可见范围继续只用于分发和访问控制，不应机械放进详情正文。累计限购也已从旧表的“缺失”升级为 `create_goods_order` 事务内真实校验：支持账号或实名手机号、日/月/永久周期，并原子更新 `fc_goods_purchase_limit_counters.purchased_quantity`。当前剩余上线风险集中在反向状态闭环：`goods_order_service` 取消未支付订单及后续退款完成时，尚未同步恢复商品/SKU 库存、释放累计限购计数和撤销待结算推荐收益；其中退款完成与收益撤销必须在支付/退款/结算状态机接入时统一处理。本批仅复核与更新任务记录，未修改业务代码、collection、字段、索引、权限、云函数或 `app.json`。下一步建议先完成真机回归；结算系统开工时必须同时实现取消/退款幂等回补。风险点是当前若未来开放真实取消/退款但未接回补服务，会造成库存和限购额度长期占用。回滚点仅为删除本条复核记录。
- 商品发布“展示分类”中的“虚拟服务”最终更名为总类“服务产品”，说明为“企服、设计、软件、咨询、AI、媒体、会员、订阅”；“企服”仅作为该分类下的一种服务方向，不再误作总分类名称。新建和再次保存统一写入 `fc_goods.category = 服务产品`；编辑历史 `category = 虚拟服务` 或短暂使用过的 `category = 企业服务` 商品时，均通过兼容映射正确回显为“服务产品”，不新增字段、不保留多个前台入口。实际修改 `pkgBase/config/goods-form-options.js`、`pkgBase/pages/merchant_goods_publish/merchant_goods_publish.js`、`pkgBase/services/goods-cloud-service.js`；无索引、权限、云函数或 `app.json` 变化。待实测分类弹层、历史商品编辑回显和保存。风险点：未被再次保存的历史记录数据库值仍可能是“虚拟服务 / 企业服务”，后续如存在精确分类查询应统一迁移。回滚点为恢复旧分类名称、描述并移除兼容映射。
- 发布页与 Treasure 商品详情页再次完成四层字段审计：发布表单、`goods-cloud-service` 保存、详情页读取、购买说明展示。主图/轮播、商品名称、统一/多规格价格库存、规格图与说明、重量、销售单位、限购、四类履约方式、推荐奖励、溯源和图文详情均已有对应展示或交互；展示分类用于搜索分发、可见范围用于访问控制，不放进购买说明正文。审计发现“线上自动发货”的 `onlineDeliveryMethod / onlineUseNote` 虽进入发布页提交对象，但此前未被 `goods-cloud-service` 写入或规范化读取，导致详情页既有的“发放方式 / 使用说明”无法获得真实数据；本批已补齐保存字段 `fc_goods.online_delivery_method / online_use_note` 及编辑读取映射。实际修改 `pkgBase/services/goods-cloud-service.js`；无新增 collection、索引、权限、云函数或 `app.json`。待实测线上自动发货商品发布、编辑回显及 Treasure 购买说明展开。风险点：历史线上交付商品若此前字段未落库，需要商家重新编辑补填；订单履约快照仍需在结算系统阶段统一固化，避免商品后改影响历史订单凭证。回滚点为移除两项规范化和保存映射，但会重新造成线上服务信息丢失。
- 2026-07-28 Base 身份主页顶部信息校准：个人版与合作伙伴版统一使用 `140rpx` 顶部预留、左右 `48rpx` 安全边距、`112rpx` 头像/企业 Logo 容器、内部 `110rpx` 图像和 `34rpx` 名称字号；修复个人版仅放大外框、内部头像仍为 `76rpx` 导致视觉明显偏小的问题。两种身份只保留内容语义差异，不再保留尺寸和基线差异。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss`；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待实测长昵称省略、头像圆角及个人/企业切换后的垂直对齐。风险点：个人长昵称的可用宽度随头像放大而减少。回滚点：将个人头像内图恢复为 `76rpx`、标题区域恢复旧边距和顶部预留，但会重新产生两版不一致。
- 2026-07-28 Base 个人功能菜单图标校准：个人版“账号与安全”不再复用“切换身份”图标，新增紫色系列盾牌加号图标 `account-security.svg`，保持与设置模块其他入口同一色系；仅替换个人菜单图标引用，不影响企业菜单、点击动作或页面跳转。实际新增 `miniprogram/images/merchant-menu/account-security.svg`，修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml`；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。待真机确认图标在菜单行内的清晰度与视觉尺寸。风险点仅为图标细节在低分辨率设备上的显示差异。回滚点为将该入口恢复引用 `switch-identity.svg` 并删除新增图标。
- 2026-07-28 Base 统一“邀请加入”本地收口：个人继续使用 FC 邀请链；合作伙伴以当前 ENT-ID 生成 30 天云端令牌，可由个人或另一经营主体接受，分别写入 `fc_node_relations` 的 `entity_invited_personal / entity_invited_entity`，明确 `affects_reward_binding=false`，不覆盖 FC 推荐归因、不授予企业权限。新增 `relationship_invite_service` 云函数及共享调用服务，扩展邀请页、普通注册回跳、企业创建后接受邀请，并在个人/企业菜单统一显示“邀请加入”。本次进一步修复普通用户真实档案位于 `fc_guest_profiles.openid` 的兼容读取，企业操作人授权由复合 OR 改为逐项校验；云函数会按需创建 `fc_relationship_invites / fc_node_relations`。企业入口仅开发版和体验版可见，正式版在真机验证前隐藏。实际修改/新增：`cloudfunctions/relationship_invite_service/index.js/package.json`、`miniprogram/shared/services/relationship-invite-service.js`、`miniprogram/pkg/base/invite/invite.js/.wxml/.wxss`、`miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml`、`miniprogram/pkg/base/register/register.js`、`miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js`、`miniprogram/pkgBase/services/merchant-cloud-service.js`，并同步更新业务规则、ID 绑定规则和功能登记。云函数尚未部署，由用户自行部署；建议为 `fc_relationship_invites.token`、`fc_node_relations.relation_key` 建唯一索引，并限制客户端直写。待实测：ENT→个人、ENT→ENT、普通用户注册回跳、创建企业后接受、重复接受、过期令牌和无权限主体。风险点：唯一索引未建立前并发接受仍可能生成重复关系；回滚点为隐藏企业邀请入口、恢复邀请页个人 FC 单链并删除新云函数/共享服务，不影响既有 FC 推荐关系。
- 2026-07-28 Base 企业菜单图标区分：新增粉色圆形关系图标 `commercial-cooperation.svg` 并仅替换“商务合作”入口；“邀请加入”继续保留原喇叭图标，避免合作模块两个入口使用同一图形。实际新增 `miniprogram/images/merchant-menu/commercial-cooperation.svg`，修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml`；不涉及数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认图标尺寸；回滚点为恢复“商务合作”引用 `business-cooperation.svg` 并删除新增图标。
- 2026-07-28 Base 身份主页背景图显示修复：个人与合作伙伴上传后的 `cloud://` 文件不再拼入内联 CSS `background-image`，改用小程序原生绝对定位 `<image mode="aspectFill">` 背景层；导航区与身份信息区继续共用同一背景字段，并补齐遮罩、内容层级和圆角裁切，解决图片不显示但身份区高度视觉异常的问题。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss`；继续沿用 `fc_user_profiles.profile_background_*` 与 `fc_merchant_entities.profile_background_*`，未新增 collection、字段、索引、权限、云函数或 `app.json`。待真机验证个人/企业上传、刷新回显、恢复默认及横竖图裁切。风险点：导航区和身份区为两个渲染容器，同图会分别 `aspectFill`；若后续要求像一张连续大图，需要再统一顶部壳层结构。回滚点为恢复两处内联 `background-image` 并删除 `.profile-background-media`，但会恢复云文件不显示问题。
- 2026-07-28 Base 身份主页背景图连续化：根据真机滑动反馈，取消导航区对背景图的第二次独立渲染；有自定义图片时滚动容器从页面顶部开始，身份信息区背景向上延伸到状态栏，固定导航只保留透明操作层，因此顶部成为一张连续图片。滚动超过导航高度后，导航恢复品牌底色保证按钮可读。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml/.wxss`；未改变数据库字段、collection、索引、权限、云函数或 `app.json`。已沿用原背景字段。待真机验证首屏连续性、小幅滚动、滚过身份区后的导航底色及个人/企业两版。风险点：不同机型状态栏高度需要真机确认动态 `navBarHeight` 与 `calc()` 的组合。回滚点为恢复导航区独立背景图片和固定 `page-scroll` 顶部内边距。
- 2026-07-28 Base 背景更换热区修复：顶部背景连续化后，身份区原右上角热区移动到固定导航下方并被导航覆盖，导致已有背景时无法再次打开更换操作。本批按动态 `navBarHeight` 将热区下移到导航栏下方右上角空白处，保留原 action sheet 和上传/恢复逻辑。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml`；不涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机验证不同机型点击位置；回滚点为移除热区动态 top，但会恢复点击失效。
- 2026-07-28 Base 背景布局与点击二次修复：移除背景模式下重复增加的 `navBarHeight` 内边距，恢复头像、名称和数据在默认背景时的原始位置；已有背景时不再使用滚动身份区内部热区，改为导航层下方独立固定透明热区，并在滚过顶部后自动隐藏，避免固定导航拦截点击。无背景时仍沿用身份区原热区。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss`；未新增数据库字段、collection、索引、权限、云函数或 `app.json`。待真机验证个人/企业位置一致及再次更换/恢复默认。风险点：热区只覆盖顶部右侧空白，不应延伸到名称或统计数据；回滚点为恢复动态 padding 和内部热区。
- 2026-07-28 Base 背景图最终结构收口：背景图与内容布局完全解耦，页面始终保留原 `navBarHeight` 顶部布局和身份区固定内边距；唯一一张原生 `<image mode="aspectFill">` 从身份区向上延伸到状态栏，使用固定显示框居中裁切，多余部分隐藏，不再因是否有背景改变头像、名称和统计数据坐标。原身份区右上角热区恢复并保持最高内容层级，可重复打开更换/恢复操作。推荐上传横图 `1500×1000px`（3:2），其他尺寸自动裁切而不拉伸。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss`；沿用原背景字段，不涉及新 collection、字段、索引、权限、云函数或 `app.json`。待真机验证个人/企业默认与自定义背景位置完全一致、横竖图裁切、再次更换和滚动导航。风险点：特别重要的文字不应放在原图边缘，因不同机型会发生少量安全裁切；回滚点为恢复背景存在时动态改变页面 padding 的旧方案，但不建议。
- 2026-07-28 Base 背景舞台结构纠正：此前尝试让身份区图片跨出 `scroll-view` 顶部，被滚动容器裁切后出现白色导航区，结构不成立。本批改为在滚动内容最外层建立独立背景舞台，固定高度为 `navBarHeight + 324rpx`；同层增加等高导航占位，身份区固定 `324rpx`，头像、名称和数据继续使用原坐标。背景只渲染一次并使用 `aspectFill`，推荐 `1500×1000px`，多余部分居中裁切；导航与身份区均透明覆盖在背景上，右上角原热区不变。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss`；未修改数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机验证默认/图片背景排版完全一致、背景覆盖状态栏至身份区底部、滚动和再次更换。风险点：若未来身份区新增信息导致高度变化，需同步调整 `324rpx` 舞台高度；回滚点为移除背景舞台和导航占位，恢复默认纯色背景。
- 2026-07-28 Base 背景固定高度方案撤回：真机确认 `324rpx` 会裁掉头像和统计数据，因此取消身份区固定高度，恢复默认背景下的原始自然高度和 `page-scroll` 顶部内边距。背景改为不参与布局的协调裁切层：导航与身份区各渲染同一张 `navBarHeight + 500rpx` 完整画布，导航显示顶部切片，身份区从 `-navBarHeight` 开始显示后续切片；两处缩放和裁切坐标一致，不再重复画面，也不改变内容坐标。图片继续使用 `aspectFill`，推荐 `1500×1000px`。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss`；未涉及数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机验证默认/图片背景信息位置一致、导航接缝、小幅滚动和再次更换。风险点：固定导航在内容滚动后会与身份切片分离，这是导航吸顶的正常行为；滚过导航高度后切回品牌纯色。回滚点为删除两处协调背景切片，恢复纯色顶部。
- 2026-07-28 Base 背景内容坐标修复：定位到 `.profile-identity-zone--image > view` 在有背景图时把头像姓名区原有的 `position: absolute` 覆盖为 `relative`，这是头像、企业名称和统计信息整体下移及被裁切的直接原因。本批删除该通用覆盖，保留头像姓名区原绝对坐标，只为统计区单独增加背景上方层级；背景图片继续作为绝对定位装饰层，不参与信息布局。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss`；未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机对比默认背景与自定义背景的头像、名称、统计坐标完全一致，并复测再次更换背景。风险点仅为背景图片本身文字可能与前景信息重叠，属于用户图片选取与裁切问题，不应再通过移动内容规避。回滚点为恢复通用子元素定位规则，但会重新引发信息整体位移，不建议回滚。
- 2026-07-28 Base 默认背景顶部接缝清理：恢复默认背景后，固定导航与身份信息区本应组成同一深绿模块，但导航底部仍残留用于旧结构补边的 `::after` 伪元素，真机显示为一条横向接缝。本批删除该补边伪元素及已失效的图片态覆盖规则，顶部两区直接使用相同背景衔接。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss`；未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机验证个人/企业默认背景交界处无横线，同时复测图片背景接缝。风险点为部分设备可能出现亚像素渲染缝，若仍存在应通过背景层重叠 1px 处理，不再增加可见分隔线。回滚点为恢复导航底部伪元素，但会恢复当前横线。
- 2026-07-28 Base 访客操作栏背景一致性修复：企业主页他人视角保留“关注 / 给TA发小纸条”两项核心关系动作，自己主页继续不显示。定位到自定义背景图片层会覆盖未建立层叠上下文的访客操作栏，造成图片背景时按钮消失、恢复默认背景后按钮又出现。本批仅为访客操作栏建立独立前景层级，使默认背景和图片背景均稳定显示同一组按钮，不改变按钮功能、身份信息坐标或自己主页。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss`；未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机验证他人预览在两种背景下按钮可见、可点击，自己主页无按钮。风险点为访客顶部区域天然比自己主页多一行动作高度，这是功能差异而非布局错误。回滚点为移除操作栏的定位与层级，但会恢复图片背景下按钮消失。
- 2026-07-28 Base 访客动作条与身份卡公开面接通：访客“关注 / 给TA发小纸条”由高大不等宽按钮收为 `76rpx` 等宽紧凑操作条，关注使用祖母绿实底，发小纸条使用高不透明浅底和翠虬文字，降低对主页背景与身份卡主视觉的压制。个人 OPC 卡与企业合作伙伴卡复用既有 `fc_opc_cards / fc_partner_cards.display_side` 主链：自己每次翻卡会保存公开默认面，上传背面后默认保存背面；本人和访客重新进入时均按云端 `display_side` 展示，有背面图才允许展示背面，否则安全回正面。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.js/.wxss`；未新增 collection、字段、索引、权限、云函数或 `app.json`，复用现有 `upgradeGuestToFcId.updateOpcCardDisplaySide` 与 `merchant_entity_service.updatePartnerCardDisplaySide`。待真机验证正反面切换、退出重进、他人预览、无背面图保护及按钮触达。风险点：若线上云函数版本早于现有 display-side action，需要重新部署对应两个云函数；回滚点为移除翻卡保存调用并恢复读取时固定正面，以及恢复旧动作条尺寸与配色。
- 2026-07-28 Base 主页可见刷新只读排查：确认真实运行页 `pkg/base/hunter_center` 首次进入时 `onLoad` 发起 `loadPublicProfile()`，随后小程序生命周期 `onShow` 再次发起同一加载，形成重复请求与重复 `setData`；合作伙伴链还依次执行身份校验、经营主体读取、店铺读取，再异步读取身份卡背面、商品和其他内容，头像云文件另经 `getTempFileURL` 转换，因此当前体验是“空数据/快照 → 主资料 → 头像 → 卡片 → 商品”分段刷新。小红书类 App 通常采用本地持久缓存首帧、内存页面保活、预加载、合并接口和后台静默更新，所以加载并非不存在，而是不暴露给用户。本批仅排查并记录，未修改代码、数据库、collection、字段、索引、权限、云函数或 `app.json`。下一步建议先做 Base 主页第一阶段性能收口：阻止首次 `onShow` 重复加载、增加请求去重与页面级缓存、缓存数据先渲染、云端后台更新时仅对变化字段 `setData`。风险点：直接删掉 `onShow` 刷新会影响从编辑页返回后的资料更新，实施时必须用 dirty 标记或时间戳刷新替代。回滚点仅为删除本条排查记录。
- 2026-07-28 全小程序加载第一批优化：扫描主包、`pkg` 兼容分包及 Treasure / Radar / Bubble / Task / Base 五个业务域共 159 个 JS 文件，确认主要可见延时来自首次 `onLoad + onShow` 重复请求、同页并发触发未去重、云端查询串行及多次分段 `setData`。本批先处理真实高频主链：`pages/base/base`、`pages/radar/radar`、`pkg/base/hunter_center`、`pkgTreasure/pages/product/product` 首次进入均跳过紧随 `onLoad` 的首个 `onShow` 重复刷新，后续从子页返回仍保留刷新；四页增加在途 Promise 去重，Radar 的活动与个人信号并发加载，企业主页的经营主体与店铺并发读取，商品详情的信任数据、销量统计和实名状态并发读取；共享 `user-state-service` 的订单统计与邀请统计也改为并发。实际修改上述 4 个页面 JS 和 `miniprogram/shared/services/user-state-service.js`；`node --check` 全部通过。未修改 `app.json`，未涉及数据库结构、collection、字段、索引、权限或云函数。待真机重点验证首次进入请求次数、四页返回刷新、Radar 下拉刷新、商品下单后详情刷新和企业/个人身份切换。风险点：本批只消除重复和串行等待，尚未引入跨会话页面快照缓存；后续第二批应按页面脏标记与 TTL 小批次覆盖管理列表，不能机械删除 `onShow`。回滚点为移除四页的 `_skipNextOnShow*`、在途 Promise 包装及并发读取，恢复原生命周期调用。
- 2026-07-28 Base 资料主页“我推荐的宝藏”信息层级调整：横向商品流的每个商品单元之间增加 `#BFC7C3` 细竖分隔线，商品名与价格统一改为常规字重，区块标题继续保留标题层级；仅修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss`，未影响点击、数据加载或主链。未涉及数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认分隔线高度、横向滚动和最后一项末尾表现。风险点仅为窄屏下分隔线视觉密度；回滚点为删除商品项 `::after` 并恢复两处字重。
- 2026-07-28 Base 推荐宝藏分隔线真机校准：根据真机反馈，将商品间竖分隔线从整个商品单元高度收至图片区固定 `292rpx`，不再延伸到商品名和价格区域；实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss`。未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认分隔线与图片上下边缘齐平。风险点仅为未来图片尺寸变化时需同步分隔线高度；回滚点为恢复 `bottom: 0`，但会重新延伸到文字区。
- 2026-07-28 Base 资料主页模块分区校准：在上方身份展示模块与“我推荐的宝藏”模块之间增加全宽 `14rpx` 青白 `#EAF8E2` 分隔带，与页面下方模块分隔规格保持一致；实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss`。未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认上下模块断开感和留白。风险点仅为分隔带会占用少量纵向空间；回滚点为将该区块 `border-top` 恢复为 `0`。
- 2026-07-28 Base 推荐宝藏顶部模块分隔真机修正：真机确认浅绿色分隔带紧贴上方大图时容易被误认为图片底边，现为“我推荐的宝藏”区块增加 `28rpx` 顶部白色呼吸区，再进入全宽青白分隔带，保留模块分区但解除贴图感；实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss`。未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认白色留白、分隔带与标题间距节奏。风险点为页面纵向增加 `28rpx`；回滚点为将该区块顶部 margin 恢复为 `0`。
- 2026-07-28 Base 资料主页顶部背景直角化：移除身份背景模块容器及图片背景切片的底部左右圆角，使导航至身份数据区域保持完整直角通栏，不再在顶部模块底边出现圆角裁切；实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss`。未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机验证个人版、合作伙伴版及默认/自定义背景四种组合。风险点仅为原阴影边缘视觉会更平直；回滚点为恢复两处 `0 0 32rpx 32rpx`。
- 2026-07-28 Base 推荐区标题精简：资料主页本人视角“我推荐的宝藏”改为“我的推荐”，他人视角同步由“TA推荐的宝藏”改为“TA的推荐”，移除“宝藏”字样并统一命名结构；实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml`。未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认标题显示；无业务风险。回滚点为恢复原两处标题文案。
- 2026-07-28 Base 默认背景顶部接缝再次修复：固定导航背景与身份背景原本恰好同坐标相接，恢复默认纯色背景时部分真机会出现亚像素横线；现将身份背景向上重叠 `2rpx`，并等量补回顶部 padding，消除接缝且保持头像、名称和统计信息坐标不变，个人版与合作伙伴版同步处理。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss`。未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机反复验证自定义背景与默认背景切换。风险点为不同屏幕缩放下重叠量可能存在轻微差异；回滚点为将两组 `142rpx` 恢复为 `140rpx`。
- 2026-07-28 Base 默认背景接缝结构性修复：上一轮移动身份内容层 `2rpx` 后真机横线仍存在，确认需直接覆盖固定导航自身的渲染底边。本批恢复身份区原 `140rpx` 布局坐标，移除导航 WXML 内联 `overflow: hidden`，默认纯色背景下由导航层向下延伸 `4rpx` 同色覆盖带；自定义图片背景仍保持 `overflow: hidden`，不会出现纯色覆盖。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss`。未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机反复执行自定义背景与默认背景切换。风险点为少数旧基础库对 `:not()` 支持差异；回滚点为移除导航 `::after`、恢复内联裁切，并恢复上一轮 `142rpx` 重叠方案。
- 2026-07-28 Base 推荐模块标题带重构：将“我的推荐 / TA的推荐”从白色内容区移入全宽青白 `#EAF8E2` 分隔带并水平、垂直居中，原装饰性细分隔线升级为 `72rpx` 功能标题带；“管理 / 进入店铺 / 查看更多”继续独立保留在白色内容区右侧。标题字号调整为 `30rpx`、中等字重，避免分隔带视觉过重。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss`。未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认标题带宽度、居中和管理入口间距。风险点为模块整体纵向高度略有变化；回滚点为将标题放回 header、恢复 `14rpx` 顶部边框及旧 padding。
- 2026-07-28 Base 合作伙伴简介标题带重构：将合作伙伴简介的动态标题 `partnerIntroTitle` 从白色内容行移入全宽青白 `#EAF8E2` 分隔带并居中，白色区域只保留简介摘要和箭头；标题带及正文区域均继续调用现有 `handlePartnerIntroTap`，本人进入编辑、访客进入查看。编辑页原 `partnerIntroDraftTitle`、`updatePartnerIntro` 云函数保存和回显主链保持不变，因此标题仍可编辑。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml/.wxss`；未修改 JS、数据库结构、collection、字段、索引、权限、云函数或 `app.json`，继续沿用既有企业简介标题字段。待真机验证动态标题居中、编辑保存即时回显及访客查看。风险点仅为超长标题最多 20 字时的单行空间；回滚点为把动态标题放回白色内容区并恢复顶部细分隔线。
- 2026-07-28 Base 简介摘要字号校准：参考学习 App 的“标题清晰、说明小一档”信息层级，将资料主页简介摘要由过大的 `42rpx` 收至 `32rpx`，行高由不匹配的 `40rpx` 调整为 `44rpx`，继续使用浅灰、常规字重和最多两行；OPC 与合作伙伴简介共用同一规格。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxss`。未涉及 JS、数据库、collection、字段、索引、权限、云函数或 `app.json`。待真机确认长简介两行截断及箭头对齐。风险点仅为长文案显示的信息量略增加；回滚点为恢复 `42rpx/40rpx`，但不建议。
- 2026-07-29 自然人首次注册链路只读审计：确认真实入口为主包 `pages/register/register` 桥接至 `pkg/base/register/register`；无缓存身份的新用户先看到品牌入口，点击“注册账号”后在无有效邀请时进入普通用户轻注册，填写全平台唯一昵称、两次 6–24 位密码并同意社区规则，通过 `guest_profile_service.ensureGuestProfile` 写入 `fc_nicknames` 与 `fc_guest_profiles`，密码使用 PBKDF2-SHA256、随机盐、120000 次迭代，成功后本地写入 GUEST-ID/普通用户当前身份并进入 Bubble。该链路不要求手机号、FC-ID、邀请来源或默认上级，符合现行加入规则。发现高风险：云函数更新已存在 `guest_id` 对应昵称/密码及档案时未校验原档案 `openid` 与当前微信一致，若 GUEST-ID 泄露可能被跨账号改写；另有两集合非事务写入导致昵称已占用但档案创建失败的孤儿记录风险，并发昵称唯一性仍依赖索引/事务。实际仅更新 `internal_docs/CURRENT_TASK.md`，未修改业务代码。涉及 collection：`fc_nicknames`、`fc_guest_profiles`，字段包括 `nickname`、`guest_id`、`openid/_openid`、`password_hash/salt/algo/iterations/set`、`identity_stage`。下一步建议先真机执行一次全新昵称注册并核对两集合，再单独开安全修复小批次。回滚点为删除本条排查记录。
- 2026-07-29 普通用户购买资格只读补查：用户确认普通用户唯一昵称形成 GUEST-ID 后，应可承接推荐归因、购买等基础行为，FC-ID 仅在后续创建 OPC 时生成。现有注册链可在 `fc_guest_profiles` 保存 `inviter_fc_id / source_touch_record_id / source_type / attribution_status`，具备普通用户推荐归因承接字段；但 Treasure 商品详情 `ensureFcIdentity()`、订单草稿 `user_fc_id`、`create_goods_order.resolveBuyerFcId()`、`goods_order_service` 及前端订单服务均强制要求 FC-ID，并查询 `fc_user_profiles`，普通用户只有 GUEST-ID 时会被注册引导拦截，无法购买和管理订单。因此“普通用户注册后可购买”当前明确未跑通，是进入企业发布链前需要登记的结构性阻断。实际仅更新 `internal_docs/CURRENT_TASK.md`，未修改业务代码。涉及 `orders` 当前买家字段 `user_fc_id` 及限购键 `fc_*`；后续修复需设计兼容的 `buyer_identity_type / buyer_identity_id / user_guest_id` 或统一账号主体键，同时兼容历史 FC 订单、订单权限、限购和退款。回滚点为删除本条排查记录。
- 2026-07-29 普通用户档案所有权安全修复：针对 `guest_profile_service.ensureGuestProfile` 可凭客户端 GUEST-ID 更新已有昵称凭证和档案、但未校验原账号 openid 的风险，新增 `assertGuestOwner`；已有 `fc_guest_profiles`、按昵称命中的 `fc_nicknames`、按 GUEST-ID 命中的 `fc_nicknames` 在修改前均校验记录原 `openid/_openid` 与当前微信 openid，一旦不一致返回 `GUEST_OWNERSHIP_MISMATCH`，未取得云端 openid 返回 `NO_OPENID`。同一 openid 仍允许创建多个不同昵称账号，不在注册阶段限制账号数量；跨设备登录继续走昵称和原密码验证。本批修改 `cloudfunctions/guest_profile_service/index.js`，不新增 collection 或字段，不修改 `app.json`；需要重新部署 `guest_profile_service` 云函数后线上生效。待测试本人重复确保档案成功、不同 openid 伪造同一 GUEST-ID 被拒绝、新昵称正常注册。风险点：历史记录若 `openid/_openid` 均为空仍只能依赖昵称密码链补认领，后续需专项迁移；回滚点为移除所有权断言，但会恢复越权风险。
- 2026-07-29 `guest_profile_service` 部署通道排查：本地函数目录仅 2 个文件、约 12KB，无 `node_modules`；Codex 全局 CloudBase CLI 为 3.6.3，运行于系统 Node v24.18.0，首次受沙箱禁止写入 `C:\Users\Lenovo\.config\.cloudbase` 阻断，放行后 COS 部署超过 124 秒超时。改用 ZIP 后 CLI 因解析并打包 `wx-server-sdk: latest` 依赖，产物超过 1.5MB 而明确拒绝，要求 COS。微信开发者工具使用内置 Node 18、既有登录态和自身 COS 上传链路，因此用户手动部署通常一次成功。线上详情复核仍为 `ModTime=2026-06-13 11:18:20`，不含 `assertGuestOwner / GUEST_OWNERSHIP_MISMATCH`，说明本次安全修复尚未上线。后续本项目云函数建议由用户在微信开发者工具点击“上传并部署：云端安装依赖”，Codex随后读取线上 CodeInfo 验证，不再把 CLI 超时视为成功。未新增数据库字段、索引或权限；回滚点仅为删除本条部署排查记录。
- 2026-07-29 微信开发者工具 CLI 云函数部署通道接通：确认 `D:\微信web开发者工具\cli.bat cloud functions deploy` 可复用开发者工具已登录会话，并以 `--remote-npm-install --project <项目路径> --env <环境ID> --names <函数名>` 等价执行“上传并部署：云端安装依赖”。命令在 Codex 外层 124 秒超时前未输出完成状态，但云端实际已完成；随后线上详情核验 `guest_profile_service ModTime=2026-07-29 09:06:55`，且 CodeInfo 同时包含 `assertGuestOwner` 与 `GUEST_OWNERSHIP_MISMATCH`，安全修复已生效。后续优先使用开发者工具 CLI 通道，超时后必须查询线上 CodeInfo，不再使用系统 Node 24 下的全局 TCB CLI直接部署。实际未新增业务文件、数据库字段、索引或权限；回滚点为重新部署修复前函数版本。
- 2026-07-29 普通用户注册原子性与历史账号认领修复：`guest_profile_service` 将昵称占用 `fc_nicknames` 与普通用户档案 `fc_guest_profiles` 的查询、所有权校验、写入统一放入云数据库事务，任一写入失败整体回滚，避免昵称孤立占用；已有档案缺少 `openid/_openid` 时返回 `GUEST_OWNER_UNVERIFIED`，禁止仅凭 GUEST-ID 直接改写。`identityPasswordAuth` 在昵称+原密码验证成功或同 openid 合法补设密码后，同时回写 `fc_nicknames` 与 `fc_guest_profiles.openid/last_login_at/updated_at`，形成历史账号安全认领通道。同一微信仍允许创建多个昵称账号。实际修改 `cloudfunctions/guest_profile_service/index.js`、`cloudfunctions/identityPasswordAuth/index.js`；不新增 collection，新增/补写字段仅为 `fc_guest_profiles.last_login_at`，沿用 `openid/updated_at`。需要部署两个云函数。风险点：云数据库仍建议为 `fc_nicknames.nickname` 建唯一索引，防止不同事务高并发同时插入同昵称；回滚点为恢复两函数上一线上版本。
- 2026-07-29 上述两函数部署状态复核：开发者工具 CLI 双函数部署在 Codex 外层 124 秒超时，线上读取确认未更新：`guest_profile_service ModTime=2026-07-29 09:06:55` 且不含 `runTransaction / GUEST_OWNER_UNVERIFIED`；`identityPasswordAuth ModTime=2026-06-13 11:18:19` 且不含 `GUEST_PROFILES_COLLECTION`。本地代码与 `node --check` 已通过，但本批新修复尚未上线，不能标记完成。下一步由用户在微信开发者工具分别对两个函数执行“上传并部署：云端安装依赖”，随后必须再次核验线上 CodeInfo。未涉及新 collection、索引或权限；回滚点为恢复本地修改前版本。
- 2026-07-29 注册安全第二批线上确认：用户通过微信开发者工具手动部署后，线上 `guest_profile_service ModTime=2026-07-29 09:21:33`，CodeInfo 已包含 `runTransaction` 与 `GUEST_OWNER_UNVERIFIED`；线上 `identityPasswordAuth ModTime=2026-07-29 09:21:55`，CodeInfo 已包含 `GUEST_PROFILES_COLLECTION` 与普通用户档案补绑逻辑。昵称/档案事务、历史账号安全认领两项修复均已上线。部署自动化继续排查确认：`D:\微信web开发者工具\cli.bat islogin --project ...` 在 Codex 环境持续等待并超时，说明 CLI 未连接当前开发者工具服务实例；建议用户在开发者工具“设置 → 安全设置”开启服务端口，保持项目打开并重启工具后再测。未新增 collection、索引或权限；新增补写字段仅 `fc_guest_profiles.last_login_at`。回滚点为重新部署上一线上版本。
- 2026-07-29 微信开发者工具自动部署端口接通：用户在“设置 → 安全”开启服务端口 `22314` 后，`cli.bat islogin --port 22314 --project ...` 返回 `{"login":true}`，随后通过同端口成功只读列出当前环境全部云函数，确认 Codex 已可复用开发者工具登录会话和云开发通道。“允许获取工具登录票据”无需开启。后续云函数部署命令必须显式携带 `--port 22314`、`--project`、`--env`、`--remote-npm-install`，避免另起未连接的后台实例；部署后仍需线上 CodeInfo 复核。实际仅更新 `internal_docs/CURRENT_TASK.md`，未修改业务代码、数据库、字段、索引或权限。回滚点为关闭服务端口，但会恢复无法自动连接。
- 2026-07-29 企业推荐奖励规则确认：合作伙伴 / 企业身份具备与个人资料主页同级的分享、发内容、互动和推荐能力；当前在线 ENT-ID 推荐其他 ENT-ID 商品产生的有效推荐奖励归企业账本，并由该 ENT-ID 的对公账户或经营主体结算账户提现。当前 ENT-ID 推荐本 ENT-ID 旗下任何店铺 / 商品时推荐奖励必须为 0，只保留正常商家销售收入；`operatorFcId / operatorGuestId / operatorOpenid` 仅作操作、授权和审计快照，不得获得该企业奖励。已同步修改 `internal_docs/02_BUSINESS_RULES.md` 与 `internal_docs/04_ID_REWARD_SETTLEMENT/ID_INVITE_BINDING_RULES.md`，未修改业务代码、数据库、collection、字段、索引、权限、云函数或 `app.json`。当前实现差距是商品推荐和订单收益仍以 FC-ID 为主，后续订单双身份改造必须同时支持 `personal/entity` 推荐主体、自有 ENT 排除和企业结算主体快照。风险点为同一 ENT 多店铺自推套利及退款回补错账；回滚点为恢复规则修改前版本，但会与用户确认口径冲突。
- 2026-08-01 登录页面只读检查：确认真实运行链为主包 `pages/register/register` 桥接至 Base 旧分包 `pkg/base/register/register`，页面同时承接普通用户/OPC 昵称密码登录与合作伙伴统一社会信用代码+企业密码登录。个人登录由 `identityPasswordAuth` 自动区分 GUEST-ID 与 FC-ID；企业登录由 `merchant_entity_service.loginByCreditCode` 校验 PBKDF2 企业密码后继续校验当前微信在 `fc_entity_operators` 的授权，企业找回密码仅允许法人、负责人、管理员，核心安全口径成立。发现两项差距：现行规则要求企业登录支持“当前微信 openid 快速识别”，但退出后的可见登录页仅提供信用代码+密码，没有快速识别入口；页面表单宽度实际约为屏幕减 `72rpx`，未按普通表单优先 `600rpx` 居中，焦点色仍使用已退出核心色阶 `#00B86B` 而非 `#18D18E`，且个人/企业字段缺少默认字段标签。另有结构债务：Base 登录业务仍在旧 `pkg/base`，尚未迁入 `pkgBase`，当前不可直接删除，因为主入口和多条身份链仍真实调用。实际仅修改 `internal_docs/CURRENT_TASK.md`，未修改业务代码或 `app.json`；不涉及云数据库写入、collection、字段、索引、权限或云函数部署。待真机分别验证普通用户、OPC、企业登录及退出后企业快速识别场景。风险点为企业快速识别能力与现行产品口径不一致；回滚点为删除本条排查记录。
- 2026-08-01 个人注册—账号安全—实名权益只读核对：确认图一真实注册链按全平台唯一昵称占位，设置两次登录密码后生成普通用户编号（内部 GUEST-ID），不要求实名且不会自动生成 FC-ID/OPC；同一昵称和凭证后续升级 OPC 时沿用。图二“账号与安全”当前真实页面同时承担实名资料、手机号、安全找回线索，提交真实姓名、身份证号及手机号后写入 `fc_realname_verifications.account_security_completed`，但这只是普通用户账号的“已实名/账号安全已完成”状态，不应自动升级成 OPC。图三产品方向基本成立：页面顶部应只读显示唯一昵称，完成后应安全回显真实姓名、脱敏手机号和实名状态，并提供独立“修改登录密码”入口；身份证只应脱敏显示或进入受控修改流程，不应持续展示原文。权益核对：当前评价提交明确校验实名状态，实名后可形成可信评价；但提现并非仅实名即可，现有 `vault` 强制要求 FC-ID，注册资料默认 `can_withdraw=false / payment_verified=false / bank_verified=false`，因此普通用户实名后仍不能直接提现，必须先主动创建 OPC，再完成收款/银行卡等结算认证。实际仅修改 `internal_docs/CURRENT_TASK.md`，未修改业务代码或 `app.json`。涉及现有 collection/字段仅作只读核对：`fc_nicknames.nickname/guest_id`、`fc_guest_profiles.guest_id`、`fc_realname_verifications.realname/id_number_hash/id_number_masked/mobile_hash/mobile_masked/account_security_completed`、`fc_user_profiles.can_withdraw/payment_verified/bank_verified`；不需要新增索引、权限或部署云函数。风险点：若前台把“实名用户”做成第四种可切换身份会破坏现行三身份结构；应将实名作为普通用户/OPC的认证状态。回滚点为删除本条排查记录。
- 2026-08-01 Base 账号与安全页面补全：真实运行页 `pkg/base/account_security` 现按“未实名表单 / 已实名总览”分态。页面顶部新增当前唯一昵称和未实名/已实名状态；未实名用户继续填写真实姓名、两次身份证号、两次手机号并确认真实性，主按钮更名为“完成实名认证”；成功后切换为只读总览，展示真实姓名、脱敏身份证号、脱敏手机号，不再持续暴露证件原文或可编辑实名表单，并明确实名可提交可信评价、创建 OPC 后才获得个人推荐奖励。新增“修改登录密码”折叠表单，要求当前密码、两次 6–24 位新密码且新旧不能相同；`identityPasswordAuth` 新增 `changePassword` 动作，云端验证当前密码后使用 PBKDF2-SHA256、随机盐、120000 次迭代更新私有密码摘要，不保存明文。表单宽度收至 `600rpx`，输入焦点色统一为 `#18D18E`，提示底改为 `#D7FFB8`。实际修改 `miniprogram/pkg/base/account_security/account_security.js/.wxml/.wxss`、`cloudfunctions/identityPasswordAuth/index.js` 与本文件；未修改 `app.json`。不新增 collection 或字段，沿用 `fc_nicknames.password_hash/password_salt/password_algo/password_iterations/password_updated_at`、`fc_realname_verifications.nickname/realname/id_number_masked/mobile_masked/account_security_completed`，OPC 同步更新 `fc_user_profiles.password_set/password_updated_at`；不需要新索引或权限。两个 JS 已通过 `node --check`，定向 `git diff --check` 通过；`identityPasswordAuth` 已部署，线上 `ModTime=2026-08-01 21:38:14` 且 CodeInfo 已确认包含 `changePassword/currentPassword`。待开发者工具真机验证普通用户首次实名、完成态脱敏回显、错误当前密码、两次新密码不一致及修改后新旧密码登录。风险点：历史已完成记录若缺少脱敏手机号/证件字段会显示“已安全保存”；回滚点为恢复本批页面三件套和云函数上一版本。
- 2026-08-01 Base 账号与安全 UI 第二轮校准：按用户提供的 GoFundMe 轻量表单参考，删除页面顶部整块青白说明条，保留原生导航栏后直接进入账号与表单内容；实名与修改密码输入框统一改为轻量浮动标签结构，标签缩小后放在边框左上并以白底断开边线，输入内容左对齐，字重、占位色和边框视觉均减轻，焦点继续使用 `#18D18E`。表单保持 `600rpx` 居中，账号昵称区同步降低粗重感；未改实名、脱敏回显、修改密码及权益逻辑。实际修改 `miniprogram/pkg/base/account_security/account_security.wxml/.wxss` 与本文件；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。本批 `node --check` 与定向 `git diff --check` 通过。待真机确认浮动标签与边框衔接、键盘弹起后的表单滚动和底部按钮距离。风险点为不同基础库对 input 内文字垂直对齐可能存在轻微差异；回滚点为恢复本批 WXML 顶部说明节点和上一版字段标签样式。
- 2026-08-01 Base 账号与安全 UI 第三轮校准：按用户真机反馈删除实名表单与修改密码表单的全部浮动字段标签，只保留输入框内 placeholder；输入框恢复正常垂直居中内边距。表单容器由 `600rpx` 改为页面左右各 `36rpx`，与底部通栏主按钮使用完全一致的左右边界，修改密码按钮也随容器等宽。实际修改 `miniprogram/pkg/base/account_security/account_security.wxml/.wxss` 与本文件；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。定向 `git diff --check` 通过。待真机确认输入框与底部按钮左右边缘重合。风险点低；回滚点为恢复浮动标签节点及 `600rpx` 容器宽度。
- 2026-08-01 Base 账号与安全昵称修改：按“信息行点击进入修改”的方向先完成昵称一项。页面顶部改为当前昵称输入框，右侧显示“修改”；默认只读，点击后启用昵称编辑，右侧切为“保存”，并要求输入当前登录密码确认，支持取消。云端 `identityPasswordAuth` 新增 `changeNickname`：校验昵称 2–12 字、当前密码和全平台昵称占用，通过数据库事务同步更新 `fc_nicknames`、对应 `fc_guest_profiles`、`fc_user_profiles` 及 `fc_realname_verifications` 的昵称，原 GUEST-ID/FC-ID、登录密码和身份关系均不改变；前端成功后同步本地昵称缓存。实际修改 `miniprogram/pkg/base/account_security/account_security.js/.wxml/.wxss`、`cloudfunctions/identityPasswordAuth/index.js` 与本文件；未修改 `app.json`。涉及 collection：`fc_nicknames / fc_guest_profiles / fc_user_profiles / fc_realname_verifications`，沿用字段 `nickname/updated_at`，不新增字段；昵称并发唯一性仍依赖 `fc_nicknames.nickname` 唯一索引，不新增权限。两个 JS 已通过 `node --check`，定向 `git diff --check` 通过；云函数已部署，线上 `ModTime=2026-08-01 22:01:34`，CodeInfo 已确认包含 `changeNickname / NICKNAME_TAKEN / runTransaction`。待真机验证昵称占用、错误密码、保存后重新登录及普通用户/OPC资料页即时回显。风险点：历史业务记录中的昵称快照不会批量改写，这是保留历史事实的预期行为；回滚点为恢复本批页面三件套和云函数上一版本。
- 2026-08-01 Base 账号与安全昵称区细节校准：删除昵称输入框下方“未实名/已实名”状态文字；原灰色细分隔线替换为项目既有浅绿色模块分隔带，使用 `#EAF8E2`、`12rpx` 高度并向左右延伸至页面边界。实际修改 `miniprogram/pkg/base/account_security/account_security.wxml/.wxss` 与本文件；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。定向 `git diff --check` 通过。风险点低；回滚点为恢复状态文字和灰色细线。
- 2026-08-01 Base 实名认证入口收拢：按用户要求将账号与安全首页原先直接展开的真实姓名、身份证、确认身份证、手机号、确认手机号表单整体收进单一“实名认证”信息行，右侧显示 `未认证/已认证 + ›`；点击后通过同一已注册页面的 `view=realname` 子状态进入独立“实名认证”页面，不修改 `app.json`。实名页继续复用既有 `realname_verify_service.submitAccountSecurity` 主链：按当前 GUEST-ID/FC-ID 写入 `fc_realname_verifications`，保留身份证唯一占用、哈希/脱敏存储、手机号哈希/脱敏存储和 `account_security_completed=true`；不引入人脸识别、证件类型选择或额外官方认证，仅新增短提示，要求用户填写本人真实有效信息并确认真实性。已认证用户点击后查看真实姓名、脱敏身份证和脱敏手机号。登录密码同步改为首页独立信息行。实际修改 `miniprogram/pkg/base/account_security/account_security.js/.wxml/.wxss` 与本文件；未修改云函数、`app.json`、数据库结构、collection、字段、索引或权限。JS 已通过 `node --check`，定向 `git diff --check` 通过。待真机验证首页入口状态、子页原生返回、未认证提交、身份证重复占用提示及已认证脱敏查看。风险点：当前采用同一路由参数承接子页面，返回首页时依赖 `onShow` 刷新状态；回滚点为恢复首页直接展开表单。
- 2026-08-01 Base 实名认证范围收口：用户明确要求本批“一项一项”处理，实名认证只包含真实姓名、身份证号、再次确认身份证号和真实性确认，手机号不属于本实名页面，本批不新增手机号外部入口。前端实名提交由 `submitAccountSecurity` 动作改回复用 `realname_verify_service.submit`，继续执行身份证格式、唯一占用、哈希/脱敏和 GUEST-ID/FC-ID 所有权逻辑；新增前端 `realnameVerified` 状态，以真实姓名+脱敏身份证判断“已认证”，不再错误依赖包含手机号的 `account_security_completed`。实名页面及已认证摘要均移除手机号。实际修改 `miniprogram/pkg/base/account_security/account_security.js/.wxml` 与本文件；未修改 WXSS、云函数、`app.json`、数据库结构、collection、字段、索引或权限。JS 已通过 `node --check`，定向 `git diff --check` 通过。待真机验证只填写姓名和身份证即可完成实名认证及返回首页显示“已认证”。风险点：`account_security_completed` 仍代表实名+手机号均完成的完整账号安全状态，不应与单独实名认证状态混用；回滚点为恢复手机号字段和 `submitAccountSecurity` 动作，但不符合本轮确认口径。
- 2026-08-01 Base 独立手机号入口：在账号与安全首页“实名认证”下方、同一轻卡片组内新增“手机号”信息行，中间使用轻分隔线；右侧未绑定时显示“未绑定 + ›”，绑定后显示脱敏手机号。点击进入同一路由 `view=mobile` 独立绑定页，填写两次手机号并确认真实性；实名认证页面继续只保留真实姓名和身份证，不混入手机号。前端新增手机号独立状态、表单校验和提交；`realname_verify_service` 新增 `submitMobile`，校验当前 GUEST-ID/FC-ID 对应档案的 openid 所有权后，将手机号及 SHA-256 哈希、脱敏值写入现有 `fc_realname_verifications`，若实名资料已存在则同步形成完整 `account_security_completed` 状态。实际修改 `miniprogram/pkg/base/account_security/account_security.js/.wxml/.wxss`、`cloudfunctions/realname_verify_service/index.js` 与本文件；未修改 `app.json`。涉及 collection：`fc_realname_verifications / fc_guest_profiles / fc_user_profiles`；沿用/补写字段 `mobile/phone/mobile_hash/phone_hash/mobile_masked/phone_masked/account_security_completed/account_security_completed_at`，不新增索引或权限。两个 JS 已通过 `node --check`，定向 `git diff --check` 通过；云函数已部署，线上 `ModTime=2026-08-01 22:22:11`，CodeInfo 已确认包含 `submitMobile / ACCOUNT_OWNERSHIP_MISMATCH / mobile_masked`。待真机验证未绑定入口、两次号码不一致、绑定后脱敏回显、先实名后绑手机及先绑手机后实名两种顺序。风险点：当前手机号用于账号安全，不在普通注册阶段限制同一手机号创建多个昵称账号；最终唯一身份/奖励资格仍由实名收口规则决定。回滚点为恢复本批页面与云函数上一版本。
- 2026-08-01 当前阶段实名认证最终口径回正：用户明确撤回“资料登记后待人脸核验”的过渡设想。当前阶段不接人脸识别，姓名+身份证提交成功并通过身份证唯一占用校验后，即视为通过当前实名认证并开放现行实名权益；页面不得出现“待人脸核验”。实名页提示改为“每个身份证号只能绑定一个账号，提交后即视为通过当前阶段实名认证”。同时在现行业务规则与身份规则补充身份证占用纠错原则：若被冒用，真正持有人必须可申诉，平台核验后解除冒用账号实名状态、保留账号/订单/历史及审计轨迹并转移身份证占用；申诉系统上线前由平台人工处理。实际修改 `miniprogram/pkg/base/account_security/account_security.wxml`、`internal_docs/02_BUSINESS_RULES.md`、`internal_docs/04_ID_REWARD_SETTLEMENT/ID_INVITE_BINDING_RULES.md` 与本文件；未修改 JS、云函数、`app.json`、数据库结构、collection、字段、索引或权限。定向 `git diff --check` 通过。待后续单独施工身份占用申诉主链。风险点：当前仅有人工纠错规则，尚无用户自助申诉入口；回滚点为恢复提示与两份规则，但会违背本轮最终确认。
- 2026-08-01 实名页提示文案精简：删除用户可见文案“提交后即视为通过当前阶段实名认证”，最终仅保留“请填写本人的真实姓名和身份证号。每个身份证号只能绑定一个账号，请确保信息真实有效。”业务认证规则不变。实际修改 `miniprogram/pkg/base/account_security/account_security.wxml` 与本文件；未修改 JS、WXSS、云函数、`app.json`、数据库、collection、字段、索引或权限。回滚点为恢复上一版长提示，但不建议。
- 2026-08-01 实名状态展示口径校准：当前阶段姓名+身份证登记成功后，系统权限层仍按现行实名认证通过处理；用户页面不暴露成本、人脸识别或“暂时通过”等内部实施说明，账号与安全首页状态统一显示 `未登记/已登记`，提交成功提示改为“实名信息已登记”。实际修改 `miniprogram/pkg/base/account_security/account_security.js/.wxml` 与本文件；未修改 WXSS、云函数、`app.json`、数据库、collection、字段、索引或权限。JS 需语法检查；回滚点为恢复 `未认证/已认证` 文案。
- 2026-08-01 实名提交按钮文案校准：底部主按钮由“完成实名认证”改为“完成实名登记”，与首页 `未登记/已登记` 状态口径一致。实际修改 `miniprogram/pkg/base/account_security/account_security.wxml` 与本文件；未涉及 JS、WXSS、云函数、`app.json`、数据库、collection、字段、索引或权限。回滚点为恢复旧按钮文案。
- 2026-08-01 实名提交按钮最终口径：按用户即时纠正，底部主按钮恢复为“完成实名认证”；首页状态继续使用 `未登记/已登记`。实际修改 `miniprogram/pkg/base/account_security/account_security.wxml` 与本文件；未涉及 JS、WXSS、云函数、`app.json`、数据库、collection、字段、索引或权限。回滚点为上一瞬时版本“完成实名登记”，但不执行。
- 2026-08-01 昵称修改链只读复核：当前前端要求新昵称 2–12 字、不得与原昵称相同并输入当前登录密码；云端 `identityPasswordAuth.changeNickname` 再次校验密码，查询 `fc_nicknames` 判断新昵称占用，并在事务中把同一昵称主记录改为新值，同时同步 `fc_guest_profiles / fc_user_profiles / fc_realname_verifications.nickname`。因此 GUEST-ID/FC-ID、密码和身份关系不变，旧昵称在成功更新后立即释放，可被其他账号重新注册。发现两项缺口：新昵称占用预查在事务外，并发唯一性最终依赖 `fc_nicknames.nickname` 唯一索引；本次尝试通过 CloudBase NoSQL `listIndexes` 只读核验时 CLI 参数解析失败，线上索引仍未确认。前端成功后更新 `fc_nickname/guest_nickname`，但未同步 `active_subject_name`/当前主体缓存，部分页面可能在重载前短暂显示旧昵称。当前也没有改名历史、频率限制或旧昵称保护期；这是产品规则空白，不是代码自动保证。实际仅修改本文件，未修改业务代码、`app.json`、数据库、collection、字段、索引、权限或云函数。下一步建议先确认/建立昵称唯一索引，再补当前主体缓存同步；是否增加改名冷却期与旧昵称立即释放由产品口径决定。风险点为无唯一索引时极端并发重复昵称及缓存短暂不一致；回滚点为删除本条排查记录。
- 2026-08-01 昵称修改补强完成：`identityPasswordAuth.changeNickname` 在原事务外快速占用检查基础上，新增事务内二次查重；昵称主记录更新时通过 `nickname_change_history` 保存最近 20 次 `old_nickname/new_nickname/changed_at` 审计，不改变 GUEST-ID/FC-ID、密码或身份关系，事务成功后旧昵称立即释放。前端成功后除 `fc_nickname/guest_nickname` 外，同步更新 `active_subject_name`、本地 active subject 和云端 active subject，减少页面短暂显示旧昵称。已同步现行身份规则。实际修改 `cloudfunctions/identityPasswordAuth/index.js`、`miniprogram/pkg/base/account_security/account_security.js`、`internal_docs/04_ID_REWARD_SETTLEMENT/ID_INVITE_BINDING_RULES.md` 与本文件；未修改 `app.json`。涉及 collection：`fc_nicknames / fc_guest_profiles / fc_user_profiles / fc_realname_verifications`；新增字段 `fc_nicknames.nickname_change_history[]`，元素为 `old_nickname/new_nickname/changed_at`，最多保留 20 条；不新增 collection 或权限。两个 JS 已通过 `node --check`，定向 `git diff --check` 通过；云函数已部署，线上 `ModTime=2026-08-01 23:10:18`，CodeInfo 已确认包含事务内查重、改名历史与 20 条裁切。CloudBase CLI 的 NoSQL JSON 参数解析仍阻断 `listIndexes` 查询，因此线上 `fc_nicknames.nickname` 唯一索引尚未确认，必须在云控制台检查/建立。待真机验证重名拦截、旧昵称释放、新昵称重新登录、当前资料页即时刷新和连续改名历史。风险点：没有唯一索引时极端并发仍不能只靠事务查询彻底保证唯一；回滚点为回退本批云函数与前端缓存同步，但会丢失补强。
- 2026-08-01 找回密码与实名/手机号主链只读核对：真实运行页 `pkg/base/register/register` 的找回密码第一步提交昵称、真实姓名、身份证号和手机号到 `identityPasswordReset.verifyAccountSecurity`；云端先用唯一昵称定位 `fc_nicknames` 账号，再按该账号的 GUEST-ID/FC-ID 查询 `fc_realname_verifications` 中 `is_active=true / verify_status=approved` 的最新记录，并逐项比对真实姓名、身份证原文和手机号原文。进入新密码步骤后，`resetByAccountSecurity` 会重新执行同一组校验，成功后使用 PBKDF2-SHA256、随机盐、120000 次迭代重写 `fc_nicknames` 密码摘要；因此独立实名登记与独立手机号绑定已连接到密码找回主链，且不会跨昵称使用其他账号的实名记录。实际仅修改本文件，未修改业务代码或 `app.json`；未写云数据库，涉及 collection/字段仅作只读核对：`fc_nicknames.nickname/guest_id/fc_id/password_*`、`fc_realname_verifications.realname/id_number_raw/mobile/is_active/verify_status`；不需要新增索引、权限或云函数部署。待真机验证“先实名后绑手机”和“先绑手机后实名”两种顺序、任一字段错误、昵称改名后的找回以及重置后新旧密码登录。风险点：当前手机号只做静态信息匹配，未发送短信验证码；任何同时知晓昵称、姓名、身份证号和绑定手机号的人都可重置密码，应在接入短信能力后升级为绑定手机号验证码确认，并增加失败次数限制/限流和安全审计。回滚点为删除本条只读排查记录。
- 2026-08-03 Base 实名与手机号自助修改：账号与安全首页在实名完成后不再显示“已登记”，手机号绑定后不再持续显示脱敏号码，两项统一显示“修改”；点击后始终进入原表单，重新输入两次身份证号或手机号并确认真实性，按钮按首次/修改分别显示“完成实名认证/确认修改”和“绑定手机号/确认修改”，成功后返回账号与安全首页。云端 `realname_verify_service.submit` 新增当前 GUEST-ID/FC-ID 与微信 openid 所有权校验；身份证修改继续校验新号码全平台唯一，并在同一事务中建立新身份证占用锁、更新实名记录、仅在旧锁确属当前账号和当前实名记录时释放旧锁，避免误填号码永久占用或误释放他人号码。手机号继续覆盖同一账号实名安全记录，找回密码随即使用新号码。实际修改 `miniprogram/pkg/base/account_security/account_security.js/.wxml`、`cloudfunctions/realname_verify_service/index.js`、`internal_docs/02_BUSINESS_RULES.md`、`internal_docs/04_ID_REWARD_SETTLEMENT/ID_INVITE_BINDING_RULES.md` 与本文件；未修改 `app.json`，未新增或删除页面。涉及 collection：`fc_realname_verifications / fc_system / fc_guest_profiles / fc_user_profiles`；沿用字段 `realname/id_number_raw/id_number_hash/id_number_masked/mobile/mobile_hash/mobile_masked/account_security_completed` 及 `fc_system` 的实名身份证锁字段，不新增字段、collection、索引或客户端权限。两个 JS 已通过 `node --check`，定向 `git diff --check` 通过；`realname_verify_service` 已通过微信开发者工具 CLI 部署成功，线上 `ModTime=2026-08-03 09:46:40` 且 CodeInfo 已确认包含旧锁释放与账号所有权校验。待真机验证首次登记、原号码重填、修改为未占用身份证、修改为他人已占用身份证、旧身份证释放、新手机号用于密码找回。风险点：当前未接短信验证码和人脸识别，自助修改依赖当前微信账号所有权；未来接入强验证后应提升修改门槛。回滚点为恢复本批页面与云函数上一版本，但会恢复“完成后只能查看且误填无法纠正”的问题。
- 2026-08-03 Base 实名姓名脱敏展示：已实名用户进入实名认证修改页时，当前姓名只显示第二个字脱敏后的结果，例如三字姓名“叶家琪”显示为“叶*琪”、两字姓名“张三”显示为“张*”；完整真实姓名不再自动回填到可见输入框，修改时必须重新输入。仅修改 `miniprogram/pkg/base/account_security/account_security.js/.wxml` 与本文件；未修改 `app.json`、云函数、数据库、collection、字段、索引或权限。JS 已通过 `node --check`，定向差异检查通过。风险点低；单字异常姓名显示为 `*`。回滚点为恢复完整姓名回填及原提示文案。
- 2026-08-03 个人登录全链只读复核：真实运行入口仍为主包 `pages/register/register` 桥接 Base 的 `pkg/base/register/register`。正向主链已具备普通用户轻注册（唯一昵称、两次密码、GUEST-ID）、昵称+密码登录、登录后按 `fc_id/guest_id` 自动进入 OPC/普通用户、跨微信重新登录后绑定当前 openid、账号安全中的昵称/密码/实名/手机号修改、姓名+身份证+手机号找回密码及退出入口，注销账号按产品决定留到 2.0。当前不能判定整个个人登录系统已完成，发现三项上线前缺口：其一，`hunter_center.clearLocalLoginState` 退出时仅设置 `fc_logged_out=true` 并清空内存缓存，没有删除本地 `guest_id/fc_id/current_active_subject/active_subject_*` 等身份数据，而 `user-state-service.getLocalIdentity` 仍直接读取这些字段，存在退出后旧身份被部分页面继续识别的风险；其二，`identityPasswordAuth` 和 `identityPasswordReset` 没有登录失败次数、频率限制、临时锁定或安全审计，可被持续尝试昵称密码或找回资料；其三，`fc_nicknames.nickname` 规则要求唯一索引，但线上索引仍未确认，事务内查重不能替代数据库唯一约束。另有已知阶段性边界：找回密码当前只做姓名、身份证和手机号静态匹配，尚无短信验证码；相关真机矩阵仍需覆盖普通用户、升级 OPC、跨微信登录、改名后登录、修改实名/手机后找回、退出后直达受限页。实际仅修改本文件，未修改业务代码、`app.json`、数据库、collection、字段、索引、权限或云函数。下一步应先修退出状态清理，再补登录/找回限流与审计，并在云控制台确认昵称唯一索引。风险点为把“页面齐全”误判成“安全闭环完成”；回滚点为删除本条只读排查记录。
- 2026-08-03 个人登录上线前安全收口完成：退出登录现先写入 `fc_logged_out=true`，再由 `user-state-service.clearLocalIdentityState` 清除 GUEST-ID、FC-ID、openid、本地当前/最近个人与企业主体、账号类型、上级、余额、头像、个人主页及企业/店铺选择缓存，只保留独立的 `last_personal_login_nickname` 用于下次登录预填，避免退出后受限页继续读取旧身份或下个账号看到上个账号资料。`identityPasswordAuth` 与 `identityPasswordReset` 新增服务端失败限流：同一微信 openid+昵称+动作在15分钟窗口内失败5次后锁定15分钟；登录和找回分别计数，成功后清零计数但保留最近失败/清零时间供安全审计，记录30天后由TTL自动删除；账号内修改昵称/密码额外校验当前微信必须是已登录账号的当前 openid，切断仅凭昵称密码调用修改动作的旁路。线上只读确认 `fc_nicknames` 已有唯一索引 `nickname_unique`，无需重复创建。实际修改 `miniprogram/shared/services/user-state-service.js`、`miniprogram/pkg/base/hunter_center/hunter_center.js`、`miniprogram/pkg/base/register/register.js`、`cloudfunctions/identityPasswordAuth/index.js`、`cloudfunctions/identityPasswordReset/index.js` 与本文件；未修改 `app.json`，未新增页面。云数据库新增 collection `fc_auth_attempts`，字段 `type/scope/failure_count/window_started_at/locked_until/last_failed_at/cleared_at/created_at/updated_at`，文档ID由 scope+openid+昵称的SHA-256摘要生成，不保存原昵称或openid；新增TTL索引 `auth_attempts_ttl(updated_at, expireAfterSeconds=2592000)`；已确认 `fc_nicknames.nickname_unique` 为唯一索引。五个 JS 均通过 `node --check`，定向 `git diff --check` 通过；两个云函数已由微信开发者工具CLI部署，线上最终 `identityPasswordAuth ModTime=2026-08-03 10:41:54`、`identityPasswordReset ModTime=2026-08-03 10:38:20`，CodeInfo已确认限流、所有权校验和审计清零逻辑。待真机验证：退出后直达受限页、切换另一账号无旧资料、连续5次错误密码/找回资料后锁定、15分钟后恢复、成功登录清零以及修改昵称/密码的当前微信校验。风险点：当前找回仍为静态实名资料校验，短信验证码留待后续安全升级；回滚点为恢复本批五个业务文件并重新部署两个云函数，数据库限流集合与TTL索引可保留但将不再被调用。
- 2026-08-03 Base 企业认证页面对照只读审计：对照小红书机构认证与店铺申请后，确认真实运行入口为 `pkgBase/pages/merchant_apply_form/merchant_apply_form`（底部合作伙伴入口及多个身份入口均指向该页），当前页面已有主体类型、资质类型、主体名称、统一社会信用代码、资质证明、操作人姓名/电话/角色、企业密码和合作方向，但缺少独立法人信息；现有“法定代表人 / 负责人”被混在操作人角色中，无法分别表达营业执照责任主体与本次实际账号操作人。产品口径确定至少拆为两组：法人/负责人信息（姓名、证件号码，后续可扩展证件类型）与操作人信息（姓名、手机号、与主体关系/角色）；两者允许同一人，但字段和记录不得合并。小红书的账号头像/简介、认证公函、短信验证码和推广协议属于其内容账号、人工审核及商业化体系，不作为 Frog Mini 1.0 的全量照搬项；主体名称、信用代码、资质图片和联系方式等可参考。实际仅修改本文件，未修改业务代码、`app.json` 或云端。只读核对涉及现有 `fc_merchant_entities` 与 `fc_entity_operators`：当前沿用 `enterprise_name/unified_social_credit_code/contact_name/contact_phone/role` 等字段，后续实施需新增独立法人字段并明确敏感证件的哈希/脱敏/私有存储方案；本批不新增 collection、字段、索引、权限或云函数部署。下一步建议先按用户要求逐项调整入驻表单信息结构，再同步 `merchant_entity_service` 保存与审核展示。风险点：法人身份证属于高敏信息，不能直接明文放在普通企业展示资料；回滚点为删除本条只读记录。
- 2026-08-03 Base 企业认证法人/操作人拆分第一批：真实运行的 `pkgBase/pages/merchant_apply_form/merchant_apply_form` 在主体基本信息后新增独立“法人／负责人信息”分组，包含法人/负责人姓名与身份证号；原联系人分组明确改为“操作人信息”，字段文案改为操作人姓名、11位手机号及角色，“法定代表人/负责人”角色改为“法人/负责人本人”。前端新增身份证格式和操作人手机号校验；草稿不保存身份证，已有主体仅回显脱敏身份证提示，未修改时沿用云端原摘要。`merchant-cloud-service` 与 `merchant_entity_service` 已接通新增字段；云端仅在 `fc_merchant_entities` 保存 `legal_representative_name / legal_representative_id_hash / legal_representative_id_masked`，身份证原文不落库，操作人仍独立写入 `fc_entity_operators.operator_name/operator_phone/role`。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js/.wxml`、`miniprogram/pkgBase/services/merchant-cloud-service.js`、`cloudfunctions/merchant_entity_service/index.js` 与本文件；未修改 WXSS、`app.json`，未新增/删除页面或 collection。三个 JS 已通过 `node --check`，定向 `git diff --check` 通过；云函数已通过微信开发者工具端口 16167 部署成功，线上 `ModTime=2026-08-03 13:28:01`，CodeInfo 已确认法人字段摘要/脱敏及操作人手机号校验。无需新增索引或客户端权限。待开发者工具真机验证首次提交、已有主体脱敏回显、法人=操作人及法人≠操作人四种输入状态。风险点：当前仅校验身份证格式，不做人证核验；法人姓名目前按经营主体资料保存，后续如提升隐私等级可迁移至私有认证集合。回滚点为恢复本批四个业务文件并重新部署上一版 `merchant_entity_service`。
- 2026-08-03 Base 主体最高责任人口径与 OCR 现状：认证分组和校验文案统一改为“法人／经营者（个体工商户）信息”，操作人角色改为“法人 / 经营者本人”；企业密码找回/重设及未来操作人替换规则收紧为仅 `fc_entity_operators.role=legal_person` 的有效法人或个体工商户经营者执行，管理员与普通操作人不得执行。企业找回页提示与 `merchant_entity_service.resetPasswordByCreditCode` 已同步收紧，云函数通过开发者工具端口 16167 部署成功。只读确认已有 `merchant_license_ocr` 云函数可识别执照主体名称、统一社会信用代码、法人/经营者姓名，但线上未配置 `TENCENT_SECRET_ID/TENCENT_SECRET_KEY`（函数 Active，`ModTime=2026-06-13 11:18:20`），因此当前真实运行入驻页尚不能使用自动识别，也不能可靠强制比对填写姓名与执照姓名；配置 OCR 后应将识别结果接入 `merchant_apply_form`，保存 OCR 快照，并在前后端同时校验法人/经营者姓名一致。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js/.wxml`、`miniprogram/pkg/base/register/register.wxml`、`cloudfunctions/merchant_entity_service/index.js`、`internal_docs/02_BUSINESS_RULES.md`、`internal_docs/04_ID_REWARD_SETTLEMENT/ID_INVITE_BINDING_RULES.md` 与本文件；未修改 `app.json`、数据库结构、collection、索引或权限。两个 JS 与定向差异检查通过。风险点：未配置 OCR 前不能宣称自动识别已可用；回滚点为恢复本批文案、权限数组和规则并重新部署上一版云函数。
- 2026-08-03 Base 合作伙伴申请页顶部精简：删除真实运行页顶部“认证通过后，可作为合作伙伴提供商品、服务、活动或合作资源”青白说明条及对应未使用样式，原生导航栏标题由“合作伙伴主体资质认证”改为“申请成为合作伙伴”。仅修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.json/.wxml/.wxss` 与本文件；未修改 JS、`app.json`、表单/提交逻辑、云函数、数据库、collection、字段、索引或权限。待真机确认删除提示后首个“基本信息”分组与原生导航栏的顶部留白。风险点低；回滚点为恢复说明节点、样式和旧标题。
- 2026-08-03 Base 法人/经营者找回手机号：在“法人／经营者（个体工商户）信息”内新增独立手机号输入，与操作人手机号分离，用作未来企业密码找回的主体最高责任人安全资料。前端要求11位手机号，草稿不保存完整号码；已有主体仅回显脱敏提示，未修改时沿用原记录。完整号码、SHA-256摘要和脱敏值写入私有 `fc_merchant_entity_credentials.recovery_phone/recovery_phone_hash/recovery_phone_masked/recovery_phone_updated_at`；普通 `fc_merchant_entities` 只保存 `legal_representative_phone_masked`，不保存完整号码。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js/.wxml`、`miniprogram/pkgBase/services/merchant-cloud-service.js`、`cloudfunctions/merchant_entity_service/index.js` 与本文件；未修改 `app.json`，未新增/删除页面或 collection，不需要新索引或客户端权限。三个 JS 与差异检查通过；`merchant_entity_service` 已通过开发者工具端口 16167 部署成功。当前企业找回页面尚未使用该号码，本批只完成安全资料采集与私有落库；后续接短信能力时再接验证码找回。风险点：在短信验证上线前不能仅凭静态手机号直接重置企业密码；回滚点为恢复本批四个业务文件并重新部署上一版云函数。
- 2026-08-03 Base 合作伙伴申请取消合作方向：按用户确认从真实运行申请页删除整个“合作方向”选填分组，同时移除该文本域专用的键盘聚焦状态、滚动处理、按钮显隐条件和专用 WXSS；底部提交按钮恢复始终显示。为兼容已有主体历史数据，本批保留内部 `businessDirection/cooperationDirection` 字段读取和云端字段，不清理或迁移历史值，新申请默认空值。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js/.wxml/.wxss` 与本文件；未修改服务、云函数、`app.json`、数据库、collection、字段、索引或权限，无需部署。JS 与差异检查通过。风险点低；回滚点为恢复合作方向分组及其键盘处理代码。
- 2026-08-03 Base 已有主体法人信息收拢：参照个人“账号与安全”信息行逻辑，首次申请仍直接填写法人/经营者姓名、身份证和手机号；已有主体的申请主页不再把脱敏身份证和手机号放进输入框，只显示单一“法人／经营者信息　修改 ›”轻卡片行。点击后通过同一已注册页面 `merchant_apply_form?view=legal` 进入独立修改状态，原生导航栏标题切换为“修改法人／经营者信息”，重新填写需要变更的内容并独立保存后返回。复用现有 `merchantCloudService.createMerchantEntity` 更新主链和云端摘要/脱敏逻辑，不新增页面注册，因此未修改 `app.json`。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.js/.wxml/.wxss` 与本文件；未修改云函数、数据库结构、collection、字段、索引或权限，无需部署。JS 与差异检查通过。待真机验证首次申请直填、已有主体主页信息行、子状态原生返回、只改姓名、只改身份证和只改手机号。风险点：独立保存仍复用完整主体更新接口，依赖进入子状态时成功加载已有主体资料；回滚点为恢复已有主体直接显示三项输入框。
- 2026-08-03 Base 主体资质与法人信息顺序调整：合作伙伴申请主页将营业执照/资质证明上传卡从基本信息分组末尾移动到法人／经营者信息之后，最终顺序为“基本信息 → 法人／经营者信息 → 资质证明 → 操作人信息 → 登录保护”；已有主体的“法人／经营者信息　修改 ›”信息行同样位于执照卡上方。仅移动原 WXML 节点，不新增标题，不改上传、预览、重传、校验或保存逻辑。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxml` 与本文件；未修改 JS、WXSS、云函数、`app.json`、数据库、collection、字段、索引或权限。差异检查通过。风险点低；回滚点为将原上传卡移回基本信息分组末尾。
- 2026-08-03 Base 企业密码分组标题校准：合作伙伴申请页密码分组标题由“登录保护”改为“企业登录密码设置”，两次密码输入、6–24位校验、PBKDF2私有凭证保存及已有主体修改密码逻辑均不变。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxml` 与本文件；未修改 JS、WXSS、云函数、`app.json`、数据库、collection、字段、索引或权限。风险点低；回滚点为恢复旧标题。
- 2026-08-03 Base 资质上传文件名隐藏：合作伙伴申请页资质证明上传成功后不再展示随机云端文件名，只保留“已上传：资质证明”、图片预览和“重新上传”按钮；未上传状态的操作说明继续保留。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxml` 与本文件；未修改 JS、WXSS、上传/保存逻辑、云函数、`app.json`、数据库、collection、字段、索引或权限。风险点低；回滚点为恢复已上传文件名节点。
- 2026-08-03 Base 资质上传完成态继续精简：上传成功后进一步隐藏“已上传：资质证明”文字，完成态只显示资质图片预览和“重新上传”按钮；上传前仍显示“上传资质证明”及操作说明，上传过程中仍显示“正在上传...”。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxml` 与本文件；未修改 JS、WXSS、上传/保存逻辑、云函数、`app.json`、数据库、collection、字段、索引或权限。风险点低；回滚点为恢复完成态标题。
- 2026-08-03 Base 法人信息并入主体资料组：将首次填写的法人/经营者字段及已有主体的“法人／经营者信息　修改 ›”行并入同一个“基本信息”分组，不再使用独立 `form-section` 造成模块级大间距；已有主体信息行与统一社会信用代码之间保持普通字段同级的紧凑间距，资质证明继续紧随其后。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxml/.wxss` 与本文件；未修改 JS、上传/保存逻辑、云函数、`app.json`、数据库、collection、字段、索引或权限。差异检查通过。风险点低；回滚点为恢复法人信息独立分组。
- 2026-08-03 Base 资质图片前置为第三项：按“先上传、后识别、再核对”的最终流程，将资质证明上传卡移动到主体类型和资质类型之后，成为基本信息中的第三项；主体名称、统一社会信用代码、法人／经营者信息依次排在图片下方，为后续 OCR 自动回填预留正确阅读顺序。当前 OCR 密钥尚未配置，故输入框继续允许手动填写，页面不展示未接通说明；上传前仅提示上传清晰完整图片。实际修改 `miniprogram/pkgBase/pages/merchant_apply_form/merchant_apply_form.wxml` 与本文件；未修改 JS、上传/保存逻辑、云函数、`app.json`、数据库、collection、字段、索引或权限。差异检查通过。待 OCR 配置后接入上传成功自动识别、自动回填和前后端姓名一致校验。风险点：当前页面顺序已按 OCR 流程，但尚不能宣称自动识别已生效；回滚点为将上传卡移回法人信息下方。
- 2026-08-06 主核心顶部消息图标试色：将共享消息图标 `miniprogram/images/navigation/message-center.svg` 从瑾瑜 `#1E2732` 调整为翠虬深绿 `#003C24`，已接入该共享资源的做任务、找商品、找合作、找活动和更多主页同步生效；胶囊、位置、交互、红点与消息数据均未修改。实际修改共享 SVG 与本文件；未修改 `app.json`、页面注册、云函数、数据库、collection、字段、索引或权限。风险点仅为不同屏幕下深绿观感需真机确认；回滚点为将 SVG 填充色恢复为 `#1E2732`。
- 2026-08-06 全局扫码入口迁移：将 Treasure 首页搜索栏右侧原扫码入口及组件事件移除，扫码主入口迁移到 Base 真实运行个人主页顶部左侧胶囊，形成“消息 → 扫码 → 功能”三个图标；扫码图标采用用户最终确认的四角扫描框加中间横线 SVG，并继续随深色/图片主页背景切换为白色。扫码结果仍支持直接打开小程序路径；条码、普通文本及无法直接打开的链接通过临时 storage key `treasure_pending_scan_search_v1` 无感切换到找商品并执行搜索，消费后立即删除。实际新增 `miniprogram/images/navigation/scan-center.svg`；修改 `miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml/.wxss`、`miniprogram/components/treasure-top-bar/treasure-top-bar.js/.wxml/.wxss`、`miniprogram/pages/treasure/treasure.js/.wxml` 与本文件；经全项目引用检查后删除已无调用的旧资源 `miniprogram/images/treasure/scan.svg`。未修改 `app.json`，未新增页面，未涉及云数据库、collection、字段、索引、权限或云函数。待真机验证三图标间距、深色背景白色反转、二维码路径跳转、条码/文本切换 Treasure 搜索以及扫码取消。风险点为 `switchTab` 失败时临时扫码关键词会保留至下次进入 Treasure；回滚点为恢复 Treasure 扫码按钮、旧 SVG 与处理方法，移除个人主页扫码动作和新 SVG。
- 2026-08-06 Radar 发布入口归并顶部胶囊：将真实运行找活动首页搜索栏右侧原独立“+”发布按钮迁移到左上角消息胶囊，统一为与 Bubble 找合作相同的“消息 → +”结构；Radar 的“+”继续调用原 `handlePublishTap` 发布活动主链，Bubble 的“+”仍发布内容，功能归属不混用。Radar 顶部胶囊宽度同步使用微信原生胶囊宽度，内部间距、字号与 Bubble 对齐；搜索栏右侧只保留活动票夹入口，旧独立发布按钮及专用 `pixel-plus` 样式已移除。实际修改 `miniprogram/pages/radar/radar.js/.wxml/.wxss` 与本文件；未修改 `app.json`、页面注册、云函数、数据库、collection、字段、索引或权限。JS 与差异检查通过后待真机确认胶囊对称、两图标间距、活动发布身份校验和票夹位置。风险点低；回滚点为恢复搜索栏独立“+”并将顶部胶囊恢复单消息图标。
- 2026-08-06 主入口顶部胶囊左边缘统一：核查做任务、找商品、找合作、找活动和 Base 个人主页五处真实运行顶部后，确认 Task/Treasure/Radar 已使用微信右侧原生胶囊到屏幕边缘的动态间距，而 Bubble 与个人主页仍写死 `48rpx`，导致内部图标增加后视觉起点不一致。本批将 Bubble 和个人主页改为运行时读取窗口宽度与 `getMenuButtonBoundingClientRect().right`，以右侧微信胶囊边距动态镜像为左侧统一起点（最小 8px）；胶囊宽度、图标数量、顺序和业务动作均不变，新增图标只向右扩展。实际修改 `miniprogram/pages/bubble/bubble.js/.wxss`、`miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml/.wxss` 与本文件；未修改 `app.json`、云函数、数据库、collection、字段、索引或权限。待真机检查 iPhone 刘海/灵动岛与 Android 不同微信胶囊边距。风险点低；回滚点为恢复两处 `left: 48rpx` 并移除动态左边距字段。
- 2026-08-07 主核心消息图标轻量化：按用户最终提供的 SVG 路径，将共享 `message-center.svg` 从大面积实心气泡调整为镂空轮廓气泡加两个实心信息点，继续使用翠虬深绿 `#003C24`；做任务、找商品、找合作、找活动和 Base 个人主页五处同步生效。图标尺寸、胶囊位置、宽度、交互、红点和消息数据均未修改。实际修改 `miniprogram/images/navigation/message-center.svg` 与本文件；未修改 `app.json`、云函数、数据库、collection、字段、索引或权限。待真机确认 40rpx 小尺寸下轮廓清晰度及深色主页白色反转效果。风险点低；回滚点为恢复上一版实心 SVG 路径。
- 2026-08-07 统一信息中心第一版试运行：在主核心新增公共页面 `pages/message_center/message_center`，因此本批仅为页面注册在 `app.json` 的主包 pages 增加该路径；页面按当前在线身份展示“当前信息归属”，并分为“待处理 / 新信息 / 已完成”三层。新增共享聚合服务 `shared/services/information-center-service.js`，个人身份当前真实接入普通用户创建 OPC、OPC 未实名两类待办；企业/店铺身份复用已有 `merchant-todo-service`，接入推荐官申请和销售合作申请，不伪造订单、小纸条或活动提醒。做任务、找商品、找合作、找活动和 Base 个人主页五处消息图标全部绑定同一入口，并在 `onShow` 按当前身份读取同一摘要控制红点；切换当前身份后返回任一模块会重新刷新。新增 `miniprogram/pages/message_center/message_center.js/.json/.wxml/.wxss`、`miniprogram/shared/services/information-center-service.js`；修改 `miniprogram/app.json`、五个真实运行主入口对应 JS/WXML/WXSS（个人主页沿用原红点样式）及本文件。未新增云数据库、collection、字段、索引、权限或云函数；本版暂不持久化未读/已完成状态。七个 JS、`app.json` 解析和定向差异检查通过。待开发者工具真机验证五处跳转、个人/企业身份切换、待办点击深链和红点刷新。风险点：企业现有两个申请待办在非 release 环境仍沿用原演示数据口径；红点当前只代表待处理，不代表完整未读。回滚点为移除五处绑定与信息服务引用、删除新增页面和服务，并从 `app.json` 移除页面注册。
- 2026-08-07 信息中心调整为两级频道结构：根据用户提供的消息列表与频道详情参考，移除信息首页“待处理 / 新信息 / 已完成”三标签布局，改为按业务语义聚合的频道列表。当前个人身份显示交易信息、合作信息、小纸条与互动、活动信息、任务与奖励、身份与安全；企业/店铺身份额外显示企业管理。每行统一展示频道图形、名称、最新摘要、状态时间及待处理数量/未读红点；没有真实信息的频道保留稳定入口并显示用途说明。新增独立主包页 `pages/message_channel/message_channel`，因此在 `app.json` 增加该页面注册；点击频道后进入原生返回导航的详情页，以“时间 → 信息卡 → 明确处理动作”展示该频道具体事项。共享 `information-center-service` 增加频道定义、事项归类与频道详情读取：个人创建 OPC/实名待办进入身份与安全，企业推荐官申请进入企业管理，销售合作申请进入合作信息。新增 `miniprogram/pages/message_channel/message_channel.js/.json/.wxml/.wxss`；替换信息首页 JS/WXML/WXSS，修改其 JSON 标题、共享服务、`app.json` 与本文件。未新增云数据库、collection、字段、索引、权限或云函数；当前仍仅展示真实已接入待办，暂无未读和历史持久化。三个相关 JS、`app.json` 解析及定向差异检查通过。待真机确认频道行密度、长企业名称、省略摘要、空频道详情、深链返回刷新。风险点：空频道当前是稳定入口而非隐藏；后续接入真实消息后需要按频道键写入。回滚点为删除频道详情页及其 `app.json` 注册，并恢复上一版三标签信息首页与服务结构。
- 2026-08-07 信息频道文字圆标替换为图形：盘点现有主包资源后，将信息首页七类频道的“交/合/纸/活/奖/身/企”文字圆标全部替换为语义图形。交易复用 `merchant-menu/view-orders.svg`，合作复用 `business-cooperation.svg`，活动复用 Radar 莲花，任务与奖励复用 Task 跃蛙，身份与安全复用 `account-security.svg`，企业管理复用 `customer-management.svg`；小纸条按用户明确口径使用纸飞机，因项目中无现成纸飞机资源，新增共享 `images/information/paper-plane.svg`，不使用聊天气泡。所有图形统一在既有频道色圆底内以白色显示，频道色、列表结构、摘要、数量和跳转均不变。新增纸飞机 SVG；修改 `shared/services/information-center-service.js`、信息首页 WXML/WXSS 与本文件；未修改 `app.json`、云数据库、collection、字段、索引、权限或云函数。JS 与差异检查通过后待真机确认 48rpx 图形重量，尤其跃蛙和莲花的细节清晰度。风险点为复用图标原始画布比例不同；回滚点为恢复频道 `mark` 字段及文字渲染并删除纸飞机资源。
- 2026-08-07 信息首页标题校准：将 `pages/message_center/message_center` 原生导航栏标题由“信息”改为“信息中心”；频道详情页仍按具体频道动态显示“交易信息 / 合作信息”等名称。实际修改信息首页 JSON 与本文件；未修改 `app.json`、业务逻辑、数据库、collection、字段、索引、权限或云函数。JSON 解析与差异检查通过。风险点低；回滚点为恢复旧标题。
- 2026-08-07 Base 个人资料与账号安全第一轮收口：确认真实运行页为 `pkg/base/identity/identity` 后，将“我的资料”从旧 OPC 通行证/高级设置混合页收敛为单一“公开主页资料”页，只保留公开性别、职业/身份、所在地、OPC 角色、个人简介和主页背景；旧高级设置、实名认证/支付/消息等占位入口及手机号、邮箱、旧性别/地区/生日编辑逻辑全部退出。昵称在本页改为只读，并提供“账号与安全修改”直达入口；保存链已停止写入 `nickname`、`profile_nickname`、`profileNickname`、`fc_profile_nickname`、手机号、邮箱及旧账户字段，昵称唯一修改权回归 `account_security` 正式密码校验与全局唯一性主链。公开资料仍写入 `fc_user_profiles` 的 `profile_intro/profileIntro`、`profile_region/profileRegion`、`profile_job_tag/profileJobTag/job_tag/jobTag`、`profile_gender/profileGender`、`profile_role/profileRole/opc_role/opcRole`、`profile_banner_color/profileBannerColor` 兼容字段；未新增 collection、索引、权限、云函数或页面注册，未修改 `app.json`。实际替换 `miniprogram/pkg/base/identity/identity.js/.json/.wxml/.wxss` 并更新本文件；JS 语法检查通过，按当前约定暂不做微信开发者工具功能测试。待处理：全局仍有若干展示/发布模块兼容读取旧 `fc_profile_nickname`，后续应在确认账号昵称主链同步范围后分批改为统一用户状态读取并清理旧缓存键。风险点：公开资料目前仍由客户端直写 `fc_user_profiles`，需后续结合数据库权限确认只能修改本人记录；回滚点为恢复本批四个 identity 文件。
- 2026-08-07 Base 个人“基础设置”入口合并与旧 UI 清理：个人功能菜单将原“我的资料”和“账号与安全”两个并列入口合并为一个“基础设置”，与企业菜单命名保持一致；统一入口进入 `account_security`，页面新增“我的资料/身份升级”首行，OPC 进入公开资料编辑，普通用户仍可选择“创建我的 OPC/成为合作伙伴”，原身份升级能力未丢失。`identity` 公开资料页删除 OPC 角色、主页背景选择、英文徽标、嵌套卡片和旧装饰，仅保留昵称只读入口、公开性别、职业/身份、所在地和个人简介；同时移除对应 `profile_role/profileRole/opc_role/opcRole` 与 `profile_banner_color/profileBannerColor` 的页面读写逻辑，避免只删界面不退旧通道。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.js/.wxml`、`miniprogram/pkg/base/account_security/account_security.js/.json/.wxml`、`miniprogram/pkg/base/identity/identity.js/.wxml/.wxss` 与本文件；未新增/删除文件，未修改 `app.json`。涉及现有 `fc_user_profiles`，本页仍只更新简介、地区、职业和公开性别兼容字段；未新增 collection、字段、索引、权限或云函数。三个 JS 语法检查、JSON 解析与定向差异检查通过，按约定暂不做开发者工具测试。风险点：项目其他位置仍可能展示历史 OPC 角色或提供个人主页背景编辑，本批只退出基础资料页的入口和写入，不做跨模块扩大清理；回滚点为恢复本批上述文件。
- 2026-08-07 Base 个人/企业功能菜单分组统一：按同一信息架构重排真实运行 `hunter_center` 功能抽屉。企业版第一组“商品”更名为“交易”，保留发布商品、商品管理、查看订单；第二组经营保留客户管理、收入资产；第三组合作保留邀请加入、商务合作；第四组设置仅保留基础设置；新增第五组其他，承接身份切换与预览主页；退出登录继续独立置底。个人版按交易（我的订单、收入资产）→合作（邀请加入）→设置（基础设置）→其他（身份切换、预览主页）→退出登录排列，移除原“身份与账户/关系”分组口径；普通用户也显示交易结构，具体入口继续沿用原订单与资产动作。实际修改 `miniprogram/pkg/base/hunter_center/hunter_center.wxml` 与本文件；未新增/删除文件，未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。WXML 的 view/block 标签数量配对且定向差异检查通过，按约定暂不做开发者工具测试。风险点：普通用户点击收入资产时仍由既有身份校验决定可用范围；回滚点为恢复本批 WXML 分组顺序。
- 2026-08-07 Base 我的资料页顶部说明删除：移除公开资料表单顶部重复的“我的资料”大标题及“这些资料会展示在你的个人主页”说明，页面继续使用原生导航栏标题，正文直接进入资料字段；同步删除对应无用样式。实际修改 `miniprogram/pkg/base/identity/identity.wxml/.wxss` 与本文件；未修改 JS、`app.json`、数据库、collection、字段、索引、权限或云函数。定向差异检查通过，风险点低；回滚点为恢复标题、说明及两段样式。
