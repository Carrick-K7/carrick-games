# Carrick Snooker 交接

常驻工作树使用 `codex/snooker`。2.2.0 已整合原暂存 `d73396f3f7704e680d9729054f93e5be46f6b0b9` 中的球台和物理研究，不要再次套用。每次开发前按[本地约定](AGENTS.md)检查最新代码，并对照[当前入口](https://games.carrick7.com/snooker/current.json)和[发布状态](https://games.carrick7.com/release-state/snooker.json)。

## 2.3.0 开始页、经典对局与本局回放

- [开始页和局内设置](src/club.ts)只接入 Snooker 独立页面。保留公共页面的暂停、焦点、返回门户、主题与语言处理。开局前可选 3D 智能、3D 全桌或 2D 俯视。3D 模块在进入球桌或回放时按需加载。
- [开始页背景](public/lobby.webp)来自本游戏的 [WebGL 场景](src/view3d.ts)。标准球型、无人比赛场馆，1920 × 1200，视角 28°，相机 (1.375, 0.113, 0.347) 朝向 (1.02, 0.026, 0.107)。渲染时将光圈半径设为 3.4 mm，对焦距离设为 360 mm，采样 100 次。保留原门户封面。
- [本局回放](src/frame-replay.ts)只在当前页面内存中保留本局有效出杆，含电脑和练习。按杆前快照和输入重新演算，省略思考时间。撤销同步移除该杆，重新开局和刷新清空记录。回放使用独立规则实例，退出恢复原球局，不能二次提交分数。回归覆盖见 [逐杆测试](tests/frame-replay.test.ts)和[浏览器测试](tests/snooker.spec.ts)。
- 普通对局、经典对局和本局回放共用[记分牌](src/scoreboard.ts)与场馆计分屏。经典对局的两侧得分和单杆来自规则引擎。1997 年世锦赛首轮第 14 局开局前，罗尼·奥沙利文以 8–5 领先米克·普莱斯，见[普莱斯对当时局分的回忆](https://www.independent.co.uk/sport/sullivan-nuneaton-bbc-stephen-hendry-b2057112.html)。打完本局记为 9–5，[全场结果 10–6](https://www.snooker.org/TRN/9697/wc_res.shtml)单独标注。
- 去掉俯视台呢的密集线条和 3D 纹理里的周期波纹。2D 与软件 3D 共用[球面光照](src/ball-finish.ts)。[WebGL 球材质](src/optics.ts)保留台灯和邻球反射，补光只用于漫反射。开始页近景已用同一场景重新渲染。
- [击球音频](src/impact-audio.ts)只在解码时处理录音，音量与击球力度关联。出杆以第一段为主，重杆叠加第二段短音。滚动底噪与墙面反射降低，落袋使用原录音的尾声。见[录音出处](public/audio/CREDITS.md)及[起音与电平测试](tests/impact-audio.test.ts)。
- 本局记录与 1997 年 147 经典对局相互独立。直达和刷新沿用主干 2.2.2 的 `.game-opening`，门户只做一次过渡。智能镜头在碰库后从当前画面重新取景，避免竖屏远景突然跳变。

## 球台与回放

- 包间和无人比赛场馆共用[球台源模型](assets/table-source/)、[几何尺寸](src/table-spec.ts)和[袋口碰撞](src/pocket-contact.ts)。底袋和中袋的胶边最窄间距约 89.10 和 92.00 mm，均为模型参数。仍缺职业底袋、中袋各自的胶边与石板量规及独立实台试验。
- [直库反弹](src/physics.ts)采用 [Mathavan 等的碰库研究](https://drdavepoolinfo.com/physics_articles/Mathavan_IMechE_2010.pdf#page=8)中的恢复系数 0.98、滑动摩擦系数 0.14。法向速度高于 2.5 m/s 时的衰减、旋转损失和袋角过渡仍属模型估计。实战与经典对局共用此模型，袋口形状未改。
- `carrick.snooker.preferences.v1` 保留原偏好。实战默认标准台速。147 经典对局用[录像估计的快台](tests/cloth.test.ts)，击球输入见 [classic-recording.ts](src/classic-recording.ts)。切换台速须重新求解 36 杆。浏览器复测见 [snooker.spec.ts](tests/snooker.spec.ts)，特别检查退出回放后原局、视角、台速与比分的恢复。
- [原录像](https://www.youtube.com/watch?v=yg-DU7by4v8)的 [338 个观测点](tests/break-observations.json)未改。另存 [11 杆的触球时刻复核](tests/reference-sources.json)，第 18 杆原记的 153.70 秒是切镜，触球估计为 157.11 秒。按每个样本在录像中的原始绝对时刻比较。

## 验收

从工作树根目录分别运行常规验证与严格对照。2.2.0 的 147 严格对照仍未通过，所有者已授权本版以实验复现上线。原授权仅适用于 2.2.0。所有者另行批准在 2.2.1 的门户跳转和返回链接补丁中保留实验回放。2.2.2 的首帧修复也已获单独批准，仅此补丁沿用。两个补丁均保留原物理和回放代码，复测仍有 11 杆达到轨迹标准。保留所有验收门槛和未通过项，常规发布验证必须完整通过。

```sh
CG_PREVIEW_PORT=8237 npm run verify -- snooker
SNOOKER_REPORT=/tmp/snooker-report.json SNOOKER_ACCEPTANCE=1 npm run test:unit -- snooker
```

2.3.0 仍未通过严格验收。重新拟合开局两颗红球的位置与出杆输入，保留全部 36 个出杆时刻。由同一个规则实例从开局连续运行至清台，36 杆目标球与袋号均符合记录，147 分用时 308.10 秒。白球轨迹整体 RMS 从 106.30 降至 90.70 mm，逐杆不超过 26.25 mm 的从 11 杆增至 19 杆。35 个可见停点中仍有 28 个误差在 13 mm 内，平均误差从 27.22 降至 26.80 mm。第 23 杆的路径误差最大（324.85 mm），第 28 杆的停点误差最大（282.54 mm）。不得平移采样时刻或在杆间改写球位。

[逐杆报告](tests/reference.test.ts)的 `sampleErrorsMm` 按原采样顺序记录各点偏差。`timingConflicts` 只诊断首次接触前的采样。第 28 杆停点到第 29 杆第一个样本相距 205.73 mm。按当前触球时刻与 240 Hz 仿真时钟，到 249.565 秒的样本只有 3 步，即使按最大杆速并计入台呢加速度也只能走 66.94 mm。若前杆停点误差不超过 13 mm，单这一点就使后杆 9 个样本的 RMS 至少为 41.93 mm。须用同一帧时基独立复查此处的白球位置和触球时刻。此项诊断不扣除样本，也不改变严格验收。

12 个落袋点仍依靠推断，完整碰撞次序也缺少独立观测。第 36 杆录像在白球仍运动时切走，保留停点缺测。后续补全证据须逐项对照物理事件与实测数据，不能仅按记录条数判定通过。
