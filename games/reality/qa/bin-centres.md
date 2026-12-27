# 裕廊西两座垃圾收集站

2026 年 12 月 27 日核对。[路网和建筑](../dist/validation/lineage.json.gz)与[街面资料](address-review.md)沿用同一份 2026 年 12 月 16 日新加坡 OSM 数据。下表的组屋楼号仅供找路，未推断服务范围。

| 附近组屋 | 建筑序号与 OSM way | 停车通道与 OSM way | 临通道面宽 | 通道尽头至外墙 |
| --- | --- | --- | --- | --- |
| 743 Jurong West Street 73 | 1886 · [98260484](https://www.openstreetmap.org/way/98260484) | 148105 · [465458241](https://www.openstreetmap.org/way/465458241) | 22.26 米 | 6.56 米 |
| 719 Jurong West Avenue 5 | 28913 · [256160623](https://www.openstreetmap.org/way/256160623) | 148107 · [465458245](https://www.openstreetmap.org/way/465458245) | 13.20 米 | 8.84 米 |

两处建筑要素最后编辑于 2026 年 10 月 6 日，原始标签均有 `amenity=waste_transfer_station`、`waste=trash`、`building:levels=1`、`roof:shape=gabled` 与 [`roof:orientation=across`](https://wiki.openstreetmap.org/wiki/Key:roof:orientation)。保留原有四角、碰撞和按楼层估算的 4.2 米总高。屋脊连接两条长墙的中点，第一座朝停车通道的一侧是山墙，第二座是檐口。前后对照中两处原有的住宅阳台、空调和双层窗均已退去。

[模型](../dist/sg-bin-centres.js)沿原停车通道尽头向墙面投影，模拟铺地、排水槽、卷帘、通风百叶、工作灯和英文用途牌。设施外观参考[新加坡环境局 2025 年环境卫生实务守则第 1.6 节](https://www.nea.gov.sg/docs/default-source/resource/practices-/copeh-2025.pdf#page=10)。门位、设备、颜色和尺寸未经实测，不能据此判断设施规格。门前可步行，卷帘保持关闭，没有增加可进入建筑的道路或地图入口。

659 Jurong West Street 65 院内未查到带上述用途标注的建筑。附近的 [1571298920](https://www.openstreetmap.org/way/1571298920) 标为休憩棚且标注 `bin=no`，[1571602896](https://www.openstreetmap.org/way/1571602896) 为变电站。其余组屋旁的模拟百叶间不作为垃圾站计入。另有 [335061811](https://www.openstreetmap.org/way/335061811) 靠近 965 座，服务通道切入现有底座，须保留开口再另行建模。

## 复核

在游戏目录执行 `node check-sg-bin-centres.mjs`。检查建筑、道路的来源编号、墙面宽度、屋脊方向、网格边界、门牌及巴士净空。沿通道两条边线与中心线以不超过 18 厘米的步长走到门前再原路返回。两处共 498 步，向门内试走六次均受到原碰撞体阻挡。两个近景模型合计 1,082 个三角面，沿用原有远景裁剪距离。

用固定文件名在本机临时目录复看两处街面和屋顶。原版和修改版分别用同一组机位，复查完成后可清理该临时目录。

```sh
CAMS='{"blk743":[-13480,1.7,323.3,1.68,-0.02,0,0.89,0.51],"blk719":[-13631,1.7,591.8,-1.46,-0.02,0,0.89,0.51],"roof743":[-13485,19,325,1.68,0.59,0,0.81,0.51],"roof719":[-13637,12,594,-1.28,0.44,0,0.84,0.51],"night743":[-13480,1.7,323.3,1.68,-0.02,2,0.89,0.51]}' \
  WEBP=1 WIDTH=780 node render-sg.mjs ../../.ci/bin-study blk743 blk719 roof743 roof719 night743
```

地图数据 © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)，ODbL 1.0。[HDB Property Information](https://data.gov.sg/datasets/d_17f5382f26140b1fdae0ba2ef6239d2f/view) 采用 [Singapore Open Data Licence 1.0](https://data.gov.sg/open-data-licence)，用于核实附近的组屋地址。原始文件摘要见 [fronts.json.gz](fronts.json.gz)。
