# SG 公交进站轨迹和站间回放

资料截点为新加坡时间 2026 年 12 月 26 日。运营方和陆交局给站序，包内 © OpenStreetMap contributors 的道路中心线用来重建方向和路口。道路索引对应本版 roads.bin。车道横向位置、转弯半径、坡度和拓宽是模拟量。数据修订可在新加坡地图的说明里下载，沿用 ODbL 1.0。

## 实际故障与处置

- [SMRT 925 改道图](https://www.smrt.com.sg/getmedia/775e6ac6-cc2d-4781-ad22-4014e9c14ee3/amendment-of-service-925-to-ply-kranji-loop_poster.pdf)自 2023 年 11 月 27 日生效。[SMRT 925A](https://journey.smrt.com.sg/journey/bus_search/bus/925A/)和 [LTA 站序](https://www.lta.gov.sg/map/busService/bus_route_xml/925A.xml)在 49111、49189 之间列有 49259。旧匹配在 Opp TimMac @ Kranji 折回，回程在 49251 也有这个问题。两条服务共用顺行入环段，沿 49795、92257、110040、64824、110209、657、128557、141780、64940 所在的 Kranji Loop 东段绕行后靠站。回程保留 TimMac 对面不同的站位。新 925A 全段约 9.095 公里、18 次停靠。旧样本约 8.82 公里，2.8 版集成前复现约 8.76 公里，偏差主要来自遗漏的东段，不调距离比例去追旧数。
- [123 站序](https://www.lta.gov.sg/map/busService/bus_route_xml/123.xml)的 14389 至 14381 接入 Bukit Purmei Avenue 尽头的顺时针环岛 5640。原来在 Blk 109 前方横跨中线。123、123M、131 共享该站间段，两个方向之后分别离开。环岛外缘按车轮扫过的宽度做渐变，保留外侧行人空间。
- [647 站序](https://www.lta.gov.sg/map/busService/bus_route_xml/647.xml)的 German Ctr 28229 与同站出发的下游走同一边道。修复原路径在 40716 与 93498 两条单向车道之间横切约 8 米的问题。另校正 Suntec、Outram Park、Bayfront Ave、Woodlands Avenue 3 等处相邻站间文件的首末切线。护栏按桥面保留，车辆过收窄段时提前收向内侧。
- 存档记录路径版本和下一站。旧乘客按当前站间重新定位，手动驾驶保留车坐标和朝向。站牌、原始线路和原始站间文件继续用于对照。

## 复测边界

从游戏目录运行 `node check-sg-stop-approach.mjs`。15 个困难路段按 0.45 米步距采样车身、轮胎和后视镜。集成时共 6,948 个姿态，车身中心在铺装范围内，最小余量 0.29 米，最小转向半径 8.45 米。294,180 次三角形精测没有接触，15 处停车时车身中心相对目标位置最大偏移 0.151 米。这里统计的是偏离路径程度，站牌本身不充当停车点。实测 60 次升级旧存档和 60 次同版续玩。测试不覆盖每条沿线道路。

## 925A 的星期六

[SgWiki 调配表修订 758530](https://sgwiki.com/index.php?title=Trunk_Services_925_-_950&oldid=758530#Short-Trip_925A) 最后一次修订在 12 月 25 日。按 12 月 26 日核对的 LTA 周六 07:01–07:38 窗口，07:01 对应 SMB1471C（MAN A22），07:18 对应 SMB176L（Mercedes-Benz Citaro），07:38 对应 SMB1315X（MAN A22）。各车车型的交叉来源、登录页版本及摘要保存在 `qa/sg-duties.json.gz` 的 types 和 pages。普通工作日为 07:00、07:19、07:33，星期日和公假停驶。当天的三班全程各 18 站，游戏时钟约 35 分钟，实车换车、未来有效期和未公开的调度未作保证。游戏车牌为模拟标识。
