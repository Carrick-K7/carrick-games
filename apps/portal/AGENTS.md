# Carrick Games

平台只展示七款作品、版本与源提交日期、语言、主题以及正常链接。`index.html`、`src/main.ts`、`src/library.ts` 和 `src/style.css` 负责页面。`public/` 存放门户自有的实机封面、原版标识和安装图标。`tests/` 覆盖导航与故障降级。

保留普通链接、浏览器历史和键盘访问。只读各自的 current.json，校验 ID、版本、SHA 和资源基址。单款状态超时或不匹配时保留可用卡片，不推断已发布版本。不得在门户引入游戏运行包、账号、推荐、商城或游戏内控制器。旧 ID 兼容包含 #/id 与 #id，历史游戏交回保留站。跨应用契约用 `npm run test:integration`。

继续开发前先读[本轮交接](HANDOFF.md)，核实当前线上版本和本应用的待办。

## 常用验证

从仓库根目录执行。先按[公共约定](../../AGENTS.md)在独立 Worktree 安装依赖。

```sh
npm run dev -- portal
npm run typecheck -- portal
npm run test:unit -- portal
npm run build -- portal
npm run test:e2e -- portal
```

打开 `/`。开发服务器单独运行。正式候选用 `npm run verify -- portal` 完整检查。
