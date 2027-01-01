# 建模质感提升 · 验收索引

版本号对应游戏候选。实际部署以[正式站当前版本](https://games.carrick7.com/reality/current.json)和[发布状态](https://games.carrick7.com/release-state/reality.json)为准。同一批的代码、样本清单与测量保存在同一提交。高清原图用于制作独立的离线对照页，复查后清除可重建的重复分帧和试算数据。

## V00 与 V01

**V00.01–10 已完成。** 对照[原始机位与快照](README.md)和[材质、资产与尺度复核](studio.md)。记录使用实际版本，当前发布状态与历史验收分开。下表 V01.1 至 V01.7 为制作批次，按原规划分别对应 V01.01–03、04、05、06、07、08、09。[V01.10 的样件决定](decisions.md)已逐件核对。包含 621 入口左右 45° 和一米箱门的三版复查。

| 项目 | 已取得的证据 | 后续边界 |
| --- | --- | --- |
| V00 · 2.11.0 固定基线 | [相机及取景](README.md)，新加坡 100、坂田 60 处昼夜。27 款车各 8 个角度。另有街面、车流、后视镜与小地图 | 新试点在打开新模型前固定局部相机。共同渲染路径变化时重测两城 |
| V00 · 2.12.0 制作规范 | [61 条重点资产及 6 条问题](register.mjs)，1 米样件跨工具读回最大误差 0.000268 毫米。八种材质、五种形状、六档距离。[两条绘制路径](swatch.json.gz)各 42 帧、106 个样本 | [只读校验](../../check-visual-studio.mjs)。固定样本与版本，后续增加的生产源件另行登记。未处理的问题保留待验 |
| V01.1 · 2.11.0 裕廊西 621 | [门厅几何](../../check-sg-lift.mjs)、[逐帧对照](audit-lift.mjs)、[街景、车流和地图](audit-traffic.mjs)、[帧率](../materials/README.md) | 只覆盖这一栋，不替代整区复核 |
| V01.2 · 2.12.0 丹戎巴葛路 78 | [橱窗与工具复建](window.md)、[两条渲染路径](window-images.json.gz)、[横移](window-motion.json.gz)、[几何](../../check-sg-tailor.mjs) | 保持骑楼净宽及真实门牌 |
| V01.3 · 2.13.0 裕廊西 659（V01.05） | [空间立面和首层](deck.md)、[几何](../../check-sg-upper.mjs)、[两条渲染路径](deck-images.json.gz)、[横移](deck-motion.json.gz)、[坡地](terrain-proof.mjs)、[全城](deck-district.json.gz)、[车流](deck-edge.json.gz) | 329 个陈列位，240 辆车。五处驾驶通过，地下慢帧接近下限。上层只供观察 |
| V01.4 · 2.14.0 南大医学院 40429 | [幕墙与两翼](medicine.md)、[画面](medicine-images.json.gz)、[横移](medicine-motion.json.gz)、[几何](../../check-ntu-envelope.mjs)、[公交视野](medicine-edge.json.gz)、[镜面回读](medicine-mirrors.json.gz)、[提交给显卡的指令](medicine-clips.json.gz) | V01.06 采用两翼的 174 间模拟内装，保留 18 个地块角点和 27111 站位置。远景继续用完整立面。 |
| V01.5 · 2.15.0 MAN A22 双轴轮组 | [双轴](axle.md)、[图像](axle-images.json.gz)、[旋转](axle-motion.json.gz)、[27 款车](axle-studio.json.gz)、[几何](../../check-a22-gear.mjs)、[四倍抗锯齿复核](axle-samples.json.gz)、[车门修复对照](berth.json.gz)、[边缘和后视镜](axle-edge.json.gz)、[裁剪复核](axle-clips.json.gz)、[两次轮组装配对照](axle-assembly.json.gz) | V01.07 前后轴沿用原接地点。只对 A22 启用新轮盘和胎面。 |
| V01.08 · 2.16.0 新加坡露天沥青 | [材质与移动](tarmac.md)、[画面](tarmac-images.json.gz)、[运动](tarmac-motion.json.gz)、[四版](../materials/aggregate.json.gz)、[两城车辆](tarmac-studio.json.gz)、[全城原图](tarmac-boundary.json.gz)、[远处路面](tarmac-lossless.json.gz) | V01.08 裕廊西、南大、滨海湾。现有隧道路面和车辆转台单独作为对照。 |
| V16.01–02 · 2.16.1 文礼换乘站西厅与东厅 | [站厅和机位](interchange.md)、[实体检查](../../check-sg-boon-fixtures.mjs)、[中心采样与软件](interchange-images.json.gz)、[默认抗锯齿](interchange-display.json.gz)、[B3 横移](interchange-motion.json.gz)、[车道净空与出站视线](../../check-sg-boon-deck.mjs)、[驾驶位](interchange-cab.json.gz)、[玻璃、加载、植被和绘制九版](interchange-transmission.json.gz)、[高分辨率材质加载](../../check-sg-boon-load.mjs)、[JM16 驻车](interchange-garage.json.gz)、[拉手近景与构建复拍](interchange-readback.json.gz)、[植被边界检查](../../check-sg-boon-trees.mjs)、[两城可见范围](interchange-frustum.json.gz)、[小地图](interchange-radar.json.gz)和[裁剪面](../../check-render-state.mjs) | 单独复核文礼西厅与东厅。兀兰等枢纽、运营分配及线路逻辑单列。 |
| V01.09 · 二层补充 · 2.17.0 坂田天安云谷 B203 橱窗 | [商业街复核](cloud.md)、[静帧](cloud-images.json.gz)、[步行](cloud-motion.json.gz)、[全城](cloud-boundary.json.gz)、[几何](../../check-cloud-oven.mjs)、[默认抗锯齿](cloud-display.json.gz) | 作为 V01.09 的二楼对照。保留 60 件陈列、16 组托盘和实体灯具，首层独立验收。 |
| V01.09 · 2.17.1 坂田云谷 3 栋 B 座首层入口 | [入口复核](foyer.md)、[静帧](foyer-images.json.gz)、[横移](foyer-motion.json.gz)、[几何](../../check-cloud-foyer.mjs)、[抗锯齿](foyer-display.json.gz)、[门廊计时](../../check-foyer-motion.mjs) | V01.09 首层沿原轮廓开口。保留原街面、步道及五处上层商业点，核对十组昼夜材质。 |

## V02 · 制作、复建与导出

本表记录 2.17.2 的制作工具和限定的样本范围。使用[分步说明](../production/README.md)可以区分构建输入、实际游戏绘制、离线交换和历史对照。GLB、CAD、Blender 和材质工具只在离线阶段使用。

| 原规划 | 实测内容 | 查验 |
| --- | --- | --- |
| V02.01–02 | 8 份材质节点图、7 组导出网格使用稳定名称，记录来源、单位、轴向与部件。另列 65 张原有图像和 16 项地图输入 | [制作索引](sources.md)、[部件清单](librarian.json)、[命名和部件检查](../../check-art-parts.mjs) |
| V02.03 | 圆管、型钢、螺母、轮毂、铰链、管夹和栏杆七种参数件的 12 个实体，共 56,924 个三角形 | [参数](../production/hardware.json)、[造型](../production/sections.py)、[实测](../production/sections.json.gz) |
| V02.04–05 | Blender 标准工程读回 21 个节点、12 个网格、4 套材质和 24,620 个法线样本。网页继续使用米、Y 轴向上、车头朝 −Z | [标准工程](../production/bench.py)、[复核](../../check-art-sections.mjs)、[量具](studio.md) |
| V02.06–07 | 坂田现有车辆与城市共 6 组分别导出两轮，4,154,173 个三角形、48,724 个部件。GLB 标准验证器错误和警告均为零，保留提示。RMG1 检查顶点、材质、实例与轴心 | [导出器](../../export.mjs)、[读回](../production/mesh-codec.mjs)、[两次收据](../production/exchange.json) |
| V02.08 | 5 组离散模型中的 12,578 个三角形，27 个封闭体、15 个开放衣片。轮件另作孔壁和开口核验。WebGL 与 WASM 各 8 对装配图，每条路径各 22 处穿孔采样，轮廓匹配 | [几何](../../check-art-parts.mjs)、[装配视图](../production/rig.json.gz)、[两条绘制路径](../../check-art-exchange.mjs) |
| V02.09 | 15 组源件各两次复建，保存参数、工具版本、生成脚本、许可依据和运行输入摘要。历史位图的来源和局限单列 | [来源核对](../../check-visual-sources.mjs)、[导出数据](exports.json) |
| V02.10 | 原始母版、正式文件与验收缓存分开管理。只合并完整字节相同的临时副本，保留所有者的草稿及归档 | [目录保护](../../check-art-folders.mjs)、[分帧归档](../production/frames.mjs) |

### 2.17.2 候选复查

2027 年 1 月 1 日，按同一版本的 57 个模块、工具、字体和导出脚本逐项复查两轮坂田导出。两份日志重算出的记录与已审阅文件一致。组装轮毂在左右斜视和背视暴露出背景板宽度不足。扩大检验范围后重新取图，确认差异只在背景。见[检查台与两条渲染路径](../production/README.md#实机与软件光栅)。

选图页的版本字样更新，253 项取景输入中其余 252 项未变。Windows Chrome 159 和 RTX 5070 用默认四倍抗锯齿，按[2.17.1 原机位](foyer.md)重拍首层、横移及二层 B203 共 105 张 1920 × 1080 图片。101 张文件完全相同。另有 `reveal03-0` 6 个、`reveal12-0` 4 个、`reveal12-2` 2 个、`shelves2` 7 个像素相差一个色阶。复看门框遮挡、接待台、货架与吊灯，未见构件位置变化。夜景灯罩边沿仍可见折面，留在曲面验收中复查。

## V03 · 几何细节与曲面

| 项目 | 证据 | 范围 |
| --- | --- | --- |
| V03.01–02 · 2.18.0 裕廊西 621 门厅五金 | [实体和投影](geometry.md)、[双路径截图](geometry-images.json.gz)、[四倍抗锯齿](geometry-display.json.gz)、[行进](geometry-motion.json.gz)、[倒角试样](../production/edges.md)、[安装核验](../../check-detail-mesh.mjs)、[亮边取样](mail-edges.mjs) | 621 门厅采用钢槽和铝框的实体收边，五类材料各有一件 CAD 试样。这里的验收范围限于样件，仍需按使用距离复核其他门板、设备和家具。 |
| V03.03 · 车身曲面 | 待验 | E 200、911 Carrera 和 Jazz 的轮拱、灯罩、肩线与顶盖 |

## 后续验收顺序

- V03–V06 在样件上依次复查几何与曲面、材质、UV 烘焙和高清呈现。每项都保留 WebGL 与 WASM 的复查路径。
- V07–V10 光照、天气、道路和交通设施。关注行进时纹理稳定性、车灯、雨夜和桥下接触。
- V11–V19 从新加坡组屋、店屋、停车楼扩至站点、枢纽、校园、地标和植被。只把实测覆盖的地块计入相应批次。
- V20–V26 坂田场景、公交与小客车、驾驶舱和人物。保留车辆各部件的运动基准与站台净空。
- V27–V28 复查分级细节、分区视图、设备性能和最终画面。质量记录与[产品验收台账](../acceptance.json)分别统计，禁止按样板数量推断城市整体通过。
