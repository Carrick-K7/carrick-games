# Carrick Fortune

开箱与收藏。URL 使用 fortune，工作区、公开模块 ID 和存档继续使用 gacha。`src/main.ts` 启动，`gacha.ts`、`gachaModes.ts`、`gachaStorage.ts` 和 `gachaProgress.ts` 分别负责游戏、模式、进度持久化和本地可访问控件。保留 `gacha-stats`、概率、奖品、收藏、提示与音频降级。`tests/` 覆盖连续开箱、进度、声音、标签与键盘。

`public/` 中的照片、录音和 URL 缓存只归本应用。纯轮廓和尺寸计算留在 `packages/weapon-art`，保持溯源。资源按不可变 URL 缓存。顶部只留进度、抽取和一个真实收藏控件，统计与声音在菜单。

继续开发前先读[本轮交接](HANDOFF.md)，核实当前线上版本和本应用的待办。

## 常用验证

从仓库根目录执行。先按[公共约定](../../AGENTS.md)在独立 Worktree 安装依赖。本目标使用随应用打包的可选 game-page 和 game-sdk。玩法与私有诊断留在本工作区。

```sh
npm run dev -- fortune
npm run typecheck -- fortune
npm run test:unit -- fortune
npm run build -- fortune
npm run test:e2e -- fortune
```

打开 `/fortune/`。开发服务器单独运行。正式候选用 `npm run verify -- fortune` 完整检查。
