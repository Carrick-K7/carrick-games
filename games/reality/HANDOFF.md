# Carrick Reality 交接 · 2026 年 12 月 26 日

## 当前停点

2.9.0 开发中。独立工作树 `.worktrees/reality-swarm`，分支 `codex/reality-swarm`，本地端口 5320。保留原工作树。开工时线上为 2.8.0（`a523a93cb1773142295c7fe56d8bae521223609f`），发布后以当前版本和发布状态为准。开发时先核实最新远端主线和本款变动。

[逐项清单](dist/validation/milestones.json)第一个检查点为 49 / 188 通过。大巴窑、勿洛、武吉巴督完成复跑。605 个编号、804 个境内方向可按站序与日型选班。保留普通日、校历、节日、改道和实配车辆的不同证据等级。运行回放和车辆证据见[运行日说明](qa/service-days.md)。后续优先处理 179 路夜间互等、道路增补后的全岛复测，以及 12 月 27 日新停靠站的时效。

从根目录加载 `source .ci/reality.env`，切换到 `games/reality`，用 `node verify-milestones.mjs --check --all` 检查全量。所有里程碑通过前保留交接。候选版在根目录用 `npm run verify -- reality` 和 `npm run ship -- reality`，只用 `npm run release:status -- reality` 追踪在途发布，勿重发。

## 2.8.0 历史检查点

2.8.0 修改两城手动驾驶输入、挡位和报站，新加坡补齐环顾与公交转向灯。操作见 [驾驶与公交](DATA.md)。历史回放和长测仍为 2.7.0。

**2.8.0 驾驶与报站，产品里程碑 37 / 188 项通过，剩余 151 项。** 按所有者要求保留本交接，优先交付当前可用版本。发布结果以线上收据为准。完整范围见 [19 阶段里程碑](MILESTONES.md)、[目标](GOAL.md)、[数据与重建说明](DATA.md)。逐项结论、命令与来源见 [验收台账](qa/acceptance.json) 和 [游戏内验收页](dist/milestones.html)。

| 状态 | 数量 | 交接重点 |
| --- | ---: | --- |
| 通过 | 37 | M001–014、016–022、028–029、032、040–041、058、090、095、102、118–120、122–123、125、181 |
| 已修待验 | 2 | M081 线路台账、M104 停车后找车 |
| 已复现 | 13 | 先完成大巴窑和其余转换站复测 |
| 资料不足 | 4 | 保留所缺资料和来源，不能把估算标作实测 |
| 待核 | 132 | 依验收台账逐项复核 |

所有者已移除独立玩家盲测、外部关地图试驾记录和同日型同时段实车计时的要求。保留游戏内复跑、导航与计时检查。没有外部记录的项目不填实测值。

## 原工作树存档

1. 常驻工作树为仓库根下的 `.worktrees/reality`，分支 `codex/reality` 已锁定。每次开发先按 [局部约定](AGENTS.md) 核对机器、路径、状态、工作树、origin 和远端默认分支。运行 `git ls-remote --symref origin HEAD refs/heads/main`，跟踪分支落后就先 fetch。最后一次只读核对的 main 为 `3a9740b49c60a31ef6f91af4c09d72c62d6c9c43`。
2. 2.7.0 源自本地 2.6.0（`5f507d603459a8ea194d573dacc205c6ab51d9eb`），合入 2.5.1 的门户改动（`f1f70479ae455b5f2a3186517187db0133224c6e`）。独立交付分支为 `codex/reality-ship-270`。保留常驻工作树的本地 AGENTS.md 修改及下列大巴窑草稿。
3. 从常驻工作树根目录加载 `source .ci/reality.env`，端口 5183。V3 已启用。用 `npm run release:status -- reality`、[当前版本](https://games.carrick7.com/reality/current.json) 和 [发布状态](https://games.carrick7.com/release-state/reality.json) 核对版本与提交。已推送的候选只查询进度，不重复发布。

## 已完成的主要工作

- 2.6.0 已接入新加坡车型 Mercedes-Benz E 200、Porsche 911 Carrera、Honda Jazz Crosstar e:HEV，来源与尺寸见 DATA.md。另含道路建筑净空、车辆连续性、公车声音、键鼠驾驶切换和设置标签页。
- 2.7.0 已复跑文礼、先驱、南大 179 路，保留[四圈记录](dist/validation/coach-179.json)、[校园站位](dist/validation/campus.json)和昼夜画面。修正 199 路会车、PIE 车流、坡面、雨棚与桥下净空。工作树内的 `.ci/reality/SG-179-Pioneer.mp4` 只覆盖先驱段早期版本。
- 新加坡已核裕廊东、肯特岗、圣迈克尔、碧山、兀兰临时总站、Gali Batu、机场货运区和两处改道站。裕廊东[复测](dist/validation/jurong-east.json)覆盖 37 次停靠、32 趟试驾、74 次旧存档恢复和 12,411 组邻车检查。站台几何、车位分配与步行线的估算范围见 DATA.md。
- M125 [离线长测](dist/validation/endurance.json)使用较早的 2.7.0 校园离线包，摘要在报告内。Chromium 147 关闭 WebGL，断网运行 5,547.2 秒，切图 11 次，恢复 10 次，179 路完整 24 站，无页面错误。后续站场更新尚未重跑长测。没有物理 GPU 或真实设备性能结论。

## 下一步里程碑

1. **M015 大巴窑 52009**。当前运行版未接入草稿。本机工作树的 `.ci/reality/sg-toa-payoh.js` 和 `.ci/reality/sg-terminals-toa-draft.js` 保留草稿及注册示例，`.ci/reality/tpPeak2.log` 保留诊断。这些是忽略文件，换机前需另存。恢复时只把前者放回本款 dist，并在现有 sg-terminals.js 增加导入、注册。先修 232 路从 52189 回场的停滞，再查 142 路 B1、143 路 A1 倒车、反向下客及施工位 A8/A9。参见[车位与施工记录](https://landtransportguru.net/toa-payoh-bus-interchange/)。按 check-jurong-east.mjs 的方式验证所有 45 次停靠、邻车、步行和存档，未验证前保持待验。
2. **M023–027** 依次处理勿洛、武吉巴督、盛港、淡滨尼、义顺。**M030** 汇总 129 次偏移，保留 [109 次原始记录](dist/validation/bus.json.gz)，复测兀兰 24 次分台。不要覆盖原始偏移量。
3. 补 M081、M104 和剩余道路、标牌、车辆、区域与性能验收。2026 年 12 月 27 日起再根据 27111 站实际情况核查站序和旧存档。两城同源存档分开，换域参照[存档转移说明](../../docs/independent-apps/README.md)。

## 验证记录与复跑

- 本款目录执行 `node verify-milestones.mjs --check` 已通过。`node verify-milestones.mjs --check --all` 返回 2，表示尚未全通过。[2.5.0 历史快照](dist/validation/milestones-2.5.0.json)保留当时 14 项通过，2.5.1 的门户返回链接和版本标识已保留。
- 交付前修复了 check-sg-driving.mjs 的 10 路旧里程定位。肯特岗出口缩短 8.665 米，已将采样点对回原吉宝路坐标，道路编号仍要求 2809。单独运行 `node check-sg-driving.mjs` 已通过，含 878,592 步连续性检查。完整发版验证由根目录 `npm run ship -- reality` 执行。
- 继续时从工作树根运行 `npm run plan -- origin/main`、`npm run typecheck -- reality`、`npm run test:unit -- reality`、`npm run verify:release --workspace games/reality`、`npm run verify -- reality`。浏览器任务串行。手动复核两城续玩、K 停车、F 上下车、5 查看公交、T 控制车门及设置中的声音和驾驶模式。
