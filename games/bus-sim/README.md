# Carrick Bus Sim · 深圳公交（0.8.7）

## 0.8.7：建筑立面 v2（`?facade=1`，窗格四变体 + 高层按距离降密）

**范围**：只换程序化立面贴图，不新增几何、不新增 draw call；`?facade=1` opt-in，默认路径不变。

- building-a/b/c 分别对应老旧住宅 / 塔楼 / 沿街商铺；近景每类 2×2 四变体图集（换色 + 换窗格密度，按建筑 id 哈希取格），解决平铺重复感。
- 高层/远档：base（worker）建筑批改用稀疏 LOD（设计放大 1.7×、窗格更少），远看不再成网格噪点；近景 detail 层仍用高密变体。
- 数字：三组同机位 v1→v2 可见像素变化 **15.99% / 31.17% / 17.24%**；draw calls 106 → 106、175 → 175、107 → 107，三角面不变。
- 证据：`/root/evidence/bus-quality-evidence/facade-w101/`（v1/v2 十机位、`pairs-v2/` 三组、建筑特写）。
- 厂房（factory）目前只在 2D 样张 `facade-sample.html`；四类都保留在 `facades.ts`。

## 0.8.6：基础声音（引擎 / 车门 / 到站 / UI，全合成零资产）

**范围**：只加声音层与设置项，不动场景、物理、界面布局。

- 引擎：锯齿波 + 低通，频率/音量随车速（怠速低频、加速升调、滑行降调）。
- 车门：噪声带通包络；到站：两声短提示音；UI：极短点击点。
- **不在加载时自动播放**：AudioContext 只在第一次用户交互（点击/按键）时创建/恢复。
- 设置：总音量 / 静音 / 引擎 / 车门 / 到站提示 / 界面，六项全部 localStorage 持久化；静音时 master gain 精确为 0。
- 零外部音频资产、零新增网络请求。
- 测试：`w101-audio.spec.ts`（手势前无 AudioContext、记录 >0 节点、静音=0、设置持久化、行驶中引擎增益 >0、0 pageerror）。

## 0.8.5：W99 第二批（去卡片 + 行驶画面操作栏/小地图 + 暂停/设置/说明）

**范围**：按六张稿 + 胶囊展开态落地；先做操作栏/小地图并报中间状态，再补其余页面。

- **行驶画面**：右下玻璃操作栏（自动/手动、前门、中门、转向灯；可收起）；右上线路示意小地图（站点按里程、当前车位、已行/剩余；可收起）；转向 Q/E 左/右/同键回正、左右互斥，操作栏「关→左→右」循环，HUD 左/右箭头常亮不闪；行驶中可切自动/手动（修复只能发车前选的缺陷），切换给一次轻提示。
- **车门**：前门/中门独立开关（`operateDoor`）；O/P 仍一键两扇；K8 没有后门，面板/说明写「中门」；联锁不变。
- **去卡片**：开始、暂停、设置、说明不再有白卡壳；开始左侧线路列表/右侧车型直接压纸面；暂停为右侧纸面菜单 + 左侧 32% 场景压暗（04 稿）；设置 2×2、自绘开关/分段/质量段；说明三列键位 + 新控件段。
- **顶栏**：驾驶时 Shell 三个白色胶囊隐藏（`body.bus-sim-driving`），退出驾驶（暂停/开始/设置/说明）恢复。
- **加载页**：补一行线路号 `M288 去程 · 首站 → 末站`。
- **证据**：`/root/bus-084-evidence/`（start/drive/pause/settings/help 1280/390）；设计稿同步 03/06/08 的「中门」与 07 规范。

**门禁**：整 cell；`theme-light.test.ts` 暗底只允许两块玻璃 + 暂停场景压暗；交互用例覆盖「行驶中切手动→开前门→Q 转向→Esc 暂停→设置→返回开始界面换线→发车」；H 全隐后提示仍在；0 pageerror；draw call 不超预算。

> 版本说明：并行线 #73 已先占用 0.8.4 发「Bus 手感四项」，按「撞号顺延」规则，本单改发 **0.8.5**；本版同时包含 0.8.4 手感。

## 0.8.4：Bus 手感四项（两段加速 / 刹车点头 / 侧倾颠簸 / 尾灯常亮）

**范围**：只改动力学、车身姿态、尾灯配色与 `?bench=1` 测量入口；门/联锁/站台逻辑、HUD 三样、draw call 预算、线路/站序/行车数据不动。0.8.3 亮色第一批已先发布（catalog 188），本版在其之上，未改界面结构。

- **两段加速**：起步牵引上限 1.8 → **1.56 m/s²**，驱动包线 185 → **208 kW**。0→40 km/h **8.08 s**、40→60 km/h **6.20 s**，两段平均加速度比 **1.53**（判据 8–10 s / 6–8 s / ≥1.4）。
- **刹车点头**：点头增益 0.0055 → **0.0044 rad/(m/s²)**，回正响应 6 → **12/s**，最大点头限 2.0°。4.85 m/s² 急刹峰值 **1.26°**（判据 1.0–2.0°）；松电门缓速器缓刹 **0.30°**（<0.5°）；停稳后 0.4 s **0.03°**（判据 <0.05°）。站内开门等待时车身继续回正，不再冻结在点头姿态。
- **侧倾 / 颠簸**：侧倾增益 **0.022 rad/(m/s²)**、最大 3.0°；60 km/h、R=200 m 目标 **1.75°**（判据 ≤2.0°），同横向载荷圆环实测 **1.68°**，50 Hz 帧间最大侧倾变化 **0.002°**（判据 <5°）。起伏加入按里程可复现的非周期路面噪声（±6 mm），10 s 实测峰值 **16.3 mm**（判据 ≤30 mm）。
- **尾灯**：日间尾灯常亮暗红（相对亮度 64.4），踩刹车升到亮红（105.2，原始亮度增益 **43%**）；1280 截图逐灯裁剪实测像素亮度增益 **152%**（判据 ≥30%），`?bench=1` 的 `feelLive.tailLamp` 与 `feel.tailLamp` 均给出状态和亮度。
- **`?bench=1`**：保留原性能 JSON，新增「速度–时间曲线」、四项判据数字与实时姿态/尾灯读数；`feel` 探针在 6 s 性能采样结束后才跑（离线约 75 ms），不进入 p95 帧间隔统计。
- **证据**：`/root/bus-084-evidence/`（1280：`01-accel-curve`、`02-brake-pitch`、`03-roll`、`04-tail-day`、`05-tail-brake`）；机器门禁 `feel-084.test.ts` + `feel-084.spec.ts`（后者逐灯裁剪量像素亮度）。
- **生产（2026-12-05，catalog 190）**：bus **0.8.4**，revision `a5d9325e429b1115ba80f76a055ca5286d8a513a`，target generation **60**、sequence **1796457241000**；descriptor **804** 文件，entry SHA-256 `bb5af477313730a072aa98d63760c0a578d12d2583bfc5a01cdb1b5e315150d7` 与清单一致。生产 `?bench=1` 报出同样的 0.8.4 四判据数字；实时读条日间→刹车切换正常，0 pageerror；无参数默认路径 0 bench/feel 请求、0 GLB、0 错误。截图 `/root/bus-084-evidence/prod-01-bench-1280.png`、`prod-04-default-1280.png`。

## 0.8.3：亮色主题第一批（全页亮色 + 加载页人话）

**范围**：W97 第①批。只做亮色统一与加载页文案；六张稿的落地（去卡片、操作栏、小地图、暂停/设置/说明）是第②批，等线上亮色效果审过再动。

**版本说明**：并行线 #70 已占用 0.8.2（K8 GLB 车壳从默认撤下、恢复程序化车，已合入 main）；本单顺延发 **0.8.3**。车壳默认沿用 0.8.2，本批只改亮色/加载/胶囊投影，不动线路、站序、行车数据、HUD 逻辑与画质档位。

- **全页单一亮色主题**（`6cb63b1`）：`style.css` 删除 0.3–0.5 的深青底板/顶栏/页脚/按钮/加载遮罩/手动面板/错误条/场景路名，`--page #f4f6f5`、`--ink #111315`、`--teal #0f766e`；`theme-light.test.ts` 锁住旧深色 token 不再出现。canvas 兜底帧也改纸底墨字，不再闪一下深青。
- **加载页人话**：`scene.ts` 加载卡改为「正在加载沿途街区… / 线路与街景正在就位」；`main.ts` 的 progress 与 `game.ts` 的 canvas 兜底同步；「500 m 分块 · 车底优先」从界面消失，只留在工程日志/源码注释。
- **深色半透明限制**：本轮代码没有任何深色半透明底。规范（`/root/bus-ui-evidence/v3-global/07-spec.png`）写死：只允许右下操作栏、右上小地图两处玻璃浮层，墨底 ≤72%、文字白 92%；其余一律亮色。HUD 文字只保留 1px 墨色硬描边（天空可读性例外），不再叠软阴影。
- **胶囊**：0.8.0 的 204×44 四图标结构不变；去掉之前的投影，改 1px 发丝线白底，符合 v3「无投影」语言。展开态设计稿见 `v3-global/08-capsule.png`。
- **规范同步**（W97 五项拍板）：车速 `.speed-value` 40px 等宽为唯一显示例外，其余 12/14/20/28；小地图用线路示意 216×152；转向灯 Q/E 左/右、同键回正、左右互斥，操作栏按钮左→右→关循环，HUD 左/右箭头常亮不闪；加载页人话；去卡片（第②批代码落地）。
- **证据**：`/root/bus-ui-evidence/v3-global/`（六张 1280 稿 + `08-capsule.png` 展开态 + `07-spec.png` 规范，01/03/06/07 已按拍板同步）；`code-theme/` 亮色实拍；本版 1280/390 截图见发版记录。
- **门禁**：`theme-light.test.ts` 7 条（旧深色 token / 亮色卡 / 加载人话 / 无深色半透明底 / 胶囊无投影 / 页面与 teal）；typecheck 2,048；build；full cell；1280/390 亮色截图；生产烟测。

## 0.8.2：K8 GLB 车壳从默认撤下，恢复 Three.js 程序化车

**范围**：只改车壳默认值与相关门禁。0.8.1 的界面第二批、线路、站序、行车数据、HUD、画质档位都不动。

- **默认**：不带 `shell` 参数时低/中/高/极高一律程序化车（回到 0.7.3 行为），高画质默认 **0 次 GLB 请求**。0.7.4 的「高/极高默认挂壳」撤销。
- **opt-in**：`?shell=glb`（兼容 `on` / `1`）仍可手动看 Blender 壳，且照旧只 high/ultra 挂载、low/medium 不请求；`?shell=off`（兼容 `0` / `procedural`）与默认等价。
- **无参默认**：URL 契约单测改为「缺省/未知 = 程序化，仅显式 glb/on/1 请求壳」。
- **门禁（本地 0.8.2 构建，127.0.0.1 preview，SwiftShader）**：
  - typecheck 2,048；bus-sim 单测 **367**（61 文件）；release contracts **232**；workspace contract **8**。
  - `shell-option.test.ts` 4 例锁新 URL 契约；`shell-glb.spec.ts` **4/4**（默认四档程序化零请求 / `?shell=glb` 高挂载与门禁 / 冷启动不等待 opt-in GLB / 404 回退）。
  - `draw-budget.spec.ts` 通过：默认 high 程序化 35 单元、cam-01 **98 ≤140**、最差 overview（m198-inbound 1500 m）**153 ≤200**；显式 `?shell=glb` high 仍为 35+6 = 41 单元。
  - **10 机位同角度**：默认路径 vs 同构建 `?shell=off`（非 GLB 基线）**10/10 逐字节相同**，draw call 每格一致（98/111/129/106/183/172/175/153/121/107），0 pageerror；`/root/bus-082-evidence/cam-{default,off}` 与 `diff-cam-default.json`。
- **回退边界**：GLB 加载失败仍重建验收口径的程序化车（前门 4.15 / 中门 −0.70），不挡遮罩；外壳代码和 `public/shell/k8-shell.glb` 保留，没有删除资产。
- **生产（2026-12-05，catalog 187）**：bus **0.8.2**，revision `7f5d5e8e06aad040c218c73ea8d1617732c00833`，entry generation **58**、sequence **1796449918000**；descriptor **802** 文件，entry SHA-256 `f2941abab4d6b02599091f71efbc5b5ddbc3c0f801d8afb57e8cc860ba4553ba` 与清单一致。**正常打开（无 URL query）**：游戏库 → 深圳公交 → 发车，高画质 follow 一张（`/root/bus-082-evidence/prod/follow-high.png`）；GLB **0 次请求**、0 pageerror、0 console error。

## 0.8.1：沉浸式界面第二批（暂停菜单 + 设置 + 持久化 + H 全隐）

**范围**：第一批的开始界面 / 三样 HUD / 胶囊不变，本批只补第二屏与状态。

- **暂停菜单四项**：继续 / 设置 / 返回开始界面 / 退出。退出经壳层 `#gamePickerBtn` 回到游戏库；独立预览页回开始界面。中途仍不能切线路。
- **设置四组**：
  - 画面：画质四档（复用现有 quality 重建）、下一站/速度/剩余三项各自开关、帧率显示。
  - 声音：明确写「声音功能尚未上线；本版不提供空控件」，不放假滑杆。
  - 操作：键位表（W/S/A/D、O/P、空格、Esc、Tab、H、1/2/3、R）、视角灵敏度 0.4–2.5、拖拽环视开关。
  - 游戏：默认自动/手动、到站提示、线路引导线。
- **持久化**：一个 JSON 对象 `carrick:bus-sim:preferences:v1`（`src/preferences.ts`）；读取逐字段校验，坏 JSON / 越界 / 旧值全部回默认；画质同时写 scene 原有的 `ds-bus-quality*`，旧设置迁移不丢。
- **H 全隐**：H 只隐藏 `.im-hud` 三样与 FPS；到站、联锁、暂停、H 切换提示都在 `.im-toast`（`.im-hud` 外），HUD 关了照样出现。
- **联锁提示**：门未关时按空格/W 会提示「车门未关，不能起步（联锁）」，不静默吞输入。
- **操作说明页**：补 H、胶囊、暂停四项、设置分组；只列已上线功能，O/P 手动门保留。
- **门禁**：`preferences.test.ts` 4 例（默认/round-trip/坏值/坏 JSON+私有模式）；`w91-immersive.spec.ts` 2 例（设置四组 + 持久化 reload + H 后到站/暂停提示仍出现 + 暂停四项；退出打开壳层游戏库）；typecheck 2,048；bus-sim 单测与既有 cell 全过；1280/390 截图 `settings-1280.png`、`hud-hidden-with-arrival-1280.png`。

## 0.8.0：沉浸式界面第一批（开始界面 + 常驻 HUD + 呼出胶囊）

**范围**：界面层第一批，按大肥鱼审过的三张稿实现。驾驶 HUD 从「白色卡片 + 底部控制条」改为常驻三样 + 呼出胶囊；线路只在开始界面选择。第二批（暂停菜单 / 设置 / 持久化 / H 全隐）随后单独交付。

**A. 开始界面**
- 进入游戏先到开始界面：左侧 6 行线路（M288/M198/M584 各双向），选中行展开站数、里程和前 5 站；中间 16:9 无雨棚跟车预览（`public/ui/start-preview.png`）；右侧车型卡、墨色「发车」、设置/操作说明；页脚保留 OSM / 高德 / Copernicus 全文。
- 选择线路后「发车」先淡出 300 ms 再进入驾驶；换线路只能通过「暂停 → 返回开始界面」，中途不能切线路。
- 390 单列可滚动；1280 一屏三栏。

**B. 常驻 HUD**
- 严格三样：左上「下一站 + 距离」14/20 px；左下「车速」40 px 等宽 + `km/h`；其下「剩余 N 站 · X km」12 px。无卡片、无边框、无整块底；角落 10% 黑径向薄底 + 1 px 四向文字阴影；贴边；中央 60% 无控件；不自动淡出。
- 隐藏的旧诊断层保留 `[data-bus="next"]` / `speed` / `road` / `slope` / `door` / `signal` 等选择器，供既有审计读取；不再显示在驾驶 HUD 上。
- `remainingStops` / `remainingMeters` 由 `BusSnapshot` 直接给出，单测和 HUD 同源。

**C. 呼出胶囊**
- 鼠标移到屏幕下缘 80 px 或按 Tab 呼出；204×44、底部居中、白 96%、四枚 20 px 线性图标（暂停 / 视角 / HUD 开关 / 设置）；3 秒无操作或再按 Tab 收起。
- 视角图标循环 跟车→街旁→总览；HUD 图标暂只切换三样 HUD（H 键与设置里的三项开关在第二批）；设置图标从暂停菜单打开现有设置页。

**D. 门禁**
- `ui-048` A2 重写为 1280/390 开始界面 + 三样 HUD + 胶囊（204×44、4 图标、居中、中央 60% 外）。
- `w89-390-lines` 重写为开始界面 6 行窄屏布局（1280 一屏、390 可滚动、无横向溢出）。
- 既有玩法审计保留：指引线/路面覆盖、标签、灯光、门侧、刹车探针、终端结构、手动门；旧 UI 选择器改到隐藏诊断层或审计 API。
- 0.8.0 的暂停菜单/设置仍是 0.7.x 版本（继续 / 返回开始界面 / 设置），第二批替换。

## 0.7.4：K8 GLB 外壳改为高/极高默认，`?shell=off` 回退

**范围**：只改外壳默认值与加载/回退；线路、站序、行车数据、HUD、画质档位不变。

- 默认：不带 `shell` 参数时，高/极高画质直接挂 Blender K8 外壳（`k8-shell.glb`，25,974 三角面）；低/中画质继续程序化车，且不请求 GLB。
- 回退：`?shell=off`（兼容 `0` / `procedural`）强制程序化车；`?shell=glb` 保留为显式 QA 开关，结果与默认一致。
- 加载：GLB 只在进入线路、`BusScene` 建立后请求，且不阻塞首帧/遮罩；冷启动时 GLB 挂起不影响 reveal 与行驶。GLB 失败会自动重建**验收口径的程序化车**（前门 4.15 / 中门 -0.70，不是外壳门位的临时车），0 pageerror、遮罩不卡。
- 单测：`shell-option.test.ts` 4 例锁 URL 契约（默认 on / off 别名 / glb / 未知值）；本版与 0.7.3 手动开关门同源，O/P 车门逻辑不改外壳默认画面。
- 浏览器 `shell-glb.spec.ts` 4 例：默认路径挂载与门禁、`?shell=off` 零请求、冷启动不等待 GLB、404 回退。
- 门禁照旧：高画质 cam-01 ≤140、最差 overview ≤200；10 机位同角度差分；`ui-048` A2 涂装；轮子逐实例矩阵；门 hinge ±72°；0 pageerror。
- **证据（本地 0.7.4 构建，127.0.0.1 preview，SwiftShader）**：`shell-glb.spec` 4/4（默认挂载 / `?shell=off` 零请求 / 冷启动 GLB 挂起仍 reveal + 行驶 / 404 回退）；`draw-budget`、`ui-048`、`model-views` 与 0.7.3 `w90-manual-doors` 全过；bus-sim 单测 **363**（60 文件）；typecheck 2,048。
- **门禁数字**：高画质 cam-01 **104 ≤140**、最差 overview（m198-inbound 1500 m）**159 ≤200**；10 机位同角度 0.7.2→0.7.4：9 格 0.78–4.38%、cam-02 0.0008%、cam-08 0 px（车太小/遮挡），draw call 每格 **+6**（车壳），0 pageerror。`?shell=off` 对 0.7.2 默认路径 **10/10 逐字节相同**（draw call 也相同），回退不引入视觉变化。证据 `/root/bus-073-evidence/cam-{before,after-final,off-final}` 与 `diff-cam-*.json`。
- **GLB 加载**：默认高画质本地 **1 次请求**；软件渲染下 `loadMs` 8.3 s（与高画质渲染竞争，不作为 GPU 目标）；生产 GPU 请求次数与耗时见 0.7.4 发版记录。
- **生产（2026-12-05，catalog 184）**：bus **0.7.4**，revision `1e95c3f5e83816602a03816f66550e53c24e3039`，entry generation **55**、sequence 1796434118000；descriptor 801 文件，entry SHA-256 `ebb48a55750fcc80aba4c01ce8f778552f52a243479b94f5952b020f6473bea8`、GLB SHA-256 `697706ac2af556bfa02e07b495648dc8fc44bfb26038064f991fb8431bc7d0d3` 与清单一致。**正常打开（无 URL query）**：游戏库 → 深圳公交 → 发车，高画质 follow / street 各一张（`/root/bus-073-evidence/prod/{follow,street}.png`）；GLB **1 次请求、HTTP 200、12.4 ms**（实体 673,512 B / transfer 673,812 B）；0 pageerror、0 console error。
- **生产回退与低档**：`?shell=off` 深链（高画质）**0 次 GLB 请求**、程序化车；无 GPU 的软件默认低画质正常打开也 **0 次 GLB 请求**（低/中档不下载车壳）。

## 0.7.3：手动开关门（O 开 / P 关）

**范围**：只动车门操作与操作说明/键位表；线路、站序、行车数据、HUD 版面不变。舰长原话：「支持手动开关门。不应该只支持自动的。」

- **O 开门 / P 关门**：shell 游戏与本地 `/bus` 预览两条输入路径都接；焦点落在按钮上也能用（和 W/S/A/D 一样），输入框/下拉框内不抢键。
- **手动模式不自动开门**：到站停稳后门保持关闭，必须按 O；开门后必须按 P 关门才能起步。自动模式仍按原流程到站自动开、停留后自动关，但 **P 可在停留阶段提前关门**。
- **联锁不变**：只有停稳（`doorStation` 已置、速度 0、settle 结束）且在站台范围内才可开；门未关（`doorStation` 非空或任一门叶 >0）时 `updateDoors` 把速度钉在 0 并提前返回，不能起步；关门动画归零后 `doorStation=null`、联锁解除。
- **操作说明页**：新增「车门 O 开门 · P 关门（停稳且在站台范围内才可开；自动模式可提前关）」，到站一行改为「自动模式到站自动开关门；手动模式需手动开/关；车门未关不能起步（联锁）」；`game.json` 键位表同步加 O/P，外壳操作指南直接读到。
- **门禁** `doors-manual.test.ts` 4 例：① 手动模式到站不自动开、停稳后 O 可开、P 关后联锁解除并能起步；② 行驶中 O 被拒（`not-at-stop`）且两门叶仍 0；③ settle 阶段 O 被拒（`moving`）、停稳后放行；④ 自动模式仍自动开、P 提前关并解除联锁。`operateDoors()` 返回 `{ ok, reason }`，拒绝原因可单测。

## 0.7.2：390 线路页两行网格 + 场站 200 m 内 service 段补路缘/铺装

**范围**：只动 390 线路页排版与场站周边 service 路面补全；线路、站序、行车数据、HUD、画质档位不变。

**A. 390 线路页（下一版「390 窄屏完善」）**
- 原行内四段（线号 / 方向 / 起→终 / 站数里程）在 390 把起终挤成一列；窄屏改为两行网格：第一行线号 · 方向 · 右侧站数里程，第二行起终整行铺开。发丝线分隔、选中行 2 px teal 竖线不变。
- 390 内容宽从 `100% - 64px` 改为 `100% - 32px`，给起终多 32 px；1280 仍是单行四段。
- 门禁 `w89-390-lines.spec.ts`：390 下 6 行都无横向溢出、起终左缘与线号左缘对齐（±1.5 px）、站数里程在首行靠右、字号 20/14/12；1280 回归起终仍在线号右侧同排、行高 <80 px。
- 截图 `bus-072-evidence/lines-390.png`、`lines-1280.png`。

**B. 场站 200 m 内 service 段**
- 0.7.0 车侧黑面的根因：OSM `highway=service`（way 1062096247，宽 6 m、2 车道、laneWidth 3）不在 `SIDEWALK_HIGHWAYS`，不铺人行道、不画标线，和草地直接相接。本版按大肥鱼口径「场站 200 m 内的 service 段补路缘 + 铺装，按 6 m 路宽给边线」：
  - 只选**距离场站 anchor ≤200 m、宽度 ≥4.5 m** 的 service run；3 m 停车位通道不动；
  - 每侧路缘：内缘 = 半宽 + 0.02、外缘 = 半宽 + 0.17（6 m 路 = 3.02–3.17 m）；
  - 铺装：1.25 m 宽（3.17–4.42 m），比普通人行道窄，避免读成一条街；
  - 边线：两条连续白线，位置 = 半宽 − 0.32（6 m 路 = 2.68 m），线宽 0.12 m；不画中心线/车道虚线。
- 三批几何命名为 `terminal service sidewalks` / `terminal service kerbs` / `terminal service edge lines`；Worker 路径与主线程内联路径共用 `buildChunkGeometryInto`，两条路都带同一 zone；`absorbBaseChunk` 不再把这三批折进共享铺装批，否则浏览器审计读不到名字。
- 门禁：
  - 单测 `terminal-service.test.ts` 3 例：200 m 内只选 service（含 6 m run）、200 m 外/空 zone 为 0；用真实 chunk `lg-chunk--5--20.json` + M198 回程 anchor 断言路缘 2.95–3.25 / 铺装 3.1–4.5 / 边线 2.55–2.82 m。
  - 浏览器 `w89-terminal-service.spec.ts`：M198 回程高画质下三批都存在且三角形 >0，zone.radiusM=200；切回 M288 后 `enabled=false`；0 pageerror。
- 证据：`/root/bus-072-evidence/terminal-service-follow-1280.png`（场站入口）、`terminal-service-audit.png`（service 段俯视：路缘 / 铺装 / 两条边线）、`terminal-service.json`。

## 0.7.1：K8 GLB 外壳接入（`?shell=glb`，仅 high/ultra）

**范围**：把 v9 K8 外壳接进游戏；不带参数或低/中档完全走原来的程序化车。

- `?shell=glb` opt-in；只有 high/ultra 挂 GLB，low/medium 继续程序化（回退不坏）。
- 四节点 `body_shell` / `glass` / `dark_parts` / `door_leaves`：door_leaves 按三角形 z 拆成四片、重挂到壳上的门铰链（前门中心 1.60、中门 -0.75、±72° 内摆）；轮子/灯/内饰/线路贴花保留，M198 livery 换壳后不变。
- 审计读 `body_shell` 包围盒：10.49×2.50×3.20，含镜 3.06 单独报。
- 门禁：高画质 cam-01 **104 ≤140**、最差 overview **157 ≤200**；10 机位同角度 before/after（可见变化 0.78–4.38%，两格 overview 0% 为遮挡/车太小，draw call +6 已随证据写明）；默认路径 ui-048 A2 + draw-budget + model-views 9/9；轮子逐实例矩阵与门 hinge ±72° 过。
- GLB：`public/shell/k8-shell.glb`，673,512 B，sha256 `697706ac2af556bfa02e07b495648dc8fc44bfb26038064f991fb8431bc7d0d3`；导出脚本、渲染脚本、SHA 清单在 `scripts/k8-shell/`。

## 0.7.0：界面分页（线路选择 / 设置 / 操作说明 / 行驶 HUD）+ 版权行移出卡片

**范围**：只动界面层与文案。行驶画面拆成 4 个页面 + 1 个暂停浮层，白底浅色；场景、物理、线路/站序/坡度/行车数据、画质档位与 dock 选择器都不动。

**A. 四个页面 + 暂停浮层**
- **线路选择**：6 行 = 3 条线 × 去程/回程（线号 / 方向 / 起→终 / 站数 / 里程，真实数据）；当前行 2 px teal 左竖线 + 线号墨色；M198 两行标「混编 · 5 车型：K8 / 中通 H11E / 创维 6856·6108 / C8B / 海格 V11E」——这版只展示，不随机取车；主按钮「开始行驶」墨色；页脚保留 OSM / 高德 / Copernicus 全文。
- **设置**：从暂停浮层或线路页进入；画质四档用玩家语言说明，当前项一处 teal 圆点；「返回」回来源页。dock 的画质选择器保留（A2 门禁 `hasQuality` 不变）。
- **操作说明**：只列已上线功能（驾驶 / 视角 / 暂停 / 到站 / 画面），不写未做的外壳、声音。
- **暂停浮层**：Esc 或主按钮暂停时出现；「继续」为唯一 teal 主按钮，线路选择 / 设置为文字链接。
- **行驶 HUD 收三样**：下一站 + 距离、车速（等宽）、控件底栏；信号 / 车门 / 当前路名 / 坡度并成「情境一行」按需出现；提示行、手动键位、场景标注明保持。
- 视觉：白底浅色、字级 28/20/14/12、每屏一处 teal、圆角 12、动效 120–180 ms。

**B. 版权行移出卡片（大肥鱼 2026-12-05 三处验收之一）**
- 「下一站」卡内不再放版权 / 高程小字；1280 行驶画面只在右下角留一行 11 px 角标（OSM / ODbL / 高德），390 行驶画面不放（底部两行控件 + 车身占满，放哪都压车）；版权与 DEM 溯源全文固定在线路选择页页脚。
- 同时修掉 0.7.0 浅色页面上从 0.4.x 暗底继承来的按钮 hover（设置行 hover 变深底、墨字不可见）与暂停浮层两个文字链接的默认暗底按钮样式。
- **shell 模式布局**：旧的 `.bus-game-ui .hud { top: 68px }` 会把整个 HUD 容器（含线路/设置/说明/暂停全屏页）一起下移 62–68 px；现在只把 390 下的「下一站」卡片下移到外壳三颗按钮下方（`.bus-game-ui .hud-plate { top: 62px }`），全屏页面从 0 开始。
- **390 页**：列表行是 `<button>`，会继承 0.4.x 的 `white-space: nowrap`；补 `.line-row` / `.settings-row` 换行后设置页四档说明在 390 可读。线路选择页在 390 的三列仍偏挤，列入下一版「390 窄屏完善」，不在本版重排。

**C. 站台雨棚 / 车侧黑面结论（同批核查，未改几何）**
- **雨棚**：坂田旭景佳园总站按「总站」规格——平台 12.4 × 2.8 m、棚 10.168 × 3.05 × 0.12 m、棚底 2.86 m、棚顶 2.98 m；K8 半宽 1.25 m，发车位置 = stop anchor（车道中心，实测坐标与 anchor 一致），棚内缘距车道中心 1.595 m → 与车身侧面净距 **0.345 m**；棚内缘比站台路缘多悬挑 **0.075 m**；棚顶比车顶（3.20 m）低 **0.22 m**。**无三维相交**：不是几何太大，也不是停靠点偏离；截图里的「贴住」是 0.345 m 净距 + 6 m 跟车机位造成的透视贴合。下版若要更宽的观感，应收棚内缘或抬高棚顶，不动车/站位置。
- **车右侧大黑面**：是 OSM `highway=service`（way **1062096247**，宽 6 m、2 车道、laneWidth 3）的场内道路 + 汇入处 junction 沥青，不是站台铺装缺件（站台面 / 铺装 / 铺装路缘 / 顶棚部件齐全），也不是路口路面没接上。渲染器对 service 档不铺人行道、不画标线（`SIDEWALK_HIGHWAYS` 不含 service；`buildMarkings` 同表），所以它和草地直接相接、无路缘无标线，读起来像「没铺完」。下版若要改，是给场站/站台周边 service 段补路缘 + 铺装，属场景改动。

**D. 门禁口径**
- `ui-048`：`noOverlap` 阻断选择器仍为 `.hud-plate, .controls`（覆盖不减）；A2 的 attribution 断言从「必须在 HUD 卡内」改为「卡内不许有 + 1280 角落一行可见 + 390 隐藏 + 线路页页脚有全文」。
- `ui-048` A1：恢复后「时钟前进 > 0.5 s」的等待从固定 1.5 s 墙钟改为按仿真时钟等（上限 8 s），**断言值不变**。原因：本机 SwiftShader + 宿主负载下固定墙钟会偶发只走 0.45 s / 0.35 s，两次复现后单跑 42.5 s 全过。
- `slope-059`：DEM 溯源说明从行驶 HUD 移到线路页页脚，`hud.note` 改读 `.line-foot`；坡度值的 title / aria 溯源断言不变。
- `game.spec` 灯检采样：宿主负载高时单次 `page.evaluate` 可能 >100 ms，固定 2 s 只采到 7 个点（断言要求 >10）；采样器改为「够 12 个点才停，最长再等 8 s」，断言值不变。
- **旧 HUD 选择器随分页更新**（整格复跑抓到 6 条红，全部是选择器/口径，不是场景回归）：`game.spec` `.hud-route` → `.plate-route`；`labels-0425` / `road-labels-059` 的遮挡阻断列表 `.hud-bar, .hud-next-card` → `.hud-plate`；`labels-0425` 复位键测试去掉「顶栏留 165 px」代理断言，改判卡片顶 ≥60 px + `elementFromPoint` 命中复位键本身；`quality-road-0426` 无名路测试从「390 隐藏」改为「390 显示完整『无名路段』且不截断」（新 HUD 情境一行就是这么呈现的）；`road-names-059` 的「路名在状态栏内」改判 `.hud-plate` 包含。断言值/覆盖没有减少，只换到新 DOM。
- 既有不变量不退：dock 画质选择器、`[data-bus="current"]`、`[data-bus="reset"]`、`[data-bus="line"]` 线路切换、「已暂停」提示行。

**E. 证据**
- 截图 `/root/bus-ui-evidence/v3/`：`01-line-select.png`、`02-settings.png`、`03-entry.png`、`04-driving.png`（1280×720）、`05-drive-390.png`（390×844）；shell 生产形态另附 `06-shell-1280.png`、`07-shell-390.png`、`08-shell-390-settings.png`、`09-shell-390-lines.png`。
- 本机：typecheck 通过；`vitest run games/bus-sim` 352/352（57 个文件）；browser 整格 67 passed / 2 skipped / 1 failed——失败是灯检采样 7<10 的宿主负载 flake，采样器改完后 `game.spec` 复跑 **11/11**、灯检单跑 18.4 s 过；`ui-048` 7/7、`slope-059` 2/2 均在整格内通过。CI 为准。


## 0.6.4：基础块空间分块 + 信号结构合并 + 车体按材质类合并

**范围**：把最差的 overview 机位压到 ≤80。基础块按 2 km 空间块 × 路面类别批处理（draw call 与三角形一起看）；信号 6 个结构件合并成 1 个 mesh；车体 shell/内饰按材质类合并、轮子并成 1 个 InstancedMesh。

**A. 基础块空间分块**
- 低/中档（Lambert）：沥青/路口底/人行道/路缘/标线按 **2 km 空间块（4×4 个 500 m chunk）× 路面类别**（road / paint / sidewalk）合并，每块 3 个批 mesh；chunk 到达/离开时重建该块，顶点色保颜色，不丢几何。
- **取舍记录（高/特高档）**：沥青带程序化噪声贴图（需要 UV），分块合并会丢 UV/纹理，所以高/特高档**保持原有全局材质批、不做空间合并**——这是「用 draw call 换纹理保真」的明确取舍：low 走空间分块（cam-01 41），high 仍是全局批（cam-01 98、最差 overview 183）。
- 三角形：cam-01 49,759 → **40,183**（分块后跟车视锥只画邻近块）；10 机位 overview 104,184 **不升**。
- 每块的批 mesh 仍带 `coverageCategory`，覆盖率审计的 identity 渲染与射线按类别识别路面/标线/人行道，判据不变。

**B. 信号结构合并**
- 6 个结构 InstancedMesh（杆/脚/臂/背板/灯箱/遮光板）合成 1 个静态 mesh（逐顶点烘色）；3 个灯色仍各一个 InstancedMesh（逐灯状态），加 1 个标线 mesh → 信号 **10 → 5**。
- 灯色状态、相位逻辑与审计读数不变（`signals` 审计里 instancedMeshes 9→3，结构 mesh 单列）。

**C. 车体再合并**
- shell 从「每材质一个批」改为「漆面/玻璃两类」：颜色烘顶点色，漆面保持 `metalness 0.16 / roughness 0.52`、玻璃带 `0.55 / 0.12`；19 → 2（low 1）。
- 内饰同理按塑料/金属两类：9 → 2（low 1）。
- 轮子轮胎/轮毂/轮盖合成 1 个 InstancedMesh（3 → 1），滚动弧度与前轮转向仍写每实例矩阵（`wheels.test.ts` 有断言守着）。
- 车体 mesh：low 45 → **17**、high 48 → **20**。

**D. 实测**（本机 SwiftShader，1280×720；0.6.3 对照 `/root/bus-quality-evidence/v063-*`）

| 判据 | low | high |
|---|---|---|
| 车体 mesh | 45 → **17** | 48 → **20** |
| 10 机位 draw call 合计 | 845 → **528** | 2,009 → **1,349** |
| 10 机位最大值 | 111 → **79（全部 ≤80）** | 249 → **183** |
| cam-01 三角形 | 49,759 → **40,183** | 49,759 → **40,183**（高/特高不做空间合并） |

| 机位 | low 0.6.3 → 0.6.4 | high 0.6.3 → 0.6.4 |
|---|---:|---:|
| m288-start-follow | 76 → **41** | 164 → **98** |
| m288-start-overview | 84 → **55** | 177 → **111** |
| m288-1200-follow | 82 → **50** | 195 → **129** |
| m288-1200-street | 76 → **41** | 172 → **106** |
| m288-5000-follow | 89 → **57** | 249 → **183** |
| m288-5000-look-right | 83 → **51** | 238 → **172** |
| m198-inbound-terminal-follow | 95 → **69** | 235 → **169** |
| m198-inbound-1500-overview | 111 → **79** | 219 → **153** |
| m584-3000-follow | 78 → **46** | 187 → **121** |
| m584-inbound-2000-street | 71 → **39** | 173 → **107** |

**E. 剩余构成（low，cam-01 41）**：车体 **17** = shell 1 + 内饰 1 + 轮 1 + 灯 1 + 前挡 1 + 门叶 4 + 贴花 8；基础块 **11**（9 个路面块批 + 建筑/站台部件批，部分被剔除）；信号 5；other 6；场站 1。下一块是**贴花 8**（各一张文字画布，合并要打图集，收益 7）和**基础块家具批 9**；other 6 是天空球/地面/路线带/引导线/下一站标记等不同材质，无安全合并方式。

**F. 像素差分**（同角度 0.6.3 → 0.6.4）：low 10 机位 >8/255 ≤0.043%；high 街景 0.92–1.53%（shell 按类合并后金属/深色件取类代表粗糙度、信号结构烘色），几何未动。证据 `/root/bus-quality-evidence/v064-{low,high}-rich`、`v064-diff.json`。

**G. 门禁**：`draw-budget.spec` 明确覆盖**两个门禁机位**（不豁免任何证据机位）：
- cam-01（默认 m288 follow）：low **≤80**（实测 41）、high **≤140**（实测 98）；
- m198-inbound 1500 m overview（10 机位里最差者）：low **≤80**（实测 79）、high **≤200**（实测 183）。

其余 8 个机位由每版 `quality-cameras.mjs` 10 机位证据 + 报告覆盖，不设单独阈值；high 的 183 不是「≤140 门禁」的漏网，而是它有自己的 ≤200 门禁。

## 0.6.3：皇庭广场场站批处理 + 轮子实例化 + 门叶合并

**范围**：清单最后一块——场站 199 个 mesh 按材质批处理；四个/六个轮子 InstancedMesh（滚动弧度和前轮转向保留）；门叶按扇合并、hinge 保留。出口：**10 个机位全部 ≤120**。

**A. 场站批处理**（`src/terminal.ts`）
- 材质按 (类型, 颜色) 缓存并标 shared；静态结构按 **(材质, 对象名)** 合并，合并 mesh 名保留原名 + `合并`，`terminalFacadeAudit` 的射线仍按 `场站立柱` / `场站檐口` / `场站栏杆` / `场站站名` / 含 `墙` 前缀分类。
- 验收计数（柱 23、发车位 7、停车位 16 等）与划线槽中心在合并前记录到 `group.userData.terminalCounts` / `terminalPaintCentres`；`terminalObjectCounts` 与 `terminalPlatformPaintAudit` 读记录值，判据不变。
- 场站 mesh：**199 → 20**（天窗透明件与文字牌保持独立）。

**B. 轮子 InstancedMesh**
- 六个轮的轮胎/轮毂/轮盖各一个 InstancedMesh（**18 → 3**）；轮组保留为纯变换锚点，`applyWheelPose` 的 `rotation.x = 里程/半径` 与前轮 `rotation.y` 转向不变，每帧 `syncWheelInstances()` 把轮组矩阵写进实例矩阵。
- `wheelState()` 仍读轮组旋转；`measureK8Bus()` 的轮径取模型常量 1.02 m（与实例几何一致）。

**C. 门叶合并**
- 每扇门叶的 blue/white/glass/dark 四种颜色烘进顶点色，用一份 leaf 材质画完 → **16 → 4**（每叶 1 个 mesh）；hinge group 与开合旋转不动，门叶仍在门组内。
- 代价：门叶玻璃带的高光由 `roughness 0.14` 变成 leaf 材质的 `0.5`，街景机位局部像素有变化（见 F）。

**D. 实测**（本机 SwiftShader，1280×720；0.6.2 对照 `/root/bus-quality-evidence/v062-*`）

| 判据 | low | high |
|---|---|---|
| 车体 mesh | 72 → **45** | 75 → **48** |
| 场站 mesh | 199 → **20** | 199 → **20** |
| 10 机位 draw call 合计 | 1,373 → **845** | 2,987 → **2,009** |
| 10 机位最大值 | 318 → **111**（全部 ≤120） | 453 → **249** |

| 机位 | low 0.6.2 → 0.6.3 | high 0.6.2 → 0.6.3 |
|---|---:|---:|
| m288-start-follow | 103 → **76** | 218 → **164** |
| m288-start-overview | 111 → **84** | 231 → **177** |
| m288-1200-follow | 109 → **82** | 249 → **195** |
| m288-1200-street | 103 → **76** | 226 → **172** |
| m288-5000-follow | 116 → **89** | 303 → **249** |
| m288-5000-look-right | 110 → **83** | 292 → **238** |
| m198-inbound-terminal-follow | 200 → **95** | 547 → **235** |
| m198-inbound-1500-overview | 318 → **111** | 453 → **219** |
| m584-3000-follow | 105 → **78** | 241 → **187** |
| m584-inbound-2000-street | 98 → **71** | 227 → **173** |

**E. 剩余 draw call 构成（low，cam-01 76）**：车体 **45** = shell 19 + 门叶 4 + 轮 3 + 灯 1 + 内饰 9 + 前挡 1 + 贴图贴花 8；基础块 13；信号 10；other 6；场站 1。往 ≤80 走的下一块是基础块批 mesh 的三角形/剔除粒度（13 个材质批、31,399 三角形）与信号 10。

**F. 像素差分**（同角度 0.6.2 → 0.6.3）：low 10 机位 >8/255 像素 ≤0.054%，high 两处街景 0.58–0.80%（门叶玻璃带高光），其余 ≤0.1%；几何未动。证据 `/root/bus-quality-evidence/v063-{low,high}-rich`、`v063-diff.json`。

**G. 门禁与复跑**：`draw-budget.spec`（默认路径合并/实例化、low ≤120 且车体 ≤60、high ≤200）、`terminal.test.ts`（场站合并 + 计数/划线判据）、`bus-merge.test.ts`（每叶 1 mesh、三组轮实例）、`interior.test.ts`、`lights.test.ts`；10 机位 `quality-cameras.mjs`；归因 `tests/draw-attribution.mjs`。

## 0.6.2：基础块批处理 + 车体剩余件合并

**范围**：清单第 9 项收尾（内饰合并、后视镜/包围盒标记件并入 shell、灯实例化）+ 500 m 基础块按材质批处理。目标：常规跟车机位总 draw call ≤120。

**先回答「19 个包围盒标记件是不是调试件」**：**不是**。fascia（前/后围板）、windshield（前挡玻璃）、windowBand（侧窗玻璃带）、windowPillar（窗柱、10 根）、wheelArch（轮拱包边）都是可见车身板件，`measureK8Bus()` 读它们量包围盒与公告参数（车长/宽/高、转角半径、窗带比、窗柱宽、轮拱开口），不能在生产里隐掉。这版的做法是**先在真实几何上量完并存进 `root.userData.envelope`，再把这些板件并入 shell 材质桶**（顶点一个不少），`measureK8Bus()` 返回该快照；前挡玻璃保持独立（包络审计读它自身旋转）。

**A. 基础块批处理**（`src/scene.ts`）
- 500 m 基础块的车道/路口底/人行道/路缘/标线不再逐块挂 mesh，改为**每材质一个批 mesh**：chunk 到达时把 geometry 交给批、离开时移除并释放，脏批每帧最多重建一次（`mergeGeometries`）。chunk group 仍留作近景 detail layer 的挂载点。
- 批 mesh 带 `userData.coverageCategory`，覆盖率审计的 identity 渲染与射线仍能认出「路面/标线/人行道」类别。
- 基础块绘制 unit：cam-01 **38 → 13**、cam-08 **80 → 22**、cam-06 **54 → 14**。代价是批 mesh 的视锥剔除粒度变粗：cam-01 三角形 27,655 → 49,759（低档软渲染下 `game.spec` 11 条仍全过，含行驶距离帧率门禁）。

**B. 车体剩余件**
- 内饰 49 个 mesh → **9 个**（按材质合并）；部件清单在合并前记录到 `root.userData.interiorParts`（座椅 16、扶手立杆 8、横杆 2、地板/顶棚/侧窗内壁/线路牌/刷卡机），隔离内饰渲染仍只显示内饰 mesh。
- 后视镜、前后围板、侧窗带/窗柱、轮拱包边并入 shell；包围盒如上用合并前快照。
- 灯 8 个 → **1 个 InstancedMesh**（8 实例）：状态写 `instanceColor`，左右转向/刹车/示廓仍逐灯独立；灯杆/门叶/轮/贴图贴花保持独立。
- 车体 mesh：low **143 → 72**、high **150 → 75**。

**C. 回退与默认生效性**
- 本版不改观感参数：`?look=flat` 仍逐项回 0.5.5（`quality-look.spec` 4 条不变）。
- 默认生效性由 `draw-budget.spec` 守：车体合并/内饰合并/灯实例化/基础块批处理都在默认路径，low cam-01 draw call ≤120、high ≤300。

**D. 实测**（本机 SwiftShader，1280×720；0.6.1 对照 `/root/bus-quality-evidence/v061-*`）

| 判据 | low | high |
|---|---|---|
| 车体 mesh（0.6.1 → 0.6.2） | 143 → **72** | 150 → **75** |
| 10 机位 draw call 合计 | 2,447 → **1,373** | 5,175 → **2,987** |
| cam-01 follow | 199 → **103** | 422 → **218** |
| m288-5000-follow | 222 → **116** | 518 → **303** |
| m198-inbound 场站 overview | 447 → **318** | 697 → **453** |
| 常规跟车/街景 8 机位 | 全部 **≤116** | — |

| 机位 | low 0.6.1 → 0.6.2 | high 0.6.1 → 0.6.2 |
|---|---:|---:|
| m288-start-follow | 199 → **103** | 422 → **218** |
| m288-start-overview | 257 → **111** | 494 → **231** |
| m288-1200-follow | 211 → **109** | 466 → **249** |
| m288-1200-street | 197 → **103** | 432 → **226** |
| m288-5000-follow | 222 → **116** | 518 → **303** |
| m288-5000-look-right | 221 → **110** | 512 → **292** |
| m198-inbound-terminal-follow | 296 → **200** | 755 → **547** |
| m198-inbound-1500-overview | 447 → **318** | 697 → **453** |
| m584-3000-follow | 205 → **105** | 445 → **241** |
| m584-inbound-2000-street | 192 → **98** | 434 → **227** |

**E. 剩余 draw call 构成（low，cam-01 103）**：车体 **72** = shell 19 + 门叶 16 + 轮 18 + 灯 1 + 内饰 9 + 前挡 1 + 贴图贴花 8；基础块 **13**；信号 **10**；other 6；场站 1；地标 0（被剔除）。两个超过 120 的机位都在 M198 回程皇庭广场场站：场站模型 **199 个 mesh** 是下一块硬骨头；`m198-inbound-terminal-follow` 200、场站 overview 318。

**F. 像素差分**（同角度 0.6.1 → 0.6.2）：low/high 10 机位 mean |Δ| ≤0.01、>8/255 像素 ≤0.02%（合并与批处理不改几何与材质；灯实例化只动灯像素）。证据 `/root/bus-quality-evidence/v062-{low,high}-rich`、`v062-diff.json`。

**G. 门禁与复跑**：`tests/draw-budget.spec.ts`（默认路径合并/实例化 + 两档 draw call 上限）、`bus-merge.test.ts`、`surface-materials.test.ts`、`interior.test.ts`、`lights.test.ts`；10 机位 `quality-cameras.mjs`；draw call 归因 `tests/draw-attribution.mjs`（`node tests/with-browser-lock.mjs node games/bus-sim/tests/draw-attribution.mjs`）。

## 0.6.1：车体静态件合并 + 站台/家具/信号材质

**范围**：清单第 9 项（车体材质缓存 + body 静态件按材质合并）与第 10 项（站台/家具/信号按画质给 roughness/metalness/envMapIntensity），顺手把 draw call 往下压。不加道具、不加几何、不动标线与穿模审计口径。

**A. 车体材质缓存与静态件合并**（`src/bus-model.ts`）
- 材质按 (颜色, 选项, 画质) 缓存（`busMaterialCache` / `glassMaterialCache`）并标记 `shared`；同画质二次构建复用同一批材质实例（单测比 UUID）。
- `mergeStaticBodyParts(body)`：body 内**相对车身不动**的件按材质桶合并成一个 mesh（`toNonIndexed()` 后 `mergeGeometries`），原 geometry 释放；`mergeLeafParts(leaf)` 对门叶内部同样按材质合并，**保留 hinge group 与开合旋转**。
- 保持独立：轮子（滚动 + 前轮转向，父子链不动）、两扇门页（开合动画）、8 个灯（状态与 z 序，材质 clone 隔离）、玻璃（透明单独排序）、有贴图的线路牌/涂装贴片、`auditExclude` 件（后视镜）、以及包围盒审计要读的 fascia/wheelArch/windowPillar/windowBand/windshield 标记件。
- 合并后 `measureK8Bus()` 包围盒不变（10.49 × 2.5 × 3.2 m，单测断言）；`root.userData.mergeStats` 记录 before/merged/consumed/total。

**B. 站台/家具/信号材质**（`src/road-details.ts`、`src/global-details.ts`）
- 材质参数表 `SURFACE_PARAMS` + `surfaceParams(kind, quality)`：

| 材质 | roughness | metalness |
|---|---:|---:|
| 沥青 | 0.94 | 0.04 |
| 人行道 | 0.88 | 0.02 |
| 路缘/标线 | 0.78–0.82 | 0.02 |
| 建筑 | 0.82 | 0.03 |
| 站台顶棚（漆面金属） | 0.72 | 0.12 |
| 玻璃 | 0.16 | 0.35 |
| 金属件 | 0.34 | 0.55 |
| 信号灯 | 0.30 | 0.60 |

- `envMapIntensity` 取画质档位；**low/medium 走 Lambert，只读颜色，不加着色成本**。
- 标线尺寸、覆盖率、穿模审计口径未动。

**C. 回退**：`?look=flat` 除 0.6.0 的光照/雾/噪声外，本版材质参数也回到 0.5.5（金属/站台 0.42/0.45、玻璃 0.16/0.35 等），断言在 `tests/quality-look.spec.ts`。

**D. 实测**（本机 SwiftShader，1280×720；0.6.0 对照为 `/root/bus-quality-evidence/v060-*`）

| 判据 | low | high |
|---|---|---|
| 车体 mesh 数（合并前 → 后） | 240 → **143** | 281 → **150** |
| 合并出的静态 shell mesh | 15 | 17 |
| interior（未动） | 49 | 49 |
| 门叶 mesh | 28 → **16** | 28 → **16** |
| 包围盒审计标记件 | 19（同前） | 23（同前） |
| cam-01 follow draw call（0.6.0 → 0.6.1） | 296 → **199**（−32.8%） | 684 → **422**（−38.3%） |
| 10 机位 draw call 变化 | 全部 **−97** | 全部 **−262** |

**E. 剩余 draw call 构成（low，cam-01 199）**：车体 **143** = 合并 shell 15 + 门叶 16 + 轮 18 + 灯 8 + 包围盒标记件 19 + 贴图贴片 8 + 后视镜 10 + 内饰 49；其余约 56 为 500 m 基础块、地标、信号、站台、场站等场景件。M2 出口 ≤80 还没到，下一步继续啃基础块/场站。

**F. 像素差分**（同角度 0.6.0 → 0.6.1）：low 10 机位 mean |Δ| 0.00–0.01、>8/255 像素 ≤0.01%（合并不改几何，低档 Lambert 不读新参数）；high 只有 0.01–1.81% 像素变化，集中在站台/金属件高光（材质参数），车体轮廓无位移。

**G. 门禁**：`tests/draw-budget.spec.ts`（车体合并、动件仍可动、两档 draw call 不高于 0.6.0 基线）；`tests/bus-merge.test.ts` 与 `tests/surface-materials.test.ts`（单测）；10 机位两档证据 `/root/bus-quality-evidence/v061-{low,high}-rich`。

## 0.6.0：质感第一版（光照与阴影 + 天空与大气 + 沥青/地面噪声）

**范围**：只做「一打开就看得见」的三件——光照配比与阴影、天空与大气透视、沥青/地面程序化噪声；材质、立面原型、后处理留到后续版本。不加道具、不堆树堆灯，全部用已有几何与灯光。

**A. 光照配比**（`src/atmosphere.ts`，纯函数 + 单测）
- 0.5.5：半球光 0.9（天 `0xdfefff` / 地 `0x51684f`）+ 平行光 2.55。
- 0.6.0：太阳 3.1–3.2、天光 0.5–0.7 且偏冷（`0xc4dcf5` / `0xbfd9f5`）、地面反光偏暖（`0x6e6a52`）。太阳仰角**保持 48°**：实测降到 41° 影子更长，但阴影通道在 high 档 10 机位多画 3–11 个 draw call，违反「不比上一版差」，所以没改（要改就是 `atmosphere.ts` 的 `RICH_SUN_OFFSET` 一行）。

**B. 阴影**
- 阴影视锥跟随车辆并**按纹素对齐**（光空间 right/up 取整到纹素），开车时影子边缘不抖。
- 半径保持 170 m（不扩大，阴影通道不多画）；**medium 新开 1024**；**low 保持关**（只留车底接触影），不因阴影掉帧。
- `?shadows=0`（仅 QA）：同观感关掉阴影通道，用来单独量阴影像素。

**C. 天空与大气**
- 天空贴图 4×512 → 512×256：天顶 `#2f6ea8` → 地平线雾色 `#d2e0e0` 的多段渐变，并把太阳侧光晕烘进贴图（不加 mesh、不加 draw call）。
- 线性雾 → `FogExp2`（密度 low 0.0016 / medium 0.0011 / high 0.0008 / ultra 0.00062；overview 按线路范围换算）；雾色与天空地平线色同源（`HAZE_COLOR`）。

**D. 沥青/地面噪声**
- 128×128 可平铺灰度噪声（mulberry32 固定种子，0.84–1.0 乘在基色上），同时作 roughnessMap；路面构建器新增世界平面 UV（9 m 一个周期），地面 40 m 一个周期。标线不动。**low 档不加噪声**：软件渲染上贴图采样会让 15 s 行驶距离掉到门禁以下（实测 36.6 m < 40 m）。

**E. 回退**：`?look=flat` 逐项恢复 0.5.5（太阳偏移、2.55/0.9、线性雾、medium 无阴影、无噪声）。断言见 `tests/quality-look.spec.ts`（默认 rich / flat 回退 / low 无阴影且可驾驶）。

**F. 门禁与证据**
- `tests/quality-cameras.mjs --quality <档> [--look flat] [--query shadows=0]`：10 机位出图 + manifest。
- `tests/quality-metrics.mjs <flat> <rich> [--control <关阴影>] [--out]`：阴影像素占比、受光/背光亮度比、地平线边缘跳变、横带对比度。
**G. 0.6.0 实测**（本机 SwiftShader；`?look=flat` 为 0.5.5 对照，`?shadows=0` 为关阴影对照）

| 判据 | low | high |
|---|---|---|
| 阴影像素占比（rich 对关阴影对照，暗 15% 以上） | 不适用（低档无阴影贴图） | 平均 **1.36%**、最大 4.07% |
| 受光/背光亮度比（最亮 10% / 最暗 10%） | 15.4 → **24.1** | 3.83 → **4.05** |
| 地平线边缘跳变（越低越不硬） | 9.79 → **9.21** | 8.62 → **8.37** |
| 10 机位 draw call（flat → rich） | 296/354/308/294/319/318/393/544/302/289 **不变** | 684/756/728/694/780/774/1017/959/707/696 **不变** |

低档的「变暗像素占比」5.8% 只是天顶更深、光照配比带来的整体变化，不是阴影，不作门禁。

## 0.5.5：信号灯/站台实例化 + 共享材质库

**A. 信号灯进 InstancedMesh。** 每条线 28–44 个信号灯，原来每个信号约 11 个独立 mesh（杆、底座、横臂、背板、灯箱、3 个灯碗、3 个遮光板）和每个信号三份灯材质。现在 6 个结构件各一个 InstancedMesh、3 个灯色各一个实例网格；灯色走 `instanceColor`，只在相位变化时写缓冲（不变化不传）。停止线/斑马线/箭头仍合并为 1 个 mesh。所有线的信号部分固定 **10 个 draw unit**。

**B. 站台按材质合并。** 一个站台原来约 14–16 个 mesh，现在一个材质一个 mesh（站台面/铺装、路缘、金属件、顶棚/座椅、玻璃、灯），站牌贴图保持独立；同一近景层的多个站台再按材质跨站台合并，一层留 4–6 个结构 mesh + 每站 1 个标签。站台审计不再靠数 mesh，而是从同一份部件 buffer 现算站台面底高/顶高、立柱数与落地数；浮空平台会让审计立刻失配（`tests/instancing.test.ts` 有一条反证用例）。

**C. 共享材质库。** 信号/地标材质按 (颜色, 画质, 选项) 缓存并标记 `shared`，重建场景（切画质/切线路）不再重复分配；道路/建筑沿用它已有缓存。

**D. 稳态 draw calls（同机、6 条线、加载后 settle，SwiftShader 本机）**

| 线路 | 0.5.4 | 0.5.5 | 变化 |
|---|---:|---:|---:|
| M288 去程 | 319 | **296** | −7.2% |
| M288 回程 | 352 | **309** | −12.2% |
| M198 去程 | 338 | **293** | −13.3% |
| M198 回程 | 462 | **393** | −14.9% |
| M584 去程 | 308 | 309 | 噪声 |
| M584 回程 | 307 | **297** | −3.3% |

**E. 剩余成本（draw-unit 清单，M288 稳态）**：公交模型 **240**、500 m 基础块 **85**、地标 **24**、信号 **10**、站台 **6**、场站 2（M198 回程的皇庭广场场站是 200）。M2 的 **Draw Call ≤80** 门禁还没到——下一步（0.5.6）按这份清单做公交/场站静态件合并与场景拆分批处理。

**F. 复跑方式**：`node tests/with-browser-lock.mjs node games/bus-sim/tests/draw-calls.mjs`（产物 `/root/bus-draw-evidence/draw-calls.json`）；新用例 `npx playwright test games/bus-sim/tests/instancing.spec.ts`。

## 0.5.4：LOD 滞回 + 加法式近景细节层（接 0.5.3 Worker 默认）

**A. 硬阈值改滞回。** 0.5.3 及以前按硬 200 m 分档：块离车 ≤200 m 建 `full`、>200 m 建 `medium`；跨过同一条线就把整块 500 m 卸掉重建，车停在边界来回时会反复重建。0.5.4 改成进 200 m、退 260 m 的滞回，抖动跨不过同一条半径。

**B. 近景细节改加法子层。** 基础块只含车行道、人行道、路缘、标线、站台标线，常驻；建筑、站台、近景窗带、家具是一个子层（`src/lod.ts` 的 `DetailLayerController`），进 200 m 挂上、出 260 m 摘掉。LOD 变化不再重算基础块，路面不会在重建窗口里消失。

**C. 默认生效与回退。** 默认就是分层路径（`lod.mode = layered`）；`?lod=legacy` 保留 0.5.3 的单次整块构建，用于 A/B 和回退。Worker 构网失败时基础块与细节层各自回退到同一套内联构建，缺层不会缺路。遮罩放行需要「车底基础块 + 车底近景层」都就绪，首帧观感与 0.5.3 一致。

**D. 门禁（同一台机器、同一段 2 km、每 50 m 采样）**

| 指标 | `?lod=legacy`（0.5.3 行为） | 默认 layered |
|---|---|---|
| 构网总次数 | 34 | **26**（基础 18 + 细节层 8） |
| 基础块重建 | 34 | **18** |
| 近景层挂 / 摘 | — | 8 / 6 |
| 固定角度截图（0 m / 1200 m） | — | 与 0.5.3 生产截图 SHA-256 相同 |

单测门禁：60 次边界抖动（195↔205 m）旧规则切换 **60** 次、新规则 **1** 次挂载后 **0** 次重建；`tests/chunk-layers.test.ts` 断言基础层无建筑、细节层只有建筑。浏览器门禁用例 `tests/lod-layers.spec.ts`（默认层挂载、`?lod=legacy` 可加载、跨 200 m 抖动不丢层/不重建基础块）。

**E. 复跑方式**：`node tests/with-browser-lock.mjs node games/bus-sim/tests/lod-ab.mjs`（产物 `/root/bus-lod-evidence/lod-ab.json`）；`npx playwright test games/bus-sim/tests/lod-layers.spec.ts`。

## 0.5.2：站台几何搬进 Worker，主线程脚本段过门禁

**A. 站台（stops）随构网一起进 Worker。** `buildStop` 的 15 个部件现在记录 `materialKind`；站牌与站台地面文字在 Worker 里只记录「文本 + 局部矩阵」（没有 canvas/document），主线程用 `makeLabel`/`roadText` 重建。`buildStopData`/`stopFromData` 走 buffer transfer，主线程只做 `BufferGeometry` 包装与矩阵还原。`buildChunkExtras` 不再包含站台，只剩近景窗带（0.2ms）与家具（0.3ms）。

**B. 门禁（脚本段，软渲染可复现路径）**
| 指标 | 0.5.1 修前（主线程构网） | 0.5.2 修后（Worker 构网 + 站台） |
|---|---|---|
| 单次构网 p50 | 8–13 ms | **0.1 ms** |
| 单次构网 p95 | 58–87 ms（弱网 69–155） | **5.3 / 3.5 / 4.3 ms**（光纤/4G/弱网，3 轮中位） |
| 单次构网 max | 58–87 ms | **5.3 / 5.6 / 5.2 ms**，最差单轮 11.7 ms |
| prepare 段 p95 / max | — | 0.5–2.6 / 2.9–5.9 ms |

门禁口径（大肥鱼 2026-12-03 批准）：主线程**脚本段**（prepare：场景更新 + 流调度 + 构网组装 + 标签）p95 ≤ 8、max ≤ 16 ms；draw/present 属渲染管线，单独报、不进硬门禁（软件渲染环境下 present 明显放大，不代表真机）。

**C. 复跑方式**：`node tests/with-browser-lock.mjs node games/bus-sim/tests/m2-bundles-bench.mjs --rounds 3`，三组网络（无限/4G 8Mbps 80ms/弱网 2Mbps 300ms）× 三种模式（bundles / bundles-main / build-worker / legacy）× 冷热 × 3 轮，产物在 `/root/bus-m2-evidence/bundles-bench.json`。



## 0.5.1：流式加载失败不再永久缺块（loader 修复，W88 派生）

**缺陷（生产会触发）**：`ChunkStream.update` 只在 wanted 签名变化时重建队列，signature 相同时只 `pump()` 旧队列；preload 的 16 个 worker 在某个 chunk 失败后直接跳过它。于是**一次丢包/5xx 会让那个 500 m 块永久缺失**，直到玩家移动（位置变化才会重建队列）。停车等灯、停靠、进站都是真实触发场景；弱网下尤其明显。线上 0.5.0 带这个洞。

**修复**（只改加载器与错误上报，不含任何 M2 性能改动）：
1. `ChunkStream.update` 在签名不变时也会把「wanted、未加载、不在飞、不在队」的 chunk 重新入队，带 **2 s 冷却**，避免坏包变成请求风暴；
2. preload 失败放回队尾，每个 chunk 最多 **4 次**，超过才放弃并打日志；
3. 单次失败不再弹玩家错误横幅，**连续 3 次**失败才上报；成功即清零。

**复现与验证**：
- `tests/chunk-retry.test.ts`：同位置、同 wanted 连续两次 update，第一次加载失败，断言第二次会重试（修前 `calls=1`、修后 `calls=2`）；另有「不在每帧狂重试」的上界用例。
- `tests/chunk-retry.spec.ts`：Playwright 注入一次 500（`chunk-bundle--2--3.json`），断言重试发生、`dataLoaded === dataTotal`、错误横幅隐藏。修前 `dataLoaded` 停在 261/268。



## 0.5.0：M2 加载主干（2 km 合包 + 解析 A/B，W88 第一版）

**A. 传输层：2 km × 2 km 合包，几何与审计不动。** `build-packs.mjs` 把 500 m chunk 按 `floor(x/4), floor(y/4)` 聚成网络包（每包 ≤16 块）：M288 268 块 → **30 包**，龙岗（M198/M584 共用）417 块 → **47 包**。包内是 chunk 对象的原样内联；`packs/<chunk>.json` **逐字节未动**（716 个文件的 sha256 与 0.4.27 相同），继续作为回退路径。manifest 新增 `bundles`（key/url/chunk keys/bytes/sha256）和每条 chunk 的 `bundle` 字段；`validateBundles()` 在加载时强制「每块恰好属于一个包、包内 chunk 必须落在本包 2 km 组内、receipt 合法」，不合法直接拒绝，不悄悄用错包。单包 gzip 后中位 **29 KB（M288）/ 20 KB（龙岗）**，p90 **109 / 107 KB**，最大 **158 / 282 KB**。

**B. 首屏仍走单文件，合包只服务后台填充。** 第一版让首屏也等整包，实测弱网可驾驶 **10.1 s → 12.4 s**：首屏只需要车下 500 m 块（36 KB），却要等 16 块（581 KB）。所以 `bundlePhase` 之前（首帧到可驾驶）继续逐 chunk 请求，可驾驶后才切 bundle 并优先加载起点包（preload 按到车距离排序）。结果：**首屏可驾驶字节 36 KB、请求 1 个，与 0.4.27 完全相同**（方案里预判的 +22 KB 代价归零），全部加载的请求数 **268 → 34**。

**C. 解析默认主线程，Worker 保留为 A/B 与 0.5.1 构网载体。** 大肥鱼要的「单 Worker 解析」先实现并测了：Worker 只做 decode+parse+校验，主线程 fetch 后把 buffer 交给它，回传按 chunk 拆开的对象。三组网络 A/B 里 Worker 回传在主线程构网/渲染繁忙时被放大，**主线程 parse 全面更快**（光纤 3.11 s vs 3.32 s）。因此默认 `parse=main`；`?parse=worker` 保留同一条 Worker 路径做对照，Worker 失败/超时/不存在都会**降级为主线程 parse**，这条兜底有真跑过的浏览器用例。0.5.1 把构网搬进 Worker、顶点数据 transfer 后，Worker 才有收益。

**D. 三组网络实测（3 轮中位数，Playwright + CDP 按 context 限速，不动宿主网络）。**

| 网络 | 模式 | 可驾驶 冷/热 (s) | 全部加载 冷/热 (s) | 首屏可驾驶字节 | 全部请求 |
|---|---|---|---|---|---|
| 无限带宽 | 合包（主线程 parse） | 1.126 / 1.129 | **3.110 / 3.003** | 36 KB | **34** |
| 无限带宽 | 逐块（0.4.27 路径） | 1.167 / 1.137 | 5.877 / 5.898 | 36 KB | 268 |
| 4G 8 Mbps / 80 ms | 合包 | 3.793 / 3.436 | 12.403 / 11.523 | 36 KB | **34** |
| 4G 8 Mbps / 80 ms | 逐块 | 3.433 / 3.412 | 11.782 / 11.870 | 36 KB | 268 |
| 弱网 2 Mbps / 300 ms | 合包 | 10.138 / 10.150 | **40.204 / 40.131** | 36 KB | **34** |
| 弱网 2 Mbps / 300 ms | 逐块 | 10.153 / 10.103 | 41.385 / 41.260 | 36 KB | 268 |

结论说清楚：**首屏零退化**；全部加载在无限带宽 **-47%**、弱网 **-2.9%**、4G 在噪声内（冷 12.4 vs 11.8、热 11.5 vs 11.9，两轮方向相反）。弱网只赚 3% 的原因写在数字里：2 Mbps 下 7.4 MB 带宽时间约 29.6 s 是主项，请求 RTT 收益被它吃掉；合包还多下 184 KB（首屏已下的起点 chunk 在整包里重复），抵消约 0.7 s。4G/Wi-Fi 真实用户这条改动基本持平，收益集中在高带宽/高 RTT 场景与请求数本身。

**E. 回退四层（同一 release 内可真切）。** ① manifest 无 `bundles` → 自动逐 chunk（旧包可直接跑）；② `?packs=legacy` 强制逐 chunk；③ Worker 不可用/报错/超时 → 主线程 parse 同一份字节；④ 生产回滚到 0.4.27 entry（仍在线上）。包按 `<version>/<revision>/packs/` 隔离、内容不可变，**绝不在同一 revision 目录内原地换包**（Sentinel 的缓存约束）。

**F. 审计。** 新增 77 个 bundle 改写了 `public/packs/*.json` 输入哈希，按既有流程重跑全量 `MAP_AUDIT=1` 生成 `audit-0.5.0.json`：**16 项 totals 与 0.4.25 逐项相同**（0 diff），render 82,902 样本 0 差异；只换 `audit-thresholds.json` 指针，阈值与口径未动。

**断言**：
- `tests/bundle-format.test.ts`：载荷契约（schema/chunkSize/数量/未声明/重复/缺失/非法 payload）。
- `tests/bundles.test.ts`：并发只 fetch 一次、timing 只记首个消费者、主线程 parse、Worker 崩溃/拒绝降级、abort 提前返回但整包仍落、dispose 后拒绝新工作。
- `tests/bundle-packs.test.ts`：六个 manifest × 全部 bundle 与 chunk 文件逐条深等、字节/sha256 receipt 匹配、每块恰好一个包、per-chunk 回退文件仍在；`validateBundles` 的 10 条拒绝路径。
- `tests/m2-bundles.spec.ts`：默认路径首屏 ≤4 个单文件请求、其余全是 bundle、首屏字节 <200 KB；`?packs=legacy` 回到 268 请求；`?parse=worker` 与主线程结果一致；**Worker 被禁用时真跑降级仍可驾驶**；两条路径 chunk 集合一致。
- `games/bus-sim/tests/m2-bundles-bench.mjs`：三组网络 × 三个模式 × 冷热 × 3 轮的复跑脚本（`node tests/with-browser-lock.mjs node games/bus-sim/tests/m2-bundles-bench.mjs`），证据在 `docs/bus-m2-bundles/bundles-bench-0.5.0.json`。


## 0.4.25：运行期标签三分（建筑/当前道路/路口横路）+ 手机复位键（W79）

**A. 同屏标签 6 个：建筑 ≤4、当前道路 ≤3、路口横路 ≤1。** 标签仍由 `src/label-plan.ts` 统一决策，纯函数可单测：类型优先级是绝对的 **路口横路 > 当前道路 > 建筑名**；同类型内建筑按「距离近 → footprint 面积大」排序，DOM 重叠剔除按这个顺序进行，所以重叠时留下的是更近/更大的那块。0.4.20 的可读性规则不变：可见文本不足 2 个字符（含空串、单个 `…`）整块不画，同名文本只保留最强者。

**B. 建筑名只来自 chunk 的 OSM `name`。** `build-packs.mjs` 把 OSM building way 的 `name`（只有真有名字才写）写进 chunk building；运行期 `src/building-labels.ts` 按 OSM way id 合并被路面裁切出的多个片段，footprint 面积累加、质心按面积加权，所以一栋楼只有一块牌子，无名建筑永远不出现。标签锚点是建筑质心上方 `min(60 m, 0.85×height)`（高楼顶部不会被裁出画面）。6 条线抽样：1,259 栋建筑里 716 栋带 OSM 名（这是数据事实，不是补名）。

**C. 路口横路名来自真实共享节点交叉。** `build-road-names.mjs` 在冻结 OSM 走廊里找与主线**共用 OSM 节点**的具名可行驶道路，排除主线自身 way、同名的并线/Y 口、桥/隧道/分层道路、交角 <30°；同一路名在 40 m 内只保留一条。pack 新增 `crossings` 字段：`name / atM（交点里程）/ anchorM / headingDeg（从路口指向锚点的横路方向）/ mainHeadingDeg（算锚点用的主线腿方向）/ anchor / intersection（局部 ENU）/ mainWidthM / edgeGapM`。锚点在主线右转/道路实际延伸的那一侧、路口角外侧 **7 m**（`edgeGapM` 恒为 7，锚点坐标已含主路半宽/交角修正）。运行期 `src/cross-labels.ts` 只取「车前方 0–80 m」且最多 1 个；同一路口先取道路等级高者，否则取最近路口；80 m 边缘 12 m 渐入。6 条线共 36–60 个横路交叉（M288 36/37、M198 53/60、M584 48/44，去/回）。

**D. 手机复位键修复。** 390 宽下 shell 右上 help/menu 按钮簇约 160 px，0.4.24 的 `.bus-game-ui .hud-bar { right: 8px }` 会把复位键压在按钮下面。`src/style.css` 改为手机宽度下顶栏 `right: 165px`、内容左对齐，复位键落在按钮簇左侧空档；1280 桌面仍走 `right: 150px`。真实 390×844 视口断言 `resetCovered=false` 且 Playwright 真点击复位生效；1280 不回归。

**E. 审计。** 新 `crossings` 字段改变了 `public/packs/*.json` 输入哈希，按既有流程重跑全量 `MAP_AUDIT=1`，七项 totals 与 0.4.19 基线逐项相同后换 `audit-thresholds.json` 指针；阈值与口径未动。

**断言**：
- `tests/label-plan.test.ts`：三类上限/总 6、跨类型绝对优先级、建筑距离+面积排序、同名去重、可读性。
- `tests/building-labels.test.ts`：shoelace 面积/质心、跨 chunk 合并、无名不标、真实 chunk 抽样。
- `tests/cross-labels.test.ts`：80 m 窗口、最多 1 个、渐入；真实 pack 用 OSM 库逐条重算共享节点、非主线 way、交角 ≥30°、锚点 6–8 m 外、里程/方向。
- `tests/labels-0425.spec.ts`：真实构建 shell 六条线各看到一个横路牌；建筑牌来源与 ≤4；390/1280 复位键可见可点、390 顶栏右侧 ≥165 px、无横向溢出。
- 0.4.20 的 `w66-terminal-polish.spec.ts`、0.4.16 的 `road-labels-059.spec.ts` 同步到新上限（总数 6、建筑 4、横路 1，旧 4/3/3 契约已被 0.4.25 规格替换）。


## 0.4.20：场站三处观感（W66：空标签 / 平台标线 / 近景窗带）

大肥鱼在 0.4.18 跟车实拍（`docs/bus-0418-terminal-structure/follow-0.4.18.png`，车后 15 m、高 6 m）里指出三处观感问题，本版一批改完，**不动场站实测参数、路线数据与驾驶手感**。

> **版本说明**：W64 的源码合并版本是 0.4.19，但 0.4.19 没有单独上线；0.4.20 把 W64（地标 + 缝隙文档）和 W66（本节的场站三处观感）一起发布。

**A. 标签：不足 2 个可见字符的整块隐藏。** 截断/空名标签不许再显示成一个只有省略号的空牌子。`src/label-plan.ts` 是纯函数策略：trim 后可见文本 < 2 个字符（含空串、空格、单独的 `…`/`·`/单字）直接不生成；超过 22 个码点才截断成「21 字 + …」。DOM 标签与画布纹理标签共用同一判定（`src/labels.ts` 里纹理也直接不建，`mesh.visible=false`）。同一位置冲突时按「主干道/次干道加权 + 距离近者优先」排序（`labelPriority`），同名文本只留最强的一条，再走原有 4 个标签预算与 DOM 重叠剔除。跟车实拍复核：只剩「福华路」一条，`labelAudit()` 的 `tooShort`/`ellipsisOnly`/`overlaps` 全空。证据帧：`docs/bus-066-terminal-polish/follow-0.4.20.png`。

**B. 东侧站台面加发车位/停车位标线。** 30 × 26 m 的东侧站台面在跟车视角里是一块没有信息的大平面。按既有 7 个发车位 / 16 个停车位数据，在站台面 0.532 m 高处画出 7 个 3.5 × 14 m 发车位与 16 个 2.8 × 6 m 停车位（前 14 m 发车位、后两排 6 m 停车位，恰好铺满 26 m 进深），每组仍挂在原来的 `发车位标线` / `停车位` 命名组下、只多一个名为 `站台发车位线` / `站台停车位线` 的子组，所以 7/16 的验收计数不变。`terminalAudit().platformPaint = { bays: 7, parking: 16, heightM: 0.532, insidePlatform: true }`。俯视剖切：`docs/bus-066-terminal-polish/terminal-top-0.4.20.png`。

**C. 近景建筑加水平窗带。** 跟车画面里近处几栋楼是大面积纯色平墙。对场站 220 m 内的每个 OSM 建筑轮廓，每 3 m 加一圈 0.22 m 高、外凸 0.16 m 的深色窗带（低矮门房也至少给一条），合并为一个 `近景窗带` 网格（1 次 draw call），远处建筑保持廉价平墙。`scene.facadeAudit()`：220 m 内 **123 栋、123 栋有窗带、873 条窗带**，`allBanded: true`。

**验收**：`games/bus-sim/tests/label-plan.test.ts`（标签策略：1 字符/省略号隐藏、22 码点截断、优先级、去重与上限）、`tests/facade-bands.test.ts`（近景半径、3 m 间距、门房保底、landmark 排除）、`tests/terminal.test.ts`（7/16 标线在站台内、高度在板面之上）、`tests/w66-terminal-polish.spec.ts`（真实构建 shell：M198 回程首站、跟车视角，断言 `labelAudit`、`terminalAudit().platformPaint`、`facadeAudit`，并出 1280×720 证据帧）。全部 205+ 单测与上述浏览器用例通过；构建、typecheck、boundaries、release contract 在 CI 的 `bus-sim` cell 复核。

## 0.4.19：M288 地标补回真实地上建筑（≥5）+ 5 处缝隙口径修正的证据（W64）

**A. M288 两向恢复 ≥5 个命名地标。** 0.4.14 过滤掉 5 个地下地铁站后 M288 只剩 4 个，当时把「每线 ≥5」降到 ≥3——那是迁就实现，0.4.19 改回 ≥5：从 OSM 走廊库补 4 个真实、地上、有名字的建筑（不是地铁站，不虚构）：

| 名字 | OSM way | 类型 | 里程（去程） | 地上判定 |
|---|---|---|---|---|
| 坂田万科广场 | `1425709990` | retail | 2,139.7 m | `building=retail`，无 `location=underground`、无负 `layer` |
| 百瑞达大厦 | `543801117` | apartments | 3,927.1 m | `building=apartments`，同上 |
| 乐康家居 | `720384490` | yes | 8,270.7 m | `building=yes`，同上 |
| 可图佳大厦A栋 | `1016227500` | office | 14,893.2 m | `building=office`，同上 |

去程 8 个（4 旧 + 4 新）、回程 8 个；5 个地下站仍被过滤。`landmarks-0410.test.ts` 恢复每线 ≥5。候选池是 M288 走廊 220 m 内的 34 个具名建筑（按里程列在 evidence README），这只是其中 4 个。

**B. 5 处「缝隙」的口径证据。** 0.4.12 旧口径报 5 处（中心线覆盖一直 100%）；0.4.19 用 0.01 m 步进实测这 5 个采样点到最近沥青面片的距离：**4 处 0.01 m、1 处 0.05 m（way 724737811 @ 4,392.5 m）**，全部 ≤0.05 m。同机位俯视图（20 m 视野、红圈标采样点）显示路面连续、无可见缝隙。明细与截图索引：[`docs/bus-map-audit/gap-evidence-2026-12-01.md`](../../docs/bus-map-audit/gap-evidence-2026-12-01.md)。

## 0.4.18：皇庭广场架空层场站立面结构线（W63）

- **问题**：从跟车视角（车后 15 m、高 6 m）看，右侧是一大片没细节的灰面，读不出「下面是空的」。解法是**加结构、不加体量**，且不许新增占满视野的实体墙面。
- **顶板侧沿**：四条边各一道 0.7 m 浅色檐口压顶 + 0.22 m 深色阴影缝；原来与压顶重合、互相遮挡的深色顶棚边梁合并进压顶（`顶棚梁` 9 → 8，验收阈值 ≥6 不变）。
- **立柱**：沿街两排（路边 / 檐口下）各 8 根，与外圈梁对齐，0.5 m 见方、高 4.3 m；后侧 5 根与内部 2 根沿用 0.4.5 位置，合计 23 根。
- **栏杆**：顶板一圈，3 道横杆 + 3 m 柱距立杆 + 0.16 m 踢脚板，合并成 1 个网格（1 次 draw call）；总高 1.08 m，顶 5.78 m 低于 6 m 跟车视角。
- **场站标牌**：6.4 × 1.25 m，立在顶板侧沿、面朝来车方向，写站名「皇庭广场公交首末站」。
- **移除**：0.8 m 女儿墙压顶带（读作矮墙），由檐口线 + 细栏杆替代。
- **实测参数未动**：7,215.52 ㎡ / 4.3 m 净高 / 7 发车位 / 16 停车位 / 东侧站台；路线、站点、坡度、driving 数据未改。
- **断言**：`terminalFacadeAudit()` 在跟车与 1.7 m 街面两个视角的右半屏各打 375 条射线，统计首次命中的 object 名称——follow 柱 10 / 檐口 13 / 栏杆 6 / 站名牌 5、墙占屏 0；street-level 柱 22 / 檐口 37 / 栏杆 6、墙占屏 5.3%（0.4.5 已有的后方背景墙）。`tests/terminal.test.ts` 另断言唯一含「墙」的对象仍是 `场站背景墙`，且栏杆顶高 < 6 m。
- **证据帧**：`docs/bus-0418-terminal-structure/`（跟车、街面各 0.4.17/0.4.18 对比，1280×720，正式 shell）。
- **说明**：4.2 m 的 `街坊` 机位在架空层里面，顶板边缘在它身后，拍不到栏杆；街面视角取 1.7 m 路侧（`terminalSnapshot('entry')`）。

## 0.4.17：坡度显示（W59 第三件）

- **数据来源**：Copernicus DEM 30m (DSM)，`https://copernicus-dem-30m.s3.amazonaws.com/Copernicus_DSM_COG_10_N22_00_E114_00_DEM/...tif`，sha256 `b950ab75642d6684fe08c82b6aa3bb087c1d35acd229ef0e6e6586e1b0868fa3`。GeoTIFF 是 WGS84 **PixelIsPoint**、30 m、float32、DEFLATE+Predictor 3；读取器 `scripts/copernicus-dem.mjs` 无第三方依赖，解码值已与 `tifffile/imagecodecs` 逐点对齐。
- **方法**（`scripts/build-slope.mjs`，每线单独 pack）：沿车道每 10 m 取点 → WGS84 → **周围 3×3 DSM 单元中位数** → 沿里程 **5 点滑动平均**。原始值与平滑值都存进 `packs/<line>-slope.json`。隧道洞身 DSM 只能看到山体，按**两端洞口线性内插**。坡度取平滑高程的中心差分（20 m 基线）。
- **显示层有界拟合**：30 m DSM 在高层/跨线桥/山体切坡段会高于真实路面，M198/M584 山区段原始坡度出现 20–56%（M288 只有 10 段短尖峰、最大 18.6%）。HUD 读的是**有界显示剖面**：在 |Δ高程/10 m| ≤ 1.2 m（12%）约束下、尽量贴近平滑 DEM 的拟合；原始 `slopePercent` 与未限幅分布仍完整保存在 pack 与 `data/slope-audit.json`，不静默丢弃。**来源与提示**：HUD 注记「高程：Copernicus DEM 30m (DSM) · 由 DEM 推算，非实测纵断面」。
- **只显示，不接物理**：仿真、车速、悬挂、刹车都没读坡度；本版只加 `src/slope.ts` 的查表/格式化（O(1)）与 HUD 文本。
- **实测（原始平滑 DEM 坡度，每 10 m）**：

| 线路 | 采样 | ≤3% | ≤5% | p95 | 原始最大 | 显示层限幅样本/区段 |
|---|---:|---:|---:|---:|---:|---:|
| M288 去程 | 1,585 | 71% | 86% | 5.7% | 18.5% | 23 / 10 |
| M288 回程 | 1,629 | 70% | 86% | 6.5% | 18.6% | 25 / 10 |
| M198 去程 | 2,892 | 67% | 81% | 8.3% | 49.7% | 171 / 43 |
| M198 回程 | 3,029 | 68% | 82% | 7.8% | 44.2% | 169 / 46 |
| M584 去程 | 2,866 | 77% | 89% | 5.9% | 39.7% | 85 / 22 |
| M584 回程 | 2,754 | 76% | 90% | 4.7% | 56.2% | 56 / 16 |

- 分布直方图（−12% 到 +12%，边缘桶吸收越界值）在 `data/slope-audit.json` 的 `histogram` 与 `displayHistogram`；M288 的 0–3% 占比符合预期，M198/M584 的超限集中在坂澜大道/坂银大道/五和大道/环城东路的山体与跨线桥段。
- **断言**：`tests/slope.test.ts`（6 条线：每 10 m 有值、raw/smooth/slope/display 等长且无 NaN、平滑值=5 点滑动平均、显示坡度 ≤12%、审计直方图计数=采样数、`slopeAt` 两端钳制、格式化）；`tests/slope-059.spec.ts`（真实构建 shell：6 条线 × 3 个里程 HUD 数值与 pack 一致、标题含 Copernicus DEM 30m (DSM) 与非实测纵断面、1280/390 截图、HUD 不溢出）。
- **低帧率/卡顿**：坡度查表是 O(1) 二分/索引，HUD 文本随既有 80 ms 节流路径更新；`low-fps-0410.test.ts` 0.1 s 步进复跑通过。DEM 读取与插值只在构建期，不在运行时。
- **证据**：`BUS_EVIDENCE_DIR` 下 `slope-hud-1280.png`、`slope-hud-390.png`、`slope-samples.json`（本轮本机在 `test-results/bus-059-slope/`）。
- **重建**：`node scripts/build-slope.mjs`（DEM 缺省读 `/tmp/copernicus-N22E114.tif`，不存在则从上面的 URL 下载；可用 `COP_DEM` 指定）。

## 0.4.16：道路名称标注（W59 第二件）

- **只标真名主路**：标签来自 0.4.15 的 `<line>-road-names.json`，只收 `rank ≤ 2`（primary / secondary / tertiary，trunk/motorway 同归 1）且有 OSM `name` 的连续同一道路；同一路名在 OSM 里被拆成多条 way 时只标一次。无名路、residential/unclassified/service（rank 9）与短于 60 m 的 way 一律不标——宁缺勿滥。
- **版面**：标签是 HUD 层 DOM（不是贴图），字号 12 px（390 宽同样 12 px），按里程淡入（25–60 m）淡出（180–240 m），琥珀色左边条与青色地标标签区分。
- **共享额度**：地标 + 道路共用一个 `TOTAL_LABELS = 4` 的屏幕预算，其中地标 ≤3、道路 ≤3；互不重叠，也不压 HUD/底部控件。地标标签契约（≤3、≥12 px、只用地标名）不变。
- **节流**：标签 DOM 更新限制为 20 Hz（50 ms），选路只是对前方 ≤240 m 的少量 span 排序，不随帧率线性增长；3D 渲染仍按每帧。
- **断言**：`tests/road-labels.test.ts`（6 条线全量：所有被标路名都来自命名主路、≥3 条不同主路、合成用例验证无名/服务道/短 way 不标、同名只标一次、淡入淡出与上限）；`tests/road-labels-059.spec.ts`（真实构建 shell：6 条线各放到长主路前，投影标签只含命名主路、字体 ≥12 px、opacity ∈(0,1]、总标签 ≤4、道路 ≤3、不压 HUD/控件/彼此，1280/390 截图）。
- **实测**：6 条线各自至少 26 条不同命名主路进入标注池（M288 去程 26 / 回程 31 / M198 去/回 40+ / M584 去/回 40+）；同屏道路标签 1–3 个，总数不超过 4。
- **低帧率/卡顿**：0.1 s 步进（约 5 fps）的 `low-fps-0410.test.ts` 复跑通过；标签更新被 20 Hz 节流，单次最多 4 个 DOM 标签，比原每帧地标更新更省。
- **证据**：`BUS_EVIDENCE_DIR` 下 `road-labels-<line>.png`、`road-labels-m198-1280.png`、`road-labels-m198-390.png`（本轮本机在 `test-results/bus-059-road-labels/`）。

## 0.4.15：HUD 当前路名（W59 第一件）

- **数据**：`scripts/build-road-names.mjs` 用与 `build-packs.mjs` 完全相同的路网、连接段和匹配参数重算 6 条线，把「连续同一 OSM way」的里程区间与其 `name` 写成 `public/packs/<line>-road-names.json`。写盘前逐点比对重算车道与已发布 route：长度差 ≤0.5 m、每个顶点 ≤0.01 m，否则硬失败——路名只能描述车实际走的那条路。运行时只读冻结包，不访问 OSM。
- **HUD**：路名放在「当前站」格内（不新增 HUD 行，桌面 12 px / 390 宽 11 px），按当前里程二分查表；切线路、切方向、任意跳点、手动驾驶都用同一个 `roadNameAt()`。OSM 无名 way 显示「无名路段」，下一个区段必须替换文本，不允许沿用上一个路名。
- **断言**：`tests/road-names.test.ts`（6 条线：包连续、`wayId ⊆ route.wayIds`、边界取下一段、无名返回 null、每 10 m 非空率 ≥90%，失败打印无效区段）；`tests/road-names-059.spec.ts`（真实构建 shell：6 条线 × 3 个里程 HUD 文本/wayId 与包一致、三条线去/回切换、手动模式连续 4 步、1280/390 截图）。
- **实测（每 10 m，采样整条匹配车道 0–totalM）**：

| 线路 | 采样点 | 有名占比 | 无名连续区段（里程 m · wayId） |
|---|---:|---:|---|
| M288 去程 | 1,585 | 99.05% | 0–80 · 1062096247；7470–7520 · 730435933 |
| M288 回程 | 1,629 | 97.54% | 850–910 · 1239573681；1420–1480 · 779736116；6360–6400 · 1350419821；9550–9640 · 1451079939；15050–15060 · 995216090,995216091；16200–16280 · 1062096247 |
| M198 去程 | 2,892 | 95.33% | 2540–2630 · 495639374；4070–4120 · 979775109；10270–10660 · 1272661706；12940–12990 · 1068798219；23950–24270 · 794405940；24490–24740 · 796891099,797641289；26260–26390 · 771790239 |
| M198 回程 | 3,029 | 95.68% | 2370–2450 · 996321299；2640–2800 · 96934588,1337092548,1337092546,777388197；6960–7290 · 724737813,797641287；7460–7750 · 794405941；19320–19380 · 1451079909；20020–20170 · 534700508；25720–25760 · 779735037；26780–26830 · 779735014；28160–28220 · 979781207 |
| M584 去程 | 2,866 | 94.17% | 11280–11330 · 730435937；14230–15040 · 1068798227,1068798216；16720–16800 · 776892291；25100–25420 · 794405940；25640–25890 · 796891099,797641289；28550–28650 · 996003356 |
| M584 回程 | 2,754 | 94.88% | 2880–3200 · 724737813,797641287；3380–3660 · 794405941；11020–11110 · 733419322；13590–14140 · 989904838,1068798211；17470–17530 · 730435934；23800–23850 · 981897923 |

- **无名区段性质**：全部是 OSM 本身没有 `name` 的 `*_link` /服务道短段（最长 M584 14,230–15,040 m 的 810 m，`secondary`+`primary_link`）；不是匹配失败或取不到 OSM 名字。机器可读结果：[`data/road-name-audit.json`](./data/road-name-audit.json)。
- **低帧率/卡顿**：HUD 每 80 ms 才刷新一次，路名查询是对 ≤699 段的二分查找（微秒级）；`low-fps-0410.test.ts` 的 0.1 s 步进用例复跑通过。渲染侧本版没有新增每帧几何。
- **证据**：`BUS_EVIDENCE_DIR` 下 `road-name-hud-1280.png` / `road-name-hud-390.png` / `road-name-manual-1280.png` / `road-name-samples.json`（本轮本机在 `test-results/bus-059-road-name/`）。
- **重建**：`node scripts/build-road-names.mjs`（可加 `--group m288|longgang` 局部跑）；审计哈希覆盖 `public/packs/*.json`，新增包后按既有流程重跑 `MAP_AUDIT=1`。

## 0.4.12：切画质不再把车体涂装退回 M288

- 根因：`scene.setQuality()` 重建车体时调用 `buildK8Bus(level)`，**没有把当前线路的 livery 传回去**，所以任意一次画质切换都会把车头/车尾路牌、侧牌、车牌恢复成默认 M288 涂装；构造时传了（只有重建路径漏了）。
- 修法：场景保存构造时的 livery，`setQuality()` 及任何重建车体的路径都用同一份；`buildK8Bus` 把实际涂装写进 `root.userData.livery`，`scene.diagnostics().busLivery` 读**实际构建结果**而不是存储字段——这样以后重建再漏传会直接被断言抓住。
- 断言：`tests/livery.test.ts`（M584/M198/默认 M288、跨画质一致）；`tests/ui-048.spec.ts` 新增真实构建 shell 用例：M584 回程切 medium→high 两次仍 M584，切回 M288 仍 M288，M198 切 medium→high 仍 M198，证据 `livery-switch.json`。

## 0.4.14：地下建筑不许压路 + 地上建筑压路清零 + 5 处缝隙归零（W48 第一批）

按 2026-12-01 走廊审计报告的「第一批」，只改渲染与建筑/路面逻辑 + 审计/门禁，不动路线数据、站点表、手感/动力学：

- **A. 地下建筑不许压路、不许画成地面建筑**。两处成因一起收：`build-driving.mjs` 的 `M288_LANDMARKS` 固定清单补 `isUndergroundBuilding` 过滤（坂田/贝尔路/华为/岗头/竹村 5 个 `location=underground, layer=-1` 的车站在 OSM 里只有地下体块），`GROUPS.m288.dataQuality.skipUndergroundBuildings = true`（雪象/茜坑/坂田北等普通地下站也不再进 chunk building）。地下 footprint 压路：**30,085 ㎡（线路 12,017 ㎡）→ 0**；M288 地标因此由 9 个降为 4 个（只剩地上建筑），0.4.10 的「每条线 ≥5 个命名地标」当时在 M288 降为 ≥3；**0.4.19 已从 OSM 补回 4 个真实地上建筑，两向各 8 个，恢复 ≥5**（UI 契约里标签仍 ≤3 个）。
- **B. 地上建筑压路清零**。做法是在数据构建期把 **footprint 与路面求交、按交集从 footprint 里扣掉**（不是整栋不画，也不是把楼缩小一圈）：
  - `scripts/road-surface.mjs`：把「路面该怎么画」抽成一份纯 JS 计划，渲染器 `src/road-details.ts` 与构建脚本共用；重构后用 `collectChunkSurfacePieces` 对 **683 个 chunk 逐块比对，记录的面片（种类/wayId/高度/坐标/顺序）字节级一致**。
  - `scripts/polygon-clip.mjs`：精确多边形差集。路口 fan 是星形不是凸多边形，先拆成凸片再扣（否则只扣掉「核」，楔形残留）；`tests/polygon-clip.test.ts` 9 个用例（含随机 120 轮「扣完不得再压路」性质测试）。
  - `scripts/build-packs.mjs`：把全走廊（不只是本 chunk）的沥青多边形建成 20 m 索引，逐栋扣；1,384（M288）+ 1,834（Longgang）个 footprint 被部分裁切，**0 栋整栋删除**。地上建筑压路：**18,344 ㎡ / 532 对 → 0**。
- **C. 5 处缝隙归零**。成因是**横断面最外侧采样点落在路缘/修剪后的路口角外侧 0.01–0.05 m**（0.4.19 用 0.01 m 步进实测；0.4.14 当时粗测写的 0.02–0.13 m），中心线覆盖一直 100%，不是路面有洞；按「缝隙 >0.1 m」同口径，缺失采样点先向中心线回探 0.1 m 再判定：**5 → 0**，高差仍 0、最大 8.4 mm。逐处坐标/里程/距离与同机位截图见 [`docs/bus-map-audit/gap-evidence-2026-12-01.md`](../../docs/bus-map-audit/gap-evidence-2026-12-01.md)。
- **D. 3 处孤立沥青**不改，按 OSM 数据事实登记到阈值白名单（wayId + 坐标 + 理由），多一处或白名单留僵尸条目都会红。
- **门禁**：`docs/bus-map-audit/audit-thresholds.json`（`status: approved`，`audit` 指向被强制的那份报告）→ `npm run check:map-audit -w @carrick/game-bus-sim`（等价 `npx vitest run games/bus-sim/tests/map-audit-gate.test.ts`）。CI 的 bus-sim cell 会跑该 workspace 的全部 vitest（含这条门禁），阈值超限、输入哈希变旧或白名单留僵尸条目都会红；不拿旧数蒙混。
- **断言**：`tests/building-carve.test.ts`（pack 级：无地下 footprint、无 footprint 压路、地标全在地上）、`tests/road-surface-plan.test.ts`（渲染器与构建脚本同一份高度表/同一份面片）、`tests/map-audit-gate.test.ts`（阈值 + 白名单 + 输入哈希）。

## 走廊地图建模合理性审计（W48 后 · 0.4.14 基线）

七项机器审计 + 3 处白名单，覆盖 6 条线两侧 400 m 走廊（M288/M198/M584 × 去/回）：**2,927 条可行驶 way / 843.1 km / 82,902 个 10 m 采样点**。

- 报告：[`docs/bus-map-audit/audit-0.4.14.md`](../../docs/bus-map-audit/audit-0.4.14.md)；机器可读：[`audit-0.4.14.json`](../../docs/bus-map-audit/audit-0.4.14.json)；改前基线：[`audit-0.4.12.md`](../../docs/bus-map-audit/audit-0.4.12.md)。
- 阈值：[`audit-thresholds.json`](../../docs/bus-map-audit/audit-thresholds.json)（`status: approved`，含孤立沥青白名单）。
- **PR / 分支只跑抽样版**：`games/bus-sim/tests/map-audit-sample.test.ts` —— 同一套 `runGeometryAudit`，每 500 m 一点、每 250 m 一个横断面（约 3,200 点，本机 16 s，预算 60 s），断言已拍板阈值；它随 bus-sim 单元的常规 vitest 跑，**不进浏览器/共享套件**。
- **快速门禁**：`npm run check:map-audit -w @carrick/game-bus-sim`（`map-audit-gate.test.ts` + 上面的抽样版；校验已提交 JSON 的结构、冻结输入哈希、全部阈值与白名单）。
- **全量审计：夜间 workflow 跑，PR 不跑也不等**：`.github/workflows/map-audit-nightly.yml`（`schedule: 17 18 * * *` = 每天 02:17 北京时间，`workflow_dispatch` 仅用于手动实测/重跑）依次执行 `npm run build:shell`、`npm run build:game -- bus-sim`、`MAP_AUDIT=1 npx playwright test games/bus-sim/tests/map-audit.spec.ts`，最后 `MAP_AUDIT_REPORT=audit-<version>.json npx vitest run games/bus-sim/tests/map-audit-gate.test.ts` 把审批阈值强制在**本次新生成**的报告上（不是提交里的旧快照）。本地等价：`npm run build` → `MAP_AUDIT=1 npx playwright test games/bus-sim/tests/map-audit.spec.ts`（含 15 张抽检 + 5 张「坂雪岗大道」回归机位，默认写 `/root/bus-map-audit-evidence/`）。`map-audit.spec.ts` 由 `MAP_AUDIT` 开关控制，**别把它加回 PR/共享浏览器套件**（曾经导致 shared suite 触到 70 分钟步进超时）；main push 也只跑抽样版。
- **夜间审计失败 = 需要人处理**：失败时 run 页的 job summary 会列出全部 13 项阈值与「哪一项超、超多少」，同时打 `::error::` annotation；因为 GitHub 没有改已跑完 run 标题的接口，失败还会自动开一条**标题就是失败摘要**的红色告警 run（例如「❌ 夜间审计失败：缝隙 >0.1 m 5 个（限 0 个）」）。**谁来看：大肥鱼在每日检查里看这一条**（CI 结论进活动采集），不靠人盯 Actions 页面；看到红色标题就按摘要里超阈值的项去查 `docs/bus-map-audit/audit-<version>.json` 或当天 artifact。

| 项目 | 0.4.12 | 0.4.14 |
|---|---|---|
| 表面覆盖 / 完全缺失 way | 100% / 0 条 | **100% / 0 条** |
| 可见覆盖 | 99.37% | **99.98%** |
| 严格凭空造路 / 已登记补线 footprint | 0 ㎡ / 543 ㎡ | **0 ㎡ / 543 ㎡** |
| 宽度偏差 >20% | 0 条 | **0 条** |
| 高差 >1 cm / 缝隙 >0.1 m | 0 / 5 个横断面 | **0 / 0** |
| 孤立人行道 / 孤立沥青（白名单） | 0 / 3 | **0 / 3** |
| 地上建筑压路 / 地下建筑压路（线路内） | 18,344 ㎡ / 30,085 ㎡（12,017） | **0 ㎡ / 0 ㎡（0）** |
| 路口接入 <3 臂 | 0 个 | **0 个** |

## 0.4.11：孤立铺装碎片清零 + 皇庭广场场站结构可读

### A. 孤立铺装碎片（M584 回程 市健研中心 右侧）

- 根因：站台面深 **2.2–2.4 m**（总站 2.8+），而人行道带宽只有 **1.35–1.9 m**（low 档 / tertiary、residential），
  站台从路缘向外放，外沿有 **0.5–0.9 m** 直接站在草地上、没有路缘——从路上看就是一块浅灰板子浮在草上。
  0.4.10 的站台只修了「底边贴路面」，没管横向外沿。
- 修法：每个站台加一层**站台铺装 apron**（人行道材质，从路缘一直盖到平台外沿再外扩 0.25 m，高度 0.16 m）
  和 **3 段站台铺装路缘**（外沿 + 两端，竖直 0.16 m），平台始终落在连续铺装上。
- 断言：
  - `stop-body.test.ts`：6 条线 × 全部站 × 4 档画质，apron 深度 ≥ 平台深度 +0.2 m、长度 ≥ 平台长度 +0.4 m、高度低于平台面；
    并断言数据里确实存在「平台深于人行道」的 overhang 场景（不是空修）。
  - `pavement-0411.test.ts`：6 条线全量扫描人行道面片，**0 个孤立碎片**（面片边缘 0.2 m 内必须接到沥青/路缘/相邻铺装），
    失败输出坐标；6 条线合计约 10 s。
  - `terminal-0411.spec.ts`：真实构建 shell 里 M584 回程 市健研中心，`stopAudit()` 每个已加载站
    `站台铺装 ≥1`、`站台铺装路缘 ≥3`、平台底高 = 路面高。
- 说明：6 条线的「完全孤立」人行道面片在 0.4.10 扫描结果为 0；现场那几块浅灰板子的共同成因是站台外沿压在草地上，
  现在由 apron + 路缘覆盖。

### B. 皇庭广场架空层场站结构可读

- 0.4.10 的顶板是一整块 120×62 m 灰板，跟车相机（6 m）只看得到顶面，读不出「顶棚 + 发车位 + 停车位」。
- 0.4.11：顶棚拆成 **3 段屋面板** + **10 m 靠路缘开敞带**（保留梁柱，仍读作架空层）+ **2 条采光带（玻璃，位于发车位与停车位正上方）**；
  新增 **8 根顶棚梁**、**场站站名**牌、前沿檐口移到实屋顶边。事实参数（7,215.52 ㎡ / 4.3 m / 7 发车位 / 16 停车位 / 东侧站台）未改。
- 机器可读断言（`terminal.test.ts` + `terminal-0411.spec.ts`）：
  **`场站顶棚`=1（分组）、顶棚梁 ≥6、场站天窗=2、场站站名=1、发车位标线=7、停车位=16、檐口 ≥4**；
  `terminalReadability()` 用真实跟随相机（车后 15 m、右 1.9 m、高 6 m）与总览相机做遮挡几何：
  **跟车可见发车位 ≥4；总览可见发车位 ≥4、停车位 ≥6；顶棚前沿可见**。
- 截图：`after-terminal-entry.png`（半俯视，看到梁柱、开敞带、站台与标线）、`after-terminal-top.png`（剖视俯视，7 发车位/16 停车位）。

## 0.4.10：站台形体、地标标注、Esc 边界（A 组收尾）

- **站台形体**：每一档画质都有可辨认的站台——站台面底边贴路面（不再浮空 6 cm）、顶棚（2 或 4 根立柱落到站台面）、站牌、候车座椅；总站（名字以「总站 / 首末站 / 公交场站」结尾）站台加长加宽、顶棚更大、站牌带「总站」。M198 回程皇庭广场首站仍由架空层场站承担，不重复建路边站台。`stopAudit()` 返回已加载站点的部件计数、站台底高与立柱落地数。
- **地标标注**：只用 `driving.landmarks` 里 OSM 有名字的地标；同屏最多 3 个、字号 ≥12 px（含 390 宽）、与 HUD/控件相交时不显示。
- **Esc 边界**：自动/手动 × 跟车/街旁、390 宽、焦点停在按钮上都能暂停/继续；shell 覆盖层打开时 Esc 归覆盖层，不切换游戏暂停。
- **低帧率边界**：dt 钳到 0.1 s（约 5 fps）下加速/巡航/制动/悬挂不发散，pitch ≤1.5°、heave 收敛。
- **门禁**：`stop-body.test.ts`（6 线 × 全部站 × 4 档画质）、`stops-0410.spec.ts`（真实构建 shell 抽检总站/路边站/场站首站）、`landmarks-0410.test.ts`（每线 ≥5 个具名地标）、`ui-048.spec.ts`（Esc 390/覆盖层、地标 ≤3 且 ≥12 px）、`low-fps-0410.test.ts`。

## 0.4.9：刹车更跟脚、起步更快、加速点头减半（C6/C9）

| 项目 | 0.4.8 实测 | 0.4.9 实测 | 门禁 / 口径 |
|---|---:|---:|---|
| 0–50 km/h 加速 | 12.91 s | **10.59 s** | 8.5–11 s；手动满油门，仿真步进 0.01 s |
| 60→0 km/h 制动 | 30.88 m / 3.52 s | **29.03 m / 3.41 s** | 26–32 m / 3.0–3.8 s；满踏板 |
| 制动前 0.3 s 平均减速度 | 1.99 m/s² | **3.84 m/s²** | ≥3.0 m/s²；满踏板从 60 km/h |
| 0–50 km/h 俯仰峰值 | 0.98° | **0.53°** | ≤1.5°；比 0.4.8 约减半 |
| 69→0 km/h 制动 | 40.02 m / 4.01 s | **37.90 m / 3.90 s** | 32–45 m / 3.0–4.5 s；公告极速 69 km/h |

- **100→0 无法实测**：公告最高车速 69 km/h，仿真到不了 100；按 60→0 实测平均减速度用 v² 外推约 **79 m**，标注「外推」，不进 CI 门禁。
- 参数：驱动包线 152 kW / 起步 1.55 m/s² → **185 kW / 1.8 m/s²**；制动踏板建立速率 3.2/s → **7/s**，出死区减速度 0.25 → **0.9 m/s²**，非线性指数 1.55 → **1.25**；最大常用制动仍 **4.85 m/s²**（推定，公交全力制动量级）。俯仰增益 0.012 → **0.0055 rad/(m/s²)**，最大点头仍 0.045 rad（2.6°）留给制动。
- 60→0 的 29 m 是**满踏板全力制动**（平均 4.8 m/s²，公交紧急/全力制动量级：理论 28.6 m + 踏板建立）；同一踏板模型轻踩 0.5 时约 2.8 m/s²，对应约 55 m，属常用制动。公告未给制动减速度，以上为推定。
- 0.4.3 的 0.1 s 帧子步回归、0.4.2 的 heave 收敛、门联锁/站内停靠全部保留；车轮不抱死（制动锁止在 0.015 m/s 停止，不反转）。

## 0.4.6：皇庭广场架空层场站 + 车厢内饰

### A. 皇庭广场公交首末站（M198 回程首站）

站点坐标来自冻结高德数据（`BV09298366`，冻结点距车道中心 22.8 m，本身就在场站里）。
只有 **M198 回程**（皇庭广场公交首末站 → 山厦路口）的第一个站会建这座场站，其他线路不受影响；
线路与站点里程没有改动。

| 参数 | 取值 | 来源 / 性质 |
|---|---:|---|
| 站场类型 | 架空层公交场站 | 深圳交通百科：公交场站，皇庭广场北侧架空层；深圳阳光采购平台 2025-04-25 改造招标：福华路与福田中心五路路口西南侧架空层 |
| 占地 | 7,215.52 ㎡（新闻 7,216 ㎡） | 深圳交通百科 / 深圳新闻网 2019-04-19 |
| 净高 | 4.3 m | 深圳交通百科（限高 4.3 m） |
| 发车位 | 7 个，纵列分布 | 深圳交通百科 |
| 停车位 | 16 个 | 深圳新闻网 2019-04-19 |
| M198 站台 | 东侧站台 | 深圳交通百科 |

- 来源性质：**交通百科 / 新闻 / 招标公告，不是政府开放数据**（政府数据集里没有站台类型字段）。
- 建模取值：顶板投影 120 m × 62 m = **7,440 ㎡**（比 7,215.52 多 +3.1%，空间尺度上的显式推定）；
  净高 4.3 m（顶板底），顶板上加女儿墙/檐口与 3 处屋顶设备，避免读成一块悬空板。
- 布局：东侧站台 30 m × 26 m（0.34 m 高，路口侧）；站台外侧 7 个 3.5 m × 14 m 纵列发车位；
  再外侧 2 排 × 8 个 2.8 m × 6 m 停车位；场站地面、12 根立柱、背墙。
- 该 footprint 与一块 OSM 9 m 高的裙楼体块重叠：建场景时**在 footprint 内清掉这块体块**，
  否则场站会被埋在不透明盒子里（这是「架空层」在低模里的表达，不是删建筑数据；只影响 M198 回程场景）。
- 断言（`terminal.test.ts` + `terminal-interior.spec.ts`）：`场站顶棚`=1、`发车位标线`=7、
  `停车位`=16、`东侧站台`=1、立柱 ≥8；上客点在场台多边形内且离车道中心线 **3.12 m > 1.75 m 半宽**；
  冻结站点在 footprint 内、也在站台多边形内。证据：`terminal-cutaway-top.png`（剖视俯视，顶板隐藏）、
  `terminal-street-entry.png`（路口看向架空层）、`terminal-follow.png`。

### B. 车厢内饰（开门不再一片黑）

- 0.4.2 用门洞内侧暗腔挡住空车厢；0.4.5 把它换成真实内饰：地板、16 个座椅（2+2 布置，门侧让开两个门洞）、
  8 根扶手立杆、2 根扶手横杆、车顶内饰、两侧侧窗内壁、前部线路牌 + 牌屏、前门内侧刷卡机。
  内饰全部标记 `userData.interior`，低多边形，只在车体内部。
- 断言（`interior.test.ts` + `terminal-interior.spec.ts`）：门开 72° 后内饰件数量不变；`interiorAudit()`
  隐藏车身与整个世界，仅从车门侧正交渲染内饰：**非背景像素占投影车体框 37.13%**（门禁 ≥12%），
  152,770 / 411,445 像素；同时按 object 名称断言座椅 ≥8、立杆 ≥4、横杆 ≥1、地板=1、侧窗内壁=2、
  前部线路牌=1、刷卡机=1。证据：`cabin-door-open.png`（车门外看进去）、`cabin-isolated.png`（隔离渲染）。
- 既有的 0.4.4 5 m 横断面、0.3.1 50 m 覆盖、0.3.4 10 m 引导线、0.3.5 逐帧加载门禁全部复跑。

## 0.4.4：路面几何修复（D7）

舰长原话「右转车道变成碎片放在主干道上了」，地点 M198 回程 岗厦地铁站附近。

### 根因（三条，都是几何层，不是贴图/绘制顺序）
1. **渠化段被当成普通道路**：`primary_link`/`secondary_link` 在 `HIGHWAY_RANK` 里没有条目，落到默认 rank 0 再减 1，比主线低 4.5 mm；同时 `SIDEWALK_HIGHWAYS` 把 link 也算人行道，于是 3.5 m 的右转车道两侧各长出 1.6 m 人行道——浅色板子被画到主路上。
2. **500 m 分块按中点归档**：一条长路段只按中点塞进一个 chunk，最多 250 m 车身落在邻块，而邻块的人行道构建看不到这条路，裁剪不了跨界人行道 → 长条浅色板横穿主路（M288 8,435 m、M584 11,855 m）。
3. **路口面片有洞**：路口 fan 是按裁剪后 stub 角点的弦多边形，弦与真实路缘之间可能露草；2-end 折角只补一个低 0.7 mm 的圆盘，覆盖不到远处缝隙（M288 1,210 / 13,355 m）。

### 改法
- link 道路等级并入父级（`primary_link`=primary 等），与人行道集合解耦：渠化段不再有人行道/路缘，且与主路同平面。
- `build-packs.mjs` 按 500 m 边界**切分路段**（Liang–Barsky），每块只含自己的部分；人行道构建再用本块沥青做「双向裁剪」：采样点落进沥青、沥青角点落进人行道、或两者边相交，整片丢弃；人行道条带同时裁到本块矩形，防止跨块溢出。
- 每个路口在 fan 下加一张半径 = 最大半宽 + 0.6 m 的**沥青安全盘**，2-end 折角圆盘同样加 0.6 m：弦多边形的洞由安全盘补沥青，不再露草。
- 人行道在路口端头多退 1.2 m（原 0.25 m），消除端头斜角插进车道。

### 门禁（进 CI）
`tests/road-surface.test.ts` + `tests/surface-audit.ts`：沿 6 个线路/方向组合每 **5 m** 取横断面（车道半宽 1.2 m、每 0.2 m 一个采样点），断言：
- 车道内路面覆盖连续（缝隙 > 0.1 m 才算失败，允许 3 cm/10 cm 探针）；
- 重叠面片高差 ≤ 1 cm；
- 车道内不得出现人行道/路缘面片（含跨块、斜穿）；
- 失败输出里程、x/y、wayId 与数值。6 组合实测 0 失败，全跑约 60 s。

改前同机位：见 `/root/bus-044-evidence/before-*.png`；改后：`after-*.png`。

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
- 断言：`tests/simulation.test.ts` 的「K8 body heave」四条（巡航 std、停车收敛、刹车瞬态、10 fps 帧上限稳定性），修前数字写在测试注释里。
- **本批补的数值稳定性 bug**：0.4.2 批1 的悬挂用单步显式积分，在 shell 的 0.1 s 帧上限下会发散（实测 6 s 内车身偏移 +2 m → −38 m → +250 km，车身直接飞出镜头）；现按 60 Hz 子步积分，`tests/simulation.test.ts` 新增 200×0.1 s 的自动起步用例，峰值 |heave| < 0.25 m、末值 < 0.1 m。

## 0.4.3：三条线双向（去程 / 回程，6 个组合）

M288 / M198 / M584 各自支持两个方向，页面可切；两个方向各用各的冻结 busline，独立跑归一化 → OSM 匹配 → 路线/行车包，**不镜像**。第一批是 0.4.2；本批改的是运行时数据，按 CI 版本门禁升到 0.4.3，仍攒批发布、本批不单独发版。

| 组合 | 站数 | 冻结里程 | 吸附里程 | 偏差 |
|---|---:|---:|---:|---:|
| m288 去程 坂田旭景佳园总站 → 文澜有轨电车站 | 31 | 15.668 km | 15.752 km | +0.54% |
| m288 回程 文澜有轨电车站 → 坂田旭景佳园总站 | 30 | 16.157 km | 16.236 km | +0.49% |
| m198 去程 平湖任屋村总站 → 上海宾馆西2 | 32 | 28.857 km | 28.865 km | +0.03% |
| m198 回程 皇庭广场公交首末站 → 山厦路口 | 29 | 30.153 km | 30.196 km | +0.14% |
| m584 去程 观景路中 → 科学馆地铁公交接驳站 | 33 | 28.403 km | 28.596 km | +0.68% |
| m584 回程 科学馆地铁站 → 观景路中 | 34 | 27.501 km | 27.428 km | −0.27% |

- 数据：每线一份冻结快照里本来就含两个方向的 busline；`scripts/lines.mjs` 按起终点名各选一条，产出 6 份 normalized / route / driving / manifest。M288 去程的 route/driving 与 0.4.1 **逐字节相同**（573 点、50 way、15.752 km），chunk 仍是 266 块。
- 共线：按冻结折线，m198 去程与 m584 去程有 **169 个 4 位小数重合点**（0.4.0 用的反方向只有 5 个，所以那版报「无共线」是错的）。OSM 里两条走廊仍映射成独立单行车道，way-id 交集为 0；共用的是**空间 chunk 池**——长龙岗 4 个方向共用一套 408 块 / 8,739,785 B（0.4.1 的 383 块全部保留，新增 25 块只覆盖回程端点，649 个旧 chunk 逐块核对：0 条道路段丢失，建筑只增不减）。
- 匹配修正（都有记录）：① 高德折线在路口切角，改用 ±2 点平滑航向，M288 回程偏差 5.8%→0.49%，M288 去程路线逐字节不变；② 去掉 A→B→A 的折返尖刺（M584 回程在银湖走了 12 m 支路又退回，车心偏出车道 4.4 m）；③ M198 去程在平湖任屋村总站出场缺可行驶连接，按高德线补 50 m `amap-inferred` 连接段，去掉 1.26 km 绕行。
- 入口：`/?line=<组合>#/bus-sim`（如 `m198-inbound`）与预览路径 `/bus/<组合>`；页内 HUD 线路按钮旁新增「去程 / 回程」切换，切换就地重载，不刷新页面。
- 断言：`tests/lines.test.ts` 6 个组合逐站比对冻结站名/顺序、里程偏差 ≤3%、10 m 引导线 100%、车心在车道内；`tests/route-alignment.test.ts` 6 个组合每 50 m 车心在匹配车道内；`tests/game.spec.ts` 覆盖 5 个非默认组合的真实渲染引导线/路面采样（M288 去程由专门用例覆盖），并实测线路→方向→线路的切换；`tests/loading.spec.ts` 冷启动逐帧门禁扩到 5 个组合（新增 m288 回程、m198 回程）。

### 证据
`/root/bus-042-evidence/`：`bus-k8-side-view.png`（车门右侧）、`bus-k8-side-far.png`（非车门侧）、`bus-k8-side-open.png`（开门 72°）、`lights-stages.json`、`heave-before.json` / `heave-after.json`、`production-042-lights.png`（构建 shell 内实拍的灯光/车门断言画面）。

## 0.4.1：跟车镜头与帧率无关（生产回归）

0.4.0 的发布外壳（shell）在 `game.draw()` 里把 `dt=0` 传给场景，跟车相机的平滑因子变成每帧 0.6%；帧率越低镜头落后越多。软件渲染（SwiftShader，13 fps）下自动开 60 s 后镜头已在车后 **95.4 m**，本地预览走的是真实 dt 所以看不出来。

- 修复：`game.draw()` 把真实帧间隔 `this.rawDt` 同时作为相机 dt 传给 `scene.render()`；模拟步进、视图切换、自由环视与停站逻辑不变，首帧/tab 恢复时用合法帧间隔，复位仍走 `dt=1` 吸附。
- 平滑因子抽成纯函数 `src/camera.ts`（`chaseSmoothing` / `aimSmoothing`），单测断言 `dt=0` 不收敛、`dt>0` 时 1 s 内收敛到 5% 以内。
- 机器断言：`scene.diagnostics().camera` 暴露 `view / frameDeltaSeconds / distanceToBusMeters / position`；`tests/game.spec.ts` 在真实构建 shell 里自动开 15 s 后断言 `frameDeltaSeconds > 0` 且 `distanceToBusMeters ≤ 40 m`（0.4.0 实测 95.4 m，本地 60 s）。
- 本地预览标题栏统一由 `src/line-title.ts` 的 `lineHeader()` 派生（document.title、副标题、stage aria、站序 aria），切换 M198/M584 不再可能残留 M288 文案。
- 证据：`/root/bus-041-evidence/`（修复前 60 s 截图与 camera 数值、修复后同场景）。


## 0.4.8：Esc 暂停 / 底部控件重做 / 地标文字（A 组）

- **Esc 暂停**：无 shell 覆盖层时，Esc 在跟车/街旁/总览与自动/手动下都切换暂停，焦点停在控件上时也生效；shell 覆盖层打开时 Esc 仍交给覆盖层关闭。`getDiagnostics()` 暴露 `paused`、`pauseSource`（`escape`/`button`）、`overlayOpen`。
- **底部控件**：只保留四组——开始/暂停、视角（跟车/街旁/总览）、驾驶模式（自动/手动）、画质；图标 + 短标签、44 px 触控、单行不换行；1280 与 390 宽均无横向溢出。复位移到 HUD 内小按钮（R 快捷键保留），手动挡的转向/油门/刹车与「遵守信号」作为手动模式下的独立一行，不占底部条。
- **地标文字**：只使用 `driving.landmarks` 里 OSM 有名字（`name`/`nameZh`）的地标；前方 320 m 内、视锥内的地标显示小标签，按距离淡出，靠近时更实；标签与 HUD/控件矩形相交时直接不显示，不移动 HUD。空名字地标跳过。
- 门禁：`tests/ui-048.spec.ts` 在真实构建 shell 里断言 Esc 在 4 种组合下冻结/恢复 `clockSeconds`、1280/390 无溢出且单行、6 条线各抽 3 个地标的标签文字都来自 OSM 名单且不遮 HUD。截图写 `BUS_EVIDENCE_DIR`。

## 0.4.7：行道树与路灯降密度（"宁缺勿滥"）

舰长原话：「如果不写实，则降低密度，起个装饰作用就好」「宁缺勿滥」。0.4.6 的 `high`
档在每条够宽的道路两侧各 24 m 放一棵树（`ultra` 16 m），树冠半径 1.4 m 却只离车道 1 m
左右，树冠直接压进车道——走廊读起来像森林。0.4.7 把家具改成"密度优先"：

| 道路等级 | 树间距 / 侧 | 灯间距 | 说明 |
|---|---:|---:|---|
| primary | 50 m，双侧 | 55 m，单侧交错 | 树冠 1.1 m，中心离车道边 1.26 m |
| secondary | 55 m，单侧 | 58 m，单侧交错 | 树冠 0.8 m，中心离边 0.92 m |
| tertiary / residential / living / unclassified | 不放树 | 70–80 m 单侧 | 渲染人行道 1.5–1.9 m，放树后净宽不足 1.2 m |

硬约束（`tests/street-furniture.test.ts` 对 6 条线全跑）：

- 树冠不进入车道（`offset − crown ≥ 0.05 m`），灯杆离车道边 ≥ 0.3 m；
- 树坑/灯杆之后的人行道净宽 ≥ **1.2 m**；
- 同一道路同一侧：树-树 ≥ 8 m、树-灯 ≥ 3 m、灯-灯 ≥ 15 m；全场景 1 m 内不许有重叠实例；
- 每公里上限按等级：primary 树 ≤44、灯 ≤20；secondary 树 ≤20、灯 ≤18；tertiary 灯 ≤16；
  residential/living/unclassified 灯 ≤14、树 0；
- 失败输出道路等级、坐标、类型、违规值与 run 内里程。

**实测降幅（`high` 档，全走廊分块统计 / 路线公里）**

| 线路 | 树 0.4.6 → 0.4.7 | 灯 0.4.6 → 0.4.7 |
|---|---:|---:|
| M288 去程 | 25,980（1,649/km）→ **5,613（356/km，−78%）** | 19,976（1,268/km）→ **3,566（226/km，−82%）** |
| M198 去程 | 34,770（1,205/km）→ **6,997（242/km，−80%）** | 26,504（918/km）→ **4,718（163/km，−82%）** |
| M584 去程 | 34,770（1,216/km）→ **6,997（245/km，−80%）** | 26,504（927/km）→ **4,718（165/km，−82%）** |

按道路等级的单公里密度（0.4.7 实测）：primary 树 30.8/km、灯 10/km；secondary 树 14.5/km、
灯 8.4/km；tertiary/residential 树 0、灯 8.4–11.2/km。

**OSM 真实节点**：用本机 Geofabrik 中国 PBF（`2026-11-29` 快照）扫三条线 50 m 缓冲：
`natural=tree` **0 个**、`highway=street_lamp` 只有 M288 沿線 22 个（30 m 内 19 个）。中国
OSM 几乎不标行道树/路灯，这些灯节点也不带人行道几何，按它们摆会违反 0.3 m 净距/1.2 m
净宽断言；因此全部家具为**按道路等级推定**（`source: 'inferred'`），不冒充实测。扫描记录：
`data/snapshots/osm/furniture-scan-summary.json`。

**实现位置**：`src/street-furniture.ts`（纯规划 + 审计，无 DOM）、`src/road-details.ts`
的 `buildFurniture()` 只消费规划结果（树冠几何同步缩小到 1.1/0.8 m，灯臂 1.2 m）。

## 0.4.0：M198 / M584 两条新线（W11）

> 0.4.2 更正：本节记的是 0.4.0 当时的实现。M198 那版选的是冻结快照里的反方向（皇庭广场→山厦路口，29 站），不是派单指定的平湖任屋村总站→上海宾馆西2（32 站）；因此本节「两线 way id 交集为 0 / 无共线走廊」的结论只在那个反方向下成立，正确方向有 169 个重合点。双向实现与更正见上节「0.4.2：三条线双向」。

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
| 制动减速包络 | 最大约 4.85 m/s²；踏板 0.5 约 2.8 m/s²；出死区 0.9 m/s²、建立 7/s（0.4.9） | 电回馈 + 气压制动的手感参数，推定；公告未给制动减速度 |
| 0–50 km/h | 约 10.6 s（0.4.9；门禁 8.5–11 s） | **可玩性标定，非公告值**：公告 90 kW 在 13.9 m/s 仅余约 6.4 kN，物理上要到约 25 s；为达到试玩要求的城巴起步水平，仿真使用独立驱动包线（0.4.9：185 kW / 起步 1.8 m/s²），制动与转向仍按大车手感 |
| 车门时间 | 开 0.85 s / 停 4 s / 关 1.05 s | 推定；仅用于本模拟，不是车辆实测 |

动力学不是按时间插值：自动和手动都使用同一套纵向力模型（电机功率/牵引上限、滚阻/风阻、制动死区与迟滞、转向角速度、侧倾/俯仰弹簧）。自动模式的目标速度来自站点制动曲线、路口/信号目标速度、路段限速和出站加速；手动模式由踏板/方向输入驱动。

公开来源：[工信部公告参数页](https://www.17vin.com/gonggao/72724/CK6100LGEV2.html)、[buses.cn 车型页](https://www.buses.cn/product/10244.html)、[深圳交通百科 CK6100LGEV2](https://sztrans.huijiwiki.com/wiki/CK6100LGEV2)。标「推定」的数值没有实测支撑，不能当作车辆实测。

## 路线与数据

运行时只读取 `public/packs/`，不访问高德/OSM/在线瓦片：

- `public/packs/lines.json`：三条线路的运行时注册表（默认 M288），每项指向自己的 manifest。
- `public/packs/m288-route.json`：原第一版冻结的高德→OSM 有向车道路径、31 站顺序与里程。v2 不改这个文件。
- `public/packs/m198-route.json`、`m584-route.json`：新增两线的有向车道路径、站点与补线连接段。
- `public/packs/lg-chunk-*.json`：M198/M584 共用的 500 m 分块（0.4.0 为 383 块 / 8,406,684 B；0.4.2 双向后为 408 块 / 8,739,785 B，见上节）。
- `public/packs/m198-manifest.json`、`m584-manifest.json`：两线的 manifest（同一套 chunk，各自的 route/driving）。
- `public/packs/driving.json`：v2 新增的派生数据：OSM 地标、信号灯位置、限速区间与推定配时依据。
- `public/packs/<line>-road-names.json`：0.4.15 新增的派生数据：每条线按里程连续的 OSM wayId、`name`、道路等级与起止里程（HUD 当前路名 + 后续道路标注共用）。
- `data/snapshots/amap/`：冻结高德去程原始/归一化快照。
- `data/snapshots/osm/m288-corridor.sqlite`：Geofabrik China 走廊库（M288，bbox 选择）。
- `data/snapshots/osm/longgang-corridor.sqlite`：M198+M584 共用的 700 m 缓冲走廊库（106,752 节点 / 11,831 way）。
- `data/snapshots/amap/m198-outbound.raw.json`、`m584-outbound.raw.json`：冻结高德快照，sha256 `f51748f45d95c953…` / `a1c49faa752451e0…`（与 `/root/projects/carrick-bus-routes/FREEZE.json` 一致）。

重建：

```bash
# M288（历史产物逐字节可复现）
node scripts/prepare-data.mjs --group m288 && node scripts/build-packs.mjs --group m288 && node scripts/build-driving.mjs --line m288 && node scripts/build-road-names.mjs --group m288
# M198/M584（共用走廊；需要本机 Geofabrik China PBF）
node scripts/prepare-data.mjs --group longgang && node scripts/build-packs.mjs --group longgang
for line in m198 m584; do node scripts/build-driving.mjs --line $line; done
node scripts/build-line-registry.mjs
node scripts/build-road-names.mjs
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
