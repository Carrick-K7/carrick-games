# Carrick Bus Sim · 深圳公交（0.4.2）

## 0.4.2：车门到右侧、灯光跟状态、消除车身常晃（B3 / B11 / C10）

舰长 11 条反馈里的第一批，三条都有机器断言。

### B3 车门在车辆右侧（bug）
- 0.4.1 的车门（前门/中门、门洞、门叶、门槛、门楣灯、内侧暗腔）都在车身局部 **+X**；跟踪世界坐标算出来，门中心相对车辆前进方向右向量的横向分量是 **−1.188 m**，也就是左侧——所以停站时门朝马路、不朝站台。
- 0.4.2 把整套门几何镜像到 **−X**：右门侧；双内摆铰链转向同步镜像，开门仍向内摆；门框、胶条、门槛、门灯、踏步灯、线路牌位置跟随。站台/站牌/候车亭本来就在车道右侧（`road-details.ts` 的 `right` 向量），现在门与站台同侧。
- 断言：`tests/model-dimensions.test.ts` 用真实铰链世界坐标 × 右向量，四个朝向都要求横向分量在 **+1.0 ~ +1.25 m**；`tests/game.spec.ts` 在构建 shell 里对 M288/M198/M584 各读一次 `diagnostics().doorSide`，要求 `side=right` 且 1.0 < lateral < 1.25。
- 量测值不变：长/宽/高、轴距/前后悬、轮径、门宽/门高/门槛、窗带、前挡倾角、圆角全部保持 0.3.6/0.3.7 验收值（`model-dimensions` / `model-side-view` 门禁复跑）。
- 正交侧视：默认从 **−X（车门侧）** 看，车头在屏幕右侧；新增 `face: 'far'` 出非车门侧对照图，两侧各一张，见证据目录。

### B11 灯光跟状态走
- 0.4.1 的灯是静态自发光方块：转向灯、刹车灯、位置灯一直亮，不随驾驶状态变化。
- 0.4.2 的灯态：
  - 转向灯：仅在手动模式按 A/D 时，对应一侧前/后琥珀灯以 **1.5 Hz、50% 占空比** 闪烁（推定：城市公交闪光器常见频率，规格允许 ±0.3 Hz）；无输入时两侧全灭。
  - 刹车灯：`snapshot.brake > 0.05`（手动 S 或自动制动）时亮，松开即灭；熄灭后回到位置灯亮度。
  - 位置灯：常亮，亮度（emissiveIntensity）**0.55 < 刹车 1.35**，肉眼可区分。
- 状态机在 `src/lights.ts`（纯函数 `resolveLights` + `applyLights`），`scene.diagnostics().lights` 暴露 `left/right/brake/position/phaseOn/intensity`；`__CARRICK_BUS_SIM_AUDIT__.lights()` 供浏览器门禁读取。
- 断言：`tests/lights.test.ts`（静止 2 s 全灭、左 2 s 内 4 次亮起/占空比 0.45–0.55、右同理、刹车 0.04 灭 / 0.06 亮、刹车亮度 > 位置灯、灯材质 emissive 真被改写）；`tests/game.spec.ts` 在真实构建 shell 里按左/右/刹车实测采样。

### C10 车身持续上下晃（bug）
- 根因：0.4.1 的 `heave` 是两个固定正弦叠加 `sin(8.5t)×0.012 + sin(2.2t)×0.006`，永远不停——停车后仍以约 25 mm 峰峰值摆动。
- 0.4.2 改为阻尼弹簧：路面激励随车速衰减（2.2 / 8.5 rad/s 两个粗糙度模态），纵向加速度产生俯仰方向的重量转移，停车后目标归零并在 3 s 内收敛。
- 修前/修后（0.05 s 步进，手动模式）：
  - 匀速（23.7 km/h）10 s heave 标准差：**9.46 mm → 6.84 mm**（门槛 < 20 mm）；
  - 停车后 3 s 最后一秒峰峰值：**25.3 mm → < 0.002 mm**（最终 heave < 0.001 m，变化率 < 0.01 m/s）；
  - 刹车仍有重量感：制动过程中 heave 向下瞬态 < −1 mm，俯仰/侧倾逻辑未改。
- 断言：`tests/simulation.test.ts` 的「K8 body heave」三条（巡航 std、停车收敛、刹车瞬态），修前数字写在测试注释里。

### 证据
`/root/bus-042-evidence/`：`bus-k8-side-view.png`（车门右侧）、`bus-k8-side-far.png`（非车门侧）、`bus-k8-side-open.png`（开门 72°）、`lights-stages.json`、`heave-before.json` / `heave-after.json`、`production-042-lights.png`（构建 shell 内实拍的灯光/车门断言画面）。

## 0.4.1：跟车镜头与帧率无关（生产回归）

0.4.0 的发布外壳（shell）在 `game.draw()` 里把 `dt=0` 传给场景，跟车相机的平滑因子变成每帧 0.6%；帧率越低镜头落后越多。软件渲染（SwiftShader，13 fps）下自动开 60 s 后镜头已在车后 **95.4 m**，本地预览走的是真实 dt 所以看不出来。

- 修复：`game.draw()` 把真实帧间隔 `this.rawDt` 同时作为相机 dt 传给 `scene.render()`；模拟步进、视图切换、自由环视与停站逻辑不变，首帧/tab 恢复时用合法帧间隔，复位仍走 `dt=1` 吸附。
- 平滑因子抽成纯函数 `src/camera.ts`（`chaseSmoothing` / `aimSmoothing`），单测断言 `dt=0` 不收敛、`dt>0` 时 1 s 内收敛到 5% 以内。
- 机器断言：`scene.diagnostics().camera` 暴露 `view / frameDeltaSeconds / distanceToBusMeters / position`；`tests/game.spec.ts` 在真实构建 shell 里自动开 15 s 后断言 `frameDeltaSeconds > 0` 且 `distanceToBusMeters ≤ 40 m`（0.4.0 实测 95.4 m，本地 60 s）。
- 本地预览标题栏统一由 `src/line-title.ts` 的 `lineHeader()` 派生（document.title、副标题、stage aria、站序 aria），切换 M198/M584 不再可能残留 M288 文案。
- 证据：`/root/bus-041-evidence/`（修复前 60 s 截图与 camera 数值、修复后同场景）。


## 0.4.0：M198 / M584 两条新线（W11）

0.4.0 在 M288 之外加了 **M198（皇庭广场公交首末站 → 山厦路口）** 和 **M584（观景路中 → 科学馆地铁公交接驳站）**。一个游戏三条真实线路，HUD 左上角三个文字按钮原地切换；预览入口 `/bus/m198`、`/bus/m584`（`/bus`、`/bus/m288` 仍是 M288），线上 `/#/bus-sim` 默认 M288。线路数据仍全部离线冻结，运行时不访问高德/OSM/在线瓦片。

| 线路 | 冻结里程 | 站数 | 吸附里程（偏差） | OSM way | 信号组 | 限速段 | OSM 地标 | 预览入口 |
|---|---:|---:|---:|---:|---:|---:|---:|---|
| M288 | 15.668 km | 31 | 15.752 km（+0.54%） | 50 | 28 | 5 | 9（固定 ID） | `/bus`、`/bus/m288` |
| M198 | 30.153 km | 29 | 30.196 km（+0.14%） | 84 | 44 | 15 | 6（按线路派生） | `/bus/m198` |
| M584 | 28.403 km | 33 | 28.596 km（+0.68%） | 78 | 37 | 3 | 7（按线路派生） | `/bus/m584` |

“吸附里程”是首站到末站的站间里程；“路线全长”另算（M198 30.2825 km、M584 28.6509 km）。三条线都只做冻结快照的第一个方向（去程）。

**共用走廊（按 OSM way 判定，不预设）**：M198 与 M584 在 25 m 内重合 **5.10 km**（占 M198 16.8%，分 4 段：5.32–8.20 / 13.34–15.20 / 18.72–19.34 / 26.38–26.82 km），与高德折线粗测的 4.3–4.5 km 同一量级。但 OSM 把这条走廊画成两条单向车道，**两线 way id 交集为 0**；因此构建产物中不存在任何被建两次的 way（测试逐段断言无重复）。两条新线共用同一个 500 m chunk 集：383 块、8,406,684 B，运行时按当前线路的 route 选取道路。

**两处按高德线补/放宽的匹配口径**（都写进 `scripts/lines.mjs` 并留了证据）：

- M198 鸡公山隧道：高德折线在隧道内是稀疏示意（相邻点最远 810 m，隧道内无 GPS），对 OSM 隧道最大偏离 124 m；这一条走廊的候选半径放宽到 150 m、候选条数 8、每条 way 最多 2 个候选，让 Viterbi 沿真实隧道走，而不是被隧道口小路带偏。
- M584 五和大道–雪岗北路路口：OSM 两段五和大道之间有 22.3 m 缺口（节点 6465994787 → 6465994786），高德线从这个缺口穿过；不补时匹配会绕 700 m 的五和大道环，补 22.3 m 连接段后 M584 吸附里程从 29.215 km（+2.86%）回到 28.596 km（+0.68%）。

**一处 OSM 数据修正（只作用于新走廊）**：M198 起点皇庭广场公交首末站在连城新天地地下商业街上方，OSM 把该地下建筑标成 `building=retail`、`building:levels=0`、`layer=-1`、`location=underground`。按普通建筑挤出会在总站上方生成 3 m 体块，既挡住车又与加载探针冲突（探针读到 building，遮罩永不开）。`longgang` 走廊构建时剔除 `location=underground` / `layer<0` 的地下 footprint；M288 的冻结分块保持原样不动（其 12 个地下 footprint 不在本次改动范围）。

**一处渲染接缝修正（三条线共享）**：同一个 way 内的缓和弯（例如 M584 在 7,525 m 的 5.2° 弯）不属于路口，原来的两块路面四边形会在弯外侧留一条草地楔形；0.4.0 在每个真弯折节点加一块略低于路面（-0.7 mm）的沥青接缝圆盘，M584 该点从 ground 恢复为 road。M288 的数据与分块不变，只是同样的接缝更严；M288/M198/M584 的路面 identity 门禁都重跑过。

**数据管线**：`scripts/lines.mjs` 是唯一的线路/走廊注册表；`prepare-data.mjs --group longgang` 用 700 m 走廊缓冲（100 m 网格）从本机 Geofabrik PBF 建 `longgang-corridor.sqlite`（106,752 节点 / 11,831 way，12.2 MB），`build-packs.mjs --group longgang` 一次匹配两条线并只写一套 500 m 分块，`build-driving.mjs --line <id>` 写每线的信号/限速/地标，`build-line-registry.mjs` 写 `public/packs/lines.json`。**M288 用同一套脚本重建后 266 个 chunk、`m288-route.json`（`7d1f0bf9…`）、`driving.json`（`14702df6…`）与 `manifest.json`（`8ef7342d…`）逐文件哈希不变**，见证据目录。

**运行时**：`loadBusData(lineId)` 先读 `packs/lines.json`，再取该线的 manifest/route/driving；`?line=m198` 与 `/bus/m198` 都可选线，线上在 HUD 内切换。车头 LED、车侧线路牌、车尾显示、报站、下一站、终点、站牌都跟当前线路（M288 的原文本不变）；小线路牌用首末站名的通用简称（去掉“公交首末站/总站/地铁公交接驳站”等后缀），不新增站名。

**机器断言**（0.4.0 新增，全部进 CI）：

- `tests/lines.test.ts`：注册表/每条 manifest-route-driving 一致性；站数、顺序、首末站名与冻结数据逐项一致；吸附里程 ≤3%；引导线每 10 m 覆盖 100%（3 条线合计 6,300+ 采样点）；车心每 10 m 落在已画路面内（任一同线 way 的 0.25 m 余量即可）；共用 chunk 集无重复路段、共线走廊 ≥3 km、way id 交集为空有记录；冻结站 id 全部可回收。
- `tests/route-alignment.test.ts`：三条线每 50 m 的横向门禁（M288 原 316 点保留）。
- `tests/game.spec.ts`：M198/M584 各自在真实构建 shell 里跑每 10 m 引导线 identity 渲染 + 每 50 m 路面 identity 渲染，并断言无 pageerror、无跨发行版资源；另有一条 M288→M198→M584→M288 的原地切换测试。引导线模式仍是单像素（0.52 m 线宽，邻域容差会把缺线放过）；路面模式读中心 3×3 邻域，容忍共享网格边在 48 px 离屏渲染里落下的单像素栅格接缝（真实遮挡会让 9 个像素全非路面，仍然失败）。长线审计期间分块会继续流入，新分块在审计中按 identity 色绘制，所以引导线模式每个采样点都会重新隐藏建筑/家具/信号/地标，避免把屋顶误报成断线（M198 首次跑出 1,556 个 building 样本，正是这个原因）。
- `tests/loading.spec.ts`：M288/M198/M584 各跑一次 0.3.5 逐帧冷启动门禁（遮罩或路/标线像素，命中率 100%），阈值不放宽。

**边界**：不做回程、不做乘客 AI、信号配时仍为推定；M198 隧道段与 M584 起终点附近的匹配偏差在 README 与测试里写明，不当作实测轨迹；M288 的既有外观/文本/数据未回退。

## 0.3.7：K8 正交侧视图（W17-4 量图补齐）

0.3.6 的正交俯视/正视图看不到车身侧面，而 W17-4 要求门宽/门高/门槛、侧窗带/窗柱、轴距/前后悬、轮径/轮拱都「量图对照」。0.3.7 只补这一张侧视图和它的机器断言，**不改模型几何**（0.3.6 的量测值逐项不变）。

- 入口：`BusScene.orthographicSnapshot('side', { doorsOpen?: boolean })`，本机 shell 也可用 `window.__CARRICK_BUS_SIM_AUDIT__.orthographicSnapshot('side', { doorsOpen: true })`。
- 相机：车身 +X 侧（装载前门/中门的一侧）`(40, 1.6, 0)` 看向 `(0, 1.6, 0)`、up `(0, 1, 0)`；屏幕右 = −Z，所以车头朝左。默认取景 11.6 × 3.8 m，实际帧按画布比例只增不减（16:9 时为 11.6 × 6.53 m）。
- 标注：1 m 网格、1 m 比例尺；尺寸线给总高 3.20 m、前悬 2.33 m / 轴距 5.00 m / 后悬 3.16 m、总长 10.49 m。`doorsOpen: true` 时门叶摆到 72°（双内摆），并追加前门 1.10 m、中门 1.35 m 净宽、门高 2.00 m、门槛 340 mm 的尺寸线与标注。
- 门开不改变量测：`measureK8Bus()` 始终在关门静态姿态下量，量完恢复门叶；单测 `tests/model-side-view.test.ts` 断言 72° 开门前后整车包围盒长/宽/高完全一致、量测值一致，且开门状态下量测不会把门叶复位（渲染帧仍是开门）。
- 加载门槛：遮罩未揭幕时场景按 identity 色绘制，此时调用 `orthographicSnapshot()` 会抛 `Orthographic snapshot needs the loading gate lifted first`，避免把假帧当验收图；门禁里先等 `loadingAudit().metrics.firstRoadFrameAt` 再出图。
- 门禁：`tests/model-views.spec.ts` 在真实构建 shell 里出俯视/正视/侧视三帧，断言三视角的 `view/widthMeters/heightMeters/pixelsPerMetre/gridStepM/scaleBarMeters`、侧视车身像素非空、开门帧与关门帧量测值相同、两帧像素差只落在门叶区域（>2,000 px 且 <25%）、关门帧两次调用逐像素可复现。
- 回归：本次改动只新增视角分支，俯视/正视图的相机、网格、尺寸线、标题与比例尺参数不变；本地用同机位与 0.3.6 构建产物逐像素比对，差异 0（见证据 `top-front-pixel-unchanged.json`）。
- 证据：`/root/bus-037-evidence/`（`bus-k8-side-view.png` 关门、`bus-k8-side-open.png` 开门 72°、同构建 `bus-k8-top-view.png` / `bus-k8-front-view.png`、`model-audit-037.json`、`side-view-scope.md`）。

## 0.3.6：K8 建模标准（W17-4）

0.3.6 把 K8 模型从“看起来像”改成“量得准”：车体长宽高、轮径、轴距/前后悬、车门、侧窗带、前挡倾角、前后围圆角全部按 W17-4 验收表重做，并给模型加了可机器复核的尺寸自检。**没有改验收表来迁就模型**；量得值由 `measureK8Bus()` 从实际几何（Mesh 包围盒、轮胎圆柱、玻璃平面、轮拱圆环、车门 group）反读。

| 项目 | 验收/真实值 | 来源 |
|---|---:|---|
| 长 × 宽 × 高 | 10,490 × 2,500 × 3,200 mm | 公告长/宽；W17-4 验收车高 3,200（公告外形高 3,150/3,250） |
| 长:宽 / 高:长 | 4.196 / 0.305 | 由上两项计算 |
| 轴距 / 前悬 / 后悬 | 5,000 / 2,330 / 3,160 mm | 公告 |
| 轮径 | 1.02 m | 推定（W17-4；275/70R22.5 名义外径 0.9565 m） |
| 轮拱开口 / 轮径 | 1.24 | 参考照片比例（推定） |
| 前门 / 中门净宽 | 1.10 / 1.35 m | 推定（同型低地板双内摆） |
| 门洞高 / 一级踏步 | 2.00 m / 340 mm | 推定；W17-4 门槛 ≈340 mm |
| 侧窗下沿 / 窗带占车高 / 窗柱 | 1.54 m / 32.5% / 0.10 m | 参考照片比例（推定） |
| 前挡倾角 | 8° | 参考照片比例（推定） |
| 前围 / 后围圆角 | 0.26 / 0.24 m | 参考照片比例（推定） |

- 自检入口：`measureK8Bus(model)` 返回长宽高与比值、轴距/前后悬、轮径与轮拱、两门四叶尺寸、窗带/窗柱、前挡倾角、前后围圆角，并写明量测方法与排除项（文字贴花、后视镜不计入公告宽）。
- 场景入口：`BusScene.modelAudit()` 与 `BusScene.orthographicSnapshot('top' | 'front')`。后者隐藏世界、只渲染车体，叠 1 m 网格、尺寸线与比例尺，返回 PNG dataURL；本机 shell 的 `window.__CARRICK_BUS_SIM_AUDIT__` 可直接调用。
- 门禁：`tests/model-dimensions.test.ts`（high/low 两档几何）与 `tests/model-views.spec.ts`（真实构建 shell，调用 `modelAudit()` 并截正交俯视/正视图）。
- 证据：`/root/bus-036-evidence/model-standards.md`、`model-standards.csv`、`bus-k8-top-view.png`、`bus-k8-front-view.png`。

## 0.3.5：冷启动加载改造（W16）

0.3.4 及以前，数据到齐前页面会先渲染出一段「只有绿色地面」的帧（舰长说的「路是空的」）。0.3.5 把冷启动做成可机器检查的门禁：

- **首帧不露底**：3D 场景建好后盖一层不透明遮罩；逐帧用 identity 渲染在车底 2 m 俯视窗读 3×3 像素，只有 9 个像素全是 road/paint 且车底 500 m 块已按高精度建好时才揭幕；揭幕前先画好一帧正常画面再撤遮罩，不会闪 identity 色。
- **分级加载（按 500 m 块到车距）**：≤200 m 高精度（路面/标线/建筑/站台/设施）；200–800 m 中精度（路面/标线/人行道，跳过建筑、站台、设施）；>800 m 只预取数据、暂不建 mesh（“延后”）。遮罩期间只允许 0–200 m 建。
- **三个时间指标**（冷启动，`performance.now()` 相对导航起点；服务器 SwiftShader 软件渲染，真机数字未测、不拿来充数）：

| 指标 | 目标（真机） | 0.3.4 行为（同构建 `?loading=legacy`） | 0.3.5 实测（软件，中位数 / 3 次） |
|---|---|---|---|
| 首帧可见路面 | ≤1.5 s | 971.7 ms，但 7–10 个采样帧里 4–6 帧是裸地面 | **1106.3 ms**，裸地面 0 帧 |
| 可驾驶（按 W 走） | ≤3 s | 971.7 ms | **1106.3 ms** |
| 全部 chunk 加载完 | ≤8 s | 不预加载（N/A） | **4663.5 ms**（266/266 块，5.56 MB） |

- **逐帧断言（门禁）**：`startLoadingAudit()` 在游戏模块启动时开始，逐帧采样（100 ms 兜底）；每帧断言 `masked` 或车底 owner ∈ road/paint。`tests/loading.spec.ts` 在真实构建的 shell 里跑这条门禁；失败输出 `{index, t, masked, category, distanceMeters}`。0.3.4 行为的实测失败样本：`{"index":1,"t":836.9,"masked":false,"category":"ground","distanceMeters":3.85}`。
- **慢在哪一层**（软件渲染，266 块）：网络 266 个请求 / 5.56 MB，`fetch` 累计 58.1 s（16 并发墙钟约 3.4 s）；JSON 解析 44.1 ms；mesh 构建 97.8 ms；主线程阻塞 345.1 ms（最大帧间隔 190.1 ms）。冷启动大头是网络与首块 mesh，不是解析。
- 真机复测：打开游戏后在控制台执行 `JSON.stringify(window.__CARRICK_BUS_SIM_AUDIT__.loadingAudit().metrics)`（或 `window.__CARRICK_BUS_SIM_LOADING__.metrics`）即可拿到同口径三项与分解。
- 证据：`/root/bus-035-evidence/`（首帧截图、0→可驾驶录屏、`loading-035.json`）。

## 0.3.4：引导线全线连续

0.3.3 的引导线是每帧重建的 78 m 虚线段：只在车头前一小段出现，虚线自带间隙，切到总览或车后看就没了。0.3.4 改成一条覆盖全线的静态几何带。

- 573 个线路点、572 段，每段按自身垂线生成一个全宽四边形（宽 0.52 m），转角处用接缝补片连接；整条带一次构建、不随车移动，从起点到终点没有断口。
- 抬到 0.19 m（高于站台/路缘 0.16–0.17 m），过站台边沿时不会被盖掉；颜色与不透明度沿用 0.3.3（手动更亮）。
- 机器断言一（数据层，`tests/guidance.test.ts`）：用冻结的 `public/packs/m288-route.json` 每 10 m 采样，1,585 个采样点 100% 落在引导带三角形内，断点列表为空；另有线段面积下限，防止「斜接把长段压成细条」的退化。
- 机器断言二（真实渲染，`tests/game.spec.ts`）：同一份线路每 10 m 放一个 2 m 正交俯视窗，把引导带换成独立识别色后读中心像素；1,585/1,585 为引导线色，失败 0、连续缺失段 0。该断言在 0.3.4 候选版本上首次跑到 12 个「站台遮挡」点，抬到 0.19 m 后归零。
- 引导带高度与半宽由 `src/guidance.ts` 的 `GUIDANCE_Y` / `GUIDANCE_HALF_WIDTH` 统一定义；`guidanceCoverageAudit()` 可随时重跑并给出断点区间。

## 0.3.3 热修：键盘焦点

0.3.2 上线后发现：点过「开始/手动」后焦点停在按钮上，W/S/A/D 被 `handleInput` 的按钮过滤挡掉，手动键盘开不了车。0.3.3 把驾驶键判断提到焦点过滤之前（Space/Enter 仍留给按钮自身），并加一条真实浏览器断言：点过按钮后按 W 能加速、按 S 能减速。其余不改。

## 0.3.2 热修：手动模式与车轮

0.3.2 只修两条功能错误，不改线路、路面、画质和加载。

**手动模式是手动的**

- 切到手动时，自动控制器与残留踏板归零、车速清零：不给油就不动，不自动纠偏、不自动跟线。
- 手动模式下默认关闭「遵守信号」自动制动；需要时由驾驶员勾选。
- 机器断言（`tests/simulation.test.ts` + `tests/manual-wheels.spec.ts`）：手动 5 s 无输入位移 < 0.5 m、航向变化 < 0.5°；按 W 才前进、按 S 才减速；从 30 km/h 自动行驶中切到手动同样立即停住。

**车轮是几何体在转**

- 车轮转角由行驶距离推导：`弧度 = 行程 / 轮半径`（半径 0.4783 m，推定），正负号随前进/后退；前轴两轮按方向盘角度偏转，后轴四轮只滚。
- 自动模式把实际横摆角速度反解成前轮转角，所以自动转弯时前轮也会打角。
- 机器断言：`wheelSpinRadians()` 单测（含反向符号）+ `tests/manual-wheels.spec.ts` 读取真实 mesh 的 `rotation.x/rotation.y`，与 `odometer / radius`、方向盘角度逐项比对。

M288 去程（坂田旭景佳园总站 → 文澜有轨电车站），15.668 km、31 站。0.3.1 修掉 0.3.0 的整片路面被地面压掉：地面改为不参与深度的背景层，路面改为结构化的分层契约；同时给路口加凸包沥青底，消除路口楔形缺口，并新增全线 50 m 采样的机器检查。线路仍以高德折线为基准，OSM 只提供路面几何；一处 OSM 缺失的掉头连接段按高德线补了 13.7 m。

## 本地预览

从仓库根目录执行：

```bash
npm ci
npm run dev --workspace @carrick/game-bus-sim -- --host 127.0.0.1 --port 5188 --strictPort
```

打开 <http://127.0.0.1:5188/bus>（M288）或 `/bus/m198`、`/bus/m584`；页面里 HUD 左上角也能原地切线路。端口固定 5188，被占用时启动失败，不会自动换口。

- 自动模式：点击「开始」，车辆自动按 31 站停靠、开关门、遵守推定信号灯和路段限速。
- 手动模式：点击「手动」，键盘 `W/S` 加减速、`A/D` 转向；触控使用屏幕上的加速、刹车、左、右按钮。手动模式可勾选/取消「遵守信号」。
- `1/2/3` 或按钮切换跟车、街旁、总览；`R` 复位；`Space` 开始/暂停。
- 鼠标/触控拖拽画面自由环视，滚轮/双指缩放；点任一视角按钮回到标准机位。
- 自动模式不干扰驾驶；全线地面显示连续引导带（0.3.4 起不再分段），下一站地面显示黄色圆环。
- 画质选择「低/中/高/极高」立即生效并记忆。服务器 SwiftShader 默认低档，RTX 5070 默认高档；极高档为 1440p 目标配置预留。
- 到站流程：停稳 → 前门/中门动画打开 → 停站 → 关门 → 起步。车门未关闭时联锁禁止起步；手动模式必须停在站台可开门范围才会触发。

## 车型与动力学

车型为比亚迪 **CK6100LGEV2（K8）**，M288 配属西部公汽。尺寸和公开参数：

| 参数 | 取值 | 来源 / 性质 |
|---|---:|---|
| 长 × 宽 × 高 | 10490 × 2500 × 3200 mm | 公告长/宽；W17-4 验收车高 3200（公告外形高 3150/3250，选装顶置膨胀水箱 3250） |
| 轴距 / 前悬 / 后悬 | 5000 / 2330 / 3160 mm | 同上 |
| 整备质量 / 总质量 | 12650 / 17800 kg | 同上 |
| 电机峰值功率 | 90 kW | 公告页公开参数；部分资料写双轮边电机，本模拟按 90 kW 总额定 |
| 最高车速 | 69 km/h | 公告页公开参数 |
| 仿真整车质量 | 13950 kg | 12650 kg 整备 + 20 名乘客 × 65 kg（载客假设，推定） |
| 转弯半径 | 约 11.5 m | 由 5.0 m 轴距和约 24° 最大转向角推算（推定） |
| 制动减速包络 | 最大约 4.85 m/s²；轻踩 0.3–1 m/s² | 电回馈 + 气压制动的手感参数，推定 |
| 0–50 km/h | 约 12.9 s（仿真标定 12–15 s） | **可玩性标定，非公告值**：公告 90 kW 在 13.9 m/s 仅余约 6.4 kN，物理上要到约 25 s；为达到试玩要求的城巴起步水平，仿真使用独立驱动包线（152 kW / 起步 1.55 m/s²），制动与转向仍按大车手感 |
| 车门时间 | 开 0.85 s / 停 4 s / 关 1.05 s | 推定；仅用于本模拟，不是车辆实测 |

动力学不是按时间插值：自动和手动都使用同一套纵向力模型（电机功率/牵引上限、滚阻/风阻、制动死区与迟滞、转向角速度、侧倾/俯仰弹簧）。自动模式的目标速度来自站点制动曲线、路口/信号目标速度、路段限速和出站加速；手动模式由踏板/方向输入驱动。

公开来源：[工信部公告参数页](https://www.17vin.com/gonggao/72724/CK6100LGEV2.html)、[buses.cn 车型页](https://www.buses.cn/product/10244.html)、[深圳交通百科 CK6100LGEV2](https://sztrans.huijiwiki.com/wiki/CK6100LGEV2)。标「推定」的数值没有实测支撑，不能当作车辆实测。

## 路线与数据

运行时只读取 `public/packs/`，不访问高德/OSM/在线瓦片：

- `public/packs/lines.json`：三条线路的运行时注册表（默认 M288），每项指向自己的 manifest。
- `public/packs/m288-route.json`：原第一版冻结的高德→OSM 有向车道路径、31 站顺序与里程。v2 不改这个文件。
- `public/packs/m198-route.json`、`m584-route.json`：新增两线的有向车道路径、站点与补线连接段。
- `public/packs/lg-chunk-*.json`：M198/M584 共用的 383 块 500 m 分块（8,406,684 B）。
- `public/packs/m198-manifest.json`、`m584-manifest.json`：两线的 manifest（同一套 chunk，各自的 route/driving）。
- `public/packs/driving.json`：v2 新增的派生数据：OSM 地标、信号灯位置、限速区间与推定配时依据。
- `data/snapshots/amap/`：冻结高德去程原始/归一化快照。
- `data/snapshots/osm/m288-corridor.sqlite`：Geofabrik China 走廊库（M288，bbox 选择）。
- `data/snapshots/osm/longgang-corridor.sqlite`：M198+M584 共用的 700 m 缓冲走廊库（106,752 节点 / 11,831 way）。
- `data/snapshots/amap/m198-outbound.raw.json`、`m584-outbound.raw.json`：冻结高德快照，sha256 `f51748f45d95c953…` / `a1c49faa752451e0…`（与 `/root/projects/carrick-bus-routes/FREEZE.json` 一致）。

重建：

```bash
# M288（历史产物逐字节可复现）
node scripts/prepare-data.mjs --group m288 && node scripts/build-packs.mjs --group m288 && node scripts/build-driving.mjs --line m288
# M198/M584（共用走廊；需要本机 Geofabrik China PBF）
node scripts/prepare-data.mjs --group longgang && node scripts/build-packs.mjs --group longgang
for line in m198 m584; do node scripts/build-driving.mjs --line $line; done
node scripts/build-line-registry.mjs
```

路线吸附仍由有向 OSM 路网匹配生成；0.3.0 在坂雪岗大道补了一处高德线有、OSM 无的掉头连接段（13.7 m，`source=amap-inferred`），并把双向车道的公交车道修正到行驶方向右侧。站点顺序和 31 站不变。

## 线路审计（0.3.0）

完整机器可读结果：[data/route-audit.json](./data/route-audit.json)；复算：`node scripts/route-audit.mjs --overlay test-results/route-overlay.svg`。

| 指标 | 数值 | 说明 |
|---|---:|---|
| 高德官方里程 | 15,668 m | 高德线路页 distance 字段 |
| 0.2.0 吸附结果 | 15,913.2 m（+1.56%） | 试玩版实际 |
| 去掉补线连接段重匹配 | 15,910.7 m（+1.55%） | 受控对照；与 0.2.0 差 2.5 m，来自双向车道靠右修正 |
| 0.3.0 站点间里程 | 15,752.1 m（+0.54%） | 补线后 |
| 补线节省 | 158.6 m | 13.7 m 连接段替代绕环岛的 80 m 往返 |
| 高德原线 → 公交车道平均偏差 | 3.27 m | 车道中心在 OSM 路中心右侧 1.75–3.5 m，属设计值 |
| 95 分位 / 最大偏差 | 7.91 m / 18.65 m | 最大值在起点总站场内，不在普通路段 |
| 站点到路线中心（均值 / 最大） | 3.76 m / 18.65 m | 仅起点总站 >8 m；其余 ≤7.9 m；0 个站点落在建筑内 |

长度差的归因：补线连接段约 158.6 m；剩余约 84 m 是高德折线约每 48 m 一个点、路口按弦切角造成的表示差，不是车道偏移。高德距离字段本身比其折线长 54 m。按高德折线逐点检查，31 个点、562 m 落在最近 OSM 路面半宽之外（多为路口切角或 OSM 缺段）；因此行驶线落在 OSM 路面上，只有缺失的 13.7 m 掉头段用高德证据补路面。

车道宽度断面（OSM 标签优先，等级映射仅兜底）：

| 断面 | 里程 | OSM 标签 | 映射车道 / 宽 | 实际渲染宽 | 公交车道偏移 |
|---|---:|---|---:|---:|---:|
| 坂李大道 | 7,317.5 m | `lanes=3`, `oneway=yes` | 3 × 3.5 m | 10.5 m | 右侧 3.50 m |
| 坂雪岗大道 | 3,116.1 m | `lanes=3`, `oneway=yes` | 3 × 3.5 m | 10.5 m | 右侧 3.50 m |
| 翠幽路 | 15,072.5 m | `lanes=2`, `oneway=yes` | 2 × 3.5 m | 7.0 m | 右侧 1.75 m |
| 环观南路（兜底） | 12,265.2 m | 无 width/lanes | 3 × 3.5 m（等级回退） | 10.5 m | — |

全线实际驶过的 50 条 OSM way 中，0 条有 `width`、14 条有 `lanes`/`lanes:*`（按驶过长度占 24.6%）；其余用等级映射。K8 车宽 2.5 m，在 3.5 m 车道内两侧各余 0.5 m。俯视比例截图见交付证据（`test-results/` 为本地产物，不进仓库）。

## 路面分层与覆盖检查（0.3.1）

「谁在路面上面」不再靠 Y 方向加 offset，而是固定分层：

| 层 | 高度 / 深度策略 | 实现 |
|---|---|---|
| 天空 | 无深度，最先画 | `sky dome`，renderOrder -100 |
| 地面 | **不测深度、不写深度**，背景层 | `ground plane`，renderOrder -50；`GROUND_LAYER` |
| 路面 | 正常深度，贴地 0.004–0.0115 m | `road surface`，按道路等级递增 |
| 路面底衬 | 路口凸包，0.0034 m，深度偏移更远 | `junction base`；只补路口楔形缺口 |
| 标线 | 0.020 m，高于最高等级路面 8.5 mm | `MARK_Y`；负向偏移只作用于「标线 vs 路面」 |

地面是一整块约 38 km 见方的大四边形。0.3.0 让它以 10 cm 高差和路面做深度比较，软件光栅器把这块巨大三角形的深度插值算近了 0.5 m 以上，整片路面被草地盖住；标线靠 -4 的偏移逃过一劫。0.3.1 让地面根本不进入深度比较，所以任何相机角度、任何光栅器精度都不能再发生同类遮挡。

机器检查（CI 与发布契约共用）：

```bash
# 全线每 50 m 一点：路面网格存在 + 该点渲染是路面/标线，不是草地/天空；失败退出码 1
BUS_URL=http://127.0.0.1:5199/bus npm run audit:road --workspace @carrick/game-bus-sim -- --spacing 50 --out test-results/road-coverage.json

# 正交俯视比例图（1 m 网格 + 10 m 比例尺烧进图里）
BUS_URL=http://127.0.0.1:5199/bus npm run snapshot:top --workspace @carrick/game-bus-sim -- --distance 7317 --width 24 --quality high --out test-results/ratio-top-ortho.png
```

判定分两级：`failures`（无路面网格、渲染成草地/天空/未知）为失败，退出码 1；`occluded`（被站台、地标建筑、信号杆等压在路面上方）单独列出、不阻断，但会进入报告。检查使用真实跟车机位和带真实深度策略的 identity 渲染，所以能复现 0.3.0 的回归：0.3.0 全线 317 个采样点里 263 个失败、连续缺失 13,150 m；0.3.1 为 0 失败。

横向门禁（同一 50 m 网格）：`tests/route-alignment.test.ts` 要求每个采样点的车心落在匹配 carriageway 内、到路面边缘的余量 > 0.25 m，并且每个点都能匹配到路面。0.3.1 全线 316/316 通过，最紧一点余量 0.43 m；这一条锁住路线/吸附层，防止以后把车心推出已画出的路面。

## 地标、信号与限速依据

### 地标

只使用 OSM 有 `name`/`name:zh` 的真实建筑，固定 9 个 ID，名字原样复制，不虚构：

坂田站、贝尔路站、华为站、维也纳酒店、世纪华茂百货、江南时代广场、岗头站、翰宇创新产业大楼、竹村站。

没有 OSM `height`/`building:levels` 的地标按类型做体块高度推定；README 和 `driving.json` 的 `heightSource` 都标明推定。

### 红绿灯

OSM 提供 `highway=traffic_signals` 节点位置。走廊内 80 m 范围内的 81 个节点按车道里程聚类为 28 组；OSM **没有**配时数据，因此使用明确标注为「推定」的固定周期：

- 60 s：主路绿 28 s / 黄 3 s / 全红 2 s / 横路绿 25 s / 横路黄 2 s。
- 相位偏移按交叉口序号确定性分配，不是实测相位差。
- 自动模式在红灯/黄灯且可安全停车时停在停止线前；手动模式默认同样受约束，可关闭「遵守信号」。
- 越过停止线时仍为红/黄会记录 `signalViolations`，HUD 能看出来。

如果以后拿到真实配时，应替换 `driving.signalTiming` 和信号 offset，而不是改代码里的隐藏常量。

### 速度

- 有 OSM `maxspeed` 的路段用 OSM 值；没有时按既有 `highway` 等级回退。
- 车辆公开最高 69 km/h；自动模式运营巡航上限 52 km/h，并受路段限速约束；手动模式可到 69 km/h。
- 起步、进站、路口、信号、出站分别使用不同目标减速度，速度会变化而不是匀速。

## 画质与性能

画质四档：`low` / `medium` / `high` / `ultra`。极高档启用 PBR 材质、实时阴影、环境反射、更多建筑/树/灯/站台细节和更远雾距，面向 RTX 5070 / 1440p；低档是服务器 SwiftShader 兜底。实际 5070 帧率由舰长本机测试，本仓库不冒充。

性能报告只写实测，见 [PERFORMANCE.md](./PERFORMANCE.md)。服务器没有 GPU，软件渲染数字单独列为地板值，不能与 5070 数字合并。

## 录屏

- 跟车录屏：`test-results/bus-v2-follow.mp4`（本地生成，未提交二进制）
- 录制命令：`node scripts/record-follow.mjs`（先启动 5188 预览）
- 过弯录屏：`BUS_QUALITY=high BUS_START_M=6080 BUS_CORNER_OUT=test-results/bus-031-corner-high.mp4 node scripts/record-corner.mjs`；`BUS_QUALITY=ultra` 为极高画质同机位版本。

## 边界

- 只做 M288 去程，回程不在本版。
- 不做乘客 AI；只做车门动画、联锁和停站流程。
- 信号配时为推定；没有真实配时数据。
- 没有 GTX/RTX 实机性能数据，没有真实设备 FPS 声明。
- v0.3.1 通过常规发布链路发布；线上入口与游戏清单以 `games.carrick7.com` 为准。
