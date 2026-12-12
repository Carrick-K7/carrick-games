# Villa 1.26.1 发布核验（2026-12-12）

Villa 1.26.1 由 `carrick-publish-games villa --ref cf0441649e08ed8a2409ebdf91861ddfc1b4be04` 发布（发布器先确认 `CI verified green: run 48910322600`），线上 revision 即该 SHA，target generation 37 / sequence 1797039923000，catalog generation 210。

主机上的 `carrick-games-autopublish.timer` 在 08:28:21 +08 被停掉（enabled 但 inactive，最后一次 tick 08:16:51 为 `decision=sha_unchanged`），因此没有自动轮询可推广；本轮只手动发布了 villa，未带上其他待发目标。

- `online-verify.json` — 线上 HTTP 清单核验：15 项全部通过。目录身份、描述符身份、19 个文件逐个 SHA-256、与本地构建逐字节一致、`entry.js` SHA-256 `ddce3bb7d5f65e9c855ea100d93c9198af23f2afec21797e45b856dedb0b2555`（3,597,284 B）、保留的 1.26.0 入口与描述符仍 200、缺失路径 404。
- `online-smoke.json` — 线上真实壳层冒烟的结构化输出：0 pageerror、0 console error、0 失败请求、0 个 ≥400 响应。
- `smoke-1-start.png` / `smoke-2-walked.png` / `smoke-3-map.png` / `smoke-4-after-map.png` — 冒烟四帧：启动、真实键盘前进后、导览图打开、关闭后。

核验环境说明：本机到 games.carrick7.com 的链路较慢，3.6 MB 的 `entry.js` 约 52 s，超过壳层 45 s 的加载期限。因此页面里的 `entry.js` 由请求拦截提供——字节取自线上发布路径，先按描述符 SHA-256 校验，再交给页面；其余请求仍走线上。完整性依据是 SHA-256 与本地构建逐字节一致，而不是传输层。本机环境变量 `NODE_TLS_REJECT_UNAUTHORIZED=0`，同样不作为完整性依据。
