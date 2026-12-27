# 南大 27111 双面线路牌试验

## 取舍

采用[共享站牌](../../dist/sg-kerb-art.js)的杆顶修正。原杆半径 66 毫米，牌面位于中心两侧 55 毫米，原杆顶高 1.780 米，压入从 1.725 米开始的印刷面。杆底仍在 0.140 米，杆顶收至外壳下沿 1.706 米。原壳、站码、朝向、双面贴图、站台和碰撞不变。候车点可完整读到 27111 的 BIOLOGICAL 和 22521 的 PIONEER。

2026 年 12 月 27 日站序共 38 处使用这套双面线路牌。按道路分块的站点记录核查了 76 面及上车、下车和等候点。同一站内的后墙线路牌和 [sgStop](../../dist/sg-world.js) 的另一套模型保持原状。

[build123d 试样](make.py)仅用于 QA。按模拟外壳尺寸原创建模，使用 build123d 0.15.0（Apache-2.0），不引入外部模型、图像或网页依赖。站点及地图依据见[增站记录](../ntu-biology.md)。坐标与站棚局部轴一致，毫米转米，X 沿车行方向，Y 向上，Z 朝车道。两边框均有实际厚度，转角半径 40 毫米，倒角 7 毫米，中间密封层和下方套筒收在原包围内。原文字直接复用。

## 观察

WASM 离线渲染，1280 × 720，原焦距。每组使用相同站序、相机、光照和楼体。步行视线转向站牌，驾驶位取 179 路停靠前 10 米。候车距离能看清杆顶遮字的修复。外壳的圆角、接缝和套筒在近处斜看时较明显，在正常进站视距下收益有限。保留原方盒可把单个构件的实体三角面从 808 个控制在 30 个。没有测量两者在浏览器中的帧率差。

| 视角 | 水平距离 | 原版与杆顶修正差异像素，昼 / 夜 | 修正与 CAD 试样差异像素，昼 / 夜 |
| --- | ---: | ---: | ---: |
| 27111 候车 | 3.44 米 | 158 / 163 | 3,128 / 3,124 |
| 27111 下车后步行 | 5.79 米 | 60 / 60 | 1,150 / 1,140 |
| 27111 进站驾驶位 | 11.73 米 | 10 / 10 | 302 / 293 |
| 22521 候车 | 3.44 米 | 176 / 177 | 0 / 0 |

任一 RGB 通道差值大于 12 即计入差异像素。数量仅说明变化面积。另存 2.08 米斜看和 1.56 米背面视角，检查外壳与双面文字。22521 用于对照，CAD 只注入 27111。

## 复核

从 games/reality 运行。[常规校验](../../check-sg-signposts.mjs)由游戏单测自动发现，只用已有 Node 依赖。另可运行 `node check-campus.mjs --biology`、`node check-pioneer.mjs`、`node check-kerbs.mjs` 和 `node check-grade-stops.mjs` 检查通道、行车和停靠。

以下为可选的 CAD 复验。选择空输出目录，保留已有样本。仅通过 Node 导入钩子在进程内还原旧杆或试装 CAD，运行版不加载这些脚本。

```sh
work=$(mktemp -d)
python=/root/.local/share/venvs/build123d/bin/python
"$python" qa/sign-pilot/make.py "$work/model.json"
node check-sg-signposts.mjs
SIGN_PILOT="$work/model.json" node --import ./qa/sign-pilot/trial.mjs check-sg-signposts.mjs
SIGN_PILOT="$work/model.json" node --import ./qa/sign-pilot/trial.mjs check-campus.mjs --biology
SIGN_PILOT=legacy node --import ./qa/sign-pilot/trial.mjs qa/sign-pilot/sample.mjs "$work/legacy"
node qa/sign-pilot/sample.mjs "$work/fixed"
SIGN_PILOT="$work/model.json" node --import ./qa/sign-pilot/trial.mjs qa/sign-pilot/sample.mjs "$work/cad"
node qa/sign-pilot/compare.mjs "$work"
```
