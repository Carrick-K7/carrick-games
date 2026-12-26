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
