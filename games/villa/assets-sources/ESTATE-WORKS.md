# 庄园设施与户外活动

1.45 的轮廓、几何、挂板孔纹、火焰和水迹均在 Villa 内制作。橡木和石材沿用[主宅材质及出处](INTERIOR-FINISHES.md)，只调整车库木条的贴图方向、偏移与凹凸强度。无外部模型、图片、远程资源或新增网页依赖。保留原有交互、存档和居民开关。

## 收藏车库

- [展位](../src/villaMotorGallery.ts)沿用五个入口、单排车位和人行带。木条用带倒边的截面，接在顶板上。高窗与门洞分开，地面使用浅石材和分段嵌条。走到皮卡旁检查驾驶位的门框和出口。
- [维修角](../src/villaMotorWorkshop.ts)保留五处碰撞范围。工作台上的挂板用一张 32 × 32 循环纹理表现孔边的明暗。挂钩、九件工具、套筒和五层工具车均有实体轮廓。千斤顶、备胎、充电柄和垂下的线缆均为陈设，没有新增可领取工具、充电或维修指令。
- [离线脚本](prepare_villa_spanner.py)用 build123d 0.15.0 的曲线和布尔孔生成双头扳手坯，单位为毫米。开口端转 15°，另一端为十二角通孔。脚本校验实体、轮廓长度和开口，网页端按 19、24、30 毫米三档缩放，挤出后倒边，转换为米并按材质合并。Python 与 build123d 仅用于离线校核。

在项目根目录用已安装 build123d 的 Python 重算并核对轮廓。

```sh
python3 games/villa/assets-sources/prepare_villa_spanner.py --check games/villa/src/villaMotorWorkshop.ts
```

## 机库与牵引

- [屋架和休息区](../src/villaHangarArchitecture.ts)有七榀桁架、十组维修柜和三组窗边座位。机库与跑道各自合并静态不透明网格，远处独立剔除。保留原有 2,000 × 45 米跑道及铺装接缝。
- [二十扇移门](../src/villaValleyAirfield.ts)沿两侧轨道分层收拢。实板和透明窗用两批独立顶点，沿用同一位移，包围盒覆盖整个行程。全开时在 3、6、8、10.35 米四个高度横扫中央 32 米，共检查 516 条射线。
- [牵引车](../src/villaGroundTug.ts)用机身方向和原有偏移定位。双叉从两个前轮外侧连接轮轴，滚动量按前后两次朝向的中线投影计算。以游戏机身截面为准，车顶降低后留有超过 13.5 厘米的保守净空。往返取 129 个姿态，校验连接点、转向中的正反向滚动和回到原位后的轮角。此处尺寸用于游戏模型间的配合。

## 球车、露台与水面

- [球车](../src/villaBuggyModel.ts)四轮分别采样草地高度，车身取四个高度的平均值。轮组、方向盘与两只球包复用原来的驾驶路径。每次转动或跨越草皮时复核翼子板、后架与轮胎的间距。近距离停车后判定相机是否位于车体内或通往球的视线是否穿过车体，避免靠近看车时整车消失。保留原有远距隐藏。
- [屋顶烤炉](../src/villaFurnitureTerrace.ts)保持原有铰链、热点和旋钮装饰。每台表针随自己的炉盖转动，[相对热度](../src/villaLeisure.ts)由烹饪阶段和计时计算，不表示摄氏度。翻面后继续升温，装盘后回落，离开时复位。灶火、鱼、餐具和蒸汽统一由[餐食模型](../src/villaLeisureKitchen.ts)更新。
- [草坪野餐](../src/villaLeisurePicnic.ts)的篮子、面包、水果、搪瓷杯和保温瓶放在格纹布上。检查烤鱼读档后仍有原来的烤痕，品尝只消耗一份。[浮床](../src/villaLeisureFloat.ts)沿两边增加扶手、接缝和气阀，饮料放在杯架中，移动时才出现尾流。

## 复核

- [车库](../tests/villaEstateWorks.test.ts)、[机库](../tests/villaValleyAirfield.test.ts)、[球车](../tests/villaBuggy.test.ts)和[户外模型](../tests/villaLeisureModel.test.ts)核对实体、间隙、交互与绘制预算。浏览器路线包括[取车与选装](../tests/villa-garage.local.ts)、[夜航往返](../tests/villa-grand-trip.local.ts)、[十八洞](../tests/villa-golf.local.ts)和[采收、垂钓、烹饪与泳池](../tests/villa-outings.local.ts)。读表针矩阵前要绘制一帧。
- [驾驶视线测试](../tests/villaRoadSurfaceScan.ts)按完整三角形的包围盒排除无关批次。蒙皮轮组每个姿态重新取点，仍由 Three 对三角形求交，并还原原网格、面编号和等距命中顺序。改变姿态后先更新世界矩阵和扫描器，再发射射线。只读外观测试共享静止闭合车辆，开合、转向和轮组运动仍独立建车。此项只用于测试。
