# Bus Sim 0.4.20 · 场站三处观感证据（W66）

大肥鱼 2026-12-01 在 0.4.18 跟车实拍里指出三处观感问题；本目录只放同机位证据帧，规格与实现说明见
[0.4.20 版本记录](https://github.com/Carrick-K7/carrick-games/blob/10c6d48110ea486c9a6c7de0c08de150a1a3ac85/games/bus-sim/README.md#L790-L803)。

## 证据帧（1280×720，正式 shell，软件 Chromium/SwiftShader）

| 文件 | 内容 |
|---|---|
| `follow-0.4.20.png` | 跟车视角（车后 15 m、高 6 m），与 `docs/bus-0418-terminal-structure/follow-0.4.18.png` 同机位：只剩「福华路」一个标签，无省略号空牌；近景楼有水平窗带；东侧站台面有发车位/停车位标线 |
| `terminal-top-0.4.20.png` | 场站剖视俯视（顶板隐藏）：7 个发车位 + 16 个停车位标线完整落在东侧站台面内 |
| `terminal-entry-0.4.20.png` | 1.7 m 街面视角（`terminalSnapshot('entry')`），结构线未变 |
| `overview-0.4.20.png` | 总览视角，检查近景窗带没有铺到远处低模建筑上 |

## 生产验证（0.4.20）

- [catalog](https://games.carrick7.com/games/index.json)：`generation 157`，`bus-sim 0.4.20`，`revision 88e314fe0b6bc2f0aaca58cf978685ae11236732`，target `generation 32`。
- [descriptor](https://games.carrick7.com/games/bus-sim/0.4.20/88e314fe0b6bc2f0aaca58cf978685ae11236732/game.json)：API 1，720 个文件；entry SHA-256 `0a6d8c119756b4207ab6ea236a0342997a1ffa5580ef7b66dcd782179131f6d5`，与线上下载的 `entry.js` 一致；entry 返回 200。
- 真实浏览器加载 0.4.20，切 M198 回程到「皇庭广场公交首末站」：站名、道路（福华路）、坡度正常，`landmark-layer` 只有「福华路」一个可见标签，无 `…` 空牌，无页面错误；近景楼有水平窗带，站台面有发车位/停车位标线。生产帧：[`production-terminal-0.4.20.png`](production-terminal-0.4.20.png)。

## 机器读数（同一帧）

```json
{
  "labels": { "count": 1, "visible": ["福华路"], "tooShort": [], "ellipsisOnly": [], "overlaps": [] },
  "terminal": {
    "departureBays": 7, "parkingSpaces": 16,
    "platformPaint": { "bays": 7, "parking": 16, "heightM": 0.532, "insidePlatform": true },
    "footprintAreaM2": 7200, "specAreaM2": 7215.52, "specClearHeightM": 4.3
  },
  "facade": { "radiusM": 220, "nearBuildings": 123, "banded": 123, "bands": 873, "allBanded": true }
}
```

场站实测参数（7215.52 ㎡ / 4.3 m / 7 发车位 / 16 停车位）、路线/站点/driving/slope 数据均未改动；本版只改标签策略、站台面标线与近景建筑窗带。软件 Chromium/SwiftShader 截图，不构成实机 GPU 性能结论。
