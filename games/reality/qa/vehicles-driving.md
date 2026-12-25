# 新加坡车辆动态复核

检查日为 2026 年 12 月 26 日（新加坡时间）。下列距离与时间来自游戏内物理计算。测试路段清空了周围车流，高速测试只在模拟中进行。车辆外形和车型资料另验。

## M080　驾驶动作和性能通过

在 Tuas South Boulevard 第 106059 号游戏道路上，用玩家的 W、刹车、手动升挡和每步最多 28 毫秒的推进逻辑，分别模拟每秒 12、30、60 帧以及 11、17、243、66、571、9 毫秒循环掉帧。全油门起步，拉力开始衰减时升挡。按相邻两步速度做线性插值读秒，到测试车速的下一步开始制动。每步确认仍在这条平路上，核对累计里程和坐标。实际存档与操作仍由玩家控制。

| 小客车及所用公开参考 | 公开零百秒数 | 游戏每秒 60 帧零百秒数 |
| --- | ---: | ---: |
| [新加坡 E 200 W214 技术参数](https://www.mercedes-benz.com.sg/passengercars/models/saloon/e-class/overview.html?abtest-new_extint=target) | 7.5 | 7.4984 |
| [911 Carrera 992.2 德规 2024 年 5 月版，第 4 页普通模式](https://newsroom.porsche.com/dam/jcr%3A7f3751ae-477c-48a5-b087-31f4fde1c124/pag-911-carrera-en.pdf#page=4) | 4.1 | 4.0990 |
| [新加坡 Jazz Crosstar 1.5 e:HEV，在地代理转载海峡时报试车](https://www.honda.com.sg/reviews/304-new-jazz-crosstar-review-by-the-straits-times.html) | 9.6 | 9.5967 |
| [第四代 Prius 1.8 丰田欧洲发布资料](https://newsroom.toyota.eu/2019-toyota-reaches-greater-heights-of-efficiency-in-all-new-priusfourth-generation-model-to-deliver-co2-emissions-from-70gkm/) | 10.6 | 10.5928 |

Prius 的 80 至 120 km/h 区间从同一次起步曲线读取，游戏 8.2919 秒，丰田给出 8.3 秒。区域配置和混动系统简化都会影响拟真程度。以上目标用于校准，不能单凭接近目标声称整条动力曲线符合实车仪器测量。

| 巴士 | 游戏每秒 60 帧时 0 至 10 km/h 秒数 | 0 至 60 km/h 秒数 | 制停米数 |
| --- | ---: | ---: | ---: |
| B9TL | 1.7130 | 13.2699 | 14.8017 |
| A95 双门 | 1.6820 | 13.0285 | 14.8017 |
| A95 三门 | 1.7672 | 13.6914 | 14.8017 |
| A22 | 1.5775 | 12.2202 | 14.8017 |
| Citaro | 1.6620 | 12.8762 | 14.8017 |
| K230UB | 1.8491 | 14.3258 | 14.8017 |
| B12 | 1.4619 | 11.3260 | 14.8017 |
| N12 | 1.5175 | 11.7566 | 14.8017 |

各车型起步参数是游戏调校。巴士都从游戏限速 60.012 km/h 开始同一档紧急制动，沿用每平方秒 9.3 米的玩家刹车强度，因此同一帧率下制停距离相同。未计乘员、路面摩擦变化或反应时间。各帧率、每次换挡、加速距离与制动时间见 [48 次记录](../dist/validation/vehicles/vehicle-speeds.json)。

脚舱已封闭，制动优先于油门。司机侧保留浅玻璃反射，未添加手脚。车轮按有符号行程、左右轮转弯半径、车轴及轮胎直径转动，前轮转向分内外轮，制动钳随转向，方向盘随车轮角度联动。双后轴按两轴中心估计转弯基准。用实际软件渲染逐车比较油门、刹车、方向盘双向转动、制动灯和 54 个轮位，还逐档检查五种街车的近、中、远模型。差分只验证可见动作，另看过 [B9TL](../dist/validation/vehicles/B9TL-actions.webp)、[Prius](../dist/validation/vehicles/taxi-actions.webp)、[Carrera](../dist/validation/vehicles/carrera-actions.webp) 的逐项画面。各图四行依次为踏板、方向盘、前轮和尾灯。第一列为初始，第二、三列分别为油门与刹车、右与左、滚动与转向、夜间与日间制动。详见 [像素差分记录](../dist/validation/vehicles/vehicle-actions.json)。

## M095　距离和时钟通过

原有定速断言用游戏时钟及位移函数，每秒 12、30、60、120、144 帧和含 1.72 秒停顿的掉帧序列，各在 30 与 60 km/h 精确定速 60 秒，12 组最大绝对误差低于 0.00001 米。

再用同路段的出租车与 B9TL，给定一次初始速度，随后只按 W 或松开来维持标称速度，全程调用驾驶、贴路、碰撞和计时逻辑，不回写坐标或车速。16 组均走满 60 秒，最大速度偏差 0.2795 km/h。30 km/h 的 8 组实际走了 500.3806 至 501.9076 米，60 km/h 的 8 组为 999.5717 至 1001.8206 米，最大相对误差 0.382%，小于 1%。各组见同一份 [巡航记录](../dist/validation/vehicles/vehicle-speeds.json) 中的 `cruise`。

## M076　电驱与声音分项通过

按 [BYD B12 本地生产型资料](https://landtransportguru.net/byd-bc12a04/) 与 [Zhongtong N12 本地生产型资料](https://landtransportguru.net/zhongtong-lck6126evg-lta-production-batch/) 区分纯电与柴油车。B12 和 N12 均无柴油机声，带挡松油门相对空挡分别增加每平方秒 0.65 与 0.58 米的模拟回收减速度，柴油 A22 为 0。停车、空挡及加速不触发回收。

用 40 Hz 驾驶轨迹，在 Chromium 离线 Web Audio 中回放 10 秒，24 kHz 单声道。0.75 秒起步，6.25 秒松开，8 秒制动。分别听过 B12、N12 与 A22 混音，将制动时突出的一声气响减弱后，再单独听 B12 的电机、低速提示和回收分轨及总混音。电机从低频升起，较高的低速提示随加速淡出，回收声在松油门后出现，制停时随速度降低消失。B12 最后一次混音峰值 0.243，限幅前电机、提示、回收分轨峰值约 0.119、0.031、0.061。噪声每次随机生成，峰值可略变。声音均为本地合成，未采样实车，未测试真机扬声器。

## 复跑

在 `games/reality` 目录运行以下命令。第二、三项写入本工作树临时目录，保留已复核的证据。

```sh
node check-baseline.mjs
node check-sg-performance.mjs ../../.ci/reality/vehicle-speeds.json ../../.ci/reality/vehicles-sound
node qa/vehicles-actions.mjs ../../.ci/reality/vehicles-actions
node check-driver.mjs
node check-wheel.mjs
node check-sg-coaches.mjs
```

回到仓库根目录单独运行声音检查。输出的 bus、motor、approach、regen 均为 24 kHz、单声道有符号 16 位小端 PCM。对照柴油车时改用 A22，去掉分轨参数。

```sh
flock /tmp/carrick-reality-swarm-browser.lock node tests/with-browser-lock.mjs node games/reality/qa/mix-film.mjs .ci/reality/vehicles-sound/BC12A04 --ev-stems
```
