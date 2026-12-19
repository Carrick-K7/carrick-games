# 东岬港的战斗反馈

玩家连续射击时，准心中心需要一直能看到目标。命中与击杀共用四条斜线，最大区别放在外沿形状和收束动作上。受击方向留在准心外围，伤势只影响画面边缘。武器库的「命中提示」和「击杀」可以反复试听并预览同一套图形。

| 事件 | 玩家看到的变化 |
| --- | --- |
| 普通命中 | 四道细银白线向内收拢，深色细边保留亮背景上的轮廓 |
| 头部命中 | 两条上臂延长，反光变为琥珀色 |
| 击杀 | 四道红色切面，近中心短暂亮起，外端断开后收束，保留中央空隙 |
| 爆头击杀 | 保持击杀的断口、红色和节奏，叠加上臂长度与金色内缘 |
| 受到攻击 | 来袭方向出现渐细的红色弧光，内缘有一道高光，转身时跟随相对方位。同一方向的连续受击刷新一次 |
| 脱战回血 | 突破、团队竞技与占领按实际损血量改变边缘明暗，随恢复逐渐消退。爆破显示个人血量，车内另显示装甲 |

## 参考记录

查阅了公开的设计说明、补丁记录和实战报道。不同来源的版本、平台和可调项目有差异，以下只列各自资料支持的观察。没有逐款上机测量，也没有取用其他游戏的图形文件、动画或音效。

| 参考 | 对本作的启发 |
| --- | --- |
| [Battlefield 6 更新说明](https://www.ea.com/games/battlefield/battlefield-6/news/battlefield-6-game-update-1-3-2-0) | 准心和反馈之间留间距，在浅色背景复查对比与动画 |
| [Call of Duty 黑色行动冷战](https://www.callofduty.com/blog/2020/11/Black-Ops-Cold-War-Controls-and-Settings-PC) 与 [Warzone 更新记录](https://www.callofduty.com/patchnotes/2023/12/call-of-duty-mwiii-warzone-season-1-patch-notes) | 分开调节反馈音与画面，重点检查头部反馈的区分度 |
| [Apex Legends 辅助功能说明](https://www.ea.com/able/resources/apex-legends/pc/features) | 把命中形状与伤害数值当作两层信息，港区只在准心保留前者 |
| [VALORANT 1.07](https://playvalorant.com/en-us/news/game-updates/valorant-patch-notes-1-07/) | 头部特效需要给下一发射击留视野 |
| [THE FINALS 9.9.0](https://www.reachthefinals.com/patchnotes/990) 与 [Halo Infinite 技术预览反馈](https://www.halowaypoint.com/news/technical-preview-outcomes) | 复查低细节背景、标识尺寸和多种奖励同时出现的位置 |
| [Destiny 2 精准击杀指南](https://www.gamepressure.com/destiny-2/precision-kills-how-to-score/z2e47b) | 精准命中用暖金色区分，同时改变上臂形状 |
| [守望先锋 2 玩家反馈](https://us.forums.blizzard.com/en/overwatch/t/overwatch-2-elimination-indicator-is-too-small/690759) | 在小画面和低缩放下检查击杀是否足够显眼 |
| [Counter-Strike 2 试玩](https://www.pcgamer.com/initial-impressions-of-counter-strike-2/) 与 [PUBG 更新记录](https://pubg.com/en/news/8276) | 连杀记录与文字有独立位置，中央只做短暂确认 |
| [彩虹六号围攻早期测试](https://www.ubisoft.com/en-au/game/rainbow-six/siege/news-updates/4ZXqtA5sxazw8Npy34Tsxw/closed-alpha-feedback) 与 [逃离塔科夫体验报道](https://www.vice.com/en/article/escape-from-tarkov-handed-me-a-slice-of-humble-pie-on-a-silver-platter/) | 命中确认也会传递战术信息，战斗 UI 只展示已判定的结果 |
| [三角洲行动玩家拆解](https://www.taptap.cn/moment/880908698988317647?group_id=531928) | 对照命中部位、连续命中与最终击杀的辨识方式 |

## 回归检查

运行 `node tests/confirmation.test.mjs` 检查中心留白、四臂颜色和命中部位、重复受击方向和淡出。运行 `node tests/health.test.mjs` 检查实际回血节奏、四种模式和触屏布局。人工检查覆盖逆光、集装箱阴影、红点瞄具、连射和多方向受击。
