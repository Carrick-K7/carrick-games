# Carrick Villa 交接

建模时把试导出的网格、材质通道、试拍和视频中间帧放进当前工作树的独立临时目录。迭代时复用该目录，视频尽量直接送入编码器。核对成片、对照页和源文件后，清理本任务可重建的草稿。若任务中断，恢复时按输出清单逐项确认再清理。保留建模源稿、制作脚本、素材授权、正式资源、验收记录和剪辑工程引用的原帧。不要批量清空共享目录或其他工作树。

- 1.65 [长榻的羊毛盖毯](assets-sources/MERINO.md)沿坐垫裁片和前缘实长放样。改长榻、木座或缝合线时重查贴合、木座净距、两档布料与第 63 格接触图。靠近落地灯可见花园岛的树冠，改户外材质后复查首次编译与上下文恢复。

- 1.64 [分室灯具](assets-sources/LAMPS.md)覆盖八个房间的十六盏灯。变更布罩、灯脚、底座或灯具位置后，复测茶室轴孔、客房地毯、灯泡对位和关灯对照。贴图与索引替换完成后再启动单元测试。首次经过客厅灯旁的长帧和全宅 P99 归 M23 跟踪。

- 1.63 [弯木座椅](assets-sources/SEATING.md)分开餐厅与楼上两批九件。改横档、座面、地毯或椅子位置后复查 36 个毡垫、座垫和立柱的净距、两道穿销、扫地机通道。保留书桌椅的双色弯板和阅读椅的弧形扶手。

- 1.62 [矮几、花枝与托盘](assets-sources/STILL-LIFE.md)为八张几分别按裸地或毯高定位脚垫。动桌脚后复查 30 处支承与扫地机净空。花瓶和烫金泵瓶分别使用釉面与常规材质，需在日光、侧光和夜间核对。近档托盘与棉片分开，远档也保留翻边和内凹。

- 1.61 [壁炉和储柴](assets-sources/HEARTH.md)将炉架、三根柴、五根储柴和炉台分层安装。改动木柴与砖石后检查承托间隙及茶柜净空，重算炉火和储柴共用的四通道光照图、室内外光照及反射。熄火与点火都要检查，录像不得用作帧时间依据。

- 1.60 [客厅坐垫和靠枕](assets-sources/UPHOLSTERY.md)给 9 套沙发保留 4 套独立纹理坐标。改动沙发和邻近框架后重算接触影、室内、地面与日照，检查 20 处靠背、17 处枕面和居民座位断面。近远两档的滚边和针脚均需通过搭毯穿插检查。客厅横移会扫过兔子腿部，换毛发或骨架后重测毛发形变的首次绘制和上下文恢复。

- 1.59 [手结毯穗和北廊](assets-sources/BINDINGS.md)把楼梯口的长毯落在连续楼板上。改毯宽、厚度或结穗后校验五档投影和两侧包围，复看楼下、客厅、茶室、停机坪及木地板横移。G700 活动件逐视点测量包围，保留原可见距离和舱内状态。

- 1.58 [亚麻窗帘和青铜轨道](assets-sources/DRAPERY.md)将六片固定侧帘分别纳入室内光场、地面接触影和日照。五组活动帘的折深和亮度随轨上间距变化。改褶面时重测中缝斜视、十二个位置的轨口和窗石净空，并核对开合动画的逐帧耗时。

- 1.57 [影院圈绒与健身房橡胶](assets-sources/FLOORING.md)为室内地面展开切边和衬底。核对影院人字纹的十字接缝、健身房浅色碎料与六类铺面的法线，注意保留室外铺装的独立模块。1.56 在远端独立手机入口超时，本版合并核验墙面与地面。软件渲染适配与材质变更后重跑 `audit-cold-eye.mjs` 对照全幅像素。

- 1.56 [青瓷、橡木护墙与四个面板](assets-sources/LINING.md)把客厅开关移到压顶上方，茶室门洞和主卧净空不变。验收时要在实装墙面检查砖缝深度、铜框和瓷键的前后关系，另查远处护墙板的暗点。素材短读时保留整套首帧材质。

- 1.55 [顶灯与顶角线](assets-sources/CEILING.md)保留原有照明控制。北梯两盏移到西侧实体板下，金属挡光环、乳白玻璃与石灰顶面分开验收。重排灯具先用 `bake-room-field.mjs` 重算室内天光，随后复核地面、太阳图与环境测站。

- 1.54 [楼梯、电梯和玻璃连廊](assets-sources/ASCENT.md)分别按观察眼选择精度。改拉丝件时要检查折边与环件的纹理面积、掠光纯黑像素、楼层切换前后字模跟随，以及连廊上下表面的透明排序。1.55 已把两层北梯双头灯固定在西侧实板。

- 1.53 [门窗压条与胡桃木门套](assets-sources/OPENINGS.md)保留固定窗双面透视和原有通道。窄青铜件独立使用投影平面校正，复查垂直窄边的条纹、门槛踏条与室内净宽。改窗框或玻璃后还需检查北侧遮雨顶、玻璃栏杆、侧窗雨滴和共墙遮雨。1.52 在远端 WebKit 的第二次触摸前超时，未独立上线。1.53 一并接手其改造，初始帧也要能立即照料身边的宠物。

- 1.52 [阳台栏杆、屋顶与廊下](assets-sources/TERRACE.md)保留两层标高和玻璃分格，贴图共用时仍须单独保留屋顶的桌椅接触光。改动后重查逐相机的近远压爪、靠窗樱桃树净距、雨夜端面、楼梯间和两侧铺装的排水槽。

- 1.51 [主宅石灰岩与门廊照明](assets-sources/PORTICO.md)沿用原来的结构、门槛与感应区。石面与双通道贴图共同验收。改动固定遮挡后用当前版本清单重新检查日照、地面和 96 个测站。旧门楼不得重新进入离线日照。门灯近景要复核开关两态的棱纹和相邻石色。

- 1.50 [雨中的车道、赛道与窗玻璃](assets-sources/RAIN-OPTICS.md)沿用原始天气时间与窗格编号。水膜只占硬件主视图半浮点颜色的备用通道。重构合成、窗格、树位及赛道时复测玻璃正反面、车库共墙、上赛低视点、夜雨和上下文恢复。独立的安防相机和软件 WebGL 保留天空反光。

- 1.49 [客厅近景](assets-sources/SALON-CRAFT.md)保留茶几位置，杯碟及灯罩按视距替换几何，远近两档必须同步校核。织物两张图一起切换。改造后重建地面和测站，复核阴影、相机切换、热加载失败和上下文恢复。茶室的大壶、小壶与盖碗独立。

- 1.48 [房间与庭院反射](assets-sources/ROOM-RADIANCE.md)在硬件主视图测量两层立面和室内光照。改固定几何后先核对地面和太阳光图，再检查反射测站。白天重点看深蓝 SUV 的侧翼、门廊和窗外树梢，晚上看室内灯光、窗帘及玻璃透视。独立验证上下文恢复和失败回退。

- 1.47 [室内外接触光与窗边采样](assets-sources/CONTACT-LIGHT.md)新增硬件线性 HDR 合成、近处遮蔽、2 厘米地面光照图及斜视木板采样。移动固定柜体、座椅和灯具后，重算高精度与兼容地面光照图，复核日间、壁炉、明暗交界、门廊格栅和柜门。保留独立的安防相机与软件 WebGL 路径。

- 1.46 [主宅材质与实机验收](assets-sources/ATELIER.md)新增橡木、水磨石与石灰抹面的线性粗糙度和法线，支撑面先开倒角再裁切。硬件路径与宿主的 4K 画布对齐。复测 165 个固定机位、30 段横移及五处已有镜面，区别 Cycles 参考、WebGL 实机和正式收据。保留独立的机位集与原图，清理可重建的中间帧。

- 1.45 [庄园设施与户外活动](assets-sources/ESTATE-WORKS.md)沿用五个车位、维修区障碍和 G700 牵引路径。变更机库或机身时复核移门全行程、前轮轴和机腹净空。球车近距离保留，挡住击球视线时隐藏。屋顶三台烤炉各有热度指针，按[实机路线](tests/villa-outings.local.ts)检查升温、翻面、降温和离开后的复位。工具与充电架仍为陈设。

- 1.44 [庭院与水岸](assets-sources/GARDEN-NATURE.md)保留原有树位、树干碰撞、果位和池岸危险区。秋千和边牧喂食器之间按朝向选择交互。调整树冠时核对剪影与着色，在池畔检查花梗、叶柄和真实泥底的接触。南区实例树与庄园近树共用叶图，分开处理树冠法线。

- 1.43 [主宅织物与餐厨](assets-sources/DOMESTIC-CRAFT.md)保留座位、出水点和冰箱双门枢轴。沙发换形后需重跑双向穿插测试。冰箱冷藏标记是固定的器物细节。实机厨房路线接在 `villa-garden.local.ts` 的水槽场景，触屏喂蓝鹦鹉时按 ID 核对另外六只宠物。

- 1.42 [车身与行走机构](assets-sources/COACHWORK.md)用原来五套车身、前后舱和车库选装数据。更新车轮前先核对转向轴、轮辐、制动盘和不随盘旋转的卡钳。820RR 只改了整流罩和尾段。没有新增手、衣袖或镜子。

- 1.41.1 [窗边小记](src/villaReading.ts)保留装帧与翻页，系统减少动态效果时直接换页。游戏操作沿用 1.40，手和衣袖暂缓，不新增镜面。核对[回家路线](tests/villa-homecoming.local.ts)的书签、窄屏和键盘关闭。返回门户分别记录主框架请求与文档就绪耗时。

- 1.40 [宠物近景](assets-sources/COMPANION-PORTRAITS.md)包括边牧、泰迪、猫、两只兔和两只鹦鹉。边牧继承原犬记录，泰迪有独立卧垫和餐盘。猫狗正脸使用 Blender 预制截面。核对[旧六槽数据和按份领取](tests/villaPetFeeders.test.ts)。改头部时核对[正面视线与手喂](tests/villaCompanionPortrait.test.ts)、[定时喂食](tests/villaPetFeederJourney.test.ts)、[合批和贴合](tests/villaCoatPlumage.test.ts)及[回家路线](tests/villa-homecoming.local.ts)。

- 1.39 [潮州工夫茶](assets-sources/GONGFU.md)在主宅一楼茶室，三款乌龙可选圆珠小壶、宽腹大壶或盖碗。核对[窄屏换壶、暂停和续斟](tests/villa-gongfu.local.ts)、[按体积分杯与换壶合盖](tests/villaGongfu.test.ts)、[两壶流口与内腔尺寸](tests/villaGongfuWare.test.ts)、[端杯与重力液面](tests/villaGongfuCarry.test.ts)。保留茶吧、原有十八罐和六大茶类，居民仍关闭。

- 1.38 南区林带与路面的[验收路线](LIFE.md)从主宅南路通往两条赛道和球场。[五种树和沥青](src/villaSouthFinish.ts)复用林地图集与石粒贴图。保留[球场树位](src/villaGolfCourse.ts)和[湿路着色](src/villaWeather.ts)，改动后核对[11,454 株树和 56 段路面](tests/villaSouthFinish.test.ts)，再复测[双赛道计时](tests/villa-circuits.local.ts)及[全场 18 洞](tests/villa-golf.local.ts)。

- 1.37 驾驶席的[验收路线](LIFE.md)覆盖五辆汽车。[握圈和五联表](assets-sources/COCKPIT-FINISHES.md)复用车漆数据纹理和原仪表合批。改材质时检查[皮革与清漆通道](tests/villaCockpitFinishes.test.ts)，改表圈时复算离线剖面，保留[驾驶位](src/villaRoadSight.ts)、转向轴和指针动画。用[收藏车库](tests/villa-garage.local.ts)复测五车开合、内饰选择、行驶互锁与读档。

- 1.36 主宅五金的[验收路线](LIFE.md)覆盖主卧、卫浴和厨房。[乳白玻璃灯](assets-sources/DOMESTIC-OPAL.md)用离线曲面剖面生成。更改[变轴柜门](src/villaWardrobe.ts)时同时复核[相邻门净空与移动铰座](tests/villaWardrobeHardware.test.ts)、[双台盆](tests/villaSuiteFinishes.test.ts)和[电器旋钮](tests/villaFurnitureAtelier.test.ts)。衣柜与冰箱沿用各自的开合状态。

- 1.35 主宅材质的[验收路线](LIFE.md)从客厅窗边到主卧、客卧和双台盆。[墙顶与床头](tests/villaCrown.test.ts)、[沙发与活动布帘](tests/villaRoomTextiles.test.ts)、[木石饰面](tests/villaSurfacePolish.test.ts)与[屋内织物](assets-sources/HOUSE-QUILT.md)共用本地资源。镜面要从干净的作者提交按[采集说明](assets-sources/INTERIORS.md)重建，保留作者命令、提交号和五处原始取景的来源。回归时额外用 `VILLA_MIRROR_GL=1` 实测镜面着色器。

独立入口基于 1.26.5 的场景和玩法，应用版本从 1.26.6 开始。核对[当前版本](https://games.carrick7.com/villa/current.json)后[直接进入住宅](https://games.carrick7.com/villa/)。保留住宅、庄园、宠物、车型、飞行、机场及地图与住宅管理。原始资产和来源见 [assets-sources](assets-sources/)。

- 1.34 私人航空的[验收路线](LIFE.md)从 **N** 或 **P → 车辆 → 私人航空** 进入。开发基线为 1.33.0，交付状态以[线上收据](https://games.carrick7.com/release-state/villa.json)为准。按 [G700 导览](G700.md)复测三条环线、机组接管、客舱服务、舷窗、夜床和返场。保留原有驾驶、登机、门梯和起飞互锁。[本机日志](src/villaGrandJournal.ts)只在完整返场后加入一条记录，保留航线选择和最近八次行程。
- 改客舱模型时对照[夜航实景流程](tests/villa-grand-trip.local.ts)的 21:15 上海赛道、会客区 1 号座、主卧床边和躺卧视角。核对[餐盘与床品](tests/villaG700ServiceModel.test.ts)、[过道和舷窗](tests/villaGrandPassage.test.ts)及[模型预算](src/villaGrandJetModel.ts)。保留六个客舱网格，含仪表预留索引的三角形总数低于 88,000。另测日间、窄屏和横竖屏切换，检查切页暂停与刷新后重读。正式验证与本机夜航流程分别记录。
- 1.33.0 的[庄园假日](LIFE.md)按 **U** 或在家居页进入。18 洞及球车、果园和菜地、钓鱼、天台烧烤、野餐和泳池沿用原场景。修改地形、树位及站位时检查[全场实打](tests/villa-golf.local.ts)及[庭园活动](tests/villa-outings.local.ts)。手册与暂停菜单冻结活动，收获与整洞成绩在[本机保存](src/villaHolidayBook.ts)。
- 1.32.0 的[收藏车库与赛道](LIFE.md)按 **Y** 或在车辆页进入。车门、车窗、舱盖和活动顶篷操作当前实车，开合包络和行驶互锁必须一起维护。五辆车的选配分车保存。Model S 和 Cayenne 的中控屏在赛道上自动换图。圈速和幽灵按两条赛道及六款车辆分别保存。保留两组[驾驶舱射线](tests/villaCircuitDisplay.test.ts)、[逐车驾驶](tests/villaCircuitDriving.test.ts)和[浏览器计时](tests/villa-circuits.local.ts)验证。
- 1.31.0 增加[布置房间](LIFE.md)和家具、寝具、卫浴与露台细节。按 **J** 或从家居页进入。保留既有镜面射线和[底图采集记录](assets-sources/INTERIORS.md)。改台面或墙体时一起核对 [17 处摆位](src/villaDecorLayout.ts)和[收藏存档](src/villaDecor.ts)，重新测量可用净空。
- 1.30.0 增加[回家后的互动](LIFE.md)。按 **P** 的家居页可分区调整、保存并召回晚归方案。门前的狗和猫按作息回应 **X**，靠近可按 **F** 抚摸。茶吧和茶室的茶泡好后都可端走，入座按 **B** 读《窗边小记》。窗帘、灯光、车辆停放和书签按设备分别保存。保留入口、楼梯、阳台门净空和原有喂食优先级。
- 1.29.0 的[手动驾驶](src/villaHandling.ts)覆盖五辆汽车和门前的张雪 820RR。普通制动、急刹、松键换向和自动导航接管都要保留。摩托车继续使用 `scooter` 内部标识，未更换存档键。车型资料、按键和回归入口见[庄园导览](ESTATE.md)。
- [封面](public/cover.webp)是本版客厅实机取景。Chromium 用游戏 WebGL 渲染器按 640×400 直接导出 WebP，自定义时钟 19:05，点燃壁炉，安排狗和猫在地毯上休息。镜头位于 (−9.40, 0.462, 3.59)，朝向 (−9.59, 0.358, 2.27)，垂直视场角 43°。画面未叠加界面。门户另存自己的展示素材。
- 1.28.0 的车辆、独立机库、双赛道、球场、暂停入口与场地数据见[庄园导览](ESTATE.md)。Esc 或右上角暂停键进入菜单，切换标签页后等待主动恢复。保留公共首帧和菜单内的返回全集链接。
- [控制器](src/villa.ts)和[独立入口](src/main.ts)分开。保留 `carrick:villa:house-clock:v1`、`carrick:villa:look-sensitivity` 与 `carrick:villa:pet-feeders:1`，多标签喂食器只允许一个写入者。
- 从根目录执行 `npm run verify -- villa`，需要 Chromium 和 WebKit。首次点击获取指针，打开帮助暂停，调整窗口不重建场景。Ctrl+K 离开时先等同源门户文档就绪，再检查焦点、旧控件清理和指针释放。真实浏览器跨页返回也要检查。
- [室内设计](../../docs/villa-1261-design/)仍需确认主卧隔断、客厅护墙板和影院墙。保留 1.97 m 通道、第四格衣柜互动与南墙护墙板。[庄园](../../docs/villa-126-structure/)树环留有间隙，补查其他场景根的阴影投射物。
- [居民](../../docs/villa-125-residents/)继续暂停。保留[机场远距可见机舱](../../docs/villa-124-airport/)。软件渲染数据仅用于回归对照。
