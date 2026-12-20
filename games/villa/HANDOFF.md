# Carrick Villa 交接

独立入口基于 1.26.5 的场景和玩法，应用版本从 1.26.6 开始。核对[当前版本](https://games.carrick7.com/villa/current.json)后[直接进入住宅](https://games.carrick7.com/villa/)。保留住宅、庄园、宠物、车型、飞行、机场及地图与住宅管理。原始资产和来源见 [assets-sources](assets-sources/)。

- 1.29.0 的[手动驾驶](src/villaHandling.ts)覆盖五辆汽车和门前的张雪 820RR。普通制动、急刹、松键换向和自动导航接管都要保留。摩托车继续使用 `scooter` 内部标识，未更换存档键。车型资料、按键和回归入口见[庄园导览](ESTATE.md)。
- [封面](public/cover.webp)是本版客厅实机取景。Chromium 用游戏 WebGL 渲染器按 640×400 直接导出 WebP，自定义时钟 19:05，点燃壁炉，安排狗和猫在地毯上休息。镜头位于 (−9.40, 0.462, 3.59)，朝向 (−9.59, 0.358, 2.27)，垂直视场角 43°。画面未叠加界面。门户另存自己的展示素材。
- 1.28.0 的车辆、独立机库、双赛道、球场、暂停入口与场地数据见[庄园导览](ESTATE.md)。Esc 或右上角暂停键进入菜单，切换标签页后等待主动恢复。保留公共首帧和菜单内的返回全集链接。
- [控制器](src/villa.ts)和[独立入口](src/main.ts)分开。保留 `carrick:villa:house-clock:v1`、`carrick:villa:look-sensitivity` 与 `carrick:villa:pet-feeders:1`，多标签喂食器只允许一个写入者。
- 从根目录执行 `npm run verify -- villa`，需要 Chromium 和 WebKit。首次点击获取指针，打开帮助暂停，调整窗口不重建场景。Ctrl+K 离开时先等同源门户文档就绪，再检查焦点、旧控件清理和指针释放。真实浏览器跨页返回也要检查。
- [室内设计](../../docs/villa-1261-design/)仍需确认主卧隔断、客厅护墙板和影院墙。保留 1.97 m 通道、第四格衣柜互动与南墙护墙板。[庄园](../../docs/villa-126-structure/)树环留有间隙，补查其他场景根的阴影投射物。
- [居民](../../docs/villa-125-residents/)继续暂停。保留[机场远距可见机舱](../../docs/villa-124-airport/)。软件渲染数据仅用于回归对照。
