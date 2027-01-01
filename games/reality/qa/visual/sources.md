# V02 · 建模源件和可复现导出

[来源表](sources.json)使用游戏目录内的相对路径。源件、打包器、游戏实际读取的字节各自记录 SHA-256。文件改名或改版时保留资产标识。新资产使用小写的城市、地点或对象、零件三段名。材质保留通道意义、取样尺寸和网格坐标。模型要写明原点、局部轴和量化单位。游戏按米计算，Y 朝上。轮组按左右轮的实际外侧定位。材质和模型使用本地工具原创制作。工具的许可证用于指明工具来源，不替代地图、图片或商标授权。

## 生产来源

| 标识 | 制作与游戏输出 | 核对重点 |
| --- | --- | --- |
| sz.3b.travertine | [洞石](../facade/travertine.ptex) → cloud-travertine | 原生 512²，明暗带、孔洞和嵌入纹理 |
| sz.3b.counter | [接待台](reception.py) → cloud-counter | 8 个带倒角或圆角的闭合体，0.1 毫米 |
| sg.road.lane | [道路](../materials/asphalt.ptex) → sg-asphalt | 256 × 512，轮迹与集料分层 |
| sg.road.chip | [集料](../materials/chip.ptex) → sg-chip | 石粒 512²，粗糙度与洼地各 256 × 512 |
| sg.ntu.glass | [玻璃](../facade/glass.ptex) → sg-ntu-glass | 128² 反射起伏 |
| sg.building.slab | [混凝土](../facade/slab.ptex) → sg-slab | 128² 细孔，车库、橱窗、门厅和[文礼站厅](../../dist/sg-boon-fixtures.js)的地面 |
| sg.hardware.hairline | [金属](../facade/brushed.ptex) → sg-brushed | 256 × 128，拉丝方向随 UV。文礼站天花板和金属件也取用这个纹理 |
| sg.a22.sidewall | [橡胶](../facade/rubber.ptex) → sg-rubber | 256 × 128，转向轮、驱动轮 |
| sz.b203.oak | [木材](../facade/oak.ptex) → cloud-oak | 512 × 256，烘焙店细木工 |
| sg.a22.centre | [轮心](../wheel-pilot/build.py) → sg-a22-centre | CAD 半径、深度与螺母，毫米 |
| sg.a22.axles | [前后轴](../wheel-pilot/press.py) → sg-a22-press | 轮轴居中，局部 Z 向车外，毫米 |
| sg.621.panel | [电梯](lift.py) → sg-lift-panel | 背板中心，毫米 |
| sg.621.cassette | [信箱六件](cassette.py) → sg-cassette | 每格门板中心，0.01 毫米，+Z 朝外。含雨挡、卡框、衬卡与三层锁具 |
| sg.78.pull | [门拉手](pull.py) → sg-pull | 玻璃面，0.1 毫米 |
| sg.78.jacket | [西装](jacket.py) → sg-jacket | 中缝居中，0.5 毫米 |
| sz.b203.bread | [四种面包](oven.py) → cloud-pastries | 托盘接触面，0.1 毫米 |

Material Maker 1.8 的 8 份原图各自导出 512 × 512 的 PNG，固定 46 个节点的种子。检查从唯一材质输出回溯的全部节点，拒绝断链、孤立点和环。游戏使用打包后的专用字段，单通道强度不等同于完整的 PBR 贴图组。轮组和硬件使用 build123d 0.15.0，服装和食品使用 Blender 5.2.1。中间 GLB 使用仓库已有的 glTF Validator 校验。网页只用游戏自产的静态模块。

[27111 号线路牌](../sign-pilot/README.md)只在设计阶段用 CAD 验证，单独记录 make.py。正式画面沿用本项目站杆、牌面和站棚。

## 地理、程序生成与旧图像

- 新加坡 13 份 sg/*.bin 按压缩和解压两套摘要对照。坂田锁定 geodata、traffic-data、transit-data。详见 [DATA](../../DATA.md) 的 OpenStreetMap、HDB、URA、NEA、3D-GloBFP、CMAB 和各地点资料。地图轮廓、估算高度、人工分格、虚构橱窗道具须区分。
- 程序几何按游戏源码复建。新加坡由 [sg-net](../../dist/sg-net.js) 组织地块，[sg-world](../../dist/sg-world.js) 组装场景。坂田读取 [geodata](../../dist/geodata.js) 并由 [city](../../dist/city.js)、[cloud-district](../../dist/cloud-district.js)、[cloud-park](../../dist/cloud-park.js) 等构建。几何与绘制分别由 [geo](../../dist/geo.js)、[render](../../dist/render.js) 和 [软件光栅](../../engine.ts) 处理。两城画面和车辆按[基线](README.md)复测。
- 9 个独立 WebP 和 3 个内嵌图库共 65 张，12 个文件与[拆分时的版本](https://github.com/Carrick-K7/carrick-games/commit/c3c68552f248bb8b3f9b7e9d6da0affc2b76e4f6)逐字节相同。来源表保留放置位置、直接使用者、像素尺寸和各张摘要。此处仅证明本项目沿用。单独外发、用于其他作品或重新授权前需另核初始来源。dist/validation 中的验证帧不计作游戏贴图。

## 离线重建与审阅

在游戏目录操作。先用已安装工具的绝对路径设置 CGR_CAD（含 build123d 的 Python 解释器）、CGR_MM、CGR_BLENDER。在 WSL 调 Windows 可执行文件时填挂载路径，并把 CGR_WINDOWS_TEMP 指向可写的 Windows 临时目录的挂载路径。按工具或单个标识也可选择子集。命令只把审阅候选写到标准输出。

```sh
node check-visual-sources.mjs
out=$(mktemp -d)
node qa/visual/inventory.mjs --preview > "$out/proposed.json"
node qa/visual/rebuild.mjs all > "$out/exports.json"
diff -u qa/visual/sources.json "$out/proposed.json"
diff -u qa/visual/exports.json "$out/exports.json"
```

- [清点器](inventory.mjs)不执行资产脚本。它解码 WebP 和打包字段，检查文件名、读者、图连通性、单位、目录及内容。纳入新源件时要人工比对提案、改动对象和画面后才能采纳。
- [重建器](rebuild.mjs)仅用于可信本地源。每件在两个新目录分别生成，必须两次都与已审阅运行文件一致。对照[导出记录](exports.json)时区分解释器或程序二进制差异、PNG 字节差异、网格与最终游戏数据差异。检查器不自动更新来源表或收据。
- 每件完成或出错都回收本次生成的临时目录。保留源件、编译结果、摘要及复核证据，清除重复 STEP、GLB、PNG、中间分帧和工具日志。正式验证只读已存记录，无需 Windows、CAD 或 Blender。

## 首批双重建

2026 年 12 月 29 日补入 3B 两件。两次洞石烘焙结果相同，程序退出时有资源释放提示，PNG 解码及最终游戏字节核对均通过。两次接待台导出均与网页输入逐字节相同。累计 8 张节点图、7 组网格、30 份导出记录。两份尺度校准脚本另在 [V00 校准记录](studio.md)核对，不计入游戏件数。

2026 年 12 月 28 日对照 13 份源件共 26 次。7 份节点图各自两次输出相同 PNG，打包后与对应游戏字段完全相同。14 次 Material Maker 退出均有资源尚未释放的提示，命令正常结束，单独解码了全部 PNG。4 份 CAD 各自生成两次，游戏模块摘要一致。西装 1,824 面、四种面包共 6,320 面，两次生成的 GLB 各为 0 错误、0 警告，压入游戏模块的字节均一致。此处核对导出复现。实际视觉、遮挡、碰撞和动态表现按 [V01 的逐点记录](PROGRESS.md) 判断。

在另一个临时目录里逐个构造六个错误样本。分别解除拉丝材质的种子锁、给输出加自环、截断 snacks.webp、缩短金属字段、把食品模型第二次 GLB 检验改成 1 个错误、截断 fronts.bin。每一次清点都拒绝了受损样本，恢复原件后 26 份重建记录全部通过。损坏文件均已移除。
