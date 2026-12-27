# 两城停车点复查

2026-12-26。K 面板里的「查看依据」区分现实参照和模拟车位。原 17 处练习场保留原编号、方向、楼层、泊位和起步点。参照点有的位于入口，有的取停车轮廓或通道路口，距离仅作定位参考。没有净高信息时不拿旁边的高架桥限高代替。无实时空位、收费或门禁服务。

## 新加坡

[停车参照点和逐点编号](../dist/parking-guide.js)来自 © OpenStreetMap contributors，沿用 [ODbL 1.0](https://www.openstreetmap.org/copyright)。2026-12-16 Geofabrik 快照见[道路说明](roads-sources.md)。n 为节点，w 为道路或轮廓。坐标采用游戏米制坐标系，双出入口依单向线区分。地面通道宽度、闸机位置、坡度、具体车位和室内走线为游戏模拟。

| 场 | 入口和限制证据 | 仍需核实 |
| --- | --- | --- |
| NUS | 大学城西侧 n10657616855 连 w1145117020。[校方访客说明](https://uci.nus.edu.sg/campus-life/campus-services/transportation/parking-information-for-visitors/)区分 Stephen Riady Centre 的学期、假期时窗 | 该入口归属、层号与净高 |
| NTU | w1148733061 与 w1148733062，露天停车和双向车道。[南大说明](https://www.ntu.edu.sg/about-us/visiting-ntu/carpark-information)区分用户身份和车场 | 此处具体分区、收费表与入口限高 |
| SEN | 英比奥路旁 n5134024634 有闸杆。[圣淘沙入岛及停车](https://www.sentosa.com.sg/getting-to-sentosa/)另列停车收费 | 闸杆所属场、实际入口与净高 |
| BAY | w1121873001 露天场，w765316018 接 w643880317，退出走 w750445385。[花园到达指南](https://www.gardensbythebay.com.sg/en/plan-your-visit/getting-here.html)指向 Marina Boulevard。地图标明收费和开放时间 | 入口净高及分时收费，园方 172 小车位与地图 181 容量口径不同 |
| ECP | w172471263 内有单向通道，[公园局](https://www.nparks.gov.sg/visit/parks/park-detail/east-coast-park)列 C2 小车位、无障碍和充电设施 | 现场闸机、费率和限高 |
| ORC | n6364137832 和 n6364137829 是两个车库口。[ION 到达说明](https://www.ionorchard.com/en/visitor-information.html)按周内、周末分时计费 | 两口确切归属、净高，不能用二层落客区替代 |
| PGL | w701921366→w706826007 进，w710272276→w710272274 出。[商场](https://www.waterwaypoint.com.sg/visit)列费率。[临时调整](https://www.waterwaypoint.com.sg/whats-on/blog/relocation-of-pick-up-drop-off-point--pudo-)延至 2026 年 6 月的说法不作当前事实 | 地下层位和闸机限高 |
| WDL | Woodlands Square 旁 w840001096 连 n7838484042。[Causeway Point](https://www.causewaypoint.com.sg/visit)周一至五小车首小时 S$1.40 | 地下入口不能据此认作该商场入口，未核净高 |
| SIN | n5227343920 连 w651135609，单向。[机场收费](https://www.changiairport.com/en/at-changi/facilities-and-services-directory/airport-parking.html)列 T2 每 15 分钟 S$0.65。[2021 限高照片第 10 处](https://www.changiairport.com/content/dam/cacorp/documents/engineeringanddevelopment/2024/Road-Information-on-Height-Limit-across-Changi-Airport-01032021.pdf#page=18)为 2A 入口 1.9 米 | 此口对应楼栋和最新限高，邻近下穿道 2.1 米不适用 |
| BNL | n6925704975、n10826701122 地下出入口。[裕廊坊](https://www.lprivileges.com/malls/jurong-point)列 7 月 1 日起的新收费 | 车库具体分区、净高及层号 |
| W57 | w154430278 标注 892C MSCP。[建屋局](https://data.gov.sg/datasets/d_23f946fa557947f93a8043bbef41dd09/view)的 W57 对应 Woodlands Drive 50。SVY21 东 23118.191、北 46497.6326，转 WGS84 约 103.789451° E / 1.436782° N，落入该轮廓。10 个停车平台，限高 2.15 米，全天短停，夜停开放，无免费时段 | 南侧出入口和内部层间连接为推算 |

HDB Carpark Information CSV 摘要为 `bf97adce032ed616a14b6c5d1e9b1672e18c93963fdeed730fd1e5846a7a165a`，按 [Singapore Open Data Licence](https://data.gov.sg/open-data-licence) 引用。游戏内不分发原表。

## 深圳坂田

下列线索只用来辨别候选设施。没有搬用商业地图几何、图片、商家电话或第三方数据库。七处均缺少可用于具体车位的可靠进出通道、净高与最新经营资料，保留模拟位置，未将小区和园区设为公共穿行通道。

| 场 | 候选 | 结论 |
| --- | --- | --- |
| VAN | [商场活动交通提示](https://www.sohu.com/a/944979389_121124529)，东坡路商场地下场 | 活动已结束，不沿用免费时长 |
| CLD | [园内商户](https://wybgs.com/space/office_service_details/id/75153.html)提及一期地下场 | 商户标价没有经营方复核 |
| YMG | [杨美片区](https://jt.dushiquan.net/shenzhen/station_3900/zb/16.html)和[扬马小区出口](https://sz.dushiquan.net/poi/10638/) | 出口线索无法确认访客入口 |
| HUA | [坂田基地 B 区](https://ditu.amap.com/place/B0IA77DPP8)立体停车楼出入口 | 访客权限未核实 |
| XUE | [呈祥花园一期](https://ditu.amap.com/place/B0IG7SQ5TF)地面场，宝吉路东 | 不推定住户场对外开放 |
| GYY | [光雅园周边](https://jt.dushiquan.net/shenzhen/station_3989/zb/16.html)，五和南路产业园 | 准入和费率未知 |
| THS | [吉华路天虹](https://www.icauto.com.cn/tcw/117486.html)，资料提到 B2 | 具体进场层和经营规则待核 |

用 `node check-parking-guide.mjs` 比较 2.8.0（a523a93c）的 204 个车位姿态。用 `node check-parking.mjs` 和 `node check-resume.mjs` 分别复核两城手动泊车和跨图续玩。

## 2.9.0 闸口与楼层

原 51 位保留。K 面板新增四个泊车区，每区三个车位。选择「从闸口驶入」后，左侧车道跟车入闸，在读卡器前停稳，等杆升起。按楼层提示入位，停好后 F 离车。取车后按 K 解锁，沿另一车道排队出场。

| 场地 | 游戏内可走范围 | 资料边界 |
| --- | --- | --- |
| Bayfront Plaza | BFP 地面车位，闸口与斑马线 | 按 BAY 参照过道布置，模拟限高 2.2 米 |
| Woodlands 892C | W5G 首层、W57 二层，上下行共用分隔坡道 | 参照建屋局登记限高 2.15 米。仅模拟头两层，不代表其余楼层可进入 |
| Waterway Point | PGB 地下一层，沿商场指示上楼，循 B1 下楼找车 | 出入口参照 PGL。模拟限高 2.1 米、层高与商场内部格局 |

本轮没有改变现实名址与模拟练习位的区别。新增车道、分流、读卡器、排队、车位、楼梯和店面为游戏模拟，不代表当日收费或开放状态。

- `node check-sg-garages.mjs` 使用实际驾驶逻辑。E 200、911 Carrera、Jazz 和出租车分别驶入、倒入、驶出四个区域。检查闸杆、排队、逆行和超高拦截。96 种车位姿态覆盖两种方向、四种车及全部新车位。对实际渲染的固定表面做车体与步行包络相交检查，排队车另外计距。
- 地下场步行往返商场检查了 1,208 个位置，上下各 20 级台阶。站在店面前保存重开，再走回原车。浏览器 `tests/sg-garages.spec.ts` 在 PGB-02 下车，切到坂田，再用新标签进入新加坡，核对楼层、找车、解锁后空位及 W57-02 入口。

## 2.10.0 裕廊西 659 座 JM16

按 K 选择「裕廊西 659 · JM16 一层」和车位，点「从入口驶入」。从 63 街一侧按绿色 IN 入场，左转找 01–03，停稳按 F 步行。沿步道可到西侧和南侧门，再走回原车位。出场走两端红色 OUT，不能借行人门开车。真实地址是 659 Jurong West Street 65，地址和车道朝向分开保留。

| 对照内容 | 记录 |
| --- | --- |
| 建筑和车道 | © OpenStreetMap contributors，ODbL 1.0，2026-12-16。[建筑 97801932](https://www.openstreetmap.org/way/97801932)、[入口 1571989983](https://www.openstreetmap.org/way/1571989983)、[出口 1571989982](https://www.openstreetmap.org/way/1571989982) 和 [1571989984](https://www.openstreetmap.org/way/1571989984)。车道端点用于确定洞口，不能据此推断内部连通。 |
| 停车场 | [HDB Carpark Information](https://data.gov.sg/datasets/d_23f946fa557947f93a8043bbef41dd09/view)，2026-12-27 查 JM16，659 座，多层、电子停车、全天可短时停车、提供夜间停车、限高 2.15 米。升降限高杆、实时车位及收费未模拟。 |
| 层数 | [HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) 的 1999 年、最高 5 层用于沿街楼体。停车记录的 12 个停车平台是另一字段，两者不能换算。两份建屋局数据采用 [Singapore Open Data Licence](https://data.gov.sg/open-data-licence)。 |
| 游戏模拟 | 保留建筑 1670 的四角和 16.2 米总高。首层连通道、车位、撞墙判定区、内部标识、步道、3.24 米顶板及饰面为模拟。平台具体布局未实测，只开放一层练习。 |

在游戏目录运行 `node check-sg-jm16.mjs`。从入口起步，三辆私家车和出租车各试三个位、两个出口，24 趟共 72,355 步车辆运动。停车、保存和读档后，步行往返两道门共 16,824 步。复测反向冲闸、巴士限高、汽车借行人门、跟车镜头及四角碰墙。另用 `node check-parking-guide.mjs` 复核旧 17 场 204 个姿态的原摘要。网页操作见 [sg-garages.spec.ts](../tests/sg-garages.spec.ts)，390 × 844 为桌面浏览器视口。
