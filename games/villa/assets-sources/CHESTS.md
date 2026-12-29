# 两间卧室的弧面床头柜

1.69.0 对应 M11.08。主卧和次卧各有两只柜体，仍占地 720 × 650 毫米，台面高 600 毫米。床头灯沿用 1.64 的青釉灯身、织物罩及原有开关。抽屉表现闭合时的结构。

## 制作与装配

- [弯木和拉手母体](sweep_stand.py)用 build123d 0.15.0 按毫米建模。屉面宽 616 毫米、高 186 毫米，正面弯曲，背面留平。黄铜拉手直径 11.6 毫米、中心距 174 毫米。根目录用 `"$py" games/villa/assets-sources/sweep_stand.py --check games/villa/src/villaStandCuts.ts` 对照实体和截线，`$py` 为装有 build123d 的 Python。单块屉面体积 3,799,422 立方毫米，单个拉手 21,463.235 立方毫米。
- [拉手、弧面和嵌线](../src/villaBowFront.ts)共用[截线](../src/villaStandCuts.ts)。木皮沿弧长展开，中心对纹。[装配检查](../tests/villaBowFront.test.ts)核实指腹净空、木皮相位、面法线和两档网格的体积误差。
- [柜体](../src/villaBedside.ts)有侧板、背板、底框、两只抽屉与台面四边连续转弯的黄铜丝。木脚、铜脚套和 3.7 毫米毡垫按两张地毯的实际高度放样。主卧与次卧交换橡木和胡桃木的位置。
- 每对柜体一侧放小木盘和两枚指环，另一侧放木质杯垫和[直纹水杯](../src/villaBedsideCrystal.ts)。杯口高 97.22 毫米，杯底中央厚 12 毫米。凹槽沿外壁向上收窄，饮口与内壁保持光滑。
- 两间卧室沿用各自的床组切换距离。木件、毡垫与拉手进入对应的已有批次。每间房另用一个透明批次放水杯。

## 机位和几何复核

1.68 首次以 23° 视角拍旧柜门的接缝时，清晨的画面只剩一块单色面，检查中止。保留原检查条件，[机位表](nightstand-views.mjs)把拼缝机位沿柜深方向撤后 132 毫米，视角改为 32°，画面带到柜框。正面木皮机位撤后 29 毫米，视角改为 37°。两版均按新表从头取样。保留中止批次的 10 张原图，不计入对照。

根目录运行 `node games/villa/assets-sources/measure-bedding-lod.mjs`。保留床垫和枕套原有 8 组测量，新增测量逐件配对两档网格，以顶点、三角形中心和各边中点为样本，双向查到另一档最近面的距离。拉手与木板、铜丝与嵌槽互相独立。

| 房间 | 零件 | 常规档面数 | 近景面数 | 双向样本 | 最大差距（毫米） | 位置 |
| --- | ---: | ---: | ---: | ---: | ---: | --- |
| 主卧 | 93 | 45,456 | 173,840 | 1,082,182 | 0.710118 | 胡桃木盘 |
| 次卧 | 93 | 45,456 | 173,840 | 1,082,182 | 0.710173 | 橡木盘 |

两间卧室的测量值均小于床组选择精度时使用的 4.2 毫米偏差。结果只代表离散取样，未计入材质或照明造成的变化。

使用 [capture-atelier](capture-atelier.mjs) 和 [audit-atelier](audit-atelier.mjs) 复拍、核对网页实景。以 `168m`、`169m` 为两版后缀，专项命令为 `node games/villa/assets-sources/audit-bedside.mjs 168m 169m`。4K 只查静态细节。

- `chest` 组采用 `beside morning,day,raking,night 1920x1080`。
- `chest4k` 组采用 `bedside-rose-button,bedside-rose-corner,bedside-rose-veneer,bedside-rose-glass,bedside-rose-crown,bedside-mist-rings,bedside-mist-pull,bedside-mist-feet,bedside-mist-lip,bedside-mist-turn day,night 3840x2160`。
- `chestwalk` 组采用 `bedside-rose-room,bedside-rose-bed,bedside-rose-three,bedside-rose-glass,bedside-mist-near,bedside-mist-pull,bedside-mist-opposite,bedside-mist-valet night 1920x1080 121`。
- `renew169` 组采用 `bedside-rose-room,bedside-rose-glass,bedside-rose-bed,bedside-mist-front,bedside-mist-lip,bedside-mist-valet day,night 1152x648 0 --recovery`。

## 构建、现场光照与回归

- 类型检查通过，生产构建 61 个文件。专项用例 12 份文件，242 项通过，用时 40.53 秒。完整单测 245 份文件，2,629 项通过、1 项条件跳过，用时 205.06 秒。独立 WebGL 实测 8 项通过。构建器仍提示部分分块超过 500 kB。
- 核对 390,432 个室内日照采样点与两层接触图。精细接触数据 2,440,911 字节，SHA-256 为 `b299e5efb081e24fcd9b5a73b5cb7b789505609e4ce0197d7b0b506381126d3e`。
- 全屋 3,051,907 面输入，63 块座面采样区，每覆盖像素 256 条射线。4096² 座面接触图逐字节复查通过，1,744,588 字节，几何输入摘要为 `3463926b495220d7fb4ff3ee3c5ef1214ad306cc3bc6dcaf12d699c807ca9f91`。
- 按实装重新测量并复核 289 个投影物，日照数据 333,415 字节。四套光照重采室内反射，经打包、独立校验后重建网页。
