# Carrick Reality

现实世界漫游，保留深圳坂田、新加坡的道路、停车、公共交通和步行。`dist/index.html` 选择地图，`bantian.html`、`singapore.html` 和相邻 JS、WASM、街景、二进制路网均是构建输入。保持相对地址和 DOM 内 SVG 引用。`engine.ts` 是 AssemblyScript，修改引擎时从根运行 `npm run engine --workspace games/reality` 并对照 render.wasm。

[DATA.md](DATA.md) 随包，保留来源和署名。版本须与选图页一致。不要将地图请求密钥、未经许可的原始数据或个人位置写入仓库。两城存档按 `dist/progress.js` 分开。根目录工具处理数据，`tests/run.mjs` 串行执行原校验，检查信号、车身、轮迹和交通规则。玩家制动由本人控制。网页回归要实际进入两张图。详见[交接与验收](HANDOFF.md)。产品里程碑与发版回归分别核验，禁止用脚本重写期望后直接当作验收。

## 常用验证

从仓库根目录执行。先按[公共约定](../../AGENTS.md)在独立 Worktree 安装依赖。

```sh
npm run dev -- reality
npm run typecheck -- reality
npm run test:unit -- reality
npm run build -- reality
npm run test:e2e -- reality
```

打开 `/reality/`。开发服务器单独运行。正式候选用 `npm run verify -- reality` 完整检查。
