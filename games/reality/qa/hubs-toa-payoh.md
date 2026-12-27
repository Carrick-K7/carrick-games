# M015 · 大巴窑转换站 52009

新加坡时间 2026 年 12 月 26 日核对。站表、建筑和道路取自本版离线数据。原版本为 Reality 2.8.0，提交 44bfaebf18546c0aea6943ab08fa5b37281505c6。此记录对应本地候选，未发布。

## 泊位、方向与出入口

- [SBS 142](https://www.sbstransit.com.sg/Service/BusService?ServiceNo=142) 从东侧 B1 发往 52509，回程从 52501 入站，在直列 L 只下客。[Tower Transit 143](https://www.towertransit.sg/route/143) 从西侧端头 A1 倒出，停稳换挡后经 PIE 立交驶往 52079。反向从 52071 驶入 A1，车门始终在左侧。模拟驾驶和搭乘分别倒车 25.2 米、25.4 米。
- [SBS 73](https://www.sbstransit.com.sg/Service/BusService?ServiceNo=73&ServiceType=Basic) 在 52501 和 52509 之间只停一次 B3，73T 在 L 终止。[232](https://www.sbstransit.com.sg/Service/BusService?ServiceNo=232) 从 52189 入站，保留这段线路专用走向，末段短于 400 米。
- [12 月 7 日更新的泊位表](https://landtransportguru.net/toa-payoh-bus-interchange/)与[站内布局](https://sgwiki.com/wiki/Toa_Payoh_Bus_Interchange)区分端头 A、锯齿 B、下客 L。按 12 月 5 日施工安排，155 在 A7，88 在 A10，A8、A9 暂停使用，A4 不上客。[LTA 改造说明](https://www.lta.gov.sg/content/ltagov/en/newsroom/2024/8/news-releases/enhancements_to_seven_bus_interchanges.html)为工程背景。
- [Dementia Singapore 2026 年 11 月资料第 33–35 页](https://cdn.dementia.org.sg/uploads/2026/11/DSG-Find-Your-Way-Documentation-Nov-2026.pdf#page=33)确定地铁 A 出口和五组颜色。现场指示牌用游戏几何和文字绘制。早期导向图仅核方位，施工期线路按后续资料。
- © OpenStreetMap contributors，ODbL。站内西侧参考点 410479708、东侧 14206021886–90、地铁 NS19 出口 A 7782880575、行车线 362724281、613186700、617971411、617971412、1340562065、商场及 HDB Hub 170403423、170403710。只开通首层走廊，保留上层与非通行部分。西侧各泊位位置、倒车曲线、导向牌安装位置与匝道高程均为模型估算。

## 复测

在 games/reality 执行以下命令。最后一个参数可选，指定每次独立保存结果的路径。

```sh
node check-toa-payoh.mjs ../../.ci/reality/check-tp.json
node check-toa-pie.mjs ../../.ci/reality/toa-pie.json
node check-coach-grade.mjs
node check-hub-arrows.mjs
node check-decks.mjs
node check-sg.mjs
```

- 依次核对 25 个服务号、45 个实际停靠、16 个在用泊位。每次都从相邻站开来或开到相邻站。白天控制输入和夜间自动驾驶共 90 次，步长 1/60 秒。122,914 个车身姿态与 3,709 个步行样本无接触，12,825 对相邻巴士最小间距 0.919 米。按所有其他泊位停满 12 米车型、含后视镜及行人半径计算，步行路径最小余量 0.98 米。最大循迹偏差 0.5 米，最大单步 0.2 米。
- 原偏差约 49 米的 19 条均逐项与 dist/validation/bus.json.gz 中的线路、方向、原差值核对。报告 shifted 给出前后站、索引和新泊位。站表参考点不移动，真实分区下车身中心到该点的距离可能增加。过关条件包括正确站台、开门侧、步行连通与运行轨迹。
- qa/hubs-v280.json 记录旧代码对六站生成的合成输入。取每次停靠的里程、平滑车位与原停车线坐标，保留四位小数。未使用玩家存档。本站 90 次旧修订 33 恢复、90 次新存档回读和 90 次修订 32 旧门旁旅客恢复均通过。
- 139、139A、143、145 双模式各走一次立交。42,342 次轮胎投影无漏空，实际道路面相对轮底的偏差范围为 −0.002 至 0.063 米。另测 8 种车型两侧坡顶 7,106 次车轴，最大偏差 0.022 米。两端只调整 6629 各五个节点，重编桥梁清单与原件逐字节相同。129979 的 3 枚箭头落在短坡内。全岛 804 个线路方向回归含樟宜分岔。
- 以上是离线模型回放及碰撞核验，未进行道路实测、客流调查或真人盲测。合并其他模块后需按最终候选复跑。

## 页面实测

根目录设置 `CG_PREVIEW_PORT=5321`，执行 `npm run build -- reality`，再运行以下命令。

```sh
flock /tmp/carrick-reality-swarm-browser.lock node tests/with-browser-lock.mjs node scripts/apps.mjs browser reality --grep='Toa Payoh separates'
```

Chromium 本机构建用例通过。142 驾驶位打开站序，在 B1 步行候车，按 F 只列出 142、142A、231、238。搭乘后选终点定位到 L，下车区按 5 查看换乘，选 143 到 A1，再按 F 只列 143。搭乘时依次观察 R、P、D 和第二站提示。143 反向末站操作到 A1 后门，刷新仍保留该步行位置。该页面流程通过站序选点到达终点。实际前后站驾驶另由上面的连续回放核验。
