# 2.9.0 分区道路走查

固定到 2026 年 12 月 21 日新加坡时间中午，按汽车通行规则评估。采用[道路资料和通行限制](roads-sources.md)与 [URA MP2019 分区](https://data.gov.sg/datasets/d_8594ae9ff96d0c708bc2af633048edfb/view)。[分区表](../dist/validation/areas.json)保留 55 个规划区、332 个分区以及所有落在无海域多边形以外的记录。分割边界时按线段相交长度分摊，一条双向道路只计一次长度。

| 项目 | 12 月 19 日原清单 | 含目的地通道的当前清单 |
| --- | ---: | ---: |
| 道路记录 | 76,099 | 145,266 |
| 物理直段 | 220,021 | 449,291 |
| 直段行驶方向 | 271,828 | 649,172 |
| 中心线公里 | 4,613.719 | 8,118.385 |
| 没有合适小车路段的分区 | 7 | 2 |

原清单内五处桥面分段边界合并，逐区总长未变。当前清单计入 783.511 公里仅限以当地为目的地的道路。三个车型各自从路段起点按允许方向通过，测量实际位移、高程、闸口排队和建筑碰撞。Tanjong Irau 和 Pulau Seletar 无符合条件的小车路段。分区内没有道路时列「无记录」，不以满分替代。

通路以源路段、方向、车道和转向历史建图。主干有向连通分量内至少一个可用方向的路段为「主网循环」。余下同一路段可从主网进入且能返回、只能进入、只能离开、与主网不连通、双向都缺可用车道分开列示。两方向能分别接通不代表中途可以任意掉头。物理走查通过的支路仍可能受门禁和交通限制。入口、端点、牌面和建筑保留分项计数及待核范围。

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
