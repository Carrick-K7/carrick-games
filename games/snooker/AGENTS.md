# Carrick Snooker

拟真斯诺克。`src/main.ts` 与 `snooker.ts` 组织应用和比赛。`table-spec.ts` 定义球台尺寸及轮廓，`physics.ts`、`geometry.ts`、`pocket-contact.ts`、`stroke.ts` 等负责物理和击球，`planner-worker.ts` 负责规划，Three.js、二维与软件路径分别保留。`public/` 持有资产，`tests/` 覆盖规则、渲染和输入。保持 `carrick.snooker.preferences.v1` 及其容错逻辑。

每次开发前先读[本轮交接](HANDOFF.md)，检查常驻工作树 `codex/snooker` 的状态，用 `git ls-remote --symref origin HEAD refs/heads/main` 核对远端默认分支和完整提交。抓取更新后比较本地与最新 `origin/main` 的差异，保留未发布工作，再基于最新代码开发。同步核对[当前入口](https://games.carrick7.com/snooker/current.json)和[发布状态](https://games.carrick7.com/release-state/snooker.json)。

147 实验回放的严格验收与常规验证分别记录。保留原始观测、缺测项和实台验证要求。禁止通过调整容差、删断言或修改数值让实测过关。

## 常用验证

从仓库根目录执行。先按[公共约定](../../AGENTS.md)在独立 Worktree 安装依赖。本目标使用随应用打包的可选 game-page 和 game-sdk。玩法与私有诊断留在本工作区。

```sh
npm run dev -- snooker
npm run typecheck -- snooker
npm run test:unit -- snooker
npm run build -- snooker
npm run test:e2e -- snooker
```

打开 `/snooker/`。开发服务器单独运行。正式候选用 `npm run verify -- snooker` 完整检查。
