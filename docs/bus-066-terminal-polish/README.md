# Bus Sim 0.4.20 · 场站三处观感证据（W66）

大肥鱼 2026-12-01 在 0.4.18 跟车实拍里指出三处观感问题；本目录只放同机位证据帧，规格与实现说明见
[`games/bus-sim/README.md`](../../games/bus-sim/README.md) 的 0.4.20 节。

## 证据帧（1280×720，正式 shell，软件 Chromium/SwiftShader）

| 文件 | 内容 |
|---|---|
| `follow-0.4.20.png` | 跟车视角（车后 15 m、高 6 m），与 `docs/bus-0418-terminal-structure/follow-0.4.18.png` 同机位：只剩「福华路」一个标签，无省略号空牌；近景楼有水平窗带；东侧站台面有发车位/停车位标线 |
| `terminal-top-0.4.20.png` | 场站剖视俯视（顶板隐藏）：7 个发车位 + 16 个停车位标线完整落在东侧站台面内 |
| `terminal-entry-0.4.20.png` | 1.7 m 街面视角（`terminalSnapshot('entry')`），结构线未变 |
| `overview-0.4.20.png` | 总览视角，检查近景窗带没有铺到远处低模建筑上 |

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
