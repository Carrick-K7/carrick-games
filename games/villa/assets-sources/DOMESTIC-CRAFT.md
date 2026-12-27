# 主宅织物与餐厨

1.43 使用 Villa 已有的几何、染色和交互系统。纹样、釉面分色、拉丝纹和器物轮廓均为项目内编写的程序造型。没有新增第三方文件、商标图像、网页依赖、联网请求或存档字段。

## 起居室

- `villaUpholsteryFinish.ts` 在现有染色图集内为提花腰枕和斜纹盖毯分配局部纹样。使用原有的微观织物坐标，独立设置布片两侧的窄边。原有床品沿用各自的裁片。
- `villaFurnitureTextiles.ts` 与 `villaUpholsterySeats.ts` 分开计算墨绿腰枕、陶红靠枕、盖毯、座垫和滚边。接触回归逐三角形、双向检查边线和重叠，再验证向下和向后的距离。保留原有落座位置、碰撞与离座通道。
- `villaCurtains.ts` 沿窗洞挤出带槽的轨道，重排褶线与暗边。使用原本的开合进度、采光、存档和房间范围。
- `villaCabinetmaker.ts` 与 `villaLibrary.ts` 省去木框连接面、五金背面和书脊内部被遮蔽的部分。检查时应同时看打开的门与侧视书架。

## 餐厨

- `villaPantryFinish.ts` 使用原来的釉色图集，在旋转轮廓上按圈写入线性顶点色。器具在排入材质图集前取轮廓索引。食材的局部颜色在合批前完成。
- `villaInteriorKitchen.ts` 建出珐琅锅身、双侧镂空锅耳和分层锅盖。旋钮沿用原有中心、刻线与台阶，待机计时窗显示横线。锅具与烤箱仍为陈设。
- `villaPantryTable.ts`、`villaPantryPrep.ts` 完成盘沿、餐巾扣、杯口与杯底、果皮和纸封。玻璃杯和原有炉门共用透明材质。观察时分别看折叠边、杯底空腔与果实落点。
- `villaFaucet.ts` 和 `villaPantryJoinery.ts` 为龙头、接头、扳柄与槽壁分配明暗。出水路径、把手转轴与落点不变。
- `villaWardrobe.ts`、`villaPantryCold.ts` 共用一张 128 × 256 的程序拉丝纹。每扇门的端座、套箍、握杆、温度牌、瓶架随铰链一起移动。标记表示固定设置。冷藏瓶的封签弯曲贴合瓶壁，避开原有色带。复测全开、半开和关闭时的手指净空、搁板支承与通行。

检查入口为 `villaRoomTextiles.test.ts`、`villaSewnInteriors.test.ts`、`villaFurnitureAtelier.test.ts`、`villaPantryWorkshop.test.ts`、`villaWardrobe.test.ts` 和 `villaFaucet.test.ts`。厨房的连续步行与开关回归在 `villa-garden.local.ts`。座位、阅读和开合帘回归在 `villa-driving-life.local.ts`、`villa-v110-life.local.ts` 和 `villa-homecoming.local.ts`。
