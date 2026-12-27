# M027 · 义顺巴士转换站

2026 年 12 月 26 日本地候选复核。原始差值取自 2.8.0 冻结输入，三笔都保留为 79.7 米。

## 站表、方向及客流

| 线路 | 方向及站序，从零计数 | 前一站、泊位与后一站 | 原差值 |
| --- | --- | --- | --- |
| [812](https://www.sbstransit.com.sg/Service/BusService?ServiceNo=812) | 0，13 | 59072 → 59009 B3 → 59091 | 79.7 米 |
| [859](https://www.towertransit.sg/route/859) | 0，25 | 59073 → 59009 B3 → 59141 | 79.7 米 |
| [860](https://www.sbstransit.com.sg/Service/BusService?ServiceNo=860&ServiceType=Basic) | 0，36 | 59161 → 59009 B7 → 59169 | 79.7 米 |

- 812 从 B1 走东环，沿途到 59072，再回 B3 走西环，经 59073 返回 A3 下客。859 和 860 在相应 B 泊位续行。859T 与 860T 分别在 A3、A2 终到。Tower Transit 的 859 页面说明夜间终到义顺。860 的新捷运及 [SimplyGo 站序](https://svc.simplygo.com.sg/eservice/eguide/service_route.php?service=860)通过检索索引交叉复核，网页直连受限。全程和短程站序取游戏资料快照。
- [Land Transport Guru](https://landtransportguru.net/yishun-bus-interchange/) 和 [SGWiki](https://sgwiki.com/wiki/Yishun_Bus_Interchange) 用于核对 A1 至 A4 只下客、B1 至 B8 上客及 812 分环。按站表的 33 个线路号计算，站内 56 次调用中有 32 次可上车。区域配色、A 组内具体分配、驾驶弧线、候车区、标志和灯控均为游戏重建。无实测调度图、转向器参数或现场配时。
- [LTA Bus Stop](https://data.gov.sg/datasets/d_3f172c6feb3f4f92a2f47d93eed2908a/view) 的 BusPole 记录 21211 为 59009，21224 为 59072 Yishun Stn Exit E，21225 为 59073 Opp Yishun Stn。后两者在义顺 2 道，分别有 8 次和 13 次调用。59073 的 169A、858A 和 965A 只终到。地图有独立站牌、候车点和相互查找按钮，仍按站表原坐标保留三枚参考点。来源按 [Singapore Open Data Licence](https://data.gov.sg/open-data-licence) 署名。

## 建筑与行车证据

- © [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)，ODbL 1.0，2026-12-16 摘录。纳福城 707600485 下的转换站 1058294405，入口节点 13595961224 对应模拟坐标（1735.40，−8647.81）。707603718、707603719 与 707603716 约束候车通道，8823767743 只标出下客组。保留商场封闭部分。这里核对到首层公共步道，地下通道和地铁站内通行另验。
- 进站使用单行 654828951、726016192、677571110，南端的 677571115 贯通中央分隔带。58991 进站经 726016191、677571111 和 677571113，发车沿 757864417 往南端。覆盖车道的负层号表示商场下方的遮蔽层。首层路面、净空顶和商场裙楼顶相对当地地形分别约为 0.046、6.16 和 12.20 米。
- [开发商资料](https://www.frasersproperty.com/press-releases/2022/june/frasers-property-north-park-residences-and-northpoint-city-top-winners-at-FIABCI-2022) 及 [四层花园资料](https://propertyportal.era.com.sg/new-launches/145514928-north-park-residences) 支持在商场上方保留住宅休憩层。按建筑包含关系，将水面 1293096773 置于裙楼顶 12.222 米，避免在楼下车道形成积水阻断。水面的具体楼层及高度属推算，原始面没有层号。
- 853 和 853M 往 59669，按 [Tower Transit 的 853 方向表](https://www.towertransit.sg/route-direction/853-1) 核对首站。经义顺中路转往义顺中路 1，避免在 932 座旁约 9 米宽的分隔带缺口掉头。另以巴士可通行有向图验证 53068 → 28052 → 28051 和 53068 的右转专用道。模型从 B4 起含场内回转 1332.71 米。独立选线仅比较离场后至站前的 1095.10 米，转弯顶点与弧线最大相差 7.84 米。公开站表不能验证每一条车道。

## 复现和结果

由 2.8.0 基线计算的 3 次偏移均已改走泊位路径。当地形和车流集成时应按下面命令再验。在游戏目录运行以下脚本。可在每条命令末尾加一个临时 JSON 路径保存明细。

| 命令 | 本次实测 |
| --- | --- |
| `node check-yishun.mjs` | 56 次调用，手动白天、自动夜间共 112 次，3468 个步行样本，150895 个姿态无接触。三旧点改道，112 次旧存档迁移，112 次新存档回读。59 次过门中北入 16、南入 11、南出 32，最远偏离门道参考点 2.10 米。每 0.25 米取样，共 116195 次，以前后各 4 米弦段估计最小轨迹半径 9.93 米、底盘轨迹半径 11.36 米。 |
| `node check-yishun-apron.mjs` | 满泊位 398768 帧，159886 对车辆含镜盒的最小分离量 0.29 米，20671993 对步道包络最小余量 0.16 米。386394 个车轮投影无空洞。 |
| `node check-yishun-levels.mjs` | 31 个纵剖面，12 个泊位和商场上下层、水池下车道、原有封闭部分。 |
| `node check-yishun-lights.mjs` | 236 次过门，110 次红灯停车后绿灯起步，最小停车余量 7.05 米。16 次北行出站后第二个路口单独判定。 |
| `node check-yishun-street.mjs` | 21 个站外调用，42 次进出站，67501 个姿态无接触。另用 2.8.0 停站及停站前 33.5 米的合成位置回读 84 次，覆盖自动和手动。修正 59099 进站前从三车道拓宽至五车道时驶入左转道并压缘的问题。 |

`qa/hubs-v280.json` 的 stops 沿用 2.8.0 合成输入。此次按相同脚本和基线补入 59072、59073，inbound 取前八个字段，里程按各自旧路线回退 33.5 米。不含个人存档。

仓库根目录的类型检查与构建通过，Chromium 单工作进程 8 项均通过。页面复测涉及站号查找、路边站和室内站往返、812 分环候车与乘车、刷新后恢复，以及三条线路末站下客。CPU 渲染另查过首层入口、候车走廊、两个车行出入口的方向牌和站外站牌。未实测手机及其他浏览器。

```sh
export CG_PREVIEW_PORT=5321
npm run typecheck -- reality
npm run build -- reality
flock /tmp/carrick-reality-swarm-browser.lock node tests/with-browser-lock.mjs node scripts/apps.mjs browser reality --grep='hubs.spec.ts|road-guidance.spec.ts'
```
