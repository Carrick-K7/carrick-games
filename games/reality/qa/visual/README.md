# 建模与实机对照

## V00 · 固定基线

第一组用 [2.10.0 的代码](https://github.com/Carrick-K7/carrick-games/commit/4de2f0be9f49e7663548274d5773c10fa4a96720)。不从改后的模型推导相机，也不在测试时重写期望。空间坐标为米，Y 向上。朝向、俯仰和纵向视场角用弧度。相机数组为 `[x,y,z,yaw,pitch,time,fov,fog]`。时间 0、1、2 分别为白天、黄昏和夜间。新加坡相机用当地地面为高度基准。渲染器负责地形抬升。

| 固定组 | 内容与用途 |
| --- | --- |
| [sg](sg-poses.json) | 新加坡 48 个地图地点和 [27111 生效回放](../../dist/validation/record-27111.json)的 179 路 25 站、199 路 27 站。保留坐标和俯仰，取各机位的昼夜两帧。只比较街区。车内视角继续用原公交脚本检查。 |
| [sz](sz-poses.json) | 坂田 27 个既有 POI 各取道路平视及朝向地点的抬高视角。另取云谷的抵达、3B 商业街、市场、剧场、楼群高位和喷泉广场。共 60 个机位，昼夜各一帧。 |
| [street](street-poses.json) | [街景辨识](../street-views.md)所用三栋的九个原始取景点，含街对面、中景与近景。 |
| [hall 与 slide](cameras.mjs) | 621 正面、两侧、近景、低机位、信箱、公告栏和原 B3。正面与 B3 另测黄昏。以 2.44 米距离横移两米，25 个等距样本各测昼夜。 |
| [studio](studio-mm.json) | 新加坡 12、深圳 15 款。毫米包围范围含设备余量，用于固定取景。车长和技术参数的来源另见 [DATA](../../DATA.md) 和 [车型记录](../vehicles-sources.md)。 |
| [lane 与 radar](cameras.mjs) | 在 179 路文礼与南大各构造 17 个横穿位置。两侧后视镜各用 256 × 128 的独立渲染。两种光照合计 68 帧。只验证画面边界，人工布置的车阵不代表真实车流。小地图单独取新加坡 100 个昼间机位。 |
| [lobby 材料板](board.mjs) | 按原尺寸排列 621 的地砖、顶板、三面墙、两扇钢门、信箱和公告栏。共九对昼夜贴图，逐图保留尺寸、像素摘要和亮度分位数。原图没有全白或全黑像素。这里统计纹理码值，最终效果以游戏实拍为准。 |

在游戏目录执行。每次为原版和候选分配不同的输出目录。保留当前基线、可复建的源文件、记录和最终对照页。审完清掉本次中间图，不覆盖以前的交付物。

```sh
out=$(mktemp -d)
node check-visual-banks.mjs
for group in hall slide street sg sz lane radar; do
  node qa/visual/cameras.mjs "$group" > "$out/$group.json"
done
WIDTH=1280 RECORD="$out/hall.json" SERVICE_DAY=2026-12-28 node render-sg.mjs "$out/wasm"
WIDTH=1280 RECORD="$out/sg.json" SERVICE_DAY=2026-12-28 node render-sg.mjs "$out/wasm-sg"
WIDTH=1280 RECORD="$out/sz.json" node render-cloud.mjs "$out/wasm-sz"
node qa/visual/studio.mjs sg "$out/studio"
node qa/visual/studio.mjs sz "$out/studio"
node qa/visual/board.mjs lobby "$out/621"
```

WebGL 复测用本地预览端口、Windows Chrome 及独立临时配置。原版从固定提交提供静态文件，候选从独立的 Reality 工作树提供。两次均使用本版 QA 工具。在 Windows 中用相同的 `CG_PREVIEW_PORT` 和本机路径执行下列命令。需要真实硬件 WebGL，脚本拒绝软件渲染。两个城市分开启动。

```powershell
node qa/desktop-frames.cjs 24 --capture "$out\pilot" "$out\hall.json" "$out\slide.json" "$out\street.json"
node qa/desktop-frames.cjs 24 --capture "$out\sg" "$out\sg.json"
node qa/desktop-frames.cjs 24 --capture "$out\sz" "$out\sz.json"
node qa/desktop-frames.cjs 24 --capture "$out\traffic" "$out\lane.json"
node qa/desktop-frames.cjs 24 --capture "$out\maps" "$out\radar.json"
node qa/desktop-frames.cjs 24 --sweep "$out\move" "$out\slide.json"
```

[截图驱动](capture.cjs)仅在 QA 浏览器里固定服务日、随机种子和模拟帧。与日常游玩的帧率测量分开。基线与候选以同一 GPU、窗口和渲染路径对比。WASM 的边缘采样与字体栅格化有差异，两条路径各自对照。缩略图用于找问题，最终以原分辨率复核。相同文件摘要只表示这台机器此视角下的结果。

横移绘制专测使用 `--sweep`，传入一条有序相机路径。每三秒平滑走完一程，分别测昼夜。沿用固定模拟状态，取 Chrome 原生 `requestAnimationFrame` 时间戳测量每帧真实间隔。每段预热 5 秒后记录至少 24 秒。该项单测街景绘制，五场景常规驾驶性能仍在游戏时钟正常运行时另测。可用 `node qa/visual/motion.mjs lobby` 复核存档。重建新记录时须在原数据以外的目录输出，提供相应实机对照的服务文件摘要以及浏览器记录。

```sh
node qa/visual/compare-world.mjs sg "$before/sg" "$after/sg"
node qa/visual/compare-world.mjs sz "$before/sz" "$after/sz"
node qa/visual/compare-world.mjs lane "$before/traffic" "$after/traffic"
node qa/visual/compare-lift.mjs "$before/pilot" "$after/pilot"
node qa/visual/compare-world.mjs hall "$before/wasm" "$after/wasm" jpg
```

转台用游戏内的真实网格、贴图和 WASM，背景为中性检查底色。车身、车轮和后视镜放在同一视图，正前起每 45° 拍摄一次。固定时间步 100 毫秒，避免车漆反射受宿主绘制速度影响。深圳同一车型的多种涂装取首个线路样例，新加坡公交统一使用 179 展示牌，仅供检查外形。独立保存每帧相机、非透明像素边界和 JPEG 摘要。首轮 1280 × 720 的 216 张图内容各异，最小留边 79 像素。S7 右后视镜前伸 678 毫米，初次标定触边，已将所有公交的前余量定为 700 毫米并完整重拍。

## V01 · 裕廊西 621

[地块 1912](../street-views.md)的门厅是原创内装。街面图层和楼体底层按同一门点及 2.84 米净宽裁开，墙面保留原 UV 相位，远景维持封闭体块。正负墙向、分段墙、后墙电梯洞口都通过同一裁剪函数。只处理这一栋。保留门外两块号牌、楼体碰撞、路廊、步行与保存位置。门厅只供外部观察，不引入电梯交互、住户信息或楼层目录。

先保留原有配色和门牌对照几何样，再检查灯下饰面和零件。后墙位于原轮廓内 2.44 米，电梯门叶在 2.527 米处。三组顶灯的间距与地面亮斑共用米制坐标。照明采用昼夜两张局部光照贴图。金属带状反射和墙角遮蔽是烘焙近似，尚未实现随视线变化的全材质 PBR。夜景未改全局曝光。

- [呼梯面板](lift.py)为 build123d 0.15.0 原创实体，CAD 采用右、上、朝街的 XYZ 轴。136 × 308 毫米，最大凸出 29 毫米。外壳、底座、环、指示灯和按钮逐件校验有效体积和相交，网格为 212、132、170、136、98 个三角面。只保留生成脚本和[导出的网格](../../dist/sg-lift-panel.js)。
- [拉丝钢](../facade/brushed.ptex)为 Material Maker 1.8 原创图。按[原有离线导出方法](../facade/README.md)在独立短路径目录运行 Blender 目标、512 像素。RTX 5070 两次输出 `brushed_albedo.png` 的 SHA-256 均为 `8933d3254e73c6244bcf59d565da68d329408a865fd6fb22893bfe69a7f7fbcf`。退出时仍提示 ObjectDB 和资源未释放。交付以文件、像素与复建核验为准。按 2 × 4 采样为 256 × 128 四位亮度，共 16,384 字节。沿加工方向过滤以消除横向分带。地砖和灰泥沿用本游戏自制的 slab 颗粒。
- [网格检测](../../check-sg-lift.mjs)使用道路裁切后的真实街区三角面。567 条正面射线均越过门口并命中室内，28 个投递口各内凹 20 毫米。独立验证门叶深度、门套、灯具、地砖、公告栏、按钮以及 50 个横移帧的可见性。原楼体与地面道路裁切数据未变。单栋结果不替整区验收。
- WebGL 1920 × 1080，原版与候选共 84 对不同的机位和时段。72 对包含变更。芽笼路、友诺士两组共 12 对逐字节一致。取 B3 画面的左右各三分之一，白天最大通道差 5/255、夜间 3/255，主要是长墙分片后的采样舍入。横移时跟踪电梯楼层显示，白天从 793.23 变为 381.47 像素，夜间从 793.18 变为 381.47 像素。每一步方向一致，亮点质心偏离投影不到 2 像素。WASM 在 1280 × 720 原版和候选分别复核 18 帧。
- [逐帧摘要和设备记录](lobby-211.json.gz)包含实测视角、局部统计、两城固定视图与转台记录。分段生成后，新加坡 200 对控制画面中 9 对有差别，合计 23 个像素。坂田 120 对中 1 对有差别，合计 1 个像素。最大通道差为 1/255。此处统计原始 PNG，交互对照页中压缩的 WebP 仅供浏览。
- 桌面首轮在市中心 97 路出现慢帧退化，保留[首测及分段生成后的复测](../materials/README.md)。改为只在相机靠近 621 时预制，按 4,096 像素拆分计算，主视图每帧推进两步。直接进入街区时补完未就绪的图层。完整贴图才加入材质表，未改摄像机或绘制范围。复核分段前后 84 帧 WebGL 和 18 帧 WASM 均与原先生成方式相同。
- 再优化 WebGL 状态和街区工作区后，上述 84 与 18 帧仍逐字节一致。重新拍摄全部 320 个控制画面与 2.10.0 对照。新加坡 18 帧共 71 个像素，最大通道差 1/255。坂田 3 帧共 13 个像素，其中喷泉广场昼夜共 12 个像素，集中在横向 1109–1111、纵向 552–555 的区域，最大通道差 6/255。
- 将这 21 个机位按原顺序单独重拍两版。新加坡共 48 个像素，最大差 1/255，坂田 3 帧完全相同。喷泉微差未稳定复现。单独重拍与走过全部城市机位时的加载历史不同，同一版本部分远景也有差异，因此只做同一组内的前后对照。保留两轮逐图差异和同版跨组像素计数。

把 `hall`、`street`、`slide` 的实机 PNG 分别汇入 `before` 和 `after` 两个目录，在它们的上级目录运行 `node "$reality/qa/visual/gallery.mjs" "$reality/qa/visual/lift-gallery.json" 621.html` 生成可离线拖动的对照页。

```sh
/root/.local/share/venvs/build123d/bin/python qa/visual/lift.py "$out/sg-lift-panel.js"
cmp "$out/sg-lift-panel.js" dist/sg-lift-panel.js
node qa/facade/pack.mjs "$out/brushed_albedo.png" "$out/sg-brushed.js" brushed
cmp "$out/sg-brushed.js" dist/sg-brushed.js
node check-sg-lift.mjs
node check-visual-banks.mjs
node qa/visual/audit-lift.mjs
node check-sg-estates.mjs
node check-sg-fronts.mjs
node check-sg-arcades.mjs
```

## V01 · 帧间隔和车轮所在路面

兀兰地下站 169 路的驾驶位实测出现两处重复停顿。分开记录大楼网格构建、每个公交的首次姿态计算和绘制时长，原版在地面线路 178、169、161 的首次车体定位时会即时运算整条线路的高程。测得约第 12.75 秒花 9.5 毫秒计算 178 路姿态，第 19.96 秒附近在一次查询里共花 18.9 毫秒。该段没有生成街区。市中心同样出现过一次 97 路的 8.7 毫秒首次定位。这里的原版为已做视锥优化、未烘焙高程的诊断版。

[制作脚本](../coach-profiles.mjs)按照游戏道路的方向、宽度、层级和接缝连续性，沿完整公交轨迹等距取样。每条线使用原有间距 `总长 / ceil(总长 / 4)`，单位为米。将非零区间按起始索引和低字节在前的 Float32 原值打包。空段为零。记录按线路、方向、坐标数量、毫米级路径指纹、总长和样本数定位，保留原始浮点数插值。查不到或遇到改道时使用原算法。不改变站序、班次、车流更新或驾驶操作。派生数据沿用[同版地图署名](../../DATA.md)。

工作目录是 `games/reality`。只向空白目录输出，独立复查再对照已有数据。两次网络构建在独立进程中运行，防止新旧站序污染。

```sh
node qa/coach-profiles.mjs --bake "$out/profiles.bin"
cmp "$out/profiles.bin" dist/sg/profiles.bin
node check-sg-profiles.mjs
node qa/operating-day.mjs --write "$out/operating-days.json.gz"
cmp "$out/operating-days.json.gz" dist/validation/operating-days.json.gz
node check-sg-duty-day.mjs
node check-coverage.mjs
```

实测 804 个现行方向含 3,457,292 个高程样本，其中非零 280,202 个。179、179A 和 179B 的历史走线另有 6,002 个。所有采样及段中点与直接计算结果相等。核对输入模块和新数据后，70 个线路日、369 班、7,884 次开门的回放内容和 2.10.0 完全一致。原道路碰撞与分区统计输入未变。新数据 SHA-256 为 `0446d073b84c810d43357bc86e7c30e5c996d206d9cf7c8fac80ec775f8e7229`。

同路径诊断中，兀兰的两次查询分别用时 1.2 和 2.2 毫秒。兀兰与市中心均未再测到超过 0.95 毫秒的公交首次姿态计算。诊断版仍有其他长帧，不能据此认定消除了所有停顿。未经插桩的完整测试见[实机帧间隔](../materials/README.md)。

## 2.11.0 · 正式候选的街景与镜面

用上述高程包及最终网页文件重拍 621 现场，84 帧 WebGL 与 18 帧 WASM 和已验过的优化版逐字节一致。同时用 2.10.0 与最终版本按原顺序重拍两城。新加坡 200 对中有 18 对合计 48 个像素不同，坂田 120 对中 1 对有 6 个像素不同，最大单通道差均为 1/255。喷泉广场两帧完全一致。以[正式候选的逐图记录](traffic-211.json.gz)为准。前面几轮仅用于追踪差异来源。

1. 取 179 路第 0 和第 11 个站位的相机，复用真实车身、坡度和城市绘制。固定 10 辆测试车，前景和镜内各有一辆车横跨视野边界。每步 1.25 米，共 17 步。将两幅 256 × 128 的镜像连同主镜头写进同一张无损图片。昼夜共 68 对图，和 2.10.0 全部一致。车辆位置在测试中指定，真实车流与行驶时长由另一次桌面实测覆盖。
2. 对 100 个新加坡地点的小地图，初次抓取有 20 个图像摘要不同。重新分别保存像素后，旧版与候选在 44 处共相差 100,521 个像素，重复拍摄旧版本身在 46 处共相差 100,516 个像素，两者最大通道差均为 12/255。差异在同版本也能复现。
3. 只在小地图对照中固定 3,960 × 2,820 底图的 2D 画布读回方式，再分别检查普通和频繁读回两种 480 × 362 小地图画布。100 个位置的两组图像以及逐处的绘制指令、参数与顺序均完全相同。实测代码见 [capture.cjs](capture.cjs)。该设置不改变游戏或 WebGL。用 `node qa/visual/audit-traffic.mjs` 核对同一台设备的图像、相机、两版网页摘要及帧率记录。
