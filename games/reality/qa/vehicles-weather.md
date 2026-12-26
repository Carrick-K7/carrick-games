# 车辆雨刷、灯光与门声

2026 年 12 月 26 日复核 M078、M105 的车辆部分。与街道、车库的回响及整城天气联调分开记录。

键盘 U 和设置中的「驾驶 → 挡风玻璃雨刷」依次切换自动、连续、高速与关闭。自动挡按降雨量在间歇、连续和高速之间切换，中途关停会完成本次回程。档位随当前车辆存档。遮罩中 U 不会穿透，390×720 的 Chromium 视口可用面板操作。尚未在手机硬件上实测。

巴士采用两组平行连杆，小车采用同向扇形刮臂。风挡纹理按刮片实际扫过的时间擦除水滴，留在边角的水滴会随雨停渐退。沿倾斜风挡投影司机水平视线，取横向正负 12% 玻璃总宽、纵向正负 10% 玻璃斜高的区域。12 月 27 日按 [A22 和 B9TL 两款车身宽度](vehicles-sources.md#尺寸与站台)复测。两种巴士风挡与四种小车风挡各 41 × 21 点都在扫掠范围内。12、30、60 帧和 28、413 毫秒步长下，10 秒内小雨、中雨、大雨分别完成 3、6、11 次往返。连杆行程、间歇时间和声响为模拟值。

黄昏、夜间、雨中和地下路段开启行车灯。玩家近光沿当前车道的高程分段投射，前方路面不连续时停止。对照使用 179 路 22521 同一位置、相同镜头和光照，单独切换车辆状态。[A22](../dist/validation/vehicles/A22-weather.webp)、[B9TL](../dist/validation/vehicles/B9TL-weather.webp) 和[出租车](../dist/validation/vehicles/taxi-weather.webp)对照图从上到下为干燥与积水、刮片途中与行程末端、司机视角开灯前后、车头灯及尾灯。每格 576×324。12 款车的[逐帧差异像素数](../dist/validation/vehicles/weather.json)保留在案。这组对照隔离了车辆效果，未切换街景的全局降雨。

在 Chromium 离线 Web Audio 中生成并试听 B12、N12、A22 和出租车的 10 秒混音，另听 B12 门电机和牵引电机分轨。0.5 秒和 1.5 秒分别开前门、中门，2.5 秒和 3.5 秒依次关门。B12 和 N12 四次都可听到电动门声，A22 保留气动门声。出租车开关左后门有锁扣声。4.5 秒起步，4.75 至 8.25 秒下雨。首次高速雨刷掩盖了电驱声，调低摩擦和连杆声后复听。四车最终混音峰值分别约为 0.32、0.28、0.62、0.24，分轨时间窗见 [cues.json](../dist/validation/vehicles/cues.json)。噪声随机生成，峰值会略有变化。声音均为本地合成，未采样实车。电驱回收和低速提示的分轨见[驾驶动作与性能](vehicles-driving.md)。

在游戏目录运行以下命令。

```sh
node check-sg-wipers.mjs
node qa/vehicles-weather.mjs ../../.ci/reality/vehicles-weather
```

在根目录用独占浏览器锁运行分轨检查。录音为 24 kHz、单声道、有符号小端 16 位 PCM。构建后同样加锁，单 worker 复核 `games/reality/tests/sg-wipers.spec.ts`。

```sh
flock /tmp/carrick-reality-swarm-browser.lock node tests/with-browser-lock.mjs node games/reality/qa/vehicles-cues.mjs .ci/reality/vehicles-cues
```
