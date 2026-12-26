# Carrick Reality 临时进度交接 · 2026 年 12 月 27 日（新加坡）

**按 Carrick 要求暂停开发，等待引进新建模工具。保留所有工作树、旧版回放和未提交文件。本轮未推送、未发版。** 以下为当前进度，后面的 2.8.0 记录仅供追溯。

| 项目 | 当前状态 |
| --- | --- |
| 接手位置 | `/root/projects/carrick-games/.worktrees/reality-swarm`，分支 `codex/reality-swarm`，端口 5320。已提交至 `77e7c1ebea8fda85c2792ede9ec25e97fc535417`。最新回放、验收页、测试、性能工具与本交接仍在工作区，仅检出该 SHA 会丢失这部分进度。 |
| 线上 | [当前版本](https://games.carrick7.com/reality/current.json) 与[发布状态](https://games.carrick7.com/release-state/reality.json) 均为 **2.8.0**，`a523a93cb1773142295c7fe56d8bae521223609f`。2.9.0 是本地开发版，完整单测未通过。 |
| 里程碑 | [逐项验收表](dist/validation/milestones.json) 共 188 项，74 通过、3 已修待验、5 已复现、6 资料不足、100 待核。剩余 114 项。M014 通过范围为新 25 站序列，旧版夜间问题另列。M181 的分区数据需按当前代码重新绑定。验收表未全通过，保留本交接。 |

## 恢复时先看这三处

1. **旧站序夜间阻塞。** 根目录 `npm run test:unit -- reality` 在 `check-179.mjs` 失败。旧 24 站白天搭乘通过，夜间搭乘在第 19 站、累计 7,654.003 米静止超过 120 秒，后续项目未执行。日志在工作树根 `.ci/d27-unit.log`。在游戏目录用 `node check-179.mjs` 复现，不带 `--biology`。优先查 sg-flow、sg-approach、sg-traffic 的等待关系。别用新版通过记录覆盖该失败，也不要放宽超时或碰撞断言。
2. **分区快照未完成。** [走查说明](qa/area-survey.md) 的六次小车走查已输出到 `.ci/area-d27`，三款车各 649,783 个行驶方向，零失败。其后合入高速选道更新，`sg-rights.js` 摘要已不同。当前 `check-coverage.mjs` 和说明是待复验草稿，`dist/validation/areas.json` 仍是旧版。待道路和站场合入后再重跑这六次，核对差异及道路连通性，勿直接拿旧结果过验。
3. **保留并核对三个并行工作树。** 下表中的未提交改动都只在各自目录。不要清理、覆盖或重复挑取已集成的提交。工具引进后，先选一个模型与现有资产并排验证，再决定是否批量替换。

| 目录（相对主仓库） | 已带入集成分支 | 尚未合入 |
| --- | --- | --- |
| `.worktrees/reality-vehicles-merge` | M096 左侧通行、M098 汇流，集成提交 `568a81d2`、`e8b85756` | M069 的 12 个文件含轮舱、宽度、车门、车内和参考档案。63 份实拍出处，32/36 项可比尺寸最大误差 1.806%。A22、B9TL、双门 A95、K230UB 的高度待核。轮舱修正后需重跑浏览器、复核并归档画面。已有结果在该树 `.ci/reality/vehicles-views-9hJ1uu` 与 `.ci/reality/fit/final`。更早的 `reality-vehicles` 也有原稿。 |
| `.worktrees/reality-hubs` | 兀兰 B1 和桥面衔接，集成提交 `a6aefa85`、`801e87fc` | M030 在该树将 129 次偏移分出 106 次路径修正、21 次站台偏移、2 次空车。汤申路、桥缝、旧档高度和回放尚未提交。查看该树 `.ci/reality/m030-browser.log` 的 11 项结果，补 qa/hubs-offsets.md 再集成。 |
| `.worktrees/reality-roads` | 选道与绕行至 `1c5c7df3`，集成提交 `77e7c1eb`。3,000 次错误选道中 2,992 次可合法绕回，另 8 次保留边界与尽头限制。 | 216 组新出口标牌、sg-world、sg-road、sg-exits 和证据仍在该树。108 帧抽查发现 TPE 1、AYE 2C、CTE 2 有树冠遮挡。全 216 处驾驶位复查未做。 |

## 新建模工具接入参考

- **位置和单位**　[sg-net.js](dist/sg-net.js) 的 `xy` 使用米，X 向东，Z 向南，Y 向上。X = (经度 − 103.82) × 111290，Z = (1.35 − 纬度) × 110575。车辆零航向朝北，正向量为 (sin h, −cos h)，角度为弧度。原始二进制里的部分坐标和高度按分米存储，先检查加载函数。确认轴向、尺度、模型原点和地面高度后再导入。
- **建筑**　从 [sg-world.js](dist/sg-world.js) 的分块绘制、[geo.js](dist/geo.js) 的几何接口和 [sg-streets.js](dist/sg-streets.js) 的街面开始。保护建筑分户见 [sg-frontage.js](dist/sg-frontage.js)，地址关联见 [sg-property.js](dist/sg-property.js)，步行落点见 [sg-arrival.js](dist/sg-arrival.js)。保留原轮廓、建筑索引、门点、门牌、地面净空与碰撞关系。先试 New Bridge Road 181 或 Ang Mo Kio Avenue 6 的 729 座。图像仅作视觉参考，颜色、店招外观和部分附属设施仍属模拟。
- **车辆**　先读车辆未合入树的 [sg-fleet.js](dist/sg-fleet.js) 同名文件及 sg-coaches、sg-saloon、sg-doors、sg-running。小车见 [sg-cars.js](dist/sg-cars.js) 和 [sg-coachwork.js](dist/sg-coachwork.js)。保留随动轮盘、转向轴、门铰链、驾驶位眼点、镜头、雨刷、转向灯和碰撞包络。可先用 A22 比对打满方向时的前轮、开门后的站台间距与驾驶视野。
- **验证资源**　[资料与许可](DATA.md)、[门牌及入口核对](qa/address-review.md)、[车型出处](qa/vehicles-sources.md)。按原始来源保留授权和署名。先用 `render-sg.mjs` 在同一机位比较昼夜和雨天，再测真实驾驶、步行、地库切层、开门和车身扫掠。验收时保留旧基准，新增运行依赖须单独确认。

## 本轮已经验证的结果

- [南大增站](qa/ntu-biology.md) 依据 SMRT 公告，12 月 27 日后 179、179A、179B 为 25、13、12 站。复查时 LTA 的 XML 仍是 24、12、11 站。224 次存档迁移与重读通过。新 179 跑完 12 圈，54,541,222 对邻车检查未见冲突。179、199 新回放共 1,060 张昼夜画面，位于 `dist/validation/frames-27111/`。旧档可用 `?snapshot=2.7.0` 和 `?snapshot=2.5.0`。两项浏览器复测通过，见 `.ci/d27-page.log`。
- M057–061、M121 已完成部分。关联 11,582 栋组屋、9,189 个入口和 11,450 个营业点。修正选墙后 2,677 段连廊能走通。111 个地点仍无安全步行落点。地图店面、地下高速与导航 3 项浏览器测试通过。跨楼栋转角、现场招牌、按车位编号直达等尚未验完。
- M124 已完成一次 RTX 5070、Chrome 159、1920 × 1080 的开发版采样。每场预热 5 秒、记录 24 秒。市区停放、市区行驶、双层车驾驶室、校园、地下站场中位均为 144.9 FPS，最慢 1% 依次约 123.7、140.6、50.5、136.3、76.9 FPS。地下最长单帧 55.6 毫秒。脚本见 [desktop-frames.cjs](qa/desktop-frames.cjs)，原始逐帧数据在本机 `.ci/d27-gpu.log`。此数据用于新模型前后对比，尚未计入正式验收。
- 公交逐班实配、分区实景、代表行程等按 [MILESTONES.md](MILESTONES.md) 和 [验收台账](qa/acceptance.json) 继续。未取得的实车资料不要用模拟值补齐。已移除独立玩家盲测及私人同日实车计时要求。

## 再次开工

先核对 `git status -sb`、`git worktree list`、`git ls-remote --symref origin HEAD refs/heads/main`、`git fetch origin main` 和本款差异。保留未提交内容。根锁只有本地构建所需的 2.9.0 版本行，不随游戏提交。加载 `source .ci/reality.env`。先按阻塞项复测，再运行根目录的 `npm run typecheck -- reality`、`npm run test:unit -- reality` 和 `npm run verify -- reality`。在游戏目录执行 `node verify-milestones.mjs --check --all` 查看全量状态，未全通过时退出码为 2。发布仍按根 AGENTS.md 的 V3 流程。

---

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
