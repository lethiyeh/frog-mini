# Frog Mini Admin

Frog Mini Admin 是 Frog Mini 的网页运营后台骨架。

当前第一版目标：

- 公开介绍首页
- 后台登录页
- 主体认证审核 0.1
- 运营位管理 0.1

未来功能方向：

- 主体认证审核
- 商品审核
- 订单查询
- 退款处理
- 商家 / 用户查询
- 推荐与收益记录查看
- 首页 Banner / 赞助商广告 / 冠名位配置

## 技术栈

- React
- Vite
- 原生 CSS

## 本地启动

Windows 用户可以直接双击：

```text
start-admin-web.bat
```

第一次启动如果没有 `node_modules`，脚本会自动执行 `npm install`，可能需要等待几分钟。

启动成功后，复制终端里 Vite 输出的 `localhost` 地址到浏览器打开。

如果提示缺少 Node.js，需要先安装 Node.js，再重新双击 `start-admin-web.bat`。

也可以用命令行手动启动：

```bash
cd admin-web
npm install
npm run dev
```

默认访问 Vite 输出的本地地址。

当前仓库已提供本地 `.env.local`，用于配置 CloudBase 环境 ID。也可参考 `.env.example` 调整默认管理员 FC-ID：

```bash
VITE_ADMIN_DEFAULT_FC_ID=FC-000001
VITE_TCB_ENV_ID=cloud1-8gi8g015cd3ae8de
```

## 当前状态

当前访问结构：

- 默认打开公开首页
- 公开首页已改为偏网站落地页风格：白色顶栏、居中大标题、黑白主视觉、轻量按钮和大留白，并用 Frog Mini 8 个角色蜡笔色做局部点缀
- 点击“登录后台”进入登录页
- 使用 CloudBase 身份认证的用户名 / 邮箱和密码登录
- 登录成功后进入管理后台
- 当前阶段后台只开放给 Frog Mini 平台 Owner / 开发者管理员

当前后台已接入主体认证待审核列表和最小审核操作：

- 调用云函数：`admin_merchant_qualification`
- 当前 action：`listPending` / `getLicenseTempUrl` / `approve` / `reject`
- 默认管理员 FC-ID：`FC-000001`
- CloudBase 环境变量：`VITE_TCB_ENV_ID`
- 支持读取待审核列表
- 支持查看营业执照预览
- 支持通过 / 拒绝主体认证
- 不直连数据库
- 不提供删除或直接修改数据库记录

注意：页面会先渲染公开首页，不会默认展示后台审核区。进入后台并点击“加载待审核列表”时才动态加载 CloudBase Web SDK，并通过 `app.callFunction` 调用云函数。如果未配置 `VITE_TCB_ENV_ID`，页面会提示先配置环境 ID。

Admin Web 调用云函数前需要 Web 鉴权。当前 0.1 使用 CloudBase 身份认证用户名 / 邮箱和密码登录，需要先在 CloudBase 身份认证中创建后台管理员账号。

当前阶段后台只开放给 Owner / 开发者，不允许普通用户、商家、代理商登录。

登录成功后，页面仍通过 `adminFcId` 白名单做二次校验，默认值为 `FC-000001`。`admin_merchant_qualification` 云函数必须先部署到当前 CloudBase 环境。

注意：当前 `admin_merchant_qualification` 已尝试读取调用者登录态，并支持通过云函数环境变量 `OWNER_AUTH_OPENIDS` 配置 Owner 登录态 openid 白名单；未配置该环境变量时，仍保留 `FC-000001` 临时白名单作为 0.1 内测方案。正式管理员权限系统未完成前，不建议部署到公网开放使用。后续必须升级为正式管理员角色表。

如果出现 `EXCEED_AUTHORITY`，说明当前登录用户没有调用云函数权限，需要检查 CloudBase 身份认证、Web 鉴权、云函数权限控制和本地 `localhost` 放行配置。

CloudBase 初始化、登录和云函数调用失败时，页面会保留当前界面并显示简短用户提示；完整技术错误只打印到浏览器 Console，不在页面展示 `requestId`、错误详情 JSON 或 CloudBase Auth 服务细节。

审核动作已通过云函数接入，并保留审核操作留痕字段。

当前后台已接入运营位管理 0.1：

- 左侧新增入口：运营位管理
- 默认管理员 FC-ID：`FC-000001`
- 页面文案已改成运营人员能看懂的说法：放在哪里、用户看到什么、点了以后去哪、是否展示
- 支持安排 Treasure 首页大图、搜索页广告、金币兑换推荐、任务卡推荐
- 支持刷新列表
- 支持保存新的展示内容
- 支持设为展示中 / 暂停展示
- 页面不直接连接数据库，只通过后台云函数处理
- 保存后只是进入后台记录，不会立刻自动影响小程序首页展示

Treasure 首页读取运营位后续单独接入。

## 部署到 CloudBase 静态网站托管

部署前先在 `admin-web` 目录执行打包：

```bash
npm run build
```

打包输出目录是：

```text
admin-web/dist
```

部署到 CloudBase 静态网站托管时，只上传 `admin-web/dist` 目录内的产物。

不要上传 `.env.local`。Vite 会在构建时读取 `VITE_TCB_ENV_ID` 并写入前端产物，部署产物只需要 `dist`。

未绑定正式域名前，先使用 CloudBase 静态网站托管提供的临时域名测试登录、云函数调用、营业执照预览和审核操作。

后续正式域名建议：

```text
admin.frogmini.cn
```
