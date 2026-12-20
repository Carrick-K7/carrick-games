# Carrick Utopia

晴屿湾城市建造、居民生活与自由探索。先读[更新记录](README.md#更新记录)和[验收记录](ACCEPTANCE.md)，再核对[当前版本](https://games.carrick7.com/utopia/current.json)与[发布状态](https://games.carrick7.com/release-state/utopia.json)。

`src/start.ts` 是欢迎页、看板和新建城市入口。`index.html` 和 `src/main.ts` 创建本地场景，`game.ts`、`city.ts`、`ui.ts`、`save.ts` 分别拥有时钟、城市、操作与档案。保留 Three.js 0.180、WebGL 2、游戏内音频及本地资源。地图、居民、轨道和设施的版本迁移由模拟测试覆盖。保留 `carrick.tiny.01` 各槽、旧版备份和文件导入导出。

`src/breakfast.ts` 专管 117 号冷链车（索引 16）。车辆进出 89 号路口须让行，禁止用于普通货运、接客或玩家接管。每批装箱量应等于在途、冷藏、售出和损耗之和。`next/` 的实验及旧补丁不参与运行，禁止整目录覆盖或重跑旧补丁。

`tests/` 包含原生模拟测试和确定性浏览器旅程，后者自动随完整目标 E2E 运行。自定义时钟的帧率算术不作硬件指标。离线 HTML 另用 `npm run pack:offline --workspace games/utopia`，产物位于本目录的 dist，禁止提交。保留 Three 许可，详见 [README](README.md) 和 [室内约定](INTERIORS.md)。

## 常用验证

从仓库根目录执行。先按[公共约定](../../AGENTS.md)在独立 Worktree 安装依赖。

```sh
npm run dev -- utopia
npm run typecheck -- utopia
npm run test:unit -- utopia
npm run build -- utopia
npm run test:e2e -- utopia
```

打开 `/utopia/`。开发服务器单独运行。正式候选用 `npm run verify -- utopia` 完整检查。
