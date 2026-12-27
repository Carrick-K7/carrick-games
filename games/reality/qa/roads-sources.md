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
| Kerb.geojson | [LTA 路缘](https://data.gov.sg/datasets/d_45d62178079823aea49a2a7d3d7803c7/view) | `7f096660846d95ab6ed78867372991c98062feb872bb728da52ca3fa6b1b14c0` |
| SchoolZone.geojson | [LTA 学校区域](https://data.gov.sg/datasets/d_abf023b38d9bc451484e3d67b562bc5c/view) | `31bf894d182222b36d1a43a99e1f9051bbba5ca1f79d6b5561bee0758305d057` |
| RoadName.geojson | [URA 总体规划路名，2019](https://data.gov.sg/datasets/d_93f8f9b3a463fc491b25d9a49f1dc654/view) | `5e9b7e7084caab35a5198dcbcc4b82f1e56e2722029b17dcf6f907b52d512fcd` |
| HDB.csv | [HDB 停车场](https://data.gov.sg/datasets/d_23f946fa557947f93a8043bbef41dd09/view) | `bf97adce032ed616a14b6c5d1e9b1672e18c93963fdeed730fd1e5846a7a165a` |

## 重新提取

在 games/reality 执行，`$work` 为该工作树专用的外部数据目录，保存上列输入和 sg-261216.osm.pbf。提取使用 Python、osmium、shapely、NumPy、SciPy、ijson。运行游戏无需它们。命令只向指定工作目录输出。先对比产物和编号，再独立进行回归。

```sh
python3 extract-movements.py "$work/sg-261216.osm.pbf" "$work/movements.json.gz"
python3 -B qa/roads-extract.py "$work"
python3 -B qa/roads-access.py "$work"
node qa/roads-access.mjs "$work"
python3 -B qa/roads-rules.py "$work"
cmp "$work/sg-access-data.js" dist/sg-access-data.js
cmp "$work/roads-open.json.gz" qa/roads-open.json.gz
cmp "$work/sg-rule-data.js" dist/sg-rule-data.js
cmp "$work/roads-relations.json.gz" qa/roads-relations.json.gz
node check-junctions.mjs
node check-road-access.mjs
node check-road-directions.mjs
node check-cargo.mjs
node check-sg-landing.mjs
```

[运行时规则表](../dist/sg-rule-data.js) 590,980 字节，按道路例外、门禁、日历、节点转向、跨多条路的转向分类。权限位 1、2、4、8 分别表示一般小客车、出租车、巴士与步行。转向位 16 表示只准指定出口。限高、限宽为厘米，限重为千克。有效时段以起始日为准，跨午夜延续。门禁资料不精确的两项只允许有证据的通行，保留原描述。

[转向关系记录](roads-relations.json.gz) 275,177 字节，含 479 条公交补充道的来源、原有 89,824 个转向关系编号与新增 11,998 个关系编号。86,404 个普通禁掉头关系和 18 个双向道路被拆分后起止成员相同的关系由禁止原边原地掉头处理，5,908 个关系指定共同节点，8,787 个关系经过一条或多条中间道。例如 [南洋通道关系 8932097](https://www.openstreetmap.org/relation/8932097) 的两段均兼任起止成员，禁止掉头但可沿街双向直行。一个关系可出现多组成员，类别不可直接求和。外部、残缺、共点不明、成员顺序不连通等原始条目另列，未据此补画或放开道路。对相同投影位置但节点编号不同的情况继续使用 M032 的别名。

[路由](../dist/sg-directions.js) 把当前有向路段和仍会影响下一步的转向历史一并记录，防止从同一条中间道误作非法掉头。未找到同层合法接点时返回空。按选道和车道宽度输出的坐标为游戏推算。出租车只抽取同层、左侧车门能开到可步行路边的落客点。人工驾驶保留油门、制动和转向控制。地图选点、已经保存的路线和运营线路的固定轨迹与路线建议单独复核。

## 对外开放的停车与接驳道

[补充表](../dist/sg-access-data.js) 1,214,511 字节，采用 ODbL 1.0。原始 143,584 条道路与 479 条公交补充道编号不变，追加 17,870 条，共 161,933 条。追加里程按游戏坐标量得 761,809 米。其中 17,813 条为停车场或仅目的地通行类，按同一 OSM 节点连到所属场地和原有入口，普通跨区导航不得借道。其余 57 条包括巴士或公共服务车辆可走的接驳道。Buona Vista 的 [541952747](https://www.openstreetmap.org/way/541952747) 只允许巴士沿单行方向从 528932965 驶向 74859235。以原始标签为准，车场内专用巴士道单独保留。

[筛选与节点证据](roads-open.json.gz) 304,898 字节，按编号列出全部 30,417 个候选去向、追加道逐顶点 OSM 编号差分、通行方式及原有公交补充道节点。施工、规划、应急专用、禁入、非机动车、其他楼层、重复边、无开放接点、碰撞和无有效长度的记录不引入路线。原有地面开口保留，新增停车道不会在建筑上另开通道。检查时按 0.23 米纵向间距和多条横向轨迹检查现有地图实体、水面、站台、门禁和车身越过折点的净空，共 47,197,627 个位置。最终代码再用不同步距和实际车宽复核。这里的检查只说明当前地图几何可通行，未当成实地测量。

路宽优先采用标注值。没有宽度的停车通道初估取 [LTA 停车设施设计规范 2.1.2](https://www.lta.gov.sg/content/dam/ltagov/industry_innovations/industry_matters/development_construction_resources/vehicle_parking/pdf/cop_on_vehicle_parking_provision_in_development_proposals_2019_edition.pdf#page=19) 给出的较窄设计值，单向 3.6 米、双向 6 米，另按已知车道数保留每道至少 3 米。实际宽度、停车角度和是否存在未映射的门禁仍需逐地复核。关闭时间以道路本身的标记为准，包括跨夜的 22:30 至 05:00，以及 2026 年 9 月 25 日分开的两个半小时时段。

## 复核停车通道路缘

[补充通道生成器](roads-access.mjs)保留原始节点和初估宽度。对没有宽度标签的地面服务道沿两侧每 6.5 厘米检查现有首层、水面和额外 1.8 厘米余量。按 1 分米收窄整幅，收窄处再按 1.3 厘米复核，共检查 26,281,040 次。`usableWidths` 记录 255 个游戏有效路宽，以 OSM 编号索引。只调整未实测的停车通道，建筑和通行权限保持原状。通道宽度按整条最窄处估算。转弯处车身前后悬可超出轮胎轨迹，分别检查轮胎和实体净空。

- [149395](https://www.openstreetmap.org/way/526590546) 和 [161590](https://www.openstreetmap.org/way/1263000253) 的最后一个点均无其他车道相接。分米化的末端落在墙角，分别沿末段收回约 14 和 22 厘米。`endCaps` 记录游戏坐标，保留原图编号及差分坐标。游戏小客车当前 145,266 条，8,118,384.715 米，较前次核算减少 0.364 米。通行方向不变。道路清单仅这两段的长度和无名道路合计长度有变化。
- [免下车通道 146270](https://www.openstreetmap.org/way/367288306) 在图上标为单行沥青路，无宽度标签。原估 3.2 米的边缘穿入墙体。车道取 2.5 米，保持从 10378 进入、从 78622 顺向或 33005 反向驶出的到访路线。巴士和借道穿行均不开放。对三个可选车型以每秒 60 帧低速连续操舵，沿 87.74 米路段行驶至末端 8 厘米以内。按拟合路幅测得 E 200、911 Carrera、Jazz 轮胎最小余量分别为 7.2、11.2、21.7 厘米。车身外廓没有接触墙壁或水面。这里的几何余量不能作为实地通行依据。
- [路宽复测](../check-road-widths.mjs)另用 7.3 厘米间距检查两端、路缘、车道中心和车辆横截面，共 1,923,804 点。171 处双向会车按车道中线并行时最小车身间隙 30 厘米，含 [824731193](https://www.openstreetmap.org/way/824731193) 巴士道的 2.55 米车宽。未把并行间隙用作转弯时的最小间隙。

```sh
node check-road-widths.mjs
node check-road-access.mjs
node check-road-identity.mjs
node check-road-inventory.mjs
node check-sg-driving.mjs
```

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

## 路线按钮与分层接驳

地图选点后可选驾车路线、步行路线或原有的前往。路线不会接管方向盘、制动、挡位或移动角色。车辆必须按当前车型、朝向、地层、时段与禁转条件连接到左侧有净空的位置，再从该位置寻找步道。无法确认建筑内入口时，在卡片上保留实际步道终点至选点的距离。经过已关闭的门或专用道时提示重算。营运线路及出租车载客任务优先，游客不能用路线按钮进入货运限制区。

- [樟宜机场乘客上下车说明](https://www.changiairport.com/en/at-changi/facilities-and-services-directory/designated-pick-up-points.html)和[前往星耀樟宜](https://nowboarding.changiairport.com/content/jca/en/getting-to-jewel.html)区分出发层、到达层和旅客换层。机场地标是地面道路上方的远景机位，不能开到机位。路线在 OSM 781670669（游戏 120991，T1 Departure Crescent）出发层左侧下客，增加平层候车条带，栏杆移至条带外侧。候车位置与走动范围按游戏几何估算。步道在 T1 出发层结束，另显示至原远景选点约 442 m 的平面距离。未把这个位置说成星耀樟宜室内入口或指定接客处。
- [名胜世界官方交通说明](https://www.rwsentosa.com/en/about/getting-here)区分 B1 上下客、巴士换乘和停车场。选点路线由公共道路 OSM 1304782032（游戏 136495）到 B1，接已有 Forum 路口和大厅斑马线，步行到平台后侧。没有借用邻近的巴士专用车道。B1 高度、门洞、路缘和行人线是游戏空间估算，未实测。巴士厅地面和地上通路保留各自高度。
- 圣淘沙的巴拉湾海滩按车型限制查找入口。OSM 545091899 标有私家车受限、公共服务车辆通行，另查 Beach View 环道 OSM 116818217 等落客候选。游戏中出现的箭头、标高和上下客净空是游戏导航依据。
- [路线复测](../check-road-navigation.mjs)从滨海湾出发，前往樟宜 T1、名胜世界 B1、巴拉湾、榜鹅、南大和莱佛士坊。检查 76,409 m 驾车路径、1,099 m 下客后步道、5,881 个导航提示采样、移动或反向车身不能下客、限时步道关闭和 27211 至 The Arc 步行。驾驶路径在游戏控制器外逐段采样，不能替代按键全程操驾的里程碑。
- [浏览器操作](../tests/road-guidance.spec.ts)使用 1050 × 680 桌面视口和 390 × 844 窄屏视口。逐项覆盖路线预览、上车提示、重算、结束导航、旧前往按钮、校园步行路线、按键和触屏尺寸下的按钮边界。浏览器窄屏只验证布局。

```sh
node check-road-navigation.mjs
node check-hub-arrows.mjs
node check-singapore.mjs
# 以下命令在仓库根目录执行
npm run build -- reality
CG_APPS=reality CG_PREVIEW_PORT=5322 flock /tmp/carrick-reality-swarm-browser.lock node tests/with-browser-lock.mjs node node_modules/@playwright/test/cli.js test --workers=1 games/reality/tests/road-guidance.spec.ts
```

## 实际车流与转向

用 [OSM 车道标记](https://wiki.openstreetmap.org/wiki/Key:turn) 配合同一个节点的实际驶出方向区分岔口。预告箭头在拓宽段重复时保留后续车道，分隔式路口在远端计算转弯。错过并线距离的车辆改走同车道允许的分支。车辆遇到接下来 165 米范围内的专用道、门禁或禁转时，先检查分岔是否还有可走的路线。未来时段变更会再次检查已规划的部分，已进入当前车道的车辆可以驶离。弯道半径、并线时间和驾驶倾向为游戏模拟。

```sh
node check-road-flow.mjs
node check-sg-signals.mjs
node check-sg-services.mjs
node check-sg-clearance.mjs
node check-179.mjs
```

另以 [Jurong West Street 65 与 63 相交处](../check-road-crossing.mjs) 静止巴士和低速横穿车辆复测，保留高速、移动巴士和在用的信号预判。上述复核包括 Jurong West Street 63 的转向袋、Pioneer Road North 双向和 PIE 分流、Nanyang Drive 环岛与 Clementi Road 的高峰公交车道。实车检查覆盖转弯控制、按时段变更的车道、道路上的连续位置、已生成的弧线中心和 179 车身与附近车辆的间隙。全岛路口、实体边界及各车型转弯余量另行登记。

## 同路异名与货运区边界

[覆盖检查](../check-road-identity.mjs)保留全部 161,933 个数据编号。下表四个重复图形停止单独绘制和引导。仅在 OSM 节点、几何和游戏层面完全相同处合并重复通行记录。相交、相邻、反向单行道、部分共用端点及重叠高架仍各自判断。

| 重复记录、OSM 编号 | 采用记录、OSM 编号 | 核对结果 |
| --- | --- | --- |
| 135163、1230053952 | 43769、541205097 | 两端 5233856982 和 5233856983 相反。Jalan Semchek 一侧标记建筑通道且私有，不能用 Ladang Avenue 1 这一名字绕过。 |
| 142693、1564357827 | 142694、1564357829 | 同一对节点 14242122310 和 14242122315，双向、反序、仅 7.9 米。前者标记 layer -1，游戏内两条均无独立坡道，采用地面通行，实际地下层仍未核实。 |
| 143527、1589526168 | 143525、1589526166 | 14451903492 至 14451903493 的同向同名属性车道。 |
| 143375、1582342334 | 137828、1376076512 | Ophir Road 最后 11 段，同向匝道和桥面完全重叠。保留较长记录并将 143372 经 143373 进入此匝道的禁转约束转交。 |

OSM 713194251 的 Airline Road 入口段标记一般机动车可通行。现有游戏货运区边界穿过其左、右偏置车道中的一条，单向前方没有访客出口。OSM 1385061732 为边界内支道。前者按游戏限制仅允许获准公交，后者不参与公共引导。访客仍到 95131 或 95139 上下车。这里使用游戏通行边界，未据此声明现实警区范围。按每 0.2 米中心线和逐车道复核，全网涉及限制区的 90 个编号中 67 个允许公交，23 个不引导。一般小车和出租车均不能在此落点。

在首次对照（a5cbc109，2026 年 12 月 21 日 12:00 游戏本地时间）中，含有资格到访的场地入口，一般小客车可选 145,266 条道路，共 8,118,385.078 米。按源节点为 388,421 段、575,500 个方向。游戏再对长段、高架和地下坡道细分。实际车型逐段覆盖使用后者，按当前高程查得 449,281 段、649,164 个方向。上述总数只列道路级权限，门禁、具体车道和禁转仍需按相邻路段逐次验证。

```sh
node check-road-identity.mjs
node check-junctions.mjs
node check-decks.mjs
node check-cargo.mjs
```

## 按街道与行驶方向复核

[现行道路清单](roads-inventory.json.gz) 3,834,120 字节。2026 年 12 月 26 日以独立的 SLA 国家底图、URA 街名碎片和 LTA 箭头及文字方向复查 161,933 个当前数据编号。SLA 只提供高速、匝道和主要道路，不能用它判断停车道是否缺失。逐条保留 OSM 编号、原始两端和未能对照的结果。登记规则如下。

- `rows` 按游戏 ID 顺序列 OSM ID、游戏街名索引、单行位、起点和终点 OSM ID、水平长度分米、SLA 对照线数量、URA 文字片段数、正反向 LTA 标记数。按 `names` 街名索引汇总。4,707 个非空名称，84,920 条无名。道路级名义方向共 246,713 个，含尚未逐方式核准的记录，与逐路段可行方向分开。
- `missing` 逐条登记没有纳入车道的 12,547 个附加 OSM 候选。字段为 OSM ID、名称、highway、oneway、两端 OSM 节点、两端分米位置和原因。施工、计划、权限、专用、等级、室内、重复、未连到开放网络及碰撞等区别保留。`duplicates` 列完全重合的 3 对、共边 17 段和端点接近的 17 对。不能因两条路接近就合并。
- `sla.rows` 按 OBJECTID 列街名、道路类别、水平长度分米、样本数、命中数、同名数、两端比较和行进顺序。两端比较依次是游戏道路 ID、中心偏差分米、超出路宽的偏差分米、轴夹角度数、绘制顺逆、同名位。沿线用 ±(道路 ID + 1) 区分底图绘制方向与道路形状的顺逆，不据此决定交通方向。
- SLA 两期道路图形与名称、INC_CRC 的 9,195 条记录未变。按不超过 8 米的步长，含两端核对。超出游戏道路宽度 7 米或轴角超过 44° 列入残差。`sla.gaps` 为 OBJECTID、起始里程、残差段长度、首末坐标、最大超宽、最大角度，距离和坐标均为分米。8,790 条全部落在范围内，337 条部分、68 条全部超出。共 460 处约 22,467 米，保留原始阈值不作二次覆盖。
- `sla.reviews` 同序保留处置线索、中心距离中值、峰值、游戏候选和附近未采用的 OSM ID。294 处同街名有偏差、54 处同街名但中位偏移至少 20 米、98 处位于其他主路走向附近、2 处短接缝、1 处 Clementi Road 与 Ulu Pandan Road 分隔式路口。2 段同名施工、5 段与规划道邻近、4 段为旧榜鹅路步行化。附近施工也可能仅为平行项目，不据此封闭现行路线。
- `ura` 对照 URA 12,232 个文字片段，10,163 条道路至少一个相邻片段匹配。未把片段拼成官方全名。`lta` 分别列 107,952 枚箭头和 27,498 个路面文字的 OBJECTID_1、±(道路 ID + 1)。0 表示无近邻且方向吻合的记录。34,073 条路有正向记录，8,212 条双向路有反向记录。另 1,296 条单行记录在最近轴线上出现方向分歧，`opposition` 保存全部 2,251 条疑点的位置、方向、原匹配与候选。805 个另有相近的同向候选，1,446 个在此范围没有。真实逆行、旧标线、辅路偏移、立交分层需在车道复核时区分，本清单未用箭头自动翻转道路。

[JTC 旧榜鹅路永久封路通知](https://onemotoring.lta.gov.sg/content/dam/onemotoring/Driving/Road_Closures/17Aug18/MD7601_JTCCMD_Puggol_Road_Closure_Notic.pdf#page=1)与 [NParks 步道首段开放说明](https://www.nparks.gov.sg/news/news-detail/nparks-opens-first-stretch-of-punggol-heritage-trail-with-features-of-old-punggol-road-retained)解释 SLA 71958、66810、71577 和 70008 的残差。车辆改走 New Punggol Road，游戏 142430 只供人行。核对首段开放并不表示已确认剩余步道全部开放。

[LTA 白沙与樟宜道路调整](https://www.lta.gov.sg/content/ltagov/en/newsroom/2022/10/news-releases/road_closures_and_bus_route_changes.html)和 [OneMotoring 长期施工和改道清单](https://onemotoring.lta.gov.sg/content/onemotoring/home/driving/traffic_information/traffic_updates_and_road_closures.html)核对 Pasir Ris Drive 1、Loyang Avenue、Airline Road 访客换证点。抽取封段两侧道路的中点，Pasir Ris 两方向分别绕行约 1,119、1,113 米，Loyang 两方向分别约 2,013、2,106 米。Loyang 旧线中 131432 等为公交专用，单独验证公交可行。距离由游戏路由求得，未当作官方标牌里程。施工期改变时要重取源资料。

```sh
python3 -B qa/roads-inventory.py "$work"
cmp "$work/roads-inventory.json.gz" qa/roads-inventory.json.gz
node check-road-inventory.mjs
node check-road-identity.mjs
```

## 高速分流与通行约束

[分岔检查](../check-road-forks.mjs)复现 36 个有合法来向的高速分支。车道 0 为行驶方向最左侧。先按同一节点的全部方向匹配。两股平行分流都画直行时依来向、分流次序和车道数分配。路段内部提前打开的侧道仅允许邻近一侧车道进入。分流前后车道分配是游戏估算。正确车道 111 次可通，错误车道 81 次不能在最后 3 米切入。宏茂桥 3 道的 [37521822](https://www.openstreetmap.org/way/37521822) 经多条车道右转，分隔式路口的第二段 [37521823](https://www.openstreetmap.org/way/37521823) 保留 [9727519](https://www.openstreetmap.org/relation/9727519) 和 [8800369](https://www.openstreetmap.org/relation/8800369) 的禁转。

- [榜鹅跨线桥 500371481](https://www.openstreetmap.org/way/500371481)，游戏 32911。反向唯一可能的入口为从榜鹅路 11563 右转约 92°。三条来向车道均标直行，LTA 交通标志 6871367（1001，禁止右转，朝向 33.1°）与 2846121、2846128、2845062 三枚直行箭头方向相符。取消机动车反向许可，步行条件不变。两条车道按原有的直行兼右转、右转示意。
- [杨厝港路连接段 1503817534](https://www.openstreetmap.org/way/1503817534)，游戏 141036。反向唯一机动车出口为 234881032，[20590159](https://www.openstreetmap.org/relation/20590159) 禁止此处右转。同样保留源标记，游戏不能把无出口的反方向作为导航起点。
- [KJE 至蔡厝港通道](../check-road-choa.mjs)出口 9027 与主路 16950 前 11 米共面。连续检查左侧分出和其余三条直行道，沿每条引导线每 15 厘米比较实际驾车面。当前参数在整个分流处低于 15.4 厘米的逐步高度差。

按上述同一日期重新统计，计 145,266 条、8,118,384.715 米、388,421 个源段。两处反向许可变更后有 575,498 个源方向。按道路工作树当前坡道（含勿洛、武吉巴督、蔡厝港）为 449,672 个渲染段、649,783 个方向。扣除当前时段无通行车道的 12 个源方向，[有向通路复核](../check-road-components.mjs)有 575,486 个方向、584,210 个含禁转历史的状态、673,238 条相邻合法转向。324,408 个方向在公共主连通区内，448,488 个可从主区驶入、451,665 个可驶回。后两者均含主区本身。停车道不能用作通过场地的捷径。未接通的真实尽头与权限边界另列。

```sh
node check-road-forks.mjs
node check-road-approaches.mjs
node check-road-choa.mjs
node check-road-identity.mjs
node check-road-components.mjs
node check-road-directions.mjs
node check-road-flow.mjs
node check-road-navigation.mjs
node check-decks.mjs
```

## 左分流与再入路口

[服务道分流](../check-road-approaches.mjs)核对 Woodlands Link 反向 105274、Bulim Street 反向 142640 和 Greenwich Drive 正向 49776。三处都在下一组停止线前已有左转支路，OSM 直行或右转标记提前出现在分流前。LTA Arrow 2828076、2837821、2899494 与 2899488 作为参考。左侧车道增加左分支，其余车道保留原箭头。公交专用 Gateway Avenue 正向 139315 后，两条分开的闸机通道 17689 与 139317 在下一个节点汇合，分别按车种校验。

小客车、出租车和巴士共 9 次正确选道，6 次错误选道。兀兰支路上游 28929 受私人通行限制，另有 [8860406](https://www.openstreetmap.org/relation/8860406) 限制。从错误车道起步，不借用这条私人路，约 801 米后在兀兰 9 道回到目标方向。Greenwich Drive 可继续沿 14994 绕行约 1,075 米，再以合适车道进入 44721。首段锁定驾驶人实际车道，后续重返同一进口时重新检查合法转向。裕廊港 [16798466](https://www.openstreetmap.org/relation/16798466) 的禁转保留。

## 追加道路的桥梁、隧道与站场坡道

[桥梁](roads-decks.json.gz)与[隧道](roads-tunnels.json.gz)按完整 161,933 个道路编号生成，含原调查未计入的接驳和停车场道路。保留原有抽查基线。生成器中的 39 个接点落差为纵断面求解前的记录。[求解后复核](../check-road-levels.mjs)另逐点检查 602,697 个非重复车行节点记录，其中 191,661 个与较早的记录同节点，含 23,141 个追加记录，最大落差 0.5 毫米。不同源节点平面相交不能互通。车库 99441、156561、113492、43905 取 15.6% 的游戏坡度上限，最后一段连续跨越地上与地下时按每 3 米以内取样。阿裕尼和樟宜的节点 4687318948、6469136446 复核了共用入口的追加道路高程后才保留。阿裕尼路上的 LTA A1 标线 13298624 不再符合地表条件，从标记表移出。

[扩大交叉回放](../check-road-grades.mjs)含 1,396 处桥梁、667 处隧道。分别测试 6,393 与 4,914 个方向，113,860 与 72,908 帧。桥下低净空 5 处，隧道低净空 135 处，按车型区分。净空和坡道均为游戏推算。另保留原有 1,383 与 650 处检查。随动相机由[视角回放](../check-tunnel-views.mjs)另验。

樟宜三号航站楼 143672 接续 121010 与 11392，按地下 6.45 米保留巴士净空。兀兰站西侧 [175840095](https://www.openstreetmap.org/way/175840095) 两端接入地下 7.2 米，沿两段直线抬至地面回转。站厅西侧两道开口、顶板和坡道使用同一纵断面。现场坡度未实测。8 组巴士连接均复核方向，1,707 个位置检查选层。兀兰另按 12.08 米车身、2.57 米外宽、4.43 米车高和俯仰检查 153,771 次三角面，未碰到墙面或顶板。

```sh
node compile-decks.mjs "$work"
node compile-tunnels.mjs "$work"
cmp "$work/sg-deck-data.js" dist/sg-deck-data.js
cmp "$work/sg-tunnel-data.js" dist/sg-tunnel-data.js
cmp "$work/decks.json.gz" qa/roads-decks.json.gz
cmp "$work/tunnels.json.gz" qa/roads-tunnels.json.gz
node check-road-levels.mjs
node check-road-grades.mjs
node check-tunnel-views.mjs
node check-woodlands.mjs
```

## LTA 路面标记与车道接缝

[路面标记](../dist/sg/markings.bin)为 © OpenStreetMap contributors 路网与上表 LTA Arrow、WordMarkings、LaneMarkings 图层配准后的游戏数据，含新加坡政府开放数据，沿用 ODbL 1.0 和 Singapore Open Data Licence 署名。2026 年 12 月 26 日复核。压缩文件 469,293 字节，SHA-256 为 `8eea33f110a8d33723ddc0aeafb4453e98e3391256a6bd5a63ff54279f9604f8`。[来源表](roads-markings.json.gz)同序记录 OBJECTID_1，线段另有 MultiLineString 子项序号。道路级通行权限不变。公交道左转开口另按下文核对。

- 先按原图层类型和朝向提取 103,986 枚非限时方向箭头、23,909 条可读文字。同向夹角余弦至少 0.952，与车道中心偏差至多 1.27 米且不超过单车道宽的 40.5%。必须整枚位于本条路内。优先保留符合该车道转向的标记。没有车道箭头时按该路末端的可行方向检查。方向矛盾、位置不确定、文字冲突和未核准的公交道不作现实通行依据。7,579 枚不符车道箭头、5,008 枚与当前出口不符，单列于统计中。先驱专门放样与大巴窑短坡回放保留原车道标记。
- 当前共 22,342 条道路有方向箭头或文字，含箭头 43,756 枚、文字 12,611 条。按所处道路里程、方向和车道落位，坡面及接缝按实际路面分片插值。未覆盖处沿用 OSM `turn:lanes` 的推算示意。同排有分流道时，主路缺失的车道箭头沿同一排放置。义顺 1 道游戏路段 12351 的三枚直行与一枚右转均在停止线之前。
- 平面标线完整保留在地表。每 91 厘米以内检查游戏路面，不从地表贴到高架。过街、让行与停止线可按每 26 厘米以内检查的路缘缩短，两端裁切后须保留至少 55% 且不少于 1.5 米。J 类按横向角度、长度与道路关系区分停止线和长路肩。共 20,724 段，含黄格斜线或轮廓 6,944 段、待转区 997 段、停止线 3,798 段、有灯过街点线 3,120 段、之字线 3,502 段、靠站线 480 段，以及让行标线。数量以线段统计，不能换算成完整路口数。斑马线仍按 OSM 的过街类别绘制。
- 仅在现有车道和日期规则吻合时采用 LTA 公交道分段。2,067 个区间区分普通及全日、实线及开口引导线，跨接缝保留断续节距。未有来源处按原标记绘制。车道边界、里程、路宽、遮挡和文字尺寸为游戏推算。实际牌面与路口全覆盖仍需分开核实。
- `markings.bin` 为 gzip 压缩的 JSON 数组，依次为格式 1、道路标记、平面标线、公交道。道路行以游戏 ID 开头，后接里程分米、有符号的车道号加一、符号索引。平面行以 240 米方格索引开头，后接线型、点数、首点分米和后续分米差分。公交行以有符号的道路 ID 加一开头，后接起止里程分米和线型。方向为正顺向、负逆向。符号 1 至 7 用左、直、右位，8 起为[词表](../dist/sg-marking-schema.js)。
- [只读检查](../check-road-markings.mjs)复查 56,367 条文字或箭头的原始编号、通行车道和纹理完整性。其中 4,513 条跨接缝，3,657 条落在带独立高程的路段。另复查 246,684 个平面标线三角形和 2,067 个公交区间。新加坡 CPU 驾驶取景抽查榜鹅路、义顺 1 道、学校地面文字和高架箭头。未做实车或物理 GPU 验证。

```sh
python3 -B qa/roads-markings.py "$work"
node qa/roads-markings.mjs "$work"
cmp "$work/markings.bin" dist/sg/markings.bin
cmp "$work/roads-markings.json.gz" qa/roads-markings.json.gz
cmp "$work/sg-bus-openings.js" dist/sg-bus-openings.js
node check-road-bus-gaps.mjs
node check-road-markings.mjs
node check-hub-arrows.mjs
CAMS='{"yishun":[2932.886,3.6,-7530.78,0.74961,0.19,0,0.84,0.6],"punggol":[9237.352,3.6,-5088.565,0.60082,0.19,0,0.84,0.6]}' WIDTH=960 node render-sg.mjs "$work/marking-images" yishun punggol
```

## 对照旧尽头清单

[端点核对表](roads-ends.json.gz)保留旧版 2,522 项的序号、游戏道路 ID、坐标、原点 OSM 编号和附近源记录。先查同一节点上还有其他道路类别的 544 项，再查其余 1,978 项。取 2026 年 12 月 21 日游戏本地中午为常规时段，另按 2026 年全年的日历、各时段起止及标有特定日期的前后一天生成其余通行组合。共 244 组。读写采用 UTC 表示游戏本地时间。全部来自同一 OSM 快照和 LTA Kerb、Signs 图层。

| 旧分组 | 常规可通 | 仅到访 | 公共服务 | 有追加道路接续 | 其他 |
| --- | ---: | ---: | ---: | ---: | ---: |
| 544 个异类共点 | 267 | 5 | 4 | 28 | 240 |
| 1,978 个其余候选 | 0 | 0 | 3 | 46 | 1,929 |

- 共 353 项可用机动车接续，含 729 组来向与去向。74 个涉及追加道路的节点中，49 个必须经过追加道路，25 个另有原来就可用的方向。1,036 个节点在独立步道网中有可用的同源步道，含 52 个也有机动车接续。步道不改变车行许可。核对以该路口的新来向为起点，跨多段的禁转另由有向图复核。
- 不能接续的 2,169 项中，355 个节点标有回转场或明确不通，268 处有顺向 LTA 3002 标牌，775 处在尽头前后 7.5 米内有平面横向路缘，157 处有步行接续线索，260 处仅有源图端点。185 处受权限限制，125 处有闸口、路桩等，1 处受裕廊港禁转限制。其余为施工或规划 25 处、停车入口 4 处、其他楼层 4 处、停车支路与建筑冲突 4 处及马新边界裁切 6 处。按首要依据归类，各项保留全部来源。横向路缘、标志及图上终止都不能单独证明现实完全封闭，未确认时维持现有端点。
- 相邻投影距离 8 米内有 224 项。160 项在相邻节点相遇，17 项另有同路节点，9 项相邻路线有通行限制，4 项高差超过 34 厘米，34 项没有同源节点。最近的 19 项距离不超过 2.2 米，其中 16 项可核对到相邻节点，2 项高程分离，1 项在私路旁。第三航站楼 11392 的地下连接接到巴士道 143672，不能转上仅相距 1.27 米的地面车道 10449。若地图没有同编号交点，所有这些近邻都不加连接。
- `index` 为旧清单序号，`road` 与 `vertex` 为游戏道路和顶点，`node` 保留 OSM 原编号。`incident` 含 OSM 路号、游戏编号或 −1、原分类、邻接点编号、来源标签。`xy` 与 `kerb` 的里程及位置为分米。`signs` 含 LTA 编号、代码、横距分米、同向夹角余弦乘百及平面位置。`near` 记录另一道路、线段号、间隔厘米与投影位置分米。`nearReview` 的高差为厘米。`turns` 每行先给有符号的来路和去路，均以 ±(道路 ID + 1) 表示。后四列与 `access`、`gate` 相同，依次为中午通过、中午到访、其余组合通过并集、其余组合到访并集，用 1、2、4 表示小客车、出租车、巴士。`walk` 列独立步道的 OSM 编号。`kind` 是首要判据。`totals` 按复核次序汇总。
- [只读复测](../check-road-ends.mjs)从源编号独立推导来向，复核全部节点位置、门禁、步行和可行转向。原始 LTA 图层数量不等于到达节点的数量，表内有横路缘记录 1,913 项，有候选标志记录 481 项。

```sh
python3 -B qa/roads-ends.py "$work"
node qa/roads-ends.mjs "$work"
cmp "$work/roads-final-ends.json.gz" qa/roads-ends.json.gz
node check-road-ends.mjs
```

## 近端分流、远端选道与公交道开口

- [分流记录](../check-road-diverges.mjs)逐项给出 27 处提前分流的方向、相邻去向和车道位。18 处附 LTA 方向箭头编号，其余依据 OSM 进口和下游转向标记、实路连接及相邻支路次序，沿用左侧第一车道。箭头若重复描述下游转向，不能把近处支路当成唯一出口。实线、门禁和禁转规则继续独立生效。另复查 7 组平行分叉，包括荷兰路桥的 1 加 3 车道和桥北路的 2 加 2 车道。
- [远端车道](../check-road-pockets.mjs)选道保留至下游的实际分流点。路段 30105 的右侧两道接往 Clementi Avenue 2。Paterson Road 6 经 5177 的掉头道驶入 5455。9 次按车道到达，21 次选错车道后绕行 759 至 3,468 米，未借用被禁车道或对向车道。
- [实体掉头](../check-road-turnbacks.mjs)逐个检查 29 处 OSM 掉头箭头。小客车、出租车、巴士合计 84 次可行，201 次从错误车道起步不能直接转入，30630、130956、52139 保留巴士限制。沿实体道路行驶，首个反向切线在转入后约 7.66 至 89.40 米。另有 6 处在直行箭头后允许掉头的路口，以上述分流记录的 LTA 3008 标牌、位置、同向夹角和已有支路复核。没有开放当场反向，义顺和杨厝港等处保留原有禁右转。
- [OneMotoring 公交道说明](https://onemotoring.lta.gov.sg/content/onemotoring/home/driving/road_safety_and_vehicle_rules/driving-rules.html)和 LTA LaneMarkings 图例用于区分时段、实线和有左转接续的虚线。旧全日线型 Q1、Q2 分别随 Q、A6 处理。游戏仅采纳相接同方向公交道有至少 6 米相符虚线、距转点不超过 13.5 米、无后续实线阻隔、且非管制时已能由最左车道合法转入的支路。阈值为对齐游戏路网的容差。
- [开口清单](../dist/sg-bus-openings.js)沿用 © OpenStreetMap contributors、ODbL 1.0 及 Singapore Open Data Licence 署名。[来源表](roads-markings.json.gz)中 turns 行依次记录来路、转点坐标数组下标、去路、OBJECTID_1、子项序号。来路与去路都用 ±(道路编号 + 1) 表示。[用例](../check-road-bus-gaps.mjs)复核 98 处、196 次转入。工作日保留公交道，从第一条普通车道跨虚线左转，直行不能占用公交道。桥北路 60259 经 13263550 到哈芝巷 2168，目的道路关闭时仍禁入。游戏 CPU 取景抽查汤申、樟宜 T4、哈芝巷、Paterson Road、荷兰和宏茂桥，未核实整条道路的实地标线。

```sh
node check-road-diverges.mjs
node check-road-turnbacks.mjs
node check-road-pockets.mjs
node check-road-bus-gaps.mjs
```

## 逐方向进出复核

[四模式台账](roads-reach.json.gz)使用 2026 年 12 月 21 日新加坡当地 12 时的通行状态。仅比较游戏内有共同节点且有可通车道的方向。机动车按各车型默认净高、净宽及质量检索，步行单独加载 walk.bin。公共主区为允许通过的最大强连通分量。门禁与目的地区域不能作为公共捷径。表中可驶入与可驶出分别包含主区本身，同一物理方向可以有多种禁转历史。

| 类型 | 开放方向 | 含历史状态 | 检索相邻项 | 合法转向 | 主区方向 | 可自主区进入 | 可回主区 | 无直接来路 | 无直接去路 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| 小客车 | 575,486 | 584,210 | 753,754 | 673,238 | 324,408 | 448,488 | 451,665 | 22,302 | 21,693 |
| 出租车 | 575,513 | 584,239 | 753,800 | 673,280 | 324,452 | 448,528 | 451,706 | 22,303 | 21,693 |
| 巴士 | 501,550 | 509,743 | 663,720 | 579,560 | 322,317 | 389,165 | 392,028 | 20,564 | 20,097 |
| 步行 | 749,670 | 749,670 | 922,194 | 918,522 | 467,854 | 532,869 | 532,869 | 37,492 | 37,492 |

- [图内复核](../check-road-reach.mjs)对每个节点的所有相邻方向分别判定门禁、单向、权限、车道、禁转、反向折返、两端标高和车道箭头，检查合法连接的前向、反向和禁转历史一致。车辆合法衔接点最大高差 0.5 毫米，步行 15 厘米。进出统计不允许原地反转同一条边。停车、下客或步行折返需另作判断。
- 小客车 78,231 个目的停车区域方向中，43,994 个允许两向往返主区，14,422 个仅可由主区驶入，14,626 个仅可驶回，5,189 个两者都不行。另有 265,814 个普通服务道方向，其中 120,924 个在主区，15,733 个在主区外的非平凡公共回路内。不能将缺少直接前后继或单向尽头一概视为道路断开。小客车 365 个方向的直接来路仍受转向箭头限制，未直接改做许可。
- 20111、35650、50966、97337、124198 共六对相邻 OSM 节点的原始间距在 1.1 至 4.0 厘米，投影至分米后同位。保留源节点、别名及七个可通方向的拓扑，不额外生成零长度路面。检查用道路几何、共同节点及来源编号均见[逐路清单](roads-inventory.json.gz)和[节点复核](../check-road-access.mjs)。
- 仅为归组而忽略车流方向，将合法转向两端及确有双向通行的同段并组。小客车有 1,628 组共 34,232 个方向与主区没有此类联系。出租车 1,628 组共 34,231 个方向，巴士 2,335 组共 42,684 个方向，步行 6,706 组共 151,786 个方向。台账 islands 记录每组最小方向索引和数量。这些组不改变有向可达判定。保留实际尽头、权限边界和未解释的候选点，不以生成清单宣称现实误断归零。
- [生成器](roads-reach.mjs)以 roadGraph 的索引为序，2 起每对偶数和奇数分别为顺向、逆向。status 每字节由低至高为开放、存在前继、存在后继、由主区进入、回到主区、属于主区、仅到访、通过受门禁限制。blocked 低四位与高四位分别记录无来路和无去路的首要原因，按 reasons 查表，多项取较高序号。各字节串均使用 Base64，出租车和巴士须先逐字节与小客车同名字段异或，还原时缺位补零。
- 机动车 turns 按含禁转历史的状态顺序和 graph.first、graph.next 邻接顺序记录，跳过原边直接反向。每项为小端 16 位，零表示来路关闭，最高位表示拒绝且低位给出原因，其余为允许车道位，从左至右编号。步道不含此字段的车道信息。summary 中的分类仅用于检索，不改变牌面及权限。数据沿用本页所列 ODbL 与新加坡开放数据署名。

```sh
node qa/roads-reach.mjs "$work"
cmp "$work/roads-reach.json.gz" qa/roads-reach.json.gz
node check-road-reach.mjs
```

## 三车道收为两车道

- 罗央道 50893 至 106081 的 OSM 单行车道数由 3 变为 2。游戏名义宽度由 9.8 米变为 6.5 米。旧路缘、标线与施工改道处的游戏道路未能对应，未推断为实地测得的收窄长度。原有第 1、2 车道汇入后段第 1 车道，均从左侧 0 起算。上游 24 米逐渐移入剩余的分道虚线，右侧虚线在合并区前停止。下游 24 米在两边各设最宽 1.65 米的渐收路肩。保留原路网、导航与允许车宽。
- [收窄检查](../check-road-tapers.mjs)只采用同一路名、同路级、无岔路、无服务道入口及无既有专用站湾的地面路段。遇相邻道路、建筑、站场过街或已采样的巴士包络时放弃。道路分支与角度均按该位置的路网判断。已对 22 对接缝做 198 项车道检查、2,112 处路面断面测量。38 侧路缘线在前后两端接续，余侧因周边道路留空。复看罗央道车内和俯视取景。标线与肩宽是游戏几何，不据此确认现实分流或通行状况。

```sh
node check-road-tapers.mjs
```

## 高速出口的来向、车道和相邻分流

- [节点记录](roads-motorway-nodes.json.gz)从同一 OSM 快照按原地图 256 个 motorway_junction 的分米坐标找回节点编号。再用 161,933 个道路编号的源节点序列查询，得到相邻的 747 个道路编号。保留所用原标签、所属高速、名称、转向和出口指向。按高速、行驶方向、当前节点和流出道路区分，同号反向出口独立检查。
- [逐车道复核](../check-road-exit-lanes.mjs)覆盖有号 216 处、无号 36 处及相邻分岔 12 处。小客车、出租车、巴士合计复查 1,584 个分支，从正确车道直接通过 3,540 次，从错误车道起步不能直接切入 3,000 次。起点与终点分别选在两臂的实车道内、距岔点不超过 2.5 米。无分支的有号节点 5726594740 在 9638 内部，10796879481、10796929257 没有关联车行段。无号 566531297 为两条来路的合并点。
- SLE 1B 五车道的 [655615472](https://www.openstreetmap.org/way/655615472) 由左侧三道进入 TPE，右侧三道接 5151，中间一道共用。TPE 12 的 4513 和转向 Senja 的 141691，源数据的 hrough 和 throuugh 按同排直行处理，保留原始值。AYE 13 最右道不能向左进入分支。16 处有号出口缺少完整箭头的进口按两个实体分支、车道数、邻近车道标记及相邻同路名方向推算分道。快速路出口后的支路分岔也按共享节点核对，未加原来不能转入的道路。
- [车道断言](../check-road-exit-lanes.mjs)逐个解析有完整转向标签且带 none 的 13 处分流。空白车道继续直行，明确标有复合箭头的车道可以共用。此前 AYE 9 的 113238 最右侧可在分岔处直接进入左侧单车道 3840。按 11 处实体左分支的宽度与标记收紧这类错误许可，共增加 108 次错误选道拦截。AYE 6 和 13 的左二车道仍然可以直行或沿左侧两车道出口驶出。
- 重新逐模式比较[进出表](roads-reach.json.gz)，只有所限车道位和部分车道可用项数改变。道路、状态、转向数和进出标志不变。重新配准路面标线与公交道开口，压缩图层及开口表均与此前相同。游戏车道估算不表示沿线实地交通规定。

```sh
python3 -B qa/roads-signs.py "$work"
cmp "$work/roads-motorway-nodes.json.gz" qa/roads-motorway-nodes.json.gz
node check-road-exit-lanes.mjs
```

## 错过出口的逐车道绕行

- [行驶记录](roads-detours.json.gz)覆盖上节 3,000 次错误选道。始终锁定原车道及目标分岔，不将相邻车道、邻近道路或其他楼层当作目标。不限定最大搜索里程，也不对同路重复请求排除合法的绕回。2,992 次沿现有路网回到指定分支，导航中心轨迹长约 529.886 至 16,747.669 米。[逐段复核](../check-road-detours.mjs)对 540,145 个路段转换独立重放门禁、禁转历史、车道和实际车道偏移后的距离。这里是导航轨迹里程，不等同于人工操驾的实测里程。
- BKE 10B 的 29973 由右侧两个车道进入 3775 后，不能绕回 7936。小客车与出租车受兀兰边检限制，巴士不能沿受限后段通行。三类车辆共六次，不穿越国界求捷径。
- PIE 18 的 63263 由左一车道驶入 8272，沿 81962、8282、108241、8276 去 Onraet Road。小客车和出租车不能使用 152402 巴士捷径，尽头也未标出可自动掉头的连接。两次保留无直接回路。从 108241 反向车道另行启程可经 8295 回到公共道路，未把手动调头计作导航动作。
- runs 按 OSM 节点、车型位、进口方向索引、当前车道、目标方向索引、路径索引、里程毫米记录。相邻分流没有出口编号时节点为零。路径索引 −1 表示无回路，须检查门禁或到达尽头的全部分支。routes 复用首段后的行程，每项为方向索引乘 16 加车道号。记录沿用 ODbL 1.0 及 Singapore Open Data Licence 署名。

```sh
node qa/roads-detours.mjs "$work"
cmp "$work/roads-detours.json.gz" qa/roads-detours.json.gz
node check-road-detours.mjs
```
