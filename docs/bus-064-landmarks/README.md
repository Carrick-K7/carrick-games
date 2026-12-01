# Bus Sim 0.4.20 · M288 地标补回与生产验证（W64）

大肥鱼 2026-12-01 认可的 4 个真实地上建筑地标，以及 5 处「缝隙」旧口径证据的仓库入口。规格、缝隙方法与判读见 [`docs/bus-map-audit/README.md`](../bus-map-audit/README.md) 和 [`gap-evidence-2026-12-01.md`](../bus-map-audit/gap-evidence-2026-12-01.md)；本目录只补生产验证。

## 4 个地标（OSM 有名字、无 `location=underground`、无负 `layer`）

| 名字 | OSM way | 类型 | 去程里程 | 到路线的最近距离 |
|---|---|---|---:|---:|
| 坂田万科广场 | `1425709990` | retail | 2,139.7 m | 180 m |
| 百瑞达大厦 | `543801117` | apartments | 3,927.1 m | 95 m |
| 乐康家居 | `720384490` | yes | 8,270.7 m | 122 m |
| 可图佳大厦A栋 | `1016227500` | office | 14,893.2 m | 28 m |

M288 去程/回程各 8 个命名地标；5 个地下站仍被过滤。契约恢复为每线 ≥5（`landmarks-0410` / `building-carve` / `driving` / `lines` / `packs` 五处断言）。

> **版本说明**：W64 的源码合并时 package 版本为 0.4.19（commit `e55064b`，PR #39），但 0.4.19 没有单独上线；紧接着的 W66（0.4.20）把它一起带上了生产。所以线上能看到的 M288 地标属于 **0.4.20**。

## 生产验证（2026-12-01 17:24 +08，0.4.20 发布后）

- [catalog](https://games.carrick7.com/games/index.json)：`generation 157`，`bus-sim 0.4.20`，`revision 88e314fe0b6bc2f0aaca58cf978685ae11236732`，target `generation 32`，`sequence 1796117044000`。
- [0.4.20 descriptor](https://games.carrick7.com/games/bus-sim/0.4.20/88e314fe0b6bc2f0aaca58cf978685ae11236732/game.json)：`apiVersion 1`，720 个文件；entry SHA-256 `0a6d8c119756b4207ab6ea236a0342997a1ffa5580ef7b66dcd782179131f6d5` 与现场下载的 `entry.js` 一致。
- `0.4.20/entry.js` → **200**（`text/javascript`）；保留的 `0.4.18/b77c4d8…/entry.js` → **200**。
- Shell 0.5.0（generation 5）与其余 7 个 active game、22 个 tombstone 未变。
- 真实浏览器加载 0.4.20，切 M198 回程到「皇庭广场公交首末站」：站名/福华路 HUD 正常，标签只剩「福华路」一个（无省略号空牌），无页面错误——W66 的场站改动同版上线。

## 地标实拍

![百瑞达大厦](../bus-064-landmarks/local-0.4.20-bairuida-follow.png)

- 位置：M288 去程 3,900 m，贝尔路地铁站—龙外云和学校之间；跟车视角向右拖拽后，3D 地标 `百瑞达大厦`（30 m，apartments）及其名称标签在画面内。
- 取景图为 **0.4.20 构建**（本机预览，entry SHA-256 `0a6d8c…` 与线上 0.4.20 完全一致；上面的生产页截图与 catalog/entry 检查证明该构建就是线上版本）。生产页的审计钩子只在 localhost 暴露，无法直接跳到 3.9 km；本机同构建取景不改变被验证的字节。
