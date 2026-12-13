# Carrick Bus Sim · 深圳公交 3D 模拟

[在大厅里打开](https://games.carrick7.com/#/bus-sim)后，选择线路、方向和驾驶模式。默认线路为 M288 去程。源码版本见 [package.json](package.json)，线上版本见[游戏目录](https://games.carrick7.com/games/index.json)。

## 线路与操作

三条线路的去程和回程都驾驶 K8。每个方向按各自的站序和道路匹配。回程的起终点、停站数和走向都可能不同。以下数据来自[离线线路表](public/packs/lines.json)。

| 线路 | 去程 | 回程 |
| --- | --- | --- |
| M288 | 坂田旭景佳园总站 → 文澜有轨电车站，31 站 | 文澜有轨电车站 → 坂田旭景佳园总站，30 站 |
| M198 | 平湖任屋村总站 → 上海宾馆西2，32 站 | 皇庭广场公交首末站 → 山厦路口，29 站 |
| M584 | 观景路中 → 科学馆地铁公交接驳站，33 站 | 科学馆地铁站 → 观景路中，34 站 |

自动模式按站停靠并控制车门。手动模式使用 `W/S` 加速和制动、`A/D` 转向，停稳后用 `O/P` 开关门。自动模式下也可按 `P` 提前关门。车门关闭后才能起步。

- `Space` 开始或暂停，`R` 回到起点站。
- `1/2/3` 切换跟车、街旁、总览。拖动画面环视，滚轮缩放，点视角按钮复位。
- `Tab` 呼出或收起控制条，`H` 显示或隐藏常驻信息。
- 触屏可使用画面内的驾驶、视角和画质控件。大厅里的双语操作说明来自 [game.json](game.json)。

## 本地预览和检查

在仓库根目录使用 Node.js 22.18.0 或更高版本。安装依赖后，以下命令分别检查源码、单元测试和地图审计样本。

```bash
npm ci
npm run typecheck -- bus-sim
npx vitest run games/bus-sim
npm run check:map-audit --workspace @carrick/game-bus-sim
```

独立预览使用以下命令。打开 <http://127.0.0.1:5188/bus>，或在路径后追加线路表中的 ID，例如 `/bus/m198-inbound`。端口占用时启动会失败。

```bash
npm run dev --workspace @carrick/game-bus-sim -- --host 127.0.0.1 --port 5188 --strictPort
```

独立页使用 [main.ts](src/main.ts)。核对大厅的操作、加载提示和生命周期时，需要在仓库根目录构建完整预览并串行运行对应的浏览器用例。例如，检查车身加载与回退可运行以下命令。

```bash
npm run build
npm run test:preview
node tests/with-browser-lock.mjs npx playwright test games/bus-sim/tests/shell-glb.spec.ts
```

地图全线检查的取样方法、缺口复核与阈值见[地图审计说明](../../docs/bus-map-audit/README.md)。性能数据要区分软件渲染和实际设备，`?bench=1` 的采样结果只代表当次环境。

## 车型与仿真

比亚迪 K8（CK6100LGEV2）的车长、车宽、车高和轴距采用 10.49、2.50、3.15 和 5.00 m。建模参考包括[公告参数](https://www.17vin.com/gonggao/72724/CK6100LGEV2.html)、[厂家车型资料](https://www.buses.cn/product/10244.html)和[深圳交通百科](https://sztrans.huijiwiki.com/wiki/CK6100LGEV2)。[原参数表](https://github.com/Carrick-K7/carrick-games/blob/10c6d48110ea486c9a6c7de0c08de150a1a3ac85/games/bus-sim/README.md#L1302-L1327)区分了公开数据、推算和当时的手感标定。

[驾驶模型](src/driving.ts)共用牵引、阻力、制动和车身姿态计算。自动驾驶根据站点、信号和限速决定目标速度。载客、踏板响应、加速曲线及开关门时长属于游戏设定，不能作为车辆实测数据使用。

[车身模型说明](scripts/k8-shell/README.md)记录了 GLB 来源、校验和及结构要求。加载失败时保留程序化车身，大厅版会显示可关闭的提示。独立预览页未接入此提示。后视镜小灯、车顶小盒和前灯外壳高度仍有细节差异。

## 离线数据和重建

游戏从 `public/packs/` 读取数据，无需在线地图服务或 API 密钥。日常开发直接使用仓库中的资源。只有更新地图数据时才需要重建。

- [线路定义](scripts/lines.mjs)把高德快照中的方向分别匹配到有向 OSM 路网。M288 单独使用一条走廊，M198 与 M584 共用龙岗走廊、坐标原点和 500 m 分块。高德轨迹补出的连接段保留来源标记。
- [原始快照](data/snapshots/)与派生数据分开保存。运行时从 `lines.json` 读取每个方向的清单，再加载路径、站点、街区和行车数据。原始响应与密钥不得放进发布资源。
- 地标名称取自 OSM。缺少实测高度的建筑按类型估算，地下站不生成地面楼体。限速优先取 `maxspeed`，缺失时按道路等级回退。信号位置来自 OSM，周期和相位为推定值。
- [坡度脚本](scripts/build-slope.mjs)使用 Copernicus GLO-30 地表高程。沿里程取样并平滑后用于显示，坡度不参与动力学计算。

在 `games/bus-sim/` 下重建时，用 `BUS_OSM_PBF` 指向对应版本的 Geofabrik China PBF，用 `COP_DEM` 指向本地高程文件。缺少高程文件时坡度脚本会尝试下载。以下命令会重写数据文件，完成后需核对差异并重新执行地图审计。

```bash
set -e
for group in m288 longgang; do
  node scripts/prepare-data.mjs --group "$group"
  node scripts/build-packs.mjs --group "$group"
done
node scripts/build-driving.mjs --line all
node scripts/build-road-names.mjs
node scripts/build-slope.mjs
node scripts/build-line-registry.mjs
```

## 历史证据

[截至 0.11.2 的版本记录](https://github.com/Carrick-K7/carrick-games/blob/10c6d48110ea486c9a6c7de0c08de150a1a3ac85/games/bus-sim/README.md#L3-L1282)保留了历次实现、测量、回退方案和验收结果。早期的[路线、覆盖与录屏说明](https://github.com/Carrick-K7/carrick-games/blob/10c6d48110ea486c9a6c7de0c08de150a1a3ac85/games/bus-sim/README.md#L1329-L1460)使用当时的数据口径。离线可从仓库根目录运行 `git show 10c6d48:games/bus-sim/README.md` 查阅。
