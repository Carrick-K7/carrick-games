# M030 · 兀兰地下站场的 24 次分台复核

2026 年 12 月 26 日，基线为 2.8.0 的 44bfaebf18546c0aea6943ab08fa5b37281505c6。本目录 [hubs-wood-v280.json](hubs-wood-v280.json) 为独立旧版代码加载原始线路生成的 71 次停站和 74 个坡道位置，旧存档修订号 33。坡道点从地面端沿坡道量入 39 米。每个位置保留线路、方向、从零计数的站序、站码、进度、平面坐标、楼层及朝向。停站另存泊位和参考点距离。原始版本及测试期望不随回放更新。

## 核对依据

- [SMRT 场站和线路](https://www.smrt.com.sg/public-transport/bus-information/interchanges-info/) 和 [Land Transport Guru 站位表](https://landtransportguru.net/woodlands-integrated-transport-hub/) 支持 46009 和 46008 在地下层、B8 空置、B2 的 169 系列、B10 的 161 和 168 系列、B14 的 960 和 960e。911、912、913 依两侧方向分台。911T 与 913T 按 SMRT 终到形式和资料快照保留。[SimplyGo 911](https://travelguide.simplygo.com.sg/Bus/Info/911) 说明 T 字标识用于终到车。临时总站 47009 另在地面。
- 道路几何来自 © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，ODbL 1.0。新加坡 2026-12-16 提取数据文件 SHA-256 为 f962d4b1aad0d9f0ac60adf3c36a25bbfffe0b67c4dd7f382e4644b4a77c50bb。进站方向沿 [944202744](https://www.openstreetmap.org/way/944202744) 经过[斑马线 8742005773](https://www.openstreetmap.org/node/8742005773)，另一侧沿 [174286676](https://www.openstreetmap.org/way/174286676)，接到 [1062256487](https://www.openstreetmap.org/way/1062256487)。西侧 [174286674](https://www.openstreetmap.org/way/174286674) 至 [480520064](https://www.openstreetmap.org/way/480520064) 接出站坡道 [174286679](https://www.openstreetmap.org/way/174286679)。保留单向巴士专用属性、原分台坐标与过街警示柱。
- 路口弧线、坡面过渡、门柱、平台边缘和 7.2 米地下深度为游戏估算。没有借此确认现场车道宽度、标高或当天站务安排。

## 可重复检查

在 games/reality 运行下列命令，可在带输出参数的脚本名后提供独立临时 JSON 路径。

| 命令 | 复核范围及结果 |
| --- | --- |
| `node check-hubs-wood.mjs` | 71 次调用中 42 次分台，沿用 24 次大于 42 米的参考点距离，泊位匹配偏差小于 2 厘米。站针上方、倒向、相邻错位共 213 个反例均拒绝。290 次手动和乘客旧档恢复，再保存回读 290 次。 |
| 同上 | 手动白天与自动夜间 142 趟，前后相邻站按序到达，单步小于 0.47 米，偏线小于 1.9 米，到站误差小于 1 米。按坐标去重的 30 条路径各做两种模式车身、轮胎与后视镜检测。B1 56,378 个姿态，地面和洞口 91,936 个姿态，合计 8,824,003 次三角面裁切，零接触。地下按实际专用站厅绘制分支取几何，地面另含街景和坡道洞口。 |
| `node check-woodlands.mjs` | 74 段坡道每 0.5 米核对位置、高度和连续性，42 次分台及 39 个线路号。 |
| `node check-hubs-wood-grade.mjs` | 960e 回程 46499 前由 122827 下桥至加宽的 11369。按每 0.125 米偏移复验 32 种四米网格采样相位，8 种车型共 152,608 次车轴投影。最大车轴高差 0.0353 米，连续每 0.1 米车身高差不超过 0.0159 米。 |
| `node check-road-levels.mjs`、`node check-sg-stop-approach.mjs`、`node check-coach-grade.mjs`、`node check-grade-stops.mjs`、`node check-resume.mjs`、`node check-wood-temp.mjs` | 相邻地下车道、15 组站前后路径、PIE 车轴、77 次分层停站、两城回读和地面临时总站均通过。 |
| `node check-sg.mjs` | 使用整合树 a0ea1b1b 的空车回场断言，804 条方向、26,934 次载客调用、15 次空车出场和 11 次回场。全网每四米 3,456,508 个采样点，零回退线路。 |

自动驾驶调用乘车控制器，手动驾驶使用油门、刹车、转向和开关门。以上几何检查针对静态站场和车道。没有使用现场车辆轨迹或真实设备性能数据。
