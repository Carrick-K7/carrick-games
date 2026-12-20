# Carrick Games

Carrick Games 是七款游戏的独立门户。每款游戏有自己的文档、资源、渲染和进度，可以通过直达路径运行。这些路径同时用于本地预览和 [Carrick Games](https://games.carrick7.com/) 的独立页面。

| 应用 | 路径 | 工作区 | 实现 |
| --- | --- | --- | --- |
| Carrick Games | `/` | [portal](apps/portal/) | TypeScript、原生链接、双语游戏库 |
| Carrick FPS | `/fps/` | [fps](games/fps/) | 东岬港 AI 对局，原生 ESM、Three.js |
| Carrick Villa | `/villa/` | [villa](games/villa/) | 住宅、庄园与飞行，Three.js |
| Carrick Reality | `/reality/` | [reality](games/reality/) | 深圳坂田和新加坡，ESM、WASM、本地地图 |
| Carrick Utopia | `/utopia/` | [utopia](games/utopia/) | 晴屿湾城市模拟，TypeScript、Three.js |
| Carrick Snooker | `/snooker/` | [snooker](games/snooker/) | 斯诺克物理及二维、三维视角 |
| Carrick Poker | `/poker/` | [texashold](games/texashold/) | 无限注德州扑克，Canvas |
| Carrick Fortune | `/fortune/` | [gacha](games/gacha/) | 开箱与收藏，Canvas |

## 后续开发

每个应用目录均有 `AGENTS.md` 和 `HANDOFF.md`。从[八个对话的索引](AGENTS.md#八个长期工作范围)进入对应应用。先核实正在运行的 `current.json`，再以远端主分支的最新提交创建新工作树。历史研究与长期计划按各自交接保留。

## 本地运行

使用 Node.js ≥22.18 和 npm。在根目录选择一个 ID，以下以 `poker` 为例。首次浏览器检查前安装 Chromium，Villa 还要 WebKit。Linux CI 使用 Playwright 的 `--with-deps`。每个 Worktree 使用独立端口。

```sh
npm run install:app -- poker
npm run dev -- poker --port=5173
```

打开 [本地 Poker](http://127.0.0.1:5173/poker/)。改变 ID 时也要改变路径。开发服务器只负责当前应用。单目标安装使用 npm ci，重置本工作树的依赖。需要处理多个目标时直接 `npm ci`。

```sh
npx playwright install chromium webkit
npm run typecheck -- poker
npm run check:boundaries -- poker
npm run test:unit -- poker
npm run build -- poker
npm run preview -- poker --port=8080
```

另一个终端可用 `CG_PREVIEW_PORT=8081 npm run test:e2e -- poker`。浏览器测试自建严格端口，运行前会构建。`npm run verify -- poker` 顺序执行类型、单元、构建、浏览器和产物复核。`texashold`、`gacha` 保留为命令别名。可在 build、typecheck、test:unit、test:e2e 后列出多个 ID。

## 平台与集成

```sh
npm ci
npm run plan -- origin/main
npm run typecheck
npm run test:unit
npm run test:release
npm run build
npm run test:integration
npm run preview -- --port=8080
```

单应用完成开发并提交后，在干净的任务分支运行 `npm run ship -- poker`。可替换为上表任一命令 ID。工具会同步、验证、快进推送主线并核验线上文件。用 `npm run release:status -- poker` 或 `npm run release:status -- all --json` 只读查询。命令行契约与故障恢复见[发布说明](docs/independent-apps/cutover.md)。

完整预览地址为 [本地游戏库](http://127.0.0.1:8080/)。单独预览门户时，版本信息可缺省。`npm run test:e2e` 运行所有活动应用，软件渲染环境按需分别运行单款。`npm run test:legacy -- dist` 需另有原站的完整 v1 构建，独立校验历史资源和入口。没有旧构建时使用独立历史检出准备，不要从现有生产目录取文件。

七款游戏的宣传素材可与游戏本体分开更新。操作范围、启用条件和异常处理见[门户媒体发布](docs/independent-apps/portal-media.md)。

## 目录和版本

- `apps/portal` 持有自己的封面快照，不打包游戏。`games/` 保留原游戏 ID 和 28 个已退出活动工作区的项目。FPS、Reality 的 `dist/` 是手写和预制的输入，必须纳入版本控制。新构建统一写入忽略的 `out/`。
- `packages/` 提供可选游戏页面、SDK 和武器图标。`scripts/` 负责按工作区检查和构建。`tests/apps/` 负责独立启动、路由、发布和兼容契约。旧 Shell、旧工作流和旧证据只用于历史追溯。
- 每个应用的 package.json 持有独立 SemVer。更新相关原生版本字段后用 `npm install --package-lock-only --ignore-scripts` 同步唯一的根锁。`out/<路径>/current.json` 指向含清单的 `releases/<版本>/<完整提交>/`。本地工作区可重复构建，不可将预览目录当发布包。
- `.github/workflows/deploy.yml` 只做验证和出具证据。仅主分支推送会生成可供独立发布器校验的计划。 [迁移记录与本地验证](docs/independent-apps/README.md)和[切换与回滚方案](docs/independent-apps/cutover.md)说明原项目、存档、权限检查和后续操作。操作规范见 [AGENTS.md](AGENTS.md)，视觉规范见 [DESIGN.md](DESIGN.md)。
