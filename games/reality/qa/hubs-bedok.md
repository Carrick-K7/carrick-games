# M023 · 勿洛巴士转换站 84009

新加坡时间 2026 年 12 月 26 日核对。原版为 Reality 2.8.0。以下为本地候选，未发布。

## 站位与证据

- [Tower Transit 854e](https://www.towertransit.sg/route/854e) 是义顺往勿洛的早高峰单向快车。由 [PIE 走向](https://landtransportguru.net/bus854e/)和离线站序确认，从 72019 经 8A 匝道驶入东口，终到勿洛只下客。[854](https://www.towertransit.sg/route/854) 反向从 B10 发车。A1、A2、A3、A5 按来车方向模拟分位，854e 用 A3。下客调度与车门坐标没有逐车实测。
- [SBS Transit 施工调位通告](https://www.sbstransit.com.sg/news/changes-in-boarding-berths-for-services-7-1616m-26-32-33-and-229-at-bedok-bus-interchange)、[分期表](https://landtransportguru.net/bedok-bus-interchange/)和[站场资料](https://sgwiki.com/wiki/Bedok_Bus_Interchange)交叉核对。按 12 月 5 日调整，暂停 A4、B9。B8 恢复 7、7A、16、16M、26、229，32 调到 B7，33 和 33B 调到 B10。分期表内 38 有两行，按 9 月 5 日从 B4 迁回 B6 的记录、按线路查询结果和站场资料采用 B6。60、69 途经 B1，可换乘。
- © OpenStreetMap contributors，ODbL。首层通道参考商场 675585724、站场 410487306，内侧停车道 489747447、594378135，EW5 出口 B 8982649283。东进 464288995、620258593、620258591、174035935，西出 527918448、620258587、620258596、464288994。两个路口信号 3316956202、4594224852、1847853792、4594224853。模型里的 6.16 米顶板、站内分区、柱网、屏蔽门、步道、信号灯杆及高架坡顶均为估算。在闭合建筑上层之下保留首层步行区、巴士车道和停车区，消除将停车区判为实体的四块填充。
- 修正经南侧商场绕行的旧线和驶离站场后错误掉头。按运营方公布的相邻站距离核验六类出站方向，分别为 [14](https://www.sbstransit.com.sg/Service/BusService?ServiceNo=14) 至 84659 约 0.5 公里，[26](https://www.sbstransit.com.sg/Service/BusService?ServiceNo=26) 至 84549、[60](https://www.sbstransit.com.sg/Service/BusService?ServiceNo=60) 至 84301 约 0.6 公里，[9](https://www.sbstransit.com.sg/Service/BusService?ServiceNo=9) 至 84031、[7](https://www.sbstransit.com.sg/Service/BusService?ServiceNo=7) 至 84029、[16](https://www.sbstransit.com.sg/Service/BusService?ServiceNo=16) 至 84139 约 0.7 公里。测试允许站内停车位置及公布值取整带来的差异，另查实际进出点与行驶朝向。

## 离线复测

在 games/reality 运行以下命令，输出路径可省去。

```sh
node check-bedok.mjs ../../.ci/reality/check-bd.json
node check-bedok-lights.mjs ../../.ci/reality/check-bd-lights.json
node check-bedok-pie.mjs ../../.ci/reality/bedok-pie.json
node check-bedok-exit.mjs
node check-decks.mjs
```

- 旧表保留的 6 条偏差各为 50.1 米。17、87、225W、60T 从 84309 进 A1。60 从 84309 进 B1 后去 84301，69 从 84651 进 B1 后去 84659。报告 shifted 保留原差值、线路、方向、站序和新泊位，旧站点参考坐标不移动。
- 39 个服务号，66 个实际停靠，13 个启用泊位，东进 31 次、西出 37 次，含 2 次途中停靠。每次按相邻站区间，白天控制输入和夜间自动驾驶各一次，步长 1/60 秒。238,660 个车身姿态、4,461 个步行采样均无接触。最大循迹偏差 0.8 米，单步不超过 0.3 米。29,604 对相邻车位包络的最小间距 0.822 米，行人余量 1.05 米。修订 32、2.8.0 修订 33 的车与门旁旅客各恢复 132 次，修订 34 在候车区保存后回读 132 次。
- 7、14、60、69 从西口发车。渲染出的朝北灯头与驾驶方向每 0.25 秒比对一次，覆盖 120 秒。16 次错时出站，8 次在红灯前持续停稳超过 1 秒，车身中心在路口前约 10.62 米，均等到绿灯才重新起步。另在驾驶视角核看灯头可见。
- 854e 两种模式驶过 PIE 3987、8958、8959。修正 8A 标志支柱占道和 8958 坡顶，15,918 次轮胎投影均落在路面，轮底相对路面差值在 −0.006 至 0.047 米内。重编桥梁清单后检查 1,383 个交叉点、6,331 条行驶方向与 112,918 帧。高程覆盖与分区结果以最终合并候选复跑为准。

## 页面复测

根目录设置 `CG_PREVIEW_PORT=5321`，先 `npm run build -- reality`，再运行下列用例。

```sh
flock /tmp/carrick-reality-swarm-browser.lock node tests/with-browser-lock.mjs node scripts/apps.mjs browser reality --grep='Bedok routes'
```

Chromium 本机构建通过。夜间从 854e 站序选终点到 A3，换乘列表排除 854e。选 854 去 B10，按 F 只列出 9、9A、33、33B、40、854。切换到驾驶模式后检查车身位于地面，步行下车回到 B10，选勿洛地铁站 B 出口，刷新后保留首层位置。站序选点用于检验菜单与存档，连续开车、站内步行和进出站信号分别由上述离线复测覆盖。未作现场测绘或真人盲测。
