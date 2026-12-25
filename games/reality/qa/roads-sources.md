# 新加坡通行、标线与路牌资料

复核日期为 2026 年 12 月 26 日，新加坡时间。游戏基线为 Reality 2.8.0。下列记录区分地图要素、游戏放样和实景证据。游戏路线不作现实导航用途。模型使用本游戏东经 103.82°、北纬 1.35° 的米制坐标，X 指东，Z 指南。日期为本地墙上时钟，以 UTC 读写。任何抓取响应、签名链接及密钥均留在仓库外。

## 来源、快照与许可

- [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright) 的 [Geofabrik Malaysia / Singapore / Brunei 提取](https://download.geofabrik.de/asia/malaysia-singapore-brunei.html) 快照是 2026-12-16 21:21:18 UTC。原始 PBF 摘要为 `f962d4b1aad0d9f0ac60adf3c36a25bbfffe0b67c4dd7f382e4644b4a77c50bb`。快照下载有保留期。路网属性、节点、通行与转向表沿用 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/)。转向关系中保留可追溯 OSM 编号。
- [URA 2019 分区](https://data.gov.sg/datasets/d_8594ae9ff96d0c708bc2af633048edfb/view) 用于筛出境内步道候选，沿海留 0.0008° 余量。不以此推定过境通行权。
- [LTA 驾驶规则](https://onemotoring.lta.gov.sg/content/onemotoring/home/driving/road_safety_and_vehicle_rules/driving-rules.html)用于核对公交专用道生效时窗。周一至周五部分时段为 07:30 至 09:30 及 17:00 至 20:00，全日型为周一至周六 07:30 至 23:00，公共假期不生效。全天公交专用车道单列。采用游戏本地日历的已公布假日。没有 OSM 时段标记的公交车道采取保守避让规则。
- 新加坡政府开放数据按 [Singapore Open Data Licence](https://data.gov.sg/open-data-licence) 使用。以下键名是本地工作文件名。各层原始日期不同，随政府更新会变化。图层中 FMEL_UPD_D 为要素更新字段，不当成现场拍摄时间。

| 文件名 | 机构、图层 | SHA-256 |
| --- | --- | --- |
| zones.geojson | [URA 分区](https://data.gov.sg/datasets/d_8594ae9ff96d0c708bc2af633048edfb/view) | `4040715691c430045f2e300872a8ffbdb9cf73b07c5fcc8e354adf5f7aa45112` |
| NationalMapLine.geojson | [SLA 国家地图线，10 月](https://data.gov.sg/datasets/d_10480c0b59e65663dfae1028ff4aa8bb/view) | `f9f235c69f6b11d66482d1e8e10fe39a7472a3e181132dc4b86b54b81e4b8eed` |
| NationalDec.geojson | [SLA 国家地图线，12 月](https://data.gov.sg/datasets/d_10480c0b59e65663dfae1028ff4aa8bb/view) | `6191e00f362589e4c115d0573eca5f48e2dcf098a36d401aa8565b9461c40b86` |
| LaneMarkings.geojson | [LTA 道路标线](https://data.gov.sg/datasets/d_fa71cc0c433275f4d2b0133358cc4fbf/view) | `fc8d674d9b5f612365075235e018d48f237608a4d72f69f3f344f40a18a55010` |
| WordMarkings.geojson | [LTA 路面文字](https://data.gov.sg/datasets/d_dfd0b6e8d5e82643d8278690e576a523/view) | `72aa8b2e10bffcdee33df3f635ba9084d59a4c18daeb8268acb1a6dafdb33cbb` |
| Arrow.geojson | [LTA 路面箭头](https://data.gov.sg/datasets/d_2771fb949ceea676dd3eecade3830c5b/view) | `b3564bf9da643f90f3cac6bd62afe41832f5208d7e00ca08692d831fcce675b2` |
| Signs.geojson | [LTA 交通标志](https://data.gov.sg/datasets/d_bbf0132c7290d6838f82003972d933d5/view) | `fca835ab6600f33b6b5bed5ae8a6bee05bd9a80421a732a9577c48749ae6456c` |
| Taxi.geojson | [LTA 出租站](https://data.gov.sg/datasets/d_fa1896e73ded89dd513788d501d45033/view) | `6e6fb45110038cfffa30e4dd2929aca869b18280d9ca2ee5c9e287d9e235488a` |

## 重新提取

在 games/reality 执行，`$work` 为该工作树专用的外部数据目录，保存上列输入和 sg-261216.osm.pbf。提取使用 Python、osmium、shapely。运行游戏无需它们。命令只向指定工作目录输出。先对比产物和编号，再独立进行回归。

```sh
python3 extract-movements.py "$work/sg-261216.osm.pbf" "$work/movements.json.gz"
python3 -B qa/roads-extract.py "$work"
python3 -B qa/roads-rules.py "$work"
cmp "$work/sg-rule-data.js" dist/sg-rule-data.js
cmp "$work/roads-relations.json.gz" qa/roads-relations.json.gz
node check-junctions.mjs
node check-road-directions.mjs
node check-cargo.mjs
node check-sg-landing.mjs
```

[运行时规则表](../dist/sg-rule-data.js) 558,486 字节，按道路例外、门禁、日历、节点转向、跨多条路的转向分类。权限位 1、2、4、8 分别表示一般小客车、出租车、巴士与步行。转向位 16 表示只准指定出口。限高、限宽为厘米，限重为千克。有效时段以起始日为准，跨午夜延续。门禁资料不精确的两项只允许有证据的通行，保留原描述。

[转向关系记录](roads-relations.json.gz) 217,504 字节，含 479 条公交补充道的来源及 89,824 个转向关系编号。无直接回头的 74,560 个关系由禁止原边原地掉头处理，5,727 个关系指定共同节点，8,268 个关系经过一条或多条中间道。一个关系可出现多组成员，类别不可直接求和。外部、残缺、共点不明、成员顺序不连通等原始条目另列，未据此补画或放开道路。对相同投影位置但节点编号不同的情况继续使用 M032 的别名。

[路由](../dist/sg-directions.js) 把当前有向路段和仍会影响下一步的转向历史一并记录，防止从同一条中间道误作非法掉头。未找到同层合法接点时返回空。按选道和车道宽度输出的坐标为游戏推算。出租车只抽取同层、左侧车门能开到可步行路边的落客点。人工驾驶保留油门、制动和转向控制。地图选点、已经保存的路线和运营线路的固定轨迹与路线建议单独复核。

## 步行路径

[步行图](../dist/sg/walk.bin) 1,904,586 字节，源于上述 OSM 快照，按 ODbL 1.0 提供。每条记录含原始 way ID、步道类型、分米坐标增量、厘米标高、重合点别名和可选时段。另有门禁和时段两表。普通、有盖、过街、桥面、楼梯分别使用类型 0–4。与机动车图分开，步行导航只采用显式人行连接，不能沿机动车道中心抄近路。指引使用游戏内的天桥和梯段标高估算。重合位置的不同节点沿用各自编号，同节点仍要检查标高差。

在 84,189 条增补候选和原图的 383 条步行街中，先排除 3,149 条尚无对应标高、2,195 条通行受限、342 条室内和 340 条地下路径。其余按街段取样。一般路径间隔不超过 47 cm，天桥和楼梯不超过 13 cm。遇墙体、水面、车站实体、围栏和零长度时，在原节点处分段，不拉直越过。14,783,249 个采样位置中有 1,703 个与游戏地面判断交叉比对。[排除记录](roads-walk.json.gz)保留原编号、区段序号和原因。开放的 374,835 段来自 74,620 个原始编号，总长约 6,336 km。以上长度按水平投影计，未将地图标记到步道的距离算作实际走通。

```sh
python3 -B qa/roads-walk.py "$work"
node qa/roads-walk.mjs "$work"
cmp "$work/walk.bin" dist/sg/walk.bin
cmp "$work/roads-walk.json.gz" qa/roads-walk.json.gz
node check-road-walk.mjs
node check-spans.mjs
```

检查涵盖直落布兰雅路天桥双向上下楼、先驱地铁两侧、李伟南图书馆站至 The Arc、乌节路至莱佛士坊和三个限时点的开闭分钟。步道图只为有依据的路径提供建议，未核实的步道端头不表示现实禁止通行。跨建筑、未匹配的地层或没有合法出入口时，地图需明确给出指引终点或无法规划的提示。
