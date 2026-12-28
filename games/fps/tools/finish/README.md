# 武器表面

本项目用 Material Maker 1.8 制作以下节点图。仅烘焙线性粗糙度，图中的噪声全部由固定种子生成，没有引入外部贴图。现有颜色、法线、木纹方向和活动件沿用原稿。

| 节点图 | 用途 |
| --- | --- |
| [oxide](oxide.ptex) | 保留 2.17.0 M4A1 枪身原有氧化金属，作为对照 |
| [blue](blue.ptex) | 发黑钢的局部反射变化，刀柄保留较宽的反射带 |
| [satin](satin.ptex) | 银色套筒、刀刃和手雷拉环的细方向纹 |
| [grain](grain.ptex) | 顺木纹的细长反光，覆盖 PPSh-41、M1 加兰德、毛瑟 C96 和 MG42 |
| [mould](mould.ptex) | 聚合物和手雷涂层的细密哑光 |
| [powder](powder.ptex) | VMX 氧化外壳的细粒哑光和窄边反射 |

AK47 和莫辛纳甘使用独立的原稿图集和按需 ORM。涂层按网格所属的枪、部位与原始材质选择，保持瞄具、配件和衣物的共享材质不变。

## 离线重建

在 WSL 的游戏目录运行，Material Maker 的工作目录设为 Windows 安装目录。输出写入独立临时目录。

```bash
out=$(mktemp -d)
target_dir=$(wslpath -w "$out")
for name in oxide blue satin grain mould powder
do
  source_file=$(wslpath -w "$PWD/tools/finish/$name.ptex")
  (
    cd '/mnt/d/Program Files/Material Maker' || exit 1
    ./material_maker.exe --export-material --target 'Godot/Godot 4 Standard' --size 512 -o "$target_dir" "$source_file"
  )
  node tools/finish/bake.mjs "$out/${name}_orm.png" --check || exit 1
done
```

当前机器已启用等待渲染设备初始化的兼容设置。程序退出可能提示资源释放，复核实际图像和量化结果。去掉 `--check` 后，脚本会更新 [models.js](../../dist/models.js) 中对应的常量，VMX 的 powder 单独写入 [collection.js](../../dist/collection.js)。离线打包依赖已有的 `@napi-rs/canvas`。

## 运行和对照

- 将 512 × 512 的绿色通道按 16 × 16 像素分区取均值，量化为 32 × 32、每像素 4 位的平铺纹理。每张原始数据 512 字节，随模型脚本发送。首次使用才为对应材质解码，启用线性采样和多级渐远纹理。
- VMX 外壳贴近画面中心，单独按 8 × 8 像素分区采样为 64 × 64，保留 12 档粗糙度，2,048 字节。沿用原有细颗粒法线，去掉旧的彩色方向纹。其余镜座继续使用原材质。
- WebGL 使用同一份几何和粗糙度。软件绘制从同一通道双线性取样，把顶点反射强度保存在弱引用缓存中。展台另有柔光和轮廓光，战场路径不使用展台补光。
- 用 `node tests/oxide.test.mjs` 检查 M4A1 的材质边界、纹理范围和轮廓。用 `node tests/finish.test.mjs` 检查全枪的两档网格、图集和 UV。基准对照先保留相同的配装、光照、相机和回放帧，使用没有调用 `coat(gun,id)` 的临时副本，单独启用既有的 oxide 作为对照。再分别看斜射高光、举枪、换弹和检视。
