# Villa 双层乳白玻璃吊灯

本作原创旋转剖面。沿用 Villa 原有电路、烟色金属、缎面黄铜、搪瓷与乳白色发光材质。尺寸来自游戏中的吊点和玻璃承座，没有引入外部灯具模型、图像或材质。[离线脚本](prepare_villa_opal.py) 使用 build123d 0.15.0（Apache-2.0）。

下碗、包边和上碗由贝塞尔曲线旋转成形。22 毫米高的深色隔圈在关灯时仍能区分两层灯罩。反光罩外侧折回半径为 12 毫米，内侧与玻璃在半径 258 毫米、高 5 毫米的位置共用一圈 28 段接缝。标准型直径 708 毫米，碗底低于灯具原点 132 毫米，灯颈接头高于原点 102 毫米。主卧与次卧保持横向缩放 0.83，茶室仍为 1.13。

在仓库根目录用装有 build123d 的 Python 运行。脚本会打印可直接放入 `makeCeilingFixture` 的七行剖面数据。可选 GLB 只表示用于测量的闭合外包络，不参与网页运行。

```sh
python -B games/villa/assets-sources/prepare_villa_opal.py --check games/villa/src/villaLightFixtures.ts
python -B games/villa/assets-sources/prepare_villa_opal.py --glb .ci/domestic-envelope.glb
```

CAD 的毫米半径与 Z 高度对应网页的米制半径及 Y 高度。网页仅旋转可见面，沿用原有合批。每盏灯的玻璃碗和反光罩占 1,092 个三角形，保留灯颈、吊线和顶盖后共 1,316 个，与原版相同。

吊线半径固定为 7 毫米。上下接头的开口半径为 5.5 毫米，在茶室放大后也能嵌入八边形吊线。12 边灯颈下缘藏入反光罩，最窄的平面处仍有搭接。[灯具单测](../tests/villaDomesticOpal.test.ts)从接缝和灯罩下方投射射线，核对 8 个房间的 14 盏灯。最低的玻璃碗距地 2.968 米，按现有角色跳跃高度仍留出约 253 毫米净空。
