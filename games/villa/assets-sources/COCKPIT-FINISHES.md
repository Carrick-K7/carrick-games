# 收藏车库的方向盘与五联表

本轮造型、材质函数和旋转剖面为 Villa 原创。尺寸取自游戏现有转轴、握圈、仪表刻线、挡风玻璃与驾驶位，不含外部车厂数据、图片或模型。车型名称沿用现有收藏车库。

## 皮革

[握圈源代码](../src/villaCabinWheel.ts)以 48 段环身和 14 点握把断面替代原 56×12 网格。内圈朝驾驶员一侧压入 1.6 毫米，并用顶点着色区分压口、滚边和掌心抛光区。两条 UV 接缝各自展开，先在闭环求法线，避免边界处出现明暗断点。每只圆握圈仍为 1,344 个三角形。Roadster 保留原来的两支开口握把，合计 920 个三角形。Cayenne 握圈和面盖共用内饰选色，粗糙度独立。

[材质函数](../src/villaMotorFinish.ts)在原 32×32 纹理内生成可平铺的细颗粒。每个格点错位，近邻单元交界处形成凹纹。红色通道存皮革凹凸高度，绿色通道保持原有车漆清漆粗糙度。两者独立使用模型 UV，握圈沿周长约每 32 毫米平铺一次。每车的车漆、皮革共用一张数据纹理，轮胎和脚垫继续用原材质。没有新增外部资源或网页依赖。

## 敞篷车仪表

[离线脚本](prepare_villa_dials.py)使用 build123d 0.15.0（Apache-2.0）生成两道金属表圈、暗槽、收口外壳和固定轴帽。剖面以毫米计量，指针平面后的原表面为深度零点，驾驶员位于负 Z 方向。[游戏代码](../src/villaCollectionDials.ts)把环截面转为米，绕 Z 轴旋转，沿用舱内外壳与金属合批。标准表壳直径 103.5 毫米，中心间距 104 毫米，表面到后盖仍为 48 毫米。五组指针和刻度继续由[原仪表驱动](../src/villaCollectionInstruments.ts)。

原每只表壳与滚边为 448 个三角形，新表壳和固定轴帽合计 428 个。五联表共减少 100 个三角形。用装有 build123d 的 Python 在仓库根目录复算并检查采样值。

```sh
python -B games/villa/assets-sources/prepare_villa_dials.py --check games/villa/src/villaCollectionDials.ts
```

## 复核

[专用单测](../tests/villaCockpitFinishes.test.ts)检查材质通道、合批、纹理展开、车型差异和表圈深度。整车上限沿用 [RoadPanels](../tests/villaRoadPanels.test.ts) 和 [MotorFinish](../tests/villaMotorFinish.test.ts)。[驾驶位](../src/villaRoadSight.ts)保持原视场角 64°。实景对照建议在相同车位、内饰选色和时间下，先看驾驶正前方，再低头至俯仰角 −0.32 弧度检查滚边。敞篷车还应在双向转向时核对刻度、轴帽和五针联动。
