# 住宅材质与实机验收

## 取景、尺度和色彩

[机位表](atelier-cameras.mjs)以米为单位，Y 向上，X 向东，Z 向南。视场角是垂直角。固定了 165 个不同的眼位与朝向组合，另有 30 段 36 cm 水平横移。入户按站立视线查看，座位和接缝用独立的低位检查镜头。检查镜头没有改变玩家身高、碰撞或座位。CAD 以毫米建模，导入时先处理上轴和原点，再转米。高光边需要同时看正面、侧面及运动。保留建筑净空和门轴，材质和灯光不可改变射线或存档。

暖橡木与象牙白是主宅的底色。护墙板保留竖向木纹，地板按板材方向铺，石材的骨料尺寸跟随米制坐标。灰绿、蓝灰和栗色用于家具与软装。检查白墙不能只看平均亮度。重点是侧光下的抹痕，灯边、梁侧与阴角的过渡，以及晴雨和昼夜切换时的色偏。顶面只保留细微起伏，避免水印式色块。

## 来源、重建和验收

1.46 的橡木采用 Dimitrios Savva 的 [Oak Wood Planks](https://polyhaven.com/a/oak_wood_planks)，水磨石采用 Amal Kumar 的 [Terrazzo Tiles](https://polyhaven.com/a/terrazzo_tiles)。均来自 [Poly Haven 的 CC0 素材库](https://polyhaven.com/license)。使用各素材的 diffuse、OpenGL 法线与 ARM 原始 JPEG，未使用网站预览图。下载路径为 `https://dl.polyhaven.org/file/ph-assets/Textures/jpg/4k/{name}/{name}_{channel}_4k.jpg`。名称、通道、输入 SHA-256 见[离线脚本](prepare_atelier.py)。仓库保留加工结果，浏览器只通过当前实例的 assetUrl 读取本站版本目录。

| 饰面 | 输出 | 周期 | 做法 |
|---|---:|---:|---|
| 橡木 | 4096 × 1024 | 1.80 × 0.72 m | 四条实木板面避开实拍接缝。逐板做颜色匹配，共用最小误差拼缝。通长纹理与刨面共用横向缩放，端纹独立。 |
| 水磨石 | 2048² | 1 m | 从 25 块原砖内部抽样，避开拍摄的灰缝。沿用历史资源键 limestone。 |
| 石灰抹面 | 2048² | 1 m | 项目原创 [Material Maker 1.8 节点](burnished-lime.ptex)，从周期灰阶场按两个方向求斜率。顶面与墙面分开调配。 |

每种材质有一张 sRGB 色彩图和一张无损线性 WebP。数据图 RG 为以 128 为零点的切线空间 XY，B 为感知粗糙度。Z 在着色器中重建。粗糙度按浸油、细磨和罩面调整，数值为美术调校。六张图共 19,322,492 字节。包括 mip 的 RGBA8 理论用量约 128 MiB，不含驱动、解码画布和暂存。硬件要求最大纹理边长达到 4096。兼容路径沿用[原材质](INTERIOR-FINISHES.md)。未解码时使用对应底色、平法线和中性粗糙度，销毁后不再接受迟到回调。核对[输出索引](../src/villaFinishData.ts)及[纹理、材质和回收用例](../tests/villaFinishAtlas.test.ts)。

从 Material Maker 安装目录导出节点，输入和输出使用绝对路径。先查灰阶图像，再复核退出日志。开发时使用 Python、Pillow 13.0.0、libwebp 1.6.0、NumPy 2.5.5、SciPy 1.18.1。重建脚本默认逐字节比较，明确重制才附加 `--write`。

```powershell
.\material_maker.exe --export-material -t Blender --size 2048 -o "<临时目录>" "<源码目录>\burnished-lime.ptex"
```

```sh
python -B games/villa/assets-sources/prepare_atelier.py <六张原图的目录> <临时目录>/burnished-lime_albedo.png
blender -b --factory-startup --python-exit-code 1 -P games/villa/assets-sources/calibrate_finishes.py -- <临时目录>/finish-booth.png
```

[Blender 5.2 参考台](calibrate_finishes.py)按实际周期载入网页素材，使用两盏面光、18% 灰球、铬球和白球，固定 128 采样。Cycles 参考用于判断光泽、纹理尺度和连续性。游戏的验收在真实 WebGL 路径另做。拼花、直铺与水磨石先在原板上截取 0.82 或 1.35 mm 的倒角，再按楼板分区裁切。[板缝用例](../tests/villaInteriorConstruction.test.ts)核对上下表面、对接方向和分块前后的射线结果。

## 网页复测

在根目录构建后用 [取景程序](capture-atelier.mjs)读取整个本地清单，核对每份文件的摘要。独立空白页按清单返回原始文件，没有网络、着色器替换、补光或后期修图。准备真实游戏实例，等资产和光照场完成后用生产渲染入口画图。Windows 使用 Chrome 的硬件 WebGL2，检查驱动名和实际绘制尺寸。Linux 软件 WebGL 用于兼容检查，不能签作硬件验收。原图和日志保存在本工作树的 `.ci/atelier/<标签>`。每次使用独立标签，禁止用新版覆盖原版。

```sh
npm run build -- villa
node tests/with-browser-lock.mjs node games/villa/assets-sources/capture-atelier.mjs site146 all day 1152x648
node tests/with-browser-lock.mjs node games/villa/assets-sources/capture-atelier.mjs face146 salon day,fire 1920x1080
node tests/with-browser-lock.mjs node games/villa/assets-sources/capture-atelier.mjs full146 window,sofa,oak,soffit,worktop,basin day 3840x2160
node tests/with-browser-lock.mjs node games/villa/assets-sources/capture-atelier.mjs moods146 entry,salon,window,sofa,hearth,curtain,oak,soffit morning,late,dusk,night,rain,wet-night,raking,drawn 1920x1080
node tests/with-browser-lock.mjs node games/villa/assets-sources/capture-atelier.mjs pans146 travels day 1920x1080 121
node games/villa/assets-sources/audit-atelier.mjs pans145 pans146
```

[对照脚本](audit-atelier.mjs)对齐光照、机位、浏览器和显卡。逐帧核对固定图摘要，运动只保留末帧与每帧间隔。丢图、错位、解码失败、GL 报错、空白帧、着色器失败或未知请求都需要处理。整幅亮度变化超过 22 级、暗部或高光截断新增超过 1.2 个百分点、亮度标准差下降超过 32%、绘制增加超过 10 次会被单列人工回看。这组指标无法替代对穿插、接触、材质方向与质感的判断。

### 1.46.0 本地记录

2026-12-28。基线是 4de2f0be9f49e7663548274d5773c10fa4a96720 的 1.45.0。本地开发构建入口 SHA-256 从 `93437d07eed7a96644048921b60e6fa0f26b586bd27a1cf270ec8ba79005bdd4` 到 `254e7bfa30779c01681d1a57fa5e0d486510a5fdcf4b295d0b1f77b3967ec282`，正式发布以独立收据为准。

- Windows Chrome 159、RTX 5070、D3D11。165 张全场、56 张主宅日间和壁炉、64 张天气与时段、6 张 UHD 共 291 对静态实机图。均完成机位、解码和统计检查，另抽查木纹、板边、墙顶、家具、窗帘及灯光。6 张 UHD 的世界画面从 2732 × 1537 提升至 3840 × 2160。保留软件 WebGL 的 640 × 360 上限。
- 准备完成时均为 1,726 个网格、1,164 份几何和 601 份材质。56 张主宅样本中，绘制次数中位数维持 277，三角形中位数从 824,437 增至 843,423。30 组 1080p 横移每组 121 帧，3,600 个 RAF 间隔的 P50 / P95 / P99 从 16 / 18 / 21 变为 16 / 18 / 22 ms。此项只测真实渲染入口和画布拷贝，未计播放器、整局逻辑或输入延迟。P95 仍高于 16.7 ms 目标。未做手机真机测试。
- 2,400 项单测通过，独立运行原有五处反射的 GL 用例通过。Material Maker 退出时上报残留资源，导出纹理、灰阶与重复烘焙均已检查。下一批重点是家具接触与窗边间接光，保留原存档、暂停和门窗可见性。
