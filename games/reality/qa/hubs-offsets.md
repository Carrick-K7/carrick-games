# M030 · 16 站 129 次历史停靠复核

2026 年 12 月 26 日。逐次结果见 [hubs-offsets.json](hubs-offsets.json)。129 次中 106 次已修路径、21 次已证实站台偏移、2 次非载客、0 次待查。另验[兀兰地下站场](hubs-wood.md)原有 24 次分台，线路、方向、站序、站码、泊位及到站表参考点的距离均保留。

## 原始记录与判据

[bus.json.gz](../dist/validation/bus.json.gz) 的 remaining.visits 有 109 次，[record-2.5.0.json](../dist/validation/record-2.5.0.json) 的 interchange.corrected 补文礼 20 次。逐次表固定两份文件的 SHA-256，按线路、方向、原始链路序号、站码和相邻站核对。index 从零计数。原始报告差值 originalGap、原始路线端点差值 rawGap、原始端点 rawX 和 rawZ、当前站表差值 currentPinGap 均以米计。51011 报告中的 55.6 米含早期 16.8 米站位调整，原始路线端点为 47.7 米。两值均保留。

| 站码 | 次数 | 原始路线差值（米） | 当前泊位到站表参考点（米） | 判定 |
| --- | ---: | ---: | ---: | --- |
| 22009 文礼 | 20 | 85.4 | 8.4–70.7 | 已修路径，79 通过 B4，其余下客 |
| [52009 大巴窑](hubs-toa-payoh.md) | 19 | 49.0 | 4.5–119.3 | 已修路径 |
| 28009 裕廊东 | 15 | 46.5 | 24.7–68.2 | 已修路径 |
| 51011 汤申路 | 14 | 47.7 | 76.6 | 已证实站台偏移 |
| 16009 Kent Ridge | 8 | 44.4 | 7.6 | 已修路径 |
| 52499 St. Michael’s | 8 | 58.0 | 6.7–33.6 | 已修路径 |
| 53009 碧山 | 7 | 57.6 | 23.8–34.6 | 已修路径 |
| 07551 福禄寿大厦 | 7 | 43.6 | 82.9 | 已证实站台偏移 |
| 95061 Airline Hse | 6 | 126.1 | 1.6 | 已修路径，保留门禁 |
| [84009 勿洛](hubs-bedok.md) | 6 | 50.1 | 79.6–116.7 | 已修路径 |
| [43009 武吉巴督](hubs-bukit-batok.md) | 6 | 56.9 | 24.7–51.8 | 已修路径 |
| [67009 盛港](hubs-sengkang.md) | 4 | 61.5 | 39.4–52.1 | 已修路径 |
| [75009 淡滨尼](hubs-tampines.md) | 3 | 48.7 | 19.4–38.7 | 已修路径 |
| [59009 义顺](hubs-yishun.md) | 3 | 79.7 | 69.9–156.1 | 已修路径 |
| 44989 Gali Batu | 2 | 61.5 | 61.5 | 非载客点 |
| 47009 兀兰临时总站 | 1 | 89.7 | 17.7 | 已修路径 |

- 已修路径要求原始端点确实改变，车辆到站满足泊位或路边站的实际位置及车头方向，反向车身被拒绝。站表参考点可能代表整个总站。当前全网超过 42 米的 302 次由 200 次普通分台、49 次文礼、24 次兀兰地下分台、27 次路边站及 2 次空车发车组成，逐次复核均有依据。
- [文礼站场资料](https://landtransportguru.net/boon-lay-bus-interchange/)及[站台更新](https://sgwiki.com/wiki/Boon_Lay_Bus_Interchange)用于核对西厅、下客道和 B4。79 入弯时按车尾和车头弧线重估场内转角。原商铺边界来自旧路线缓冲，现绘制和实体碰撞共用一个圆角。其他入口保留原车道及站序。
- [LTA 改道图](https://onemotoring.lta.gov.sg/content/dam/onemotoring/Driving/Road_Closures/Temporary/NSC/2025.09.29-%20Traffic%20diversion%20along%20Thomson%20Rd%20and%20Whitley%20Rd.pdf)、[51011 站牌](https://www.openstreetmap.org/node/410478705/history/13)及 [07551 站牌](https://www.openstreetmap.org/node/1363277812/history/19)和站表分开比对。两处候车点距对应站牌均小于 4 米。覆盖 51011 两种上游和两种下游组合，以及 07551 来自 01541、01112 的两种进站。保留站表点、原始端点和临时站位。
- [Gali Batu 说明](https://landtransportguru.net/gali-batu-bus-terminal/)和 [75](https://travelguide.simplygo.com.sg/Bus/Info/75/Return)、[184](https://travelguide.simplygo.com.sg/Bus/Info/184) 支持 44989 空车起步和 44069 首次载客。[Airline Road 限制](https://landtransportguru.net/bus9/)按访客在 95131 下车处理，区内回放验证驾驶轨迹，乘客旧档恢复到门禁外。
- 道路几何来自 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，ODbL 1.0。2026-12-16 提取文件摘要见[兀兰复核](hubs-wood.md)。汤申路 [655503145](https://www.openstreetmap.org/way/655503145) 分向 [74703828](https://www.openstreetmap.org/way/74703828) 与 [106343353](https://www.openstreetmap.org/way/106343353)。重叠路面前约 9.6 米采用共同高度。[159654439](https://www.openstreetmap.org/way/159654439) 与 [159654440](https://www.openstreetmap.org/way/159654440) 一起汇入 [44839220](https://www.openstreetmap.org/way/44839220)，护栏避开并道。高程变化涉及内部道路 3961、4925、6628、8836、92548、110714。标高、车道宽度、店铺边界及临时站位置为游戏估算，未作现场测量。

## 可重复检查

在 games/reality 执行。三个新增脚本均可传入独立临时 JSON 路径，保留逐次回放数据。

| 命令 | 本轮结果 |
| --- | --- |
| `node check-hubs-offsets.mjs` | 原始两表 129 次一一对应，24 次兀兰无退化，302 次当前大偏移无待查。 |
| `node check-hubs-replay.mjs` | 从前站到后站，日间手动与夜间自动按 1/60 秒运行。258 趟共 436,755 个姿态，最大偏线 1.2 米、最大停车误差 0.3 米，回读 258 次。文礼及两个临时站另验全部 82 趟进出路段，175,113 个姿态、9,460,240 次车体、后视镜与轮胎三角面检测，静态场景零接触。 |
| `node check-hubs-resume.mjs` | [旧版 110 个位置](hubs-offsets-v280.json)取自 2.8.0 的 44bfaebf18546c0aea6943ab08fa5b37281505c6，按停站、到站前 35 米、分岔、环道及下桥前取样。手动和乘客旧档各 110 次，再保存回读 220 次，自由驾驶另 28 次。84 次支撑复核、160 个接触点，最大误差 0.01834 米。顶层 roadRev 升至 30，车次修订仍为 34。 |
| `node check-hubs-wood.mjs`、`node check-hubs-wood-grade.mjs` | 71 次停靠、42 次分台、142 趟、290 次旧档及 290 次再读，零接触。另复测 960e 的 152,608 次车轴投影。 |
| `node check-diversions.mjs`、`node check-kerbs.mjs`、`node check-gali.mjs`、`node check-cargo.mjs` | 临时站步行 2,708 次、迁移 84 次、11,148 个姿态，站边复测 63 趟，空车 6 趟，货运区 14 趟。 |
| `node check-road-grades.mjs decks`、`node check-decks.mjs`、`node check-road-levels.mjs` | 扩展版 1,396 处与原版 1,383 处桥梁交叉复测均无失败。编译输出由 `node compile-decks.mjs <已建临时目录>` 生成，对照 dist/sg-deck-data.js 与 qa/roads-decks.json.gz。 |
| `node check-sg.mjs` | 使用整合树 a0ea1b1b 的空车回场断言。804 个方向、26,934 次载客、15 次空车出场、11 次回场、3,456,488 个采样，零回退。 |

同批通过 check-journey、check-resume、check-sg-biology、check-ntu-passing、check-sg-stop-approach、check-woodlands、check-wood-temp、check-coach-grade、check-grade-stops。以上为本地复测，未覆盖真实设备和现场交通。

在仓库根目录先执行 `npm run typecheck -- reality` 及 `npm run build -- reality`，再运行下列命令。Chromium 单 worker 11 项通过。851 路依次选取 07551 和 51011，复核两次候车区刷新、经停列表和驾驶或搭乘。另覆盖六座换乘站、兀兰临时总站、门禁与空车，以及文礼 B7、B4 和跨城市恢复。

```sh
CG_PREVIEW_PORT=5321 flock /tmp/carrick-reality-swarm-browser.lock node tests/with-browser-lock.mjs node scripts/apps.mjs browser reality --grep='hubs.spec.ts|Woodlands temporary|Airline Road|Gali Batu|walk to B7'
```
