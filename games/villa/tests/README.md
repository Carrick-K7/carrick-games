# Villa 浏览器测试

从仓库根目录执行，使用本工作树的独立预览端口。需要 Chromium 和 WebKit。以下命令都用单个 worker，依次运行。

| 执行范围 | 命令 | 覆盖内容 |
| --- | --- | --- |
| 正式验证 | `CG_FULL_RENDER=1 npm run verify -- villa` | 类型、单测、构建、产物摘要和所有强制浏览器用例 |
| 本地深度回归 | `node games/villa/tests/check-browser.mjs local` | 只跑强制项之外的浏览器用例 |
| 本地复现强制项 | `node games/villa/tests/check-browser.mjs required` | 只跑正式验证中的浏览器用例，含 4K |
| 本地全部浏览器用例 | `node games/villa/tests/check-browser.mjs full` | 强制项与深度回归各跑一次 |

本地命令使用当前工作树的 `out/villa`。先完成正式验证或 `npm run build -- villa`，切换提交或修改游戏后重新构建。加上 `--list` 可在构建前查看各组清单。原有的 `core` 和 `outdoor` 仍可用于快速反馈。

## 用例归属

- `*.spec.ts` 由仓库默认配置发现。强制检查覆盖独立入口、桌面和手机操作、WebKit 触控、窗口与指针、4K、WebGL 恢复、偏好存储、居民隔离、喂食器多标签页互斥和自动泊车。仓库的独立入口检查也在这组中。
- `*.local.ts` 由本目录的 Playwright 配置额外发现。飞行、驾驶路线、房间通行、花园、智能家居和扩展手势等长流程在本机测试。修改这些功能时，在同一提交上补跑 `local` 并记录结果。远端成功只代表强制项通过。
- 新增浏览器测试默认使用 `*.spec.ts`。共用的场景准备逻辑放在普通 `.ts` 模块，避免两组重复注册。不要用命令行筛选或环境变量缩减正式验证。

GitHub Actions 在选中 Villa 时运行正式验证。本地命令不签发发布收据，WebKit 的手机配置也无法替代真机测试。
