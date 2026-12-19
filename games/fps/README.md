# Carrick FPS

当前版本 2.10.3

《Carrick FPS》延续同一张原创东岬港。单人游玩，其他席位由 AI 控制。大厅可选模式、阵营和难度，装备、设置、战绩和回放共用。三个装备栏各自保留选择。角色与阵营不限制配装。

## 版本规则

主版本只在引入重大新特性时提升。小功能升次版本，修复问题、音画调优和性能改进升修订号。以 2.1.0 为基准，小修复发布为 2.1.1，新增一般功能发布为 2.2.0。构建、测试和重新部署不改变游戏版本。

VERSION 是游戏版本的唯一来源。用 `node tools/version.mjs --patch` 或 `node tools/version.mjs --minor` 更新常规版本。重大特性发布时用 `--major-feature "重大特性名称"`。执行 `node tools/version.mjs --check` 可验证大厅、资源缓存标记和文档。历史开发编号沿用当时记录。

## 运行与测试

使用静态 HTTP 服务打开 dist 目录。游戏没有后端依赖，不使用远程素材。使用 Node.js 22 或更高版本执行 `node tools/verify.mjs` 检查资源、模块、回归和测试前后的完整性。安装测试依赖 node-web-audio-api 2.3.0 后运行 `node tools/verify.mjs --mix --report quality.json`，可一并检验离线声音链并记录文件清单。任何 art 二进制或音频资源变更之后应运行 `node tools/resources.mjs`。

## 2.10.3　慢网开局

- 大厅先显示约 32 KB 的同构图背景，高清图解码成功后再替换。慢速连接优先加载战场，省流量时保留小图。
- 三个开场模型包按字节分列、差分压缩。加上 17 张开场纹理，四个文件合计 984,471 字节。回归逐字节核对所选原始模型的顶点、索引和包围数据。武器库和战场可共用已加载的武器包。
- 音效包在连续 45 秒无传输进展或达到 10 分钟总时限时才超时。加载持续取得进展时，超过 75 秒也会继续。进场不等待音效或配乐。

## 2.10.2　首帧与配乐

- 大厅首次操作播放《雾港》的 10 秒片段，播完停下。点击曲名可停止或重播，手动选曲可听完整曲目。开场、关键时刻与结算使用 9 秒、12 秒和最多 8 秒的短配乐。自动播放不会请求整首音乐。进入对局会取消尚未完成的大厅播放。
- 大厅启动超过 3.2 秒、连接为 3G 或更慢、预估带宽不超过 5 Mbps 或开启省流量时，开局先取 4 个模型和纹理文件。保留所有可用装备、地图和动作。步兵、载具和配件先使用游戏已有的中低细节模型，音效先使用每个事件的一条录音，武器近景与高分辨率纹理按需补充。省流量时跳过自动精细化。普通连接仍使用完整模型、纹理及多样本音效。
- 压缩包的网格、纹理和短音频都来自本游戏的原始资源。更新资产时，在本目录先生成全量素材，再运行 `node tools/compact.mjs`（需 FFmpeg 和 libwebp、libmp3lame），然后运行 `node tools/resources.mjs`。回归会实际解码 17 个纹理层级，校验精简音效库的 103 个事件，在浏览器中覆盖配乐被挂起时的进场和自动片段的播放与停止。

## 2.10.1　作战简报

修复开局前没有玩家坐标时简报地图绘制中断的问题。四种模式的简报均可显示楼梯和地标，切换阵营后重新绘制。

## 2.10.0　屋顶通路与爆破配合

- 东库和西库各增加两条通往屋顶的外梯，途中设休息平台，屋顶布置机组和挡板。四条孤立长坡恢复为平路。降低建筑和货箱的色彩干扰，蓝青臂带标识队友，橙红臂带标识对手。
- [命中、击杀和受击方向](FEEDBACK.md)采用轻量动画。爆破显示血量，其他模式用视野边缘的呼吸变化表现伤势和自动恢复。
- 武器库、实战、重部署与回放共用三个槽位。旧档案保留两类副武器的偏好。旧配装若以狙击枪开局，转换后会把它放入 2 号位，否则沿用手枪。莫辛纳甘逐发装填速度提高 50%，常规配装逐发补满五发约 4.01 秒，机瞄空仓五发桥夹仍为 2.48 秒。
- 首次操作后大厅配乐流式播放一首。开场、关键时刻与结算分别使用最长 9、12、8 秒的片段。普通交火、暂停、重部署、装备页不持续播放配乐。
- 点击进入战场后并行获取渲染器、模拟模块与基础模型。武器近景按需加载。必需模型连续 45 秒无进展时允许重试，临时错误最多重试两次，合计上限 10 分钟。贴图连续 25 秒无进展降级为基础表面。音频加载独立于进场。

## 历史版本

### 2.9.1　弱网开局

浏览器排队期间，其他模型或贴图仍在下载时会延长等待时间。收到首批数据后，每个文件单独计时。模型连续 13 秒、贴图连续 8 秒没有进展时会中断，单个文件从请求开始最多等待 10 分钟。失败后可从大厅重新开局。保留本机缓存、画质选项和原有的缺失贴图降级。

### 2.9.0　占领与室内回廊

占领模式从东西两处集结区出发，同时争夺 A 西侧维修库、B 转运大厅、C 港务中心。双方都可占领和夺回任意据点。独占中立点 6 秒升旗，夺回敌方据点要先用 4 秒降旗。双方在圈内时冻结进度和产分，既有归属保留。每两秒按安全控制的据点数给全队加分。只有据点产生团队分，击杀不加分。先到 300 分或 8 分钟结束时领先的一方获胜，同分战平。

三栋建筑各有两座黄色踏边楼梯、二楼回廊、固定掩体及开放中庭。维修库与转运大厅还可从端墙窗口射向室外。上下层都能占点。按 M 可看楼梯位置，在楼内小地图自动放大，显示楼层。Tab 可查看占领次数。回廊同时在其他对局模式开放。

### 2.8.1　永久掩体

三个模式共用永久掩体。墙板、木箱、油桶不再受损，油桶不会殉爆。弹痕、火花和材质声音保留。AI 从门洞和侧路绕行。转运大厅的吊箱仍会落下，落地后一直留在原位。装甲车仍可被 RPG 击毁，残骸继续遮挡射线。

### 2.8.0　港区部署与作战反馈

- 东岬港扩为 216 × 460 米。六个区段各有两处集结区，离目标中心至少 55 米。两翼可以绕出调度楼与货场。测试覆盖 420 个出生位置、7,350 对敌我视线和永久掩体。
- 移除个人积分、等级与连分。普通命中显示短白线，致命命中收拢为铜红色标记，视线下方出现短暂金色徽记。队伍比分和增援规则保持不变。
- 阵亡后先播放倒地，再自动显示四栏配装、模型和配件。首次选择暂停对局。Enter 立即部署，爆破模式改为继续观战。旁观时可按 B 再次打开配装。
- B 切换自动武器的单发与连发，每把武器各自记忆。Z 或 X 卧倒，冲刺时带短暂向前惯性。F 检视时放慢侧转并留出停顿。
- 莫辛纳甘常规配装下，逐颗补满五发用时 6.02 秒，机瞄空仓五发桥夹仍为 2.48 秒。手雷增加金属松脱、衣袖移动和材质落地声。
- 突破模式按 5 取出或收起 RPG。每次部署两发，完好装甲车需直击两次。敌方反装甲兵有预瞄动作，车内有预警。普通弹、手雷和爆炸溅射无法扣除装甲。

### 2.7.0　暂停选装与结算

- 改装界面中拖动模型旋转，滚轮缩放。
- 蝴蝶刀有双甩、绕指和回摆，爪子刀有连转、逆旋和侧翻。F 依次轮换，按住连续检视。武器库可点选任一动作。直达预览用 #armory/butterfly、#armory/claw 和 #armory/deagle。
- 沙漠之鹰有四组近声和两种空间尾音。刀具按手部动作同步播放，爪子刀不用铰链声。胜利结算用《破浪》尾奏重编，爆破单回合只响短句。
- 用 `node tests/deployment.test.mjs` 检查三种模式的配件生效时点、回放、胜负状态和六条刀具运动轨迹。

### 2.6.0　AK47 与莫辛纳甘

武器库、模型检视和第一人称共用两把枪的 Blender 导出模型。通过 `#armory/ak47` 和 `#armory/mosin` 可直接预览，不会改变已保存的装备。要带入战场，点左侧对应的武器。

- 构建时用 Blender 4.3.2 读取 `tools/props` 里的两个 GLB。运行 `sh tools/rebuild.sh kit recon` 和 `node tools/resources.mjs` 可重新生成模型、角色近景持枪和贴图。可用环境变量 `BLENDER` 指定可执行文件。游戏只加载压缩网格和原始 JPEG。
- 武器库和高画质近景使用精细模型，软件渲染的普通画质使用简化模型。两档共用原始颜色纹理，WebGL 另加载法线、环境光遮蔽、粗糙度和金属度。游戏的动画系统驱动独立部件。莫辛纳甘的原配镜沿用游戏里的可拆镜。
- `node tests/imported.test.mjs` 对照 GLB 验证贴图内容、两档模型和动画部件。瞄具的视线测试在 `tests/attachments.test.mjs` 中。

### 2.5.0　武器动作、姿态和配乐

- 从武器库选择「换弹」预览当前配装的空仓动作。莫辛纳甘保留固定弹仓，有镜或余弹时逐发补入。切换装备会保留已装入的弹药。拆镜后空仓且备弹充足时改用桥夹。PPSh 和 MG42 的扩容配件替换原容器。
- 点按 F 看一遍，按住或再次点按可连贯检视。R 收回检视，弹量不足时同时开始换弹。开火、瞄准、投掷、换武器都可打断。触屏使用检视按钮。Z 或 X 切换卧倒和起身，触屏卧姿时摇杆推满仍然匍匐。
- 个人击杀来源和双方姓名只出现在右上角的战报里。
- 用 `sh tools/rebuild.sh kit` 烘焙两档武器和配件。配乐离线制作使用 `python3 tools/suite.py <VSCO采样目录> mist` 或 `surge`。资源变更后运行 `node tools/resources.mjs`。

| 游戏武器 | 基础容量 | 动作和配装 |
| --- | --- | --- |
| AK47 | 30 | 弧形弹匣有旋入动作，扩容至 45 |
| PPSH-41 | 35 | 弧形弹匣与 71 发弹鼓 |
| AWP | 10 | 下置弹匣，空仓换弹和栓动，快拔套缩短换弹 |
| 毛瑟 | 10 | 按 C96 固定弹仓表现，顶部桥夹 |
| 莫辛纳甘 | 5 | 顶部逐发或桥夹 |
| M1 加兰德 | 8 | 压入漏夹，末发飞出空夹并响一声 |
| MG42 | 50 | 侧面弹链、铰接上盖，可选 100 发弹链箱 |
| MP40 | 32 | 直弹匣，可选 45 发游戏扩容件 |
| 沙漠之鹰 | 7 | 握把弹匣和空仓套筒，扩容至 10 |

动作、耗时、配件兼容和备弹回收均为本游戏的简化表现。

## 机瞄、配件与命中反馈

在武器库选择枪械，点配件槽即可安装或拆下。每件长枪有六个槽，每把手枪有五个槽，每把枪的瞄具栏提供机瞄和两款可互换的光学瞄具，其他槽位各提供一款配件。可全部装配或恢复原装。将指针移至槽位可查看效果。离开槽位会显示当前弹量、换弹时长与基础后坐力变化。装配按枪械保存在本地，随存档导入导出，对局回放保留开局配置。配件均为游戏外观模型，数值用于游戏平衡。

- 选择「瞄准」可直接对着靶纸切换瞄具。点「机瞄」或再点已选中的瞄准镜可拆镜，其他配件保持不变。莫辛纳甘和 AWP 还保留了可单独装卸的原配镜，点「原装」会一并恢复。AWP 采用游戏内备用觇孔。九把枪的机瞄都由模型提供视野，画面中心不叠加光点。
- 腰射无常驻标线或中心点。装上激光器后按 L 切换，启用时光点只落在射程内的表面。带两脚架的枪在卧姿静止时自动架起。
- F 检视当前武器。蝴蝶刀的刀身与活动柄分别绕轴翻转，爪子刀围绕指环旋转。开火、切换装备或瞄准可打断检视。V 控制上下车。
- 加强各枪的垂直与侧向后坐，连续射击逐步上扬。莫辛纳甘以同系列录音重混近声与远声，按拉栓动作重排机械声。
- 角色受击倒地后，突破、团队竞技模式保留倒地模型 11 秒，再用 2 秒淡出。爆破模式保留至回合结算。倒地模型不影响判定、占点和重生。
- 可在武器库点击「击杀」预览提示和声音。设置中的命中反馈音量同时控制击杀声。
- `node tests/attachments.test.mjs` 检查两档模型、配装、存档与对局。用 `sh tools/rebuild.sh addons` 重新烘焙配件模型，再执行 `node tools/resources.mjs` 更新资源版本。

### 2.2.0　四槽配装与近战外观

| 数字键 | 装备栏 | 可选装备 |
| --- | --- | --- |
| 1 | 狙击枪 | 莫辛纳甘、AWP |
| 2 | 步枪、冲锋枪或机枪 | AK47、M1 加兰德、PPSH-41、MP40、MG42 |
| 3 | 手枪 | 毛瑟、沙漠之鹰 |
| 4 | 近战 | 蝴蝶刀、爪子刀 |

四栏同时生效，共 40 组搭配。部署时手持最近选中的一号或二号装备。旧存档自动补齐另一栏和默认蝴蝶刀。四项选择可随存档迁移，回放记录局内切换与待重生期间的选装。

在武器库选中刀具后可以预览动作并试听。直接打开 #butterfly 或 #claw 可在模型检视页观看相应外观，配装保持不变。两件原创游戏道具使用各自的网格、检视姿态与声音，两者的近战数值一致。

### 2.1.1　游戏更名与界面更新

大厅使用独立字标、港区主视觉与琥珀色高亮。三张模式卡直接列出队伍人数，地图、阵营和难度可以点选。生涯页可查看升级所需积分、累计时间和各模式胜率。对局内优化了计分栏、局部地图和生命值显示。

生涯档案是浏览器本地数据。当设备、浏览器或域名改变时，请先在原环境的「生涯战绩」中点击「导出存档」，再在新环境中导入 JSON 文件。确认替换后将覆盖本机的战绩和偏好，不上传文件。保留原存储键以兼容同一域名内的更新。回放仅存在当前会话内。

### 2.1.0　跨回合移动与动作试听

爆破小局结束后，3 秒结算期间存活者可以走动和看向周围，比分已经确定。按住的方向键在下一回合仍然生效。松键、暂停或离开对局后不会继续移动，开火和其他单次动作不会带入下一回合。阵亡时仍可改选装备。

武器库的预览换弹使用与实战一致的动作音轨。莫辛纳甘与 AWP 增加预览拉栓。再次点击当前枪械动作即可停止。录音经过剪辑、均衡和混合，部分使用替代音源。详细署名见 dist/art/AUDIO-CREDITS.txt，源片段校验见 tools/stems/foley/sources.json。执行 python tools/soundbank.py 可重新生成音库。运行 sh tools/rebuild.sh kit 和 node tools/patina.mjs 可重建九组模型及其表面纹理。最后运行 node tools/resources.mjs 更新缓存索引。

## 同图四种玩法

| 模式 | 对局 | 重新部署 |
| --- | --- | --- |
| 突破 | 16 对 16，六个据点连续推进 | 5 秒 |
| 团队竞技 | 8 对 8，从转运大厅两侧出发。先得 60 分或 8 分钟结束，同分为平局 | 3 秒 |
| 爆破 | 5 对 5，船坞闸口 A、B 两区。每回合 120 秒，6 回合后换边，先胜 7 回合 | 下回合 |
| 占领 | 16 对 16，三点同时开放。目标 300 分，限时 8 分钟 | 5 秒 |

爆破每回合只给一名进攻队员炸弹，队员轮流携带。携带者阵亡后炸弹掉在所在楼层，进攻方靠近拾取。持包人进入 A 或 B 区自动安装，持续 4 秒。安装完成开始 40 秒倒计时，守方在该区停留 7 秒拆除。争夺时暂停进度，可以继续交火。安装后即使进攻方全员出局仍需拆除或等待倒计时结束。阵亡可改选下一回合装备，短暂过渡后自动观战存活队友。按 Q 或 E 切换观战。生涯按模式登记，原有完成对局保留在突破项下。回看比赛不会改变战绩。

在武器库选中同栏的另一把枪可对比三项游戏分值。拖动旋转、滚轮缩放、双击复位。点击第一人称预览手持画面。声源链接列出录音和署名。三组场景试听使用对局中的 Web Audio 通路。音频总库有 258 个片段，其中包括 40 段可选装备主声和 24 段硬地、碎石、金属脚步声。

按 F8 查看渲染器、帧率、P95 帧时和各阶段耗时。硬件路径在浏览器支持时异步采样 GPU。降低内部渲染分辨率后若帧时改善不足 8%，恢复之前的尺度。浏览器没有提供 GPU 计时时会显示无数据。软件渲染使用独立的分辨率预算。

### 突破规则

东岬港扩建至 216 × 460 米，保留原港区的三个据点。进攻方依次占领南堤货站、船坞闸口、转运大厅、港务中心、西岸油库和北堤泵房。守方在最后一个据点被占领前耗尽攻方增援或时间即获胜。人数占优时推进，每完成三分之一可保留该段。攻方初始有 150 点增援和 9 分钟，每次突破增加 50 点增援和 70 秒。重生和补给自动进行。

## 高架与装备

- 在武器库选择一项即可装备。可旋转、缩放全部十一件装备模型。
- 阵亡至复活的默认总时间为突破 5 秒、团队竞技 3 秒，含约 1 秒的倒地镜头。爆破需等下回合。倒地后点击配装、按空格或重复按 1 至 3 选装，均会暂停计时。
- 弹药计数随手部动作变化，物品离手后才计入投掷消耗。音量可在设置中调整。
- M 打开战术地图，金色箭头标示上行方向，东库、西库外梯通往楼顶。货站高架、转运连廊、港务天桥与泵房横桥都能从桥下穿行。闸口东堤与原有低引桥相邻。西岸油库在四向坡道交汇处设有高台。
- 点大厅下方的曲名可开关配乐。旁边的下一首按钮可切换《雾港》《潮痕》和《破浪》。

## 操作

- 使用 WASD 移动，鼠标转向。按住 Shift 向前冲刺，空格跳跃，点按 C 切换蹲下和起身。冲刺、跳跃或趴下会取消切换的蹲姿。
- 冲刺提速后按 C 滑铲。保持按住蹲键会在滑铲结束后转为蹲姿。撞墙会提前结束滑铲。
- 按住 Q 或 E 向左或向右侧头。点按左或右 Ctrl 切换趴下和起身。卧姿下可以爬行，按跳跃或重新冲刺会先起身。
- 左键开火，右键切换瞄准，R 换弹，G 投掷。1 切换主武器（步枪、冲锋枪或机枪），2 切换副武器（狙击枪或手枪二选一），3 切刀，滚轮前后循环。突破模式另按 5 切换 RPG。F 检视武器，L 开关已装配的激光器。持刀时左键挥击，右键也可检视。
- V 进入或离开初始部署区的装甲车。W 和 S 驾驶，A 和 D 转向，鼠标独立控制视角。
- M 切换地图，按住 Tab 查看对局战绩，P 或 Esc 暂停，H 查看操作指南。
- 触屏设备使用画面左侧摇杆移动，滑动右侧转动视角。按住左探或右探侧头，点按蹲键切换蹲姿，点按卧倒键切换卧姿。摇杆推到底后按蹲键滑铲。较宽的横屏可直接点按三个装备图标，窄屏使用切换键轮换。

## 技术说明

- elevation.js 定义高架、坡面和通行高度，viaduct.js 按同一组坐标绘制。handling.js 管理手部动作事件、物品生成和飞行碰撞。
- 执行 `node tests/handling.test.mjs` 和 `node tests/elevation.test.mjs` 检查动作中断、来源归属、回放、坡面、AI 上坡及桥下通行。可选的 `tools/checkmix.mjs` 使用 node-web-audio-api 2.3.0 离线混音。
- harbour.js 定义唯一的港区、坐标和突破路线，world.js 和 sim.js 维护战场、碰撞、AI 路径和固定时间步长的对局逻辑。
- render.js、port.js、geo.js 和 models.js 使用 Three.js 构建场景。无法创建 WebGL 2 上下文时，raster.js 将同一组网格光栅化到 Canvas 2D。
- 游戏设置和战绩仅存放于当前站点的 localStorage。无真人联网匹配。直升机为场景元素。固定掩体不受武器伤害，转运大厅有动态吊箱。
- 第三方许可随项目提供，见 dist/vendor/THREE-LICENSE.txt、dist/art/OFL.txt 与 dist/art/NOTO-LICENSE.txt。

## 旧版记录

### 7.0 东岬港突破战

- 全部对局共用三阶段突破规则。结算后可以回看刚完成的一局，空格暂停。仅首次完成对局计入生涯。回放保存在页面内存中，刷新后清空。
- 游戏设置中可调战场亮度，默认为 75。数值为 0 时关闭亮度曲线。画面质量和亮度可以分别调整。
- 在武器库试听室内外声音、命中与击倒。击倒使用六种变化的短促撞击、低频脉冲与金属余音。滑铲和爬行各有三种摩擦声，随动作起落播放。
- 打开「游戏设置」中的「帧率显示」，在暂停或结算界面查看帧率、P95 帧时、长帧占比，以及模拟、场景和界面的主线程耗时。软件模式会标示刷新回调延迟时主动绘制的比例。主线程提交速度与屏幕实际显示速度可能不同。
- 回归脚本、验证记录和未完成的商业品质目标见 EVOLUTION.md。

### 5.0 东岬港

- 船坞闸口有西侧维修库、主闸门、东侧引桥。三座可进入的建筑和一条带坡度的引桥使用同一套碰撞、渲染和导航数据。
- 18 块带黄色横纹的墙板以及木箱、油桶可受损。破坏会立即改变碰撞、视线与导航网格。碎片和落地痕迹保留到本局结束。
- 转运大厅内的吊箱会在争夺开始后落下。下方有人或载具时会等待。吊箱落地后改变大厅通路。
- 每方四组 AI 按不同路线抵达据点。动作、地面高度、声源位置和遮挡以同一个角色状态计算。聚集在同一目标的 AI 会倾向选择其他可见目标。
- 运行 `node tests/district.test.mjs` 检查门洞、坡道、吊箱、新地图上的 AI、瞄准过渡和表面贴图。

### 声音与命中反馈

在武器库选择枪械，点击「露天枪声」「库内枪声」「命中提示」「击杀」可分别试听。库内使用与对局共享的双声道混响，并按墙距加入早期反射。页面地址加 #armory 可直接进入武器库，加 #rime 可查看原有模型与动作。存档中已有装备的编号保持不变。

- 普通命中、精确命中和击倒各有声音和标记。角色出现短促的受击动作，木箱、金属、硬质地面与泥土各有不同反馈。
- dist/sound.js 根据距离、遮挡、邻近墙面和当前事件控制混音。浏览器首次互动时解码本地立体声音效。dist/art/AUDIO-CREDITS.txt 列出录音来源。安装 NumPy、SciPy 及 FFmpeg 后，在仓库根目录运行 `python3 tools/soundbank.py` 可再生成 dist/art/harbor.mp3 和 dist/cues.js。
- 运行 `node tests/impact.test.mjs` 检查触发逻辑、动作、恢复瞄准、反馈材质和音效切片。

### 模型、动作与材质

主菜单的「模型检视」可旋转、缩放、切换特写。桌面端按住鼠标右键平移，触屏端双指平移和缩放。访问首页加上 #models 也可直接检视。各展品与对局共用网格资源。浏览器的检视页采用独立的软件渲染通道与定向棚灯，实战优先使用 WebGL 2。

- 近景队员有 47,954 个三角面、21 根骨骼和 12 种材质。其余三个距离档为 7,248、2,140 和 376 个三角面。前两档使用双骨骼权重蒙皮，较远两档使用分段实例。检视页支持待机、步行和奔跑，暂停可检查任意姿势。
- 步态数据由 [DeepMimic](https://github.com/xbpeng/DeepMimic) 的 humanoid3d_walk 和 humanoid3d_run 转换得到。授权见 dist/art/DeepMimic-LICENSE.txt。可运行 `node tools/retarget.mjs` 重新计算步态。脚部落点由移动速度约束，手臂通过双段逆向运动学调整。背带采用阻尼弹簧，衣袖采用蒙皮和局部变形，旗帜采用固定步长布料求解。
- 近景接触阴影、受火光影响的区域和地面反射由 relight.js 管理。WebGL 路径增加动态点光源。软件渲染使用共享光照数据。两条路径均使用角色关节位置来更新地面投影。
- 六轮车有三档网格，近景 26,416 个三角面。直升机独立驱动旋翼与尾桨。第一人称手部、九套装备与场景载具均有专用几何体。
- 材质采用多视图投射、平铺微表面贴图与离线烘焙的顶点遮蔽。硬件路径使用粗糙度、金属度、凹凸与预滤环境光。软件路径采用透视纹理映射和近景平滑光照。
- tools 目录提供模型生成脚本。安装带有 OpenMP 的 g++ 和 Node.js 后执行 `bash tools/rebuild.sh` 可重新生成全部网格。末尾加 recon、atlas、flight、kit 或 arms 可指定资产包。游戏启动直接读取预烘焙的资源。
- 使用 `node tests/assets.test.mjs` 检查所有网格、可见块索引、精度层级与关节。使用 `node tests/round.test.mjs` 检查对局。

使用 `node tests/motion.test.mjs` 检查蒙皮的两种计算路径、落脚滑移、旗帜约束、光照与第一人称惯性。

## 大厅美术

大厅主视觉为内置图像生成工具创作的原创港口背景，转码为 WebP 后保存于 `dist/art/carrick-fps.webp`。字标、徽章和菜单在运行时独立绘制。用于生成主视觉的提示词如下。

> Create original big budget WWII-era first-person videogame key art for the full-bleed background of a widescreen 16:9 game menu. It is a single cinematic plate, no UI, absolutely no text, no letters, no brands, no emblems, no borders. Entire left 47 percent of the plate MUST be quiet atmospheric deep blue charcoal negative space for interface typography to be added separately, a wall of thick navy marine smoke filling that whole left, with the faint silhouette of a dock crane deep in the mist. The entire primary subject is on the RIGHT. One striking fictional adult male midcentury soldier seen from chest up in a three-quarter profile looking resolutely LEFT toward the center, calm intense chiseled face, dark stubble and dirt, intense human eyes, authentically weathered skin, rimlit wisps of breath, textured khaki olive wool field jacket, webbing, old muted green steel helmet covered in loose square tan rope netting, damp fabric, subtle fresh rain droplets. Position his eye at 73 percent of the width, 36 percent of the height. His shoulders and upper body fill bottom right quadrant, one shoulder cut by right border. Top of helmet at 10 percent height. His very detailed serious face must be readable rising from shadow, sharp in focus, natural believable expression. Have a wide golden yellow painted chevron patch composed of two parallel diagonal simple slashes on the outer sleeve. No visible guns. In the middle distance behind him where left and right meet in the center: a small dramatic 1940s port, huge skeletal harbor gantry crane, embers, sunlit smoke, distant silhouettes of a few propeller planes with contrails high above the port in the sky, thin shafts of light, distant fire across wet pier. Luminous pale warm sky behind helmet on right and center, dark petrol blue on left. Soft depth of field. Strong cinematic contrasts of cold muted navy teal fill in shadow, amber yellow sunshine rim lighting his face, nose, stubble, helmet edge and shoulder. Warm ochre fire glow low in background. Slightly desaturated war film poster, dramatic atmosphere, hyperreal high detail, large format film quality. Beautiful painterly realism but resembles a stunning premium live action war film still. Natural body proportions. No gore, no flags or real unit markings. Keep top 9% low-detail. No typography of any kind. Full-bleed extremely wide landscape 16:9.
