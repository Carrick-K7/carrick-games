# 武器、装备与港区表面

## 2.22.37　火焰、烟柱与尘雾

- [体积烘焙](volume.mjs)沿视线按 25 层积分密度与入射光，生成本款的 2048 × 2048 烟火图。64 格分别占 256 × 256，首帧采用每格 32 × 32 的四位调色板。高清与首帧同源，按格校验，不从外站读取图片。
- 从游戏目录重建。复核时使用 `--check` 和 `tests/volumes.test.mjs`，无需写入。程序只保留 [WebP](../../dist/art/plumes.webp) 与[首帧色表](../../dist/plume-mip.js)，无需存储体素或中间序列。

```bash
node tools/finish/volume.mjs --write
node tools/finish/volume.mjs --check
node tools/resources.mjs
node tests/volumes.test.mjs
```

## 2.22.36　地面沉积和飞屑

- 使用下文勤务车同一批 Material Maker 1.8 导出的 `cinder` 与 `flake` 线性通道。[合成器](deposits.mjs)与[运行时首帧](../../dist/deposits.js)共用四格覆盖函数。高清图为 1024 × 1024，各格边界留空。解码后逐点查透明度、着色面积和透明度加权色差。
- `$out` 与 `$second` 为两次独立导出的 ORM 目录。以下命令从游戏目录运行。只检验时跳过写入和清单生成。

```bash
node tools/finish/deposits.mjs "$out" --write
node tools/finish/deposits.mjs "$second" --check
node tools/resources.mjs
node tests/ruins.test.mjs
```

## 2.22.32　勤务车与损坏车漆

- [烟熏](cinder.ptex)和[漆片](flake.ptex)为 Carrick FPS 原创的 Material Maker 1.8 节点图。参照下方 1024 像素的 ORM 导出方法，将 `cinder flake` 各自导出两次，文件名保留 `cinder_orm.png` 和 `flake_orm.png`。外部照片、游戏模型和游戏贴图均未用于制作。
- [离线合成](cinder.mjs)从线性绿通道生成烟尘、烧蚀、裸露底材和残漆。用同一张 1024 × 512 的 sRGB 图生成 64 × 32、每点四位的首帧颜色，高清图仅在附近有残骸且未启用节流时按需获取。使用已有的车体法线和粗糙度。贴图坐标由解码器在变形前按车体米制坐标和三角面投影方向重建。
- [雕塑脚本](../courier.mjs)按停车位置复用模型，[运行时](../../dist/fleet.js)从现有涂装图下沿取车号。保留两个细节档的轮心和碰撞边界。玻璃朝内的衬层必须同时遮住对侧和斜前方的目标，改动时复测侧窗看向前风挡的角度。

```bash
node tools/finish/cinder.mjs "$out" --write
node tools/finish/cinder.mjs "$second" --check
sh tools/rebuild.sh atlas
node tools/compact.mjs --models
node tools/resources.mjs
node tests/motorpool.test.mjs
node tests/fleet.test.mjs
node tests/compact.test.mjs
```

## 2.22.30　港区地坪、标漆与水面

- [积水](runoff.ptex)和[石粒](chips.ptex)均为本款使用 Material Maker 1.8 自制的周期节点图。按下文 1024 像素的 ORM 导出方式分别将 `runoff chips` 导出到两个独立目录。离线[地面制作](yard.mjs)只读取线性绿通道，将积水的纵向接缝在第二相位间平滑交接。旧路面原图及制作历史仍可在 2.22.29 的版本中查阅。
- 三档颗粒按同一重复尺度生成 2048² 不透明 sRGB 沥青图。道路不烘入固定太阳方向。线性数据每张 128²、四位量化，写入[水面模块](../../dist/harbor-water.js)。运行时共享一张有 mipmap 的独立 RGBA8 数据图，RG 为有符号坡度的偏移编码，B 为颗粒，A 为低频积水。软件渲染按相同世界坐标和纹素中心读取。车身材质替换不再改变波纹。
- 从游戏目录运行以下命令。新脚本引用本地导出，不联网，第二次输出应能原样重建图像与内联数据。

```bash
node tools/finish/yard.mjs "$out" --write
node tools/finish/yard.mjs "$second" --check
node tools/compact.mjs --surfaces
node tools/compact.mjs --surfaces --check
node tools/resources.mjs
node tests/yard-surface.test.mjs
```

## 2.22.11　木托、皮革、聚合物与铸壳

- [木材花纹](figure.ptex)、[导管](vessels.ptex)、[压纹皮革](nubuck.ptex)和[注塑细粒](resin.ptex)均为 Carrick FPS 使用 Material Maker 1.8 制作的原创周期性节点图。以本页的 1024 像素导出方式将 `figure vessels nubuck resin` 分别输出到两处临时目录。不使用外部照片或在线工具。
- [离线制作](stock.mjs)沿同一弯曲坐标分配木纹、深浅色带和断续导管。皮革由带扰动的压纹和窄褶构成。颜色分别输出为 2048 × 1024 和 1024² 的 sRGB 贴图。木纹保留 128²、皮革及模压颗粒各保留 64² 的四位标量场。注塑件用[共享的 512² 斑点底色](../../dist/collection.js)，铸壳复用底色和颗粒，另设凹凸强度与金属度。钢件的划痕只留在原有金属颜色图。
- [战场材质](../../dist/finish.js)在 512² 的线性法线和粗糙度中保留细节。[部件涂层](../../dist/models.js)先平衡 32² 宏观图两端的突变，再以 256² 叠加局部粗糙度差。按源材质和用途缓存。分区反光继续使用未插值的原始分位数，避免因放大后分布变窄而抬高亮斑。软件路径沿用原有 32² 的逐顶点响应。原稿 GLB 使用自己的图集。

从游戏目录复查。先用独立目录留存替换前的制作结果。预览图在临时目录中对照完毕后再选入，随后再生成一次资源清单。

```bash
node tools/finish/stock.mjs "$out" --write
node tools/finish/stock.mjs "$second" --check
node tools/compact.mjs --surfaces
node tools/resources.mjs
node tools/finish/inspect.mjs
node tests/surface-response.test.mjs
node tests/stock.test.mjs
node tests/finish-band.test.mjs
node tools/previews.mjs "$previews"
```

## 2.22.10　布料与防滑胶

[迷彩色块](lichen.ptex)、[织物纤维](selvedge.ptex)和[模压细粒](grip.ptex)由本游戏原创的 Material Maker 1.8 节点图生成。使用固定种子和离线标量场，不引入第三方照片、在线服务或运行时依赖。

沿用下节的临时目录和 1024 像素导出命令，将循环名单换成 `lichen selvedge grip`。在两个独立目录各导出一次，检查各自的 `*_orm.png` 后从游戏目录执行下列命令。保留原始节点图，临时目录中的重复通道可在核对摘要后清理。

```bash
node tools/finish/textile.mjs "$out" --write
node tools/finish/textile.mjs "$second" --check
node tools/finish/inspect.mjs
sh tools/rebuild.sh arms
node tools/compact.mjs --models
node tools/compact.mjs --surfaces
node tools/resources.mjs
node tests/sleeve.test.mjs
node tests/surface-response.test.mjs
```

- [通道处理](channels.mjs)与金属共用。用绿色线性通道恢复周期性标量场，先插值再分离六种颜料。[印花](textile.mjs)把不规则色块、细纱和防撕裂加固线分开处理，2048 × 2048 的 sRGB 底图保留低对比织纹，供两条渲染路径共用。防滑胶与织物各保留一块 64 × 64 的四位数据。
- [着色](../../dist/finish.js)分别生成 512² 衣料、256² 织带和 256² 包胶的法线与粗糙度。军服图集沿用原色并在独立的第二套 UV 上采样织纹。第一人称纱线底色在[材质装配](../../dist/collection.js)时生成。手套、袖口、士兵、手雷和使用包胶细节的镜座均需复看。
- 只有修改[袖筒](../equipment.mjs)时需要重烘手臂和首包模型。两条折边与布面共享顶点，展开边界合并两侧法线，折叠时按距腕轴的方向移动。用 [UV 检查](../../tests/mesh-surfaces.test.mjs)和[动作检查](../../tests/sleeve.test.mjs)分别验证变形前的展开和变形后的闭合。预览与资源清单复核同下节。

## 2.22.9　金属底色和微表面

[细粒层](etch.ptex)与[抛光层](wash.ptex)是本游戏原创的 Material Maker 1.8 节点图，使用固定种子，不读取照片或外部贴图。工具只在离线制作时使用。明暗随环境变化，主贴图不烘入灯光。独立 GLB 的颜色、法线和 ORM 继续配套使用。

从游戏目录运行以下命令。用新建的临时目录保存两个独立导出。只读核对使用 `--check`。确定要更新美术时用 `--write` 重建 `patina.webp` 和 `finish.js` 里的两个数据块，然后运行 `node tools/compact.mjs --surfaces`、`node tools/previews.mjs`、`node tools/resources.mjs`，复查预览后选入相符的文件并再次核对清单。

```bash
out=$(mktemp -d)
dest=$(wslpath -w "$out")
for name in etch wash
do
  src=$(wslpath -w "$PWD/tools/finish/$name.ptex")
  (
    cd '/mnt/d/Program Files/Material Maker' || exit 1
    ./material_maker.exe --export-material --target 'Godot/Godot 4 Standard' --size 1024 -o "$dest" "$src"
  )
done
node tools/finish/blacken.mjs "$out" --check
node tools/compact.mjs --surfaces --check
node tools/finish/inspect.mjs
node tests/surface-response.test.mjs
```

1. [生成器](blacken.mjs)读取两张 1024 × 1024 的绿色线性通道。输出 2048 × 1024 的不透明 sRGB 底色。先生成可平铺的底层和定向短划痕，写入同一帧 VP8 数据。只保留单帧容器，避免附加配置块改变游戏的长度校验。
2. 两组线性数据先做面积平均，再以 4 位存入 128 × 128 和 64 × 64 的采样表。DataTexture 在垂直方向与普通图片坐标相反，读取时反转行序。[生成法线时](../../dist/finish.js)对两端循环求差，抛光层只作用于粗糙度。原有部件的粗糙度分位数和 VMX 外壳继续按各自方案处理。
3. [检查工具](inspect.mjs)按材质名输出颜色统计、重复边缘、法线长度与方向、线性通道、粗糙度分位数和源数据摘要。再次运行前保留原版数据。确认两次独立导出重建一致后可清理本批临时图，不删除制作图、原稿、清单或验收证据。

## 部件粗糙度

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

### 首帧颜色与高清图一致性

`tools/compact.mjs --surfaces` 从随库的原图分别生成两档贴图。输入仍是原授权模型和本地制作的颜色贴图。两档天空沿用相同字节，开局路面保留既有滤波。其余颜色图用 [colour-mip.mjs](../colour-mip.mjs) 的两组参数，线性光下分轴滤波，回到 sRGB 后以 BGRA 交给 FFmpeg 的 libwebp。表中两列是 Lanczos 半径和质量。表面法线、材质数据、光照贴花和环境反射不走此处的 sRGB 滤波。

第一人称袖布与两队的迷彩共用 `ripstop.webp`。首局从同一张 2048² 原图生成 416² 和 448² 两档。布料沿两轴重复，滤波超出边缘时从另一边取样。WebP 编码前对首尾两列在线性光下各分配对侧 3/8 的颜色，减少相邻区块在接缝上的反差。这个权重只适合当前迷彩原图。更换图样或编码器后，用 `--detail` 的 `seams` 复核左右、上下两个方向。用同尺寸且未经边缘修正的三瓣 Lanczos 原图作为参照，`ratio` 是跨缝平均亮度差绝对值之比，`loss` 是亮度变化的平均绝对误差。最后对照身前袖口与角色背心周围的图案，避免误抹真实衣褶。

人物正、侧、背三视图来自 `operator.webp`。保留原始 1672 × 941 像素网格，避免衣褶和背包口沿重新对齐。执行 `--surfaces` 时，读取本款 `recon.bin` 里四档人物的实际 UV。逐三角形保护纹理外接矩形和两圈邻近纹素，包含双线性取样与凹凸差分需要的边缘。其余区域在**编码前**按 1、2、4 像素间距使用可分离的 1∶2∶1 线性光滤波，层级越粗，保留区域越宽。WebP 采用有损压缩，保护区仍需对照解码后的实拍。换模或变更 UV 后重新生成两档首帧包。原尺寸预览仍要接替为原图，检查新旧对象和纹理释放，不能仅以宽高判断。

三个模型包的 `0xfe` 编码在同一部件内查找前 255 个顶点。一个字节表示可复用位置的距离，0 表示直接读取三轴增量。还原从已解码的顶点获取坐标，后续增量从该位置继续累加。部件边界清空引用窗口，法线、UV、颜色、关节、索引和分区各自保留。对每包比较坐标、法线与颜色的 12 种无损组合，压缩后逐字节还原核对。

首局三个模型包统一使用可逆索引编码。更新贴图前先执行 `node tools/compact.mjs --models --check` 和 `node tests/mesh-packing.test.mjs`，检查每个对象解码后的顶点、法线、UV、索引和剔除范围。首局验证在四个模型与表面请求之外，弱网档还需计入 `field-fx.mp3`。

```sh
node tools/compact.mjs --surfaces --check
node tests/colour-mip.test.mjs --detail
node tests/compact.test.mjs
```

[测量脚本](../mip-study.mjs) 对相同 UV 区域按像素覆盖率积分，计算 D65 下的 CIEDE2000。两种网格分别为 24 × 24 和 64 × 64。方向一致性取水平和垂直中心差分与线性光三瓣 Lanczos 参照的归一化内积。使用同一源图、同一尺寸计算。换图后还要看实机明暗边缘、缝线和机械接缝。不要为缩小色差把轮廓一并抹平。

在同一台设备上以 `tools/surface-study.mjs` 的相同机位、`--field --light --lens` 和相同画质分别加 `--surfaces=original`、`--surfaces=opening` 和 `--surfaces=field`。三组都使用首局几何，区别仅为贴图等级。三次采集各取新名称，按仓库浏览器锁逐次运行。`node tools/mip-study.mjs <原图组> <首帧组或常规组>` 核对机位、绘制次数、三角形和图片摘要后输出色差。2560 × 1440 屏幕按 32 × 32 像素分区。该项单独反映颜色，仍需对照图像检查纹理和边缘。
