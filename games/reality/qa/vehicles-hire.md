# 新加坡 Prius 的上下客与计价器

2026 年 12 月 26 日复核 M079、M100 出租车部分。在左侧路缘停稳按 T 接客，抵达目的地 32 米内同向靠左停稳，按 T 下客。载客灯在开门前转红，乘客坐稳、后门关闭后开始累加费用。乘客离座起冻结计价，最后一扇门关闭后才恢复空车。开门期间禁止起步、换乘和移车。司机可以转头看后排、从内后视镜看后方道路。旧版只保存倒计时时，延续原计时并将乘客显示在车内。

## 照片依据

- 12 月 27 日复核时发现，原来的 [SHC8180A](https://commons.wikimedia.org/wiki/File:%28SGP-Singapore%29_ComfortDelgro_Toyota_Prius_SHC8180A_2024-08-25.jpg) 前灯、后门把手和侧窗均与 XW50 不同。车身改用 EurovisionNim 于 2017 年 11 月 26 日拍摄的[蓝色第四代 Comfort 出租车 SH9545T](https://commons.wikimedia.org/wiki/File:Comfort_Toyota_Prius_4th_Generation.jpg)核对车顶灯、前角灯组及车门。蓝色涂装另见[运营商回顾](https://zig.live/a-look-at-how-comfortdelgro-taxi-has-evolved-through-the-decades/)。
- 同一摄影者于 2017 年 11 月 29 日拍摄的 [SMRT 同代车 SHD6335D](https://commons.wikimedia.org/wiki/File:2016_Toyota_Prius_%28ZVW50R%29_Hybrid_liftback,_SMRT_taxis_%282017-11-29%29.jpg)可见左侧双门、腰线、轮拱及门把手。掀背分割线和向下延伸的尾灯见 11 月 26 日拍摄的[新加坡 XW50 1.8 S 左后侧](https://commons.wikimedia.org/wiki/File:2017_Toyota_Prius_%28XW50%29_1.8S_sedan_%282017-11-26%29_02.jpg)。尾部照片为同代私家车，出租车尾部专用件待核。
- [当地 2021 年 8 月版右舵 Prius 1.8 S 车厢](https://www.carguru.sg/products/used-car-toyota-prius-hybrid-1-8s-cvt-silver-hatchback-2021-singapore-used-car-toyota-used-car-02)用于复核中央仪表、内后视镜和后排。该车是私家款，原车拍摄时间未知。出租车配件的位置和计价器读数界面为游戏模拟，未取得计价设备安装图。维持既有的游戏计价规则。
- 图片仅作目视参考，仓库内的模型、乘客、画面均由游戏生成。

## 回放与边界

[接送画面](../dist/validation/vehicles/prius.webp)每行从左到右。空车、左侧后门打开、乘客上车、后排坐姿、计价器 S$ 4.66、载客灯、下车与恢复空车。画面取自固定游戏时间 2026 年 12 月 21 日 08:00，起点为滨海湾花园附近，终点 Bayfront Avenue。[五条路线](../dist/validation/vehicles/hire.json)在集成树 72a9ae3f 叠加本次接送修改后复测。路线随道路限制及可通行区变化。

每 20 毫秒沿乘客髋部中心轨迹取样，共 1,670 次，每次检查门扇 49 点。最小水平距离 0.364 米，相邻两步最大 0.032 米。上车和下车过程中分别存读，核对计费、车门、灯牌、车速。另检反向、异层、未停车、距目标过远四种拒绝情形。车辆在站点之间沿游戏生成的线路采样，未当作人工街道驾驶实测。桌面 Chromium 的软件渲染复测使用键盘接客、脚刹联锁、F、恢复到本次生成的目的地、点按下客和空车复位。

在游戏目录执行以下命令，另存输出后目视复核，保留原记录。

```sh
node check-sg-landing.mjs
node check-sg-hire.mjs ../../.ci/reality/hire.json
node qa/vehicles-hire.mjs ../../.ci/reality/prius --record
```

在根目录构建 Reality 后，以单 worker 运行 `games/reality/tests/sg-hire.spec.ts`。
