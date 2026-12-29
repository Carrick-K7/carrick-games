# 弹簧床垫、羽绒被与回折床单

1.67.0 对应 M11.03～M11.05。主卧七列六排，次卧六列六排并反向下料。两张床的被头卷折、压痕、绗缝和染色分别绘制。

## 从印版到棉线

1. 用 Material Maker 1.8 打开 Villa 原创的 [residence-baffle.ptex](residence-baffle.ptex)。离线按 Blender 预设导出 2048 × 2048，使用输出的 `residence-baffle_albedo.png`。导出器退出时有资源释放提示。继续前校验图像模式、尺寸、透明度与各通道是否一致。
2. 在仓库根目录运行 `python3 games/villa/assets-sources/prepare_duvet.py <上一步的文件>` 对照实际载入的[张力表](../src/villaDuvetTension.ts)。重制时才附加 `--write`。LANCZOS 重采至 224 × 192，每格 32 × 32。原始单通道数据 43,008 字节，范围 78～252，SHA-256 `bb36fb84af457516f6ceba25639a1c563ca3dfb9a0660d11e1066e4c0f6341bb`。
3. [裁片](../src/villaDownCut.ts)反解图样上的弯曲接缝。每一条窄针脚都有随行顶点。布片中央充绒，沿针脚和交叉点压低。次卧从同一块底布反向裁出六列，保留一整幅被单。单格的光照、粗糙度和棉线高光在[家居织物](../src/villaSalonFinish.ts)中按像素足迹逐级淡出。
4. [床垫](../src/villaDeepMattress.ts)从床板往上依次有支承、封闭围带、滚边、压槽和枕顶。接触基面高 437 毫米，未受力顶面高 807 毫米。主卧与次卧的重心不同。[被面、盖巾、折边](../src/villaBeddingDrape.ts)沿同一圆肩连续反包，两段侧面交汇时按所在方向翻转分割线。支承面与覆盖物使用同一份高程参数。
5. [装配](../src/villaDuvetStock.ts)让同床面料、床垫和枕头同步切换精度。索引合并时保留所有不同的法线和织物图坐标。每个房间单独合并。
6. 首次低机位复核发现圆角床垫和方形围框之间能看见地毯。沿[床架](../src/villaBedRail.ts)内口嵌入 9 毫米厚的胡桃木托边，端部跟随床垫 180 毫米转角并向内搭接 5 毫米。十根排骨架改成 28 毫米下层和 9 毫米承面。两端的承面各自按圆角弦长退让，中间保留通风间隔。上表面仍与床垫底面同高。
7. [托边检查](../tests/villaBedRail.test.ts)按两张床和两档精度分别沿四角和四边取样，每组 164 处。每处向内 2 毫米核对实际床垫底面与木托接触，向外 2、12、25 毫米核对木托连续，每组另检查 9 道通风间隔。首轮装配与床品相关的 6 个文件共 68 项通过。
8. [床垫探针](../tests/villaBoxedMattress.test.ts)检查顶层与边缘接缝。 [被芯探针](../tests/villaDownCut.test.ts)对每格分别验收被芯厚度差，每个底面三角形同时核对顶点、边中点和内部。初稿在向下围边处穿入约 10.9 毫米，调整围带对应的折点和侧面支承后重做。

## 对照与复核

以同一浏览器、固定时钟与视角检查两个构建。使用 [机位表](quilt-views.mjs) 与 [capture-atelier](capture-atelier.mjs) 复拍。原版和新版的标签分别以 `166m`、`167m` 结尾。每组先用 [audit-atelier](audit-atelier.mjs) 复核摘要与画面，再在根目录运行 `node games/villa/assets-sources/audit-wadding.mjs 166m 167m`。4K 只检查静态细节。

- `quilt` 组采用 `bedcovers morning,day,raking,night 1920x1080`。
- `quilt4k` 组采用 `wadding-rose-row,wadding-rose-cord,wadding-rose-return,wadding-rose-pin,wadding-rose-cross,wadding-rose-sateen,wadding-mist-light,wadding-mist-corner,wadding-mist-piping,wadding-mist-band day,raking 3840x2160`。
- `quiltwalk` 组采用 `wadding-rose-room,wadding-rose-edge,wadding-rose-from-bed,wadding-rose-pin,wadding-rose-piping,wadding-mist-spread,wadding-mist-sweep,wadding-mist-row day 1920x1080 121`。
- `renew167` 组采用 `wadding-rose-sweep,wadding-rose-room,wadding-rose-row,wadding-rose-pin,wadding-mist-cover,wadding-mist-band day,night 1152x648 0 --recovery`。

## 逐面量测

在仓库根目录用 `DUVET_STUDY=1 node_modules/.bin/vitest run games/villa/tests/villa{BoxedMattress,DownCut,FurnitureAtelier}.test.ts --maxWorkers=1 --reporter=verbose` 查看详细量测。这三份文件 37 项全过。另连同床架、走线、室内接触、全屋碰撞和夜间灯光，共 12 份文件 239 项通过，37 项包含在内。Material Maker 输出重新读回，张力表与上方 SHA-256 相同。

| 部位与精度 | 床上织物三角面 | 合批顶点 | 床垫转角偏差上界 | 最小格内厚差 | 中部被底至承托面 | 侧垂部分的测得间距 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 主卧常规 | 65,136 | 39,978 | 0.124 mm | 37.58 mm | 1.396–1.555 mm | 0.997–6.179 mm |
| 主卧近看 | 170,504 | 97,733 | 0.150 mm | 41.48 mm | 1.401–1.508 mm | 1.294–6.190 mm |
| 次卧常规 | 63,008 | 38,720 | 0.150 mm | 40.98 mm | 1.402–1.456 mm | 1.151–5.950 mm |
| 次卧近看 | 163,240 | 93,627 | 0.178 mm | 41.37 mm | 1.403–1.447 mm | 1.365–5.976 mm |

两种床垫常规各 17,264 面，近看各 65,520 面。未发现朝向颠倒的面或退化的织物纹理三角形。格内厚差按同一格中央最大厚度减去靠近针脚的最小厚度计算。厚度取上下面的对应点间距，转角处沿局部方向量。被芯全域最薄处，主卧约 28.68 毫米、次卧约 27.78 毫米。中部样点限定在床宽中央八成、纵向坐标大于 −1.43 米的部分。侧垂样点高度 657～728 毫米。两组数据分开记录，边角自由悬垂的其余部分不作平面贴合要求。被底全域采样未检出向内穿透。切换精度后重新核对承托关系和所有三角形的裁片编号。

## 构建与光照

- 本地生产构建 61 个文件。类型检查通过，243 个单元测试文件，2,619 项通过、1 项条件跳过，耗时 161.35 秒。另启 WebGL 实测 8 项通过。
- 重算 390,432 个室内日照采样点，逐字节核对室内与楼板接触图。精细接触数据压缩后 2,440,586 字节，SHA-256 为 `3db44771d1ebff978f3d4e153ef1225017d341d53cec9eb4d091fe3fc952f36d`。
- 2,611,995 个输入面、63 块座面采样区，每个覆盖像素 256 条射线。4096² 座面接触图 1,744,588 字节，结果与前版相同。保留重新计算后的输入摘要 `0b880c6aac397f0d230b5e2d9cc9df26a8755d8b1560c67d9e199f889a408b00`。
- 逐床把独立的床品合批纳入日照与吸尘器检查。日照核对 289 个投影物，压缩数据 333,415 字节。按四套光照重采室内反射、重新打包并通过独立复核。
