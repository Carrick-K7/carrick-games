# Carrick Snooker

拟真斯诺克。`src/main.ts` 与 `snooker.ts` 组织应用和比赛。`physics.ts`、`geometry.ts`、`pocket-shape.ts`、`stroke.ts` 等负责物理和击球，`planner-worker.ts` 负责规划，Three.js、二维与软件路径分别保留。`public/` 持有资产，`tests/` 覆盖规则、渲染和输入。保持 `carrick.snooker.preferences.v1` 及其容错逻辑。

独立页面改造基于已提交的 2.1.1，只推进应用补丁号。独立进行的 2.2.0 物理研究需由原任务在自己分支恢复，核查其交接、模型、根锁和严格验收。禁止通过调整容差、删断言或修改数值让实测过关。

继续开发前先读[本轮交接](HANDOFF.md)，核实当前线上版本和本应用的待办。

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
