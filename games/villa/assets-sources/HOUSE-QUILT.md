# 主宅的绗缝床品

[主宅方格绗缝](residence-baffle.ptex)沿用了 Villa 在 G700 上制作的棉缎节点图。这次把七列六排的格子铺满主卧床面，客卧从反方向裁出其中六列，让两个房间的绗缝尺寸接近。Material Maker 1.8 的 Pattern 节点给出基础起伏。自绘的 Cotton sateen 节点模拟布料受拉时略有偏移的缝线与收针点。翻边和床尾巾的三道接触影随裁片弯曲。未使用外部素材。

## 离线制作

在 Material Maker 安装目录下，用绝对路径替换下面的示例路径。给本次导出使用单独的空目录。

```powershell
.\material_maker.exe --export-material -t Blender --size 512 -o "<输出目录>" "<工作树>\games\villa\assets-sources\residence-baffle.ptex"
```

检查日志、七列六排的灰阶图和上方翻边的位置。Material Maker 退出时可能提示仍有资源在使用。在仓库根目录用 Python 3 和 Pillow 复核生成的数据。需要更新时显式追加 `--write`。

```sh
python3 -B games/villa/assets-sources/prepare_house_quilt.py <输出目录>/residence-baffle_albedo.png
```

[采样脚本](prepare_house_quilt.py)将 512 × 512 的灰阶导出图缩至 112 × 56，每个点保留 4 位明暗值，共 3,136 字节，转为 [Base64 数据](../src/villaHouseQuiltData.ts)。网页不加载源图或节点图。沿用原有织物图集中的 128 × 64 区域，左右各留 8 像素，上下各留 4 像素。织物细纹和粗糙度仍按米采样，绗缝图在一床被子上只铺一次。被面、床尾巾与翻边使用同一组起伏，保留床垫接触面与垂边。

## 复核

[床品裁片用例](../tests/villaBedTailoring.test.ts)检查两种宽度的排布、纹理方向、折边明暗、滚绳、流苏与床框净空。[家具实景几何](../tests/villaFurnitureAtelier.test.ts)检查实际支承面和合批预算，[织物用例](../tests/villaSewnInteriors.test.ts)检查图集容量和细纹比例。日间和开灯后在两间卧室分别查看床尾、枕边和床侧，核对格子在包边处连续、床尾巾贴合、床边能坐卧及镜面中的固定床品。
