# Carrick FPS 交接

当前建模进度与后续清单见[建模里程碑](MODELING.md)。以本款实际线上版本和源码为准。

## 2027-01-01　东岬港 2.22.65

- 见[开局小地图与弹药底板](MODELING.md#22265开局小地图与弹药底板)。只调整界面矩形的物理像素边界。在本款目录运行 `node tests/panel-edges.test.mjs`、`node tests/continuity.test.mjs`、`node tests/live-score.test.mjs` 和 `node tests/health.test.mjs`。
- 复测开局用同一设备、相同高画质、固定输入和全新浏览器进程，分别跑突破与占领。区分从进入请求到加载页隐藏、首秒最长绘制间隔及后续长帧。浏览器完整跟踪会干扰开局，计时与诊断需分开。保留正式站慢网、真机触控和 M28 全枪、动作、人物及场景的后续检查。

## 2027-01-01　东岬港 2.22.64

- [M27、M28 军服贴图的高清接替](MODELING.md#22264军服贴图的高清接替)。在本款目录运行 `node tests/uniform-upload.test.mjs`、`node tests/colour-mip.test.mjs` 和 `node tools/resources.mjs --check`。关注已显示、未显示、设备上限、取消、暂停后回退与复用。原始贴图和预览等大，不能以尺寸判断是否接替。
- 复拍在根目录用 `node tests/with-browser-lock.mjs node games/fps/tools/surface-study.mjs fps64cloth --operators --lens --4k --field --surfaces=streamed --views='^pier-[01]-full-front$'`，每次更换输出名。仓库工具用于构图及完整原图检查。另需在真实 WebGL 显示器先上传 `materials.uniform.map` 的首帧预览，等 `refineField(14)` 后再上传同一对象，读回每一级纹理并核实旧分配与临时位图释放。近身最高档还须确认已取得完整 `recon`。
- 新流程缩短军服写入对主线程的阻塞，首秒仍有长帧。下一步复核 M27.10、11 的首帧提交、渲染进程与 GPU 等待、第一次模拟及第三次动画回调。采集连续动作前后的真实帧时间，分开记录总等待和绘制。M28 继续检查动作、武器与场景，真机触控待测。

## 2027-01-01　东岬港 2.22.63

- [M27.07、09、10、12、14、15 与 M28.04、08、09 首帧人物装备](MODELING.md#22263首帧人物装备)。人物原稿、部件拆分、UV 或首帧压缩格式变化后，在本款目录运行 `node tools/compact.mjs --models --check`、`node tools/compact.mjs --surfaces --check`、`node tests/mesh-packing.test.mjs`、`node tests/compact.test.mjs`、`node tests/colour-mip.test.mjs` 和 `node tools/resources.mjs --check`。
- 在仓库根目录用 `node tests/with-browser-lock.mjs node games/fps/tools/surface-study.mjs fps63check --operators --field --lens --4k --surfaces=opening --views='^pier-[01]-(back|full-front)$'` 复拍。每次更换采集名。分别用 `--surfaces=field`、`--surfaces=original` 与 `--surfaces=streamed` 检查普通档、原图和接替。距离复查加 `--clear-lanes` 并改用 `--views='^pier-[01]-range-'`。软件路径去掉 `--4k`，分开测 `--cpu --quality=0` 和 `--cpu --quality=2`。
- 两档首帧和原图都是 1672 × 941。验收接替请检查图像身份、实际 texel、纹理生命周期与角色姿态。WebGL 的军服颜色走 UV0，法线与粗糙度走 UV1。跨首载档位时全部原图就绪后仍有最高 3 色阶的整帧微差，原版本也存在。
- 下一步优先实测 M27.10、11 的开局等待与首秒长帧，分开记发请求、网络完成、初始化、第一次绘制和材质接替。M28 继续实战动态、建筑和掩体复核，真实手机触控单列。

## 2027-01-01　东岬港 2.22.62

- [M27.10、15 和 M28.01–04、08 首访渲染模块与画面一致性](MODELING.md#22262首访渲染模块与画面一致性)。在本款目录运行 `node tools/three.mjs --check`、`node tests/renderer-modules.test.mjs`、`node tools/resources.mjs --check`。重新生成时保持上游版本、名称、许可和模块边界。两份文件都要检查，不要只比较两者合计。
- 从仓库根目录用 `node tests/with-browser-lock.mjs node games/fps/tools/surface-study.mjs fps62check` 串行复拍。每次将 `fps62check` 换成独立的采集名。参数组合有 `--lens --4k --inspect --views='-vmx-aim$'`、`--lens --4k --field --surfaces=opening --inspect --views='-iron-aim$'`、`--lens --4k --field --surfaces=opening --operators --clear-lanes --views='^pier-[01]-range-'`、`--lens --horizon --quality=2`。加 `--cpu` 另验软件绘制。高倍镜和玻璃边缘要保留同版重拍，在相同 GPU 上同时检查着色器输入、瞄具中央与整帧差异。
- 首访用全新会话，区分点击、两份渲染模块到齐、四包到齐、载入层关闭和后续两帧。回环 HTTP/2 的模块与四包完成顺序和公网不同。部署后继续记录公网次序和时间。
- M28.04 下一步核对人物头盔、挂具、裤装和四档模型的首帧表现，按近景与两队远景检查。M27.11 继续定位首秒长帧，保留实体触控和持续负载复验。

## 2027-01-01　东岬港 2.22.61

- [M27.07、10 与 M28.04 首帧迷彩与布面接缝](MODELING.md#22261首帧迷彩与布面接缝)。在本款目录运行 `node tools/compact.mjs --models --check`、`node tools/compact.mjs --surfaces --check`、`node tests/colour-mip.test.mjs --detail`、`node tests/mesh-packing.test.mjs` 和 `node tests/compact.test.mjs`。换布料必须复查两条拼接边与原图的亮度差，检查两个开局包和高清接替。打包参数见[制作说明](tools/finish/README.md#首帧颜色与高清图一致性)。
- 用仓库浏览器锁串行运行[同机位实拍](tools/surface-study.mjs)。使用 `--field --lens --4k` 分开采集 `--surfaces=opening`、`--surfaces=field` 和 `--surfaces=original`，分别配 `--hands --views='^(blade-|tube-|install-)'`、`--operators --views='^(pier-|hall-)'`。三种档位使用相同首局几何。只测迷彩时，在本地测试环境将原尺寸迷彩放回对应小包，保留其他 16 张图不变。覆盖镜内中央、不同队服、明暗区域、距离和软件绘制。
- 角色远景请用 `--operators --clear-lanes --views='^pier-[01]-range-'` 另拍两队 4–30 米，并排除前景手臂。默认海关机位仍用于遮挡检查。开场弱网档 15 米以外的亮度误差略增。玻璃层与两处梯顶远景有微小同机波动，严格整帧比对必须同时保留同版重复样本，见上方验收段。
- M27.15 下一步对照公网冷启动中 `three.core.js` 的请求排序、传输和解析时间。用同一网络条件回放，核实开场资产和渲染模块各自的等待占比，保留上游许可、公共导出和着色器。M28.04 继续核实头盔、挂具与四档人物轮廓的近远切换，实体触控与长时间负载另测。

## 2027-01-01　东岬港 2.22.60

- [M28.03、08 手套腕带与袖口接缝](MODELING.md#22260手套腕带与袖口接缝)。在本款目录运行 `node tests/cuff-band.test.mjs`、`node tests/operator.test.mjs`、`node tests/glove-uv.test.mjs`、`node tests/mesh-packing.test.mjs`。变更针距、压扣或翻边后重新烘焙 `arms`，同步复核首局小包、真实装配位置、橡胶纹理的方向和原有顶点上限。
- 从根目录使用浏览器锁串行运行[实拍工具](tools/surface-study.mjs)。先看 `--hands --lens --views='^(blade-|tube-|install-|remove-|grasp-)' --4k`，以 `--field --surfaces=opening` 复核首局档。再用 `--inspect --lens --views='^inspect-\d+-(iron|vmx)-aim$' --4k` 和 `--cpu` 分开检查瞄具中央与换模。逐批指定独立输出目录，只保留必要对照图与结果。
- 实拍发现首局腕带旁的袖布明显模糊。下一步优先做 M27.07、10，固定首局几何，分别以 `--surfaces=opening`、`--surfaces=field` 和 `--surfaces=original` 对照同一块迷彩与原图的差异，检查人物包与首帧总传输。再做 M28.04 两队衣装、头盔和挂具近远景对照。M27.15 继续复核弱网脚本并发、重试与阻塞时间。实体触屏和持续高负载仍需单列。

## 2027-01-01　东岬港 2.22.59

- [M27 贴图接替与 M28 实拍](MODELING.md#22259两把步枪的高清贴图分帧接替)。在本款目录运行 `node tests/rifle-upload.test.mjs`、`node tests/finish-transfer.test.mjs`、`node tests/study-metrics.test.mjs`，并核对原图解码失败时的回退。两张线性贴图必须同帧绑定，过渡前的复合贴图上传可以早一帧。准星、枪械动作和各档的资源选择不变。
- 从根目录通过浏览器锁串行运行[实拍工具](tools/surface-study.mjs)，指定独立输出名。使用 `--inspect --lens --views='^inspect-(0|5)-' --field --surfaces=streamed --atlas --4k`，再用 `--dropped --lens --views='^drop-[a-z]+-(0|5)$' --atlas --4k`。只测通道和采样时追加 `--keep=never`。报告的 `atlas` 按实际使用的两把枪记录权重，从安装帧起每 40 毫秒采一次，前九个值由 0 平滑至 0.88。工具的 2D 合成画布用于离线读回，验证 WebGL 和最终图片都没有出现透明空帧。独立的 `--programs` 诊断仍观察未经主动接替的首次绘制。
- 继续 M28.03 第一人称腕带、缝线与袖口接合。先核对双手不同腕带曲面在亮、暗两侧和瞄准、换弹、切刀时是否悬空，再处理角色装备与逆光。保持原版关节、配装与武器姿态。M27 慢网继续核对脚本传输及贴图以外的长帧，实体触控仍待实测。

## 2027-01-01　东岬港 2.22.58

- [M27 首帧材质与接替](MODELING.md#22258首帧七类材质生成与法线精度)。在本游戏目录运行 `node tests/finish-normal.test.mjs`、`node tests/finish.test.mjs`、`node tests/stock.test.mjs` 和 `node tests/studio.test.mjs`。检查七类纹理使用的源瓦片与目标仍为方形 2 次幂。法线按有限高度差计算，避免在这一环节混入颜色或光照。
- 在仓库根目录通过浏览器锁串行运行[同机位实拍](tools/surface-study.mjs)。先用 `--programs --settle=120 --field --surfaces=opening`，再测普通和完整包。机瞄使用 `--inspect --lens --views='^inspect-[0-9]+-iron-aim$' --4k`，分别核对首帧与高清接替结果，另以 `--cpu`、`--quality=0`、`--quality=1` 替代 4K。保留首次与重复绘制的着色器等待、帧间隔和第十帧到达时间。
- 下一步用正式站的资源时序核对慢网首帧分档和引擎下载，区分响应头、传输和后续画面准备。沿用本地同一组战场输入，不将降低首帧画质或把等待转到可操作阶段计作优化。另以 `--programs --settle=120` 复测 `drop-yard-5` 在完整原图下的首次与重复绘制。继续检查手套腕带贴合与缝边、人物装备和强逆光下的视野。实体触控仍需单独验收。

## 2027-01-01　东岬港 2.22.57

- [M28.03 手腕与袖口](MODELING.md#22257直托长枪的手腕与机瞄视野)。长枪掌背与袖口使用同一副手模的不同关节。手部改动在本款目录运行 `sh tools/rebuild.sh arms` 和 `node tools/compact.mjs --models`，更新清单。复验使用 `sh tools/rebuild.sh --check arms`、`node tools/compact.mjs --models --check`、`node tests/stock-wrist.test.mjs`、`node tests/wrist.test.mjs`、`node tests/hold.test.mjs` 与 `node tests/cast-contact.test.mjs`。
- 仓库根目录通过浏览器锁串行运行[战场实拍](tools/surface-study.mjs)。固定 `--lens --inspect --views=^inspect-5- --4k`，先追加 `--field --surfaces=opening`，再去掉这两个参数。编号 5、6、1 依次为莫辛纳甘、M1 加兰德、PPSH-41。复拍机瞄、VMX、换弹和检视，检查袖口下沉时掌根与袖布连续。用 `--hands` 与 `--joints` 对照特殊装备，软件绘制时用 `--cpu` 取代 `--4k`。
- 下一步分段测首次进入时引擎模块接收、场景创建和第一次绘制的等待，保持首帧武器、材质和保存行为。继续检查角色关节与装备、远近景交替及镜面反光。实体触屏仍待实测。

## 2027-01-01　东岬港 2.22.56

- [M27 首帧 AK 轮廓和 M28 实拍](MODELING.md#22256首帧-ak-机匣和机瞄轮廓)。按[原稿重建说明](tools/props/README.md)准备经过摘要校验的提取数据。用 `node tests/sight-line.test.mjs` 在本款目录复查两份首帧包与近景包的 15 个对象。用 `node tools/props/atlas-check.mjs` 读回 UV、法线和分档位置，连同 `node tests/compact.test.mjs` 核对四个首帧包和短音效大小。
- 从仓库根目录通过浏览器锁运行 [战场实拍](tools/surface-study.mjs)。固定 `--inspect --lens --views=^inspect-0- --4k`，分别追加 `--field --surfaces=opening`、`--field --surfaces=streamed` 和不追加参数，保存 16 个动作机位。复验机匣时直接取原厂开镜 3840 × 2160 图左上角为原点的像素区间 `[1740,2100) × [1410,1590)`。低、中画质或软件绘制复拍时移除 `--4k`，用 `--quality=0`、`--quality=1` 或 `--cpu`。
- 下一步先复测公网新会话从点击到移动时的请求先后、主线程长帧和画面接替，再核对莫辛、加兰德、PPSH 机瞄时的右袖和人物动作。浏览器触控模拟与实体触屏分开记录。

## 2027-01-01　东岬港 2.22.55

- [M27 两档模型、M28 全枪与配件对照](MODELING.md#22255枪身窄面贴图与武器库转台验收)。按[原稿重建说明](tools/props/README.md)准备核对过的 Blender 数据。在本游戏目录用 `node tools/props/atlas-check.mjs` 读回两把枪的成品，再复查 [UV](tests/atlas-corners.test.mjs) 与[首帧压缩](tests/mesh-packing.test.mjs)。首帧副本与完整模型分开复查，若改动减面规则，按实际保留的三角面重算。
- 从仓库根目录用浏览器锁串行运行 [展柜与武器库](tools/studio-study.mjs)，每次指定独立采集名。用 `--page=orbit` 复查 22 件展品的四个朝向、复位和特写，用 `--page=matrix` 核对 17 枪各四套装配，用 `--page=bench` 与 `--page=scores` 查槽位。战场沿用 2.22.54 的首帧与完整模型实拍办法，保留原尺寸开镜中心裁切。
- 下一步先核对首帧 AK 机匣后端减面后的斜向反光，沿用同机位把局部投影与完整模型逐面比较。检查供弹、握持动作、开局体积与绘制量。随后复核长枪机瞄时的手腕和袖口、人物与首轮长帧。实体触屏另验。

## 2027-01-01　东岬港 2.22.54

- [M27 软件绘制、M28 地坪与装配验收](MODELING.md#22254装卸区地坪和接地阴影)。在游戏目录运行 `node tests/hardstand.test.mjs` 核对 72 处装卸地坪和照明采样，用 `node tools/horizon-bench.mjs --yard` 复测软件绘制。仓库根目录沿用浏览器锁，为每次采集指定独立名称。[实拍工具](tools/surface-study.mjs) 用 `--aprons --lens` 检查落脚面，`--separation` 与 `--targets` 各自保留完整空场和目标帧，交给[可见度对照](tools/visibility-study.mjs)。
- [武器库](tools/studio-study.mjs) 的 `--page=matrix` 按原厂、机瞄、VMX、选配各检查一遍。在战场实拍工具中选用 `--inspect`、`--parts`，配合 `--lens --4k` 分开拍摄，首帧加 `--field --surfaces=opening`，完整模型不加这两项，使用 [组合对照](tools/review-sheets.mjs) 校验。全屏镜内由真实投影和配装码验证，不能取缓存的上把枪当成当前模型。
- 下一步按原稿核对 AK 与莫辛纳甘的窄 UV 三角面，保留已上线的分帧恢复逻辑，再复核手指、袖口、人物和首轮长帧。现有可见度读数是像素对比，玩家识别速度和实体触屏仍需独立实测。

## 2027-01-01　东岬港 2.22.53

- [M27 的港区图集接替和显卡逐级复查](MODELING.md#22253港区墙板与漆面接替)。在游戏目录执行 `node tests/pier-upload.test.mjs`。用仓库的浏览器锁运行 `node games/fps/tools/ground-study.mjs --pier`，复查七张高清图第一次接替及重新分配后的各级像素。去掉参数可检查地面、军服、金属及烟片。用 [实拍工具](tools/surface-study.mjs) 加 `--field --surfaces=streamed --lens` 和 `--grounds`、`--quay`、`--halls` 之一复查场景。
- 首轮第三、四帧仍需单独追踪。M28 接下来复核 17 枪配装、动作、镜内目标、首帧与近景的分辨率组合，并用对应场景检查人物与掩体。保留旧试验副本，按当前发布版逐项对照，避免覆盖新的材质加载路径。触控模拟与实体触屏分列。

## 2027-01-01　东岬港 2.22.52

- [M27 的配件模型接替和 M28 的装配对照](MODELING.md#22252配件高清模型的分帧接替)。在游戏目录运行 `node tests/attachment-stream.test.mjs`，检查损坏后重试、跨帧原子替换和取消。用浏览器锁运行 [实拍工具](tools/surface-study.mjs)，用独立采集名和 `--fittings --lens` 对照 33 种配件及 9 种瞄具的镜内视角，再按 `--field`、`--cpu`、`--4k` 分组。
- 接下来先隔离进入战场后第三帧的读回和第一轮绘制。核对首帧表面与高清图的各级纹理、释放后重传及直取回退。保留 12 月 30 日各份试验稿，补 M28 手部、人物、道具及真实触屏的终验记录。

## 2027-01-01　东岬港 2.22.51

- [M27.09、11、12、15 和 M28.07、09 的烟尘高清接替](MODELING.md#22251爆炸烟尘的高清接替)。支持预翻转与非预乘透明度的 WebGL 设备从同一次响应准备上传副本。所有烟片一起换图，软件绘制和重新分配纹理使用原图。
- 在游戏目录运行 `node tests/plume-upload.test.mjs`，核对多场景、晚到、解码器拒绝或忽略透明度选项和释放。浏览器命令从仓库根目录用浏览器锁逐项运行。用 `node games/fps/tools/ground-study.mjs` 复核四张图首次上传及重传的逐级读回，用 [`tools/surface-study.mjs`](tools/surface-study.mjs) 加上独立采集名和 `--plumes --lens` 核对爆炸、远烟和镜内画面。
- 第 23 项切歌测试曾在 WSLg 指定的音频连接下超时，独立复测记录到音频时钟停滞。保留浏览器原断言，复测时只在相应 Linux 子进程中取消 `PULSE_SERVER` 环境变量，使用默认输出。Windows Chrome 和线上实测分开记录。
- 后续优先隔离配件模型恢复的大段主线程工作。用同一突破开局核对第 216 至 324 步内的剩余长帧，逐网格校验位置、法线、UV 和装配。首轮更早的港区调色、着色器和正式站传输耗时单列。实体触屏与 M28 组合仍待实测。

## 2027-01-01　东岬港 2.22.50

- [M27.09、10、12、15 的直取原图回退](MODELING.md#22250直取原图时的首帧与恢复)。当直取的原图不可用时，战场和武器库共用一份有时限的首帧包。网络恢复时仅更新尚未到达的贴图。场景、武器和已绑定的材质保持在原位。
- 在游戏目录运行 `node tests/surface-rescue.test.mjs`，覆盖原图与首帧包均失败、晚到、抢占及取消。通过仓库的浏览器锁串行运行 `node games/fps/tools/rig-pass.mjs <新采集名> --cycles --recover`，再用另一名称加 `--cpu`。这两次分别检查已恢复材质下的 17 枪连续切换。浏览器套件另从武器库进入实战，复核故障恢复时的贴图分辨率和请求次数。
- 下一步将首轮长帧与地面、军服、钢材三张 2K 图分开，先复查早期港区图集调色、角色绘制和着色器准备。2.22.48 至 2.22.50 的多次回放在第 249 至 259 步也出现约 60 至 75 毫秒的间隔。分别隔离手臂与配件包解码、烟尘图集上传，确认来源。公网载入仍需独立计时，实体触屏和 M28 组合表仍待补齐。

## 2027-01-01　东岬港 2.22.49

- 续接 [M27 的高清接替](MODELING.md#22249地面作战服与金属表面的高清接替)。在游戏目录用 `node tests/ground-upload.test.mjs` 检查上传、取消和回退。显卡读回用 `tools/ground-study.mjs`，同机位复核用 `tools/surface-study.mjs <独立采集名> --field --surfaces=streamed --light --lens`。浏览器验证从仓库根目录按约定串行运行。
- 优先追踪 2K 贴图接替以外的首轮长帧，复查港区图集调色读回、首帧和原图加载失败的恢复，以及实际公网冷启动。保留 12 月 30 日已有的 M27、M28 清单与试验稿。以版本指针和发布收据核实实际上线状态。

## 2026-12-30 收尾 · 东岬港 2.22.48

本次收尾覆盖已交付的建模批次与验证记录。后续工作见下表。接手时先核实[当前入口](https://games.carrick7.com/fps/)、[版本指针](https://games.carrick7.com/fps/current.json)和[公开状态](https://games.carrick7.com/release-state/fps.json)。

### 两天的交付范围

按北京时间的源码提交日统计，12 月 29 至 30 日新增 25 个版本提交。按正式收据统计，同期核验了第 49 至 73 代共 25 次上线，逐版核对了 4,728 条文件记录。两个统计范围相差一个接续版本和一个未上线候选。

| 日期 | 已提交及交付内容 |
| --- | --- |
| 12 月 29 日 | 补完 28 日已提交的 2.22.23 手雷、RPG 和爆破装置验证并上线。2.22.24 至 2.22.38 覆盖跨槽配装、落地装备、人物、直梯与屋顶、四座大厅、码头与地面、车辆、弹痕、枪口火、碎片、爆炸烟尘及武器库检视。 |
| 12 月 30 日 | 2.22.39 至 2.22.48 覆盖第一人称换模、颜色和法线接替、队员及车辆远近切换、着色器预热、高像素密度、岸桥和屋面细节、两把原稿枪的首帧反光、软件绘制的跨港视野。 |

[2.22.30 的下梯用例](https://github.com/Carrick-K7/carrick-games/actions/runs/52459524922)远端未通过。线上保留 2.22.29。2.22.31 修正模拟步与落地画面的观测，连同前批改动[验证上线](https://github.com/Carrick-K7/carrick-games/actions/runs/52465972333)。不用补发中间版本。

### 正式版本与回退参考

- **2.22.48，第 73 代**。源码 `da24d61932b648517eb02a58ab732e4cc03286b7`，发布 `ad2ffc3247a57d6c1dde497b8ddba7eab5adeb43`。[运行 52777039930](https://github.com/Carrick-K7/carrick-games/actions/runs/52777039930)验证与签名成功。查询确认 LIVE，入口、清单与 198 个文件均已复核。当前交接只补文档，保持游戏版本及运行内容不变。
- 上一稳定版为 **2.22.47，第 72 代**，发布 `092bafb85042ceda5a2c0c8e9a4cc4b0c26e2314`。[签名记录](https://github.com/Carrick-K7/carrick-games/actions/runs/52771288892)、不可变入口与清单已核对。没有执行回退。人工回退仍需平台专项授权，按[切换与回滚方案](../../docs/independent-apps/cutover.md)处理。
- [2.22.48 验收](MODELING.md#22248软件绘制的跨港视野)包含软件绘制成本、实机对照、正式站冷启动、旧链接和配装存档。公网冷启动仍慢，现场网络与本地限速数据分开记录。实体触屏操作与移动真机帧时尚待实测。

### 下一次从哪里开始

| 优先级 | 里程碑与待办 | 首个复查点 |
| --- | --- | --- |
| P0 | M27.09、11、12、15。先复现公网资源等待，再核对高清材质接替、解码失败、回退和释放。 | 在同一台机器和网络上清空测试上下文的缓存，分别进入突破和占领，先测页面与脚本，再单独测材质。对照 [preparation.js](dist/preparation.js)、[geo.js](dist/geo.js)、[port.js](dist/port.js) 和 [传输用例](tests/transfer.test.mjs)。复核 17 枪连续切换 10 轮后的资源数。 |
| P0 | M27.13、14 与 M28.01 至 04、08、09。补实机与实战终验。 | 实体触屏、软件绘制耗时和长帧单列。对 17 枪、9 种瞄具、其余 24 种配件、手套、特殊装备和四档人物补齐缺失的组合，沿用 M15 至 M20 的既有基准。 |
| P1 | M28.05 至 07、10。统一复核 M13、M14 和 M21 至 M26 的照明、楼梯、掩体、载具、特效及武器库展示。 | 从门洞、楼板、湿地逆光、烟尘、准星和改装前后同机位对照开始，按缺口补拍。 |
| P1 | M28.11 至 18。复核 M9 至 M12 的命名、来源、双 UV、法线方向、材质通道、拓扑、独立基准、重建链与最终资源清单。 | 以 [原稿制作流程](tools/props/README.md)、[表面制作流程](tools/finish/README.md) 和 [建模记录](MODELING.md) 为准。 |
| 持续 | M28.19 至 25。保存原稿、失败记录和必要证据，按批回收可重建副本。 | 先查磁盘和本工作树临时目录。保留未完成的试验，按摘要确认副本已归档再清理。 |

工作树为 `fps-field-start`，分支 `codex/fps-field-start`。本地验收记录在 `.ci/m27k/`。未进入候选的地面、织物和涂层高清贴图上传试验留在 `.ci/m27l/lab/`。它与 2.22.48 的 `dist`、`tools`、`tests` 共 10 个文件有差异，先看 `tests/ground-upload.test.mjs`。`.ci/m28*` 另保留检视、瞄具、手套、军服等样稿，`m28j/lab` 仍标为 2.22.40。它们没有完成整套交付验证，下轮逐项确认差异，不要整目录覆盖。当前没有待重推的运行改动。

## 分版本复查入口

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
