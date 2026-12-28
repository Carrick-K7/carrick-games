# 1.56 青瓷墙砖、橡木护墙和开关面板

## 看什么

1. 在楼上浴室沿毛巾杆向左移。观察三处墙面的积釉、转角和白天的反光。两间浴室共 472 片，每片 9 圈、每圈 24 点，408 个三角面，合计 192576 面。每道墙一张带索引的网格。转角半径、烧成高度、铁色和取料位置随砖变化，避免同一块花色满墙重复。肩部法线沿厚度剖面从 87° 过渡到 0°，砖面顶点在同一平面。
2. 3.4 mm 是砖坯在背面的最小开缝。圆角和釉肩向内收，表面缝宽随深度变化。第一稿有 7.3～8.5 mm 深的暗槽。细砂勾缝层向外补入 5.55 mm，留 1.75～2.95 mm 凹进，背面位置不变。朝东的返墙、主卫和浴室北墙分别用实装射线校对。上沿用薄铜包口收束。
3. [十三段护墙](../src/villaRoomLining.ts)按板分别取橡木纹理。铣刀的圆边、凹槽和压条按展开长度取样，端面另算。客厅西角与阅读厅两处压顶的接合面沿实际墙线斜切，移除重叠封口。主卧三块灰绿墙和原有床头净空保留，四条木线加圆珠和凹肩。
4. 客厅原 86 mm 开关被护墙压条挡住。中心从 1.13 m 升到 1.275 m，底边离压条 59 mm。茶室、主卧、东套房同时贴合实墙。四个[面板](../src/villaEscutcheon.ts)使用开孔黄铜件、瓷键、扣圈、一字槽与拇指标记。瓷键绕横轴倾斜 −4°，这里仅做装配造型，沿用原有灯具操作。正反两处装配极限和中位由 CAD 复核。
5. [茶室](../tests/villaTeaRoomFit.test.ts)仍检查门洞、行走和九条墙面射线。原检查用木料名称定位，改按黄铜件定位。两条射线正对螺丝槽，还需命中后方的铜件。另有[板缝、贴墙、斜接和釉层测试](../tests/villaFiredClay.test.ts)，逐面检查砖的 UV 面积、朝向，另验拆解和短读时成对贴图的收回。

## 离线原稿与复算

- [节点原稿](celadon-slip.ptex)由本项目用 Material Maker 1.8 编写。以安装目录作为工作目录，使用 Blender 导出预设，输出和输入均为绝对 Windows 路径。保留配方和 [Python 后处理](fire_celadon.py)。原版 2048 方形单通道素材 `celadon-slip_albedo.png` 的 SHA-256 为 `b57b05473b5ee4bbff7e4489c884a100362e5c4ed1ae0379fefe6fd45641919d`。程序退出仍有资源释放提示，已核输出尺寸、方差与完整散列。
- 后处理按 768 mm 计算周期。图案分离成大尺度积釉、细小起伏和针眼，颜色采用 sRGB，线性贴图存切线法线 XY 和粗糙度。ImageBitmap 的首行是 v=0，两个方向都对高度取负差分。无损 WebP 的颜色与起伏分别是 1674740 和 3121248 字节。[清单](../src/villaCeladonData.ts)保留压缩文件和解码 RGB 两种摘要。任一通道加载失败就保留配套的首帧材质。模型无新增网页依赖。
- [build123d 0.15 脚本](mill_escutcheon.py)按毫米、Z 朝外构造压边，做布尔开孔。检查实体、外廓和 −4°、0°、4° 的键帽净空，生成两条截面。打包时不包含 CAD 软件。

```powershell
.\material_maker.exe --export-material -t Blender --size 2048 -o "$out" "$inputFile"
```

在项目根目录，`$src` 指刚导出的 PNG。复算前后分别使用各自构建的入口和不可变资产。图像检查需要 FFmpeg。完整光照包另按 [环境测站](ROOM-RADIANCE.md) 重建。

```sh
a=games/villa/assets-sources
p=/root/.local/share/venvs/build123d/bin/python
"$p" "$a/fire_celadon.py" "$src" --check
"$p" "$a/mill_escutcheon.py" --check games/villa/src/villaEscutcheonData.ts
node "$a/bake-room-field.mjs" --check-room-field
node "$a/bake-floor-light.mjs" --check
npm run build -- villa
node tests/with-browser-lock.mjs node "$a/measure-sun.mjs" --check
node tests/with-browser-lock.mjs /init '/mnt/d/Program Files/nodejs/node.exe' node.exe games/villa/assets-sources/capture-atelier.mjs lining-new lining day,raking,night 1920x1080 --next tiles-new jade-edge,jade-shine,jade-seam,dado-oak,dado-piping,switch-lounge day 3840x2160 --next pan-new jade-bath,jade-wall,jade-hook,dado-edge,dado-bed,switch-tea day 1920x1080 121
node "$a/audit-atelier.mjs" lining-old lining-new
node "$a/audit-lining.mjs" lining-old lining-new
```

## 实机验收

RTX 5070、Windows Chrome、D3D11。在同一设备上以相同镜头、日时、随机种子和房间灯设置录制网页构建。前版入口 SHA-256 为 `131ff7715cb642913be751184d3a9b550cf8f81fec9d2c1a4082dfe5fe272f30`，本版为 `b3476ccb2dff7185fcac9d4a0592d61d6e20ae1014c98876505824b1c0c08dcc`。

[同机位实测](audit-lining.mjs)对两侧瓷面和铜框取投影采样，避开螺帽和侧边。客厅基准的同一位置原先只有墙。釉面取十字缝左上和左下两块固定区域，检查相邻像素亮度差的均方根。下列数字均为 8 位显示值换算的 Y′，不代表照度。

| 指标 | 日间 1.55 → 1.56 | 斜光 1.55 → 1.56 | 夜间 1.55 → 1.56 |
| --- | ---: | ---: | ---: |
| 第四道砖缝平均亮度 | 77.47 → 120.85 | 60.58 → 98.83 | 84.34 → 129.32 |
| 左上区域的相邻像素差 | 0.06 → 0.29 | 0.05 → 0.28 | 0.10 → 0.44 |
| 左下区域的相邻像素差 | 0.06 → 0.30 | 0.06 → 0.30 | 0.04 → 0.29 |
| 客厅瓷键与铜边亮度差 | 0.29 → 77.46 | 0.35 → 86.52 | 0.31 → 110.68 |
| 茶室瓷键与铜边亮度差 | 50.59 → 93.27 | 51.24 → 99.69 | 40.93 → 99.67 |

- 卫浴夜间全景均值从 156.48 变为 156.30。勾缝变浅后，两个夜间近景的整体标准差触发复看。对照中釉边和反射清楚，黑白两端没有成片截断。木饰墙斜视和开关窄边首次试拍分别出现 6 和 2 个新增纯黑采样。改用覆盖范围内的 MSAA 采样点后，四张木饰墙复拍的黑点数与基线分别相同，四组开关的三时段原帧均无纯黑采样。
- 新旧场景的网格数为 1731、1736，材质数为 606、609。室内天光 390432 个采样和地面 2478114 字节接触图复算一致。日照 208 个投影体与四套环境光重新测量，96 个测站和无损打包复查通过。横竖屏回转和主动丢失 WebGL 上下文后，恢复前后均值 129.886、标准差 51.123。222 个普通测试文件通过，2464 项通过，默认跳过的一条图形路径由独立八项图形测试覆盖。
- 完成 579 对同机位静帧、42 组各 121 帧转动，另核对 12 张恢复组图和雨夜反射拼缝。108 张墙面组的 P95 绘制调用从 586 到 591，三角形从 2420705 到 2624851。30 组通用和 6 组墙面近看首测的帧间隔 P50、P95、P99 均为 16、19、27 毫秒，6 组仰看为 16、18、20 毫秒。独立复测中通用组为 16、19、23 毫秒，墙面组为 16、19、28 毫秒。数字仅描述这台 Windows RTX 5070 上的网页，未外推到手机。
