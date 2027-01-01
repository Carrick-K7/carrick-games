# Carrick Reality 进度交接 · 2027 年 1 月 1 日（新加坡）

## 2.18.0 · 裕廊西 621 门厅五金与倒角

从电梯旁沿信箱正面走到斜侧方。贴近上排箱门看卷边下方的暗线、卡片在铝框里的退深和钥匙孔侧壁。再到丹戎巴葛路 78 号核对门把手。

首轮驾驶有三处未通过最慢 1% 帧率保留检查。复验第三趟在市区仍出现 342.4 毫秒的长帧，该段最慢 1% 为 24.7 FPS。详见[两轮原始记录与逐趟结果](qa/materials/README.md)。

[空间和复建](qa/visual/geometry.md)、[静帧](qa/visual/geometry-images.json.gz)、[横移](qa/visual/geometry-motion.json.gz)、[驾驶帧率](qa/materials/README.md)及[验收索引](qa/visual/PROGRESS.md)。本批单独对照 2.17.2。2.17.2 于 2027 年 1 月 1 日（新加坡时间）上线第 13 代。[游戏提交 a3cd8af4](https://github.com/Carrick-K7/carrick-games/commit/a3cd8af459c5c2f944ac938ae111abc702a74db1)通过 157 项本机发布契约、172 项游戏脚本、构建及 57 项浏览器检查。[主线 3728e278](https://github.com/Carrick-K7/carrick-games/commit/3728e278772a22b9fcecac2538ab0401d4f2985f)取得[第 1 次检查与签名](https://github.com/Carrick-K7/carrick-games/actions/runs/53103413716)。本地跟踪器读取 GitHub 作业遇到 EOF，显示 `RELEASE_BLOCKED`。按同一提交复核从 `VERIFYING`、`VERIFIED` 至 `LIVE`，未重推。切换期间一对相邻请求先后读到了两版，后续三次核对发布状态与入口均一致。回滚参考为 2.17.1。

按 V4 清单核对全部 3,610 个文件，共 149,304,447 字节。15 个大文件分段拼回，再逐项核实主线输入、四份 HTML、安装清单及游戏入口。清单 SHA-256 为 `25ed0d74acfd7d15ff7613fdd82fd4c1d2d1a0efe2f4d2e5a0fd6eb0c2cb9d36`。旧入口 `/#city`、`/#/reality`、从 2.17.1 恢复的 NTU-02 和 CLD-03、JM16-02 停车重载、188 项台账和 M068 链接均通过。

Windows Chrome 159、RTX 5070、HTTP/1.1 实机。新加坡冷启动 440.4 秒，其中 `sg/blocks.bin` 用时 375.1 秒，热重载 4.7 秒。另一轮存档验证中同一文件用时 443.0 秒。首次下载慢仍是已知问题。JM16-02 驻车 24 秒记录 3,122 个帧间隔，中位 131.6 FPS，最慢 1% 为 115.5 FPS，最长间隔 8.9 毫秒。坂田首层、横移和 B203 按 1920 × 1080 默认四倍抗锯齿复拍，105 张中 103 张完全相同，`reveal02-2` 和 `reveal03-0` 分别有 9 和 6 个像素相差一个色阶。

## 2.17.2 · V02 资产制作与离线导出

制作前在[资产索引](qa/visual/sources.md)查标识、母版和许可范围，修改后按[复建说明](qa/production/README.md)检查尺寸、朝向、材质和导出内容。坂田导出器增加法线、切线及材质数据，另验部件轴心和实例。运行时未接入新依赖。本次使用上一版同组入口、横移和 B203 的 105 个机位检查网页显示。[逐项证据](qa/visual/PROGRESS.md)区分已验证的正式源件、离线参数件和未覆盖的历史内容。

[V01.10 测试提交](https://github.com/Carrick-K7/carrick-games/commit/c2ff0173404a9498e92e9aa514c89e3bcd653fc7)通过[验证 53092547547 第 1 次](https://github.com/Carrick-K7/carrick-games/actions/runs/53092547547)。这次只提交测试和文档。V4 跟踪连接中断后，按原提交复核检查与签名结果。该次主线计划无运行时改动，正式站当时仍保留 2.17.1。

## V01.10 · 样件取舍与 621 门厅复查

[九项样件决定](qa/visual/decisions.md)按原规划编号列出适用范围。先看裕廊西 621 的信箱和两侧门框。对照原版、门厅初版和复查版，取相同的日间、黄昏和夜间机位。实拍和历史记录在 `tests/` 下复核。本次仅增加测试和交接，游戏文件保持 2.17.1。

2.17.1 于 2027 年 1 月 1 日（新加坡时间）上线第 12 代。[游戏提交 95b68880](https://github.com/Carrick-K7/carrick-games/commit/95b6888005bc73a549af5d1b20ffe1887a7b2835)通过本机 157 项发布契约、165 项游戏脚本、构建及 57 项浏览器检查。[主线提交 b540afd5](https://github.com/Carrick-K7/carrick-games/commit/b540afd5d36ac5d01b4bd47729ec3b3b0d5ae5a9)通过[第 1 次远端验证与签名](https://github.com/Carrick-K7/carrick-games/actions/runs/53074672544)。本地 V4 跟踪器查询 GitHub 时连接中断，返回 `RELEASE_BLOCKED`。按同一提交重新查询，状态从 `VERIFYING` 到 `VERIFIED`，最后为 `LIVE`。未重复推送。回滚参考为 2.17.0。

用 `checkLive` 从正式站逐份回读 3,610 个文件，共 149,303,942 字节，其中 15 份大文件按区间读全并拼合。另按提交逐一核对内容、四个 HTML 页面、入口和安装清单。发布清单 SHA-256 为 `a43186183f42fc95ef41246e0f3e91941d30cbdee7f92101525ca63d69db8f15`。旧入口 `/#city` 和 `/#/reality`、从 2.17.0 恢复的 NTU-02 和 CLD-03、JM16-02 停车重载、188 项台账和 M068 链接均通过。

Windows Chrome 159、RTX 5070、HTTP/1.1 复拍。新加坡冷启动 330.7 秒，其中 `sg/blocks.bin` 用时 303.8 秒，热重载 8.5 秒。独立存档复验中该文件下载用时 191.1 秒。首次进入的等待显著，保留两次耗时。JM16-02 驻车 24 秒记录 3,155 个帧间隔，中位帧率 133.3 FPS，最慢 1% 为 110.5 FPS，最长间隔 15.5 毫秒。切换至坂田，1920 × 1080 默认四倍抗锯齿实拍首层、横移及 B203 共 105 张。101 张与发布前文件完全相同，`reveal02-0`、`reveal03-0`、`reveal06-0`、`shelves0` 分别有 9、6、2、5 个像素各差一个色阶。

## 2.17.1 · 坂田云谷 3 栋 B 座首层入口

从 3B 的有盖步道看首层，贴近玻璃再横移。看门把、前台金属嵌条、后墙铜字与地面接缝。对照二楼 B203 门面及原有楼梯，确认地块和入口保持原样。

本机 [3 组门前横移](qa/visual/foyer.md#门前横移的三组定时复测)共 38,462 个帧间隔，12 段均通过。前两轮有 3 段最慢 1% 低于 30 FPS，原因待查。新加坡 169 路地下站场在新版第三轮驾驶时出现过 335.6 毫秒的停顿。三轮中值通过，保留长帧记录用于后续复验。

[空间和复建](qa/visual/foyer.md)、[静帧](qa/visual/foyer-images.json.gz)、[横移](qa/visual/foyer-motion.json.gz)、[驾驶帧率](qa/materials/README.md)及[验收索引](qa/visual/PROGRESS.md)。本批单独对照 2.17.0。2.17.0 于 2027 年 1 月 1 日（新加坡时间）上线第 11 代。[游戏提交 0703cf41](https://github.com/Carrick-K7/carrick-games/commit/0703cf41cb8a0af5fa903897c3ffce71aae0a040)通过本机 157 项发布契约、163 项游戏脚本和 57 项浏览器检查。首次推送遇到主线更新，V4 确认本游戏未变后沿用浏览器结果，复查契约、脚本和构建。[主线提交 c17760fb](https://github.com/Carrick-K7/carrick-games/commit/c17760fbb4ac1355ff2438d5dafb3d0496f67e00)通过[第 1 次远端复验与签名](https://github.com/Carrick-K7/carrick-games/actions/runs/53038490629)。交付命令返回 `RELEASE_SUCCESS`。正式站 `LIVE`，回滚参考为 2.16.1。

逐份回读 3,606 个文件，共 148,888,102 字节。15 份大文件完整分段拼合。发布清单 SHA-256 为 `9cf16030421f5ff4e9976cd7d3f07ba6e926977209a75001f5cbe5f7cd595fff`。两个旧入口、从 2.16.1 保存的 NTU-02 和 CLD-03、JM16-02 停车重载、188 项列表与 M068 链接均通过。本次还在 2.17.0 正式站生成两城的跨版测试存档。

Windows Chrome 159、RTX 5070、HTTP/1.1 实测新加坡冷启动 30.2 秒，其中 `sg/blocks.bin` 为 20.5 秒，热重载 4.3 秒。JM16-02 驻车 24 秒共 3,181 个帧间隔，中位 135.1、最慢 1% 为 54.6 FPS，最长间隔 129.4 毫秒。单次下载耗时不能代表其他网络。切换至坂田，用默认四倍抗锯齿复拍 B203 橱窗、步道和邻景 77 张。68 张与发布前 PNG 文件一致，其余 9 张合计 41 个像素各差一个色阶。

## 2.17.0 · 坂田天安云谷 B203 橱窗

在深圳坂田进入天安云谷，从 3 栋 B 座的二楼步道接近 B203。侧看两层陈列、吊灯与收银台的遮挡。门头、楼层、路口和原有通行边界保持原位。

[空间和复建](qa/visual/cloud.md)、[静帧](qa/visual/cloud-images.json.gz)、[横移](qa/visual/cloud-motion.json.gz)、[驾驶帧率](qa/materials/README.md)及[验收索引](qa/visual/PROGRESS.md)。本批单独对照 2.16.1。2.16.1 通过 [V4 第 1 次验证](https://github.com/Carrick-K7/carrick-games/actions/runs/52739075034)，2026 年 12 月 30 日上线第 10 代，对应[提交 ad2e1cab](https://github.com/Carrick-K7/carrick-games/commit/ad2e1cab7b4968f307dd518d59acfe953ae7ecaf)。最初的本机复验在提交到主线前中断，退出码 143。完整复验通过 57 个网页用例后，因其他应用更新，首次推送被拒。V4 确认本款未变，沿用网页结果并重新核对契约、脚本和构建。正式站切换后，跟踪器读取 `sg/blocks.bin` 超时，报告 `RELEASE_BLOCKED`。再次执行 `npm run release:status -- reality` 返回 `LIVE`，未补发。从正式站重新执行 `checkLive`，15 个大文件按区间读全后拼合。3,602 个文件共 148,591,944 字节，逐份摘要全部相符。2026 年 12 月 30 日 20:51:53（新加坡）复核，入口、清单、正式站代次及对应工作流的运行编号和尝试次数均未变。清单 SHA-256 为 `4c01ef9d9976de5bab6972f5c427ffbe015bbf2f9ae80e6a06fb9619a2a30cfb`。

两条旧入口、从 2.16.0 恢复的 NTU-02 和 CLD-03、JM16-02 停放重载、188 项台账及 M068 明细都已核实。首次跨版本冷加载中，`sg/blocks.bin` 用了 453.0 秒。Windows Chrome 另开 HTTP/1.1 会话，冷启动 489.9 秒，其中该文件 372.4 秒，回到 JM16-02 热加载 17.0 秒。驻车采样 24.0 秒共 3,099 个间隔，中位 131.6 FPS，最慢 1% 为 86.2 FPS，最长间隔 55.2 毫秒。公网首次进入仍有明显的等待。为 2.17.0 准备跨版检查时，从正式站另存 NTU-02 和 CLD-03，前者的地图文件 `sg/blocks.bin` 用了 750.5 秒。

Windows RTX 5070、1920 × 1080、四倍多重采样。对比发布前的 204 张画面及公网同机位取景，最初只有 12 张完全相同，共有 1,588,920 个像素的 8 位 RGB 至少一个通道不同。B3 站号、线路号和横移的差分图中，变化集中在文字笔画边缘。重新核对发布前封存的构建包、取景脚本和三组相机，使用同一封存包在当晚另开 Chrome 重拍，文礼 137 张定点和 50 张横移与正式站逐像素相同，17 张丹戎巴葛对照中 16 张相同，夜间 `brass2` 仅 8 个像素各差一个色阶，范围为 (513, 46) 至 (522, 54)。同一封存包在两次取景中也有差异。具体环境原因待确认，保留发布前与复拍的摘要和差异记录。

## 2.16.1 · 文礼换乘站的站台和候车区

从文礼地铁站进入 22009，沿 B3 和 B4 的排队栏观察近柱和站号，再到东厅 B7 与 B8 观察吊牌背板及护栏。从 B10 绿色导盲砖看向站号，检查左侧灯槽与立柱之间的净空。在 179 路和 157 路驾驶位分别正视和向左转头，透过玻璃检查排队区、站号和黄带。分别从到站区和候车区看服务窗、座椅及商店。

[空间和复建](qa/visual/interchange.md)、[静帧](qa/visual/interchange-images.json.gz)、[横移](qa/visual/interchange-motion.json.gz)、[驾驶帧率](qa/materials/README.md)及[验收索引](qa/visual/PROGRESS.md)。本批单独对照 2.16.0。2.16.0 通过 [V4 第 1 次验证](https://github.com/Carrick-K7/carrick-games/actions/runs/52538350184)。2026 年 12 月 29 日上线第 9 代，对应 [提交 89035e29](https://github.com/Carrick-K7/carrick-games/commit/89035e29503af2997d0a230a17f9fbc912fba1e1)。正式站入口与收据一致，逐份核对 3,600 个文件，共 148,558,891 字节。V4 推送完成后，本地跟踪器查询 GitHub 时连接中断。按原提交查询发布状态，显示 `LIVE`，没有补发。第一次继续核对公网文件时进程收到终止信号，随后从头复查。`checkLive` 对大文件使用分段读取，拼合完整内容后校验。两条旧入口、来自 2.15.0 的 NTU-02 和 CLD-03 存档、JM16-02 停放与重载、188 项列表及 M068 链接均通过。曾有一次独立浏览器加载 `sg/blocks.bin` 时收到的数据长度不符，后续整次复验通过。另一次准备跨版存档时，`sg/links.bin` 也发生过相同的传输错误。再次从正式入口启动后，两城的新测试存档均已生成，编号为 NTU-02 和 CLD-03。

Windows Chrome 使用 HTTP/1.1 公网冷启动 663.0 秒，其中 `blocks.bin` 538.7 秒，JM16-02 热重载 14.5 秒。RTX 5070 四倍采样实拍干湿路面和隧道共 96 张，95 张与发布前逐像素相同，另 1 张 `rainStop2` 仅 1 个像素相差一个色阶。初次停车后连续 24 秒的中位帧率为 129.9 FPS，最慢 1% 为 3.5 FPS，有一次 2,263.3 毫秒的停顿。重新打开独立浏览器，冷启动 443.3 秒，热重载 18.0 秒。同处连续采样三段共 9,066 帧，中位均为 131.6 FPS，最慢 1% 分别为 26.4、48.0、37.0 FPS。第一段仍低于 30。控制进程的 20 毫秒计时器最长间隔分别为 167、77、108 毫秒。不能仅凭时间相关性把长帧归因于系统或游戏。

## 2.16.0 · 新加坡露天沥青

从 179 路首站出发约 900 米，在裕廊西 63 街近看轮迹、路肩、黄线和集料。切换干燥和大雨，再看 27111 站及滨海湾坡道。隧道和地下道路保持既有材质。

[空间和复建](qa/visual/tarmac.md)、[静帧](qa/visual/tarmac-images.json.gz)、[雨中行驶](qa/visual/tarmac-motion.json.gz)、[驾驶帧率](qa/materials/README.md)及[验收索引](qa/visual/PROGRESS.md)。本批单独对照 2.15.0。2.15.0 通过 [V4 第 1 次验证](https://github.com/Carrick-K7/carrick-games/actions/runs/52511251841)。2026 年 12 月 29 日上线第 8 代，对应 [提交 d9cc1d90](https://github.com/Carrick-K7/carrick-games/commit/d9cc1d900b0458e03d9509261dda89d67edbdc3f)。命令行跟踪器在回读 `sg/blocks.bin` 时超时。随后 `npm run release:status -- reality` 返回 `LIVE`，没有补发。正式站入口与收据一致，独立调用 `checkLive` 对大文件分段读取后拼合原始内容，逐份校验 3,598 个文件，共 148,015,955 字节。两条历史入口、2.14.0 的两城测试存档、JM16 停车后重载均通过。同机 Windows Chrome 使用 HTTP/1.1 冷启动 408.3 秒、回到 JM16-02 热重载 6.9 秒。下载等待与游戏内性能分开统计。停好后 24 秒中位 144.9、最慢 1% 为 55.5 FPS。27 对默认四倍采样的 A22 图像中，25 对逐像素一致，另外两对共 7 个像素各差 1 个色阶。

## 2.15.0 · MAN A22 双轴轮组

首个候选 `29988364` 在 V4 本机复验中通过 56 / 57 项，未推送。[榜鹅地下车库跨标签页用例](tests/sg-garages.spec.ts)在新加坡恢复步行存档后按 F，车位提示仍是“我的车”。暂停下一帧可稳定复现。按键时存档中的步行角色已清空，驻车位仍是 PGB-02，但提示要等下一次画面刷新。原始失败时是哪一环延迟，单凭当时的日志无法确定。

现在 [新加坡上下车](dist/singapore.js)在保留车位时同步刷新提示。冻结画面后依次核对上车、离车、再次上车的保存状态与操作文字，再恢复时钟，检查 K 驶离和原车位可用。旧构建在首个上车提示失败，修复版在本地通过 4 项停车与换乘检查。另复验 16 次车库驾驶、96 个车位和 204 组历史停放与操作姿态。轮组对照使用独立的 `3eb0d7aa` 建模样本，241 个取景输入中本次只改动 `singapore.js`。停车提示修复前的轮组输入摘要为 `64e2c4a338ae12d5bc3b04d967756fbaa50b933d4dfd0fbb8e48a069a9d5b56e`，停车提示修复后为 `0be8ae91e290ddcf25baa3ac945c8b2a882354e4f7dcc6cbb2aa3525ebc7372a`。

在 22521 站附近观察 MAN A22。近看凸起的前轮心和内凹的驱动轮盘，缓慢转动时看侧壁的小平衡点、轮缘和通风孔。车轮仍使用原转向、行程和接地点。另有 B9TL 和驾驶舱的对照。

[空间和复建](qa/visual/axle.md)、[静帧](qa/visual/axle-images.json.gz)、[轮胎旋转](qa/visual/axle-motion.json.gz)、[驾驶帧率](qa/materials/README.md)及[验收索引](qa/visual/PROGRESS.md)。本批单独对照 2.14.0。2.14.0 已于 2026 年 12 月 29 日上线，第 7 代。对应提交 [0ee295b2](https://github.com/Carrick-K7/carrick-games/commit/0ee295b298d827519946bf05eb3f731c2e7e2c87) 和 [V4 验证第 1 次](https://github.com/Carrick-K7/carrick-games/actions/runs/52463872593)。核过当前版本、收据和公网 3,595 份文件，共 147,982,384 字节。旧入口、两城 2.10.0 存档与 JM16 存车重载均通过。另一次 Windows Chrome 公网冷启动停在 40.8%，30 分钟退出。该次未进入游戏，不计入帧率。随后用同一台 RTX 5070 的 Windows Chrome 强制 HTTP/1.1 诊断。冷启动耗时 357.0 秒，其中 blocks.bin 290.7 秒，JM16-02 热重载 5.6 秒。25 张 1920 × 1080、四采样的南大实机画面与发布前逐像素一致。传输慢仍须单独调查。

## 2.14.0 · 南大医学院 40429

从 179 路的 27111 站面向 59 Nanyang Drive，沿路缘左右走动。观察窗框背后的卷帘、灯带和后墙随视角产生的遮挡。保留 18 个角点、首层校名、站台和通行位置。行驶中分别核对主视野和两侧后视镜。

[空间和复建](qa/visual/medicine.md)、[静帧](qa/visual/medicine-images.json.gz)、[横移](qa/visual/medicine-motion.json.gz)、[驾驶帧率](qa/materials/README.md)及[验收索引](qa/visual/PROGRESS.md)。本批单独对照 2.13.0。正式状态请核对 [Reality 发布记录](https://games.carrick7.com/release-state/reality.json)。

### 同一候选内的车门交接修复

2.13.0 的 [V4 第一次验证](https://github.com/Carrick-K7/carrick-games/actions/runs/52449855779/job/162253294526)通过 56 / 57 项浏览器测试。失败的存档已有步行角色，车门只开到 0.405，掩码为 1。旧正式版维持 2.10.0。2.14.0 包含停车楼和本次修复。

车辆仍在站台时关完门，手动驾驶已把路线指针移到下一站。此时单独开门再按 F，原逻辑跳过了站台交接。179 先驱站 22521、157 文礼站和 925A 的 47009 均可复现。现在先查当前停靠位，只有手动驾驶仍对准刚服务的上一站，才用该站的真实下车点，并保留已经服务的标记。[车门回归](tests/sg-doors.spec.ts)覆盖完全关门、单门操作、落客、重载、上车和再次关门。继续要求停车、两扇门完全打开和原站号。

建模对照使用 `70369d16` 的独立视觉样本。完成对照后上述运行修复仅涉及 `dist/singapore.js`，未改渲染、网格或机位。核对 238 个样本输入，修复前后有序摘要分别为 `634ba95cf36f55e8210aab1a94dc8a74d8be1b35e96ad31ab1469616f3f605cd`、`e7329adec10cdef39efb0b3d27002b471e4fff1e2af71854a8b0c25d6b572932`。正式产物另以 V4 收据核验。

## 2.13.0 · 裕廊西 659 停车楼

本批对应 V01.05。按 K 选择 JM16，沿街平移查看上层车位、护栏、梁柱与顶板。首层封闭区也有纵深，保留练习区和站前路线。[按层复建与测量](qa/visual/deck.md)、[建模验收索引](qa/visual/PROGRESS.md)、[驾驶与昼夜横移帧率](qa/materials/README.md)。第六稿达到五场门槛，地下 169 路慢帧保留 90.09%，其中一次停顿约 744 毫秒。后续应保留该场全部样本，接着在南大 40429 做 V01.06。其他停车楼仍需逐片复验。

2.12.0 [运行 52432668229 的远端复验](https://github.com/Carrick-K7/carrick-games/actions/runs/52432668229/job/162196193557)在 179 左转灯亮相断言处超时，57 项通过 56 项，未切换正式站。慢速软件绘制时，按真实时间间隔轮询可能连续落在暗相。测试修复 `c4aeb7a1` 由浏览器时钟推进，检查亮、灭、再亮、切右灯、取消、发光样式与报站。独立抽检两城 3 项测试各三次全部通过。2.13.0 包括下列 621 和 78 号更新。提交前确认线上仍为 2.10.0、代次 6。部署结果以 [Reality 状态](https://games.carrick7.com/release-state/reality.json) 和 [当前清单](https://games.carrick7.com/reality/current.json) 为准。

## V00 · 材质观察、几何尺度与来源核对

工作树 `.worktrees/reality-streets`，分支 `codex/reality-models`，本机预览端口 5382。[V00.01–10 对应证据与复建步骤](qa/visual/studio.md)已归档。游戏目录下运行 `node check-visual-banks.mjs` 和 `node check-visual-studio.mjs` 可核对固定机位、资产出处、观察样本和跨工具尺寸。此次仅增加制作与验收工具，网页仍为 2.12.0，不单独升版。

2.12.0 累计了 621 门厅与 78 号橱窗。502A 车厂交班用例在 `62aa6a40` 固定游戏时钟，核对准确班次。V4 完成本地 157 项发布检查、57 项浏览器回归、同步主线后的复验及 3,591 个文件的构建，已推送 `6eb221be06b8eeb404d64a8116ebd923bba7bd7a`。查询[该次运行](https://github.com/Carrick-K7/carrick-games/actions/runs/52432668229)及线上收据，已推送的版本不要重发。下一项为 V01.05 裕廊西 659 的结构和帧率，性能失败的稿次单独保留。

## 2.12.0 · 丹戎巴葛路 78 号橱窗

本批以前一版 2.11.0 的提交 `1cf2ca56ada443637540b47d3145616a0bb91b6f` 为基准。复建与验收详见 [V01.2 记录](qa/visual/window.md)、[建模验收索引](qa/visual/PROGRESS.md)和[实机帧率](qa/materials/README.md)。实际版本以 [current.json](https://games.carrick7.com/reality/current.json) 及 [V4 线上状态](https://games.carrick7.com/release-state/reality.json)为准。

骑楼下转向门牌 78，左右走动可看到西装与折布的位置随视角变化。两边实际玻璃门和内外拉手在原外门框以内，后板深 2.46 米。已测网格、遮挡与街面原位置，保留原有商户列表和步行网络。接下来按 V01.3 复核裕廊西 659 上层。产品台账继续独立验收。

2.11.0 的门厅与新加坡高程包见 `e5167ca7`，浏览器恢复用例在 `1922702d` 等待加载完成。最近一轮 V4 的 157 项发布检查、149 个本款检查脚本和 57 项浏览器回归通过。主线在验证期间前进，重试结束返回 `MAIN_ADVANCED`，未推送 2.11.0。正式站仍为 2.10.0 第 6 代。下一次用 V4 验证 2.12.0 累计差异，包括门厅和橱窗，不补发中间版。

## 2.11.0 · 固定取景与裕廊西 621 门厅

继续使用 `.worktrees/reality-streets`，本轮分支 `codex/reality-models`，端口 5382。实施前核验的[线上 2.10.0](https://github.com/Carrick-K7/carrick-games/actions/runs/52134572656) 为第 6 代，提交 `4de2f0be9f49e7663548274d5773c10fa4a96720`。接手时以本款线上记录和下方 V4 命令为准。开发先对照远端主线，发布与完整验证由干净任务分支上的 V4 统一进行。

在新加坡搜 22241 站，到东北方向约百米的 621 楼北侧，从雨棚下左右走动。可看到信箱、公告栏、拉丝钢门、呼梯按钮及三排灯。纵深和内装为原创模拟，沿用原门点和碰撞。只改这一个门厅。可依[网格与实机对照](qa/visual/README.md)复建 CAD、材质、两城固定视图及车辆转台，按[桌面实测](qa/materials/README.md)复核慢帧。

路网若改变，按[高程包复建](qa/visual/README.md#v01--帧间隔和车轮所在路面)另存并对照 `dist/sg/profiles.bin`，再独立跑 `node check-sg-profiles.mjs`、运营日记录和分区核对。该包消除首次定位公交时整条线路的即时计算，网页启动需要此包，未命中记录或临时改线仍可直接计算。对现行与历史站序的全部采样和中点已对照，70 个运营日的实际结果与上一版一致。实机对照另覆盖 68 对前后视镜车流画面、100 个小地图位置和两城 320 对街景。

依[建模验收索引](qa/visual/PROGRESS.md)，下一处为丹戎巴葛路 78 号橱窗，再复核 JM16 上层、南大 40429、A22、路面和坂田云谷 3B。按对象独立锁定旧版画面、对照实机和软件光栅，保留源图、脚本和验收结果。临时烘焙与重复截图仅放本工作树的独立目录。产品验收仍为 **77 / 188**，本次不提升整区复核或现场证据的状态。

## 2.10.0 新加坡街面与裕廊西 659

本轮工作树为 `.worktrees/reality-streets`，分支 `codex/reality-streets`，端口 5382。交付前实查线上为 **2.9.2**，第 5 代，`642cd30119708efcea731334dd8d0ca11705e600`。当前版本以 [current.json](https://games.carrick7.com/reality/current.json)、[发布状态](https://games.carrick7.com/release-state/reality.json) 和 `npm run release:status -- reality` 为准。V4 已启用，在干净任务分支由根目录 `npm run ship -- reality` 统一处理合并、锁、完整验证和推送。若已经推送，只查状态。

**产品台账通过 77 / 188 项**，余 111 项，其中 7 项已修待验、4 项已复现、6 项资料不足、94 项待核。在游戏目录用 `node verify-milestones.mjs --check` 对照[逐项记录](qa/acceptance.json)，加 `--all` 在全部通过前会返回 2。保留本交接。回放和老版证据仍按当时的版本读取。

| 从哪里体验 | 本轮复查和剩余项 |
| --- | --- |
| K → 裕廊西 659 · JM16 一层 → 从入口驶入 | 走绿色 IN，任选 01–03，停稳后 F 下车，可步行到两道门并返回，开车由红色 OUT 离开。[四种车 24 趟](qa/parking.md)和原有 204 个停车姿态均复查。内部练习道与车位为模拟。 |
| 地图搜 78 Tanjong Pagar Road → Select Fashions | 从骑楼沿街出发，重载后按 W 可继续前进。[301 处骑楼落点](qa/address-review.md)和[588 条跨栋路线](qa/arcades.md)已步检。37 处缺安全落点，只能看地图。M060 还缺逐铺檐高，M061 还需招牌现场依据。 |
| 芽笼路 656、裕廊西 621、友诺士 31A | M068 [三段沿街辨识](qa/street-views.md)通过。M059 已复核组屋门廊、停车楼和[两座垃圾收集站](qa/bin-centres.md)，仍需核对相邻组屋的色带、架空层与雨棚。M184 仍需遮掉实体文字后分区复测。 |

车库改动后，重新执行[三款车的六轮分区检查](qa/area-survey.md)及[公交运营日复测](qa/service-days.md)。分区路程、道路通行和 369 班逐站记录与旧版一致。两份报告都绑定了新的路网、车辆运动、首层净空与 JM16 代码摘要。后续涉及这些文件时，先在临时目录重跑并对照原记录。

[桌面帧率原始记录和复算](qa/materials/README.md)与[离线材质来源](qa/facade/README.md)在本款 QA 目录。本机 `.ci/Reality-2.10.0.html` 保留 16 个机位的昼夜对照，未随游戏打包。核对完成后只保留源文件、重建所需参数、测量和成品，清理可重生的中间贴图与分帧。

[79 路跨城回归](tests/sg-driving.spec.ts)沿用 `reality-berth` 的修复。慢机器读完站名再点暂停可能已过 4.6 秒停站期。在选线时控制浏览器时钟，实际搭乘 400 毫秒后核对 28 / 57、22009 站及未暂停状态，点击暂停后推进 7 秒，再复核深圳 CLD-03 和新加坡返程存档。没有改动游戏停站时间。M014 在本版重新跑了旧 24 站与新 25 站各 12 圈，共 588 次停靠，其中 10 圈夜间。108,835,672 次相邻车辆检查没有碰撞。两套标准车身与街景检查各覆盖 142 块，均无接触。保留原版逐站记录，未覆盖旧回放。

下文为历次检查点。版本、分支、端口及旧发布流程仅适用于对应检查点。

## 2.9.2 乘车读档

2.9.1 在本地通过 55 项浏览器测试，推送 `e2d884e9` 后[云端验证](https://github.com/Carrick-K7/carrick-games/actions/runs/52050578484)通过 54/55。恢复 179 路存档后点击下车，停车提示未出现。当时线上仍为 2.8.0。不要重发此候选。接手时用 `npm run release:status -- reality` 和下方公网收据复核最新版本。

在原用例读档后等 5 秒可复现情况。车已关门驶向 27261，玩家无法在 27251 下车。现在仅在从路边登车、有保留车位、自动乘车且正在站台开门停稳时，读档会暂停搭乘。按 F 下车立即显示保留车位，点击站名则继续。途中、手动驾驶及线路直达入口维持原行为。没有改动存档格式、时刻表或正常停站秒数。

本机按同样延迟分别下车和继续搭乘，前者在原站看到 NTU-02，后者驶向 Hall 4，行驶中拒绝下车。复查 `node check-sg-commute.mjs` 的往返 82,074 步和 [sg-commute.spec.ts](tests/sg-commute.spec.ts) 的车辆、班次、车门、停车位、里程与下车坐标。性能与样件证据保留原测试版号。里程碑仍为 76/188。

## 2.9.1 建模试点

独立工作树 `.worktrees/reality-detail`，分支 `codex/reality-detail`，端口 5367，加载本树的 `source .ci/reality.env`。基于 2.9.0 集成代码 `0ccd38b1`。使用下方的线上入口核实发布情况。仍为 76/188 通过，112 项待完成。保留 2.9.0 回放、分区和性能的原始版号。

| 试点 | 采用结果及复查入口 |
| --- | --- |
| P2　教学楼 | `08e3e01d`。[南大 27111 对侧](qa/facade/README.md)两面共 29 个模拟开间，Material Maker 离线玻璃明暗，保持 18 个轮廓点、地面、屋顶及站台净空。下一处先核裕廊西 659 停车楼，尚未覆盖所有建筑类别。 |
| P3　A22 | `90a109d8`。[前轮](qa/wheel-pilot/README.md)在站台距离可见。build123d 截面和孔位映射到网页网格，两前轮各 480 个三角形。每侧 119 个转向输入通过，原车门、后轮、驾驶位和 B9TL 对照不变。螺母细节为投影，不能代替实测尺寸。 |
| P4　双面站牌 | `c11a7e4a`。[站杆修正](qa/sign-pilot/README.md)覆盖 38 处 76 面，杆顶收到外壳底面。CAD 外壳仅近看有明显差别，实体三角面由 30 增至 808，留在 QA。站台其余造型、护栏及排水仍待逐处核对。 |

复查命令为 `node check-ntu-facade.mjs`、`node check-a22-wheel.mjs`、`node check-sg-signposts.mjs`，均纳入本款测试，不需本机安装制图或 CAD 软件。本机 `.ci/Reality-comparison.html` 包含 24 组对照，已验证 1366 和 390 像素视口。最终机位在 `.ci/final-views/`，覆盖 1280 × 720 的软件 WebGL 和 WASM、179 路驾驶位、南大站外与 A22 站台昼夜画面。未覆盖手机真机。原始试样与截图在各自独立树保留，网页包不加载这些试验文件。

[2.9.1 桌面帧率](qa/materials/README.md)已复核。初稿的后视镜、南大和地下站场相对降幅未达标。采用 `57719cc9` 减少同一视角下重复的 WebGL 调用，保留镜面更新频率。运行 `node check-render-state.mjs` 和 `node qa/materials/profile-audit.mjs detail` 复核。两条渲染路径前后 10 张同机位 PNG 完全相同。RTX 5070、Chrome 159、1080p 五场景各三次，中位帧率 144.9 FPS，最慢 1% 三轮中值最低 65.6 FPS，最大下降 5.5%。

2.9.0 最后三轮完整验证各通过 55 项浏览器测试，均在推送前遇到主线更新，V3 最终返回 `MAIN_ADVANCED`。2.9.1 含上述集成成果，只通过 V3 交付新候选。不要补发 2.9.0。保留独立树的原始记录。

## 2.9.0 集成进度

**里程碑**　[台账](dist/validation/milestones.json) 共 188 项，76 项通过，112 项未通过（6 已修待验、4 已复现、6 资料不足、96 待核）。保留本交接，待全部通过后按 Carrick 的要求处理。仅取消独立玩家盲测、外部关图试驾和私人同日实车计时要求，保留游戏内复跑和公开资料核验。

- 工作树为 `.worktrees/reality-swarm`，分支 `codex/reality-swarm`。根目录加载 `source .ci/reality.env`，本树端口 5320。本节的 `.ci` 是 2.9.0 工作树的本机证据，不随发布包上传。
- 本轮开始时线上为 2.8.0（`a523a93cb1773142295c7fe56d8bae521223609f`）。接手时查 [current.json](https://games.carrick7.com/reality/current.json)、[目标收据](https://games.carrick7.com/release-state/reality.json) 和 `npm run release:status -- reality` 确认实际版本。文档中的本地复测不作为上线证据。
- 三个并行树 `reality-vehicles-merge`、`reality-hubs`、`reality-roads` 的车辆、站场和出口工作已分别集成至 `be3875d5`、`9fb623b3`、`0c196cd1` 并在此树继续修正。原工作树和未提交内容保留，接手时先对比差异，勿重复集成。

## 已解除的阻塞

| 范围 | 结果和复核入口 |
| --- | --- |
| M014　179 路 | 旧 24 站第 19 站附近 7,654 米夜间互等已解除。还处理了分叉路口、汇流刹车和环岛占位。两种站序各 12 圈，588 次停靠，108,835,672 对邻车检查均通过。[日期和命令](qa/ntu-biology.md) · [当前台账](qa/acceptance.json) |
| M030　站场 | 129 次停靠中 106 次修正路径、21 次确认站台偏移、2 次空车，待查为零。[分项复核](qa/hubs-offsets.md) · [804 个方向和 369 班车](qa/service-days.md)。另修复淡滨尼地铁 D 口公共换乘区装饰窗侵入步道，58 次停靠、116 趟车和 6,745 个步行样点复测通过。 |
| M181　走查 | 按最新选道和站场逻辑重跑六次。三款小车各 649,785 个行驶方向、8,118.385 公里，55 个规划区与 332 个分区已对账。[分区口径](qa/area-survey.md)。另核对汤申路引道高程改变的四个转向，禁转及可达关系相同。 |
| M045–046　标牌 | 216 组出口、432 块牌面，已做几何和遮挡抽查，PIE 8A 等已调整。牌面中心分区与实际驾驶位可读性分别计算。逐牌实景核实仍为零。 |
| M069　车辆 | [12 款车、63 条参考来源](qa/vehicles-sources.md)。32/36 个尺寸可对照，最大偏差 1.806%。A22、B9TL、双门 A95、K230UB 的车高和部分近照待核。 |

增站前两版保留于 `milestones.html?snapshot=2.7.0` 与 `?snapshot=2.5.0`。当前 179 与 199 两线留存 1,060 张昼夜回放。运营日按公告从 12 月 27 日起区分，个别旧公开表仍未更新。离线短测覆盖两城五次进入、停车读档与 179 起步。90 分钟历史长测对应 2.7.0。M187 的 12 条在线与离线行程仍待逐条复验。

## 路面试点与下一阶段

P1 用 Material Maker 1.8 离线制作一张 256 × 512 沥青颜色贴图。[生产方法及对照](qa/materials/README.md)。原版和试样的 9 组同机位画面、216 帧行驶片段在 `.ci/p1-before`、`.ci/p1-samples`，并排短片 `.ci/p1-comparison.mp4`。驾驶位六个光照与后端组合见 `.ci/p1-cab-new`。M054、M067、M124 和 M184 独立判断，三处材质对照无法覆盖全部街区标线、照明与辨识度。

1. [M124 桌面性能](qa/materials/README.md)通过。五个场景三轮中位均为 144.9 FPS，最慢 1% 三轮中值最低 69.5 FPS。原版有长帧，继续跟踪交通刷新、纹理更新和系统负载。2.9.0 的完整浏览器回归 55 项已通过，后续样件见本文顶部。
2. P2 后续对应 M057、M059–061、M068。先复核南大 27111 站附近教学楼和裕廊西 659 停车楼的沿街面。现有关联 11,582 栋组屋、9,189 个入口和 11,450 个营业点，仍有 111 个位置缺安全步行落点。保留首层、原始建筑索引、动线、车道净空。
3. P3 对应 M069。复用 A22 的方法前核实其他车的轮舱、转轴及倒角，再比对直行、转向、靠站、开门。P4 对应 M063 和 M066，复用站棚、护栏、排水沟时逐处核对路缘与坡度。两阶段都不增加网页依赖。

## 新建模工具接入参考

- **位置和单位**　[sg-net.js](dist/sg-net.js) 的 `xy` 使用米，X 向东，Z 向南，Y 向上。X = (经度 − 103.82) × 111290，Z = (1.35 − 纬度) × 110575。车辆零航向朝北，正向量为 (sin h, −cos h)，角度为弧度。原始二进制里的部分坐标和高度按分米存储，先检查加载函数。确认轴向、尺度、模型原点和地面高度后再导入。
- **建筑**　从 [sg-world.js](dist/sg-world.js) 的分块绘制、[geo.js](dist/geo.js) 的几何接口和 [sg-streets.js](dist/sg-streets.js) 的街面开始。保护建筑分户见 [sg-frontage.js](dist/sg-frontage.js)，地址关联见 [sg-property.js](dist/sg-property.js)，步行落点见 [sg-arrival.js](dist/sg-arrival.js)。保留原轮廓、建筑索引、门点、门牌、地面净空与碰撞关系。先试 New Bridge Road 181 或 Ang Mo Kio Avenue 6 的 729 座。图像仅作视觉参考，颜色、店招外观和部分附属设施仍属模拟。
- **车辆**　先读集成树的 [sg-fleet.js](dist/sg-fleet.js) 及 sg-coaches、sg-saloon、sg-doors、sg-running。小车见 [sg-cars.js](dist/sg-cars.js) 和 [sg-coachwork.js](dist/sg-coachwork.js)。保留随动轮盘、转向轴、门铰链、驾驶位眼点、镜头、雨刷、转向灯和碰撞包络。可先用 A22 比对打满方向时的前轮、开门后的站台间距与驾驶视野。
- **验证资源**　[资料与许可](DATA.md)、[门牌及入口核对](qa/address-review.md)、[车型出处](qa/vehicles-sources.md)。按原始来源保留授权和署名。先用 `render-sg.mjs` 在同一机位比较昼夜和雨天，再测真实驾驶、步行、地库切层、开门和车身扫掠。验收时保留旧基准，新增运行依赖须单独确认。

## 恢复开发与交付

先核对机器、路径、`git status -sb`、`git worktree list`、origin、`git ls-remote --symref origin HEAD refs/heads/main`、`git fetch origin main` 与目标差异。保留他人的工作树。按[本款指南](AGENTS.md)复跑，产品台账用 `node verify-milestones.mjs --check` 查看一致性，`--all` 仍应报告未通过项。正式交付在根目录使用 `npm run ship -- reality`，由 V4 同步、重算锁、完整验证、推送并跟踪。若已推送，仅查询状态。避免重发线上版本。

---

## 2.8.0 历史检查点

2.8.0 修改两城手动驾驶输入、挡位和报站，新加坡补齐环顾与公交转向灯。操作见 [驾驶与公交](DATA.md)。历史回放和长测仍为 2.7.0。

**2.8.0 驾驶与报站，产品里程碑 37 / 188 项通过，剩余 151 项。** 按所有者要求保留本交接，优先交付当前可用版本。发布结果以线上收据为准。完整范围见 [19 阶段里程碑](MILESTONES.md)、[目标](GOAL.md)、[数据与重建说明](DATA.md)。逐项结论、命令与来源见 [验收台账](qa/acceptance.json) 和 [游戏内验收页](dist/milestones.html)。

| 状态 | 数量 | 交接重点 |
| --- | ---: | --- |
| 通过 | 37 | M001–014、016–022、028–029、032、040–041、058、090、095、102、118–120、122–123、125、181 |
| 已修待验 | 2 | M081 线路台账、M104 停车后找车 |
| 已复现 | 13 | 先完成大巴窑和其余转换站复测 |
| 资料不足 | 4 | 保留所缺资料和来源，不能把估算标作实测 |
| 待核 | 132 | 依验收台账逐项复核 |

所有者已移除独立玩家盲测、外部关地图试驾记录和同日型同时段实车计时的要求。保留游戏内复跑、导航与计时检查。没有外部记录的项目不填实测值。

## 原工作树存档

1. 常驻工作树为仓库根下的 `.worktrees/reality`，分支 `codex/reality` 已锁定。每次开发先按 [局部约定](AGENTS.md) 核对机器、路径、状态、工作树、origin 和远端默认分支。运行 `git ls-remote --symref origin HEAD refs/heads/main`，跟踪分支落后就先 fetch。最后一次只读核对的 main 为 `3a9740b49c60a31ef6f91af4c09d72c62d6c9c43`。
2. 2.7.0 源自本地 2.6.0（`5f507d603459a8ea194d573dacc205c6ab51d9eb`），合入 2.5.1 的门户改动（`f1f70479ae455b5f2a3186517187db0133224c6e`）。独立交付分支为 `codex/reality-ship-270`。保留常驻工作树的本地 AGENTS.md 修改及下列大巴窑草稿。
3. 从常驻工作树根目录加载 `source .ci/reality.env`，端口 5183。用 `npm run release:status -- reality`、[当前版本](https://games.carrick7.com/reality/current.json) 和 [发布状态](https://games.carrick7.com/release-state/reality.json) 核对版本与提交。已推送的候选只查询进度，不重复发布。

## 已完成的主要工作

- 2.6.0 已接入新加坡车型 Mercedes-Benz E 200、Porsche 911 Carrera、Honda Jazz Crosstar e:HEV，来源与尺寸见 DATA.md。另含道路建筑净空、车辆连续性、公车声音、键鼠驾驶切换和设置标签页。
- 2.7.0 已复跑文礼、先驱、南大 179 路，保留[四圈记录](dist/validation/coach-179.json)、[校园站位](dist/validation/campus.json)和昼夜画面。修正 199 路会车、PIE 车流、坡面、雨棚与桥下净空。工作树内的 `.ci/reality/SG-179-Pioneer.mp4` 只覆盖先驱段早期版本。
- 新加坡已核裕廊东、肯特岗、圣迈克尔、碧山、兀兰临时总站、Gali Batu、机场货运区和两处改道站。裕廊东[复测](dist/validation/jurong-east.json)覆盖 37 次停靠、32 趟试驾、74 次旧存档恢复和 12,411 组邻车检查。站台几何、车位分配与步行线的估算范围见 DATA.md。
- M125 [离线长测](dist/validation/endurance.json)使用较早的 2.7.0 校园离线包，摘要在报告内。Chromium 147 关闭 WebGL，断网运行 5,547.2 秒，切图 11 次，恢复 10 次，179 路完整 24 站，无页面错误。后续站场更新尚未重跑长测。没有物理 GPU 或真实设备性能结论。

## 下一步里程碑

1. **M015 大巴窑 52009**。当前运行版未接入草稿。本机工作树的 `.ci/reality/sg-toa-payoh.js` 和 `.ci/reality/sg-terminals-toa-draft.js` 保留草稿及注册示例，`.ci/reality/tpPeak2.log` 保留诊断。这些是忽略文件，换机前需另存。恢复时只把前者放回本款 dist，并在现有 sg-terminals.js 增加导入、注册。先修 232 路从 52189 回场的停滞，再查 142 路 B1、143 路 A1 倒车、反向下客及施工位 A8/A9。参见[车位与施工记录](https://landtransportguru.net/toa-payoh-bus-interchange/)。按 check-jurong-east.mjs 的方式验证所有 45 次停靠、邻车、步行和存档，未验证前保持待验。
2. **M023–027** 依次处理勿洛、武吉巴督、盛港、淡滨尼、义顺。**M030** 汇总 129 次偏移，保留 [109 次原始记录](dist/validation/bus.json.gz)，复测兀兰 24 次分台。不要覆盖原始偏移量。
3. 补 M081、M104 和剩余道路、标牌、车辆、区域与性能验收。2026 年 12 月 27 日起再根据 27111 站实际情况核查站序和旧存档。两城同源存档分开，换域参照[存档转移说明](../../docs/independent-apps/README.md)。

## 验证记录与复跑

- 本款目录执行 `node verify-milestones.mjs --check` 已通过。`node verify-milestones.mjs --check --all` 返回 2，表示尚未全通过。[2.5.0 历史快照](dist/validation/milestones-2.5.0.json)保留当时 14 项通过，2.5.1 的门户返回链接和版本标识已保留。
- 交付前修复了 check-sg-driving.mjs 的 10 路旧里程定位。肯特岗出口缩短 8.665 米，已将采样点对回原吉宝路坐标，道路编号仍要求 2809。单独运行 `node check-sg-driving.mjs` 已通过，含 878,592 步连续性检查。完整发版验证由根目录 `npm run ship -- reality` 执行。
- 继续时从工作树根运行 `npm run plan -- origin/main`、`npm run typecheck -- reality`、`npm run test:unit -- reality`、`npm run verify:release --workspace games/reality`、`npm run verify -- reality`。浏览器任务串行。手动复核两城续玩、K 停车、F 上下车、5 查看公交、T 控制车门及设置中的声音和驾驶模式。
