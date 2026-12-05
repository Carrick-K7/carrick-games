# 红色家园 · 原生 RA2 实验版封存

本分支封存的是本地原程序实验，不是 Carrick Games 网站的发行版本。线上 0.1 模拟器有自己的入口和城市存档；这里运行玩家合法持有的 RA2 1.006，不会下载原游戏，也不会转换或删除模拟器里的家园。

**EA has not endorsed and does not support this product.** 游戏程序、光盘、素材、地图、存档、玩家浏览器配置以及原版游戏实测截图均不随此分支提供。

## 本地运行（无需开发工作树）

1. 下载并完整解压 [双版本本地启动包](Red-Homestead-RA2-Local-R3-R4.zip)。大小 11,010,308 字节；SHA-256 `84017cfc23ffe1c02f6d7347b0dfa5efb766df97b618e9f5ce2f8af57114bb8b`。
2. 在解压后的 `Red-Homestead-Local` 目录用 Node.js **22.18 或更新版本**运行。默认只检查，不会自行启动 HTTP、浏览器或游戏：

   ```sh
   node play-local.mjs --list
   node play-local.mjs --version prepared-4 --check
   node play-local.mjs --version prepared-4 --listen
   ```

3. 手动打开 `http://127.0.0.1:43730/#/red-homestead`，选择自己有权使用的完整、匹配的本地安装。只在回环地址运行，不将预览暴露于公网。已有 R3 家园选 `prepared-3`。保留原安装和备份；不要为“升级”修改存档身份。

## 封存范围

- **可玩快照**：R3 盟军与 R4 苏军。两份都是原有字节，而不是用归档提交假冒旧运行版本。见[文件、版本与摘要](manifest.json)。压缩包内的 `SOURCE` 和 `NOTICES` 含对应源码和通知，包含两版 Shell 的独立源码。
- **已验证**：盟军原 Save、空浏览器配置导入、原 Load 后续建再存；苏军原 Save、同一个家园的原 Load、续建精炼厂和随厂矿车。苏军第二次另存虽出现 `Mission Saved`，没有验证到新持久文件，**不要依赖它覆盖唯一存档**。两军都不是全单位禁战。
- **源代码**：[游戏入口](../src/index.ts)、[原生运行库](../../../packages/ra2-native/README.md)、[离线启动器工具](../tools/assembleNativeHomeVersions.mjs)，以及未用于这两份运行快照的[驻军](../../../packages/ra2-native/tools/derive-occupied-neighborhood.mjs)和[苏军矿车](../../../packages/ra2-native/tools/derive-soviet-miner.mjs)数据实验。
- **状态**：[13 项交接清单](../../../packages/ra2-native/PHASE-CLOSE-20261203.md)：4 项完成，9 项未结。本分支是可移植的源码快照；原本机实验分支、实测证据、私有运行许可和真实家园标识不是公开接口。原 ZIP 保留开源构建记录中的少量开发机临时构建目录名，以保持原运行版本和源码校验值不变；它们不是下载地址。两份快照的源码和 Shell 源码可直接从 ZIP 解出，不需要原来的私有 Git 祖先或任何测试回执。

分支不合并主干，不发布线上游戏或 GitHub Release。开源代码的许可不授予对原版游戏数据的发行权。
