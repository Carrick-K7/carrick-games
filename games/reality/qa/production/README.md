# V02 · 从母版到网页网格

范围为本轮的离线美术源件、可重建硬件和现有坂田导出器。游戏直接读取随版本发布的内容。网页端不加载 Blender、CAD、Material Maker 或验证器。新加坡整城导出、运行时 PBR、所有街区的高清模型仍分项验收。

## 查一个部件

1. 在[来源表](../visual/sources.md)按稳定标识查制作文件、离线工具、打包器、运行文件与摘要。文件名改动时标识不变。地理数据、原版静态图像和程序生成物单列。
2. 按同一个标识读[美术清单](../visual/librarian.json)。网格采用城市、类别、对象、部件、两位变体、细节级别的顺序，例如 `sg_bus_man_a22_wheel_pair_01_lod0`。共享纹理不带 LOD。材质名以 `mat_` 开头。版本由清单格式与源文件摘要共同定位。导入索引会拒绝重名和未识别的源件。
3. 检查单位、原点、局部轴、材质、子部件、最小和最大坐标、参照文档。清单以毫米记尺寸，网页模型以米为单位。面料、手柄与转动件分别按缝片、装配位置及旋转轮廓求界。贴图按原生图和运行分辨率、通道、UV 定义查验。
4. 在[固定机位](../visual/README.md)复核实际画面。若版型改变，先审阅新旧差异及变化原因，再单独更新批准的清单。常规测试不回写基准。

在游戏目录执行下列只读复核。原始工具或设备变化的复建走后续步骤。

```sh
node check-visual-sources.mjs
node check-art-parts.mjs
node check-art-sections.mjs
node check-art-exchange.mjs
node check-art-folders.mjs
```

[模型检查器](../../check-art-parts.mjs)核对八份材质和八组几何源。V03 的 621 信箱新增 6 个闭合件。直接解包六组离散网格，按部件检查 14,018 个三角形、33 个封闭体和 15 个服装片。预期开放边由衣片清单单独约束。未用顶点、零面积、重复面、非流形边、反向封闭壳、非法浮点值和缺失索引各自核验。两组轮件另查[轮心](../../check-a22-wheel.mjs)、[双轴](../../check-a22-gear.mjs)。这些统计只针对上述输入。

## CAD、Blender 与装配

[制作参数](hardware.json)为美术用尺寸。七族十二个实体包括空心圆管、卷边槽钢、六角螺母、轮毂、带转轴的三片铰链、管夹和栏杆。修改参数后在两个独立目录重建。下例的 `out` 为新空目录，`CAD` 指向 build123d 0.15.0 的 Python，`BLENDER` 指向 Blender 5.2.1 LTS。跨系统时给 Windows 程序传 Windows 绝对路径。

```sh
mkdir "$out/one" "$out/two" "$out/board1" "$out/board2"
for pass in one two; do
  "$CAD" -B qa/production/sections.py qa/production/hardware.json "$out/$pass/parts.json"
done
node --input-type=module - "$out" <<'JS'
import {capture} from './qa/production/inspection.mjs'
const folder=process.argv[2]
console.log(capture(folder+'/one/parts.json',folder+'/two/parts.json',folder+'/sections.json.gz'))
JS
cmp "$out/sections.json.gz" qa/production/sections.json.gz
for pass in board1 board2; do
  "$BLENDER" --background --factory-startup --python-exit-code 2 --python qa/production/bench.py -- "$out/$pass"
done
node qa/production/bench.mjs "$out/board1/sections.glb" "$out/board2/sections.glb" "$out/bench.json"
diff -u qa/production/bench.json "$out/bench.json"
```

- 检视精确曲面时可给 `sections.py` 追加 `--step`。逐件比较三角网与实体体积，检查轮毂中心孔及十个螺栓孔、管内径与夹具间隙、铰链销轴间隙和扶手标高。两次 CAD 导出字节一致，56,924 面，最大相对体积误差 0.0241%。
- [Blender 装配脚本](bench.py)直接读取已审阅的 [CAD 网格](sections.json.gz)，与[一米校准件](../visual/studio.md)共用集合、单位、Standard 色彩管理、三盏灯和检查相机。给脚本追加 `--save` 可在新目录生成可编辑的工程。工作台只导出模型。表面按 29° 分隔硬边，四种金属、涂层参数用于检查光照连续性。
- CAD 右、前、上为 +X、+Y、+Z，Blender 同向并按 0.001 换算，glTF 及游戏为 (X, Z, −Y)。竖装轮毂再绕 X 转 90°，螺母使用同一份网格，局部旋转和节圆坐标按母版计算。四元数取相反数表示同一姿态，半圈用完整点积决定符号。
- [装配记录](bench.json)由两次 GLB 读回。21 个节点、12 份网格、4 种材质。56,924 面逐顶点映射回 CAD，保持三角形绕序。24,620 处位置含多组法线，GLB 校验错误、警告、信息和提示均为零。读回还检查铰链、管夹和轮毂父子关系，并与网页装配的十个螺母逐个对位。

## 坂田 GLB 和 RMG1

在新的临时目录输出。运行 `batch.mjs all` 会依次导出五款乘用车和城市模型，每次只在自己的临时目录保留一个 GLB。命令完成或发生异常均回收该目录。只需单车时可用 0–4 的编号替代 `all`。

```sh
node qa/production/batch.mjs all > "$out/a.ndjson"
node qa/production/batch.mjs all > "$out/b.ndjson"
node qa/production/exchange-log.mjs "$out/a.ndjson" "$out/b.ndjson" "$out/exchange.json"
diff -u qa/production/exchange.json "$out/exchange.json"
node export.mjs "$out/car.glb" 3
node qa/production/exchange.mjs "$out/car.glb"
node qa/production/roundtrip.mjs "$out/car.glb" "$out/car.rmg"
```

- [导出器](../../export.mjs)按最终 Float32 位置算几何法线。UV 确定切线方向，镜像岛保留正负号，恒定 UV 选用实际长边构成正交基。三点贴图片可能带一个重合的补面，剔除面积为零的面并计数。顶点色从 sRGB 转线性。粗糙度和金属度为离线分材建议，混合批次内的车漆、塑料和金属仍需独立校准。
- [GLB 检查](exchange.mjs)检查访问器、材质、父子层级、车门铰点动画、四轮左右和前后轴。[二进制编解码](mesh-codec.mjs)接受当前导出器的三角形流。24 字节小端文件头后为元数据与顶点。每个角点占 36 字节，包含 Float32 位置及 UV、线性 RGB 三个 UNORM16、切线手性、保留位与八面体编码法线和切线。节点保留实例关系、位置、四元数、子节点和材质索引。兼容读取可还原游戏的八分量顶点。
- [两轮导出](exchange.json)及[往返检查](roundtrip.mjs)逐件核对位置、UV、三角面顺序、局部包围盒、材质、轴心及法线误差。库仅用于离线交换与独立渲染核验，游戏首屏不下载整城 GLB 或 RMG。

### 坂田导出复验

2026 年 12 月 30 日按文礼站更新后的绘制模块，从同一组 253 个取景输入重建坂田交换文件。对照上一份回执的 57 个实际导出依赖，只有 `render.js` 的摘要变化。两次新的完整导出分别得到 824,981,516 字节的 GLB 和 459,261,904 字节的 RMG，各模型的两种文件均与变更前逐字节相同。两份包含输入清单的逐件导出日志 SHA-256 均为 `26629c395a54446d74585cc635bceead9219b3a7dc8e315099f8211646763e4d`。读回后临时目录中不留 GLB 及 RMG。

本次核对五种车辆及城区总图。单车独立导出两次的结果与店招收口调整前逐字节相同。城区增加 56 个三角面，来自 B203 顶部封板和横梁处分段。所有部件仍有原来的归属。

| 项目 | 两次独立导出 |
| --- | ---: |
| 文件对数 | 6 组 GLB、6 组 RMG |
| 三角面 | 4,154,173 |
| 部件 | 48,724 |
| 角点 | 12,462,519 |
| 法线最大偏差 | 0.003644° 以内 |
| 切线最大偏差 | 0.003822° 以内 |
| glTF 验证错误、警告 | 0、0 |

验证器另有 65,647 条信息。未绑定法线图的切线、未用的 UV 等对象及非二次幂图像分别记入每一份回执。仅接受已列出的三类提示，原始统计没有截断。位置、UV、部件和轴心逐一读回核对。顶点颜色量化误差小于 0.000008。

[输入跟踪](tracked.mjs)只在离线导出中使用，记录实际加载的 57 个游戏模块的源码摘要、字体文件摘要和本机工具版本。每行回执附同一份输入记录的摘要。若第二轮输出相同但制作源已经替换，同样拒收。使用 `REALITY_EXCHANGE_REPLAY=1 node check-art-exchange.mjs` 在原制作环境逐个核对这些来源。常规验证读取归档，另用缺失模块、替换源、替换字体、单件错配、车型重复和缺少第二轮六类反例检查拒收路径。原字体和个人路径不会写入回执。

## 实机与软件光栅

在游戏目录用 `node qa/visual/swatch-bench.mjs "$out/wasm" --mesh` 取得软件参考。WebGL 用设置了相同 `CG_PREVIEW_PORT` 的两个终端，先运行 `node qa/visual/swatch-bench.mjs --serve --mesh`，在独立 Windows Chrome 验证环境运行 `node qa/desktop-frames.cjs 24 --swatches "$out/gpu" --mesh`，结束后关闭本次检查服务。按仓库约定串行使用浏览器。对照如下。

```sh
node qa/production/probe.mjs "$out/gpu" "$out/wasm" "$out/rig.json.gz"
node qa/production/probe.mjs
```

[检查台](mesh-rig.mjs)将相同轮毂分别以 CAD 源流与 RMG 解码流交给游戏绘制，正反面、左右斜视各拍昼夜。RTX 5070 和 WASM 各八对。每个视图检查轮廓及孔缘。正面在昼夜各查中心孔和十个螺栓孔，每条绘制路径共 22 个位置。[像素记录](rig.json.gz)保留通道差值分布。轮廓一致，最大通道差 1 / 255。该检查单独验证网格交接，车轮着地与转向由上路机位另验。

本次装配检查保留斜视和背视，背景板从 9 × 8 米扩展至 32 × 24 米。原先一部分角落超出板面，两侧都呈透明，单看两帧间的差值发现不了。新检查还逐像素核对不透明度，并要求画面四边都在背景内。两条路径各复拍 16 张。WebGL 原来受影响的 2,599,868 个像素和 WASM 的 1,153,344 个像素全部由背景填满。模型区域分别核对 6,415,232 和 2,844,216 个像素，变化均为零。正面 8 张与原始 PNG 文件一致。背面夜景的暗部仅供轮廓核验，材质高光与曝光另验。

## 草稿与归档

- 保存唯一母版、配方、制作脚本、使用依据、最终游戏文件及独立复建的日志摘要。模型出厂前检查来源、坐标、法线、远近轮廓，最后看自主渲染的游戏画面。
- 中间 STEP、Blender 自动保存、导出验证用 GLB、原始 PNG 和 RMG 放在各次新建的私有目录，完成复核后只回收本次能确认归属的副本。暂停现场、手工母版、独立对照页及未审阅改动继续保留。
- [分帧目录](frames.mjs)调用 `captureFolder(parent)` 后只接受本次新目录内的普通图片，`frame(path)` 校验 SHA-256 与全部字节再共享相同内容，`report()` 报告节约空间。只读归档后不可原地改图。测试包括目录逃逸、软链接、外部硬链接和不同内容。
- 每轮在自己的工作树核对 C 盘、D 盘和 `.ci` 的实际占用。每棵工作树的 `.ci` 控制在约 5 GB 内。先估算下一批原始帧的峰值，空间紧张先回收最旧、最大的失效中间文件。仍不足时暂停大文件写入。大批次在有余量的 D 盘专属临时目录分组取景，避免在 C 盘或 WSL 积累整批原图。
- 每个阶段完成后立即复核输入清单、原图摘要、差异范围和最终对照页。上线后需要逐像素对比的基准原图保留到复核结束。只回收有明确来源、已完成核对的临时帧、旧预览、校验副本与调试日志。保留失败证据和复建依据。不能确认归属、已替换、外部引用或仍在写入的文件均原样保留。
- [分帧保护测试](../../check-art-folders.mjs)复现登记后增加外部引用、把副本移出工作目录、同名换件、空文件和目录链接。拒绝合并时待处理原图与已记账的份数保持不变。
