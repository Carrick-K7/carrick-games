# 原版安装验证入口 — 本地 / 未验收

这是独立 CLI 验证工具，**不是生产版新游戏**。原版 RA2 尚未通过启动、菜单、玩法、音视频及原生 Save/Load 验收。没有合法、完整的原版安装目录时，只显示空白和错误；不会代用 synthetic PE、地图、城市、截图或仿造的 RA2 UI。

本入口不改旧 Red Homestead 0.1 的实际玩法、metadata、版本或数据库，不部署、不调用安装器、不触碰 DSH 3080 或预览 8080。

## 启动

从仓库根目录运行，Node.js ≥22.18.0；使用已有 workspace 依赖，不安装新的运行时依赖。

```sh
RA2_CPU_WASM=/absolute/external/source-built/cache/cpu.wasm \
  node packages/ra2-native/browser-build/serve-original.mjs
```

默认仅监听 `http://127.0.0.1:5319/`。可以显式传 `--port 5319`；测试使用 `--port 0` 并记录实际端口。Ctrl+C/SIGTERM 关闭 Vite 和 HTTP；这是临时 CLI 工具，不是常驻服务。源码变更后必须重启，不提供 HMR。

CPU 必须是已构建且核验的外部 cache **绝对路径**，不允许指向当前 checkout 内的文件。固定工件：

| 工件 | 字节 | SHA-256 |
| --- | ---: | --- |
| CPU | 1887751 | `b085b32341a4a0d8df80c60ce678f0d31cf8e224644e486339473dc219fa1fa3` |
| Firmware | 65536 | `03e380f0780485881cd8c7bcee0851197fadee016aa6eaa01a163808cd3fa2d3` |
| PCM worklet | 6000 | `a23e189d97747efe1cb30f26df616c8363e108a2cc3455d4252b34d334ac3c99` |

服务在启动时捕获这些精确字节，不会运行构建或下载脚本。`/native/identity.json` 绑定当前 native 全源码清单和三个工件的完整哈希。源码按请求核验，身份端点/验证结束时检查完整清单；内容变化返回错误，不能把旧模块标成新身份。身份只是兼容性绑定和完整性信息，不是 EA 真实性/授权证明。

## 操作与边界

1. **选择原版目录**：原生 `webkitdirectory` input 提供 FileList，经 `directoryInstallation` 转成只读 File/Blob。不会获取可写目录句柄、上传游戏文件、搜索父目录、提供替代 EXE 或绕过许可检查。
2. **写入模式**：默认临时，关闭即失。持久模式只打开独立 `cg-red-homestead-native-v1` IndexedDB；不是原目录落盘，也不是永久防清理保证。需要长期保留的原生存档请另行导出备份。
3. **运行原版程序**：直接调用真实 `NativeSession`。只有 EXE、所需文件、安装指纹、runtime 工件和还原身份全部预检成功后，`activateWrites` 才创建/导入会话并显式 CAS `adoptWriter`。stale-writer 错误不自动重试接管。进程状态 `running` 或显示一帧都不等于原版验收通过。
4. **Host 暂停/继续**：暂停同一进程及输入/音频，不用 Stop/Start 冒充恢复；这不是原版菜单。工具不伪造 Save 命令。
5. **停止**：先请求 flush，立即通过 `NativeSession.destroy` 安装不可逆的 CPU/初始化停止屏障（不等待可能悬挂的音频 pause）；destroy 内部也会在屏障之后 flush。两个异步结果全部完成后才能报告停止完成。写入失败必须显示失败，不能称“保存成功”。请先停止再关闭页面；浏览器强制关闭无法等待所有异步存储，pagehide 仅 best effort。
6. **导出已写原生 SAV**：先暂停并 flush，要求确实存在至少一个已写入的 `*.sav`；只有 RA2.INI 时提示先在原版菜单保存。下载 `.cgrsav` 是带身份/校验的 opaque 原生字节容器，不是城市 JSON，也不承诺 Windows SAV 兼容。用户仍须确认浏览器下载完成。
7. **挂载已有会话/备份**：读取已有会话不取得写入权；选择容器只做只读解码。运行时再做严格身份匹配。持久模式选择已有会话后点运行是明确 CAS 接管（旧标签页失去写入权）；导入备份创建新会话，不覆盖来源。**挂载 SAV 到 guest 不等于原世界已恢复**，还须原版菜单 Load。

## 帧、输入与安全

- 一个 `#gameApp`，原位的唯一 `#gameCanvas` 2D。只调用 session.draw 呈现真实 guest frame，由 session 保持原帧比例和坐标；没有世界 renderer、滤镜或新增游戏规则。
- 本地工具通过 Vite 精确 alias 使用 SDK **公开 render** 入口的 `setCanvasDisplaySize` / `getCanvasPoint`；CSS logical 坐标与 DPR backing 分开，不能用 backing/client 比例映射输入。只允许 SDK 单个公开源文件，不扩大运行时工作区依赖。
- 按键 down/up、鼠标 move/down/up、wheel、blur 映射到实际 NativeInputBridge。canvas 外的 mouseup 只释放本 canvas 已持有的按钮。工具键盘、别的 game 不触发音频 unlock；仅本入口真实 Run/canvas 手势可 unlock。
- F11 永远浏览器所有。不调用 Fullscreen、KeyboardLock 或 pointer lock；resize/高度变化/DPR 变化不搬动 canvas 或重建游戏。
- HTTP 仅 GET/HEAD，拒绝 POST 和跨 origin/非 loopback Host；CSP 限制连接本 origin。路由只允许固定 HTML/CSS/验证模块、native 已哈希代码、SDK 公开 render 源码和四个固定 native 端点。Vite `fs.allow` 不含整个仓库、`/root`、游戏目录、测试、profile 或报告目录；无 `/@vite/client`。

## 验证命令和证据口径

```sh
node node_modules/typescript/bin/tsc --project packages/ra2-native/tests/browser-host/tsconfig.json
RA2_CPU_WASM=/absolute/external/source-built/cache/cpu.wasm \
  node packages/ra2-native/browser-build/verify-host.mjs
```

验证使用真正 Chromium、port 0、独立浏览器 context，`finally` 关闭 browser/Vite/HTTP，报告和错误页截图保留在入口自有测试 artifacts 下。主页面测试通过原生 filechooser 选择**不完整的自编文本文件目录**，确认缺 EXE/无效 EXE 阻断、不上传、不采用 synthetic 兜底、预检失败不创建 DB、无 SAV 不下载、44px/320px/DPR2/resize/F11。另一明确标注 **CONTROL-ONLY** 的 fixture 仅用实际输入桥与生命周期记录器验证坐标/事件/暂停/flush 失败传播，**没有 VM、EXE 或游戏画面**。

这些测试不是以下未完成 gates 的替代物：

- 合法真实原版安装首次启动、原生菜单/电影/战役/遭遇战。
- 原生真实帧、颜色/纵横比、真实游戏输入与音频时序、同世界暂停继续。
- 原版菜单 Save 真实 SAV、浏览器冷启动、原版菜单 Load、Windows SAV 互操作。
- 完整稳定性/性能/多平台、生产 shell 集成、正式发布。

请保留失败报告，不把工具检查或底层 synthetic 程序通过描述为“原版验收通过”。
