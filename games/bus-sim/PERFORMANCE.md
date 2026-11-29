# Carrick Bus Sim v2 性能实测

性能数字只记录实际测量。服务器没有 GPU，软件渲染结果单独列为地板值；RTX 5070 / 1440p 的真实帧率由舰长本机测试，本文件不冒充。

## 测试环境

- 服务器：HeadlessChrome，Linux，ANGLE / Vulkan / SwiftShader Device (Subzero)，1920×1080，DPR 1
- 客户端：RTX 5070 / 1440p（由舰长实测，本仓库不填数字）
- 预热 5 秒后测量；画质档位由 URL/选择器显式设置

## 服务器软件渲染地板值

设备：Linux / HeadlessChrome 147 / ANGLE Vulkan / **SwiftShader Device (Subzero)**（无 GPU，软件光栅化）。以下不是 5070 数字，也不代表 60fps 达标。

| 档位 | 分辨率 | 平均帧 | 1% low | 最长帧 | JS 堆 | draw calls | 三角形 | 采样 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|
| low | 1920×1080 | 8.91 | 4.29 | 416.6 ms | 15.4 MB | 208 | 14,942 | 120 s / 1,143 帧 |
| medium | 1920×1080 | 4.43 | 2.22 | 516.6 ms | 20.7 MB | 274 | 36,796 | 60 s / 301 帧 |

`low` 已关闭阴影/环境/树灯，仍是服务器软件渲染的地板值；`medium` 在软件渲染上更慢（4.43 fps）。**没有达到 60 fps**，本版不把 60fps 写成已达成。high/ultra 因软件渲染 <1 fps 未做 1080p 全程采样，5070 数字由舰长实测，不预填。

## RTX 5070 / 1440p

待舰长实测；不预填、不推断。四档 UI 已提供一键切换，极高档为目标档。

## 复测

```bash
BUS_QUALITY=low BUS_PERF_SECONDS=300 node tests/performance.mjs
BUS_QUALITY=medium BUS_PERF_SECONDS=60 node tests/performance.mjs
```

原始结果写入 `test-results/performance.json`（被 Git 忽略）。
