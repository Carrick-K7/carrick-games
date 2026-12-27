# P3 · MAN A22 前轮

在先驱 22521 站的站台视距下能分清凹盘、十个通风孔与轮缘，近景可见十颗螺母。建议保留在 A22 两个前轮。该车后轮、其他车型、驾驶位、车门、碰撞、车轴与轮胎不变。驾驶位通常看不到自己的前轮。

## 依据和网格

- 基线为 `0ccd38b1ee6e6c082c3109b2bb19c3711c91b978`。尺寸沿用 [A22 车型表](../../dist/sg-coaches.js)及 [sg-fleet.js](../../dist/sg-fleet.js) 的 `mounts.bus`、`rubber`。造型参考同一文件里 `coachWheel` 的钢盘结构。既有[车型资料](../vehicles-sources.md)中的 SG1842T、SG1753S 等斜侧图缺少轮盘近距尺寸。本轮未能重新打开原图。孔径、螺母、深度和配色是游戏近似，不计入 M069 实测。未复制照片或外部模型。
- CAD 用毫米，原点在轮心，+Z 垂直盘面朝外。CAD 的 (X, Y, Z) 到游戏为 (侧别 × Z, X, Y) / 1000。左负右正，车头朝 −Z。车身局部前轮心 (±1.083, 0.498, −3.32) 米，后轴 Z 为 2.58 米。转向、坡度、行程和倒车沿用 [sg-running.js](../../dist/sg-running.js)。轮胎半径 498 毫米，轴向内 142、外 172 毫米。
- [离线脚本](build.py)用 build123d 0.15.0 旋转截面，切出十个通风孔，再组装背盘和带倒角的六角螺母。从成品实体读取六圈截面、肩部、孔位、背盘、螺母尺寸，输出[网页数据](../../dist/sg-a22-centre.js)。[网页网格](../../dist/sg-a22-wheel.js)保留凹盘和后方背盘，螺母及肩部倒角投影到初始化时生成的 256 × 256 共享贴图。通风孔用透明裁切，露出后方 28 毫米处的深色背盘。近距离斜视时螺母没有独立立体侧面。
- 每侧一次绘制，484 → 480 个三角形，其中 192 个轮胎三角形的顶点与原模型逐项相同。旧网格仍供后轮使用，新增两份顶点共 92,160 字节。共享贴图含软件六层 mip 共 349,440 字节。两项合计约 431 KiB，未计初始化临时分配。无需浏览器加载 CAD、STEP 或外部库。

## 验证和局限

先取原图，再只试左前轮，确认正常视距的收益后接入两侧。确认两侧后收紧轮盖半径至原版 52.29 毫米，并修正软件画布的通风孔裁切。最终以 `.ci/wheel/before` 和 `.ci/wheel/final` 为准。使用渲染器 WASM 路径，1280 × 720，同姿态、时间、机位和光照。179 路仅用作取景，实际班次配车另核。

- 站台相机距车身中心 5.9 米、眼高 1.67 米。关门、开门各有 6,918 个像素变化，夜间开门 6,917 个，均落在轮心附近的 92 × 97 像素范围。驾驶位、后轮及 B9TL 对照帧像素完全一致。已查看静态、滚过 158 毫米、左右转向及 ±0.59 弧度输入的特写。全车远景有站牌和座椅遮挡，夜间螺母不及白天清楚。
- [网格检查](../../check-a22-wheel.mjs)覆盖两侧各 119 个转向输入，按任意滚动相位计算横向外伸上限，均未超原轮。两侧最小内壁余量约 14.1 毫米。用外接球对照名义轮拱半径、101 个开门进度，保守余量约 28.3、426.3 毫米。原碰撞包络保持不变。另查十个孔心均透明，螺母中心均不透明。
- 车辆尺寸、19 道门、车辆动力三份输出和历史 JSON 逐字节相同。114 个站台开口最小端部余量 600 毫米。[动作检查](../vehicles-actions.mjs)只在 A22 两条前轮记录出现差异。孔洞和螺母取代辐条，影响转动时变化的像素分布。旧值与旧图保留在[历史档案](../../dist/validation/vehicles/vehicle-actions.json)。以下单位为像素，分区值依次取直行、转角 +0.39、−0.39 弧度的四象限最小值。原阈值为滚动 >40、前轮转向 >80、各分区至少 224。

| 轮位 | 滚动 | 转向 | 原分区 | 新分区 |
| --- | --- | --- | --- | --- |
| 左前 | 6164 → 5910 | 7985 → 9963 | 1251，1004，985 | 1167，997，1010 |
| 右前 | 6165 → 5911 | 8563 → 10354 | 1257，944，1049 | 1151，964，1039 |

本轮只跑单进程软件检查。WebGL、密集车流帧耗、实机屏幕和长时间动态闪烁仍需另验。

## 重建与复核

从 `games/reality` 运行。新输出放在独立目录。重建所得 JS 先与游戏中的版本比较，STEP 保留在本机。对照应使用同一份取景脚本，在旧版和试样分别运行。并排图左旧右新，另存像素差异范围。

```sh
output=../../.ci/wheel/review
OPENBLAS_NUM_THREADS=1 /root/.local/share/venvs/build123d/bin/python -B qa/wheel-pilot/build.py "$output"
cmp "$output/sg-a22-centre.js" dist/sg-a22-centre.js
node check-a22-wheel.mjs
node check-sg-coaches.mjs
node check-sg-doors.mjs "$output/doors.json"
node check-sg-performance.mjs "$output/vehicle-speeds.json"
node qa/vehicles-measure.mjs "$output/dimensions.json"
node qa/vehicles-actions.mjs "$output/actions"
node qa/wheel-pilot/views.mjs "$output/final"
node qa/wheel-pilot/compare.mjs ../../.ci/wheel/before "$output/final" "$output/compare"
```
