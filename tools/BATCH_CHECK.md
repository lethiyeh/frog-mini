# 批次自检

零依赖检查当前小批次修改，不需要安装 npm 包。

## 指定文件或目录

```powershell
node tools/batch-check.js miniprogram/pkg/base/hunter_center miniprogram/pkg/base/components/profile-settings-panel
```

## 检查全部 Git 改动

```powershell
node tools/batch-check.js --changed
```

工作区改动很多时不要默认使用 `--changed`，应明确传入本批文件或目录，避免检查无关用户改动。

## 检查旧引用是否已退出

```powershell
node tools/batch-check.js --forbid "profile-settings-page" --search-root miniprogram/pkg/base/hunter_center miniprogram/pkg/base/hunter_center
```

## 同时运行零依赖单元测试

```powershell
node tools/batch-check.js --tests miniprogram/pkg/base/services/profile-view-model.js
```

`--tests` 会执行 `tools/tests/` 下全部 `.test.js`。测试文件必须保持零依赖，能够由 Node 直接运行。

脚本执行：

- JS：`node --check`
- JSON：解析校验
- WXML：标签嵌套与闭合校验
- WXSS：纳入限定路径的 `git diff --check`
- 可选旧引用正则扫描
- 可选 `tools/tests` 零依赖输入输出测试

它不能替代微信开发者工具编译、真机布局、组件事件、页面跳转、云权限或云函数验证。

## 固定上下文与巨石回涨检查

```powershell
node tools/context-budget-check.js
```

该命令检查：

- 启动必读的 `AGENTS.md + 00_INDEX.md + CURRENT_TASK.md` 合计不超过 30 KiB。
- `CURRENT_TASK.md` 单文件不超过 20 KiB。
- `hunter_center.js / wxml / wxss` 不超过当前拆分阶段设置的回涨上限。

若业务新增导致父文件触顶，应先判断归属并拆入组件、纯模型或领域服务，不要直接调高预算。确需调整预算时，必须说明原因并同步 `CURRENT_TASK.md`。
