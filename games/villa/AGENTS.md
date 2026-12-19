# Carrick Villa

沉浸式住宅、宠物、庄园、交通与飞行。TypeScript 和 Three.js，`src/main.ts` 装入本页，`src/villa.ts` 管理生命周期，`villa*.ts` 按场景和系统划分，`public/` 与 `assets-sources/` 保留制品、来源。保持比例、镜面、时间、宠物照料及摄像机。不要打开可选居民或删掉对应源码。保留 `carrick:villa:` 偏好与喂食器多标签页所有权。

主卧通道 1.97 m、衣柜第四格、客厅南墙护墙板、影院东口封闭仍待业主验收。树环有间隙，亭子归开放构筑物，不进入驾驶舱小地图。外部阴影覆盖仍需补足其他场景根。保留机场远距舱内可见性，变更需设计确认。参见 [设计证据](../../docs/villa-1261-design/) 和 [居民记录](../../docs/villa-125-residents/)。

需要 Chromium 和 WebKit。`tests/` 持有场景、输入与审计。构建后可用 `node games/villa/tests/check-browser.mjs core --list` 查看本地集合，正式验证始终跑完整目标。`VILLA_MIRROR_GL=1` 的着色器实测需浏览器锁。旧站现场研究、烘焙工具若要求 v1 清单，使用历史检出和相应证据，不能混作新发布收据。

继续开发前先读[本轮交接](HANDOFF.md)，核实当前线上版本和本应用的待办。

## 常用验证

从仓库根目录执行。先按[公共约定](../../AGENTS.md)在独立 Worktree 安装依赖。本目标使用随应用打包的可选 game-page 和 game-sdk。玩法与私有诊断留在本工作区。

```sh
npm run dev -- villa
npm run typecheck -- villa
npm run test:unit -- villa
npm run build -- villa
npm run test:e2e -- villa
```

打开 `/villa/`。开发服务器单独运行。正式候选用 `npm run verify -- villa` 完整检查。
