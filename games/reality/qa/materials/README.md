# 新加坡路面试样

本游戏原创节点图 [asphalt.ptex](asphalt.ptex) 用两种粒度的骨料、平铺的明暗变化和左右两条磨耗带合成颜色。使用 Material Maker 1.8（MIT）离线制作。未引入第三方材质、图像或网页库。Windows 在安装目录启动，输入和输出目录传 Windows 绝对路径。输出目录应独立于游戏资源。

```powershell
.\material_maker.exe --export-material -t Blender --size 512 -o $output $inputPtex
```

核对 `asphalt_albedo.png` 是否真实导出。RTX 5070 两次导出的原文件 SHA-256 都是 `a543ec22175e3da32a4bcc13534c07fc3868f4ca9b9e0f05e70dcd7fd7f23de8`。本机退出时有 Godot 资源释放警告。其他驱动的程序化噪声可能有差别。

在 games/reality 下复查。只使用颜色通道，横向成对取均值，4 位亮度码解包至已有 256 × 512 画布。保留原有六级 mip、约一条车道宽乘八米的采样尺度、标线图层和雨天合成。隧道沿用旧纹理。驾驶、相机、光照、道路网格和碰撞都不读取亮度码。

```sh
work=$(mktemp -d)
node qa/materials/pack-asphalt.mjs "$bake/asphalt_albedo.png" "$work/sg-asphalt.js"
cmp "$work/sg-asphalt.js" dist/sg-asphalt.js
node check-road-tapers.mjs
SERVICE_DAY=2026-12-27 WIDTH=1280 node render-sg.mjs "$work/frames" --asphalt
```

## 固定机位

使用 WASM 渲染器、无界面、无本车模型的前向视角，眼高为车辆所在高度加 1.97 米。179 路 900 米和 27111 站的起点取自 25 站回放。滨海湾取 97 路方向 1 的 03539 站后 35 米。各存白天、夜间、大雨三张图，另以 8 米/秒、每秒 24 帧各行驶 3 秒。只需静帧时可附加 `--stills`。两版的 capture.json 应按逐帧的 camera、at、road 和 t 对照。每次另选空目录，保留原始回放。

2026 年 12 月 27 日两次独立模型盲评，均按整图查看六组随机排序的配对静帧。白天 5 票倾向试样、1 票倾向原版。夜间 2 票倾向试样。雨天 4 票难分。站前部分纵向灰斑、雨天成排反光和横向接缝仍可辨。该评估不代表玩家调研。

三个点的相机与路段逐帧一致。取 1280 × 720 画面中左上角为 (538,542)、宽 144 高 96 的区域，用 FFmpeg 的 signalstats.YDIF 统计相邻帧亮度绝对差的均值。第一帧无前帧，不参与平均。数值同时受路面、阴影、标线与运动影响，只作为目视检查的补充。

| 点位 | 原版 | 试样 |
| --- | ---: | ---: |
| 裕廊西 63 街 | 9.55 | 7.69 |
| 南大 27111 站 | 8.17 | 6.92 |
| 滨海湾 Central Boulevard | 10.63 | 9.15 |
