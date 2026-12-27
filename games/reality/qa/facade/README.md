# 南大校区 27111 对侧立面

2026 年 12 月 27 日，2.9.1 试点。以 [NTU 医学院校址](https://www.ntu.edu.sg/medicine/about-us/contact-us) 的 59 Nanyang Drive、[工程顾问资料](https://www.ecas.com.sg/featured_item/experimental-medicine-building-ntu/) 的七层建筑和[校方展示](https://blogs.ntu.edu.sg/whylkcmedicine/)的玻璃立面为依据。参考图仅用于辨认材质与整体外观。游戏内采用原创材质，未下载或打包实拍纹理。底图 © OpenStreetMap contributors，ODbL，见 [DATA.md](../../DATA.md)。

沿用 40429 号建筑的本地轮廓、高度 25.9 米、既有入口和招牌。用 [校验脚本](../../check-ntu-facade.mjs) 复核 18 个角点、屋顶、首层内外碰撞和同侧车道。仅在第 14→15 和 15→16 两段边上用独立材质（从 0 计）。两段各一张完整高度的日图及夜图，几何、顶点和 UV 方向不变。亮灯区域、铝框、反射、11 与 18 个开间为模拟。没有添加出入口、楼层或跨街连廊。单栋试点不代表 M057、M059–061、M067、M068 全部完成。

## 复建

[glass.ptex](glass.ptex) 是 Material Maker 1.8 原创节点图。三组固定种子噪声模拟天空、树冠和叶簇的明暗，作为离线亮度场使用。运行时不会追踪实际树木位置。Windows 以 Material Maker 安装目录为工作目录，先把文件复制为独立输出目录之外的短路径 `glass.ptex`。运行以下命令，两个变量均传绝对 Windows 路径。

```powershell
.\material_maker.exe --export-material -t Blender --size 512 -o $output $inputPtex
```

本机首次长路径导出未产生文件，改用短路径后 RTX 5070 两次导出的 PNG 相同，SHA-256 均为 `2dc5d8fdb75a7aa1e53adf71ee21c7508e7d8cccff051f2bae56543c66f479b7`。程序退出时有 Godot 资源释放提示。使用 [pack.mjs](pack.mjs) 把 4 × 4 邻域降采样为 4 位亮度，8,192 字节。两组贴图为 256 × 256 与 512 × 256，均使用既有 mip 和昼夜切换。未新增浏览器依赖。

```sh
work=$(mktemp -d)
node qa/facade/pack.mjs "$output/glass_albedo.png" "$work/sg-ntu-glass.js"
cmp "$work/sg-ntu-glass.js" dist/sg-ntu-glass.js
node check-ntu-facade.mjs
SERVICE_DAY=2026-12-27 WIDTH=1280 node render-sg.mjs "$work/views" --asphalt --stills
```

用 2.9.0 的 179-s13 机位在 1280 × 720 重拍。仅换立面时，白天、夜间和雨天画面的首个变化列均为 x=785，变化区域最低 y=377。179-m900 和滨海湾各三张图与原图逐字节一致。合入站杆修正后应另核对左侧线路牌下缘。浏览器 WebGL（SwiftShader）和 WASM 另验 179 驾驶位、路侧日夜及 A22 靠站。
