# Carrick FPS 武器外观原稿

[来源清单](originals.json)按游戏的固定编号记录文件名或工程名和源文件的 SHA-256。项目方提供了 13 份 Blender 原稿并授权将衍生外观用于本游戏及其发布版本。

- AK47 和莫辛纳甘沿用项目方已批准公开的两个 GLB。这两份文件与此次提供的导出件逐字节相同。保留原材质、贴图坐标和动作节点，本版重新生成战斗模型，并增加展示用镜座细节。
- PPSh-41、毛瑟 C96、M1 加兰德和 QBZ-191 改用项目方提供的 Blender 造型。PPSh-41 使用原稿弹鼓，普通弹匣沿用现有配装。M4A1、AUG A1、MP5K、P90、QBU-191、QBU-88 和 QJY-201 为新增型号。仅随游戏分发烘焙后的外观。工程、编辑器数据、独立建模脚本、参考照片与摄影棚环境留在原素材库。
- AWP、MG42、MP40 和沙漠之鹰继续使用本项目的原创模型。原稿可拆件、手部动画、饰面、扩展配件、界面图形和角色改进由本项目适配或制作。外观和动画仅用于游戏展示，型号和厂牌仅用于识别。未引入其他游戏的模型、贴图、音效或界面素材。

## 离线重建

正常运行、验证和发布均使用已入库的资源，无需 Blender 或原稿目录。仅在重新烘焙时从 `games/fps` 操作。此次使用 Blender 5.2.1 后台模式和本游戏的环境光遮蔽工具。将项目方原稿库的根目录设为 `FPS_STUDIO_ROOT`，路径结构为 `<工程名>/blend/<工程名中的连字符改为下划线>.blend`。输出到独立工作树的临时目录。重建 kit 也会一并烘焙 VMX。请将 `BUILD123D_PYTHON` 指向已安装 build123d 0.15.0 的 Python，详见[外观生成脚本](../vmx.py)。

```sh
export BUILD123D_PYTHON=/root/.local/share/venvs/build123d/bin/python
export FPS_PRISM="$PWD/../../.ci/prism.json"
export FPS_VMX="$PWD/../../.ci/vmx.json"
mkdir -p "$PWD/../../.ci"
PYTHONDONTWRITEBYTECODE=1 "$BUILD123D_PYTHON" tools/vmx.py "$PWD/../../.ci/vmx-cad.json"
blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  --python tools/prism_normals.py -- "$PWD/../../.ci/vmx-cad.json" "$FPS_VMX"
PYTHONDONTWRITEBYTECODE=1 "$BUILD123D_PYTHON" tools/prism.py "$PWD/../../.ci/prism-cad.json"
blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  --python tools/prism_normals.py -- "$PWD/../../.ci/prism-cad.json" "$FPS_PRISM"
export FPS_STUDIO="$PWD/../../.ci/studio"
blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  --python tools/props/studio.py -- "$FPS_STUDIO_ROOT" "$FPS_STUDIO"
blender --background --factory-startup --disable-autoexec --python-exit-code 1 \
  --python tools/props/response.py -- "$FPS_STUDIO_ROOT" "$FPS_STUDIO"
export FPS_GLB_DATA="$PWD/../../.ci/glbs.json"
blender --background --factory-startup --disable-autoexec --threads 20 --python-exit-code 1 \
  --python tools/props/read.py -- "$FPS_GLB_DATA"
sh tools/rebuild.sh
node tools/compact.mjs --models
node tools/resources.mjs
```

本次 AK 和莫辛纳甘的两份 GLB 使用 Blender 5.2.1 LTS（9e2066aef7ef）提取。只在执行 `read.py` 的这一进程上设 `--threads 20`。本机默认线程与显式 20 线程都得到同一份 7,741,722 字节的提取记录，SHA-256 为 `0f16fe2b6325f907f07217067cb0288bddaef2d78c8c4bdf23abad5fe64d44b1`。两次 4 线程试验的近景一致，但首帧简化模型有 10 个部件不同。直接提取和复用 `FPS_GLB_DATA` 都会先校验记录。遇到不一致时保留原有成品，在新目录中核对 Blender 构建、线程参数、原稿和脚本。变更原稿或工具版本时应重新验收两档外形和拓扑，再登记摘要。

从 2.22.6 起，`studio.py` 和 `read.py` 读入前核对清单中的原稿摘要。`read.py` 默认只检查已发布的六张 JPEG 图集。确需从已核准的 GLB 重建图集时，将 `--write-atlas` 放在 `--` 与输出路径之间。它直接取出原始 JPEG 字节。

不带分组的 `sh tools/rebuild.sh` 重建完整的 23 包。可指定 `kit`、`addons`、`arms`、`recon`、`atlas`、`flight`，其中 `kit` 包含 `addons`。收齐所选模型并确认烘焙成功后再写入受管理文件。重建后在同一制作环境运行以下命令检查确定性。检查模式不改游戏资源。

```sh
sh tools/rebuild.sh --check
node tools/compact.mjs --models --check
node tools/resources.mjs --check
```

模型使用本项目的右手坐标系，Y 向上，朝屏幕的方向为负 Z。输入阶段保留原稿与游戏的轴向适配，顶点写入 1/8192 网格，首局枪械和配件位置默认取偶数网格点。飞机解包后统一放大四倍。不得直接把导出程序的单位套到游戏动画节点。用[清单和对照](../../MODELING.md#m10模型来源重建与无损交付)核查所影响的模型、部件和材质。

AK 机瞄正对的机匣、盖板、加强筋和瞄具共 15 个对象在首帧保留近景轮廓。[导入器](import.mjs)从同一份 GLB 提取记录按对象名和材质匹配。整个对象的顶点及法线、UV 分缝副本使用近景网格，颜色仍按首帧规则烘焙。这个标记只存在于制作时。重建后用 `node tools/props/atlas-check.mjs` 核查各面位置精度，再用 `node tests/sight-line.test.mjs` 对比首包、备用包和近景成品中的实际三角面、边界、位置、法线和 UV。新增原稿、重排节点或改变材质分组时，要同时复查该测试中的 GLB 节点与成品分块对应关系。

### 原稿表面采样

在 `studio.py` 导出的外观网格上，由 [response.py](response.py) 重新连接原稿材质。读取前同时核对工程和提取记录的 SHA-256。Cycles 以种子 31、CPU 四次采样将 ROUGHNESS 烘到线性浮点顶角属性。按三角形面积加权，输出每种材质的第 10、50、90 百分位到临时目录里的 `<编号>-roughness.json`。两条 Blender 命令均可在末尾追加相同的编号，只重取指定原稿。生成该参考后再读取底色。只在 Blender 内存中将各个不透明 Principled 节点的 Base Color 接到自发光，单独烘焙 EMIT。把结果由线性空间转为 sRGB，按面面积加权汇总各色通道的第 10、50、90 百分位到 `<编号>-base.json`，按 `<编号>-2.json` 原始点序保存 RGB 三字节到 `<编号>-base.rgb`。同一顶点的多面颜色也按面积折算。与镜片、透光件有关的输出不用于校正。

[底色校准](pigment.mjs)在重建时核对原稿摘要。高清重建额外比对网格与采样的 SHA-256 和点数。两档都按原稿中位数校正色相和亮度，后者设有明暗范围，以保留暗色护套、木纹和带色件的区别。只有高清版叠加来源于同一网格的局部变化。该层在离线制作时写入已有顶点色，首包不接收采样文件，网页不访问原稿。变更后用 `node tests/pigment.test.mjs` 检查对应关系、调色范围和免改部件。

原稿分区沿用软件绘制区块。导出按连续区块压缩三个 8 位数，忽略清理后消失的区块。解包时绑定归一化的 `finishBand`。WebGL 逐像素、软件预览逐顶点，把 Material Maker 粗糙度纹理的两侧变化分别映射到原稿明暗区间。无分区标记的面保持原响应。镜组、玻璃、可拆脚架与弹鼓、橡胶和布料走各自的材质。P90 的半透明件不使用纯零烘焙值。

通过 `node tests/finish-band.test.mjs` 复查首包、两档网格和分区范围，另运行 `node tests/finish.test.mjs` 与 `node tests/oxide.test.mjs` 核对贴图、原有材质和配件隔离。采样结果和源工程均无需随网页分发。

从 WSL 使用 Windows 版 Blender 时，用 `wslpath -w` 将传入 Blender 的脚本、输入和输出转换成 Windows 路径，传给 Node 的环境变量仍用本地路径。重新使用中间数据时核对所属原稿与导出版本。脚本不保存、修改或执行原工程中的脚本。更新原稿时按实际交付范围复核来源，再更新清单。

`dist/rigs.js` 记录镜头轴线，`tools/props/studio.mjs` 处理游戏坐标、材质和可动组件。镜头和动作共用两档模型。首局低细节贴图投影由客户端还原，原始图集保留纹理坐标。近景与首局模型使用相同的可逆压缩。可通过 `tests/imported.test.mjs`、`tests/assets.test.mjs`、`tests/attachments.test.mjs`、`tests/arsenal.test.mjs` 和 `tests/compact.test.mjs` 检查贴图、几何、配装、回放及加载预算。


## VMX 外壳

2.22.5 起 [VMX](../vmx.py) 和 [棱镜座](../prism.py) 共用 Blender 的[曲面整理](../prism_normals.py)。只替换这两件时，生成上面的两份 JSON 后运行 `sh tools/rebuild.sh addons`、`node tools/compact.mjs --models`、`node tools/resources.mjs`。保留两种精度与右手坐标系，镜像支撑同时翻转位置、法线与绕序。玻璃轮廓和反射由 [mounts.js](../../dist/mounts.js) 单独绘制。

外壳按最终坐标网格的主法线方向展开，每个场景单位平铺 24 次。在导出时逐个比对还原后的顶点 UV，完全一致才省去重复记录。运行 `node tests/open-optic.test.mjs` 核对轴向、法线、分区包围范围、粗糙度和首包一致性。配套[涂层](../finish/README.md)可以单独重烘。

## 2.22.8 图集与平铺层

归档记录的第八项可为固定重复密度，或使用 `axial` 与 `overlay`。前者由量化坐标重建纹理，后者同时保留原稿 UV。最终坐标网格的主平面决定每个三角形的投影方向，沿长轴的纹路在上表面与侧面保持一致。每个绘制块内，只有遇到不同投影方向才需要复制顶点。颜色、法线、表面响应和原有 UV 同时复制。坐标展开前不传输重复点。为保持木纹走向，枪托纵向密度为横向的 7/8。

模型的主图集照旧用 UV0。军服、装甲车、厢式车的车厢与直升机蒙皮另用 UV1 采样法线和粗糙度。军服在绑定与变形中保留两套坐标。载具涂装上的文字和窗框仍按原稿定位。两份 GLB 的独立原稿图集覆盖法线和 ORM，不混入平铺层。软件渲染使用主坐标。

对照 `node tools/model-audit.mjs --charts` 的 `surfaces` 和 `relief`。前者始终读取主通道，后者优先读取 UV1。核对单色、玻璃和原稿 GLB 时要结合材质实际使用的贴图。用 `node tests/axial.test.mjs` 和 `node tests/mesh-surfaces.test.mjs` 分别检查纵向材质与装备、手部、织物。新预览先输出到临时目录复查轮廓，再选入 `dist/art`。

## 2.22.7 网格和接缝

重烘前在工作树根目录运行 `node games/fps/tools/mesh-corners.mjs > .ci/fps-before-corners.json`。按上文准备本批原稿并完整重建。然后用 `node games/fps/tools/mesh-corners.mjs .ci/fps-before-corners.json` 对照可见面的有序几何、颜色、分区、表面响应和角色权重。它允许移除退化三角形、合并同属性的顶点和重排 UV，适用于外形不变的工作。主动调整造型时保留旧记录，单独复核有意改变的部件。

[整理器](../mesh.mjs)覆盖全部归档。顶点只在原有的裁剪块内共用。接缝两侧仍有各自的纹理坐标。VMX 保持原密度，其他配件每单位重复 6 次，手雷为 12 次。袖面先分离肩盖，沿内侧收口，再用[面片松弛](../panel-uv.mjs)约束长宽。每批用 `node tools/model-audit.mjs --charts` 查看量化后的几何与 UV，运行 `node tests/mesh-surfaces.test.mjs` 复核贴图与蒙皮。

在根目录用 `node tests/with-browser-lock.mjs node games/fps/tools/surface-study.mjs custom --fittings --lens` 单独检查全部配件与 9 个瞄准视角。每组更换输出名，用 `--field` 复核首包，软件模式使用 `--cpu`。镜头参数与截图摘要随各组保存在 `.ci/fps-study/`。

## 2.21.0 外观

- [镜座](../prism.py)沿用 [VMX](../vmx.py) 的外观浮雕工具，在本游戏的虚拟美术坐标中独立制作。两档的外框、支撑和压板由 build123d 0.15.0 生成。[Blender 网格整理](../prism_normals.py)在 5.2.1 中合并共面，按两档显示精度吸附顶点、重划分、核对封闭性，再按硬边拆分法线。过程不导入场景脚本或第三方模型。临时数据留在工作树的 .ci。构建应用和游戏运行均不需要这两个工具。
- [外形](../portrait.mjs)、[手套和投掷物](../equipment.mjs)、[军服](../operator.mjs)和[材质](../finish/README.md)均为本游戏原创。重烘后用 `node tools/previews.mjs` 将原装预览输出到工作树的 .ci/quick，复核通过后更新 dist/art 下对应预览，再运行 `node tools/resources.mjs`。
- [网格整理](../mesh.mjs)在环境遮蔽烘焙和显示精度量化后处理枪模。只移除零面积三角形，且仅在同一绘制区块内按坐标、法线、颜色和 UV 全部相等合并顶点。可见面的顺序和活动件分组都保留。用 `node tests/finish.test.mjs`、`node tests/fittings.test.mjs`、`node tests/hold.test.mjs` 和 `node tests/wrist.test.mjs` 复测。

## 细窄原稿图集

AK 和莫辛纳甘的图集坐标来自 `read.py`，保留小数点后七位。两档模型都使用完整的无符号 16 位坐标，量化间距从 1/16384 缩小至 1/65536。每个顶点仍占 16 字节。只有这两份原稿的图集材质在描述的第八项使用数组。空数组表示新网格，无需额外修正。旧包没有数组，仍按原来的有符号方式还原。

[导出检查](../atlas-corners.mjs)先排除位置量化后已删的面。对剩下的每个三角形，以两条边为列，分别组成原值转成 Float32 后的矩阵 P 和量化矩阵 Q。用 `(Q − P) P⁻¹` 的 Frobenius 范数给出任意纹理方向上相对误差的上界，超过 1/8 时恢复该面的三个角。每一轮先找齐问题面，再一起恢复所有副本，循环检查共享坐标的相邻面。无法保持原稿方向、镜像或精度时停止重建。

修正数组每组三个整数依次是分段中的递增顶点编号和 U、V 相对于网格坐标的差，修正单位为一千万分之一，范围是 −77 至 77。解包时原位写入 WebGL 和软件绘制共用的 Float32 UV。着色器仍使用片元导数恢复切线。

首帧包 `field-kit.bin` 和 `kit.bin` 使用同一套模型。为保留首帧精度，[离线打包](../packing.mjs)按部件记录最近十个顶点索引，省略相邻重复位置，按绿色通道预测色差。带重复法线标记的分支还省去连续相同的编码法线。完整保留 UV 分缝、法线分缝、索引顺序和包围体。[首帧生成器](../compact.mjs)会将每个候选解包后与烘焙输入逐字节比较，再选取最小的无损文件。

完成上文的模型重建后运行 `node tools/props/atlas-check.mjs`。保留同一批已验证的离线输入。报告中的 `singular` 和 `reversed` 是按旧网格重新计算的参照数。检查逐面验证当前的方向、坐标及形变上界，单列原稿镜像。开局包和整包分别检查，统计独立原稿时只计一次。用 `node tests/atlas-corners.test.mjs` 检查镜像、剪切、跨材质副本与错误记录，`node tests/mesh-packing.test.mjs` 检查变长索引、颜色、法线及旧格式。
