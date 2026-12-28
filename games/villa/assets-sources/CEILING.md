# 1.55 顶面、双层乳白玻璃和北梯灯位

## 灯具和安装

- [车制剖面](prepare_villa_opal.py)用 build123d 0.15 复查原直径 708 mm 的灯体。从同一条曲线产生近、远两档。近看时沿母线在四分点、半程和四分之三处检查弦差，达到 0.10 mm 时再次二分。周向改为 144 段，远处沿用 28 段。母线检查值不代表整个旋转面的误差上限。
- [两层乳白玻璃](../src/villaOpalStock.ts)保留十四盏灯的分区和尺寸系数。金属环扣进玻璃边缘，灯座外圈有卷口和搪瓷衬板。每圈 72 道浅棱用导数预滤，视距远时连续过渡。局部坐标独立于灯光强度，同一组的调光和色温仍由原房间控制。
- 原北梯两盏双头灯的垂线落在梯井里。两层都从横坐标 0 移到 −1.32 m，纵坐标保持 −8 m。每盏的两个吊点都按实体板边和楼梯开洞校验。室内安装高度从毛坯顶移到吊顶下表面，即 3.30 m 和 6.90 m。车库的悬挂点对齐屋面衬板，楼梯间顶层保留原灯。
- 双头灯按压圈到深筒的截面逐级退进，保留斜视时的遮光。四种长度的长灯采用 16 道棱、10.5 mm 节距、包边金属端盖与扣件。橡木顶角线保留墙面原有分段和斜接，重新拉出凹面、起线和回边，纤维沿长向走。
- 顶面和灯壳在近距离不应直接接收灯芯的全部点光。仅对这两类接收面限制近场入射，在距离增大时逐渐恢复原照度。深色挡光环与外壳采用不同透光系数，室外庭灯和天台不套用室内金属的近场衰减。六个光源、开关、日光和灯罩自发光各自独立。材质和网格统计两版均为 606、1731。
- [室内天光](../tests/villaInteriorDaylightBake.ts)的永久遮挡包含灯具。圆灯罩按实际投影面积换算等面积方形，卧室和茶室分别缩放，长灯及筒灯按外廓。改灯位或剖面必须重算，禁止只改指纹。两次离线计算的 390432 个采样、57777 字节编码一致。地面接触图未变，重测太阳图 206 个遮挡体和来自 96 个环境测站的四套贴图。没有新增第三方素材或运行依赖。

## 复现

仓库根目录执行。CAD 校验用安装了 build123d 的离线环境。室内光照需要更新时，先运行同名脚本的 `--write-room-field`，再运行下面的检查。从已构建的对应版本采集图像，保留前一版的原图、相机、时刻、设备和散列。

```sh
a=games/villa/assets-sources
/root/.local/share/venvs/build123d/bin/python "$a/prepare_villa_opal.py" --check-close games/villa/src/villaOpalData.ts --check games/villa/src/villaLightFixtures.ts
node "$a/bake-room-field.mjs" --check-room-field
node "$a/bake-floor-light.mjs" --check
npm run build -- villa
node tests/with-browser-lock.mjs node "$a/measure-sun.mjs" --check
node tests/with-browser-lock.mjs /init '/mnt/d/Program Files/nodejs/node.exe' node.exe games/villa/assets-sources/capture-atelier.mjs ceiling-new ceiling day,raking,night 1920x1080 --next lenses-new opal-lens,opal-rose,crown-west,crown-master,rib-end,pin-shield day 3840x2160 --next pan-new opal-hall,opal-bowl,crown-south,opal-tea-edge,pin-shield,rib-cook day 1920x1080 121
node "$a/audit-atelier.mjs" ceiling-old ceiling-new
node "$a/audit-ceiling.mjs" ceiling-old ceiling-new
```

## 图像验收

1.54.0 入口的 SHA-256 是 `c45bae4f19f101cb9ec7e75134fc88ff5b448ea4dc1b828881a5c95d91e98840`。1.55.0 为 `131ff7715cb642913be751184d3a9b550cf8f81fec9d2c1a4082dfe5fe272f30`。两次均在同一台 RTX 5070、Windows Chrome、D3D11 实机运行。网页渲染的 1920 × 1080 PNG 直接解码成 RGB。按显示值计算 Y′，阈值 254 用于统计接近白色的高光，不代表实际照度。

| 夜景画面 | 原版 Y′ ≥ 254 像素 | 新版 Y′ ≥ 254 像素 | 原版均值 | 新版均值 |
| --- | ---: | ---: | ---: | ---: |
| 客厅正下方 | 382714 | 0 | 240.39 | 201.81 |
| 客厅灯罩侧面 | 256262 | 0 | 172.07 | 150.92 |
| 主卧顶灯 | 119315 | 0 | 214.80 | 187.24 |
| 灯座上方 | 760567 | 0 | 221.16 | 170.40 |
| 双头灯挡光环 | 446559 | 4 | 182.76 | 130.76 |
| 条形灯端盖 | 622956 | 331 | 229.09 | 193.24 |
| 厨房仰看 | 64743 | 2 | 176.28 | 169.18 |
| 客厅站姿 | 7955 | 0 | 128.42 | 127.42 |

- 在灯座和遮光筒过暗的中间稿里，夜间均值降到了 142.81 和 119.79。调整后八个机位都保留了原值七成以上，近白像素均低于原数一成。客厅站姿均值仅变动 1.00。
- [光学检查](audit-ceiling.mjs)在半径 156、220 mm 的玻璃剖面上各投影 1440 个点，测量每圈第 72 次谐波的幅度。日间分别从 0.013 和 0.018 提升到 1.981 和 3.222，斜光为 2.116 和 3.551，夜间为 1.141 和 1.608。
- [灯具测试](../tests/villaOpaline.test.ts)按网格分区后用原始三角面投射竖直射线。五条代表射线另与完整网格逐命中交叉核对。保留每间房的灯罩双面、安装面、收边、开关、远近切换检查。221 个文件共 2456 项普通测试通过，默认跳过的图形路径在独立的八项 WebGL 检查中通过。
- 总计 567 对静帧和 42 组转动。通用巡游三十分镜的帧间隔 P50、P95、P99 为 16、18、22 ms，仰拍六组为 16、18、19 ms，楼梯与连廊六组为 16、18、23 ms，每组 121 帧。名义帧间隔取自浏览器，不能推算其他显卡或手机的表现。
- 亮度筛选标出 26 张仰拍、4 张 UHD、1 组转动，逐项对应可见灯头、罩及受光面。其余集合没有标出异常。实木拼缝的 41648 和 166440 个采样均无黑闪，另有 12 张横竖屏及上下文恢复组，恢复前后同机位画布的均值、标准差一致。独立的雨中反射检查通过。
