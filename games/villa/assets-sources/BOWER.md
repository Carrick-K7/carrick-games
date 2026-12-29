# 两间卧室的实木床与曲线床头

1.66.0 对应 M11.01、M11.02。沿用主卧的灰绿色与象牙色，次卧用更浅的亚麻色。保持床位、宽度、躺卧视线与室内动线。

## 同一副图样的两种宽度

- 用 build123d 0.15.0 运行 `"$py" games/villa/assets-sources/shape_headboard.py --check games/villa/src/villaBedCuts.ts`。 [原始图样](shape_headboard.py)给出曲线上的位置、切向和偏置。两间房分别有 125 个位置，另存五套构件截面。以毫米制图，安装时统一换为米。[床头轮廓](../src/villaBowerProfile.ts)让弧面的木线和细铜条共用一条基准线。
- [软包](../src/villaHeadboard.ts)由七个独立鼓起的裁片组成。沿八根纵向滚边、两道横向收口和缝进背板的压条定型，背面与弯曲上沿另行封边。铜条宽 2.4 毫米。装配前先按同一弧肩敷一层 1.4 毫米的深色绒面衬布。初样从上方可以看到滚边末端的深红色胡桃木三角，修订后用同色系织物连续铺入接缝。弯肩处的侧布按边线累计实长与正背面的实际深度展开，避免两面的纹理坐标在侧边压成一条线。
- [床框](../src/villaBedRail.ts)包含床尾、两侧围板、床头背面、角木、铜脚箍、木脚、毡垫和内部支承。每床十根排骨架落在两侧托条和中梁上，顶面标高为 437 毫米。靠墙方向也保留封板。主卧毡底 26 毫米，次卧 27 毫米，按各自的地毯绒高就位。
- [安装](../src/villaBowerStock.ts)将两张床分开处理。依据屏幕投影切换截面，不会因为一间卧室的近景让另一间同时切换。木料使用实际方向取纹，金属保留自己的拉丝坐标，软包取原有织物样片。[局部接触阴影](../src/villaInteriorContacts.ts)与[脚位](../src/villaBedroomLayout.ts)共用标高和纵向偏移。
- [床架回归](../tests/villaBedRail.test.ts)和[全屋安装](../tests/villaFurnitureAtelier.test.ts)检查曲线、包边、与墙面距离、滚边和支承。脚位使用每脚五个落点，两档精度各自检查。每间卧室、每档精度各量六道拼缝，每缝横向四个位置、纵向四个标高，共 384 处。要求每处的衬布正面和背面落在 1.8586、1.8600 米深度，线缝无孔洞。调整支脚、绒高或床位后重测接触与反射。

## 对照与复核

以同一浏览器、固定时钟与视角检查两个构建。使用 [机位表](bower-views.mjs) 与 [capture-atelier](capture-atelier.mjs) 复拍。原版和新版的标签分别以 `165m`、`166m` 结尾。每组先用 [audit-atelier](audit-atelier.mjs) 复核摘要与画面，再在根目录运行 `node games/villa/assets-sources/audit-bowers.mjs 165m 166m`。4K 只检查静态细节。

- `bower` 组采用 `bedframes morning,day,night,unlit 1920x1080`。
- `bower4k` 组采用 `bower-sage-tuck,bower-sage-wire,bower-sage-cornice,bower-sage-key,bower-sage-brass,bower-sage-shoe,bower-flax-arc,bower-flax-ankle,bower-flax-back,bower-flax-rib day,night 3840x2160`。
- `bowerwalk` 组采用 `bower-sage-suite,bower-sage-foot,bower-sage-turn,bower-sage-rest,bower-sage-tuck,bower-sage-key,bower-flax-cover,bower-flax-shoe night 1920x1080 121`。
- `renew166` 组采用 `bower-sage-turn,bower-sage-tuck,bower-sage-cornice,bower-sage-key,bower-flax-arc,bower-flax-ankle day,night 1152x648 0 --recovery`。

### 2026-12-29 · 本地同机复核

- 两档床框和头板的实尺寸检查通过。重做室内光场与精细接触图，座面烘焙覆盖 2,285,515 个三角面、63 块接收面，每个有效纹素投 256 条射线。重算日照的 682,346 个有效采样和 287 个投影物。复核四组室内反射，每组 24 面。重做后逐项复算比对。
- 首轮全量单测定位到接触测试还在按旧的三个分量推导床脚位置。改为从实际枕端方向和脚位独立推导四个有向坐标。随后类型检查通过，240 个测试文件中 2,588 项通过，1 项条件跳过。另开启 `VILLA_MIRROR_GL=1` 运行 8 项 WebGL 测试，全部通过。生产打包 61 个文件。
- 主卧、次卧各 11 处细节取早晨、日间、夜间和关灯四种光照，共 88 个局部检查。按真实弧形表面深度分别投影鼓包和分缝，沿 72 毫米的纵向截面取中位数。两间房、四种光照下，六道缝都超过 1.5 级亮差。正面日间的缝间亮差中位数，主卧 25.32 → 18.31，次卧 30.64 → 22.89，分缝边缘更柔和。床头弧顶日间的局部亮度标准差，主卧 17.35 → 22.09，次卧 26.50 → 34.43。弧肩能读出木料、铜边、绒面衬布三个层次。另含背面、床脚、底部排骨架和十个机位的昼夜 4K 对照。
- Windows 同机 Chrome、RTX 5070、D3D11，1080p 走动。全宅 53 条路线共 6,360 个帧间隔，平均 59.55 → 59.87 fps，P50 / P95 / P99 从 16 / 22 / 31 变为 16 / 20 / 31 毫秒。新版有 8 个间隔超过 50 毫秒，最长 466 毫秒在 `garage-day` 第 5 步。夜间卧室 8 条路线共 960 个间隔，平均 53.44 → 58.76 fps，分位从 16 / 29 / 34 变为 16 / 27 / 33 毫秒，最长 357 → 68 毫秒。常规机位最多增加 10 个绘制调用，包含两间房各五种表面。M23 的 P99 低于 25 毫秒仍需继续处理。
- 37 组 1,629 对画面，含 1,332 对 1080p、132 对 4K、165 对 1152×648。648 对出现像素变化。审查标记的 6 对均为床下 `rib`，核对确认来自原有深色横料改成浅色排骨架和深色中梁，未见缺面或床脚浮空。恢复和旋转另查 12 张，恢复前后均值 130.85、标准差 49.91。桌面与窄屏对照页的 17 对画面及滑杆实测通过。
- 对照的 1.65、1.66 两个入口摘要分别为 `31870763f4196c72248aa4f3eb50c612db4ffae9061fa0a2d770481e1493cecc` 与 `d20e4ca7e0036c5d275ae9028dd06c05e6d37b5733ac117264c1fb182368c431`。本节记录建模对照构建，发布摘要及正式收据另记。
