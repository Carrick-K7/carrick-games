# M099 · 克莱门蒂路工作日车流

**状态**　车辆分支通过。核对日为 2026 年 12 月 26 日。游戏时钟固定为 2026 年 12 月 21 日星期一 08:00:00 至 08:30:00。相机在 17111 号 Blk 343 站下游 10.7 米，距路边站点中心线的横向偏移为 1.4 米，眼高 1.67 米。固定地点、视角、时钟及物理步长，连续推进，不在各班次间跳时。

- [18 次到站及逐班次序](../dist/validation/vehicles/weekday.json)按窗期或班距推算。读车辆在同一站牌 12 米内、停稳开门的首个时刻，与到站板独立查询的每条班次键、车型和先后顺序核对。18 班均到，最早比推算时刻早 6.235 秒，最晚晚 6.95 秒。近处 282 路同向不同班次同时存在。全程每 25 毫秒推进一次。以 100 毫秒再验一次，两次非开门等候最长分别为 29.95、30.5 秒。
- [固定机位的可见车辆](../dist/validation/vehicles/visible.json)按软件渲染器的最终像素计。保留立杆、棚顶、建筑遮挡及全部其他车流，逐辆隐藏再比较，每车至少有 48 个像素的 RGB 变化量超过 50 才记为可见。18 次停靠中，8 次见 1 辆，9 次见 2 辆，1 次见 3 辆。到站车最少贡献 37,514 个像素。邻近路网同时运行 1 至 10 辆巴士，最大值的第一帧正好没有车进入这个机位。承认空档，以免把后台车辆数当作画面数量。自动检测 204,585 对近距离矩形车身，未出现相交、近处消失或瞬间换车。
- [六种到站车身](../dist/validation/vehicles/weekday.webp)按各车型首次靠站留样。附近累计 63 班、8 种车型、63 个游戏车牌。[18 对前后车牌](../dist/validation/vehicles/plates.webp)为同一批停站车的补充近照，逐行从左到右读白底前牌、黄底后牌。对照渲染仅替换号码，每个前后牌均检测到至少 200 个像素变化。
- [179B 区间车](../dist/validation/vehicles/coincident.json)另在 2027 年 1 月 11 日 17:06 复测 27231 站，全程与区间始发共用到站时刻，二车均停靠，中心最小相距 15.8 米。玩家选中其中一班，另一班仍在。离开再返回不能在同一站重复生成。

## 合并路网与车辆后的复测

2026 年 12 月 26 日以集成树 `09fafb2f` 配合车辆 `77c00757`，按同一车站、同一机位和同一游戏时间重录。MAN 的车尾号牌支架高于其他车型，近景镜头按各车实际牌架中心取景。固定街景机位和可见性门槛未改。

- [到站与车辆](../dist/validation/vehicles/weekday-review/weekday.json) 18 班全部按序到站，偏差 −6.235 至 +6.750 秒。附近累计 63 个班次、63 块号牌及 8 种车型。25 和 100 毫秒步长下，闭门等待最长分别为 20.225 秒和 20.3 秒。25 毫秒步长复测 127,302 对近距离车身，未发现相交。
- [软件渲染的可见车辆](../dist/validation/vehicles/weekday-review/visible.json) 9 次见 1 辆、5 次见 2 辆、4 次见 3 辆。停靠目标车最少贡献 36,144 像素。附近同时运行车辆的峰值仍为 10 辆，该时刻固定机位未见车辆。
- 留存[六种到站车身](../dist/validation/vehicles/weekday-review/weekday.webp)、[36 个前后号牌近景](../dist/validation/vehicles/weekday-review/plates.webp)及[179B 区间班次](../dist/validation/vehicles/weekday-review/coincident.json)。无声录像保留在车辆工作树 `.ci/reality/resume-09faf/weekday/weekday.mp4`，704 × 396，每秒 4 帧，共 7,200 帧，1,800 秒。抽看 60 个半分钟间隔画面和到站原帧。SHA-256 为 `bfae99624956a750b14574be5f550b1aef2ecf164680be3bff92559b54aacc40`。

## 数据、边界与回放

运行基于随包的 [新加坡底图、站序和调度依据](../DATA.md)、[SG Bus Data 首末班](https://data.busrouter.sg/v1/firstlast.min.json)与[179B 线路](https://travelguide.simplygo.com.sg/Bus/Info/179B)。上述 18 班中 12 班为时窗、6 班为班距推算，车型等级均为线路级。车型、过站秒数及车牌是模拟记录，不能据此推断现场配车、真实牌照或当天到站误差。画面采用游戏自身的 CPU 渲染器，未借用现实影像。没有据此评估手机帧率。

在游戏目录运行以下命令。前两个步骤在单独输出目录留存记录，最后两步可选，会多保留 30 个逐分钟压缩文件和无声 H.264 核对录像。需要本机有 FFmpeg。

```sh
node check-sg-services.mjs ../../.ci/reality/vehicles-weekday
node qa/vehicles-visible.mjs ../../.ci/reality/vehicles-weekday
node check-sg-services.mjs ../../.ci/reality/vehicles-weekday --record
node qa/vehicles-visible.mjs ../../.ci/reality/vehicles-weekday 10.7 -1.4 --record
```

2026 年 12 月 26 日的独立车辆分支实测录像保留在本地工作树 `.ci/reality/vehicles-weekday/weekday.mp4`。固定机位每秒 4 帧、704 × 396、7,200 帧，FFprobe 确认时长 1,800 秒。逐半分钟另取 60 帧接触表 `street.webp` 与 18 次到站原帧核查。SHA-256 为 `bfcd714366dae223543fa1a22b64f0d751037ffb62d5677f0a921ac1b8f0d1b7`。车流使用 6bb1332c、9d1f17a0，调度使用 e3742bca。此摘要只标识此次留存的文件，新车身或路网合并后需要按新版本复看。
