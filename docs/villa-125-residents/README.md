# Warm Villa 1.25.0 · 两位可选居民证据

1.25.0 把两位可选居民（呼呼 `huhu`、啾啾 `jiujiu`）放进别墅：按屋内时钟作息、可在终端设置页用第一人称扮演、设置项**默认关闭**。本目录保留证据帧、机器读数和[美术重做记录](ART-REDO-TODO.md)；规格与实现说明见 [`games/villa/assets-sources/residents/README.md`](../../games/villa/assets-sources/residents/README.md)（离线资产与重生成配方）、[`DESIGN.md`](../../DESIGN.md) 的 **Optional residents** 条目，以及 [1.25.0 发布记录](https://github.com/Carrick-K7/carrick-games/blob/10c6d48110ea486c9a6c7de0c08de150a1a3ac85/AGENTS.md)。参考图不入库、不入发布、不上传第三方，本目录也不含任何参考图。

> **自 1.25.1 起挂起。** 两位居民已从线上版本移除，终端开关、扮演按钮、运行时创建与 `carrick:villa:residents:v1` 的读写全部封闭，历史持久化的 `true` 不再生效；居民源码保留在仓库里（`games/villa/src/villaResident*.ts`、`villaResidents.ts`、`villaResidentRender.ts`），呼呼第 5 版[草稿](../../games/villa/assets-sources/residents/draft_huhu_v5/)与默认模型分开保存。本目录保留 1.25.0 上线时的历史证据。

## 目录

| 目录 | 内容 |
|---|---|
| `local/` | 本地预览构建：6 个日程时段 15 帧、开关前后 2 帧、扮演 4 帧、终端设置页中英文 2 帧，共 23 帧 WebP + `schedule.json` / `toggle.json` / `playas.json` |
| `light/hardware/`、`light/software/` | 两条光路取样：同一茶室机位各 4 帧 + `light.json`（硬件 RTX 5070 / 软件 SwiftShader） |
| `online/` | **已发布构建**：用同一套机位重采的 21 帧（直接导入已发布的 `entry.js`）+ 真实 Shell 冒烟 7 帧，共 28 帧 WebP + `online-verify.json` / `online-smoke.json` / `schedule.json` / `toggle.json` / `playas.json` |

帧均为 1280×720；除 `light/hardware/` 外都是软件 Chromium（SwiftShader）。不构成实机 GPU 性能结论。

## 日程（`schedule.json`，本地与已发布构建逐字段相同）

| 时段（屋内时钟） | 呼呼 | 啾啾 | 同框 |
|---|---|---|---|
| 07:00 卧室 | 卧室沙发 `bedroom-sofa` 待机 | 卧室椅 `bedroom-chair` 待机 | 是（半宽 1.54 m，间距 4.14 m） |
| 08:30 餐厅/厨房 | 餐厅 `dining` 喝茶 | 厨房 `kitchen` 站立待机 | — |
| 12:00 茶室 | 茶室南座 `tea-south` 喝茶 | 茶室西座 `tea-west` 喝茶 | 是（半宽 1.31 m，间距 3.91 m） |
| 15:00 图书角/泳池 | 图书角西座 `library-west` 看书 | 泳池东侧 `pool-east` 待机 | — |
| 19:30 客厅/图书角 | 客厅 `living` 喝茶 | 图书角东座 `library-east` 看书 | — |
| 23:00 卧室 | 卧室沙发 待机 | 卧室椅 待机 | 是（半宽 1.54 m，间距 4.14 m） |

每个时段的 `errors` 为空；位置是模拟推进后的实测坐标（见 JSON）。

## 开关前后同一机位（`toggle.json`）

| | 帧耗时 | 绘制调用 | 三角形 | 几何体 | 贴图 |
|---|---|---|---|---|---|
| 关闭（本地） | 209.6 ms | 100 | 237,247 | 615 | 97 |
| 打开（本地） | 221.3 ms | 104 | 256,807 | 619 | 99 |
| 关闭（已发布） | 207.2 ms | 100 | 237,247 | 615 | 97 |
| 打开（已发布） | 208.8 ms | 104 | 256,807 | 619 | 99 |

打开只多 4 次绘制调用（两位居民各 2 次：身体 + 软接触阴影）、19,560 个三角形、4 个几何体、2 张贴图；关闭后回到同一组数字。每位居民的材质贴图数为 0（单元闸门断言 `map` 为 null、无 `uv`）。帧耗时是软件光栅化的单帧成本，不是实机 FPS。

## 扮演（`playas.json`，本地与已发布相同）

- 扮演呼呼：`drawnHuhu = ["jiujiu"]`（自己的身体不绘制）
- 扮演啾啾：`drawnJiujiu = ["huhu"]`
- 松开：`drawnReleased = ["huhu", "jiujiu"]`（两具身体都恢复）

## 两条光路（`light.json`）

| | `lowSpec` | 渲染器 | 环境贴图 | 错误 |
|---|---|---|---|---|
| `light/hardware/` | false | ANGLE / NVIDIA GeForce RTX 5070 (D3D11) | 开 | 0 |
| `light/software/` | true | ANGLE / SwiftShader | 关 | 0 |

两条光路下两位居民都在 `tea-south` / `tea-west` 坐着喝茶，日照 / 半球光 / 环境光 / 曝光读数相同（2.9 / 0.94 / 0.25 / 1.02）。

## 生产验证（1.25.0）

- [catalog](https://games.carrick7.com/games/index.json)：`generation 201`，`villa 1.25.0`，`revision 755bb508ad6928aa62cd2624f37cf960ac271558`，target `generation 34` / `sequence 1796546110000`；其余 7 个游戏与 22 个墓碑不变。
- [descriptor](https://games.carrick7.com/games/villa/1.25.0/755bb508ad6928aa62cd2624f37cf960ac271558/game.json)：API 1，20 个文件；`entry.js` SHA-256 `33863d6a626a58246539fe0fd780d1b9ffdc589b396bc07f56e491778ef19458`（3,556,895 B），与合并提交上重建的本地包逐字节相同；缺失路径 404；保留的 1.24.0 入口与描述符仍 200。14 项检查全部通过（`online-verify.json`）。
- 真实 Shell 冒烟（`online-smoke.json`，`https://games.carrick7.com/#villa`，软件 GL，屋内时钟固定在正午）：默认关闭（0 具身体、无存储键、0 个居民 chunk）→ 真实键盘 W 行走 1.79 m → 终端显示 `Warm Villa 1.25.0` → 打开开关（`chunks/villaResidentData-BeigZzqQ.js` 恰好请求 1 次、200、2 具身体、两位在茶室坐着喝茶）→ 扮演呼呼（1 具身体）→ 松开（1 具身体，相机就在被松开者身体里）→ 关回关闭（0 具身体，存储 `{"v":1,"enabled":false,"controlled":"none"}`）；0 pageerror / console error。截图前等相机落定（顶部静态区域连续两次采样逐字节相同），`settleRounds` 记在报告里。

## 采集期间观察到的一件事（与本次发布无关）

采集证据时这条链路一度只有 31–59 KB/s，3.5 MB 的 `entry.js` 要 60–115 秒才下完，而 Shell 给「导入入口 + 样式表」的预检期限是 45 秒（`apps/shell/src/main.ts:631`），于是 Shell 打出 `Game load failed: AbortError: Cancelled` 并显示「游戏加载失败，可以重试或选择其他游戏。」——导入 Promise 仍在后台下载，点「重试」即可恢复。链路恢复后同一脚本一次启动成功（`boot.attempts = 1`）。该期限与 Shell 修订号 `b0bc3260…` 一起未变；1.25.0 的入口只比 1.24.0 大 45,216 B（3,511,679 → 3,556,895 B）。

## 未验证与限制

- 本机没有 WebKit 运行时（`webkit-2272`），3 个 `villa native interaction / webkit` 用例只在 CI 上验证；软件 Chromium + SwiftShader，不是实机设备性能声明。
- 居民开关默认关闭；把默认值改为开启不在本版本内，需要后续批准。
- 设计验收（大肥鱼）仍未完成。
