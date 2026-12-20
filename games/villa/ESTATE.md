# Villa 1.29 庄园导览

## 从主宅出发

按 **Esc** 或点右上角的暂停键。此时画面停住，菜单里可以继续游玩、管理住宅、看地图、回到主宅、切换沉浸模式、查阅操作或打开设置。语言和主题收进设置，返回全集放在菜单底部。切到其他标签页再回来，驾驶和飞行都要由玩家自己恢复。**Tab** 可以单独释放鼠标。

- 住宅墙面用暖灰矿物灰泥，压低表面凹凸，顶面用浅麦色哑光涂层。木质收边区分墙顶交界，影院保留深色吸光顶。树木按橡树、杨树、云杉、枫树和柳树分别绘制枝叶，远景减少枝数，近景保留树皮和分枝。
- 向东进入车库。挑高到 7.55 米，汽车沿出库方向并排停放，留出中间步行口。木格栅和灯带参考 [Samuel Architects 的私人收藏车库](https://www.samuelarchitects.com/cases/private-car-collection/)。
- 继续向东沿庄园内路到达 [G700 停机坪](G700.md)。白色飞机仍停在近侧机位。更远处的机库入口朝西，收纳时沿带圆弧的牵引线驶入。采光、桁架和休息区参考 [NELSON 的 ACI Jet](https://nelsonworldwide.com/project/aci-jet/) 与 [RVK 的 Energy Hangar](https://rvkarchitecture.com/project/energy-hangar/)。
- 沿主宅前路向南，原南门处直接通行。西南方向分两条进场路去上海国际赛车场和纽北，两个场地各有自己的入口和护栏缺口，均无看台。向东南可到 18 洞球场。按 **M** 浏览南苑和当前场地。

## 门口的摩托车和车库里的五辆汽车

从主宅正门往宠物草坪走，白色[张雪机车 820RR](https://www.zxmoto.com/products/58.html)就停在第一块菜圃旁的铺装上。走到车侧按 **E** 骑上。模型按公路版的 818.8 cc 三缸发动机、1.42 米轴距、前后轮宽和双前碟比例绘制。骑行时仪表显示速度、模拟六挡和转速。转向时车身和视角一同倾斜，停车后可以用脚推车后退。

| 车位顺序 | 造型依据 |
| --- | --- |
| Model S Plaid | [Tesla Model S 驾驶舱](https://www.tesla.com/ownersmanual/models/en_us/GUID-91E5877F-3CD2-4B3B-B5DB4A6C0A05.html) |
| F-150 Platinum Plus | [Ford F-150 内饰](https://www.ford.com/trucks/f150/features/interior/) |
| Cayenne Turbo GT | [Porsche Cayenne Turbo GT](https://newsroom.porsche.com/en/press-kits/cayenne/cayenne-turbo-gt.html) |
| Roadster | [Tesla Roadster 展示车型](https://www.tesla.com/roadster) |
| 911 Turbo S 敞篷 | [Porsche 911 Turbo S Cabriolet](https://www.porsche.com/usa/models/911/911-turbo-models/911-turbo-s-cabriolet/) |

车身和驾驶舱是按公开资料绘制的游戏模型，玻璃有实际曲面、边缘和反射。各车的速度上限、转向响应和制动力按庄园与赛道的游玩需求设定，不能用来估算真实车辆的性能。

- 用 **A / D** 或左右方向键转向。低速保留大舵角，提速后随车速调整。两辆跑车比皮卡更快打轮、回正和反打。
- 前进时按 **S** 或 **↓** 制动。按住 **W** 时刹车优先，停稳后持续踩刹车不会突然倒车。松开油门和刹车，再按 **S** 后退。后退时按 **W** 同样先刹停。
- **空格** 或触屏的「急刹」可更快停车。触屏上左手继续推摇杆，右手也能刹停。普通制动和急刹都会点亮尾灯。
- **G** 可在五辆汽车里选导航路线，再按一次接管。摩托车手动骑行。车辆停稳后用 **E** 下车。

回归见[制动](tests/villaBraking.test.ts)、[车型和帧率](tests/villaHandling.test.ts)及[键盘和触屏实测](tests/villa-fleet-controls.local.ts)。

## 南苑比例与来源

赛道平面以米为单位，按[纽北全圈](https://nuerburgring.de/info/nuerburgring/records?locale=en) 20,832 米、[上赛全圈](https://www.formula1.com/en/latest/article/circuit-guide-everything-you-need-to-know-about-the-shanghai-international.1b0f0ghbsPMRsHJoHTt6eB.1b0f0ghbsPMRsHJoHTt6eB) 5,451 米分别校准。图纸只给平面轮廓。局部弯道半径、起伏、铺装、护栏和周边植被均有简化，不能用于推算真实圈速。球场采用两个各 36 杆的九洞环路，全场 6,492 米，含发球台、球道、沙坑、水障碍、果岭和旗杆。布局自行设计，参考 [USGA 比赛场地资料](https://www.usga.org/championships/2016/usga-men-s-state-team/articles/fact-sheet--12th-usga-men-s-state-team-championship.html)。当前支持参观球场，未接入挥杆计分。

两份路线数据使用 Wikimedia Commons 公有领域图纸。制作时按下列文件页的历史版本下载原始 SVG。

| 本地输入 | 作者和版本 | 路径 |
| --- | --- | --- |
| north.svg | [Will Pittenger 绘制，Tokikake 修订，2010-05-25](https://commons.wikimedia.org/wiki/File:N%C3%BCrburgring_-_Nordschleife.svg) | path3929 |
| shanghai.svg | [Rumbin，2013-03-28](https://commons.wikimedia.org/wiki/File:Circuit_Shanghai.svg) | path3524-7 |

在仓库根目录运行 `python3 games/villa/assets-sources/prepare_tracks.py <原图目录>`。脚本校验原图 SHA-256，采样填充轮廓的单侧曲线，去掉闭合横线，旋转后按 0.55 米容差简化。运行时由 [villaSouth.ts](src/villaSouth.ts) 统一修正简化和舍入引入的圈长差异。新增场地可在同一列表中给出线路、圈长、宽度、位置与连接道路。[道路测试](tests/villaSouth.test.ts) 检查闭合、通行、接缝、路面和护栏。

以上建筑和车辆链接仅作造型参考。游戏运行不访问这些网站。
