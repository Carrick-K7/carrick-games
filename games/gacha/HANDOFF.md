# Carrick Fortune 交接

独立入口版本从 1.1.6 开始，沿用 1.1.5 的玩法、物品、概率和音效。查看[当前版本](https://games.carrick7.com/fortune/current.json)与[收藏入口](https://games.carrick7.com/fortune/)。命令使用 `fortune`，目录、模块、历史分数继续用 `gacha`。

- [开箱流程](src/gacha.ts)管理抽取和结算，[存档](src/gachaStorage.ts)兼容 `gacha-stats`。测试旧档继续抽取、刷新计数、收藏与统计，重置只在测试数据上执行。常驻操作保留抽取和一个收藏按钮。
- 从根目录运行 `npm run verify -- fortune`。重点检查[连续抽取与存档](tests/mechanics.spec.ts)、[进度](tests/gacha-progress.spec.ts)、[标签](tests/gacha-labels.spec.ts)和[声音缺失时的降级](tests/case-audio.spec.ts)。另从 `/#gacha` 进入验证旧链接。
- [素材说明](public/CREDITS.md)随资源保存。照片、录音和缓存留在本游戏，纯轮廓工具属于 [weapon-art](../../packages/weapon-art/)。更换实机画面时与门户对话协调卡片快照，避免单款改动意外触发门户发布。
