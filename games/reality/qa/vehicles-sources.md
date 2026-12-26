# 新加坡车辆实拍与模型复核

2026 年 12 月 26 日复核 M069 至 M078，27 日补查实拍、车身版本和尺寸。车身、车内设施和灯具由本游戏的网格及画布生成，声音由 Web Audio 合成。外部照片只作目视核对，仓库未收录原片。下表车型链接指向实车资料，游戏画面链接指向本地软件渲染。

## 实拍出处与版本

[实拍索引](vehicles-gallery.json)收录 8 款巴士的 53 条照片链接及 4 款乘用车的 10 条照片或相册链接，逐车列出可用角度。巴士采用 Land Transport Guru 站点的存放年月，乘用车分列拍摄日、报道日期或年款。没有原始拍摄时间的项目仍待核。图中实车车牌用于辨认来源，游戏中的模拟车牌、路线牌及运营商标识不能据此推断某一天的配车。

| 车身版本 | 对照部位与局限 | 游戏画面 |
| --- | --- | --- |
| [Volvo B9TL · Wright Eclipse Gemini 2](https://landtransportguru.net/volvo-b9tl-wright/) | 分开的上下窗带、下沉前风挡、楼梯、后部横格栅及分立圆灯。以 [964 路 SG5087E](https://landtransportguru.net/smrt-volvo-b9tl-buses-begin-operations/) 的无广告车尾为准。[SBS3763M 背面](https://landtransportguru.net/3763-196-sbst50-2/)有整车广告，仅复查开口和灯位。司机区用下层朝前照片，仪表近景待核。 | [B9TL](../dist/validation/vehicles/B9TL-views.webp) |
| [MAN A95 · Euro VI 首批双门](https://landtransportguru.net/man-a95-euro-6-batch-1/) | 挡风玻璃两层分界、两侧长臂镜、前门地板边缘与黄色扶手、后部横栅和红白灯组。驾驶位可见 Mobileye 630 辅助小屏，安装尺寸和门内连杆待核。 | [A95](../dist/validation/vehicles/A95-views.webp) |
| [MAN A95 · 12.5 米三门量产型](https://landtransportguru.net/man-a95-euro-6-3-door/) | 与双门同轴距，增加后悬。单扇第三门在后轴之后，第二楼梯在右侧，见[座舱与楼梯](https://landtransportguru.net/man-a95-euro-6-3-door/2/)。 | [A95 三门](../dist/validation/vehicles/A95-3-views.webp) |
| [MAN A22 · NL323F Euro VI](https://landtransportguru.net/man-a22-euro-6/) | 以 SG1753S 的左前俯视核对双门和车顶空调，以 SG1842T 日间、SG1845K 夜间右侧核对窗线、后舱进风口与角灯。驾驶区按 2018 年照片，后期屏幕布局待核。 | [A22](../dist/validation/vehicles/A22-views.webp) |
| [Mercedes-Benz O530 Citaro · C1 改款](https://landtransportguru.net/mercedes-benz-citaro/) | SG1000G 前侧、尾部及同款车驾驶区。检查双 A 柱、镜面、门框、弧形轮拱与紧凑尾灯。[两门 Citaro 技术表第 3 页](https://wikibus.blob.core.windows.net/sources5861/The%20Citaro%20-%20technical%20information.pdf#page=3)用于同代尺寸参考，本地空调设备选装差异待核。 | [Citaro](../dist/validation/vehicles/Citaro-views.webp) |
| [Scania K230UB · Gemilang Euro IV](https://landtransportguru.net/scania-k230ub/) | [374 路 SBS8196S](https://landtransportguru.net/electronic-display-sign/) 为前右视角，99 路 SBS8049J 可见左侧双门。训练车 SBS8103K 用于核对后机舱横栅和圆灯，忽略教练专用件。Euro V 车门内景只作交叉参考。仪表具体批次待核。 | [K230UB](../dist/validation/vehicles/K230UB-views.webp) |
| [BYD B12 · BC12A04](https://landtransportguru.net/byd-bc12a04/) | 前段高舱、侧黑导轨、后段浅色盖板、弧形尾灯座、车内侧视屏。电驱表盘显示加速与回收，声音复核见[驾驶记录](vehicles-driving.md)。 | [B12](../dist/validation/vehicles/BC12A04-views.webp) |
| [Zhongtong N12 · LCK6126EVG 量产型](https://landtransportguru.net/zhongtong-lck6126evg-lta-production-batch/) | 以 SG3456L 左侧、SG3404L 右侧及 107 路 SG3413K 车尾核对两段低顶舱、两侧散热口、后双格栅和斜竖灯带。量产型可见司机区全景，仪表近景只有 SITCE 展车。 | [N12](../dist/validation/vehicles/LCK6126EVG-views.webp) |

私家车使用[本地版型和规格](../DATA.md#260--新加坡街道与私家车)。下面的相册用于复核前后外形、侧门线与座舱。厂方跨市场照片的方向盘位置和选配件仅供参考。未取得的逐张拍摄时间及门内机构尺寸待核。

- Toyota Prius XW50 1.8 采用[新加坡产品手册第 9 页](https://i.i-sgcm.com/new_cars/cars/11829/brochures/brochure_20181024032745.pdf#page=9)。外观、左后门、车顶灯、车尾、驾驶区与后排见[2017 年 11 月当地第四代实拍和 2021 年款车厢](vehicles-hire.md#照片依据)。实车计价器安装尺寸待核。
- [Mercedes-Benz E 200 W214 Avantgarde](https://www.mercedes-benz.com.sg/passengercars/models/saloon/e-class/overview.html)对照新加坡选型页与[当地发布照片](https://www.sgcarmart.com/articles/news/all-new-mercedes-benz-e-class-unveiled-in-singapore-34513)。[CarBuyer 在 AsiaOne 刊登的图组](https://www.asiaone.com/lifestyle/new-e-class-launched-revamped-mercedes-benz-center-singapore)有右舵驾驶台、左后、尾灯和两侧门线。展车含 AMG Line 及立标车，仅用来复查 W214 共用部件，不能确定 Avantgarde 的饰板和屏幕选配。
- [Porsche 911 Carrera 992.2](https://www.porsche.com/singapore/en/models/911/carrera-models/911-carrera/)对照 [2025 年 2 月 13 日当地发布](https://robbreport.com.sg/2025-porsche-911-carrera/)和 [2026 年 12 月 14 日新加坡试驾报道](https://www.channelnewsasia.com/luxury/obsessions/porsche-911-carrera-review-singapore-6684776)。后者由 Porsche Asia Pacific 供图，可见右舵驾驶位、脚舱、中控挡杆与左门内饰。试驾车的 20/21 英寸选装轮组保留为参考。
- [Honda Jazz Crosstar 1.5 e:HEV](https://honda.com.sg/new-cars/hatchback/new-jazz.html)对照[本地车型相册](https://www.sgcarmart.com/new-cars/info/21627/honda-jazz-crosstar-hybrid/photos)。[CarBuyer 2023 年 2 月 27 日图组](https://www.asiaone.com/lifestyle/2023-honda-jazz-crosstar-review-crossed-and-fitter-ever)同时可见前后、侧门、车顶行李架、轮拱饰条、右舵驾驶位及右门内板。[3 月 3 日试驾相册](https://www.sgcarmart.com/articles/car-reviews/honda-jazz-crosstar-hybrid-15-x-a-review-33138)为较早的 X 版，只用于复查同代车身、前后杠、仪表台和后排。

### 各角度可用程度

巴士年份取自上方照片索引的站点存放年月，乘用车采用报道发布日期或注明的年款。只有 Prius 出租车的日期明确到拍摄日。斜侧照片只能判断比例、分缝及部件位置，不能据此确定安装尺寸。此表把同型、同代和跨批次照片分开。

| 车辆 | 可用年份 | 正面、侧面与车尾 | 司机位及车门 | 仍缺的近景或版本 |
| --- | --- | --- | --- | --- |
| B9TL | 2016–2025 | 前左、右侧、无广告及广告车尾 | 下层朝前、中门及楼梯 | 右舵仪表正视 |
| A95 双门 | 2018 | 前右、左侧、尾部 | 司机位、仪表、小屏和门侧 | 小屏安装尺寸与门内连杆 |
| A95 三门 | 2021 | 前右、左侧、尾部 | 司机位、第三门及后楼梯 | 第三门内侧升阶尺寸 |
| A22 | 2018–2021 | 前左、前右、车顶、尾部及夜间 | 右舵仪表、门区及通道 | 后期屏幕布局与门内连杆 |
| Citaro | 2016–2026 | 前左、前右、尾部 | 司机位与前门 | SG1000G 具体批次的中门机构和车顶 |
| K230UB | 2017–2025 | Euro IV 前左、前右、车顶及训练车尾 | 营运车双门外侧、仪表和后期 Euro V 门区 | 仪表批次、Euro IV 门内近景 |
| B12 | 2024 | 前右、左侧、车顶及尾部 | 门区、驾驶屏、侧视屏 | 侧视屏实际视场与相机臂尺寸 |
| N12 | 2024–2025 | 量产车前左、右侧及车尾，展车尾部 | 量产司机位、门侧、通道及展车仪表 | 量产车仪表近景 |
| Prius | 2017-11-26、11-29，2021 年款 | 同代出租车前左、门侧和顶灯，私家车左后 | 同代私家车仪表、内镜与后排 | 出租车尾部专用件、计价器和出租版开门内侧 |
| E 200 | 2024-01-26、02-03 | 当地发布图的前角、两侧门线、左后及尾灯 | W214 右舵仪表台、中控和前排 | 当地 Avantgarde 选装屏幕与门内板 |
| 911 Carrera | 2025–2026 | 本地试驾和厂方外形、门线、尾部 | 右舵驾驶位、踏板、挡杆、座椅及左门内侧 | 本地标准轮组实拍、右侧开门近景 |
| Jazz Crosstar | 2023-02-27、03-03，现售相册日期未标 | 前右、左侧、右后、行李架及轮拱饰条 | 2023 年试驾车右舵仪表、前后排及门内板 | 现售配置的饰板与仪表差异 |

## 尺寸与站台

单位为毫米。下表从车身静态网格读取首尾极值、距中心线最远一点的两倍和最高点。保留保险杠、灯座、门把手及车顶设备，排除后视镜、相机臂和出租车附加顶灯。司机眼点相对车辆原点。三轴车分别列两段轴距。巴士轴位和门中心按照片估算，Citaro 资料轴距为 5,845，游戏为 5,840。巴士的悬挂行程、镜头光学参数、灯具安装高度和各批次具体座椅排列待核。

| 车型 | 实测长 × 宽 × 高 | 游戏轴距 | 公开规格可比部分的最大绝对误差 |
| --- | --- | --- | --- |
| Prius | 4,622 × 1,782 × 1,470 | 2,700 | 1.81% |
| E 200 | 4,949 × 1,898 × 1,468 | 2,961 | 0.96% |
| 911 | 4,542 × 1,865 × 1,302 | 2,450 | 0.70% |
| Jazz | 4,095 × 1,743 × 1,567 | 2,531 | 1.04% |
| B9TL | 12,063 × 2,522 × 4,460 | 5,310 + 1,420 | 0.88%，车高待核 |
| A95 | 12,056 × 2,572 × 4,460 | 5,400 + 1,470 | 0.86%，车高待核 |
| A95 三门 | 12,556 × 2,572 × 4,460 | 5,400 + 1,470 | 1.36% |
| A22 | 12,049 × 2,537 × 3,170 | 5,900 | 1.48%，车高待核 |
| Citaro | 12,056 × 2,572 × 3,118 | 5,840 | 1.37%，按同代技术表 |
| K230UB | 12,056 × 2,572 × 3,270 | 5,900 | 0.86%，车高待核 |
| B12 | 12,051 × 2,572 × 3,251 | 6,000 | 0.86% |
| N12 | 12,059 × 2,572 × 3,201 | 5,900 | 0.86% |

### 巴士规格来源

下列尺寸均为长 × 宽 × 高，单位为毫米。“待核”在[测量记录](../dist/validation/vehicles/dimensions.json)中为 null。运营商、车型档案和同代技术表分列，社区档案仍需厂家或运营商实车图纸复核。

| 车型 | 对照值 | 依据与范围 |
| --- | --- | --- |
| B9TL | 12,000 × 2,500 × 待核 | [SBS Transit 车队沿革](https://www.sbstransit.com.sg/milestones)中 The Volvo Wright 一项指明 Euro V、Wrightbus 车身和 B9TL 底盘。 |
| A95 双门 | 12,000 × 2,550 × 待核 | Land Transport Guru 的 OMNI 档案 [SG6123C](https://www.omni.landtransportguru.net/sg/fleet/bus/man-nd323f/sg6123c) 与 [SG6029S](https://www.omni.landtransportguru.net/sg/fleet/bus/man-nd323f/sg6029s) 均属 Euro VI 首批。 |
| A95 三门 | 12,500 × 2,550 × 4,400 | [OMNI 的 SG6288K](https://omni.landtransportguru.net/sg/fleet/bus/man-nd323f/sg6288k) 与 [SgWiki 三门版分批表](https://sgwiki.com/wiki/MAN_ND323F_%283-Door%29)的 2021 年量产型。早期 12.8 米样车另列。 |
| A22 | 11,980 × 2,500 × 待核 | [SgWiki 的 NL323F Euro VI](https://sgwiki.com/wiki/MAN_NL323F_%28Euro_VI%29)，Gemilang 装配。无同批次空调罩高度。 |
| Citaro | 11,950 × 2,550 × 3,076 | 上方两门 Citaro 同代技术表，屋顶选装件待核。 |
| K230UB | 12,000 × 2,550 × 待核 | SgWiki 的 Gemilang Euro IV [第一批](https://sgwiki.com/wiki/Scania_K230UB_%28Euro_IV%29_%28Batch_1%29)和[第二批](https://sgwiki.com/wiki/Scania_K230UB_%28Euro_IV%29_%28Batch_2%29)。 |
| B12 | 11,995 × 2,550 × 3,250 | Land Transport Guru 的 [BC12A04](https://landtransportguru.net/byd-bc12a04/) 规格表。 |
| N12 | 11,990 × 2,550 × 3,200 | Land Transport Guru 的 [LCK6126EVG](https://landtransportguru.net/zhongtong-lck6126evg-lta-production-batch/) 量产型规格表。 |

12 款车共 36 个长宽高数值，32 个可对照，最大绝对偏差 1.806%（Prius 长度）。其余 4 项均为车高，未套用其他批次或当地限高。B9TL 和 A22 的车身、轮距、风挡、后视镜及门框各侧内收 25 毫米。碰撞检测保留较宽的原包围盒。19 道门关闭时各扇中心与名义外沿的横向距离为 8 毫米，这是模型装配值。

对 179 路 Pioneer 双向 6 站，以每辆车实际门中心和 1.30 米开口测量站台覆盖，114 处开口均在端部范围内，最小余量 600 毫米。[乘客通道与车门检查](vehicles-doors.md)另测开度、楼梯及座椅净距。

## 画面复测

每款车型图共 8 格，每格 640 × 360。前三行从左到右，依次为车头与门侧、斜后与夜间制动、驾驶位与踏板。最后一行的巴士取前门与站台视角，乘用车取后排与街侧视角。乘用车见 [Prius](../dist/validation/vehicles/taxi-views.webp)、[E 200](../dist/validation/vehicles/e200-views.webp)、[911 Carrera](../dist/validation/vehicles/carrera-views.webp) 和 [Jazz Crosstar](../dist/validation/vehicles/jazz-views.webp)。所有车的右舵司机眼点均在车身中心线右侧。

巴士统一用 179 路 22521 站的模拟场景，便于横向对照。前侧显示线路和目的地，尾屏只显示线路号。方向盘上方显示车门编号，独立开门后高亮相应号码。两款电巴用相机代替长臂后视镜，侧视屏复用游戏的实时后向渲染。

曾发现轮舱外壁和地板挡住轮盘，轮胎边缘仍能通过原有转动检查。改为车厢侧封闭、街侧开放的轮舱，地板在各轴处收至过道。复查[舱外 A22 前轮](../dist/validation/vehicles/A22-actions.webp)及 [B9TL 前轮](../dist/validation/vehicles/B9TL-actions.webp)时，第三行依次为静止、滚动、转向。

[轮盘分区检查](../dist/validation/vehicles/vehicle-actions.json)覆盖 38 个巴士轮位。每个轮位直行，前轮另测左右各 0.39 弧度转角，共 70 组。每组在 352 × 216 的固定侧视画面上，比较车轮滚过 158 毫米前后的轮盘。以投影轴心为圆心，取半径 18 至 51 像素的环带，分四个象限，要求每个象限发生变化的像素数超过其面积的八分之一。`visible` 按直行、正转角、负转角依次记录每组四个象限中的最小值。本轮最低 568 个像素。保留其他修正，只换回 `49ec2f1b` 的旧轮舱作对照，B9TL 左前轮正转角为 10 个，改后 803 个。A22 同一位置由 219 个增加到 1,004 个。

[显示变化记录](../dist/validation/vehicles/displays.json)按前、侧、后三个视角分别列改线路号和只改目的地的像素差。检查八款车的前后转向灯互不串亮、关闪后复位，19 道门各自有仪表反馈。两款电巴在相同车速下给油和松油门时显示不同。画面、按键与声音另见[雨刷和灯光](vehicles-weather.md)。以上均为本地软件渲染验证。

在游戏目录复跑。每次先输出新目录，人工复核画面，保留以前的证据。

```sh
node qa/vehicles-measure.mjs ../../.ci/reality/dimensions.json
node qa/vehicles-displays.mjs ../../.ci/reality/displays.json
node qa/vehicles-views.mjs ../../.ci/reality/vehicles-views
node qa/vehicles-actions.mjs ../../.ci/reality/vehicles-actions
node check-sg-driving.mjs
node check-sg-doors.mjs
```
