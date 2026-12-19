# Carrick Games 门户交接

本轮源码版本为 1.1.0。接手时核对[首页](https://games.carrick7.com/)、[当前版本](https://games.carrick7.com/current.json)与[发布状态](https://games.carrick7.com/release-state/portal.json)。游戏旁的日期来自该游戏源提交的 UTC 日期。

## 页面与交互

- 首访展示 FPS，桌面悬停、键盘聚焦卡片、左右键、前后按钮或横滑大图可以预览其他游戏。没有定时轮播。点封面或“进入游戏”直接使用普通链接。列表视图用一行介绍一款，窄屏改为上下排列。
- [资料与路由](src/library.ts)保存双语文案、顺序和旧链接别名。[入口](src/main.ts)管理卡片、可选版本请求和 `cg:portal:lang`、`cg:portal:theme`、`cg:portal:view` 三个偏好。保留对旧语言和主题键的只读回退。游戏状态缺失、响应迟到或身份不符时，链接仍可用。
- [主视觉](src/showcase.ts)与[取景样式](src/showcase.css)按需展示当前作品。更换文字后复核两种语言下的换行和前后按钮位置。列表视图首次载入无需主视觉。保留焦点、减少动态效果和普通整页返回。
- `/?ref=old#/texashold` 进入 `/poker/?ref=old`。其他历史 ID 交给[旧站](https://games.carrick7.com/legacy/)，实际可用性取决于旧目录。

## 素材来源

[封面](public/covers/)为七张 640×400 实机画面。[主视觉](public/scenes/)是门户持有的静态副本，以下记录对应 `2aa4daf982b52ae52e94055c663c34d191ec41af`。不读取游戏目录、游戏代码或可变线上图片。

| 作品 | 来源 |
| --- | --- |
| FPS | 原作大厅 `dist/art/carrick-fps.webp` 与 `dist/art/carrick-type.svg` |
| Villa | 1.26.6 实机画布，庄园初始机位，自定义时钟 18 时 30 分 |
| Reality | 新加坡选城画面 `dist/sg-cover.webp` |
| Utopia | 晴屿湾黄昏画面 `src/scenes/dusk.webp` |
| Snooker | 2.1.2 实机画布，三维场馆总览，使用原作封面机位 |
| Poker | 扑克牌面 `public/court.webp`，按原图三列分别展示 |
| Fortune | 1.1.6 深色模式初始实机画布 |

三张新取景使用本机 Chromium 的 1600×1000 视口和 DPR 1，直接按画布固有尺寸导出 WebP，质量 0.91。换图时独立复核门户，游戏发版不要求同步替换。

[字体目录](public/fonts/)含 [Outfit](https://github.com/google/fonts/tree/main/ofl/outfit)、[Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc) 和 [Noto Serif SC](https://github.com/google/fonts/tree/main/ofl/notoserifsc) 的本地 WOFF2 子集和各自的 OFL 许可。使用 fontTools 从可变字体裁出拉丁字符、页面中文与标点、Villa 和 Poker 字标及牌面所需字母。新增文案检查字符覆盖，保留系统字体回退。构建和浏览器都不依赖字体服务。

## 回归

- 在仓库根目录运行 `npm run verify -- portal`。[预览与列表测试](tests/showcase.spec.ts)覆盖预览切换、键盘与触屏、语言和视图偏好、版本串位、资源缺失与旋转。
- 涉及跨页行为时另用 `npm ci` 的完整安装运行 `npm run test:integration`，检查[导航和单应用入口故障恢复](../../tests/apps/integration.spec.ts)。涉及旧站改动则准备冻结的 v1 构建并运行 `npm run test:legacy -- dist`。
- 参照[切换手册](../../docs/independent-apps/cutover.md)按当前发布状态演练目标选择，并核对正式收据与线上文件。未安装实机的系统不作安装或性能结论。
