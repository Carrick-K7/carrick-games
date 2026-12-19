# Carrick Games 门户交接

首个独立版本为 1.0.0。[门户入口](https://games.carrick7.com/)与[当前版本](https://games.carrick7.com/current.json)由同一活动目录提供。页面的七张卡片使用普通链接，源提交日期只说明对应内容的来源日期。单独开发门户时，各游戏的版本接口可以不存在。

- 改文案、顺序或别名看 [library.ts](src/library.ts)。改卡片、语言、主题或可选版本读取看 [main.ts](src/main.ts)。封面是 [public/covers](public/covers/) 中的本地快照。偏好键以 `cg:portal:` 开头。
- 旧链接如 `/?ref=old#/texashold` 进入 `/poker/?ref=old`。其他历史 ID 交给 [旧站](https://games.carrick7.com/legacy/)，实际可用性取决于旧目录。保留普通打开、返回、键盘导航及单个版本接口失效时的卡片。
- 在根目录运行 `npm run verify -- portal`。涉及跨页行为时另用 `npm ci` 的完整安装运行 `npm run test:integration`，检查[导航和单应用入口故障恢复](../../tests/apps/integration.spec.ts)。涉及旧站则准备冻结的 v1 构建并运行 `npm run test:legacy -- dist`。
- 发布检查、分应用恢复和旧站保留见[切换手册](../../docs/independent-apps/cutover.md)。门户只提供导航，游戏本身可直接打开。下轮美术打磨保留真实游戏画面、完整名称和窄屏键盘可达性。
