# G700 套房的羽绒被

[绗缝节点图](ivory-baffle.ptex) 是为 Villa 绘制的五列六排方格绗缝。Material Maker 1.8（MIT）内置的 Pattern 节点给出基础起伏。自绘的 Sateen 节点对绗缝线作小幅偏移，在交叉收针点压暗，在上沿折回处加入遮光。没有外部照片、成品布料或第三方贴图。

## 制作与复核

在 Material Maker 安装目录运行以下命令。用实际的绝对路径替换示例中的两个路径。将中间输出放在独立目录，保留图源和烘焙数据即可。

```powershell
.\material_maker.exe --export-material -t Blender --size 512 -o "<输出目录>" "<工作树>\games\villa\assets-sources\ivory-baffle.ptex"
```

检查日志中没有着色器错误，并检查本次生成的 `ivory-baffle_albedo.png` 为 512 × 512 的灰阶绗缝。程序退出时可能提示仍有资源在使用。用 Python 3 和 Pillow 在仓库根目录运行下列命令。

```sh
python3 games/villa/assets-sources/prepare_g700_duvet.py <输出目录>/ivory-baffle_albedo.png
```

[离线采样](prepare_g700_duvet.py) 在原先的 20 × 24 网格上按顶点做局部平均。折回处对应图片上方。共 525 个字节的[明暗数据](../src/villaG700Quilt.ts)供[同一件被子的两种铺法](../src/villaG700ServiceLinen.ts)使用。原始灰阶表示相对明暗，映射到顶点色后再乘上套房灯光。所有折边、枕头、滚绳、床尾巾及过道净空保持原样。网页不加载节点图或 PNG，不增加贴图、材质、网格和实时灯光。这套方法表现绗缝和起伏，无法表现独立纱线的法线和反光。

## 游戏内对照

在改动前后分别选同一时段和上海赛道环线，使用[相同的观景巡航流程](../tests/villa-grand-trip.local.ts)。在主卧铺好夜床、躺下和起身整理后按同样时点取景。对照暖灯下的折角、躺下时的绗缝和日床状态，检查翻身、阅读灯和收床。餐叙时另外检查[瓷盘](G700-COUPE.md)。
