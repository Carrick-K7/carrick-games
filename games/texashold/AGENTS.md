# Carrick Poker

无限注德州扑克。保留目录、入口导出及历史记分 ID `texashold`。`src/main.ts` 启动，`texashold.ts` 编排牌局，Rules、Hands、Ai、Actions 等模块管理底池、牌型、对手和人类操作。保留牌桌画布和原生操作区、字体、音效、焦点与触摸。`public/` 放资产，`tests/` 放牌局与表现验证。

禁止 AI 读取真实暗牌或未来牌序。覆盖多人边池、零头、短全押不能重开加注、总筹码守恒与重复结算。涉及全部筹码的操作保留显式二次确认，包括自动化多局用例。设置取消应回到原手牌。

继续开发前先读[本轮交接](HANDOFF.md)，核实当前线上版本和本应用的待办。

## 常用验证

从仓库根目录执行。先按[公共约定](../../AGENTS.md)在独立 Worktree 安装依赖。本目标使用随应用打包的可选 game-page 和 game-sdk。玩法与私有诊断留在本工作区。

```sh
npm run dev -- poker
npm run typecheck -- poker
npm run test:unit -- poker
npm run build -- poker
npm run test:e2e -- poker
```

打开 `/poker/`。开发服务器单独运行。正式候选用 `npm run verify -- poker` 完整检查。
