# 1.51 石灰岩立面和入户灯

## 原始材料与几何

[石材生成器](cut_limestone.py)按毫米生成一床 2,560 × 1,280 mm 的顺纹石灰岩。横向沉积层、断续的方解石、磨平的填孔、开口与孔边用同一块周期高度场。色图用 sRGB，第二张线性图的 RG 保存法线 XY，B 是表面粗糙度。4096 × 2048，0.625 mm 每像素。两张均为无损 WebP。源稿是本项目的程序和固定种子，不需要外部图片或在线服务。离线 Python 用 NumPy、SciPy 和 Pillow。生成后解码并比较全图字节。

[石饰面](../src/villaAshlar.ts)从两层主宅的实际结构块计算。转角共用斜切线，排砖从窗楣向下对齐，宽墙隔行错缝，板面距原外墙 26 mm。上下板留 4.2 mm 实缝，边缘分两次收进 2.6 mm，缝底内退 16 mm。原有墙体留作洞口与遮挡依据。与车库相贴的墙不给室外饰面，门口、卧室阳台及厨房侧门保留通行。原来坡脚的木地板外露处有实物石材盖边，青铜门槛延伸到盖边末端。此批处理主宅两层，屋顶平台的楼梯间另行处理。

[灯罩、支座与光斑](../src/villaEntryLantern.ts)在两侧实墙上，两支中心高 1.61 m，分别与 7 道原木格栅、右侧窗洞留出距离。每支 28 道棱，224 段玻璃筒，上下车削套圈、支架、侧杆和螺钉。灯罩和局部照墙色共用门廊原感应状态和色温，保留原灯位、触发区与 6 个灯槽。照墙项仅附着于靠近光源的南墙石面。此处的感应灯全开、关闭定帧仅用于光学对照，实际触发继续走原有灯路测试。

[贴图加载](../src/villaPlates.ts)按实例一次换齐相互依赖的通道。每张验证字节数、尺寸，失败保留原图，两组纹理分别在卸载时关闭和释放。地毯的经纬坐标、UV1 毛绒及织物边界条件也由专项测试复核。低规格路径保留同一套墙面截面、接缝和灯具，石材采用 256 × 128 即时色图与中性法线。

## 重建与检查

从工作树根目录执行。固定光图与测站输入必须先通过本地 Villa 构建清单校验。旧版预览目录不用于这套命令。构建记录的基准提交可能早于未提交的美术修改，核对入口 SHA-256，正式状态另看发布收据。

```sh
/root/.local/share/venvs/build123d/bin/python games/villa/assets-sources/cut_limestone.py --check
npm run build -- villa
node tests/with-browser-lock.mjs node games/villa/assets-sources/measure-sun.mjs --check
node games/villa/assets-sources/bake-floor-light.mjs --check
node tests/with-browser-lock.mjs /init '/mnt/d/Program Files/nodejs/node.exe' node.exe games/villa/assets-sources/capture-atelier.mjs rays151 window day 1920x1080 0 --radiance
node games/villa/assets-sources/pack-radiance.mjs rays151 --check
```

修改外形后先以 --study 复核新日照，确认投影对象、遮罩和来源后再运行 `VILLA_AUDIT_REVISION=$(git rev-parse HEAD) node tests/with-browser-lock.mjs node games/villa/assets-sources/measure-sun.mjs --write`。重新构建后再测反射，打包时用 --write，最后重建、复查、拍照。两次回读均须核实打包文件和来源摘要。

[固定日照](measure-sun.mjs)使用已有 SwiftShader 光栅，1024 × 2048。此次测得 204 个固定投影对象。登记环林 768 × 512 叶片图集及 0.29 裁切阈值。南区已开通，离线检查要求旧门楼场景根不存在。对照旧图，x 在 [8,20)、z 在 [157,163) 的南向连接道路共 4,608 个光线格点，超过 1.25 m 的遮挡由 1,317 个降至 19 个。室内两层地面图逐字节复查通过。

## 实机记录

- 1.50.0 与 1.51.0 用同一台 RTX 5070、Windows Chrome D3D11、固定时刻和随机种子。最终本机构建入口 SHA-256 为 `ff3c156b0d411c139bb814bfca59ddc7dafa285c69844020efac9b35b181f642`。重建 96 个反射测站并回读四张图。默认单测 2,424 通过、1 个按环境跳过，另开 WebGL 专项 8 项通过。
- [实机脚本](capture-atelier.mjs)的 all 165 张，6 张室内 UHD，salon 56 张，光照 64 张，portico 72 张，6 张室外 UHD，downpour 48 张，合计 417 组。另取七处门廊的 day、night、arrival-lit 共 21 张。分别用 [audit-atelier](audit-atelier.mjs)比较同组新旧照片与 42 段 121 帧横移，复核 PNG 摘要、画布、视点和灯光。自动提示都来自 stone-beds，日间全图亮度 162.50 → 136.00，白色和黑色截断均为 0。逐张确认石色、灯架、板缝及窗边，无黑块。
- 按 1920 × 1080 原图左上角起算，石面 stone-beds-day 区域 x [760,1480)、y [151,401) 的亮度标准差 1.00 → 8.49。首轮试灯后降低直出光并恢复棱纹，stone-light-arrival-lit 的发光面 x [1010,1055)、y [370,737) 横向平均极差从试制版 1.12 到 38.06。灯旁石面 x [1107,1179)、y [365,739) 夜间均值 85.63，开灯 147.93。此处用 0–255 显示亮度。
- 1080p 的全屋、门廊、雨中三组帧间隔 P50/P95/P99 分别是 16/18/22、16/19/21、16/18/20 ms。门廊 P95 比上版多 1 ms，全屋与雨中各少 1 ms。未达到全程 16.7 ms。门廊静帧调用中位数 464 → 466。上赛四处树影亮度差 38.46–55.87，橡木窗口 1080p 与 4K 的孤立暗点均为 0。画布竖转、转回及 WebGL 上下文恢复后起始均值均为 130.347。未测实体手机。
