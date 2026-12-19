# Carrick Poker 交接

独立入口版本从 2.3.2 开始，沿用 2.3.1 的牌局规则与资源。查看[当前版本](https://games.carrick7.com/poker/current.json)和[牌桌](https://games.carrick7.com/poker/)。公开路径与命令使用 `poker`，目录、模块与历史记分仍用 `texashold`。

- [牌局](src/texashold.ts)驱动 [下注规则](src/texasholdRules.ts)、[牌型](src/texasholdHands.ts)与 [AI](src/texasholdAi.ts)。保留 `carrick:texashold:table:v1` 与 `carrick:texashold:prefs:v1`。旧链接 `/#/texashold` 和 `/texashold/` 均转到牌桌。
- 从根目录运行 `npm run verify -- poker`。先核对[下注](tests/betting.test.ts)和[信息边界](tests/fairness.test.ts)，再测[多局与设置](tests/tables.spec.ts)。短全押、边池、零头、筹码守恒和结算次数均要复验。
- 切换桌面与竖屏后验证原生操作区、二次确认和取消返回原局。多局脚本必须按实际界面完成全押确认。AI 决策只能使用允许的信息。
