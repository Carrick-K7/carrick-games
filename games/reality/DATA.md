# Carrick Reality · 2.18.0

2027 年 1 月 1 日

从开始页选择深圳坂田或新加坡。方向键切换，回车进入。两张地图共用浏览器标题和入口，各自保存位置、车辆和行程。设置中的「切换地图」返回开始页。未指定城市的旧版分享链接仍进入坂田。新加坡链接支持 `?city=sg&place=nus`、`?city=sg&place=ntu`、`?city=sg&place=sentosa`、`?city=sg&bus=123&stop=10&ride=0`。stop 从零起算，ride=0 为驾驶。打开指定位置或线路后，该城市从新的位置继续。封面为概念图，实际场景由游戏实时渲染。

## 2.18.0 · 裕廊西 621 门厅五金与倒角

- 裕廊西 621 号门厅保留原有 28 个信箱和门洞。挡板、卡槽、锁芯、钥匙孔及安装尺寸为本作模拟，衬卡不含姓名或住户资料。
- [六件信箱五金](qa/visual/cassette.py)和[五种倒角试件](qa/production/edge-radii.py)由 build123d 0.15.0 离线生成。使用本作已有的钢材、铝材和标签绘制方法。材料半径为美术设计值。

## 2.17.2 · 资产制作与离线导出

- 本版补齐[源件索引](qa/visual/sources.md)和[制作流程](qa/production/README.md)。正式图案、参数模型及已有游戏资源分别标注来源和加工范围。用于验证尺寸的标准件是自制样件，不能当作原厂图纸。
- build123d 0.15.0、Blender 5.2.1、Material Maker 1.8 和 glTF 校验器仅用于离线制作与复建。网页继续使用游戏已有渲染器和资产。入口版本与验收页版本随本批更新。

## 2.17.1 · 坂田云谷 3 栋 B 座首层入口

- 3 栋 B 座位于既有天安云谷地块。建筑轮廓 717440131 沿用 © OpenStreetMap contributors 的 ODbL 数据。门厅的进深、家具、颜色和照明为游戏设计。
- 首层的玻璃、石材及金属细节使用本作[十套昼夜材质](dist/cloud-foyer-art.js)。[接待台](qa/visual/reception.py)由 build123d 0.15.0 建模，[洞石配方](qa/facade/travertine.ptex)由 Material Maker 1.8 离线导出。

## 2.17.0 · 坂田天安云谷 B203 橱窗

- 二层店铺沿用本作已有的天安云谷门牌和楼层资料。底图建筑 717440131 出自 © OpenStreetMap contributors，ODbL。室内采用原创美术配置。
- [烘焙陈列](qa/visual/oven.py)由 Blender 离线生成，标签及灯光由游戏程序绘制。[橡木](qa/facade/oak.ptex)由本作 Material Maker 1.8 节点图导出。商品、价签和营业场景只用于游戏。

## 2.16.1 · 文礼换乘站的站台和候车区

- 沿用 [文礼站位](dist/sg-boon.js)和既有枢纽资料。西厅六个锯齿状站位和东厅九个站位的中心线、登车点、出口与通行宽度保持不变。颜色、材质、吊箱、货架和服务窗均为游戏重建，未取得室内竣工测绘。
- [站厅组件](dist/sg-boon-fixtures.js)采用原有混凝土和拉丝金属采样。白天和夜间分别制作上客区半透明玻璃、设备间隔屏、地面、回风百叶与两种顶板。座椅、立柱和设备底部的明暗按[矩形遮挡的立体角](dist/sg-occlusion.js)计算。保留西厅弯道的防撞墙脚，将转角上部两块玻璃收进室内。没有新增外部材质、品牌图片或运行依赖。在站外根据主相机位置和移动状态分步准备 25 张近景贴图和 35 张路缘或标牌表面，原地驻车时停止推测性加载，已生成的昼夜表面按各自材质编号配对。
- 路侧和绿地的程序植树按原屋面边界留空，沿用原有道路、建筑轮廓和绿地数据。
- 新加坡静态街区用最终网格的包围盒核对当前镜头范围。保持同屏的材质分辨率、取景距离、后视镜刷新、路网、植被种子和通行规则。
- 新加坡小地图沿用完整建筑轮廓，无导航且位置与朝向不变时复用已画画面。全屏地图、站序及步行引导不变。

## 2.16.0 · 新加坡露天沥青

- 新加坡露天路面沿用原地形、路段和车道记录。材质试点在裕廊西、南大和滨海湾三处取样。颗粒大小、磨耗、粗糙度和雨水分布为游戏模拟。
- 原有 [沥青图](qa/materials/asphalt.ptex)与新制 [集料图](qa/materials/chip.ptex)在 Material Maker 1.8 离线导出。网页 [合成路面](dist/sg-aggregate.js)使用同一组轮迹、碎石和积水参数，干湿表面各 1024 × 2048。

## 2.15.0 · MAN A22 双轴轮组

- MAN A22 车体参考见本页的新加坡实车资料。前轮、驱动轮和制动衬板是根据原车辆包络制作的美术模型。轮盘和轮胎没有套用厂商工程图，螺母及通风孔等细部尺寸均为模拟。
- 两种轮盘、胎圈、孔壁和紧固件以 [build123d 脚本](qa/wheel-pilot/press.py)为源。胎面由本项目的 [Material Maker 节点图](qa/facade/rubber.ptex)和 [轮组代码](dist/sg-a22-running.js)生成，原生 512 方图离线打包。

## 2.14.0 · 南大医学院 40429

- NTU 40429 的两段幕墙依据项目中的建筑轮廓和既有校园资料定位。沿用 © OpenStreetMap contributors 的 ODbL 数据和本作的南大设施资料。窗框分格、百叶、室内灯组和夜间照明均为游戏美术推演。
- 59 Nanyang Drive 的楼高、地块及入口按原有位置，外侧两翼 29 个开间各设六层窗格。玻璃与拉丝铝采用本作 Material Maker 1.8 离线导出的纹理，亮灯分布采用固定配置。

## 2.13.0 · 裕廊西 659 停车楼

- 裕廊西 659 的停车楼上层采用楼板、栏板、立柱和可见车位实体。位置和首层沿用本作的 JM16 路网与已有建筑记录。上层车辆停放、柱间分格、照明与材质是本地原创美术模拟，不表示现实空位、行车许可或测绘结果。
- 底图 © OpenStreetMap contributors，ODbL。停车楼的建筑基底、出入口与交通约束沿用原有记录，游戏按楼高推算层高和开间，装饰车辆采用本作自制模型。

## 2.12.0 · 丹戎巴葛路 78 号橱窗

- 只在 78 Tanjong Pagar Road 的骑楼退界处增加双层次橱窗、原创建模的两套西装和折布陈列。真实门牌沿用道路与商户数据，底图 © OpenStreetMap contributors，ODbL。装修、衣物、拉手和灯具是美术模拟，未按具体商户或当前在售货品复刻。
- 服装在 Blender 5.2.1 制作，拉手用 build123d 0.15.0 放样，门框金属与布纹承接本项目 Material Maker 1.8 表面配方。模型、程序纹理与昼夜光照随版本提供，游戏不依赖外部建模服务。

## 2.11.0 · 裕廊西 621 门厅

- 新加坡地图搜索 22241 站（Opp Blk 622），向北偏东约 100 米处是 Jurong West Street 65 的 621 门厅。绕到北侧雨棚下，可从侧面看到信箱、公告栏和电梯门。保留原楼体边界，门后空间仅供街面观看，电梯和按钮不提供交互。
- 楼号和门点沿用[街面资料](qa/address-review.md)，含 © OpenStreetMap contributors 的 [ODbL 数据](https://www.openstreetmap.org/copyright)和 HDB 资料。内装、灯具、信箱排列与无名公告为原创模拟，未采集住户或内部资料。
- [复建与对照](qa/visual/README.md)列出本地 build123d 0.15.0 面板模型、Material Maker 1.8 拉丝钢节点图与本游戏生成的昼夜光照。网页不依赖这两款制作工具。
- [公交路面高程](dist/sg/profiles.bin)来自本游戏同版道路和线路匹配，沿用 © OpenStreetMap contributors 的 ODbL 1.0 署名及新加坡政府资料来源。每条轨迹按不超过 4 米等距采样。高程为游戏中的桥面与地面高差，未做实地测量。新加坡页地图说明和离线包都可下载。[编码与验证](qa/visual/README.md)。

## 2.10.0 · 新加坡街面和车库

- 裕廊西 659 座可由 63 街一侧的车道驶入，在首层三个练习位停车后步行。JM16 限高和停车属性来自 [HDB Carpark Information](https://data.gov.sg/datasets/d_23f946fa557947f93a8043bbef41dd09/view)，建屋局楼层记录与停车平台数分别保留。[车道与模拟范围](qa/parking.md)。
- [街面与门牌](qa/address-review.md)使用同版 OSM 地址、URA 保护地块、HDB 楼号及 NEA 熟食中心位置。车位、内部门厅、店铺装饰、涂色、照明和[垃圾收集站](qa/bin-centres.md)的设备为模拟。地图上的“仅定位”地点可查看原始位置，没有可确认的安全步行入口。
- OSM 数据 © OpenStreetMap contributors，按 [ODbL 1.0](https://www.openstreetmap.org/copyright) 使用。新加坡政府资料按 [Singapore Open Data Licence](https://data.gov.sg/open-data-licence) 使用。[混凝土节点图](qa/facade/README.md)和门厅插图由项目自制。

## 2.9.0 · 新加坡行程与班次

- 地图支持按方向规划车行和步行，保留驾驶控制。[道路、步道和交通限制](qa/roads-sources.md)的开放数据采用 © OpenStreetMap contributors，按 ODbL 1.0 提供。道路、步行路线、通行与转向规则和靠站轨迹在地图的资料说明中可单独下载。站间车道中心、路缘加宽、临时车道和时段内的行驶速度为模拟。
- [停车场依据](qa/parking.md)按场列出入口、车道、限高和收费来源。K 打开停车面板，展开「查看依据」可区分现实参照和游戏内模拟车位。新加坡停车参照点来自 © OpenStreetMap contributors，按 ODbL 1.0 提供。W57 基本资料取自新加坡建屋局 HDB Carpark Information（Singapore Open Data Licence）。
- 新加坡新增 Bayfront Plaza 地面场、兀兰 892C 的两个楼层、Waterway Point 地下一层。按 K 可选择从闸口排队入内，沿坡道到车位。按 F 步行至商场，返回原层后可取车。限高和模拟范围见[闸口与楼层](qa/parking.md#290-闸口与楼层)。
- [南大生物科学学院 27111](qa/ntu-biology.md)依据 SMRT 公告按新加坡运营日期增停。保留历史班次和旧站码，分别验证旧档、新站及区间车。
- LTA 的 Arrow、LaneMarkings 和 WordMarkings 图层按 Singapore Open Data Licence 引用。匹配 © OpenStreetMap contributors 道路后的[路面标线](qa/roads-sources.md)可在新加坡地图「地图数据与模拟范围」中下载。
- [盛港](qa/hubs-sengkang.md)把地铁 D 口、轻轨层与街层分开。83 从 B4 续行，83T 终到 A2。
- [大巴窑](qa/hubs-toa-payoh.md)、[勿洛](qa/hubs-bedok.md)及[武吉巴督](qa/hubs-bukit-batok.md)分别建模。资料包含站码、泊位依据、通行方向及进出站复测。非载客端点保留司机空驶段。旧乘客存档与旧版驾驶存档分开迁移。
- [时刻、假期、改道、逐班配车和未核差异](qa/service-days.md)覆盖 605 个编号的 804 个境内运营方向。站序以 LTA 公布的 XML 为主，校历只在收录的学期内使用。计划时刻与运行模拟分开。车牌为游戏模拟登记号，班次证据另记真实调配。站点列表、选乘与临近车流使用同一班次记录。
- [克兰芝环路、武吉宝美环岛和靠站轨迹](qa/service-alignments.md)由道路、站点和实际车身宽度推算。[车辆操控与动力](qa/vehicles-driving.md)、[信号排队](qa/vehicles-signals.md)及[固定站观察](qa/vehicles-weekday.md)各有独立回放。小客车以适用版本为准，Jazz Crosstar 对应零百 9.6 秒。

## 2.8.0 · 驾驶与公交

- 两地手动驾驶均用 W 给油、S 刹车。Shift 升挡、Ctrl 降挡，正常起步用 1 挡。停稳后从 1 挡降两次，经 N 挡进入 R 挡，再按 W 倒车。仪表显示选定挡位。触屏可按 − / + 换挡。前进挡的牵引力和速度范围为游戏模拟，电动车使用虚拟挡位。步行仍用 Shift 奔跑。
- 键盘驾驶时 A / D 控制转向，移动鼠标即可环顾。鼠标驾驶时横向移动转向，移至画面中央回正，中键拖动环顾。新加坡按 B 切换，坂田在设置中切换。
- 新加坡公交用 Q / E 或屏幕箭头打左、右转向灯，再按取消。车头、车尾、侧灯和仪表联动，完成转弯后方向盘回正会取消。自动行驶的公交依据前方路线及转角提示。
- 公交关门发车提示下一站，停靠开门提示到站，按 R 重播。新加坡按英文站名播读，深圳使用中文，只调用设备本地语音。没有可用语音时保留提示音和文字。按 N 静音。
- 当前里程碑清单沿用 2.7.0 的回放与长测证据，未重标历史记录。

## 2.7.0 · 搭乘、转弯与恢复

### 裕廊东临时巴士转换站

- [车位分配](https://landtransportguru.net/jurong-east-interim-bus-interchange/)采用 2020 年 12 月迁至 17A Jurong Gateway Rd 的站场和 2026 年 3 月 8 日调整后的上客位。A1 至 A4 沿下客岛分布，B1 至 B7 在独立大厅。以 OSM 13737209475–81、8926967768、881935994 和站内道路约束站位，分道中心、各下客位分配与棚高为估算。按 [SBS 197 路](https://www.sbstransit.com.sg/Service/BusService?Dir=2&ServiceNo=197&ServiceType=Basic)复核首站。OSM 楼梯 880986675、1230580888 的上端留平段衔接天桥，避免台阶伸入车道。
- [进出站与步行复测](dist/validation/jurong-east.json)包括 37 次停靠、32 趟模拟试驾和 74 次旧存档恢复。用 `node check-jurong-east.mjs` 重跑。

### 离线长测

[本轮记录](dist/validation/endurance.json)来自 2.7.0 开发中的校园构建。记录中的 SHA-256 只对应这份离线包。Chromium 无头模式关闭 WebGL，浏览器上下文全程断网，使用 CPU 渲染。检查地图切换、停车、同城恢复与 179 全程，记录回收后的脚本堆和缓冲区。数据不包括显卡显存和浏览器进程全部占用。

在仓库根目录按顺序执行以下命令。第二步约需 93 分钟。输出文件与已经留存的证据分开，先检查错误、耗时、车辆位置和内存变化。

```sh
(cd games/reality && node offline.mjs ../../.ci/Carrick-Reality.html)
node tests/with-browser-lock.mjs node games/reality/qa/endurance.mjs .ci/Carrick-Reality.html .ci/endurance.json
```

### 碧山巴士转换站

- [车位分配](https://landtransportguru.net/bishan-bus-interchange/)按 B3 至 B6 上客、B1 与 B2 下客。OSM 410461836 与 13739707537–40 提供站位，出口 D 取 1699512719。保留 231917888 主体，仅在南面留出门厅。站内环路接上碧山 13 街两侧车道，车位中心、下客分位、门厅尺寸与连廊外观均为估算。
- [进出站与步行复测](dist/validation/bishan.json)包括 23 次停靠、22 趟模拟试驾和 46 次旧存档恢复。用 `node check-bishan.mjs` 重跑。

### 圣迈克尔总站

- [车位分配](https://landtransportguru.net/saint-michaels-bus-terminal/)按六个端头车位布置，129 路使用东侧 6 号位。保留站表中心和咖啡店实体。雨棚取自 OSM 173713443，步行线取自 1469344646、1469344647。泊位中心、立柱、候车岛和倒车线按可用空间估算。
- 8 条出站线路均沿 OSM 463966787、650914615、1467111010 巴士专用通道右转进入黄埔路，靠左停 52451。按 [21 路站序](https://landtransportguru.net/bus21/)和五条 OSM 巴士关系复核 52049 到 52119 的 Jalan Tenteram 回环。两处跨渠桥的路面标高是游戏估值。
- [进出站与步行复测](dist/validation/michaels.json)包含 15 次停靠、26 趟模拟试驾及 30 次旧存档恢复。用 `node check-michaels.mjs` 重跑。倒车时车头朝向车位，停稳换挡再行驶。

### 肯特岗总站

- [Kent Ridge Terminal](https://landtransportguru.net/kent-ridge-bus-terminal/) 共用上下客站台，金文泰路分开进出。OSM 75044402、528511496、173767948 对应站内单行环路，142077395 是步行通道，1128417182 是雨棚。KRT 是游戏中的站台标识。中间停车位、南侧休息室的用途边界与棚架外观为估算，保留 1152980575 建筑实体。
- [复测报告](dist/validation/kent.json)核对全部 14 次停靠。95 路回到终点与下一班出发位置相同，200 路在中途折返，不切断停站后的线路。运行 `node check-kent.mjs` 复查 18 趟进出站、行人通道、司机及乘客旧存档。

### 兀兰临时总站与地铁入口

- [Woodlands Temporary Bus Interchange](https://landtransportguru.net/woodlands-temporary-bus-interchange/) 列出三处锯齿形上客位和两处下客位。B1 为 925、925A、925M、961、961M，B2 为 950，B3 为 965、965A、967。OSM 节点 14205856858、14205856857、14205856860 的描述对应 B1 至 B3，标注的 47008 与游戏站表 47009 口径不同。8926967780 仅标注下客区，具体 A1 或 A2 分车、站台边缘和棚架细节为模拟。
- 950 回程沿 46541 后的站内通道到地面下客位。旧形状只到站场外大路。引导带接 OSM 步道 442411690、442411687 和 1392732075，通向 9820210506 所示的 2 号口。地铁出入口和室内通道为模型估计。地下 46008、46009 另用原有站厅、坡道和标高。
- [站位与步行复测](dist/validation/wood-temp.json)覆盖 16 次停靠、14 趟路测和 32 次旧存档恢复。运行 `node check-wood-temp.mjs` 与 `node check-woodlands.mjs` 同时核对地面及地下站。

### Airline Road 双向车道

- [9 路](https://landtransportguru.net/bus9/)、[19 路](https://landtransportguru.net/bus19/)及 [89 路](https://landtransportguru.net/bus89/)在 Police Pass Off 检查通行证。模拟访客至 95131 下车，区内保留司机行程。区域边界、标志、行车线和雨棚按游戏需要估算，不作为现实道路通行依据。
- [LTA 站牌](https://data.gov.sg/datasets/d_3f172c6feb3f4f92a2f47d93eed2908a/view) 166692 与 166693 分别对应 B05 和 B06。两处候车点距站牌 2.66 米和 2.47 米，距 OSM 站牌 410459222 与 410459208 分别为 4.84 米和 13.69 米。原始站表坐标保持不变，方向和分隔带沿用 OSM 单行路，保留 644880602 等路段的通行限制。
- [复测报告](dist/validation/cargo.json)保留 6 次旧车身偏移与 4 次反向停靠，含 89e 反向和 9B、89A 短线。用 `node check-cargo.mjs` 检查车身与轮胎、候车点、门岗和旧存档。

### Gali Batu 空车段

- [SimplyGo 75](https://travelguide.simplygo.com.sg/Bus/Info/75/Return)、[SimplyGo 184](https://travelguide.simplygo.com.sg/Bus/Info/184) 与 [Gali Batu 总站说明](https://landtransportguru.net/gali-batu-bus-terminal/)均把总站列为非载客点。驾驶从 44989 发车，乘客从 Woodlands Road 的 44069 Blk 634 CP 上车。75 返程和 184 在 43991 Opp Blk 635A 结束载客。地图中的总站保留原始站号和原始参考点，前往候车区时定位到 44069。
- 两趟发车位置与站表相差 61.47 米。按路网保留单行出口和掉头道，模拟空驶 1,863 米。该距离不对应计费里程。修改 Jalan Gali Batu 的右转及掉头半径，实装两侧候车区。使用 LTA Bus Stop 167995、166354 与 OSM 410485743、8849737077 复核路侧。站棚、灯杆、路肩及行车轨迹按游戏车身估算。[试驾结果](dist/validation/gali.json)包括六次驾驶或搭乘、16 次旧存档恢复、21 次靠站位置核对以及车辆和行人净空。复测用 `node check-gali.mjs`。

### 汤申路和梧槽路临时站

- [LTA 施工公告](https://t.me/LTASingapore/3421)与[汤申路改道图](https://onemotoring.lta.gov.sg/content/dam/onemotoring/Driving/Road_Closures/Temporary/NSC/2025.09.29-%20Traffic%20diversion%20along%20Thomson%20Rd%20and%20Whitley%20Rd.pdf)核对 2025 年 10 月 26 日启用的改道。[51011 站牌第 13 版](https://www.openstreetmap.org/node/410478705/history/13)在同日更新。在汤申路路段 94125 左侧停车，步行接入 866496552。保留 LTA 165577 和原站表作为参照。临时站距原车道停车点沿路线约 207 米，包含绕行弯道，不能由直线距离推算。
- [07551 站牌第 19 版](https://www.openstreetmap.org/node/1363277812/history/19)于 2025 年 11 月 5 日注明临时位置。梧槽路单向通行，朝街道两端复查站棚与路口。沿站棚后的黄色引导线走约 69 米到[福禄寿大厦](https://fulushoucomplex.com/getting-there/)。原站表及 LTA 164039 保留。两处临时站棚、隔离设施、铺装、外门和接驳距离按游戏模型估算。
- [临时站核对](dist/validation/diversions.json)保留 47.68 米及 43.61 米原始偏移。新候车点至 OSM 站牌分别为 2.52 米及 3.77 米，距原站表 78.23 米及 82.88 米。用 `node check-kerbs.mjs` 检查 63 次进站，`node check-diversions.mjs` 复测 84 次读档、两处街景与步道，`node check-resume.mjs` 检查旧版站位迁移。

### 南大西区地形、宿舍与教学区

- [SLA National Map Line](https://data.gov.sg/datasets/d_10480c0b59e65663dfae1028ff4aa8bb/view) 2026-10-23 版包含 7,874 条等高线。[高度控制记录](dist/validation/relief.json)列出 179 路的 10 个交点、199 路的 14 个交点及原始文件摘要。用 `node qa/relief-lines.mjs tracks.json` 导出轨迹，再用 `python compile-relief.py NationalMapLine.geojson tracks.json output` 编译。20 米等高距无法确定每一点的坡度。曲面是局部估计，最大交点残差 0.94 米以内只描述拟合结果。桥面和隧道仍采用相对路面高度，存档使用原坐标系。[轮胎和起步检查](dist/validation/grade-contact.json)含上下坡的起步、滑行和制动。
- LTA 的 [Bus Stop](https://data.gov.sg/datasets/d_3f172c6feb3f4f92a2f47d93eed2908a/view)、[Lane Marking](https://data.gov.sg/datasets/d_fa71cc0c433275f4d2b0133358cc4fbf/view) 和 [Word Marking](https://data.gov.sg/datasets/d_dfd0b6e8d5e82643d8278690e576a523/view) 用于区分站表、路面巴士区及车道引导。2026-10-04 快照分别包含 5,205 个点、378,460 条线和 27,498 个点。先驱北路两处黄色港湾采用线号 13540962、13480413、13483083、13514506。李伟南图书馆前无对应校内标线记录，双线和斜纹宽度据分向道路估计。上述 SLA、LTA 资料依据 [Singapore Open Data Licence 1.0](https://data.gov.sg/open-data-licence) 使用。
- [11 处站点记录](dist/validation/campus.json)按 179、179A、179B 分列。OSM 2026-12-16 的站牌、雨棚和单行进站道共同决定停车位置。五座此前当作实心建筑的站棚改为有顶的开放候车区。参考点保留原站表值，27321、27311、27241 的候车位置与它分别相距 32.49、31.44 和 99.33 米。27241 按 [Maple 旁的站棚](https://www.openstreetmap.org/way/1523908691)与[进站道](https://www.openstreetmap.org/way/1568133406)重建。这些距离并不代表实测的站牌搬迁量。原有 27211 步行入口保持可用。
- [南大校园地图](https://www.ntu.edu.sg/media/docs/default-source/ntu-library/lib-map.pdf)、[宿舍设施](https://www.ntu.edu.sg/life-at-ntu/accommodation/hall-facilities)、[Hall 4](https://www.ntu.edu.sg/life-at-ntu/accommodation/undergraduate-housing/detail/hall-4)和[北区步行路线](https://www.ntu.edu.sg/life-at-ntu/museum/campus-art-trail)用于核对方位。八栋宿舍沿 OSM 轮廓、楼层和双坡屋顶标签建模，Maple、Hall 4 保留架空层。图书馆与 CEE 的有盖台阶依据 [490163388](https://www.openstreetmap.org/way/490163388)、[906629077](https://www.openstreetmap.org/way/906629077)。坡面、入口最后一段、雨棚、廊柱间距、绿化及配色均为推算。Opp Hall 6 同侧的步道通往 Hall 2 Block 1，Hall 6 在另一侧。步行复测只到入口前场。© OpenStreetMap contributors，ODbL 1.0。
- `node check-campus.mjs` 复测站台、校内步道、入口和旧行程。驾驶和搭乘均保留下一站，手动驾驶保留原坐标和朝向。遮字取景在 `render-sg.mjs` 中以 `HIDE_NAMES=1` 关闭测试画布文字。游戏中的路牌和站牌照常显示。

- 179 与 199 在艺术学院东侧的弯道曾发生对向车同时等待。现在按两侧车身外摆调整轨迹和路肩，间距沿路逐渐变化。[校内测试](dist/validation/campus.json)在该处复测 30,612 对车身位置。以长 12 米、宽 2.55 米的矩形验算，分离轴上的最小余量为 0.33 米。此处加宽量是模拟值。

- 先驱北路与 PIE 匝道相接处，直行车辆按各自行车道和车距放行。进出匝道仍需等冲突区清空。单车道环岛入口的两列车先后汇入。用 `node qa/pie-queue.mjs` 从文礼出发，每次运行 1,300 秒。[23 次复测](dist/validation/pie-queue.json)采用 40 至 170 毫秒的渲染帧间隔，物理步长不超过 28 毫秒。车门关闭且车速低于 0.06 米每秒的累计时间平均 65.03 秒，最长连续闭门停车 21.78 秒。按游戏内时钟和模拟车流计时。

### 街边雨棚

- 按 [OpenStreetMap 贡献者](https://www.openstreetmap.org/copyright)的 2026-12-16 数据与建筑索引提取 836 个有 `amenity=shelter` 的轮廓。保留独立制作的五处校园站棚，排除大型建筑、多层、受限或其他用途等 149 处。剩余 682 处有两处与组屋或地标共用轮廓，优先保留原建筑。[实装检查](dist/validation/canopies.json)覆盖其余 680 处，包括 25 座公共交通雨棚。行人可从支柱间通过，车辆仍要检查柱体、座椅与顶棚净高。
- `python compile-shelters.py sg-261216.osm.pbf output` 需要 Python 3.11 以上及 pyosmium。导出[编号与属性](dist/sg-canopy-data.js)，沿用底图的 ODbL 署名。棚顶形式、照明、长凳优先使用公开标签，缺少的高度、材质、支柱布置和檐口按几何估算。用 `node check-canopies.mjs` 核对轮廓编号、重复设施和碰撞。

### 先驱站与裕廊西 63 街

- 从 179 路去程 22501、22511、22521 左侧靠站，返程依次为 22529、22519、22509。街名见 [SimplyGo](https://travelguide.simplygo.com.sg/Bus/Info/179)。HDB 地址中的 64 和 65 是楼栋所属街道，站牌上仍为 Jurong West St 63。662A、662B、664C 属 64 街，658C、658D、608 属 65 街，608 为 15 层，其余为 16 层。高度、外墙配色、窗格、号码牌与树木为估算。轮廓使用 OSM，楼号与层数用 [HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) 对照。
- [EW28 两侧换乘](https://landtransportguru.net/pioneer-station/)与[南大访客路线](https://www.ntu.edu.sg/about-us/visiting-ntu)用于核对方向。[陆交局出入口](https://data.gov.sg/datasets/d_b39d3a0871985372d7e1637193335da5/view)的 A 口用原坐标，B 口为给车行支路留出空间南移约 3.75 米。站台至楼梯入口单程分别为 83.21、26.68 米，验至室外入口。22501 的地图候车点与模拟站棚仍相差 16.21 米，逐站差异见[六站复测](dist/validation/pioneer.json)。未把标点当作车轮停靠位置。
- [OSM 251582082](https://www.openstreetmap.org/way/251582082)进口左起为左转、右转、右转。179 和 241 进入第二车道右转先驱北路，192、258、258M 和 974 进入第一车道。岔路牌的地名和方向据路网推算，牌面和安装高度为模拟。升到行程格式 30 后，旧版搭乘按站号重定位，手动驾驶保留玩家位置。2.5.0 机位、帧和无车流计时单独存于 record-2.5.0.json、frames-2.5.0 和 loop.json。2.7.0 的无车流对照为 [loop-179.json](dist/validation/loop-179.json)。511 个机位中变更超过 0.4 米或车道变化的 4 处为 179 路 1,500 米与第 8 处弯道的前、中、后。199 路未变。
- 在游戏目录用 `node check-pioneer.mjs` 重放六站。用 `FILM=pioneer WIDTH=960 FPS=20 node render-sg.mjs /tmp/cr-film` 在连续 40 Hz 物理过程里记录车流、车门和驾驶视角，分段渲染，再用 `node qa/pioneer-frames.mjs /tmp/cr-film /tmp/cr-review` 比较[帧号、位置、方向和时间](dist/validation/pioneer-film.json)。在仓库根目录用 `node tests/with-browser-lock.mjs node games/reality/qa/mix-film.mjs /tmp/cr-film` 以游戏混音器合成单声道 24 kHz PCM。车流、音效和画面均来自游戏。随机噪声、系统字体和图形库版本会影响逐字节摘要。

Contains information from LTA Train Station Exit Point and HDB Property Information accessed on 20 December 2026 from [data.gov.sg](https://data.gov.sg/), made available under the [Singapore Open Data Licence version 1.0](https://data.gov.sg/open-data-licence).

### 线路与设备复测

2.9.0 集成后的车流结果见[南大增站与旧运营日复测](qa/ntu-biology.md)。两套站序各完成 12 圈。下文的 24 站车速及车身数据对应 2.7.0 历史快照。

- `node check-179.mjs --extended` 增加[八圈时段测试](dist/validation/coach-stress.json)，按游戏新加坡时钟 12 月 18–21 日的工作日、周六、周日复跑，模拟步长为 1/60 至 1/30 秒。标准四圈与扩展八圈合计 288 次停靠。每一步保留同一辆社会车辆与周边巴士的引用，核对下一步的位移，车辆离开模拟范围前消失即失败。先驱北路与 PIE 支路四个信号点共用路口区域，驶入前留出清空路口的空间。信号相位、路口范围与跟车策略均为模拟。

- 在文礼东厅 B7 走到门区按 F 搭乘 157 路，看车辆从倒挡停稳后挂前进挡。在 B4 按 5 选择 79 路，从第 28 次停靠开始。切换回坂田停入 CLD-03 后可以返回继续搭乘。
- 179 路保留全部 24 个停靠位置。[SimplyGo eGuide](https://svc.simplygo.com.sg/eservice/eguide/service_route.php?service=179) 在 12 月 20 日所列里程为 9.7 公里，12 月 19 日另一个页面记录为 9.6 公里。游戏沿原路线搭乘 9,598.7 米。南大转弯的铺装宽度、路缘退距、雨棚与标牌位置按轮迹和包内路网估算。路肩的变宽量沿道路渐变。对向车在 Nanyang Drive 交叉口按估算的路面加宽量靠左行驶。
- `node check-179.mjs` 从文礼出发，按新加坡当地时间周五中午和晚间重放 179 环线。搭乘用时均为 41 分 34.6 秒，以[公开参考范围](https://landtransportguru.net/bus179/)的中值安排配速。手动模式由程序控制方向、踏板和车门，白天 29 分 29.4 秒，夜间 30 分 41.4 秒，均比 35 分钟短。自动驾驶按弯道轨迹预测车距、避让和信号，玩家仍可自行制动。四圈均按序开门 24 次。逐步检查车流、跳位及车身朝向，另以 213,272 个姿态检查 142 个分块中的实体三角面，包含前后轮、两侧后视镜和车身净空。仅对应[当次运行](dist/validation/coach-179.json)，树叶的透明贴片不计为实体。
- 两张地图均可在网络恢复后重新加载。图形设备丢失时先暂停输入并保留已运行的行程，再按「使用兼容模式」切换到软件渲染。若浏览器允许，正式版本会在本源的 `carrick.reality.sg.blocks.1` 暂存一份成功解压的新加坡建筑数据。按完整版本路径匹配，不在缓存中保存个人进度，停用缓存仍能启动。
- 启动记录见 [20 次浏览器运行](dist/validation/startup.json)。在仓库根目录构建后运行 `node tests/with-browser-lock.mjs node games/reality/qa/startup.mjs`。本机回环 HTTP 使用不可变资源，浏览器兼容模式 1080×690。计时从导航到可以按 M 打开地图。分别记录首次加载和同一缓存中的新页面。故障注入见 [恢复测试](tests/recovery.spec.ts)。
- `?milestones` 展示当前清单并提供 2.5.0 快照。历史回放标明来源版本。按 M183、M184 和 M186 复查游戏内的无地图选路、遮挡地名的画面和游戏计时，保留公开运营参考。

## 2.6.0 · 新加坡街道与私家车

在新加坡按 G 或 Esc 打开设置。车库内可拖动车身预览或用左右键旋转。1 回出租车，2、3、4 分别驾驶下表三款车，5 选公交。V 切换跟车、驾驶舱与高位视角。可用 `?city=sg&place=bay&car=carrera&time=day` 直接试驾，另两款车的参数为 `e200` 和 `jazz`。私家车可使用 K 停车。出租车载客期间须先结束行程。

选型按新加坡陆路交通管理局 [LTA 新车注册成本月报](https://onemotoring.lta.gov.sg/content/dam/onemotoring/Buying/Car_Cost_Update/M032-Car_Cost_Update.pdf) 2026 年 11 月版核对。该链接会滚动更新，表中保留当月序号和排量供核对。三款分别代表三种驾驶需求，登记记录不能用于推断销量排名。尺寸单位为毫米，车宽不含后视镜。

| 车辆与新加坡规格 | 月报序号 | 排量 cm³ | 长 × 宽 × 高 | 轴距 |
| --- | ---: | ---: | --- | ---: |
| [Mercedes-Benz E 200](https://www.mercedes-benz.com.sg/passengercars/models/saloon/e-class/overview.html) · W214 Avantgarde | 138 | 1,999 | 4,949 × 1,880 × 1,468 | 2,961 |
| [Porsche 911 Carrera](https://www.porsche.com/singapore/en/models/911/carrera-models/911-carrera/) · 992.2 | 163 | 2,981 | 4,542 × 1,852 × 1,302 | 2,450 |
| [Honda Jazz Crosstar e:HEV](https://honda.com.sg/new-cars/hatchback/new-jazz.html) · 1.5 | 90 | 1,498 | 4,095 × 1,725 × 1,567 | 2,531 |

- E 级的轴距和前悬另见[奔驰 W214 手册](https://www.mercedes-benz.ie/services/manuals/e-class-saloon-2023-02-w214-mbux/vehicle-data/vehicle-dimensions/)和[车型尺寸图](https://cic.com.cy/files/brochures/E-Klasse_W214_ePaper_23_2_02_ENG%20FINAL.pdf#page=12)。911 的前后轮距、轮胎和车轴位置另参考[保时捷技术规格](https://newsroom.porsche.com/dam/jcr%3A86fc9a9b-ece1-4cca-9930-39a78e89baf3/992.2%20911%20Carrera%20and%20Carrera%20Cabriolet%20Technical%20Specifications.pdf.PDF#page=1)。Jazz 采用新加坡版 185/60 R16 轮胎和 1,496 / 1,486 毫米轮距。
- 三辆右舵车采用手工编写的截面、轮拱、灯具、轮辋和驾驶舱生成网格。外形细节、座椅与眼点、车牌、Jazz 前悬、E 级轮距和选装轮胎均为模拟。转向、加速和制动供游戏使用。E 200 和 911 的直线加速曲线分别以 7.5 秒和 4.1 秒到 100 km/h 为目标，Jazz 暂取 9.9 秒。没有使用厂商 CAD、录音或联网运行资源。
- 驾驶页或 B 切换键盘与鼠标。键盘用 W/S 和 A/D，鼠标按住左键给油、按住右键制动或倒车，横移转向，中键拖动环顾。触屏按钮仍可用。首次按键、点击或触摸可启动本地合成音效，T 开关公交车门，J 鸣笛，N 静音。视听页可调音量与时间。切换窗口或打开菜单时释放输入并消音。
- 道路和建筑仍使用本游戏的 OSM 衍生数据。按路幅切开重叠底层与矮屋顶，在立柱、站棚、店面和定制地标上保留车辆净空。桥面相接处统一标高，普通高架每层暂按 5.5 米、道路纵坡上限按 1/11 估算。模拟车辆按行驶路段取高度，近车在路口排队或停在路径终点。公交按线路方向、路幅和标高连续匹配地面与高架，兀兰和名胜世界仍用各自的地下通道。没有实测每一处坡度、桥下净空、外墙或车道位置。
- `sg-surface.js` 依据包内 OpenStreetMap 路网，为榜鹅、大士西路、山景、吉宝路与布莱德路附近 25 个运营方向修正错接高架或穿过双桥之间的站间轨迹。保留站序和原始站点，按单向道路、车道宽度和相邻站间轨迹估算横向位置与匝道衔接。旧存档在受影响区间按下一站重定位行程里程。模拟线位仍有偏差，尤其是并行车道间的短接、换乘站及临时改道。
- `node check-sg-driving.mjs` 复测路面中心与两侧、交叉口墙面和屋顶、车身长度与高度、轴距、车位、存档、文礼跟车镜头和车流连续性。浏览器回归见 `tests/sg-driving.spec.ts`。历史验收页继续展示 2.5.0 快照，保留既有机位、图片和验收状态。

## 2.5.0 · 文礼换乘与南大步行

- 先从 M 地图搜索文礼 E 出口、B3、B4 或东厅，按 W 沿候车通道走到门区，F 搭乘，5 切换线路。东厅 B7–B15 共 12 个始发方向使用端头泊位，9 个返回方向从东侧进场。手动模式先按 T 关门，按 S 倒出，向左打方向，车头摆正后刹停再按 W。B4 的 79 路在第 28 站上客。选择目的地会更新新加坡存档，选择地图继续游戏则保留原位置。
- [文礼站厅资料](https://landtransportguru.net/boon-lay-bus-interchange/) 和 [站台更新](https://sgwiki.com/wiki/Boon_Lay_Bus_Interchange)用于核对线路和施工期。B16、B17 和 A1 按关闭处理。A1 采用 12 月 19 日社区记录，随施工复核。[从地铁站步行](https://www.nlb.gov.sg/main/main/-/media/NLBMedia/Documents/Visit-Us/Libraries/JWPL/Jurong-West-Public-Library-Wheel-Chair-Route-MRT-File.pdf)与[巴士站导览](https://www.nlb.gov.sg/main/main/-/media/NLBMedia/Documents/Visit-Us/Libraries/JWPL/Jurong-West-Library-Wheel-Chair-Route-Bus-File.pdf)核对 E 出口、裕廊坊、东厅和 Buzz 的方位。模型使用 OSM 米制轮廓，室内尺寸、进出路径和下客位为估算。
- [南大路线照片第 15 页](https://www.ntu.edu.sg/docs/librariesprovider125/default-document-library/4ic3dcp-conference-information-18072023.pdf#page=15)及 [DCA 建筑师照片](https://www.dca-architects.com/projects/others/ntu-the-arc)用于对照站牌、扶手、有盖通道、坡道和六层立面。建筑位置及步道中心线沿用游戏 OSM 快照，短过街连接、坡度、照明、色彩和门厅细部按图估算。验收只到入口。27211 是站名，The Arc 为实际步行目标。179、179A、179B 从左侧下车后须回候车区才能返回原车。
- 文礼用 node check-boon.mjs、node check-east.mjs、node check-wheel.mjs 验证 100 条步行测试路径、34 次上客与 29 次下客、东西进出口、相邻车身、倒车停稳和存档迁移。后视镜头沿院内角落转动，避免 B7 车尾切入站房。浏览器已验证 B7 的 157 走完倒车、停稳、前进，B4 选 79 后为 28/57。南大用 node check-arc.mjs 验证 139.6 米单程、两时段三线路的原路往返和 48 次存档恢复。浏览器验证 179 由第 12 站下车，离站后拒绝远程上车，返回原车关门后接续第 13 站。
- 179 八处急转按连续转向重新估算，原有 24 个站位均未移动。两条线路 51 个站位与 2.4.1 对比偏移为零。node check-loop.mjs dist/validation/loop.json 使用与游戏相同的手动油门、方向和制动输入接口，以及搭乘逻辑，各两圈。测试控制器不随游戏交付。没有在游戏中加入辅助驾驶或强制红灯停车。白天、夜间各用 25、20 毫秒步长运行，物理时间按实际步长累加。未引入现实拥堵或红灯延误。
- [179 参考用时](https://landtransportguru.net/bus179/)为 35 至 48 分钟。手动模式自动化测试分别为 27 分 10 秒、27 分 59 秒，较下限短 7 分 50 秒、7 分 1 秒。搭乘均为 41 分 34.6 秒，采用区间中值安排配速。四轮 96 次开门，车身对地面建筑和站厅共 958,600 个采样点。2.5.0 缺少路缘、立杆与动态车流检查，M014 在此快照未通过。
- 复测 179 和 199 时先生成 record.json，再按下文命令渲染。每个机位都有同位置的夜间版本。更换时刻、相机、站序或照明后须重建对应证据。M014 页表格列出四次用时。完整报告保存在 validation/loop.json。新版存档标记 26，用站号和坐标重定位发生调整的旧行程。

## 2.4.1 · 路侧站牌、找车与续玩

- M 地图中搜索站号 51011 或 07551，前往后按 F 或 5 看经停线路，选择驾驶或搭乘。按 1 切回出租车。巴士停稳后 F 从左侧下车，5 可换乘，F 可回原车。车道旁站牌根据同一份经停表绘制。
- [LTA 施工改道通告](https://t.me/LTASingapore/3421)说明 51011 临时迁站。公交数据源记录的 [51011](https://buslah.com/stop/51011/) 和 [07551](https://buslah.com/stop/07551/) 与游戏线路的原始偏移分别为 47.7 m 和 43.6 m。前者保留早期坐标并将游戏停靠点前移 16.8 m，至原始坐标相差 55.6 m。新位置为躲开弯道和出入口所做的估算。后者依据[大厦交通指南](https://fulushoucomplex.com/getting-there/fu-lu-shou-complex-bus-stop/)和建筑轮廓搭建沿街入口及站牌。建筑层高、饰面、树木、步道和站棚位置待进一步测量，未建室内。按实际进站方向取消上下客范围内的连续护栏。
- node check-kerbs.mjs 测试 21 条经停记录的上下游、地图落点、门区走廊和开门计站，覆盖 12、30、60 Hz，共 63 次，反向、邻道、驶过和重复计站均应被拦截。复测模型使用 render-sg.mjs，57 路方向 1、下标 38 和 29。两站画面分别附在验收页 M017 和 M021。
- [Tower Transit](https://www.towertransit.sg/route/169)、[169A](https://landtransportguru.net/bus169a/)、[169B](https://landtransportguru.net/bus169b/)和[单双层登记](https://sgwiki.com/wiki/Trunk_Services_160_-_169#Short-Trip_169A)用于核对工作日 06:52、06:59、07:29、07:42。前后班按单双层选择线路实拍出现的 A22 和 A95，具体班次车型未知。node check-dispatch.mjs 逐分复测 12 月 21 日至 27 日的班次窗口，四个班次不可计入逐班车型已核。
- 在地面场停好后用 F 下车，显示车位、直线距离和相对朝向，进店后不比较不同坐标系。K 回车后再次按 K 解锁。node check-resume.mjs 用实际游戏存取函数复测 120 组双城场景、旧版存档、站位迁移和释放车位。按原位恢复车辆时先将速度归零。

## 2.4.0 · 文礼西厅与行程复测

- 在地图中选「文礼地铁站」或「裕廊坊」，沿地面标线走到 B3 或 B4 的前门。F 开始自由搭乘，5 查看对应线路与驾驶选项。候车区显示的车辆是自由出发预览，不代表下一班到站预测。进入 179 或 199 的首站时，也可在公交列表选择步行前往候车区。
- 文礼站台按 [Boon Lay Bus Interchange](https://landtransportguru.net/boon-lay-bus-interchange/) 和 [2026 年 11 月标识图册](https://cdn.dementia.org.sg/uploads/2026/11/DSG-Find-Your-Way-Documentation-Nov-2026.pdf#page=39) 交叉比对。图册旧图仅用于空间关系和颜色。西厅 B3 上 179、B4 上 199。临时变更已结束。西厅下客位在东侧。连廊和入口几何根据公开地图拟合，柜台、门宽、排队栏杆、下客位具体分配和司机调头轨迹仍是模拟。12 个东厅始发方向待补。sg-boon.js 的 OSM 衍生坐标与其他地图数据按 ODbL 1.0 提供。
- [SimplyGo 179 站序及累计里程](https://travelguide.simplygo.com.sg/Bus/Info/179) 在本版数据日包含首尾共 24 个停靠位置，9.6 公里。Pioneer 去程 22521 在 A 口，回程 22529 在 B 口。对照 [179 路线和车辆照片](https://landtransportguru.net/bus179/) 和 [NTU 交通说明](https://www.ntu.edu.sg/about-us/visiting-ntu)。[SMRT 增站通知](https://www.smrt.com.sg/news-publications/newsroom/service-announcements/bus-services-179,-179a-and-179b-to-serve-additional-bus-stop/) 的新站 27111 计划 2026 年 12 月 27 日生效，当前版本未提前加站。179 的首末时间、班距和参考配车不可用作实际逐班记录。
- 两城按 K 选择车头或倒车入位。车身四角必须全部进入车位，车身方向偏差不超过 12 度，留出 4 厘米余量，速度低于 0.045 米每秒保持 0.72 秒。M102 斜坡边界按车身倾角注入，尚无实际多层车库。
- 已用隔离的浏览器预览验证。地图选 B3，步行后按 F，界面显示 179、B3、1/24 和开门。文礼 BNL-02 手动车头入位越线后修正并驻车，刷新保持。用 2.2.1 旧版在南大，两份新版分别停 BNL-01 和 BNL-03。先关两个新版再退出旧版，重开使用 BNL-03。单文件版由预览加载，在文礼 B4 上 199 路，实际进入第 2/27 站，切图后深圳 CLD-03 仍驻车。未断开系统网络，未做 90 分钟稳定性或触屏验收。

### 如何复测

1. qa/v230/baseline.json 记录地图快照、完整提交号、两城合成测试存档和同机位执行命令。切回旧版时用站点历史版本 25 或在隔离目录读取该提交，保留现有存档。原版回归输出和截图在同级目录。
2. node audit-island.mjs 输出 dist/validation/roads.json.gz 和 bus.json.gz。道路权限标签依次为 motor 一般车、walk 步行、bus 公交、restricted 受限、unknown 待查。以原始记录行号关联，地图 POI 仅是定位候选。基础同坐标端点 544 处，加公交补充段后 547 处。桥隧内部按层聚合，端点连接和方向疑点还需现场核查。车道推算、足迹和程序化立面不计入实景核验。逐线台账用本地服务日分钟，缺失有效期记为空，线路类别按数字和后缀分开，未按名字推断运营性质。
3. node check-boon.mjs /tmp/cr-check dist/validation/record.json 逐段复跑，发现第一处驾驶、站台或时间差异就记录并以失败状态退出。行驶动力学按 25 毫秒分步。已验证 41 条走廊路径和 89,364 个车身边角及中段样本，检查范围为西厅模型。游戏时长含起终停站。每 100 米、每次停靠和转向前中后采样。转向按前后 12 米方向变化至少 0.36 弧度的局部峰值归组，取转向点前后各 18 米。模拟相机位于车道轨迹上方 1.97 米，非车窗实拍。
4. 确认路径变化后运行 node check-boon.mjs dist/validation，再用 RECORD=dist/validation/record.json WEBP=1 WIDTH=512 node render-sg.mjs dist/validation/frames 出图。影像和验收清单只在独立复测页加载，游戏本体和离线游戏不额外打包这些测试图。
5. npm run verify:release 执行版本回归。node verify-milestones.mjs --all 单独判断是否可宣告全部完成。当前后者应返回 2。若官方资料、地图快照或游戏规则发生改变，保留旧证据再更新对应期望值和检查依据。

## 2.3.0 · 地图选择和停车

- 首页选图后按回车进入。按 M 打开地图可切换，也可从设置中切换。新加坡和坂田独立保存进度，继续使用原站地址。旧档只在新版尚无该城市进度时导入。后台旧页不会把进度写回新版存档。
- 按 K 或打开地图中的「停车场」，选择停车场和 01 至 03 号位。支持直接停入和手动泊车。手动模式从车位前开始，S 倒车、W 前进、A 和 D 转向、空格制动。按 V 可以切换视角。也可从街道直接开进停车场。
- 根据车型长宽、朝向和整车相对车位的位置判定。车身进线、沿车位方向摆正、松开油门并保持静止约 0.72 秒后驻车。F 上下车，K 解除驻车后正常驶出。更换地图或重开时保留车位。公交车及载客中的出租车不允许使用小客车位。
- 目前新加坡 10 处、深圳 7 处，共 51 个 3.25 × 6.4 米的模拟车位。仅按游戏空地、周边道路、碰撞和渲染检查选址，未核实实际停车设施、收费和空位。在线和下载的离线文件分属不同浏览器存储环境，不会自动互通存档。

## 新加坡 · 资料与比例

### 区划、道路走查与高度来源

#### 街面投影与桥梁

2.7.0 在[樟宜机场巴士](https://www.changiairport.com/en/at-changi/transport-and-directions/getting-to-changi-airport.html?linkedListSection=bus)相关的 12 个游戏方向上，保留 95029 至 95129 站序，从 T1 Basement Drive 沿同一路网出口驶往 Airport Boulevard 和 T2 North Link。按同版 OSM 的路段编号 40403、11386、40398、40399、61228、139777 重接，剔除原轨迹跳往 T1 Departure Crescent 的短接。机场页面用于核对服务航站楼，车道和弯道按游戏道路估算。另在 Clementi Road 从七车道进入三车道前提前并线。在 Central Expressway 选择桥面时检查车身越界，避免错误选择旁边的窄匝道。保留修正前存档的下一站和停靠状态。

[道路节点](dist/validation/junctions.json.gz)按同一版本 OSM 的 143,584 条道路顺序记录，每行第一项为节点编号，后续为相邻编号差。逐点核对 369,049 个节点，区分 8 组十厘米取整后重合的编号。开车时在 65,213 处机动车道连接保留各方向的进口与出口，其中 64 处只经过道路中间顶点。平面交叉或两个近邻信号灯不产生额外转向。是否准许通行由独立的通行规则判断。通行例外另存于补充分支，与原始编号分开处理。

模型[高架标高](dist/sg-deck-data.js)按米制路网分段，以同一节点衔接上下游。根据[机动车道对照表](dist/validation/decks.json.gz)的 1,383 处有明确桥梁标记的交叉，考虑交角和交叠路幅，沿相邻道路传递所需高差。多数车道保留至少 5.5 米的路面高差。四条短服务道的五处交叉只按小客车估算，采用至少 2.72 米路面高差及 0.32 米板厚，参考 [LTA 停车设施净高](https://www.lta.gov.sg/content/dam/ltagov/industry_innovations/industry_matters/development_construction_resources/vehicle_parking/pdf/cop_on_vehicle_parking_provision_in_development_proposals_2019_edition.pdf#page=28)。现场限高、隧道与未标桥梁的地下层另核。不能将游戏估值用于现实通行判断。

[桥梁复测](dist/validation/deck-probes.json)在每处交叉的两层沿行车方向驱动 E 200，按三款车的最大长、宽、高包围盒及两侧后视镜检查实体三角面。采样间距约半米，按方向重放直段，在拼缝处分别从两侧检验。把车辆正上方宽 2.56 米的空间与上层道路、桥墩、梁底比较。普通交叉检查 4.5 米的净空。标为小客车通道的五处另验 2.2 米净空、跟车相机和巴士前后端。2026 年 12 月 20 日版本有 6,331 次分段试驾，未发现跳层或车身碰撞。所有行驶里程、时间和碰撞记录均来自游戏。未标明层级的交叉和逐车道转向另验。

游戏按街区生成 512 米见方的光照图。建筑退台、桥梁、轨道与有盖天桥在同一光线方向上比较高度，桥下的阴影不会直接涂到桥上。白天和黄昏按背景中的光源方向估算，夜间使用较弱的遮蔽。仅在视点离开中心范围或切换时段时重建。地形、树冠与动态物体没有全场景投影。深圳仍使用原有的固定阴影图。

[天桥和楼梯](dist/sg-walk-data.js)依据同版 OSM 步行道和自行车道。逐节点匹配 2,162 个桥段，6 段标为禁止步行。结合车道宽度与标高，按相接桥面分组计算净空。[对照表](dist/validation/footbridges.json.gz)记录原始编号、层级、桥面厘米高度、4,033 处与路幅相交的分段，以及未通过坡度、接续或避障检查的楼梯候选。模型接入 770 段楼梯，按地图中的台阶数或约 16.4 厘米一级估算。位置有十厘米量化误差，未核实无障碍通行。

例如[港湾有盖天桥](https://www.openstreetmap.org/way/46671394)沿 Telok Blangah Road 两侧车道之间跨越，位于 West Coast Highway 下方。[北侧楼梯](https://www.openstreetmap.org/way/166563023)接到短平台，[另一侧楼梯](https://www.openstreetmap.org/way/681732972)标记为 44 级。根据两个高架路幅及行人净空，模型取步道高 6.32 米，高架路面高 11 米。标高、梁宽与墩位是模拟参数。相邻图层过渡从邻接路段逐渐抬升，仍保留原来与地面路口衔接的坡度限制。桥墩和栏杆在道路与有盖通道周围让出净空。此处复测只覆盖指定几何、步行与行驶测试，其他交汇处的现场通行状况需另核。

#### 地下道路、出口与换乘

[道路纵断面](dist/sg-tunnel-data.js)和[层间约束](dist/validation/tunnels.json.gz)沿用同版 OSM 节点。在 1,141 条隧道路段及相连的地面坡道上分段建模，含 2,171 条标高曲线。标注地下交叉的 650 处中，648 处分层，2 处为同层匝道收口。相邻路面按道路等级预留至少 5.72、5.06 或 2.72 米。开口处按路面坡度裁去地形与水面，保留跨越洞口的道路。[山景连路](https://www.ura.gov.sg/land-planning/master-plan/master-plan-2025/regional-plans/west/more-convenient-and-connected-homes/)上方绿化和坎贝拉连路的行人平台单独抬高。名胜世界及兀兰的 B1 使用各自的车道模型。

隧道照明、射流风机、车道控制灯和消防设施参考[陆交局资料](https://www.lta.gov.sg/content/ltagov/en/getting_around/driving_in_singapore/road_tunnel_operations_safety.html)。设施位置、纵坡、车道间距与净空均为游戏估算。出口预告[机位](dist/validation/tunnel-signs/cameras.json)同目录保存 12 处地下预告与 KPE 9A 坡外预告的游戏画面，距离由路网测算。[行车复测](dist/validation/tunnel-probes.json)检查了 71,683 个车身姿态。[相机复测](dist/validation/tunnel-views.json)比对衬墙、洞口、顶板与设备，共 161,385 个跟车视点。在不能容纳车外镜头的 1,954 个位置临时切换到车内，玩家设置不变。

[站台复测](dist/validation/grade-stops.json)含 10 站、77 次停靠。樟宜机场 T1、T3 及万礼的 Opp Bird Paradise、Singapore Zoo 在模型地下层。根据 [24 路站序](https://www.sbstransit.com.sg/Service/BusService?ServiceNo=24&ServiceType=Basic)及 [OSM 路线 1147957](https://www.openstreetmap.org/relation/1147957)，T4 Crescent 通过环形匝道接 Airport Boulevard。95159 在 T4 Underpass 上方。另按 [43e](https://travelguide.simplygo.com.sg/Bus/Info/43e) 从 KPE 接回 Airport Road，红山和兀兰的进出站改用各自的匝道及站内环路。

[138 路](https://www.sbstransit.com.sg/Service/BusService?ServiceNo=138)、138A、927 参考 OSM 关系 1153653、12980655、2352583，从 Mandai Lake Road 经[万礼站位 410467290](https://www.openstreetmap.org/node/410467290)停靠 48111。该点与原公交站位相距约 133 米。保留原坐标，按道路及较新的站点要素推定车门旁的候车位置。车道宽度与[平行服务道 1501287875](https://www.openstreetmap.org/way/1501287875)重叠，模型将服务道的两个非路口弯点向外侧偏移约 7.4 和 6.4 米，两端接点保持不变。此项与站台位置均待现场复核。

#### 规划区与道路

以 URA 2019 无海域边界 332 个分区、374 个多边形及其内环为准，按厘米储存相邻点差。地图检索支持分区名和代码。跨区道路按交点拆分，沿边界时使用排序在前的分区代码。区划只供查找和统计，不会自动放开车道或把车辆传送到分区中心。按此口径 The Hive、ADM 与 Gaia 所在的是 Murai（WCSZ01）。

[覆盖表](dist/validation/areas.json)按与交接清单相同的开放道路分类汇总，另列边界外部分。三款车各自按单行方向及双向分别驶过全部路面直段。每段以 30 km/h 入段并按当前车型、路宽和坡高模拟，到端点停测。遇到阻挡、穿入实体或相对预期路面差超过 5 厘米即报错。这项测量不包含下一段的转向，不赋予现实中的通行权。无道路或建筑时不计算比例。入口总数是原清单中的候选点，其中 26,242 个仍缺通行方式。路牌分别记录候选、已安装、已对照实景的数量。建筑按最大三角形的重心归区，标注高度与两类层数换算、模型估算分列。

重建时用下文同版 PBF 与 HDB 数据。交接数据中没有原始编号，`build-sg.py` 的 `--lineage` 模式逐条比对原有道路和每栋建筑的轮廓、用途、楼高与底高，全部一致才导出[来源索引](dist/validation/lineage.json.gz)。负号表示 OSM 多边形关系。建模后的净空调整不改变来源分类。以下命令在本游戏目录执行，`$work` 指向独立的原始数据与临时结果目录。重新生成的文件须单独复核。

#### 建筑分层与估高排序

2.7.0 以原始 86,194 个估高轮廓为基准。在开放道路上按不超过 45 米的间距及 21,982 个路口共布设 264,407 个视点，从路面上方 1.67 米处每 3° 向四周搜索 168 米。按最近立面、仰角、距离、路口与面积加权，[排序表](dist/validation/visibility.json.gz)有 78,127 个非零分，另有 8,067 个未命中。零分可能是遮挡、已由手工模型代替或采样遗漏。位置和道路索引用来复测，分数不代表现实人流。

[分层修正](dist/sg/volumes.bin)另存 2,088 条记录。按楼号与街名唯一匹配 HDB 增补 37 栋。用 OSM 的建筑分部裁到原轮廓内，按不同高度合并为 3,256 段楼体，保留内院。覆盖面积至少 90% 且未与原标注高度显著冲突才视为完整。原估高项中有 750 栋获得完整分部信息，84 栋仅补局部，后者仍归估算。[港湾地铁站 823789587](https://www.openstreetmap.org/way/823789587) 标有 `underground=yes`，排除地面外墙，保留巴士转换站。[修正依据](dist/validation/volume-sources.json.gz)列出组屋楼号与街道或分部的 OSM 编号、覆盖率及高度来源。其高度单位为分米。

地面 124,292 栋中 2,903 栋有标注高度，35,941 栋按层数换算（OSM 24,040 栋、HDB 11,901 栋），42 栋混合使用高度与层数，85,406 栋仍靠用途和轮廓估算。独立实测确认 0 栋。楼层间距与屋面厚度是美术参数。分部层高按用途取约 3.05–4.5 米，商场底层取约 4.85–5.4 米，住宅与办公塔楼单独计算。

商场裙楼和塔楼分开建模。参考 [VivoCity 物业档案](https://links.sgx.com/FileOpen/20260630-MPACT_Annual%20Report%202025_26.ashx?App=Announcement&FileID=894759#page=50)、[ION Orchard 估值报告](https://investor.cict.com.sg/newsroom/20241009_064025_C38U_XSI60LEELVH8CTUA.4.pdf#page=99)、[Jurong Point](https://www.linkreit.com/en/business/properties/jurong-point/)、[Wisma Atria](https://www.starhillglobalreit.com/wisma-atria.html)、[Ngee Ann City](https://www.starhillglobalreit.com/ngee-ann-city.html) 与 [Marina Square 历史资料](https://links.sgx.com/FileOpen/SLL%20Offeree%20Document%2019%20Dec%2017.ashx?AnncID=ESMHLAV86VB1V6QS&App=ArchiveAnnouncement&FileID=482492#page=74)。地上、地下、附楼的层数口径不同，模型只按地面以上外轮廓表达。入口和商户另行核验。

```sh
node compile-areas.mjs "$work/zones.geojson" "$work/areas.bin"
python3 build-sg.py "$work" --lineage "$work/lineage.json.gz"
python3 extract-movements.py "$work/sg-261216.osm.pbf" "$work/movements.json.gz"
node compile-junctions.mjs "$work"
node compile-decks.mjs "$work"
# 复核并接入桥梁标高后再算隧道标高，楼梯和车行复测读取两者。
node compile-tunnels.mjs "$work"
node check-junctions.mjs
python3 extract-spans.py "$work/sg-261216.osm.pbf" "$work/walkways.json.gz"
node compile-spans.mjs "$work"
node audit-decks.mjs "$work/deck-probes.json"
node audit-tunnels.mjs "$work/tunnel-probes.json"
node audit-tunnel-views.mjs "$work/tunnel-views.json"
node check-grade-stops.mjs "$work/grade-stops.json"
WIDTH=840 RECORD=dist/validation/tunnel-signs/cameras.json node render-sg.mjs "$work/tunnel-signs"
node check-spans.mjs
node audit-heights.mjs "$work/visibility.json.gz"
python3 compile-volumes.py "$work" --pbf "$work/sg-261216.osm.pbf"
# 复核生成物和来源表，与 dist/sg 和 dist/validation 对照后再验证游戏实际载入的文件。
node check-heights.mjs
for car in e200 carrera jazz; do
  node audit-pavement.mjs "$work/pavement-$car.json" "$car"
done
node audit-areas.mjs "$work"
node check-coverage.mjs
```

### 底图与署名

- 基础地理数据来自 [© OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，[Geofabrik 区域提取](https://download.geofabrik.de/asia/malaysia-singapore-brunei.html) 的源数据时间戳为 2026-12-16 21:21:18 UTC。整理后的道路、建筑、海岸、地点、线路匹配等衍生数据库以 [ODbL 1.0](https://opendatacommons.org/licenses/odbl/1-0/) 提供，见新加坡设置下方的下载入口。所有 bin 文件均为 gzip JSON。渲染器和美术程序独立于地理数据库。
- 区划取自 [URA Master Plan 2019 Subzone Boundary](https://data.gov.sg/datasets/d_8594ae9ff96d0c708bc2af633048edfb/view) 的 332 个分区。[HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) 中的街道、组屋编号和最高层数用于补充模型。资料适用 [Singapore Open Data Licence](https://data.gov.sg/open-data-licence)。HDB 记录以缩写规范化后的街名、楼号匹配，有潜在同名或附属楼误差。
- 以东经 103.82°、北纬 1.35° 为局部原点，x 向东，z 向南。经度每度 111290 米，纬度每度 110575 米。路网、建筑位置、相机、车速均以米和秒为单位，无驾驶里程压缩。原始道路和建筑坐标量化到 0.1 米，图形按 240 米网格动态加载。47 个海岸多边形包含本岛和部分离岛，不能当作行政岛屿数量或官方国土面积。
- 143584 条道路要素包含分段、连接道、服务道和部分步行街，共有 4683 个名称。道路未逐条实测，桥隧、坡度、车行权限、车道、树木和地形做过简化。原始建筑轮廓 124293 个，2849 个取标注高度，23386 个依据 OSM 层数，11864 个参考 HDB 层数，86194 个按用途和尺寸等估算。分层修正后的数量见上文。手工地标替换附近部分普通楼体，外立面、窗格和商户标识按场景生成。地点库 26210 条，不代表同样数量的可入内建筑。
- 滨海湾金沙、艺术科学博物馆、鱼尾狮、摩天轮、滨海湾花园、星耀樟宜、樟宜控制塔、NUS University Town、NTU The Hive 和 ADM、圣淘沙 SkyHelix 和巴拉湾吊桥等为定制外观。网格基于地图轮廓与位置，[CNA](https://infographics.channelnewsasia.com/jewel-changi-airport/index.html) 提供星耀樟宜穹顶外尺寸参考。视点可能高于地面或在水面上，按 F 切换到附近道路。校园建筑和商业建筑均未开放室内。
- 公交资料取自 [SG Bus Data](https://github.com/cheeaun/sgbusdata) 提供的站点、线路、站序和形状数据，原始来源包括 LTA、OneMap 和 OpenStreetMap。采集快照包含 5212 个站点（含本轮补录的 2 站）、605 个编号及变体、802 组方向。游戏排除 4 个新山站点，并将 160 和 950 的跨境循环线拆为境内去程和返程，保留 5208 个站点和 804 个方向。7841 组境内相邻站点中，7817 组有通用道路匹配，特殊路径按线路、方向和区间单独覆盖。之前 31 个缺少路径的区间已补齐，保留使用官方轨迹的路段。大站可能使用交通枢纽中心坐标，手动开门以车道停靠位置为准。路线、乘客、调度、到站时间和车费为模拟，不表示实时运营情况。
- 蓝色出租车参考 [Toyota Prius](https://i.i-sgcm.com/new_cars/cars/11829/brochures/brochure_20181024032745.pdf) 外形及 [ComfortDelGro](https://zig.live/a-look-at-how-comfortdelgro-taxi-has-evolved-through-the-decades/) 涂装，绿色单层巴士参考 [MAN A22](https://landtransportguru.net/man-a22-euro-6/)。内饰和动力均为近似。均右舵，路面靠左。搭乘时可以暂停，在驾驶模式用 T 操作车门。出租车路边停稳后按 T 接客，按 M 查看目的地和路线。

## 2.2.1 兀兰换乘与地面站场

- 兀兰综合交通枢纽（46009、46008）单独处理地下通道。47009 临时总站仍在地面。位置参考 [SMRT 周边图](https://journey.smrt.com.sg/static/journey/img/Woodlands%20Integrated%20Transport%20Hub_Go-To%20Map.pdf)，站台排序与候车区参考 SMRT 开站资料的[站厅平面图](https://landtransportguru.net/web/wp-content/uploads/2021/06/WITH-Brochure-2-2048x1448.jpg)，具体线路同时对照[站台及出入口资料](https://landtransportguru.net/woodlands-integrated-transport-hub/)。资料里有开站时的旧线路安排，未据此恢复停运线路或采用旧时刻。外观参考[站内玻璃屏及候车区](https://landtransportguru.net/web/wp-content/uploads/2021/06/Woodlands-ITH-Interior-Jun21-27.jpg)。游戏不包含来源照片。
- 站台 B1 至 B7、B9 至 B14 共 13 个上客位置。39 个线路号中，911、912、913 在枢纽内分两个方向停靠。169、169A、169B 从 B2 出发，960 和 960e 从 B14 出发。B10 出发的 161、168、168A 经内部通道从东侧离开。通道按地图中心线与实际坡道方向生成，站台在车道上的精确位置、地下深度 7.2 米、开口和净空均为估算。游戏校验 42 次停车与建模站台中心相差最多约 1 米，不能据此推断模型与实地的偏差。地下与地面分层渲染，坡道口会切换视野。
- 地面站场按同版 OSM 的 24 个 bus_station 区域铺装。补充的 sg-aprons.js 与 sg-wood-data.js 以 ODbL 1.0 提供。后者优先于原线路匹配数据，包含按方向匹配的 74 个区间，按站序记录坐标数组、正负长度及上车站台号。坐标以分米计，正长度表示从该段起点出发的地下路程，负长度表示向该段终点驶入的地下路程，单位米。
- 直接打开 `?city=sg&bus=169A&stop=0&time=day` 或 `?city=sg&bus=960e&stop=0&time=day` 体验两个出口。行程默认自由出发，按 5 可选择明确的发车时刻。带有地点或公交的分享链接会改变该城市的续玩位置。

## 2.2.0 新加坡

### 道路与街景

- 在基础路网之外增加 479 段允许公交驶入的道路，为避免私家车误入，新增路段不供出租车规划。对 18 个枢纽的 479 次进出站重算路径。这两项分别统计地图要素和公交行程。19 个楼体按通道切开底层，内部设施和净空为估算。站间匹配记录见 sg-bays-audit.json。设置页提供 ODbL 地理数据下载，除原有的 gzip JSON 外，sg-priority.js、sg-passages.js、sg-stations.js 为未混淆的静态数据模块。
- 结合 [名胜世界交通指南](https://www.rwsentosa.com/en/about/getting-here)、[巴士站资料](https://landtransportguru.net/resorts-world-sentosa-bus-terminal/) 与 [2023 年站台照片](https://commons.wikimedia.org/wiki/File:Resorts_World_Sentosa_bus_stop_12-11-2023.jpg)，按地图线路重做 123 路经过 14519 站的匝道、地下站、出站路段，地下 7.2 米为游戏估算。直接打开 `?city=sg&bus=123&stop=40&time=day` 可体验。重点区间以米记录，格式为线路号、方向、区间。95/0/0 从 905 调到 481，179/0/22 从 905 调到 627，123/0/39 从 2545 调到 2533，123/0/40 由缺失改为 1744，502/0/76 从 60 调到 91，652/0/10 从 2212 调到 1319，854e/0/23 从 3691 调到 3909。按 [854e](https://landtransportguru.net/bus854e/) 和站序沿 PIE 至 Bedok North Road。651 两处保留经过 Blk 749 的路径，旧路线轨迹与站表存在差异。
- [交通警察驾驶理论手册 B 部分](https://www.police.gov.sg/docs/spf/spf/knowledge-hub/traffic/bt-eng-24126.pdf#page=28) 第 42、43 段用于出口预告牌式样。219 个有号出口节点按来车方向与分流归为 216 组，均安装预告与确认牌，含 14 处隧道预告。预告在分流前 50 至 450 米按游戏道路长度放样，40 处预告和 73 处确认牌参考 LTA 位置。位置、颜色、牌面内容与立牌方式尚未逐处对照街景。补充排水路缘、盲道与公交站。周边车按有向道路行驶，可排队、制动、亮灯。新增车辆参考 Corolla Altis、Sienta、Atto 3、Hiace、Isuzu NHR，车牌为生成数据。信号只约束模拟车流，玩家可自由驾驶。
- 参照 [LTA 网络图](https://www.lta.gov.sg/content/ltagov/en/map/train.html)、[文礼站出口](https://journey.smrt.com.sg/journey/station_info/boon-lay/exits/) 与 [裕廊坊](https://jurongpoint.com/location)，加入 41 座高架地铁站和 42 座轻轨站、159 组出入口楼梯、文礼至裕廊坊的连廊。补回 21 段轨道地图线，累计单线长度约 38 公里。未建运行列车。楼梯和通道为外观模型。使用 `?city=sg&place=boonlay` 查看。
- [国大](https://nus.edu.sg/research/)、[中央图书馆](https://www.nus.edu.sg/nuslibraries/spaces/our-libraries/central-library)、[南大 Gaia](https://www.ntu.edu.sg/business/news-events/news/story-detail/welcome-to-gaia) 和 [华裔馆](https://www.ntu.edu.sg/chc/contact-us) 的外观参考校方资料。补充校园入口并调整 95、179 的 12 处候车设施。新加坡河至莱佛士坊包括浮尔顿酒店、One Fullerton、加文纳桥、桥北与河岸部分店屋、大华银行大厦等。参照 [URA 浮尔顿大厦](https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/071-fltbdg/)、[浮尔顿历史建筑群](https://www.fullertonhotels.com/the-fullerton-heritage-singapore/about-us)、[URA 桥梁资料](https://www.ura.gov.sg/conservation/find-a-building/conservation-portal/073-sbrg/)、[UOB](https://www.uob.com.sg/gallery/reachingforthesky.html)。立面、材质和周围植被为程序建模。参考照片没有打包进游戏。

### 发车与车辆

- 按 5 查看逐班时刻，新增 925A、502A、142A、302A、241A、138M、851e、960e、188e、457、169A、169B，合计 56 个编号、103 个方向。普通工作日 463 班，周六 89 班，周日和公共假日 74 班。每个班次都按其运营日单独计算。工作日 184 班可核到车型，153 班参考线路配车，122 班参考实拍，169A、169B 的 4 班只能用相同层数的车型代替。周末 13 班有逐班车型。特殊调度日不沿用普通班次的具体配车。95、179、123 仍只提供有依据的运营时间或班距，途经站时间及附近巴士出现时间由游戏推算。
- 逐班证据、站序与时间窗口见 sg-calendar-data.json。校核 [646](https://landtransportguru.net/bus646/)、[97e 返程](https://travelguide.simplygo.com.sg/Bus/Info/97e/Return)、[10e](https://go-aheadsingapore.com/bus-services/service-10e/)。646 修正到 07:23 的班次没有可对应的逐班车型。10e 参考现运营商线路实拍，不能推断到每辆车。97e 和 960e 返程区分不载客起点与首个载客站，502A 从第二站上客。142A 暂不计中途始发班次，302A 不使用未能与配车表对应的额外时刻。
- [LTA 2026 年 12 月 24 日和 31 日调整](https://www.lta.gov.sg/content/dam/ltagov/Interactive_map/pdf/XmasNYEve_OpHrAdjustmentPM_20261224.pdf) 涉及游戏内 59 个方向，26 个有明确时刻，32 个只有时段，另一个仅列末班。临时运营时段不拆分成虚构的逐班时刻。所有资料均为采集快照。

## 2.1.0 路段、街景与公交证据（历史记录，更新项见上文）

- 本轮复用相同时间的 [Geofabrik 地图快照](https://download.geofabrik.de/asia/malaysia-singapore-brunei/malaysia-singapore-brunei-261216.osm.pbf)。143583 段道路匹配到补充属性，含 77937 段限速、41891 段转向车道、2952 段公交车道、1946 段目的地记录。属性可重叠。数字表示资料覆盖，不表示每处都有路牌或逐一核验了实物位置。支柱、牌面高度与摆位根据车道和分岔推算。标线和配色参考 [LTA 驾驶规则](https://onemotoring.lta.gov.sg/content/onemotoring/home/driving/road_safety_and_vehicle_rules/driving-rules.html) 和 [公交优先措施](https://www.lta.gov.sg/content/ltagov/en/who_we_are/our_work/public_transport_system/bus/bus_priority_schemes.html)。
- 补充数据匹配 120864 个建筑轮廓，约 31001 栋在近景使用店屋、组屋、商业裙楼、学校、停车楼等增强立面。按 [URA 店屋结构资料](https://www.ura.gov.sg/conservation/conservation-resources/understanding-the-shophouse/) 及地址和业态推断。立面、招牌位置、橱窗和夜间灯光是游戏模型。17476 组步行和自行车道、268 组高架轨道来自地图线形，离地高度简化。
- 对 141 个方向的 [LTA 站表](https://www.lta.gov.sg/map/busService/bus_route_xml/673.xml) 与官方路线核对。按 [12 月 13 日新增站点](https://landtransportguru.net/event/new-bs-sumang-lane-dec26/) 调整 Sumang Lane，含 104、382A、382G、382W 和 673。382A 以该日读取的 LTA 短线数据为准。另对 72 个方向仅比对缺失的区间。用 [LTA KML](https://www.lta.gov.sg/map/busService/bus_route_kml/673-1.kml) 约束道路匹配，177 个区间改走更符合走向的道路，77 个区间沿轨迹行驶，保留疑点清单。附加键为线路号、方向数组下标、区间下标，用斜杠分隔。高架层级、车道及地下交通枢纽仍有偏差。
- [SG Bus Data 首末班](https://data.busrouter.sg/v1/firstlast.min.json) 补充常规线路，LTA XML 优先。71 个方向有分时班距，95 路按 [SBS Transit](https://www.sbstransit.com.sg/Service/BusService?Dir=1&ServiceNo=95&ServiceType=Basic) 修正。只有明确列出始发时刻的 44 个线路号在游戏中开放逐班选择，共 88 个方向和 314 个工作日发车时间。时刻来自各线路的 Land Transport Guru 文章，例如 [646](https://landtransportguru.net/bus646/)、[660](https://landtransportguru.net/bus660/)、[10e](https://landtransportguru.net/bus10e/)。660 及 660M 按 [SBS Transit 首站时间窗口](https://www.sbstransit.com.sg/Service/BusService?Dir=1&ServiceNo=660&ServiceType=Non-Basic) 与运营资料交叉核对。646 去程、10e 去程和 97e 返程与 SgWiki 的时刻存在一至两分钟差异，界面保留待复核标记。起点小时、分钟使用新加坡当地时间。公共假日按 MOM [2026](https://www.mom.gov.sg/newsroom/press-releases/2025/0616-public-holidays-for-2026) 及 [2027](https://www.mom.gov.sg/newsroom/press-releases/2026/0618-public-holidays-for-2027) 日历处理。区间行驶和停靠根据首末班进程、旅行时间、道路条件模拟。
- 605 个线路号与变体取自 [SgWiki 公开配车资料](https://sgwiki.com/wiki/Bus_Deployments_by_Service) 和 Land Transport Guru 实拍。每个编号在 sg-assignments.js 保留来源。逐班可选的 314 班中，110 班可按车牌记录关联到具体车型，82 班按线路配车、113 班按同运营商线路实拍匹配，10e 的 9 班只确认双层，以 B9TL 模拟。仅 11 个编号双向每班均有车型记录。所有记录是公开快照，无法保证现场调车。未校准的社区时刻表保留在源文件中，不用于生成额外发车次数。
- 车体按新加坡实车参考绘制。[Volvo B9TL](https://landtransportguru.net/volvo-b9tl-wright/)、[MAN A95](https://landtransportguru.net/man-a95/)、[A95 三门](https://landtransportguru.net/man-a95-euro-6-3-door/)、[Citaro](https://landtransportguru.net/mercedes-benz-citaro/)、[Scania K230UB](https://landtransportguru.net/scania-k230ub/)、[Zhongtong N12](https://landtransportguru.net/zhongtong-lck6126evg-lta-production-batch/)、[BYD B12](https://landtransportguru.net/byd-bc12a04/) 和原 MAN A22。车牌为示例，方向盘、标志与部分仪表按车型变化，驾驶台基础结构复用，轴距、灯组和内饰为近似。
- 进入新加坡按 5，选「逐班时刻」或「逐班配车」。在首站选时刻后点驾驶或搭乘。按所选班次跳至可运营日发车前六秒。搭乘自动发车，手动驾驶由 T 控制车门。点击右上时钟可恢复当前时间。自由出发允许任意时段、任意非终点站上车。

## 重新生成和校验

生产部署仅需 dist。重新生成地理数据时使用 Python 3、osmium、numpy、shapely、scipy、mapbox_earcut、polyline。原始资料放在单独工作目录，下载 Geofabrik Malaysia-Singapore-Brunei PBF 为 full.osm.pbf，另备以上 URA GeoJSON 和 HDB CSV 为 zones.geojson 与 hdb.csv。将 https://data.busrouter.sg/v1/ 下的 stops.min.json、services.min.json、routes.min.json 分别保存为 stops.json、services.json、routes.json。只使用自己从原始 PBF 生成的中间文件。

1. 在工作目录下建 whole 子目录，从其中执行 `python3 /path/to/extract-sg.py ../full.osm.pbf`。
2. 在项目目录执行 `python3 build-sg.py /path/to/workdir` 和 `python3 sg-links.py`。原始数据更新后数量与匹配结果可能改变。
3. 2.1.0 的补充数据可独立更新。将同版地图命名为 map.pbf，移走其他版本的 street-features.dat 缓存，执行 `python3 sg-street-data.py DATA_DIR`。公交资料还需要 Python 的 lxml 与 BeautifulSoup。将 SgWiki 分类页面保存成对应页面名称加 .html，线路文章按 bus 加编号保存。依次执行 `python3 build-assignments.py WIKI_DIR DATA_DIR`、`python3 build-schedules.py DATA_DIR`、`python3 sg-align.py DATA_DIR`。脚本开头列明输入，时刻和线路数据均为构建产物，游戏不依赖这些网站在线可用。刷新源数据前先核对新站、时刻冲突和线路编号变化。
4. 在 sg-align.py 完成后执行 `python3 sg-bays.py DATA_DIR`、`python3 sg-underpass.py`、`python3 extract-stations.py DATA_DIR` 和 `python3 sg-calendar.py`。地理数据使用 Shapely 2 与本地生成的 street-features.dat。时刻脚本默认使用仓库内的核对结果，也可传入带 evidence.json、eve.json 和 lta加线路号.xml 的目录。更新时须先核对窗口、首发站与车型。运行 `node check-singapore.mjs` 检查修改后的站间路径、通道、出口与车流。
5. 地面站场由 `python3 extract-sg-aprons.py DATA_DIR` 生成，使用 Shapely 2.1 和 GEOS 3.10 或更高版本。兀兰区间在 sg-bays.py 之后执行 `python3 sg-wood.py`。地图升级后重新核对车道编号和端点，不能直接沿用旧编号。运行 `node check-woodlands.mjs` 验证站台、坡道与净空，`node check-road-index.mjs` 对照附近道路的结果。30 米网格仅缓存近处的候选路段，超过 24 米或没有合适道路时执行原范围检索。
6. 运行 `node check-sg.mjs` 检查线路、停靠和出租车。测试覆盖所有方向、26960 个站序位置的开关门，以及 95、179、199、36 和 123 双向的全程搭乘。实际路线的不同时段和所有道路碰撞没有逐段验证。运行 `node render-sg.mjs /tmp/views bay nus ntu sentosa changi` 可预览场景。
7. 运行 `node check-dispatch.mjs --network` 验证全部可选班次发车、节假日、运营商和车型，并逐方向跑完全线。
8. 运行 `node check-retail.mjs`、`node check-cloud.mjs`、`node check-journey.mjs`、`node check-launch.mjs` 校验深圳商铺、通行、存档及加速。运行 `node offline.mjs /path/to/Carrick-Reality-2.4.0-Offline.html` 打包单文件版。离线版使用内嵌资源，需支持 DecompressionStream 和 WebAssembly 的现代浏览器，存档依赖浏览器对本地文件存储的支持。

# 深圳 · 坂田街道｜三维漫游与模型说明

2026 年 12 月 18 日 · 1.17.0

## 1.17.0 商业街与楼层

天安云谷现有 43 个商业网点。地图上的商铺支持店名、常用简称、楼栋和铺号。二楼云平台可沿 3 栋 B 座东侧的模拟楼梯到达四楼。半地下网点按临街面接入，11 栋负一层按下沉广场接入。楼层标签对应公开地址，通路、橱窗、门牌、楼梯及临街顺序为游戏内拟合。不能逐一确认当日营业、迁址及铺位分隔。原有商超内部保持不变。

- [招商银行](https://www.amap.com/place/B0FFK1JNKR)、[平安银行](https://www.amap.com/place/B0FFLOWNRR)、[工商银行](https://www.amap.com/place/B0K09A1Y5U)、[银行网点参考](https://jt.dushiquan.net/shenzhen/station_3994/zb/14.html)、[建设银行](https://sz.city8.com/financial/861mre70e8y7bfe715)。
- [木屋烧烤官网两店名录](https://www.muwubbq.com/)、[云谷二店](https://www.amap.com/place/B0H2PUP2J8)、[79号渔船](https://gs.ctrip.com/html5/you/foods/fooddetail/26/134822620.html)、[八合里](https://www.amap.com/place/B0FFHKX3WR)。
- 其他新增餐饮参考开饭喇深圳地址，龙发鸡煲 r10903913，鸟鹏连锁编号 10049809，农耕记 r5719752，费大厨 r10763639，韩欢喜 r9635104，林里 r9526683，喜姐 r5729739，库迪连锁编号 10028318，煲珠公 10028265。地址冲突的铺位不作为本次新增点。

## 1.16.0 路网核查与天安云谷

### 道路

按 M 放大地图可查看路尽头。在「设置 → 关于 Carrick Reality」打开[核查图](dist/access.html)，按路名、道路编号、端点编号或类型筛选并导出 CSV。在线版可从核查图回到游戏中该段路的车道。过短的边界残段改用与之相接的路口。离线 HTML 内也打包核查图，打开为独立页面，保留查询和 CSV 功能。

- 按游戏中的米制道路中心线、共用节点及标高计算连接度，边界点按覆盖多边形的 5.5 厘米容差识别。1.15.0 的 355 个单端点中，139 个为边界截口，216 个在图内。22 个图内端点完成连接或坐标、标高校正，包含同一段路的两端，不能解读为 22 条新路。保留 194 个图内单端点，其中内部路 95、居住区街巷 59、未分级道路 38、城市支路 2。其余几何调校含桥墩、匝道、路肩和建筑转角。最短街巷、路侧空间不足处只画地图标志。
- 1,339 段合计约 350.4 公里。主体无向连通分量含 1,270 段。其余 69 段分成 31 组，每组均触及边界。检查范围不含区外路网，未将隔离带、桥下平面交叉和同位置隧道强行接通。按游戏地形补了一条工业区内部回转通道，五和大道旁原本孤立的园区道路用一条模拟通道接出。
- 龙岗区建筑工务署发布的[坂兴路](https://www.lg.gov.cn/lgjzgwj/gkmlpt/content/12/12855/post_12855718.html)和[思诚路、求索路](https://www.lg.gov.cn/bmzz/jzgwj/xxgk/qt/gzdt/content/post_12924734.html)通车资料用于核对连接关系、车道数和限速。坂兴路东端原来与近侧车道重叠，此次将其接点合并。思诚路、求索路均按双向四车道处理，复原到游戏中两路交接的弯道，思诚路以东未能确认的后续线形未补画。其余接点按现有道路切线和建筑留空拟合。图中未核实每一处真实门禁、实地路权、限行或单行方向，不能当作导航。
- 运行 `node audit-access.mjs road.json` 和 `CAR=4 node audit-access.mjs maybach.json`。先按间距不超过 0.95 米找可容纳车身的横断面，再沿各段中心线按间距不超过 0.46 米顺序调用游戏碰撞和桥隧高度函数，继承上一采样点的标高。边界最后半车长加半车宽单独处理。问界 M9 761,441 次、迈巴赫 S 680 761,407 次顺序采样，均未发现静态阻断。此测试不覆盖每一条车道、每个转向或随机车流。路网变更后用 `node export-access.mjs road.json` 重建核查图，并复查 22 个历史修正点。
- `node check-cloud.mjs` 对各楼梯进行双向踏步检测，从云平台检查 34 个目的地的步行连通性，用五款乘用车核验全部 355 个点位的落车位置及思诚路和求索路连接弯。另用 `node check-retail.mjs`、`node check-streets.mjs`、`node probe-network.mjs` 和 `LINES=M198 node check-bus.mjs live` 核查门店、站台和公交。测试脚本输出于本地，均无需联网。

### 天安云谷

- 参考[筑博设计](https://www.zhubo.com/work/office-and-industrial-park/119.html)、[深圳市工信局](https://gxj.sz.gov.cn/gkmlpt/content/11/11661/post_11661345.html)、[楼宇资料](https://www.parkchn.com/list-pubdate/7793.html)、[二期 6 至 8 栋规划公示](https://www.lg.gov.cn/bmzz/csgxj/xxgk/qt/tzgg/content/post_2737476.html)及[11 栋周边规划](https://www.lg.gov.cn/bmzz/csgxj/xxgk/qt/tzgg/content/post_2737640.html)。在原有轮廓上搭建退台、石材竖梃、办公塔楼和裙房。8 栋以[曼哈顿酒店的楼层记录](https://www.sz.gov.cn/attachment/1/1434/1434097/11227799.pdf#page=122)为参考，重做酒店立面和屋顶。10 栋尚无可靠定位，未单独添加。5 栋及 11 栋位置属推断。建筑面积、外墙开间、广告、标高、绿化和灯光均为近似。
- [源计划建筑师事务所的云亭图纸及照片](https://www.gooood.cn/pavilion-c-china-by-o-office-architects.htm)用于复原三座二层悬挑展厅、天窗和地面架空广场。[二期景观照明](https://www.d-arts.cn/article/article_info/key/MTIwMzg5MTA1MzCD34FlsJyscw.html)用于还原水云间剧场的弧形台阶、张拉膜和灯带。极创公园跑道及树形遮阳棚为示意。[天安集团中期业绩](https://www1.hkexnews.hk/listedco/listconews/sehk/2026/0821/2026082101366_c.pdf)中的三期施工范围用施工体量和塔吊表示，未模拟实时进度。
- 五组楼梯连接云平台、下沉广场及商业步道。下沉广场以相邻上层围合实现高差，未开挖整块地形。6 栋 [M1 乐读书房](https://www.szreading.org.cn/newsinfo/6087291.html)可步行进入，和[3 栋 D 座三楼的少儿分馆](https://www.szlglib.com.cn/information/856)分别表现。店面以橱窗、柜台和招牌为主，其他楼层、屋顶、封闭连廊和剧院内部未开放。实际客户动线、临时围挡及营业状态无法逐铺确认。
- 27 个商业网点使用公开地址按楼栋和楼层布置。主入口具体顺序、朝向和装修为模拟，出现在半地下的银行与餐饮店使用地面层等效入口。资料中的铺号有冲突时不重复占用。依据包括[兴业银行](https://m.cib.com.cn/branch/ShenZhen/outlets/)、[招商银行](https://www.amap.com/place/B0FFK1JNKR)、[阿嬷手作](https://www.amap.com/place/B0JRJMAVQC)、[星巴克](https://www.amap.com/place/B0FFGIKOOW)、[CoCo](https://ditu.amap.com/place/B0G1BY92VL)、[海王星辰](https://www.amap.com/place/B0FFIN3ON0)、[屈臣氏](https://wjw.sz.gov.cn/attachment/1/1708/1708617/12755943.pdf#page=11)、[纵横国际影城](https://www.sz.gov.cn/attachment/1/1708/1708618/12756243.pdf#page=17)与[政务服务分中心](https://www.lg.gov.cn/xxgk/ztzl/btgjhjq/yzfw/content/post_12477657.html)。
- 二期可查[4 栋肯德基](https://m.bendibao.com/wangdian/dian/5633135.shtm)、[喜家德](https://www.amap.com/place/B0FFMHQC4O)、[喜茶](https://www.trip.com/restaurant/china/shenzhen/detail/restaurant-30974081/)、[Manner](https://www.openrice.com.cn/zh/shenzhen/restaurants?chainId=10028212)、[八合里](https://www.amap.com/place/B0FFHKX3WR)、[海底捞](https://m.bendibao.com/wangdian/dian/5788637.shtm)、[三清一味](https://www.amap.com/place/B0KG7Z8YZB)、[新辣宴](https://www.amap.com/place/B0I3LU0AN5)、[木屋烧烤](https://www.amap.com/place/B0H2PUP2J8)和[11 栋肯德基](https://m.bendibao.com/wangdian/dian/5633187.shtm)。品牌和标识仅用于识别店铺。

## 1.15.0 车辆、时间与续玩

游戏和随附页面的浏览器标签为 Carrick Reality。首次进入默认驾驶迈巴赫 S 680，已有存档则在原位置继续。按 M 查看地图和快速前往，G 打开车库，H 打开设置。下方旧版说明仅记录当时功能，现版取消了自动驾驶、玩家红灯自动制动和返回出发点。公交车仍有车门联锁，路上其他车辆仍识别信号灯。路线回放程序仅用于离线测试。

- 按住左键加速，按住右键制动至停车后可倒车。按住任一鼠标按键并左右移动可转向，松开时方向回正。中键拖动转头。Shift 与加速键同时按下为小油门。数字键 1 到 6 依次对应问界、特斯拉、雷克萨斯、深圳出租、公交和迈巴赫。O 显示踏板细节。
- 车库可旋转外观、切换前后及侧面、查看内饰。选择公交后可用左右箭头按钮浏览不同车身和驾驶室，再选线路与发车站。
- 默认以设备时间换算深圳时间。支持手动调时，时间以实际速度前进。图形引擎按清晨、日间、黄昏和夜晚选择三组光照，晨昏共用一组。游戏铺满窗口，首次驾驶操作时尝试进入浏览器全屏。
- 游戏每隔约 1.6 秒及失焦、切后台、离开时写入本机浏览器。存档包括位置、朝向、车型、视角、时间设置、步行和门店状态等。重开后车辆静止。更换浏览器、不同地址、离线文件及清除站点数据会影响存档。关闭存储权限时设置页会有提示。
- 此版用米制投影和真实帧间隔，最长物理步长 10 毫秒。直线无碰撞、无坡度的 60 km/h 匀速位移计算，一分钟为 1,000 米。该校验不模拟现实拥堵、交通灯等待时长、施工、绕路等。游戏内支路与出入口含近似重建。
- 平路全油门校准目标取自[问界 M9](https://hima.auto/wenjie/m9/configuration/) 4.7 秒、[Model S Plaid](https://www.ithome.com/0/646/078.htm) 2.1 秒、[LS 500h](https://www.lexus.com.cn/models/ls/spec) 5.4 秒与[迈巴赫 S 680 4MATIC](https://www.mercedes-benz.com.cn/content/dam/mb-vehicles-data-cn/2024brochure/oct/Mercedes-Maybach-S-Class.pdf) 4.7 秒。Plaid 采用扣除第一英尺的口径，从静止开始的游戏时长约 2.36 秒。[比亚迪 e6 出租版](https://product.58che.com/280/279609/param.shtml)按额定配置和估计轮端功率计算，约 11.95 秒。公交按 70 km/h 限速。动力、悬架和声浪属模拟。

### 车辆形态参考

参考厂商尺寸、公开实拍图库及图像检索提供的画面描述。厂商标注的长宽高与轴距用于核对五辆车的车身网格，宽度不含后视镜，出租车不计加装顶灯。车窗、饰条、屏幕、座椅和灯组为程序重建。没有扫描数据，部分照片的年款、内饰选配与运营批次不同，未能逐张读取所有原片。路面背景车使用简化的轿车、旅行车、SUV 和公交模型。未将第三方图库原图嵌入游戏。

| 车辆 | 可回看的照片或图集 | 对照部位 |
| --- | --- | --- |
| 迈巴赫 S 680 | [实车外观](https://www.vegasautogallery.com/used-vehicle-2024-mercedes-benz-s-class-maybach-s-680-c-3774/)、[车身](https://uncrate.com/fr/article/mercedes-maybach-s-680-4matic-berline-2022/)、[前脸](https://mercedes-benzchinhhang.com/mercedes-maybach-s680-4matic-1457729.html)、[内饰](https://www.autohome.com.cn/cars/imgs-3665-67446-10-x/10355464.html)、[全景](https://photo.yiche.com/photo/show_4373_12500745/?style=176916) | 长后门、后侧窗、纵向格栅、立标、轮圈、双仪表和竖屏。采用香槟金与深色双色漆、棕色皮革和木饰 |
| 问界 M9 六座 | [2025 纯电 Ultra](https://www.autohome.com.cn/cars/imgs-7207-72094-1-x/12113313.html)、[六座内饰](https://photo.yiche.com/photo/show_9993_11404011/) | 蓝银分色、车顶传感器、横贯灯带、三联屏、座椅和门板 |
| Model S Plaid | [2023 实车](https://carsandbids.com/auctions/9XNQmlVx/2023-tesla-model-s-plaid)、[座舱](https://www.automobile-propre.com/articles/essai-video-tesla-model-s-plaid-accelerer-ou-discuter-il-faudra-choisir/) | 溜背、全景玻璃、半幅方向盘、悬浮横屏 |
| LS 500h 行政版 | [前侧](https://photo.yiche.com/photo/show_1996_11501627/)、[后侧](https://photo.yiche.com/photo/show_1996_11431310/)、[正面内饰](https://photo.yiche.com/photo/show_1996_8361543/?color=35479)、[2024 细节](https://www.autohome.com.cn/cars/imgs-341-66049-10-x/9491266.html) | 纺锤形格栅、灯眉、时钟、折线门饰 |
| 深圳出租 e6 | [出租版外观一](https://www.autohome.com.cn/cars/imgs-831-70469-1-x/10810216.html)、[外观二](https://www.autohome.com.cn/cars/imgs-831-70469-1-x/10810215.html)、[外观三](https://www.autohome.com.cn/cars/imgs-831-70469-1-x/10810210.html)、[同系列内饰](https://www.bitauto.com/mx/byd/byd-e6/image-9-s1004-g7-a1-p0/) | 车顶行李架、后门、双表、营运设备和蓝白涂装。加装件按深圳运营场景处理 |
| 比亚迪 K8、K7 | [深圳 K8](https://busphoto.eu/photo/431887/)、[驾驶位](https://www.evlook.com/news-27078.html)、[K7 车系](https://en.wikipedia.org/wiki/List_of_BYD_Auto_vehicles) | 驾驶台、后视镜、窗带。K7 部分内饰参考 K8 |
| 比亚迪 B7、B8 | [B7 客舱](https://m.chinabuses.org/product/buses/1778.html)、[深圳运营外观](https://www.evupdates.com/Home/Index/article_article/id/1120.html) | 浅蓝座椅、黄色扶手和低入口。B8 部分细节参考 B 系列 |
| 比亚迪 C8、C8B | [深圳 C8 驾驶台](https://www.hkitalk.net/HKiTalk2/thread-1012027-1-1.html)、[快线车辆](https://www.sohu.com/a/428436172_654270) | 高地板、长途座位、按键和黄扶手。C8B 部分驾驶台参考 C8 |
| 创维 7、8.5、10.5、11 米 | [7 米](https://www.chinabuses.org/product/buses/1971.html)、[8.5 米同系列](https://www.chinabuses.com/product/buses/17582.html)、[10.5 米](https://www.chinabuses.com/buses/2026/0512/article_119044.html)、[11 米近型](https://www.xnyauto.com/bus/27721.html) | 方向盘、控制屏、车门布局、驾驶席安全带。部分长度、前后悬与轴距来自同系列或估算 |

运行 node check-journey.mjs 复核实体车身、轴距、时间、输入与存档。node check-launch.mjs 校验动力，node check-bus.mjs 和 node check-rack.mjs 校验线路、车门与转向。node offline.mjs 构建包含资源的单文件版本。

## 1.14.0 坂田地图、沿街店面与座舱

点左上角「地图」或按 M，按地标、门店、地铁、公交和道路筛选。点列表中的定位按钮可先查看周边，点目的地名称或「前往」直达。地图支持拖动、滚轮和双指缩放。进入门店外或站台后按 F 回到附近车辆。可直接打开 `?map=1`，用 `?shop=cloud-coffee` 到天安云谷云平台，或用 `?shop=cloud-mcd` 到首层。

新增 17 处临街店面，保留两家可进入的沃尔玛。地址和楼层参考[麦当劳餐厅清单](https://www.mcdonalds.com.cn/page/giftcard-available-stores/)、[建行星巴克门店表](https://www.ccb.com/cn/html1/branch/js/subject/17/0824lzf/list_xbk.html)、[肯德基天安云谷餐厅](https://m.bendibao.com/wangdian/dian/5633135.shtm)、[1-7 BREAD](https://th.openrice.com/zh/shenzhen/r-1-7bread-%E5%9D%82%E7%94%B0-%E8%A5%BF%E5%BC%8F-%E9%BA%B5%E5%8C%85-%E8%A5%BF%E9%A4%85-r11081567)、[喜茶门店清单](https://www.yidianlife.com/xc_store.html)、[龙岗区定点药店名单](https://banshi.shenchuang.com/1512451.shtml)、[坂田天虹华为合作店](https://m.bendibao.com/wangdian/dian/5704368.shtm)和[中国银行万科城支行](https://sz.bendibao.com/wangdian/dian/5259962.shtm)。门牌不明确的铺面按所在建筑群选址，具体朝向、开间、橱窗和陈列为模拟。名单不反映实时营业状态。

问界 M9 的三联屏、Model S 的驾驶仪表和横屏、LS 500h 的混动仪表和时钟、e6 的双表与出租终端分别绘制。配置参考[鸿蒙智行](https://hima.auto/wenjie/m9-new/configuration/)、[特斯拉车主手册](https://www.tesla.cn/ownersmanual/models/zh_cn_us/GUID-29A7E205-A689-41D1-B69C-3AE821CB70E7.html)、[雷克萨斯](https://www.lexus.com.cn/models/ls/spec?from=YicheApp)、[比亚迪 e6 出租版配置](https://car.autohome.com.cn/config/spec/70469.html)及[比亚迪客车介绍](https://www.bjcv.com/node/11770)。屏幕内容按游戏路网和驾驶状态生成。键盘加速按日常市区驾驶调校，测试结果仅代表游戏手感。

`node check-launch.mjs` 记录各车起步和加速时间。`node check-retail.mjs` 检查 17 处门店和 105 个站台的步行落点与四种车型的停车位置。

## 1.13.0 天安云谷

点「天安云谷」或在地图中选择同名目的地。从云平台可经东西楼梯往返街面。「俯瞰园区」支持拖动和滚轮。按 F 回车。直达链接可用 `?place=yungu`，加 `&view=aerial` 可俯瞰，加 `&time=night` 可看夜景。

一、二期主体按[深圳市工信局的园区介绍](https://gxj.sz.gov.cn/gkmlpt/content/11/11661/post_11661345.html)选取 1 栋 A、B 座，2 栋，3 栋 A 至 D 座，4 栋、6 栋、11 栋。保留 OSM 和 GloBFP 底图轮廓。4 栋按 40 层、180 米，6 栋与 11 栋按 34 层、150 米搭建，参照[楼宇公开资料](https://www.shenzhenxiezilou.com/dashajianjie/post/760.html)。底图中 4 栋的东侧主塔位置与 11 栋对应的西侧无名轮廓按布局推定。其余高度、楼层和立面均为模拟。地图「核对数据」可点楼查看建模依据。

跨街云平台和玻璃连廊参照[筑博设计](https://www.zhubo.com/work/office-and-industrial-park/119.html)及[龙岗区政协提案答复](https://www.lg.gov.cn/bmzz/zxwyh/taxx/tadf/content/post_1690252.html)。平台标高 7.56 米，两端各 42 级台阶。花园、雕塑、铺装、店招、楼梯、连廊端点与下穿出入口按游戏行走和驾驶体验设计。写字楼内和封闭连廊仅展示外观。游戏不提供实际路线指引。

在已安装项目依赖的环境运行 `node check-cloud.mjs` 可复核楼栋、正反向步行、站台前门前往西楼梯的连通性、栏杆、水池、桥下车道和回车位置。运行 `LINES=M198 node check-bus.mjs live` 检查两方向全程。

截至 2026 年 12 月 17 日，坂田街道内可查到[龙岗华创里社区店的正式开业报道](https://www.jiemian.com/article/14183758.html)。龙岗海达和成店的[室内装修工程公示](https://4403.bidcenter.com.cn/bidinfo-17-a0f73512c37219a9ff3776c6eb11d269b3b84c6db3fcbf56.html)载明合同竣工日期为 11 月 26 日，尚未核实开业。游戏保留该处模拟门店。

## 1.12.0 沃集鲜、车辆与乘客

两家社区店各有 80 款商品，其中 50 款选用沃集鲜，优先在冷藏柜、饮料、烘焙区展示。选品参考[社区店报道](https://caifuhao.eastmoney.com/news/20260417002518109327020)、[沃集鲜商品介绍](https://www.sohu.com/a/984007387_120013927)和[南方网商品报道](https://static.nfnews.com/content/202601/08/c12062516.html)。比例是游戏设定。包装为重绘，规格、库存与标价按场景模拟，实际门店可能不同。门外使用店内场景的预渲染图，接近时玻璃门滑开，走到门槛后载入室内。两店均保留 E 键、点击入口和店内快捷入口。

车流中的轮胎按行程和车轮半径独立滚动，前轮按道路曲率偏转。按 O 可查看座舱中的脚和踏板。油门、刹车、换脚及转向灯拨杆读取物理步进后的车辆状态。自动公交使用同一套踏板动作。踏板行程和人物姿势按游戏体验设置。深圳出租的前后灯组、车标、车身饰条、窗贴和顶灯为模拟细节。人物采用四张原创成年面孔贴图与带五官轮廓的三维模型。

## 1.11.0 加载页与社区店商品

加载页采用 M198 公交主题插画。百分比按渲染器初始化、街区构建、车辆装配和首帧渲染等阶段加权计算，无法用来推算下载量或剩余秒数。首帧绘制成功后自动进入。加载失败时可以重试或切换到兼容模式。常规开局暂缓加载商店贴图和建模，打开沃尔玛菜单时预取贴图，首次进店时生成所选店铺。

华创里和海达和成各有 64 种可查看的商品，采用同一份商品清单。点击商品或价签可查看大图、品名、规格和游戏参考价。门店实物与市售商品为绘图参考，包装、货架布局、规格及售价均为游戏模拟，未读取实时库存或门店价目表。

- [华创里探店记录](https://caifuhao.eastmoney.com/news/20260403152202815111340)介绍了小绿瓶纯牛奶、泡芙、奥尔良烤鸡和炸鸡桶。
- 沃尔玛中国介绍过[社区店和自有品牌调味品](https://www.walmart.cn/newsroom/1876.html)、[抹茶甜品](https://www.walmart.cn/newsroom/1892.html)、[酸奶、板栗仁和吐司](https://www.walmart.cn/newsroom/1900.html)以及[大米和饼干](https://www.walmart.cn/newsroom/189.html)。其他包装食品和饮料参考常见市售产品。
- 粤式熟食参考[深圳其他门店的报道](https://www.sohu.com/a/1025955124_120114194)。两家门店的完整在售清单均未逐项核实。

运行 `node check-shops.mjs` 可检查两店动线、商品数量、陈列分区和点击结果。运行 `node offline.mjs` 生成内嵌资源的单文件离线版，也可将输出文件路径作为第一个参数传入。

## 1.10.0 街景和道路

此版本保留 1.9.0 的公交运行轨迹和路宽依据，在运行时叠加 2026 年新通路和建筑。底图快照及 checks.html 仍对应 1.9.0。运行时含 1,338 段道路和 16,250 个建筑轮廓。旧遥感轮廓 -343402、-343406 位于贝尔路 D 口和新广场内，运行时停用。项目自定义建筑和道路使用负编号，不冒用 OSM 标识。

| 范围 | 公开资料 | 游戏中推算的部分 |
| --- | --- | --- |
| 坂兴路 | [龙岗区通车公告](https://www.lg.gov.cn/lgjzgwj/gkmlpt/content/12/12855/post_12855718.html) 给出全长约 405 米、设计段长 387 米、双向 3 车道、限速 20 公里，坂福北路口下沉及上盖广场 | 同兴路至大道西侧车道按本地米制坐标接线，约 397 米。模拟铺面 10.3 米，东向两车道、西向一车道。下沉深度、坡长、标线和洞口位置为模拟。20 米为红线宽度 |
| 龙岗国际艺术中心 | [许可证](https://www.sz.gov.cn/attachment/1/1395/1395636/11060808.pdf) 的地上五层、最高 47 米及[深圳市政府场馆资料](https://www.sz.gov.cn/szzt2010/szwtt/wtcg/whcg/content/post_12865897.html) | 广场和大厅位置、立柱、屋面、檐口、停车口及景观依据地块和图片估计，仅做外观。原黄金山公园现名山花烂漫公园。公交站保留站表原名 |
| 坂雪岗大道沿线 | [市政工程照片](https://jt.shenchuang.com/anews/20210104/1572364.shtml) 和[慢行道与站棚](https://shenzhen.sina.com.cn/news/m/2020-11-02/detail-iiznctkc9117741.shtml) 可见 900×600 毫米铺装、绿化分隔、盲道、白栏、拱棚、彩色风雨廊。[深圳地铁 10 号线](https://www.szmc.net/szmc_m/shentieyunying/yunyingzixun/wuzhangaichengchezhinan/line10wzass/) | 分段截面、设施间距、灯杆和站棚样式按实拍选型，准确位置未核实。绿化参考[市城管局林荫道公示](https://cgj.sz.gov.cn/xsmh/szlh/gggs/content/post_12560998.html)及[花期报道](https://www.sznews.com/news/content/2026-07/03/content_32110341.htm)，不随真实季节变化 |
| 天安云谷和沿线建筑 | [设计方介绍](https://www.zhubo.com/work/office-and-industrial-park/119.html)、[交通部门关于连廊与平台的答复](https://www.lg.gov.cn/bmzz/zxwyh/taxx/tadf/content/post_1690252.html)、[3D 入口参会指引](https://www.iotworld.com.cn/html/News/202603/bc014dcca1ba95d8.shtml)、[旭景佳园](https://shenzhen.leyoujia.com/xq/detail/101.html)、[江南时代广场](https://www.jiangnanshidaidasha.cn/)、[坂田大厦](https://www.szbtds.cn/) | 店铺招牌、建筑相对高度、阳台、空调机、玻璃、结构和连接体带有艺术推演。连廊为方案示意，未核验竣工尺寸。普通店铺按业态模拟，不代表实际商家。车库门头和地铁口只做外观 |
| 路口、车道与站台 | [布龙路改造](https://static.nfnews.com/content/202604/13/c12332534.html) 及既有路口中心线 | 39 处安全岛取右转支路和主路之间的封闭区域并内缩倒圆。所有引导牌的文字编排和位置、信号配时为游戏模拟。旧路名雪岗北路在岗头段显示为环城北路 |

按 M 选择「龙岗国际艺术中心」或「坂兴路」。可用 ?place=arts、?place=banxing 或 ?bus=M198&stop=7 直达。引擎在本地生成纹理和几何，无需在线地图密钥。

- 执行 python make-islands.py 由路面重算岛面，需要 Shapely 2.1 及项目的 Node 依赖。修改道路后应同步重算。
- 执行 node check-streets.mjs 检查四款车辆双向穿越下沉路段、地面衔接和跳转位置。
- 执行 node verify-alignment.mjs、python verify-platforms.py、node probe-network.mjs 检查轮位、站台朝向和车身净空。执行 LINES=M198,982 node check-bus.mjs live 检查双向运营。输出均为模型内部一致性度量。
- 执行 npm run engine 重建含地面阴影双线性采样的离线软件渲染器。硬件渲染另带视角相关的玻璃反射。

- 在新旧两份代码中分别执行 node streetshots.mjs 目录名，使用同一套机位。执行 node compare-streets.mjs 旧目录 新目录，可重新生成八处街景对照。程序只读游戏渲染画面。

下面的历史版本记录说明当时的数据口径。

## 1.9.0 站台与道路复核

按 M 打开「核对数据」。公交驾驶时地图先定位到当前车辆。绿色箭头对应有公开点位参考的站台，白色箭头按沿线位置推定。地图可以点选双向站台，也可以查看车道数的资料来源与模拟路宽。在线版的 `checks.html` 保存了这次改版前后的对比快照。图中距离按同一方向的站台中心计算，只表示模型改动量。

- 复核 M198 去程 11 站、返程 12 站，返程增加岗头地铁站。区间通过坂雪岗大道、环城路和居里夫人大道。环城路部分底图名称沿用雪岗北路。中海日辉台在坂雪岗大道与贝尔路各有停靠点，两者独立处理。
- 13 个站名使用地图公开位置作沿路参照，按两侧道路推算 26 处站台。参考点经坐标系近似换算后投到有向道路，避开路口和支路，不能代替逐站测绘。其余 79 处按道路和站序推定。线路走向、灯相、站台形状、调度均为游戏模拟。部分急弯仍以可行驶为目标调整，不能用于实际导航。
- 道路继续以 OSM 路网为基础。修改 92 段模拟宽度，其中 51 段调整车道数。以坂雪岗大道、五和大道和环城路部分标准段双向六车道、布龙路部分标准段双向八车道为参照。保留局部路口的车道数差异，底图值与采用值不同时在核对模式显示。外侧混行道取 3.50 米，内侧取 3.25 米，边带各取 0.15 米。五和大道吉华路口以南约 280 米的部分路面与沿街建筑轮廓重叠，在保持路口控制点的前提下将双向路缘向东微调，最大约 3 米。这处修正、局部路缘、绿化和匝道半径为模拟。红线宽度不作为车行道宽度。
- 公开资料包括[深圳市交通运输局站序](https://jtys.sz.gov.cn/jtzx/wycx/gjcx/gjfw/content/post_12216644.html)、[中海日辉台](https://ditu.amap.com/place/BV10244473)、[坂田交警中队](https://www.amap.com/place/BV11041895)、[天安云谷](https://ditu.amap.com/place/BV10880083)、[坂雪岗周边道路提升](https://www.sznews.com/news/content/2020-04/16/content_23064163_0.htm)、[环城路](https://www.sznews.com/news/content/mb/2020-05/26/content_23188785.htm)、[坂雪岗大道南段及布龙路](https://news.sina.com.cn/c/2007-12-24/150913135040s.shtml)、[深圳道路设计标准](https://zjj.sz.gov.cn/attachment/1/1470/1470344/11414685.pdf)。部分资料早于近年的路口改造。
- 重新生成线路使用 `node compile-bus.mjs`。道路断面和曲线见 `dist/streets.js`，公共几何函数见 `dist/geometry.js`，物理站台和行车线见 `dist/network.js`。编译后的线路数据应与断面规则同时更新。
- `node verify-alignment.mjs` 逐米检查车型轮心投影、车头方向及车门两端。此次 68 种线路、方向和配车组合共 1,215,972 个轮位样点，路面外 0 个。636 组停靠的车身侧面距站台边缘约 26.5 至 38.5 厘米。转角变化大于每 3 米 0.36 弧度的局部弯道按线路方向统计有 14 处。它们需要更细的实景和车辆转弯数据。上述为离散模型校验。
- `python verify-platforms.py` 检查站台、周边道路和建筑。另用 `node probe-network.mjs` 检查静态障碍，`node check-rack.mjs` 核查所有配车，`node check-bus.mjs live` 测试默认配车与模拟交通。

## 怎样体验

浏览器直接打开随附的离线 HTML。开局车辆为珠江旭景佳园站停靠的 M198。按 Y 自动发车，或按 T 关门，等门扇收好后按 W 手动起步。建议桌面端使用横屏全屏模式。支持 WebGL，图形加速不可用时自动尝试 WebAssembly 软件光栅化，移动中的分辨率会自适应降低。城市数据和车辆保存在本地页面内，游玩无需加载在线地图。

| 操作 | 效果 |
| --- | --- |
| W、S、A、D 或方向键 | 前进、制动及倒车、左右转向。空格手刹 |
| 鼠标拖动、滚轮 | 转头、改变视野。双击或 X 回正 |
| 按住 Z 或 B | 临时向左或右看，松手回到原角度 |
| PgUp、PgDn、Home | 升降或复位座椅视点 |
| F、V | 下车步行或返回车内、循环切换第一人称、跟随和俯瞰 |
| Shift | 步行时奔跑 |
| 1、2、3、4 或 G | 选择乘用车、出租车或打开车库 |
| 5 | 选择公交区间、方向、车型和发车站 |
| 公交 Y、T、[、] | 切换自动驾驶、开关全部车门、开关前门、开关后门。982 仅用 T |
| 公交 I、P | 切换车厢、车门和驾驶位视角，返回上一站 |
| 步行 E | 在站台选车，进入或离开门店 |
| K、L | 分别切换转向辅助、红灯强停 |
| 出租车 T、Y | 停稳后按 T 接客或结算，空车时按 Y 停运或出车 |
| 乘用车和出租车 P | 回到之前行驶的道路，缺少记录时寻找附近道路 |
| J | 按住鸣笛。也可以长按屏幕上的鸣笛按钮 |
| N、减号、加号 | 静音或恢复、降低或提高音量。在 H 操作说明中可以拖动音量滑块 |
| 驾车 Q、E | 左右转向灯，再按一次取消 |
| M | 选择地点、搜索道路，或在地图上缩放、拖动、点击道路。切换到核对数据可以查看要素依据 |
| U、H、R | 切换界面显示、打开帮助、回到出发点 |

## 车型与驾驶

按 5 打开线路表。选择线路后，若有多款车可选，点「换车型」循环选择。选好站点和方向后，可手动发车或启用自动驾驶。按 Y 交接控制，按 I 观察车厢和车门。单门车只有一组开门按钮。线路换向、回站和返程均保留车型。在线版可用查询参数直接进入指定车辆和站点，例如 `?bus=M198&model=S10&stop=9`。

车辆加减速、转弯引起的点头和侧倾已减弱，草地、路缘及坡度仍单独影响四轮。自动驾驶按道路弯曲程度和车辆转动速度确定转角。方向盘与两个前轮共用同一转向数据，内外轮转角按转弯半径分别计算。用同样的 40 km/h 初速进行制动和短时转向试验，默认公交模型的点头峰值从 2.36° 降到 0.59°，侧倾峰值从 4.45° 降到 1.33°。这是游戏内对比，测量时扣除了道路坡度。

| 游戏线路 | 默认车型 | 其他可选车型 |
| --- | --- | --- |
| M198 | CK6100LGEV2 | NJL6856EVF3、NJL6108EVF、BYD6100LLEV、BYD6110LLEV |
| M288 | CK6100LGEV2 | — |
| 高峰专线221号 | BYD6850HZEV5 | CK6100LGEV2、NJL6856EVF3 |
| M584 | BYD6100LLEV | CK6100LGEV2 |
| M572 | BYD6700B2EV1 | BYD6871B2EV1 |
| M309 | CK6100LGEV2 | — |
| M568（历史） | BYD6700B2EV1 | — |
| M547 | CK6100LGEV2 | BYD6100LLEV、BYD6110LLEV |
| E27 | NJL6117EVG10 | BYD6100LLEV、BYD6110LLEV |
| 982 | NJL6700EVD | — |
| M453 | CK6100LGEV2 | BYD6700B2EV1 |
| M505 | CK6100LGEV2 | NJL6700EVD |
| M300 | BYD6700B2EV1 | CK6100LGEV2、NJL6856EVF3 |
| M156 | BYD6871B2EV1 | — |
| 高快巴士32号 | BYD6110LLEV | BYD6100LLEV |
| M385 | CK6100LGEV2 | BYD6700B2EV1 |

车型选择参考深圳交通百科的 [M198](https://sztrans.huijiwiki.com/wiki/M198)、[982](https://sztrans.huijiwiki.com/wiki/982)、[E27](https://sztrans.huijiwiki.com/wiki/E27) 等线路配车记录。参考 [创维 10 米级车辆交付报道](https://m.chinabuses.com/news/7/article_120640.html)、[创维 8 米级车辆车门资料](https://kagamihara.cn/bus.php/71367)、[比亚迪车型规格](https://m.chinabuses.com/product/buses/9307.html)。M568 依[龙岗区公告](https://www.lg.gov.cn/bmzz/jtysj/xxgk/qt/gzdt/content/post_12966988.html)保留更名前的历史区间。背景车流使用简化模型，按路段重合和方向分配线路，未匹配区间显示回场。

这些是选取的代表车型，不覆盖每次配车变更。车身曲面、灯组、内饰、涂装、车门位置、质量和动力标定均为游戏近似，车牌为模拟。创维 NJL6856EVF3 的外廓及轴距、NJL6108EVF 的外廓和 NJL6117EVG10 的轴距参考相近车型估算。站台和车辆运行时间没有接入实时调度。

## 公交与门店

游戏提供 16 条双向区间，覆盖 54 个不同站名，按位置和方向合并为 105 处候车站台。可驾驶 10 种公交车型，模型长度从 6.99 米至 10.995 米。982 的单组塞拉门、B7 的轴间双门及高地板车辆的单扇门分别制作。自动驾驶会根据站距、弯道、前车和红灯控制调整速度，进站停车并控制前后门。手动驾驶需停稳后开门。按方向键或踩下制动可以接管。语音报站需要浏览器提供普通话语音，缺少语音时仍有电子屏和提示音。

[珠江旭景佳园](https://www.modiauto.com.cn/cx/bus_s35412.html) 和[天安云谷](https://www.modiauto.com.cn/cx/bus_s197124.html) 两个同名站表中共同的线路为 [M198](https://www.modiauto.com.cn/cx/bus_7077.html)。游戏区间去程 11 站，返程 12 站。坂田旭景佳园总站是另一处站点，可乘 M288、M453 或 M505 在珠江旭景佳园换乘。部分其他线路只到园区周边。线路表中可以切换方向并从中途发车。

站序参考[深圳市交通运输局公开表](https://www.sz.gov.cn/xxgk/sydwxxgk/jt/gj/ywxx/gjlx/content/post_12183737.html)与公开站表。站台位置、进出站轨迹、部分道路连接与实际运营有差异。高峰线路在游戏中全天可用。仅供模拟驾驶，未接入实时调度、实际到站时间和临时改道。

在「沃尔玛」中选择店外或店内。华创里社区店按[开业信息](https://jg-static.eeo.com.cn/article/info?id=a0d5fb0855dc4824af4f1058fb151e87)和[实地探店](https://caifuhao.eastmoney.com/news/20260403152202815111340)模拟约 500 平方米的门店、主要商品区、现场加工柜台和九台自助收银机。海达和成店依据五和大道 118 号地下商业空间的[室内装修资料](https://4403.bidcenter.com.cn/bidinfo-17-a0f73512c37219a9ff3776c6eb11d269b3b84c6db3fcbf56.html)模拟约 564 平方米的店内布局，实际营业状态未核实。两店均以独立场景呈现，街面入口和动线为模拟，商品来源见 1.11.0 说明。

## 声音与街道

点击画面或按驾驶键后开启音频，默认音量为 76%。右上角扬声器可以静音。游戏在当前浏览器内记住音量和静音选择。打开操作说明、地图或车库、切到后台时声音会淡出。若受浏览器播放策略限制，回到游戏再点一次扬声器即可。

车辆的动力声、轮胎、风噪和制动声会根据速度、油门与制动变化。车外交通声随距离、相对速度和朝向变化，车内含隔音衰减，进入隧道有延迟反射。转向灯、倒车、上下车、碰撞和步行触发相应音效。环境声和机械声由程序合成，另有出租车语音播报。网页和离线版使用同一套混音。GLB 不含运行时音效。

街道保留汽车、公交车和红绿灯，仅在出租车运营时显示当前订单的乘客。玩家可以下车步行，第三人称步行仍可看见自己。

停稳后接客，等乘客走到右后门、上车并关门后开始计费。驶至蓝线终点停稳并按 T，开始下车时停止计费，下车动作完成后结算。切换车辆或从地图快速前往其他地点会结束未完成的订单。

## 开放地面和片区边界

在地图中选择「草地试驾」或「边界试驾」可直接前往两处测试起点。放大地图后点选空地，也可按住 Shift 点击空地。车辆可通过路沿、铺装场地、草坪和可攀爬的缓坡。建筑、水面、树干、隔离带及桥边限制通行。橙线对应游戏活动边界，护栏、反光挡块、指引牌与界外延伸道路属于游戏布景。

四款车分别设定质量、轮上功率、空气阻力、重心高度、簧载固有频率、阻尼和能量回收强度。左右前轮按阿克曼转向几何计算，四轮分开采样地形和胎面附着。动力和悬架参数用于模拟驾驶手感，未经实车标定。每 12 米抽样的可放置点位包含孤立区域，不能作为实际连通可达面积。

## 空间范围与精度

模型采用 [OpenStreetMap 坂田街道关系 9281969](https://www.openstreetmap.org/relation/9281969) 构成的完整外环，按本地投影计算为 27.757 平方公里。[龙岗区政府的街道概况](https://www.lg.gov.cn/lgbtjdb/gkmlpt/content/13/13020/post_13020029.html) 列出 28.51 平方公里和 12 个社区。两者面积不一致，没有取得用于逐段校对的官方勘界线。外环向外缓冲约 140 米，再与第三版片区取并集，模型总范围约 31.573 平方公里。外扩范围也包含相邻街道，不能据此确认行政边界。

原始地图要素时间不一，合并提取数据中最新的编辑时间为 2026 年 12 月 8 日。地图缺标与在建项目会导致道路、建筑等与现场存在差异。住宅、商业、园区立面与桥梁细节均为示意。水域与公园按公开轮廓绘制，树木、绿化、灯杆及饰面采用程序生成。城区地面已平整，周围山体基于 Skadi 高程的平滑相对起伏。高架坡道与隧道深度依层级推定。外观模型不提供室内步行或地铁进站，也不代表真实通行权限。仅用于漫游、研究和视觉参考，不能用于导航、测量或工程决策。

## 文件与坐标

- Bantian-City.glb 含静态城市、道路、建筑、植被、街道设施和默认问界 M9。移动交通、灯色、后视镜和仪表的实时更新在网页中运行。导入 Blender 时建议按分组隐藏不需要的节点。材质采用 KHR_materials_unlit，外部编辑器的色彩管理可能改变显示效果。
- Bantian-WGS84.geojson 使用 WGS 84 经纬度，按 properties.kind 筛选 boundary、street、building、land、path、footbridge、metro_exit。道路方向遵循源折线，单向路根据标记修正。不要直接叠加到使用其他坐标基准的底图上。
- Roads.csv 与 Buildings.csv 可按行序同 GLB 对应分组核对。一个 OSM way 可能被裁成多段，节点名称可重复。建筑两段屋面也可能共用同一个 way。其余四份 CSV 见交通部分。
- GLB 采用米为单位，地面 Y=0，X 向东，负 Z 向北。基于 WGS 84 椭球的局部横轴墨卡托投影，中央经线 114.0656°E，原点纬度 22.6302°N，比例因子 1，无假东、假北。节点平移量与局部坐标相加得到位置。高度是相对地面高度。

## 建筑轮廓与高度依据

全场景有 16,250 个不同的源轮廓，1,825 个来自 OpenStreetMap，14,425 个来自 3D-GloBFP。万致天地一个轮廓依公示设计拆成两段屋面，因此建筑分组和清单有 16,251 条，含 15,400 个与街道外环内部相交的建筑面。轮廓数量与现场楼栋清点数不可直接等同。尚未逐栋核对实景。原始轮廓优先保留 OSM，遥感补充轮廓剔除了与 OSM 楼栋、路面、已识别施工区域等相冲突的部分。

| height_basis | 面数 | 高度来源 |
| --- | ---: | --- |
| plan | 5 | 万致天地四座塔楼的设计标高分段，依次为 206.43、176.01 / 180.21、181.98、179.45 米 |
| roof | 1 | 万科广场裙房主屋面 35.03 米 |
| osm | 9 | OSM 高度属性 |
| floors | 295 | OSM 地上层数乘以 3.12 或 3.9 米估算层高 |
| retail | 2 | 商业层数乘以 4.8 米估算层高 |
| remote | 14,425 | 3D-GloBFP 的 2020 年遥感轮廓与估算高度 |
| match | 899 | OSM 轮廓匹配 3D-GloBFP 估算高度 |
| cmab | 138 | OSM 轮廓匹配 CMAB 估算高度 |
| group | 7 | 多个遥感轮廓按相交面积加权 |
| nearby | 431 | 130 米内同尺度轮廓估算高度的中位数 |
| proxy | 39 | 缺少可比高度，按占地粗估为 6.5 或 13.2 米 |

## 路网、信号与验证

- 1,337 段道路折线，含外扩范围共约 349.42 公里，在 OSM 街道外环内约 308.94 公里。分隔道路双向分别累计，含服务路和内部道路。278 段带有车道数标注。部分主干道按上文资料调整，其余缺失的车道数和宽度按道路级别估算。另有 291 条慢行路径、49 段人行天桥相关折线、11 个地铁站的 52 个出入口。部分狭窄位置仅绘制站名牌。
- Signals.csv 含 143 个与路网关联的 OSM 信号节点和 3 个五和路口的推定点。道路关联、停止线、转向放行、行人灯、配时、倒计时及灯杆位置均有推算。51 组本地模拟信号采用分组周期。没有接入交警实时信号、车流、施工封闭和绿波控制系统。直行与左转的放行逻辑会根据所在车道及转向灯改变。
- Crossings.csv 中 187 个过街点直接关联道路，2 个匹配相邻道路，1 个仅记录。TurnRules.csv 有 51 条节点转向限制。SpeedLimits.csv 有 43 个数字限速路段。地图中的道路只供模拟驾驶，部分告示仅作提示。
- 17 个建筑面的下层按街道交叠情况局部留出通道，在 Buildings.csv 和 GeoJSON 单列标记。此处理保留屋面轮廓，通道净高和形状未经现场核实。没有对全部车型在每个车道和转向做连续扫掠验证。
- 四款车各执行 146 次红灯停车测试，合计 584 次。另按 0.25 秒步长检查同组信号的放行冲突。结果用于检查程序内部逻辑。自动车流覆盖部分线路并沿本地路径循环，不代表真实路口车辆行为。

## 车辆

第五版增加独立制动卡钳、轮毂和胎纹细节，以及车灯结构、后窗加热丝、雨刷、门把手和钣金折线。网页车漆和玻璃使用随视角与行驶距离偏移的模拟环境贴图。四款车各自使用不同仪表和方向盘。

单车 GLB 以车身几何中心在地面的投影为原点，朝向 −Z，Y 朝上。车身、轮胎、卡钳、外后视镜、座舱和方向盘均可分开选择。车外玻璃采用不透明反射材质，建议隐藏外壳查看座舱。网页从驾驶座眼点绘制三维空间，方向盘可转动，三面后视镜从不同位置分帧渲染后方街景。仪表车速、挡位和中控地图会响应车辆状态。电量、时钟、温度为装饰。车身和座舱分别针对外视图及驾驶位调整，内饰安装位置、曲面、材质、车辆性能和镜面视场均为近似还原，没有厂家 CAD 或三维扫描。车牌为虚构示例。

| 文件 | 参考版本 | 长 × 宽 × 高（mm） | 轴距（mm） |
| --- | --- | --- | --- |
| AITO-M9-Ultra.glb | 问界 M9 2026 款纯电 Ultra 享六座 | 5285 × 2026 × 1845 | 3125 |
| Tesla-Model-S-Plaid.glb | Tesla Model S Plaid，中等悬架高度 | 5046 × 1987 × 1430 | 2960 |
| Lexus-LS500h.glb | 雷克萨斯 LS 500h 行政版 | 5235 × 1900 × 1450 | 3125 |
| Bantian-E6-V7.glb | 比亚迪 e6 深圳出租，含右后门开合动画 | 4695 × 1810 × 1690 | 2800 |

宽度不含两侧外后视镜。出租车车高不含顶灯。程序按导出网格顶点和四轮原点复核了上述四个数值，取整到毫米。这个检查仅覆盖外接尺寸与轴距。

- [问界 M9 产品与配置](https://aito.auto/model/m9-new/configuration/) · [外观与内饰](https://aito.auto/model/m9-new/)
- [Tesla Model S 车主手册尺寸页](https://www.tesla.cn/ownersmanual/models/en_cn/GUID-91E5877F-3CD2-4B3B-B2B8-B5DB4A6C0A05.html)
- [雷克萨斯 LS 中国规格](https://www.lexus.com.cn/models/ls/spec) · [产品画册](https://oss-online.lexus.com.cn/archive/lexus/files/LS_Brochure.pdf)

## 来源和署名

1. © OpenStreetMap contributors，数据摘取日期 2026-12-12。对要素做了裁剪、投影、筛选、分组和属性补充。本包中的衍生地理数据库以 Open Database License 1.0 提供。https://www.openstreetmap.org/copyright 及 https://opendatacommons.org/licenses/odbl/1-0/
2. Che, Y. 等，3D-GloBFP，2020 年影像，格网 2265，取建筑轮廓、Height 与原始记录号。裁剪、投影、过滤冲突和匹配。https://doi.org/10.6084/m9.figshare.28904453.v4 及 https://doi.org/10.5194/essd-16-5357-2024
3. Zhang, Y., Zhao, H. 与 Long, Y.（2025），CMAB V5，珠三角分片 zhusanjiaoyi20220302。对部分轮廓做匹配并提取估算高度。https://doi.org/10.17632/b4t2wxhn2y.5 ，CC BY 4.0，https://creativecommons.org/licenses/by/4.0/
4. 深圳市龙岗区城市更新和土地整备局，2024-04-01，万致天地商业中心 1 栋屋顶总平面图修改公示及附件，宗地 G03309-0037。https://www.lg.gov.cn/lgcsgxj/gkmlpt/content/11/11221/post_11221335.html
5. 深圳市龙岗区商务局，坂田天虹与百佳华坂田领汇广场项目简介。https://www.lg.gov.cn/bmzz/gxj/xxgk/ztzl/lgqdxsc/content/post_1488642.html 及 https://www.lg.gov.cn/bmzz/gxj/xxgk/ztzl/lgqdxsc/content/post_1488647.html
6. 中国建筑，2024-10-12，万致天地商业综合体开业报道中的建筑外观参考。https://www.cscec.com.cn/xwzx_new/zqydt_new/202410/3821778.html

7. 地形参考 [AWS Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)，Skadi 数据块 [N22E114](https://s3.amazonaws.com/elevation-tiles-prod/skadi/N22/N22E114.hgt.gz)，取样简化为局部相对高程。
8. [龙岗政府在线园区外观参考](https://www.lg.gov.cn/xxgk/xwzx/lgyw/bmdt/content/post_10511497.html) 和 [华为科研中心参考](https://www.szadg.com/1331.html)。园区归属参考 OSM 地块 218215502 与 1068798210。外观和标识位置为示意。
9. 布龙路与坂雪岗大道路口参考 [深圳晚报](https://www.sznews.com/news/content/mb/2026-03/10/content_31970957.htm) 和 [南方+](https://static.nfnews.com/content/202604/13/c12332534.html?enterColumnId=79) 的改造报道和现场图。

## 新加坡建筑、入口与商业地址

`sg/fronts.bin` 使用 © OpenStreetMap contributors（[ODbL](https://www.openstreetmap.org/copyright)，2026-12-16）、[HDB 组屋资料](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view)、[URA 保护建筑边界](https://data.gov.sg/datasets/d_a328030a7344573a34fd92808cb5713c/view)和 [NEA 熟食中心](https://data.gov.sg/datasets/d_4a086da0a5553be1d89383cd90d07ecd/view)。三项政府公开数据受 [Singapore Open Data Licence 1.0](https://data.gov.sg/open-data-licence) 许可。详见源码中的 qa/address-review.md。街景陈设和立面为模拟，店名依据地图快照，营业状态及现场出入口可能变化。
