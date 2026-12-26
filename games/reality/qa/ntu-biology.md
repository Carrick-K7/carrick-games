# 南大 Nanyang Drive 增停 27111

[SMRT 于 2026 年 12 月 7 日公告](https://www.smrt.com.sg/news-publications/newsroom/service-announcements/bus-services-179%2C-179a-and-179b-to-serve-additional-bus-stop/)，从 12 月 27 日起，179、179A 和 179B 在南洋理工大学生物科学学院门前增加停靠，线路走向和运营安排不变。[站点说明](https://landtransportguru.net/event/add-bs-27111/)显示此处已有校园巴士站。

- 12 月 26 日在 [179](https://www.lta.gov.sg/map/busService/bus_route_xml/179.xml)、[179A](https://www.lta.gov.sg/map/busService/bus_route_xml/179A.xml) 和 [179B](https://www.lta.gov.sg/map/busService/bus_route_xml/179B.xml) 核对增站前顺序，分别为 24、12、11 站。保留 26,960 次全网站序位置的 12 月 26 日原始快照以及此前的昼夜回放。新序列在 27221 和 27231 之间加入 27111，分别为 25、13、12 站，共 26,963 次。站间时间按模拟里程插值，未改动已有发车时间，未将推算列为实测。179B 从 27231 始发的区间车仍从原站开门。
- 站牌 [2011798248](https://www.openstreetmap.org/node/2011798248)、[雨棚 1523908687](https://www.openstreetmap.org/way/1523908687)、[港湾 1568133416](https://www.openstreetmap.org/way/1568133416) 及 [上方教学楼 533743289](https://www.openstreetmap.org/way/533743289) 取自 12 月 16 日的 © OpenStreetMap contributors，ODbL 1.0。车道转弯曲线、站牌造型和候车平台为模拟。初版过早转入，三条线的车身均与教学楼一角相交。调整至港湾入口才左转，保留教学楼轮廓。
- 保留有日期的旧班次，包括运营日跨午夜的末班车。自由驾驶按当前站码、上次里程与限定站间的投影恢复，手动车维持位置和朝向。在进站曲线之前读档，下一站为 27111。已过站的存档无需折返。文礼起终点同为 22009，复测分别恢复至首末站。
- 复跑 224 次迁移和保存重读，包括三线旧站位、跨午夜的运营日语义、行驶中和新站存档。用不同时区的浏览器实测 12 月 26 日、27 日新加坡本地时刻，站序分别为 24 与 25 站。在 27111 下车刷新后仍可上车。

在游戏目录运行。每项的第一个参数可以指定独立本地报告路径。省略 `--biology` 的原回放维持旧站序，新增的模式另存结果。

```sh
node check-sg-biology.mjs
node check-campus.mjs --biology
node check-loop.mjs --biology
node check-179.mjs --biology
node check-179.mjs --biology --extended
node check-boon.mjs '' --biology
```
