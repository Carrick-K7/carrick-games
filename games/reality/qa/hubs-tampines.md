# M026 · 淡滨尼两处转换站

2026 年 12 月 26 日复核，原始偏差来自 2.8.0 的冻结记录。以下为本地候选复测。

## 站号、上车方向和入口

| 站点 | 乘客入口与用途 |
| --- | --- |
| 75009 Tampines Int | 淡滨尼巴士转换站。地图主入口在 DT32 D 出口（13764.14，−538.56）。西北厅 B7–B10、A1–A3，东南厅 B3–B5。B1、B2、B6 下客。 |
| 75019 Tampines Concourse Int | 淡滨尼广场巴士转换站。地图入口在有盖步道通往站厅的西门（13521.66，−772.68）。39 往义顺在 B1 发车，A1 下客，B2 未排班。 |
| 74009 Tampines Nth Int | 淡滨尼北巴士转换站，距 D 出口逾 1.45 公里。保留独立站码和原有经停服务。 |

[新捷运启用公告](https://www.sbstransit.com.sg/news/tampines-concourse-bus-interchange-opens)记载新旧两站间约 250 米有盖无障碍步道。2016 年的服务清单只说明启用时情况。当前车次对照 [Go-Ahead 39](https://go-aheadsingapore.com/bus-services/service-39/)、[75019 站台分配](https://landtransportguru.net/tampines-concourse-bus-interchange/)及 [75009 站台分配](https://landtransportguru.net/tampines-bus-interchange/)。按[新捷运 DT32 出口说明](https://www.sbstransit.com.sg/Service/TrainInformation?Station=TAM&TrainLine=DTL)分开 D、F、G 以及面向广场站的 E。此处复核地面步行联系，地下换乘通道另计。

| 线路与从零计数的站序 | 邻站与上车位置 | 原始差值 |
| --- | --- | --- |
| [68](https://go-aheadsingapore.com/bus-services/service-68/) 方向 0 第 20 | 76521 → B7 → 76529 | 48.7 米 |
| [291](https://go-aheadsingapore.com/bus-services/service-291/) 方向 0 第 13 | 75121 → B8 东环 → 76191。首班段由 B9 西环往 75129，最后从 76199 到 B6 | 48.7 米 |
| [293](https://go-aheadsingapore.com/bus-services/service-293/) 方向 0 第 18 | 76051 → B3 东环 → 76191。首班段由 B4 西环往 76059，最后从 76199 到 B6 | 48.7 米 |

三处均已修正进出路径和候车点。服务站表以站为单位，车辆按泊位绕场。293 从 B3 经东南场单向车道出场至 76191 的实测车轮里程约 853 米，运营表两站累计值相差 0.5 公里。游戏保留按实际车道行驶的距离，运营里程未改。

## 几何依据

- © OpenStreetMap contributors，ODbL。2026-12-16 新加坡提取。主站 1907922959，站厅轮廓 174765850。西北场参考 512918036、526671900、409422027、409422028、1340562061。东南场参考 133267815、412280011、545520930、545520928、412280010、1331322465。广场站 4443169933、446034710。内部道路中心线、进站转弯、具体下客分流、立柱及装饰为游戏估算，未使用营运方工程图。
- [LTA 地铁出口](https://data.gov.sg/datasets/d_b39d3a0871985372d7e1637193335da5/view)中 D、F、G 分别为对象 28519、28505、28561。[LTA 道路标线](https://data.gov.sg/datasets/d_fa71cc0c433275f4d2b0133358cc4fbf/view)对象 13345458、13344570、13246753、13251203 界定两段 A4 过街虚线。均按 Singapore Open Data Licence 使用。
- 过街使用 OSM 885368852、885368854、885368859，西北角为节点 8233057126。其后接 847973271 的地面步道，沿有盖线进入 75019。按实测行走线，从道路北侧转角至广场站西门约 254.83 米。从 D 出口沿两个厅间的引导带到同一西门含站厅距离共 657.1 米。
- 四个信号节点位于车道中心交点。站前公交停车基准提前 8.8 米，避开人行横道。灯头按道路方向与车辆共用游戏信号周期。验证对象为车辆放行和行人路径，未声称还原现场行人灯倒计时。

## 复验

在游戏目录执行。报告路径可换成本地可写目录。

```sh
node check-tampines.mjs ../../.ci/reality/tp-final-tampines.json
node check-tampines-concourse.mjs ../../.ci/reality/tp-final-tampines-concourse.json
node check-tampines-apron.mjs ../../.ci/reality/tp-final-tampines-apron.json
node check-tampines-link.mjs ../../.ci/reality/tp-final-tampines-link.json
node check-tampines-lights.mjs ../../.ci/reality/tp-final-tampines-lights.json
```

- 75009 有 32 条服务、58 次停靠、13 个泊位，含 3 个倒出位。61 次出入经过正确方向的闸口，距核对点最远 1.87 米。75019 有 2 次停靠、2 个使用中的泊位。120 次驾驶分为日间控制输入和夜间自动各 60 次，场景检查 194,934 个位置，含 8,676 个步行位置，未检出碰撞。冻结的 120 份旧车或候车状态、120 份本版回读通过。
- 所有其余泊位均按有车处理。420,269 帧中核对 96,980 次相邻车辆，含左右后视镜的最小分隔 0.40 米。12,296,381 次按人行引导线与车身包络比较，最小余量 0.14 米。375,480 个轮胎投影均有实绘车道路面。
- 96 次双向步行规划，289,842 个位置连续检查地面、障碍和高度，83 处近景几何断面均有上盖与地面引导。路口 40 次运行中有 20 次红灯停稳后绿灯继续，车头到横道边界最小 3.9 米。路名牌杆避让人行横道。
- 另复跑 check-sengkang、check-sengkang-lights、check-bedok、check-bedok-lights、check-batok、check-toa-payoh 和 check-road-navigation。

在独立工作树根目录设置 `CG_PREVIEW_PORT=5321` 后执行以下命令。Chromium 单 worker 共 7 项通过。Tampines 用真实画布点击 B8、B1 和两处入口，验证 74009 名称检索、两站互查、步行 657 米、39 的候车区与 291 第二段从第 13 站序上车。未测真机。

```sh
npm run typecheck -- reality
npm run build -- reality
flock /tmp/carrick-reality-swarm-browser.lock node tests/with-browser-lock.mjs node scripts/apps.mjs browser reality --grep='hubs.spec.ts|road-guidance.spec.ts'
```
