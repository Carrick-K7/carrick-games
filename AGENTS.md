# Carrick Games 开发约定

本分支采用一个门户、七个独立 Web 游戏。面向使用者的入口见 [README](README.md)，交互和美术见 [DESIGN](DESIGN.md)。只读本次目标的局部指南与相关证据。历史版本需要从原提交查阅当时的约定。

## 八个长期工作范围

| 对话 | 目录与局部规则 | 命令 ID | 本轮交接 |
| --- | --- | --- | --- |
| 平台 · Carrick Games | [apps/portal](apps/portal/AGENTS.md)，公共工具需单独协调 | portal | [接手说明](apps/portal/HANDOFF.md) |
| Carrick FPS | [games/fps](games/fps/AGENTS.md) | fps | [接手说明](games/fps/HANDOFF.md) |
| Carrick Villa | [games/villa](games/villa/AGENTS.md) | villa | [接手说明](games/villa/HANDOFF.md) |
| Carrick Reality | [games/reality](games/reality/AGENTS.md) | reality | [接手说明](games/reality/HANDOFF.md) |
| Carrick Utopia | [games/utopia](games/utopia/AGENTS.md) | utopia | 已完成 · [验收记录](games/utopia/ACCEPTANCE.md) |
| Carrick Snooker | [games/snooker](games/snooker/AGENTS.md) | snooker | [接手说明](games/snooker/HANDOFF.md) |
| Carrick Poker | [games/texashold](games/texashold/AGENTS.md) | poker | [接手说明](games/texashold/HANDOFF.md) |
| Carrick Fortune | [games/gacha](games/gacha/AGENTS.md) | fortune | [接手说明](games/gacha/HANDOFF.md) |

- 新对话先读本表对应的局部规则和交接，再查本应用的 `current.json` 和 `/release-state/<命令 ID>.json`。交接版本只代表接手起点。用最新 `origin/main` 建自己的工作树，保留已有对话未发布的分支。
- 一个任务一个分支及独立 Worktree，默认使用 `codex/` 前缀。开始前核对机器、路径、`git status -sb`、`git worktree list`、origin、远端默认分支及完整 SHA。不要只信本地跟踪分支。普通游戏任务只改本目录。不要覆盖、隐藏、清理或提交其他任务的修改。
- 公共库、根配置、工作流、跨游戏测试和锁文件先协调单一写入者。更新版本后在合并基线上用 npm 重算根锁，按工作区核对差异。禁止整份取用另一分支的锁。每个 Worktree 单独安装，分别设置 `CG_PREVIEW_PORT`，不共享 out、node_modules、浏览器结果和 .ci。
- 只保留三个根项目文档。跨组件记录在 [docs/independent-apps](docs/independent-apps/)，游戏内部设计、图像基准、操作脚本、数据审计和测试由各游戏拥有。参考图由被测界面的所有者维护，禁止测试时自行重写期望。
- 历史项目原地冻结。保留源码、数据、许可、审计和历史提交。恢复研究用独立历史 Worktree。不得以迁移名义删除、下架、重新上架或覆盖线上资源。保留 Red Homestead 原始文件权限、许可证及隔离限制，详见 `git show c8c6e98:AGENTS.md`。

## 日常开发和交付

[V4 切换](docs/independent-apps/v4.md)已完成，门户和七款游戏均使用签名产物与按应用快照调度。平台切换窗口已结束，其他暂停指示仍以对应对话为准。

1. 从最新主线创建本应用的独立工作树。查上表、局部规则、交接和线上状态。
2. 在本应用目录完成开发、测试和版本更新。运行变更的版本须高于主线及线上已处理版本。提交自己的修改。
3. 在根目录执行 `npm run ship -- <命令 ID>`，例如 `npm run ship -- fps`。工具同步主线、检查范围、重算根锁、验证、快进推送并跟踪上线。无需等待其他应用、另建 PR 或要求 Carrick 检查日常发布。
4. 失败时按提示修复。真实合并冲突由开发对话解决，不强推。若工具提示 `RESTART_SHIP`，确认工作树干净后重新启动同一条命令。浏览器重试复用由工具自动判断，不得自行跳过验证。已经推送或跟踪中断用 `npm run release:status -- <命令 ID>` 核查，禁止靠空提交、重复推送或无故升版催发。
5. 仅在 `RELEASE_SUCCESS` 或复核等效线上证据后报告上线。`CHECKS_ONLY` 只表示验证完毕。`SUPERSEDED` 表示由同一应用的新候选接手。新版失败保留线上版本，旧候选不再补发。

平台负责门户、公共组件、构建与发布契约和跨应用测试。游戏的代码、素材、测试、适配及版本由对应对话维护。发现单款问题时按授权交接证据。公共修改由平台单一写入，按依赖关系协调各游戏提交必要的适配与升版，统一验证公共变更。单应用交付工具拒绝跨目录修改。没有授权时只做请求范围内的工作。

## 工程边界

门户媒体发布启用后，七款游戏可在独立的素材任务中按[门户媒体约定](docs/independent-apps/portal-media.md)维护各自的宣传片、图像与双语图注。使用公开 ID 和 `npm run ship -- media:<id>`，版本和锁由工具生成。不要混入游戏代码、页面、通用样式或其他作品的文件。验证范围由工具依据主线与线上版本计算。常规游戏发布保持原样。启用前仍由平台接收素材。

- 独立 HTML 文档、独立版本、游戏自管输入、声音、渲染、设置和生命周期。禁止跨游戏源码、资源、在线运行依赖和 iframe。门户仅导航和读取可选版本信息。保持七款范围。原生项目不强装 SDK。
- 应用工作区由根 package.json 显式选择，`scripts/targets.mjs` 定义公开 ID。内部库只在 `packages/`，运行依赖写入消费方 dependencies。不要添加分包锁或无关运行依赖。引入新的运行时依赖需单独确认来源、成本与许可。保留 Three 各自版本和上游声明。
- `game-page` 仅供现有四款应用选择，必须随目标打包。保留 `game.json` 元数据、SDK API 1、实例级 assetUrl、真实画布、HiDPI 坐标、暂停和焦点所有权。禁止全局资产基址。遮罩要终止按键、触摸、射击和指针捕获。只有同一实例由受信任的关闭操作才可以恢复捕获。Escape、卸载及导航不重获捕获。窗口、方向和 DPR 变化不重新初始化游戏。计分只提交一次。不要拦截 F11。
- 每款游戏使用自己的存档键。历史键只按原语义兼容，不清空本源、不修改其他项目的值。避免根 Service Worker。所有生产资源固定到自身不可变版本，跨源导入必须由玩家主动选择。保留真实游戏画面和素材出处。仓库不接收令牌、授权链接、个人存档、未脱敏响应或未经许可公开的内容。

## 验证与交付

Node ≥22.18，统一使用 npm。在根目录执行 `npm run install:app -- poker`、`npm run typecheck -- poker`、`npm run test:unit -- poker`、`npm run test:e2e -- poker`。聚合检查见 README。游戏工作区的 tests/ 只容纳本游戏断言。公共测试只读公开契约。先做非浏览器验证。无 GPU 机器串行、单 worker，使用 `node tests/with-browser-lock.mjs <command>`，标准浏览器命令已包装。本地按目标迭代。真实设备性能与安装效果必须实测。

- 单独变更按 `npm run plan -- origin/main` 选择。交付工具对受影响目标执行 `npm run verify -- <id>`。全局改动还须根安装、全量类型、单元、发布契约、构建和集成检查。失败、跳过、保留意见和未覆盖的平台分开报告。不要过滤发布验证，禁止把源码预览、本地计划或重试中的局部通过当作上线证据。
- 发布候选需完整 SHA、干净 checkout、准确版本和测试前后相同的全部文件摘要。运行变更相对该目标最近成功处理的版本递增，文档或纯测试不发版。一个目标失败须保留失败状态，禁止伪造、忽略或替其他目标背书。
- `deploy.yml` 在 PR、`codex/release/**`、手工触发时仅验证。只有 main push 可出具带原始发布状态的计划。V4 的验证和签名在独立作业上运行。宿主按已启用阶段核对每个目标的最新意图、验证收据、产物签名与完整清单。禁止上传本地 out、手改水位、部分重跑或恢复公网上的 SSH 发布。检查通过不代表已经上线。按[切换方案](docs/independent-apps/cutover.md)复核精确 SHA、最新 run 与 attempt、目标收据、实际轮询和线上全清单。历史入口和存档也需复测。只读调查和文档委托不授权提交或发布。遵守 Carrick 关于常规游戏开发、验证后提交与上线的既有授权，当前任务的较窄要求优先。宿主、权限、凭据、下架与人工回退须另有专项授权。
