# 新加坡街面资料核对

输入与地图同版，来源文件的 SHA-256 保存在 [fronts.json.gz](fronts.json.gz) 的 inputs。保留原始建筑序号和地点序号，便于从 [lineage](../dist/validation/lineage.json.gz) 反查。

| 资料 | 覆盖与处理 |
| --- | --- |
| [HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) | 13,392 行。街道名缩写归一，楼号包括字母后缀。11,582 栋在两侧各有唯一对应，使用建成年、最高楼层与用途。多重对应不推断。 |
| [URA Master Plan 2025 Conserved Building](https://data.gov.sg/datasets/d_a328030a7344573a34fd92808cb5713c/view) | 7,258 个要素，4,790 处建筑与保护范围相交且覆盖率达六成。198 处合并轮廓保留多个地块作分面参考。保留原建筑底座。 |
| [NEA Hawker Centres](https://data.gov.sg/datasets/d_4a086da0a5553be1d89383cd90d07ecd/view) | 129 项取其中 122 处列为 Existing 且有地址的中心。109 处关联建筑，其余保留中心点。 |
| [OpenStreetMap](https://www.openstreetmap.org/copyright) 经 [Geofabrik](https://download.geofabrik.de/asia/malaysia-singapore-brunei.html) | 2026-12-16 21:21 UTC。入口节点限于单一建筑边缘 0.32 米内，排除标明的受限入口，保留 9,189 处。名称、类别和坐标与原始要素唯一匹配并有地址的 11,450 处营业点保留来源编号与最后编辑日。缺门牌、轮廓或唯一来源及空置等 5,275 处不展示为可检索商户。 |

OSM 数据 © OpenStreetMap contributors，ODbL 1.0。HDB、URA、NEA 数据采用 [Singapore Open Data Licence 1.0](https://data.gov.sg/open-data-licence)。底图、审计和关联数据的来源与授权见 [DATA.md](../DATA.md)。营业点的记录日期为地图编辑日期，不能据此保证当日营业。室内目录不推算楼层。饰面、雨棚、灯具与招牌的具体外观为游戏模拟。

使用 Python 3.13、osmium、Shapely 2。将四份输入放在同一目录，在游戏目录运行。中间缓存和输出写在工作区外的独立目录，复查条数、摘要和变动后才选入游戏。

```sh
python3 qa/sg-addresses.py /path/to/sg-261216.osm.pbf /path/to/blocks-hdb.csv /tmp/sg-address-review
```

## 2026 年 12 月 27 日复核

在游戏目录运行 `node check-sg-fronts.mjs`。网页路径由 `tests/sg-frontage.spec.ts` 核对。

- 路侧布置以外墙方向、路名、门点、楼号及行车净空选择。若墙外整条通道已被其他楼栋占据，重新选面。初检 58 处店屋的共用墙被当作外墙。保留建筑轮廓，调整后可沿 2,677 段有足够净宽的保护建筑连廊行走。按 18 厘米的实际玩家步长检查，不计入缺少适用外墙或需要绕至其他街面的建筑。
- [URA 店屋构造](https://www.ura.gov.sg/conservation/conservation-resources/understanding-the-shophouse/)作为檐口、窗扇、柱廊和地砖的建筑参考。73 面合并外墙在屋内 1.6 米、3.2 米或 0.55 米处与保护地块相交，沿相邻投影间距分段。测不到分界时不猜测新的地块。9,637 栋有住宅用途的组屋和 820 栋停车楼进入临街面检查。街段色带按楼龄模拟，明确楼色优先。侧面百叶间不代表经过现场复核的垃圾房。
- 检查 11,572 个营业点与熟食中心。1,156 处到地图入口，1,482 处到店面外，8,818 处到同栋建筑外侧，5 处使用中心点。另有 111 处没有安全的步行落点，搜索列表不提供直达。与门点的物理关系、招牌在店铺投影范围内、步行可往返和实际营业是不同的判断。1,483 块招牌按同址同侧的临街点投影，偏移小于 54 厘米。标明楼上或地下、远离墙面、在转角另一侧、名称重叠的位置不安排店招。现实招牌的精确安装位置仍待逐店核对。
- 检查 Orchard Road、East Coast Parkway、Boon Lay Way、Nanyang Drive、Cross Street 和 Marina Coastal Expressway，验证车头、车身中心、车尾位于同一路段。以当前游戏时刻、车道限制、道路方向和所在桥面选择车辆位置。

## 2.10.0 首层落点复测

2026 年 12 月 27 日，底图和门牌资料日期不变。对照 2.9.2 的 `642cd301`，按原始地点序号比对 11,572 条。店招数仍为 1,483。新规则在玩家所在高度逐段排除车道和公交转弯扫掠范围，避免较近的小路中心线掩盖旁边较宽的道路。平面相同的建筑和高架桥下方分别检查。

- 开口对着同名道路的店屋，沿原有首层切口模拟 1.58 米步行带，保留楼上轮廓。落脚点可以位于上层投影之内，须在首层开放区、实体墙外、安全路幅以外，沿墙向两侧各走 64 厘米并返回。301 个营业点到达沿街骑楼，其中 52 个原无直达，249 个原在建筑的其他外侧。
- 商户轮廓嵌在其他楼体内时，只接受包含该点、门牌和街名完整一致、没有冲突且唯一的外层建筑。不改变营业点的原始索引、坐标、门牌和楼层。23 个点因此可到同址楼外，包括 371 Bukit Batok Street 31 内的商铺。没有从小贩中心名称推断街道别称。
- 余下 1,156 处到地图入口，1,482 处到店面外，8,568 处到建筑外侧，5 处使用可步行的中心点。未确认安全落点的从 111 减为 37，其中 227 South Bridge Road 的 Dome Bakery 是新撤下的一个直达点，旧落点侵入邻接车道的留空范围。保留“仅定位”，可查看地图但不生成步行或驾车终点。
- 运行 `node check-sg-fronts.mjs`。网页复测 [sg-frontage.spec.ts](../tests/sg-frontage.spec.ts) 包括以上两例、78 Tanjong Pagar Road 的 Select Fashions、237 Jalan Kayu、地下的 Marina Coastal Expressway 和重读存档。商户的现实营业状态与招牌安装位置仍待核，不能把门牌匹配写作现场核实。
- 旧记录的 2,677 个候选含未绘制五脚基的木屋，公交扫掠范围更新后 Balestier Road 八栋的雨棚也已收窄。骑楼实际铺地、跨栋接缝与柱子见[连续步检](arcades.md)。

### 从骑楼出发

地图新落点顺着骑楼，经过所选店面。读档仍使用保存时的方向。此前面对店门时，丹戎巴葛路 78 号前进 1.08 米便碰墙，尼尔路 118 号也未能通过 2.4 米的起步检查。每次 12 厘米向前步进，逐步检查实际碰撞和道路、公交净空。修改后，301 个落点均能直走至少 2.88 米，其中 300 个可走 3 米以上。丹戎巴葛路 78 号走完了这次抽查的 7.2 米。日常回归对每个落点保留 20 步验证，网页另在读档后按 W 前行。
