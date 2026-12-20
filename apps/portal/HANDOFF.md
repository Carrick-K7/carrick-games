# Carrick Games 门户交接

1.2.10（`72b84c4e`）已包含七款更新后的预告片和图库。1.3.0（`0ec42838`）启用[独立维护媒体](../../docs/independent-apps/portal-media.md)。接手时核对[首页](https://games.carrick7.com/)、[当前版本](https://games.carrick7.com/current.json)与[发布状态](https://games.carrick7.com/release-state/portal.json)。游戏旁的日期来自该游戏源提交的 UTC 日期。

## 页面与交互

- 首访展示 FPS，桌面悬停、键盘聚焦卡片、左右键、前后按钮或横滑大图可以预览其他游戏。没有定时轮播。封面和列表卡片使用普通链接到详情页。主视觉的“进入游戏”保留直达。列表视图用一行介绍一款，窄屏改为上下排列。
- 门户固定亮色，页首只保留语言切换。门户忽略历史主题偏好，保留原有存储值，游戏内主题由各游戏管理。
- [资料与路由](src/library.ts)保存双语文案、顺序和旧链接别名。[入口](src/main.ts)管理卡片、可选版本请求和 `cg:portal:lang`、`cg:portal:view` 两个偏好。保留对旧语言键的只读回退。游戏状态缺失、响应迟到或身份不符时，链接仍可用。
- [主视觉](src/showcase.ts)与[取景样式](src/showcase.css)按需展示当前作品。前后按钮分居大图两侧，窄屏按图片高度居中。更换文字后复核两种语言下的换行和按钮位置。列表视图首次载入无需主视觉。保留焦点、减少动态效果和普通整页返回。
- `/?ref=old#/texashold` 进入 `/poker/?ref=old`。其他历史 ID 交给[旧站](https://games.carrick7.com/legacy/)，实际可用性取决于旧目录。

### 游戏详情与跨页加载

- 1.3.1 起，[预告片播放器](src/trailer.ts)在点击后显示进度，整段下载完成才交给浏览器播放。取消或切换截图会中止未完成的下载。若浏览器要求再次点击，或看完截图回到预告片，复用已完成的文件。离开页面时释放文件。慢网、取消与重试见[播放器测试](tests/trailer.spec.ts)。

- [详情页](src/detail.ts)使用可分享的 `/?game=fps` 等链接。未知值回到游戏库。只请求当前作品的版本、封面和截图，点击播放才请求短片。左右键或滑动切换媒体，点击截图放大，Esc 关闭。浏览器返回和“返回游戏库”均可用。
- [玩法说明](src/guides.ts)与[媒体数据](src/media.ts)分开维护。[媒体目录](public/media/)按公开 ID 分组。每款的 `media.json` 保存实际规格与双语图注，四张 WebP 和缩略图按图注顺序编号。[详情页](src/detail.ts)和[媒体测试](tests/media.spec.ts)从同一份数据取值，测试另行解码实物核实。
- [打包器](../../scripts/application-build.mjs)把[跳转提示](../../scripts/launch.js)内联进每个入口。门户的 `data-launch` 链接沿用原生导航。同标签页意图 `cg:portal:launch` 仅存于 sessionStorage，按路径消费。同源来源页可以在禁用存储及新标签页中识别来自门户的导航。游戏入口等待自身的 `carrick:ready`、浏览器 load 和绘制。异常恢复由 `carrick:failed` 让出遮罩。12 秒后慢连接可返回，等待没有强制结束时间。
- FPS 大厅解除 inert、Reality 选图事件绑定、Utopia 欢迎页创建、四个画布各自启动后发出事件。改启动顺序时复核就绪时机。各页面的返回均为指向 `/` 的链接，不改游戏存档。门户与各游戏可以独立运行，无跨应用脚本、共享实例或 iframe。

## 素材来源

[封面](public/covers/)为七张 640×400 实机画面，Poker 另为高像素密度屏幕提供 1280×800 的 2 倍图。[主视觉](public/scenes/)是门户持有的静态副本，除另注明来源的作品外，以下记录对应 `2aa4daf982b52ae52e94055c663c34d191ec41af`。不读取游戏目录、游戏代码或可变线上图片。

| 作品 | 来源 |
| --- | --- |
| FPS | 原作大厅 `dist/art/carrick-fps.webp` 与 `dist/art/carrick-type.svg` |
| Villa | 1.29.0 的客厅炉边。封面取景于游戏内 19 时 05 分，1600×1000 主视觉取景于 19 时 50 分 |
| Reality | 2.7.0 实机取景，跑车驶过新加坡滨海艺术中心。黄昏主视觉 2560×1440，日间封面 640×400 |
| Utopia | 2.1.0 晴屿湾实机取景，红桥晨光主视觉 1920×1080，滨水城区封面 640×400 |
| Snooker | 2.1.2 实机画布，三维场馆总览，使用原作封面机位 |
| Poker | 扑克牌面 `public/court.webp`，按原图三列分别展示 |
| Fortune | 1.4.2 宝石秘匣开启瞬间，主视觉 1664×936，封面 640×400 |

Villa 在 Chromium 中直接从 WebGL 画布导出封面和主视觉，WebP 质量 0.955。Snooker 的取景使用本机 Chromium 的 1600×1000 视口和 DPR 1，直接按画布固有尺寸导出 WebP，质量 0.91。换图时独立复核门户，游戏发版不要求同步替换。高分屏封面沿用 `poker-2x.webp` 的命名方式，发布器不接受含 `@` 的路径。

### 实机预告片和截图

FPS 的[《东岬港 · 守住 B 区》第二版](public/media/fps/)取自 2.14.0（`5851e4c8d9edd71a93107f7ecab63d8ac22542d4`）。48 秒预告片采用 1920×1080、30 fps 的 H.264/AAC，含引擎内编排的交火、运镜和连续守点片段。片中文字使用 Noto Sans CJK、Barlow Condensed 与原作字标。配乐重新剪配自《破浪》，枪声、爆炸、命中与金属碰撞选自[游戏音效](../../games/fps/dist/art/AUDIO-CREDITS.txt)，脚步声全部重新合成。门户 1.2.8 的旧片曾使用 Eelke 的 [boots on aluminum ladder 01](https://freesound.org/people/Eelke/sounds/462598/)，录音页与整理包的署名许可版本记录不同，新片已替换该采样。4 张截图使用游戏 WebGL 渲染器以 2560×1440 单独取景，预览用 416×234 缩略图，选择后加载大图。

Utopia 的[《早安，晴屿湾》与截图](public/media/utopia/)取自 2.1.0（`51000b6e2c547a10ce439eb64312e8caa3f818d5`）。14 个实机镜头使用 QA 时钟、镜头调度与隐藏界面取景。成片 40 秒、1920×1080、30 fps、H.264/AAC。配乐《First Crossing》与环境声为本次合成，使用游戏图标及 Outfit、Noto Sans CJK SC 字体。四张 3840×2160 截图从 WebGL 画布独立导出，详情页先加载 416×234 缩略图，选择后再请求对应大图。

Poker 的[预告片和图库](public/media/poker/)取自 2.4.3。使用 `ba1a6770b991732943192f22a0b7d18080f6631b` 的独立构建，实机代码与线上 `90ba153b0d74e545715c076b36f91bc745cff2db` 相同。36 秒预告片采用 1920×1080、30 fps 的 H.264/AAC。实机片段按原游戏的牌桌、发牌、决策及结算流程逐帧录制，剪辑压缩了等待时间。片头、筹码、河牌特写及片尾海报是原创三维渲染。片中使用游戏自带的字体、Noto Serif/Sans CJK SC、Ubuntu 和 Liberation Serif。配乐及发牌、筹码音效均为本次合成，无第三方录音。

录制采用与牌桌测试一致的隔离环境。六人桌每人 1,000 筹码，标准难度。录制时用 xorshift32（13、17、5）给洗牌器提供可复现的随机序列，六人桌种子 5716111，十人桌种子 315710。六人桌首轮加注到 40，随后跟注。转牌时的 88.2% 源于实机按已知牌计算的 45,540 种组合，直到摊牌才展示对手底牌。该录制设置不进入游戏。四张实机图以 1920×1080、DPR 2 拍摄，画布与文件均为 3840×2160。详情页使用单独的 1920×1080 海报与 416×234 缩略图，按需加载原图和视频。

Fortune 的[预告片和截图](public/media/fortune/)取自 1.4.2（`e2f70c1a98cffe5bbf956deaee2bc9eedb40a89b`），在隔离浏览器中以 1280×720、DPR 2 录制。32 秒预告片采用 1920×1080、30 fps 的 H.264/AAC。片中按原值回放选取的实机结果，用测试时钟演示 60 个游戏日的成长，不代表典型收益或中奖概率。配乐《A Seventh Turn》为原创合成器乐，音效来自原创合成音和[原作的 Kenney CC0 素材](../../games/gacha/public/CREDITS.md)。标题使用 Fortune Display 和 Noto Serif CJK SC（SIL OFL）。四张 2560×1440 实机图按需加载，预览条使用 416×234 缩略图。

Reality 的[《下一站，换你开》](public/media/reality/)取自 2.7.0（`2ba7ea8bf85725b02e2fa8abc94fd85d094cd626`）。在 RTX 5070 上用 Chrome 与游戏 WebGL 引擎以 2560×1440 渲染 28 个镜头，演示换车、停车、接客和驾驶 179 路巴士。部分镜头隐藏界面，分屏、按键、路线进度和字幕由后期绘制。成片 60 秒、1920×1080、30 fps、H.264/AAC，使用原创配乐、游戏 `sg-sound.js` 合成音效、Noto Sans CJK SC 与 DejaVu Sans。画面保留地图署名，详见[数据来源](../../games/reality/DATA.md)。四张 3840×2160 截图及 416×234 缩略图沿用 `0128037892bd170e22dcdefc8b7c7fa12a1bf3e1` 取景。旧版 32 秒预告见门户 1.2.7。

Snooker 的[实机预告片和截图](public/media/snooker/)取自 2.4.4（`ba1a6770b991732943192f22a0b7d18080f6631b`）。48 秒预告片采用 1280×720、24 fps 的 H.264/AAC，使用引擎内拍摄机位、慢动作、[游戏音效](../../games/snooker/public/audio/CREDITS.md)和原创配乐。147 回放为游戏模拟。四张 2560×1440 截图按需加载，预览条使用 416×234 缩略图。

Villa 的[《欢迎回家》与图库](public/media/villa/)取自 1.29.0（`149bdf8db908b82446b7a34738112ae71424ecc2`）。36 秒预告片以 1920×1080、30 fps 逐帧录制，编码为 H.264/AAC。九个镜头均使用游戏的 WebGL 渲染器。录制时关闭界面，安排时钟、相机与宠物位置，用游戏里的喂食、泡茶和休息动作取景。兔子进食镜头放慢播放。四张 3840×2160 截图由原相机单独绘制，详情页先载入 1920×1080 海报和 416×234 缩略图，选择后再加载原图。

片尾使用 [Villa Display](../../games/villa/assets-sources/TYPE.md) 和 [Noto Serif CJK SC](https://github.com/notofonts/noto-cjk/tree/main/Serif)。原创钢琴曲《门前到炉边》使用 [Versilian Community Sample Library](https://github.com/sgossner/VCSL/blob/c1ea7bcc3c7309650ab0da9d15c9cd1fbc4a4c7e/README.md) 的 Kawai 三角钢琴单音采样（CC0）。鸟鸣、注水、杯盏和柴火声为本次合成。

| 作品 | 录制内容 | 截图来源 |
| --- | --- | --- |
| FPS | 突破夺点、东岬港上空、跨轨天桥狙击和 B 区手枪守点 | 独立高清取景 |
| Villa | 黄昏归家、草坪上的兔子、大红袍出汤、炉边小憩 | 独立 4K 取景 |
| Reality | 179 路双层巴士、滨海湾花园、坂田黄昏、深圳驾驶舱 | 独立 4K 取景 |
| Utopia | 晴屿湾全景、海风咖啡、海滨过山车和落日列车 | 独立 4K 取景 |
| Snooker | 比赛馆全景、私人包间贴杆瞄准、俯视练习进袋提示和经典对局 147 回放 | 独立 2560×1440 取景 |
| Poker | 十人桌红桃听牌、转牌跟注、胜率拆解、葫芦摊牌 | 独立 4K 取景 |
| Fortune | 皇家蓝宝石、刮开第一格、猜正好 7 和身家里程碑 | 独立 2560×1440 取景 |

[字体目录](public/fonts/)含 [Outfit](https://github.com/google/fonts/tree/main/ofl/outfit)、[Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc) 和 [Noto Serif SC](https://github.com/google/fonts/tree/main/ofl/notoserifsc) 的本地 WOFF2 子集和各自的 OFL 许可。使用 fontTools 从可变字体裁出拉丁字符、页面中文与标点、Villa 和 Poker 字标及牌面所需字母。新增文案检查字符覆盖，保留系统字体回退。构建和浏览器都不依赖字体服务。

## 回归

- 在仓库根目录运行 `npm run verify -- portal`。[预览与列表测试](tests/showcase.spec.ts)覆盖预览切换、键盘与触屏、语言和视图偏好、版本串位、资源缺失与旋转。
- 涉及跨页行为时另用 `npm ci` 的完整安装运行 `npm run test:integration`，检查[导航和单应用入口故障恢复](../../tests/apps/integration.spec.ts)。涉及旧站改动则准备冻结的 v1 构建并运行 `npm run test:legacy -- dist`。
- 参照[切换手册](../../docs/independent-apps/cutover.md)按当前发布状态演练目标选择，并核对正式收据与线上文件。未安装实机的系统不作安装或性能结论。
