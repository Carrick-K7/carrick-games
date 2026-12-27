# 近看庄园里的宠物

六只宠物沿用 Villa 自有的骨架、步态、驻足和喂食过程。本轮在原几何、色板、毛发与羽片图集上制作。截面、纹理算法、着色和动作均在项目内原创，没有下载第三方模型、照片或贴图。

## 脸颊与眼窝

在本目录执行 `blender --background --factory-startup --python prepare_companion_faces.py`。使用 Blender 5.2。脚本按毫米建立对称笼架，平滑后检查流形与眼眶射线，把半侧截面写入 [villaCompanionFaces.ts](../src/villaCompanionFaces.ts)。点坐标按 0.1 mm 量化，纵向基准截面以毫米表示，导入后使用米。头部局部 +Z 朝鼻尖，+Y 朝头顶。

在[哺乳动物造型](../src/villaCoatMammals.ts)中，从正面投射眼睑、嘴角与胡须根部。长耳兔保持侧眼，耳缘短毛依附耳廓。闭眼是现有头部网格的形变。手喂时先把碗放稳，再按食物高度调整不同物种的探头距离。定时喂食继续按喂食器的碗口位置求解。

## 同一个材质

原有 256 × 128 纹理承担毛流、羽枝及喙鼻粗糙度。第二套 UV 每隔四个单位区分物种与部位，眼睛单独使用局部坐标。眼神光随视点变化。每个三角面只属于一个分区，食盘和床垫为零区。[着色函数](../src/villaCompanionGroom.ts)按顶点属性和矩阵求值，索引压缩仅为该函数引用额外放行。不得依赖顶点序号。

用[近景测试](../tests/villaCompanionPortrait.test.ts)验证压缩后的分区、两只瞳孔在眨眼和睡眠时能被遮挡、手喂时口鼻的净空。结合[毛羽检查](../tests/villaCoatPlumage.test.ts)和[回家路线](../tests/villa-homecoming.local.ts)复测。六只宠物与休息区共 40 次可见绘制，手喂盘隐藏时为 24,090 个三角形。
