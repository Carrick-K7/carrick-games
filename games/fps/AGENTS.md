# Carrick FPS

东岬港的第一人称战术射击。保留突破、团队竞技、爆破、占领四种模式、永久掩体、室内回廊、阵营、四套装备、AI、回放、第一人称动作和声音。`dist/index.html`、`app.js`、`sim.js`、`world.js` 和 `sound.js` 是原生 ESM 源码。Three.js、字体、美术及音频均随包。禁止清理 dist 或引入其他游戏资产。

`tools/` 存放制作工具和输入，`tests/` 有原生回归与真实开局。按 [README](README.md) 维护资源清单，修改版本从本目录运行 `node tools/version.mjs --patch` 或合适级别，检查 VERSION、查询参数、package.json 和根锁。保留 `breakwater-settings-v1`、`breakwater-career-v1` 及档案导入导出。保留 art、vendor 和 tools 下所有署名。本次项目方已确认两份源模型和衍生素材可随游戏与源码公开。新增素材需另核来源、分发范围及署名。

继续开发前先读[本轮交接](HANDOFF.md)，核实当前线上版本和本应用的待办。

## 常用验证

从仓库根目录执行。先按[公共约定](../../AGENTS.md)在独立 Worktree 安装依赖。

```sh
npm run dev -- fps
npm run typecheck -- fps
npm run test:unit -- fps
npm run build -- fps
npm run test:e2e -- fps
```

打开 `/fps/`。开发服务器单独运行。正式候选用 `npm run verify -- fps` 完整检查。
