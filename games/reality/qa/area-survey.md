# 2.9.0 分区道路走查

固定到 2026 年 12 月 21 日新加坡时间中午，按汽车通行规则评估。采用[道路资料和通行限制](roads-sources.md)与 [URA MP2019 分区](https://data.gov.sg/datasets/d_8594ae9ff96d0c708bc2af633048edfb/view)。[分区表](../dist/validation/areas.json)保留 55 个规划区、332 个分区以及所有落在无海域多边形以外的记录。分割边界时按线段相交长度分摊，一条双向道路只计一次长度。

| 项目 | 12 月 19 日原清单 | 含目的地通道的当前清单 |
| --- | ---: | ---: |
| 道路记录 | 76,099 | 145,266 |
| 物理直段 | 220,029 | 449,674 |
| 直段行驶方向 | 271,836 | 649,785 |
| 中心线公里 | 4,613.719 | 8,118.385 |
| 没有合适小车路段的分区 | 7 | 2 |

汤申路引道高程调整让 110714 号道路从两段细分为四段，两种清单各增加两个行驶方向。原清单道路数与总长未变。当前清单合并重合路端后总长减少 0.364 米，另见 check-road-identity.mjs 和 check-road-reach.mjs 的独立对照。当前清单计入 783.510 公里仅限以当地为目的地的道路。三个车型各自从路段起点按允许方向通过，测量实际位移、高程、闸口排队和建筑碰撞。Tanjong Irau 和 Pulau Seletar 无符合条件的小车路段。分区内没有道路时列「无记录」，不以满分替代。

通路以源路段、方向、车道和转向历史建图。主干有向连通分量内至少一个可用方向的路段为「主网循环」。余下同一路段可从主网进入且能返回、只能进入、只能离开、与主网不连通、双向都缺可用车道分开列示。两方向能分别接通不代表中途可以任意掉头。物理走查通过的支路仍可能受门禁和交通限制。入口、端点、牌面和建筑保留分项计数及待核范围。

高速预告牌按实际牌面中心归区，AYE 15B 与 24 分别落在 Taman Jurong 和 Tuas North。确认牌可跨分区，每对只计一次。43 个规划区、132 个分区合计 216 对，均有预告和确认牌。逐处实景核实为零，位置参考与游戏内检查单独统计。

在本游戏目录复跑，输出到临时目录，再比对分区表。每种车各执行一次原口径、一次当前口径。合并时核对输入摘要，防止混入前后两次构建的记录。

```sh
dir=$(mktemp -d)
for car in e200 carrera jazz
do
  node audit-pavement.mjs "$dir/base-$car.json" "$car" --original
  node audit-pavement.mjs "$dir/pavement-$car.json" "$car"
done
node audit-areas.mjs "$dir"
cmp dist/validation/areas.json "$dir/areas.json"
node check-coverage.mjs
node check-areas.mjs
```
