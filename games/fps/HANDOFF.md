# Carrick FPS 交接

当前建模进度与后续清单见[建模里程碑](MODELING.md)。以本款实际线上版本和源码为准。

本轮接手保存版本 24，源码提交 `36b4d3cc7a6ca1409ae47a5de28c0ebcc0160f00`。原工程为 2.9.0，独立应用起点为 2.9.1。核实[当前版本](https://games.carrick7.com/fps/current.json)，进入[东岬港](https://games.carrick7.com/fps/)选择突破或占领，从配装页开局，确认首帧、暂停和重部署。

- 迁移时发现慢速下载的配件模型会在 13 秒处中断。修订版用[分文件的进度计时](dist/preparation.js)保留持续传输，仍有停滞和总时限。[传输测试](tests/transfer.test.mjs)持续送入真实模型和贴图，核对超时、重试和释放临时地址。公网复测应从空缓存进入对局，不能只看大厅。
- [原生源码和资源](dist/)随应用打包，入口为 `dist/index.html`。保留团队竞技、爆破、突破及 16 对 16 占领。两层回廊、六座楼梯、三处据点、永久掩体和两队的出生视线分别有测试。数值与操作见[游戏说明](README.md)。
- 原域名战绩页导出文件后，在[新站档案页](https://games.carrick7.com/fps/#export)备份本机数据，再导入并确认。旧三模式战绩读入第四个空槽。2.8 起退役的个人积分字段仅保留在原备份，队伍分数和战绩分开处理。保留 `breakwater-settings-v1`、`breakwater-career-v1`。
- 从根目录执行 `npm run verify -- fps`。在本目录用 `node tools/gaps.mjs 8 0` 检查四种模式的镜像开局，用 `node tools/version.mjs --check` 核对 VERSION 和资源地址。换素材后复核授权、资源清单和音频署名，混音工具的可选依赖见游戏说明。
- [演进记录](EVOLUTION.md)末尾保留下一轮任务，包括 B/C 区堵塞、同一段回放的 WebGL 2 与 CPU 帧时、声音盲听及完整对局。目标机 1440p 和主观体验仍需实测。原工程保持不变。
