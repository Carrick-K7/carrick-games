# Carrick Games

平台提供七款作品的封面与列表两种视图。`index.html`、`src/main.ts` 和 `src/style.css` 负责页面和偏好，`src/library.ts` 维护双语资料和链接，`src/showcase.ts` 与 `src/showcase.css` 负责预览。`public/` 存放独立的实机封面、主视觉、字体及原版标识与安装图标。`src/detail.ts` 和 `src/guides.ts` 管理详情页与双语玩法。`public/media/` 保存门户自己的预告片与截图。`tests/` 覆盖导航、媒体、交互和故障降级。

保留普通链接、浏览器历史和键盘访问。只读各自的 current.json，校验 ID、版本、SHA 和资源基址。单款状态超时或不匹配时保留可用卡片，不推断已发布版本。不得在门户引入游戏运行包、账号、推荐、商城或游戏内控制器。旧 ID 兼容包含 #/id 与 #id，历史游戏交回保留站。跨应用契约用 `npm run test:integration`。

继续开发前先读[本轮交接](HANDOFF.md)，核实当前线上版本和本应用的待办。

媒体发布启用后，各游戏只维护[约定路径](../../docs/independent-apps/portal-media.md)中本款文件。片长、尺寸、可选播放器封面和中英图注在 `public/media/<id>/media.json`。共享组件、画面裁切、交互、玩法说明和测试仍由平台维护。禁止用媒体预览代替页面验证。

## 常用验证

从仓库根目录执行。先按[公共约定](../../AGENTS.md)在独立 Worktree 安装依赖。

```sh
npm run dev -- portal
npm run typecheck -- portal
npm run test:unit -- portal
npm run build -- portal
npm run test:e2e -- portal
```

打开 `/`。开发服务器单独运行。页面改动用 `npm run verify -- portal` 完整检查。仅本款媒体的本地预览可用 `node scripts/verify-app.mjs --local-media reality`，替换为实际 ID。正式发布由工具计算验证范围。
