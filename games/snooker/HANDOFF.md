# Carrick Snooker 交接

本轮保留 2.1.1 的玩法与资产，独立入口版本为 2.1.2。通过[当前版本](https://games.carrick7.com/snooker/current.json)确认[球台](https://games.carrick7.com/snooker/)的实际部署。使用 `carrick.snooker.preferences.v1` 保存视角、场馆、难度、辅助线和声音偏好。

- 从根目录运行 `npm run verify -- snooker`。复测[练习摆球、撤销、开球、视角切换、触控旋转及最后一颗黑球结算](tests/snooker.spec.ts)。检查下载三维场景时已开始的拉杆，以及 WebGL 不可用时的软件场景。
- 2.2.0 研究仍在原开发机的独立暂存中。恢复时先在原机用 `git stash list` 找到描述为 `Snooker 2.2.0 paused before independent apps` 的记录，按对象身份复核其父提交 `c8c6e98`，先看随附的临时交接。请在独立 Worktree 恢复，保留暂存，按新入口逐项合并，单独重算根锁，避免覆盖此版本的测试和接入代码。
- 研究涉及球台源模型、碰撞轮廓、标准与快速台速、AI 线程及 147 实验回放。原记录中 36 杆取得 147 分，338 个轨迹样本整体 RMS 238.17 mm，只有 2 杆达到每杆 26.25 mm 要求。严格验收未过。先复核第 18 杆切镜、20–29 杆及第 22 杆走位。保留原始观测、容差、缺失碰撞顺序及实台量规验证要求。
