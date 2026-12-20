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

## 并行开发与合入 main

1. **按职责分工。** 平台对话只负责门户、公共组件、构建与发布契约、跨应用测试。每款游戏的玩法、界面、数据、素材、测试和交接由对应游戏对话维护。发现单款问题时，按授权向该对话交接复现步骤和证据。公共改动先列明受影响的游戏并按授权知会对应对话。游戏内适配由各自对话完成，平台统一集成公共改动和必要的版本递增。
2. **并行开发，依次推送。** 各对话在自己的工作树开发和验证。单款由该对话负责推送和验收，跨应用改动由平台统一推送一次。准备好后先查远端 `main` 最新 push 的验证和发布状态。上一批仍在执行或等待切换时，继续本地工作，等该批有结果再推，避免新提交使旧提交失去发布资格。已明确失败的目标交回负责人，其他独立目标可继续。
3. **合入前核对基线。** 重新抓取 `origin/main`，在自己的工作树合入最新主线。运行改动的版本应高于该目标在主线的版本和线上 `handledVersion`，开发中的版本号不占位。按需重算根锁，再用 `npm run plan -- origin/main` 确定范围并验证最终提交。仅快进推送，不强推。远端先行时重新同步、核对版本和验证。
4. **按目标确认上线。** 主线计划会带上各游戏自上次成功处理以来尚未上线的运行改动，文档提交也可能触发这类验证。若后续提交已接替本次运行，沿最新主线核实改动仍在，按下方交付要求核对实际收据和线上版本。不要为催发重复升版、推空提交或重发已上线的目标。公共改动完成后按授权向受影响的对话同步最终版本、提交和验证结论。

## 工程边界

- 独立 HTML 文档、独立版本、游戏自管输入、声音、渲染、设置和生命周期。禁止跨游戏源码、资源、在线运行依赖和 iframe。门户仅导航和读取可选版本信息。保持七款范围。原生项目不强装 SDK。
- 应用工作区由根 package.json 显式选择，`scripts/targets.mjs` 定义公开 ID。内部库只在 `packages/`，运行依赖写入消费方 dependencies。不要添加分包锁或无关运行依赖。引入新的运行时依赖需单独确认来源、成本与许可。保留 Three 各自版本和上游声明。
- `game-page` 仅供现有四款应用选择，必须随目标打包。保留 `game.json` 元数据、SDK API 1、实例级 assetUrl、真实画布、HiDPI 坐标、暂停和焦点所有权。禁止全局资产基址。遮罩要终止按键、触摸、射击和指针捕获。只有同一实例由受信任的关闭操作才可以恢复捕获。Escape、卸载及导航不重获捕获。窗口、方向和 DPR 变化不重新初始化游戏。计分只提交一次。不要拦截 F11。
- 每款游戏使用自己的存档键。历史键只按原语义兼容，不清空本源、不修改其他项目的值。避免根 Service Worker。所有生产资源固定到自身不可变版本，跨源导入必须由玩家主动选择。保留真实游戏画面和素材出处。仓库不接收令牌、授权链接、个人存档、未脱敏响应或未经许可公开的内容。

## 验证与交付

Node ≥22.18，统一使用 npm。在根目录执行 `npm run install:app -- poker`、`npm run typecheck -- poker`、`npm run test:unit -- poker`、`npm run test:e2e -- poker`。聚合检查见 README。游戏工作区的 tests/ 只容纳本游戏断言。公共测试只读公开契约。先做非浏览器验证。无 GPU 机器串行、单 worker，使用 `node tests/with-browser-lock.mjs <command>`，标准浏览器命令已包装。本地按目标迭代。真实设备性能与安装效果必须实测。

- 单独变更按 `npm run plan -- origin/main` 选择。对实际受影响的每个目标执行 `npm run verify -- <id>`。全局改动还须根安装、全量类型、单元、发布契约、构建和集成检查。失败、跳过、保留意见和未覆盖的平台分开报告。不要过滤发布验证，禁止把源码预览、本地计划或重试中的局部通过当作上线证据。
- 发布候选需完整 SHA、干净 checkout、准确版本和测试前后相同的全部文件摘要。运行变更相对该目标最近成功处理的版本递增，文档或纯测试不发版。一个目标失败须保留失败状态，禁止伪造、忽略或替其他目标背书。
- `deploy.yml` 在 PR、`codex/release/**`、手工触发时仅验证。只有 main push 可出具带原始发布状态的计划。宿主独立复建、校验与切换，禁止复制 out、手改水位、部分重跑或恢复公网上的 SSH 发布。按[切换方案](docs/independent-apps/cutover.md)复核精确 SHA、最新 run 与 attempt、目标收据、实际轮询和线上全清单。历史入口和存档也需复测。只读调查和文档委托不授权提交或发布。遵守所有者关于常规游戏开发、验证后提交与上线的既有授权，当前任务的较窄要求优先。宿主、权限、凭据、下架与人工回退须另有专项授权。
