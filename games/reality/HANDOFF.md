# Carrick Reality 2.5.1 交接

2026 年 12 月 19 日从版本 28、提交 `7f69ca9bd6b1edb04b0feda8224c9717dcab4209` 接手。源码、地图、WebAssembly、工具及原始测试证据按同一快照核对。保留 [地理数据库、许可证与重建来源](DATA.md)。两城存档在本地按源分隔，换域前参照[存档转移说明](../../docs/independent-apps/README.md)。

2.5.1 在地图选择页增加返回 Carrick Games 的链接。应用版本与验收证据分开显示。选图页和坂田设置中的应用版本与 package.json 一致，里程碑页从不可变文档地址读取应用版本，原有验收快照和行程记录保留实测版本与日期。

## 复测

- 先查[当前版本](https://games.carrick7.com/reality/current.json)，仓库根运行 `npm run dev -- reality`，打开 [地图选择](https://games.carrick7.com/reality/)。按 M 打开地图，K 选择停车场，F 上下车，5 查看公交，T 控制车门。
- 在[文礼东厅 B7](https://games.carrick7.com/reality/?city=sg&place=bl7&time=day)沿队列到门区按 F，观察 157 路倒车、停稳、换挡。再选 B4，按 5 选 79 路，检查第 28 站上车。切回深圳后检查停车、刷新和两地续玩。
- 从根运行 `npm run verify:release --workspace games/reality` 和 `npm run test:unit -- reality`，另用 `npm run test:e2e -- reality` 进入两张图、读取旧键并检查[验收页与回放](https://games.carrick7.com/reality/?milestones)。测试读取已提交的验收记录，修改状态后在本目录执行 `node verify-milestones.mjs` 并审查差异。
- 交接快照含 804 个模拟公交方向、26,960 次模拟停靠，51 个车位的 270 次泊车测试，179、199 路保留 511 个机位和 1,022 帧昼夜画面。公开班距与模拟配车不能替代逐班实证。修改 `engine.ts` 后用 `npm run engine --workspace games/reality` 复建并审查 render.wasm。

## 产品验收

`node verify-milestones.mjs --all` 在游戏目录独立判断 188 项是否全部完成。2.5.0 快照返回 2。14 项已通过，8 项已修待验，24 项已复现，6 项资料不足，136 项待核。详见 [MILESTONES](MILESTONES.md)、[GOAL](GOAL.md) 与 [验收记录](qa/acceptance.json)。

下一步 M014 复核 179 路全圈车身与路缘、护栏、立杆和动态车辆的关系，比对实测时长。随后复查 M009–011、M013 的出口和建筑细节。保留 109 次待核停靠偏移，补齐 30 个线路号的站序、班次和车型证据。到 2026 年 12 月 27 日再根据站点 27111 的实际状态决定如何更新站序和兼容旧存档。
