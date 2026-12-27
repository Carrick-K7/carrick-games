# M025 · 盛港巴士转换站 67009

2026 年 12 月 26 日核对。基线为 Reality 2.8.0，记录本地候选，未发布。

## 依据与分位

- [新捷运公告](https://sbstransit.com.sg/news/changes-to-bus-services-and-boarding-berths-at-sengkang-bus-interchange)及[首张站台表](https://sbstransit.com.sg/Uploads/combinepdf.pdf#page=1)说明 80、86、87、372、374 自 2026 年 10 月 31 日回到这里。67689 临时站不再接办后两线。四组上客分位和短线另与[站内布局资料](https://landtransportguru.net/sengkang-bus-interchange/)交叉核对。
- B1 供 371、372，B2 供 159、159A、163、163A、163B、374，B3 供 80、80A、87，B4 供 83、86。两辆巴士可同时停在直列下客通道。模拟将 80、86、87、159 分到 A1，163、371、372、374、83T 分到 A2。A1 与 A2 是游戏内调度名。
- [Go-Ahead 83](https://go-aheadsingapore.com/bus-services/service-83/)在 67441、67009、67449 的累计里程分别为 6.1、6.8、7.6 公里。[SimplyGo 83T](https://travelguide.simplygo.com.sg/Bus/Info/83T) 在 67009 终到。游戏中 83 走场内环路到 B4 再续行，全程只停一次。83T 在 A2 开门后结束。另以 [159](https://www.sbstransit.com.sg/Service/BusService?Dir=1&ServiceNo=159&ServiceType=Basic)、[163](https://www.sbstransit.com.sg/Service/BusService?ServiceNo=163&ServiceType=Basic)及 [80](https://www.sbstransit.com.sg/Service/BusService?ServiceNo=80) 的相邻站距离检查进出口方向。
- [新捷运盛港地铁站资料](https://www.sbstransit.com.sg/Service/TrainInformation?Station=SKG&TrainLine=NEL)和[车站分层](https://landtransportguru.net/sengkang-station/)区分 NE16 地下、公共站厅、夹层、STC 高架。首层由 D 出口进，B 方向楼梯下端也接入候车通道。[LTA MRT Station Exit](https://data.gov.sg/datasets/d_b39d3a0871985372d7e1637193335da5/view) 的 D 出口为 28420，引用 Singapore Open Data Licence。只在游戏内使用该公开入口的坐标。
- © OpenStreetMap contributors，ODbL。67009 场地 827793634，上客点 14264453214 至 14264453217，下客点 14264453218。东面共用口 174886372、175540523、201274553，经 201274554、1331322463、1566518028 绕场，北侧只出通道 482943172、546426571。175540523 的负层标记在此按楼上建筑下的首层连接处理，两端与 Sengkang Square、下客道齐平。上方建筑 1566518029 至 1566518031 保留。STC 与首层连廊参考 35091650、489842196、2402427014、13800553311。位置、楼高、转弯半径和九个场内等候位按游戏比例估算。模型无地下付费区域。上层楼梯在本项测可见几何，跨层步行另由 M064、M065 处理。

## 复验

在游戏目录执行。报告路径可换成本地可写目录。

```sh
node check-sengkang.mjs ../../.ci/reality/check-sengkang-final.json
node check-sengkang-apron.mjs ../../.ci/reality/check-sengkang-apron-final.json
node check-sengkang-lights.mjs ../../.ci/reality/check-sengkang-lights-final.json
node check-sengkang-levels.mjs ../../.ci/reality/check-sengkang-levels-final.json
node check-bedok-lights.mjs
node check-bedok.mjs
node check-toa-payoh.mjs
```

- 4 次原差值均为 61.5 米。按线路、方向和零起下标记录，83/0/15 改走 B4 续行，83T/0/15、372/0/21、374/0/18 改走 A2 下客。保留原始站点和审计记录。
- 14 个线路号，22 次停靠。进站 10 次，向北出站 5 次，向南出站 8 次。83 计入两侧。白天控制驾驶和夜间自动驾驶共 44 次。含 3,059 个步行位置的 56,114 个姿态未碰到街景、护栏、立柱、灯头或站台边。最大手动偏离 1.2 米。旧版迁移 44 次，现版保存重读 44 次。站台相邻车辆 4,920 对，最小间距 1.154 米。
- 打开九个待发位及其余泊位的整车占位。逐帧检查 85,022 帧、143,191 对车身与两侧后视镜，最小净距 0.69 米。把巴士前后各延到 6.53 米并全长按镜宽 3.2 米包络，将入口至所有候车点、前后门的路线按不超过 11.5 厘米分段，检验 4,823,370 对人车位置。扣除行人半径 21 厘米后最小余量 21 厘米。轮胎投影 60,804 个，均命中可见路面。
- 抽测两组东门灯头的八条进出路径和四种相位起点，32 趟均过路口，其中 14 趟红灯停车后按绿灯再起步。复查勿洛原四条路径的 16 趟停车逻辑。
- 45 个垂直剖面检查 B 方向入口、36 级台阶及净空、6.03 米夹层、7.07 米高架底板、8.37 米轨道层、9.555 米站台面和六个街层候车点。各候车点有 0.13 米站台，楼板底 6.16 米。

根目录设置 `CG_PREVIEW_PORT=5321`，执行 `npm run typecheck -- reality` 和 `npm run build -- reality`，再运行下列测试。

```sh
flock /tmp/carrick-reality-swarm-browser.lock node tests/with-browser-lock.mjs node scripts/apps.mjs browser reality --grep='hubs.spec.ts'
```

Chromium 在日间从 83 的 67441 选 B4 为起点，候车区只提供 83 和 86，可从原线路下标 15 搭乘。夜间 83T 终到 A2 后排除原短线，换乘 372 到 B1，再从盛港地铁站 D 出口步行。刷新保持入口坐标及视点高度。
