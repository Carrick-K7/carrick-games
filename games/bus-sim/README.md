# Carrick Bus Sim · 深圳 M288

第一版可试玩骨架：M288 去程（坂田旭景佳园总站 → 文澜有轨电车站），15.668 km、31 站。独立 `/bus` 页面，不属于现有游戏选择器，不修改 Villa

## 本地试玩

从本仓库根目录执行：

```bash
npm ci
npm run dev --workspace @carrick/game-bus-sim -- --host 127.0.0.1 --port 5188 --strictPort
```

打开 <http://127.0.0.1:5188/bus>。服务保持前台运行，端口固定 5188；端口被占用时启动会失败，不会自动换口

- 默认停在「坂田旭景佳园总站」，点击「开始」后按 31 站顺序行驶
- 「暂停」冻结车辆，「复位」回到起点
- 「跟车 / 街旁 / 总览」切换观察视角
- HUD 显示当前站、下一站、已行驶里程和当前速度
- 画面中的黄色细线是吸附后的车道行驶线；车辆不直接使用高德原始折线

## 数据与重建

运行时只读取 `public/packs/` 的本地数据，不需要高德 key 或在线地图服务

- `data/snapshots/amap/m288-outbound.raw.json`：冻结的高德原始响应
- `data/snapshots/amap/m288-outbound.normalized.json`：坐标转换后的去程数据
- `data/snapshots/osm/m288-corridor.sqlite`：由 Geofabrik China PBF 生成的离线走廊库
- `data/manifest.json`：来源、哈希、坐标系、吸附结果和运行时包版本
- `data/overrides/route-matching.json`：人工选择记录；第一版无记录时为空数组
- `public/packs/manifest.json`：500 m 分块清单
- `public/packs/m288-route.json`：吸附后的车道行驶线与 31 站

重新冻结高德数据需要显式覆盖：

```bash
node apps/bus-sim/scripts/fetch-amap.mjs --refresh
```

从冻结的 China PBF 重建走廊和 packs：

```bash
BUS_OSM_PBF=/root/projects/carrick-games-data/geofabrik/china/2026-11-29/china-latest.osm.pbf \
  npm run prepare:data --workspace @carrick/game-bus-sim
npm run build:data --workspace @carrick/game-bus-sim
```

PBF 解析与 SQLite 建库仅在离线构建期执行。浏览器不导入解析器，不访问 Geofabrik、Overpass、Nominatim、高德或在线瓦片

## 第一版边界

不做回程、精细标线、真实路口渠化、站台设施细节、建筑美术、三级 LOD 调优、60 fps 达标和正式录屏。性能只报告实际测量结果，未达标时明确写未达标

## 检查

```bash
npx vitest run apps/bus-sim
npx tsc --noEmit --pretty false
npm run build --workspace @carrick/game-bus-sim
```

浏览器试玩检查在预览运行后执行：

```bash
node apps/bus-sim/tests/browser.mjs
```

## 交接

骨架交付后由舰长的 DeepSeek Flash 会话接手主线。同一时间只允许一个写者；Linus 退为后备，不与该会话并行修改同批文件

## 合规

页面固定显示 **© OpenStreetMap contributors**，链接到 OSM copyright / ODbL 说明。线路与站点来源为高德地图。原始高德响应不进入 `public/`；公开或对外交付前另行核查许可与署名要求

## 性能实测

详见 [PERFORMANCE.md](./PERFORMANCE.md)。本机在 SwiftShader 软件渲染、1920×1080 下测得平均 **17.08 fps**、1% low **11.99 fps**，**未达到 60 fps**；5 分钟内 JS 堆 13.64MB → 13.64MB，驻留 9 块。没有 GTX 1650 实测数据
