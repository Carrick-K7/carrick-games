# Carrick FPS 交接

当前建模进度与后续清单见[建模里程碑](MODELING.md)。以本款实际线上版本和源码为准。

- 2.22.48 的[跨港视野](MODELING.md#22248软件绘制的跨港视野)用 `node tests/horizon.test.mjs` 检查。实机 `tools/surface-study.mjs` 追加 `--horizon --cpu`。软件世界绘制耗时单独用 `node tools/horizon-bench.mjs` 记录。

- 2.22.47 的[两把原稿首帧反光](MODELING.md#22247ak-与莫辛纳甘的首帧反光)用 `node tools/alloy-study.mjs --check` 重算 20 组常数，用 `node tests/alloy-response.test.mjs` 独立验算。 用独立采集名执行 `node tools/rig-pass.mjs <label> --finish --single`。按每张图的实际缓冲尺寸，核对贴图延迟时的哈希、机匣和枪机的中位色差、局部高光及完整终帧。

- 2.22.46 的[岸桥与建筑](MODELING.md#22246港机行走机构门轨与屋面细节的距离切换)执行 `node tools/structure-study.mjs --all --offset`，加 `--software` 复核原生软件距离剔除。单测 `node tests/structure-lod.test.mjs` 验证进入、退出及往返。 WebGL 2 需另以透明背景、无多重采样的目标复核同组镜头。单像素差异以原像素中心放大，按双向轮廓距离比较，不要把原始像素差抹零。

- 2.22.45 的[多分辨率画面](MODELING.md#22245高密度屏幕上的枪身与准星)用 `node tests/buffer-size.test.mjs` 核对尺寸边界。以独立采集名运行 `tools/rig-pass.mjs` 并加 `--screens`，按实际硬件上限检查缓冲与投影。 实机复测在浏览器锁下运行 `tools/matchbench.mjs gpu --4k`，从逐帧尺寸确认真实 4K，合并记录常规回放、冷启动、超时及长帧。使用 `tools/surface-study.mjs` 前应核对 17 张原图是否解码成功。

- 2.22.44 的[法线和反射](MODELING.md#22244枪身法线和表面反射的渐变)可用 `node tests/finish-transfer.test.mjs` 验证。实机用 `tools/rig-pass.mjs` 指定独立采集名与 `--finish`。先控制两张图的解码顺序，保留瞄准中到达前、到达一张和两张都到达三个时刻的读回及程序链接数。另用新采集名加 `--direct` 复查不渐变的安装路径。

- 2.22.43 的[着色器预热](MODELING.md#22243首个镜头与队员入画时的着色器)用 `node tests/warm.test.mjs` 及 `tools/shader-study.mjs` 区分首个画面与队员进入镜头时的编译。 用浏览器锁串行运行 `tools/surface-study.mjs` 的 `--programs`，紧凑包用 `--field`，独自进场再加 `--alone`，`--settle=60` 对照早期动作，`--settle=640` 复查完整队列。程序链接、读取程序状态、同步提交和相邻两帧的时间间隔要分开看。

- 2.22.42 的车辆轮廓和迟到资源复测见[车辆换模](MODELING.md#22242车辆换模机体与旋翼)。中远档共享静态轮廓部件。先按 README 准备 VMX、棱镜、原稿输入，再用 `sh tools/rebuild.sh atlas addons flight kit --check`、`node tools/compact.mjs --models --check` 和 `node tools/motor-study.mjs --check` 复核。改动几何或图集分组后，核对首载包的解码结果和实际字节。 用 `node tests/atlas.test.mjs` 从护网缝隙量测三档前后灯和门铰链。首载受 980,000 字节上限约束，配件的存储顺序在 `tools/accessories.mjs`。 `motor-study.mjs --check` 同时抽查六轮的亮度连续性，单对上限 8 只用于软件采样。

- 2.22.41 的人物距离分档和队员持枪轮廓见[角色对照](MODELING.md#22241队员的距离分档与远景轮廓)。更新原厂模型后复建 `tools/formation.mjs`，实机对照使用 `--ranges --lens`。用 `--ranges --lens --clear-lanes` 从灯柱两侧核对背包、枪身和两臂，固定测试机位见 `tools/study-views.mjs`。用 `node tools/squad-study.mjs --peaks` 复测二值轮廓的离群点，注意 540 行投影的左移腰包，单独保留原采样与 8 倍采样结果。`node tests/strap-seat.test.mjs` 检查背带固定端和摆动端。

- 2.22.40 首帧保护用 `node tests/transfer.test.mjs` 检查。对照 `tests/play.spec.ts` 的延迟枪模用例，关注首帧后浏览器繁忙时是否重复下载 `portrait14.bin`。在原浏览器时限内检查一次请求、持枪位置、首字节后的实际断流及高清接替。

- 2.22.40 的[初始颜色](MODELING.md#22240初始分辨率与高清表面的颜色衔接)用 `node tests/colour-mip.test.mjs --detail` 复核。出包后执行 `node tools/compact.mjs --surfaces --check`。 只对照贴图时固定 `--field --light --lens`，分别追加 `--surfaces=original`、`--surfaces=opening` 或 `--surfaces=field`。用 `node tools/mip-study.mjs <原图组> <对照组>` 核验色差。

- 2.22.39 的[第一人称换模](MODELING.md#22239第一人称的延迟换模)用 `node tests/rig-detail.test.mjs` 和 `node tests/rig-change.test.mjs` 核对。完整近景包到达时继续保持当前动作，松开瞄准后用 `tools/rig-pass.mjs` 核对过渡和释放。用 `node tests/rig-plate.test.mjs` 核对合成程序复用与预热条件。用 `node tests/reconnect-notice.test.mjs` 复查入场失败后的重连操作，浏览器中停留 13 秒再切换声音，确认按钮能恢复并重连。

- 2.22.38 的[摄影棚和转台](MODELING.md#22238武器库布光试装取景与模型检视)用 `node tools/studio-frames.mjs --check`、`node tests/studio.test.mjs` 与 `node tests/exhibit.test.mjs` 复查。用 `tools/studio-study.mjs` 在同一浏览器切换武器库、试装、性能卡和模型页，核对旧存档与原装预览。

- 2.22.37 的[火焰、烟柱和漂尘](MODELING.md#22237爆炸烟柱和港区浮尘)执行 `node tools/finish/volume.mjs --check` 和 `node tests/volumes.test.mjs`。`--plumes --lens` 复查爆炸、车头、车门和港区扬尘。

- 2.22.36 的[落地碎片和焦痕](MODELING.md#22236坠落碎片和地面沉积)用 `node tests/ruins.test.mjs`，`--settling --lens` 和[离线配方](tools/finish/README.md)复查。

- 2.22.35 的[火光与曳光](MODELING.md#22235枪口火抛壳和曳光)用 `node tests/ignition.test.mjs` 与 `node tools/surface-study.mjs <label> --flashes --lens` 复测。保留暗廊、开阔地、镜内、抛壳口和侧向火焰的同机位序列。 回放应跑过 `tape0` 第 466 步。该处有真实手雷，静态投掷手势不能检出飞行物的渲染错误。用 `node tests/handling.test.mjs` 检查离手后的双相机投影。

- 2.22.34 的[受击图集与弹痕](MODELING.md#22234弹痕贴合与受击材料)用 `node tests/impact-art.test.mjs` 和 `node tools/surface-study.mjs <label> --impacts --lens` 核对。关注储罐圆壳、箱角、金属压筋、混凝土、木纹、干湿地坪和坠落货物。

- 2.22.33 的[装甲车与直升机](MODELING.md#22233atlas-装甲车与-kestrel-直升机)使用 `sh tools/rebuild.sh atlas flight --check` 与 `node tools/compact.mjs --models --check` 重建。轮胎、玻璃和旋翼分别见 `tests/atlas.test.mjs` 和 `tests/airframe.test.mjs`。

- 2.22.32 的[勤务车和固定残骸](MODELING.md#22232courier-驾驶室轮胎和固定残骸)可用 `node tests/motorpool.test.mjs` 检查。`surface-study.mjs` 采集名后加 `--fleet --lens`。灰化涂层的离线复建说明见 [Material Maker 记录](tools/finish/README.md)。

- 2.22.31 的[岸桥、货物五金和天顶](MODELING.md#22231岸桥货物五金和天顶)可用 `node tests/quay-art.test.mjs`、`node tests/dome.test.mjs` 复查。`surface-study.mjs` 采集名后加 `--docks --lens`，共 58 个岸边构件视角和 8 个天顶视角。

- 2.22.30 的[四点吊具、地面标线和水面](MODELING.md#22230四点吊具地面标线和水面)可用 `node tests/spreader.test.mjs`、`node tests/yard-surface.test.mjs` 复查。`surface-study.mjs` 采集名后加 `--quay --lens`，包含 19 张检视吊具和释放过程的画面。

- 2.22.29 的[大厅出入口和上层结构](MODELING.md#22229四座大厅的出入口和上层结构)用 `node tests/gallery-trim.test.mjs` 复测。`surface-study.mjs` 采集名后加 `--halls --lens` 检查门洞、港务中心两侧的首级踏步、行车及廊桥。

- 2.22.28 [屋顶构件](MODELING.md#22228直梯室外梯及屋顶检修设备)用 `node tests/roof-access.test.mjs` 复测两处仓库。`surface-study.mjs` 采集名后加 `--access --lens`，包括攀爬、顶部弯管、平台和机组镜头。可行走范围仍取自 `roofs.js`。

- 2.22.27 [背心、腰袋与第三人称手套](MODELING.md#22227背心腰袋与第三人称手套)复测 `node tests/pouches.test.mjs` 和 `node tests/gauntlet.test.mjs`。`surface-study.mjs` 采集名后附 `--grips --lens` 检查全部 17 枪，另用 `--operators --lens` 看转身和距离变化。改动共享手套曲面时同时复查第一人称。

- 2.22.26 [头盔、眼睑与六组面部轮廓](MODELING.md#22226头盔眼睑与六组面部轮廓)重建用 `sh tools/rebuild.sh recon`，联查 `node tests/helmet-fit.test.mjs` 与 `node tests/portraits.test.mjs`。`surface-study.mjs` 采集名后附 `--operators --lens`，机位需避开 0.94 米内的队友剔除区。

- 2.22.25 [地面装备与真实踏步](MODELING.md#22225地面装备与真实踏步)若更换首局枪械模型，运行 `node tools/resting.mjs --write` 和 `node tools/resources.mjs`。复测 `node tools/resting.mjs --check` 与 `node tests/ground-gear.test.mjs`，`surface-study.mjs` 采集名后附 `--dropped --lens`。

- 2.22.24 [同时安装的配件](MODELING.md#22224同时安装的配件)用 `node tests/fittings.test.mjs` 复测 1,917 组跨槽组合及支脚间隙，`surface-study.mjs` 采集名后附 `--joints --lens`。复查 `joint-5-loops-cheek-turn-0.64`、`joint-16-grip-beam-turn-0.344` 和 `joint-19-pod-can-turn-0.344`。

- 2.22.23 [手持道具与安装近景](MODELING.md#22223手持道具与安装近景)用 `sh tools/rebuild.sh arms`、`node tools/compact.mjs --models` 和 `node tools/resources.mjs` 重建。运行 `node tests/prop-geometry.test.mjs` 和 `node tests/cast-contact.test.mjs`。`surface-study.mjs` 采集名后附加 `--hardware --lens`，复查 `pier-case-0.8`、`hall-disarm-0.627`、`pier-throw-0.3` 和 `pier-rocket-0.516`。

- 2.22.22 [翻转中的金属与握柄](MODELING.md#22222翻转中的金属与握柄)用 `node tests/blade-surface.test.mjs` 核对刀具，`surface-study.mjs` 采集名后附加 `--blades --lens`。重点看 `spin-10-1-0.588`、`spin-11-0-0.335` 和 `shade-11-0.765`。复查时同步核对两张 `preview`。

- 2.22.21 [配件与软件缩放](MODELING.md#22221随枪配件和换弹近景)用 `sh tools/rebuild.sh addons` 和[首包制作说明](README.md#22221重建首局模型)重建。运行 `node tests/shell-trim.test.mjs` 和 `node tests/raster-scale.test.mjs`。在 `surface-study.mjs` 的采集名后加 `--trim --lens`。用 `--cpu` 复查 `piece-vertical`、`piece-curve`、`mounted-loops`，再查高清、冷启动和低画质的换弹动作。

- 2.22.20 [瞄具护圈与镀膜](MODELING.md#22220八款镜体镜片和遮光)重建用 `sh tools/rebuild.sh addons`，再运行 `node tools/compact.mjs --models` 与 `node tools/resources.mjs`。`node tests/optic-glass.test.mjs` 验证窗口。`surface-study.mjs` 使用 `--optics --lens`，分别附加 `--field`、`--quality=0` 或 `--cpu`。检查 `centre-holo` 和 `carry-compact`，对照 VMX。

- 2.22.19 的[原稿底色](MODELING.md#22219从原稿提取局部底色)与粗糙度由同一次 Blender 采样生成。按[制作说明](tools/props/README.md)导出后用 `sh tools/rebuild.sh kit` 重建。摘要不符时先核对原稿与网格配对。样本属于本地制作输入，发布包只带打包后的顶点色。

- 2.22.18 的[外露棱边](MODELING.md#22218外露棱边与局部磨亮)随 `sh tools/rebuild.sh kit` 烘焙，按[原稿说明](tools/props/README.md)先准备已核准的本地输入。用 `node tests/edge-finish.test.mjs` 检查通道与材质。`surface-study.mjs` 的实机 `exposure.wear` 统计实际使用该属性的绘制。机位以 `turn-8`、`turn-20`、`rest-7` 为重点。

- 2.22.17 的[手套和投掷](MODELING.md#22217指尖虎口和投掷动作)用 `sh tools/rebuild.sh arms`、`node tools/compact.mjs --models` 和 `node tools/resources.mjs` 重建。运行 `node tests/cast-contact.test.mjs`、`node tests/glove-uv.test.mjs` 与原有握持和手腕检查。实机采集用 `--cast --lens`，逐帧看 `pull-14-0.21`、`pull-3-0.235`、`pull-11-0.3` 和 `wait-14-0.1`。

- 2.22.16 [亮暗调校](MODELING.md#22216阴影下的枪身与逆光云层)复查时，使用 `surface-study.mjs` 的 `--light --lens` 与 `--separation --lens`，后者配合 `compare-study.mjs` 的 `--separation`。对照 `shade-1`、`under-rail`、`pair-troop` 和 `pair-line-0`。后加入的部件须验证实际 WebGL 程序已绑定亮度，勿只看初始化。

- 2.22.15 将[首局脚本恢复](MODELING.md#22215让首包模型尽早出现)提前处理。改动静态导入后运行 `node tools/resources.mjs`，再核对 `node tests/module-start.test.mjs`。对公网冷开局需单列首次可选、选择到入场和最后一个模块发起时间。浏览器若持续保留失败的深层依赖，通过“重新连接”刷新当前页，不能自动进场或抓取指针。

- 2.22.14 复测[地面接触和遮光](MODELING.md#22214地面遮光吊箱与轮胎)时，在 `surface-study.mjs` 的采集名之后加 `--grounds --lens` 或 `--contact --lens`。对照 `drums`、`barrel`、`clearance`、`drop-0.9`，补跑 `--quality=0` 与 `--cpu`。使用 `node tests/ground-shadow.test.mjs` 独立核对遮光图。

- 2.22.13 的[近景投影](MODELING.md#22213手持物接触阴影和分区稳定性)用 `surface-study.mjs --hands --lens` 机位组复查。在命令中把新采集名放在选项前。重点看 `cast-0.26`、`install-0.38`、`flip-11-0.47`、`yaw-0` 及光照分区过渡。近景深度提交单列。2.22.12 在公网检测到 HTTP/2 传输中断导致脚本导入失败，优先复现失败重入和慢网等待。

- 2.22.12 的[布光检查](MODELING.md#22212港区天空手持物和反射)使用 `surface-study.mjs` 的 `--light --lens`。重点看 `yaw-4` 背光、`shade-1` 机匣、`portal-0` 门口与桥上下，另看投掷的手指接触。2.22.11 的公网开局首次失败，复测两局成功但慢，后续继续单列模块发起和完成时间。

- 2.22.11 的[木托与聚合物](tools/finish/README.md#22211木托皮革聚合物与铸壳)由 `stock.mjs` 重建。检视时对照 `turn-6`、`turn-1`、`turn-17`，补看 `throw`、`bench-14` 与手枪套筒。复核分区反光时同时跑 `stock.test.mjs` 和 `finish-band.test.mjs`。正式站开局需单独计时，避免与全量文件核验同时争用带宽。

- 2.22.10 的[衣料与手套](tools/finish/README.md#22210布料与防滑胶)使用三份原创标量场。更改袖筒后用 `node tests/sleeve.test.mjs` 检查双臂接缝。检视与攀梯复核机位用 `turn-6`、`turn-14`、`east-2.07` 和 `west-5.88`，另看 `--fittings --lens` 的镜片叠加。

- 2.22.9 更新[金属材质](tools/finish/README.md#2229金属底色和微表面)。`node tools/finish/inspect.mjs` 核对线性通道和重复边缘。修改贴图后只重烘表面包可用 `node tools/compact.mjs --surfaces`，不转码声音。上版公网慢链路最后一批模块比模型晚到，后续首载核对保留逐请求时间。

- 2.22.8 对照[枪身与图集细节](MODELING.md#2228枪身木纹军服与车身涂层)。`node tools/model-audit.mjs --charts` 的 `surfaces` 记录原色坐标，`relief` 记录平铺细节。原稿 GLB 保留 UV、法线和 ORM。生成枪械、角色与载具后用 `node tests/axial.test.mjs` 核对接缝、印字和蒙皮。

- 2.22.7 的[网格和 UV 对照](MODELING.md#m11网格清理与纹理展开)覆盖 132 个模型、19 个蒙皮分组。更改拓扑前用 `node tools/mesh-corners.mjs` 保存基线。配件单件和瞄准视角用 `surface-study.mjs --fittings --lens`，独立于常规的 114 个机位。

- 2.22.6 增加[模型清单和解码测量](MODELING.md#m10模型来源重建与无损交付)。先留清单再做原稿调整。完整重烘后可用 `sh tools/rebuild.sh --check`、`node tools/compact.mjs --models --check`、`node tools/resources.mjs --check` 只读核对。只在本任务临时目录保留重建输入，复查后清理已确认的重复导出。

- 2.22.5 重新制作了无框 VMX。重建配件前先按[制作记录](tools/props/README.md#vmx-外壳)导出 `FPS_PRISM` 和 `FPS_VMX`。镜片和准星叠加的实战对照用 `surface-study.mjs --lens`，保留原档和首包的画面。

- 2.22.4 支持枪身分区粗糙度。重建 `kit` 时在 [studio.py](tools/props/studio.py) 之后运行 [response.py](tools/props/response.py)，使用同一份原稿与输出目录。两份 GLB 继续使用各自的 ORM。

- 2.22.3 开始对照 114 个固定机位。第一批修复了双手包胶的 UV，保留既有材质与接触点。重建用 `sh tools/rebuild.sh arms`、`node tools/compact.mjs --models` 和 `node tools/resources.mjs`，验收入口见 [M9](MODELING.md#m9实战质感基准和单项样片)。

本轮接手保存版本 24，源码提交 `36b4d3cc7a6ca1409ae47a5de28c0ebcc0160f00`。原工程为 2.9.0，独立应用起点为 2.9.1。核实[当前版本](https://games.carrick7.com/fps/current.json)，进入[东岬港](https://games.carrick7.com/fps/)选择突破或占领，从配装页开局，确认首帧、暂停和重部署。

- 迁移时发现慢速下载的配件模型会在 13 秒处中断。修订版用[分文件的进度计时](dist/preparation.js)保留持续传输，仍有停滞和总时限。[传输测试](tests/transfer.test.mjs)持续送入真实模型和贴图，核对超时、重试和释放临时地址。公网复测应从空缓存进入对局，不能只看大厅。
- [原生源码和资源](dist/)随应用打包，入口为 `dist/index.html`。保留团队竞技、爆破、突破及 16 对 16 占领。两层回廊、六座楼梯、三处据点、永久掩体和两队的出生视线分别有测试。数值与操作见[游戏说明](README.md)。
- 原域名战绩页导出文件后，在[新站档案页](https://games.carrick7.com/fps/#export)备份本机数据，再导入并确认。旧三模式战绩读入第四个空槽。2.8 起退役的个人积分字段仅保留在原备份，队伍分数和战绩分开处理。保留 `breakwater-settings-v1`、`breakwater-career-v1`。
- 从根目录执行 `npm run verify -- fps`。在本目录用 `node tools/gaps.mjs 8 0` 检查四种模式的镜像开局，用 `node tools/version.mjs --check` 核对 VERSION 和资源地址。换素材后复核授权、资源清单和音频署名，混音工具的可选依赖见游戏说明。
- [建模验收](MODELING.md)记录了两座可攀爬检修梯、武器与装备、港区和车辆的分批改动，含 B/C 通行、1440p 实测、整局回放与慢网复测。复测时沿用同一段输入，把 WebGL 2、CPU 软件绘制和触控模拟的结果分开。实体触屏设备的帧时与实操仍待实测。
- [演进记录](EVOLUTION.md)中的声音盲听、真人重玩反馈和新通路试验仍为后续选项。原工程保持不变。
