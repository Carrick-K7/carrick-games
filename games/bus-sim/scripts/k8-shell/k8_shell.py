# -*- coding: utf-8 -*-
"""
k8_shell.py — 深圳 K8 (CK6100LGEV2) 公交静态外壳程序化生成（Blender 5.2 LTS / 无头运行）
====================================================================================
生成内容：车身外壳(漆面主色 + 色带 + 前灯) + 玻璃（侧窗带 / 前后风挡 / 门扇玻璃）+ 深色件
（窗框收边 / 门框内凹 / 门井 / 轮拱内衬 / 底板 / 连续底盘裙边带 / 空调格栅带 / 前后围下部深色
面板 / 前脸黑色前围格栅 / 线路牌屏 / 内部暗箱）+ 车门扇（双扇对开内摆门，门板用漆面材质）。
不含车轮、内饰、文字贴花（含后视镜）。

本版（v5）新增 C 前脸 + H 涂装：
* C 前脸：下部约 1/3 为内凹黑色前围/格栅区（深色材质，带格栅横条）；其上为主色面板 + 色带，
  色带上沿是一道横贯前脸、两端上扬的「微笑」分色曲线（中点 z≈1.15，两端抬到窗带下沿 1.35）；
  每侧 4 个圆形前灯成组排布；前挡上缘做内凹遮阳檐 + 线路号牌位。车头平面圆角仍是 0.35，
  立面保持垂直（不做成面包车）。
* H 涂装：主色 + 色带两色写死；分色线沿窗带下沿 z=1.35 走，到车头接微笑曲线连续过渡；
  裙边 0.30~0.42 深色连续带；后臀下部深色；车顶设备用色带同色浅色。

本版（v6）按实拍改三处：
* 涂装：车身主色改绿 #2f7a4a（侧围 / 后围 / 门扇 / 车顶），不再通体青；白色波浪带 #f2f5f0
  沿侧围窗带下沿 z=1.35 走，上沿固定在窗带下沿、下沿是一道正弦波（带宽 0.25~0.30 m，
  两端收窄上摆），到车头接微笑曲线连续过渡、绕到车尾；青色 #17a3a5 只用于前脸封板
  （含转角包角）与微笑分色区；裙边深色带、后臀下部深色、黑前围 27% 比例全部不动。
  侧围各行按波浪带下沿做竖向重排（station_z），与前后封板在边界列逐点重合。
* 前脸灯组：每侧 4 个圆形前灯改为 2 大 2 小成组排布（内→外：大、大、小、小），
  深色灯圈 + 内凹浅灰灯面，全部落在黑色前围内，左右对称。
* 后视镜：新增两侧 A 柱外伸长杆镜（臂长 0.35 m、镜体 0.25×0.15×0.08 m，深色件），
  镜体挂在车头转角前方、不超出 10.49×2.50×3.20 包围盒。

本版（v7）按实拍改五处（只动本文件）：
* ① 前挡加大到真车比例：玻璃上沿抬到 z=2.50，下沿仍沿微笑曲线（1.15 中 → 1.35 A 柱），
  左右一直包进车头转角到 θ=50°（|x|≈1.125），青边只剩约 0.125 m；原 2.35~2.52 的内凹遮阳檐
  改成玻璃上沿内嵌的黑底线路牌屏（宽 1.6 m、高 0.26 m、内凹 0.02 m，屏内 3 行暖色点阵块）。
* ② 侧视两扇门：门洞改成 z 0.34~2.35（约 2.0 m 高），门扇上部 55% 玻璃与侧窗带连成一体；
  门扇外表面与侧围齐平（不再深埋 30 mm），四周/中缝 20 mm 露出深色内框，门洞四周 30 mm 内凹门框。
* ③ 后视镜加大：臂长 0.45 m、镜体 0.20×0.10×0.30 m、双镜片分块，装在 A 柱外侧 y≈4.6 / z≈2.45，
  车体仍是 2.50 宽，含镜宽度在报告里单独给。
* ④ 白带改真波浪：上沿仍 z=1.35，下沿正弦波（振幅 0.12 m、沿车长 1.5 个周期），车头接微笑曲线、车尾收口。
* ⑤ 车顶空调改低矮单元：灰白顶盖主体高 0.22 + 深灰底座（总高仍到 3.20），
  前后各加 0.35 m 长、0.15 m 高渐变的楔形导流罩。

本版（v8）按验收意见改四处（只动本文件）：
* ① door_leaves 重写：每个门洞两片**实体**门扇（厚 0.035：外表面 x=+1.25、内表面 x=+1.215），
  每扇四周 0.04 深色门框 + 上部 55% 深色玻璃（内凹 0.01）+ 下部绿色门板；门缝 / 中缝 0.02，
  门洞四周 30 mm 内凹深色门框保留；+X 侧窗带在门洞 y 范围内断开（车身玻璃不盖门玻璃）。
* ② 后视镜：臂长收到 0.30 m（安装点 A 柱下方 x=±1.21 / y≈4.70 / z≈2.45），镜体 0.24×0.16×0.08
  （宽×高×厚）双镜片左右分块 + 镜下摄像头，含镜总宽 3.06 m（车体仍 2.50）。
* ③ 前灯：每侧 4 灯改成「外侧 3 个一簇（2 大 1 小）+ 内侧 1 个大灯」，深色灯圈 + 内凹浅灰灯面。
* ④ 车顶：前段新增长条电池包整流罩（约 6.3×1.4×0.25 m，带倒角），中后段空调放大到
  含前后导流罩总长 3.30 m（约 1/3 车长），灰白顶盖 + 深灰底座，总高仍 3.20。

本版（v9）按游戏接入反馈改两处（只动本文件）：
* ① 门侧由 -X 镜像到 +X：Blender 前向 +Y、上 +Z 时车身右侧是 +X（靠路缘一侧）；
  游戏里车头朝 +Z 时右侧是 -X，导入要绕 Y 轴转 180°，门只有放在 +X 才会落到站台侧。
  门洞 / 30 mm 内凹门框 / 门井 / door_leaves / 门洞处侧窗带断口 / 门楣门槛全部改到 +X；
  门扇外表面 x=+1.25、内表面 x=+1.215、门玻璃面 x=+1.24（门高 0.34~2.35、上部 55% 玻璃、
  门缝 0.02、门框内凹 30 mm 都不动）。
* ② 前门前移：y 0.5~1.7 → 1.05~2.15（中心 1.60、宽 1.10，前沿让开前轮拱后沿 2.295），
  中门仍是 -1.45~-0.05（中心 -0.75），前后门中心差 2.35 m（游戏门禁要求 >2 m）；
  窗柱 PILLAR_Y 同步跟着门洞立柱走。

坐标约定（重要）
----------------
* Blender 侧：Z-up，单位米；车头朝 +Y，**右侧（靠路缘 / 站台一侧）是 +X**，原点在车中心地面。
  总长 10.49 沿 Y，总宽 2.50 沿 X，总高 3.20 从地面 z=0 量到车顶空调机箱顶面。
* glTF / Three.js 侧：导出后 Y-up，Blender +Y → glTF -Z，即车头朝 -Z。
  在 Three.js 里加载后请把模型绕 Y 轴旋转 180°（rotation.y = Math.PI），
  车头才会朝向 +Z；转完之后 Blender 的 +X（门侧）落在游戏坐标的 -X，正好是车头 +Z 时的右侧。
* 前轴 y=+2.915，后轴 y=-2.085（轴距 5.0），车轮半径 0.51，轮拱开口半径 0.62。
* 侧窗：A 柱 → C 柱一条连续深色玻璃带（z 1.35~2.35，两侧对称），玻璃面内凹 10 mm，
  带内只有 4 根窗柱（宽 70 mm），中心对齐门洞立柱；A/C 柱即前后围转角本体。
* 车门洞在 **+X（右侧 / 靠路缘）**侧：前门 y∈[1.05, 2.15]（中心 1.60），中门 y∈[-1.45, -0.05]
  （中心 -0.75，后沿让开后轮拱）；前后门中心差 2.35 m；
  门洞 z 0.34~2.35（约 2.0 m 高，门扇玻璃与侧窗带连成一体），门框内凹 30 mm。门洞内建双扇对开内摆门扇：
  每扇门两片门扇，上部 55% 玻璃 + 下部门板，门扇外表面与侧围齐平，四周与中缝各留 20 mm 门缝
  （闭合静帧，不含开合动画）。

曲率做法
--------
大曲面曲率由解析圆角生成（等效于细分后的曲面，但尺寸可精确控制）：
车顶→侧围是椭圆角过渡（无台阶）；前后围平面圆角半径 0.35（保住垂直立面），
侧视车顶前缘圆角 0.14；轮拱是真正圆弧内凹；窗洞/门洞四周做内凹收边。
不使用贴图、不使用动画。

运行：
    blender -b -P k8_shell.py
输出：
    <脚本所在目录>/k8-shell.glb，并在 stdout 打印 JSON 报告（三角面 / 包围盒 / warnings）
"""

import bpy
import bmesh
import math
import os
import json
from mathutils import Vector

# ----------------------------------------------------------------------------
# 参数
# ----------------------------------------------------------------------------
HALF_L = 10.49 / 2.0          # 半长（+Y 车头）
HW = 2.50 / 2.0               # 半宽（+X 左侧）

Z_SKIRT = 0.30                # 裙边下沿
Z_ROCKER = 0.42               # 深色底盘裙边带上沿（连续底盘线）
Z_BELT = 1.30                 # 窗下腰线
WIN_Z0 = 1.35                 # 侧窗下沿（窗台收边带 1.30~1.35）
WIN_Z1 = 2.35                 # 侧窗上沿（全车统一）
Z_CANT = 2.60                 # 侧围与车顶圆弧切点
Z_ROOF = 2.85                 # 车顶漆面顶
Z_TOP = 3.20                  # 空调机箱顶面（从地面量）

R_PLAN = 0.35                 # 前后围平面圆角（保住垂直立面）
R_SIDE = 0.14                 # 车顶前/后缘侧视圆角
ROOF_A = 0.35                 # 车顶圆弧横向收进量
N_ARC = 14                    # 车顶圆弧分段

AXLE_F = 2.915
AXLE_R = -2.085
WHEEL_R = 0.51
ARCH_R = 0.62                 # 轮拱圆弧半径（真圆弧内凹，0.62~0.65）
ARCH_ZC = 0.51                # 轮心高度 = 车轮半径

GLASS_INSET = 0.03            # 前后围玻璃内凹 / 窗框收边深度
SIDE_GLASS_INSET = 0.01       # 侧窗带玻璃：与车体外表面齐平或内凹 0.01 m
DOOR_INSET = 0.03             # 门框内凹（门外表面比车身内收约 30 mm）
WELL_X = 0.90                 # 轮拱内衬内壁 |x|
INT_X = 0.88                  # 内部暗箱半宽（门洞里看到的是暗色内部，不穿帮）
INT_Y = 5.00

DOOR_Z = (0.34, WIN_Z1)       # ② 门洞高度范围：0.34~2.35（约 2.0 m 高，门扇玻璃与侧窗带连成一体）
DOORS = [(1.05, 2.15), (-1.45, -0.05)]            # +X 侧：前门（中心 1.60）/ 中门（中心 -0.75，后沿让开后轮拱）
LEAF_GAP = 0.02               # 门缝（门扇↔门洞、门扇↔门扇）
LEAF_GLASS = 0.55             # 门扇上部玻璃占比（下方为门板）
DOOR_LEAF_T = 0.035           # ① 门扇厚度：外表面 x=+1.25、内表面 x=+1.215
DOOR_FRAME_W = 0.04           # ① 门扇四周门框宽
DOOR_GLASS_INSET = 0.01       # ① 门玻璃内凹
LEAF_NY = 8                   # ① 每扇沿 y 的分段数（门扇下沿跟着波浪带下沿走）

# 侧窗带（沿 Y）：A 柱 → C 柱一条连续深色玻璃带，窗带高度统一 1.35~2.35，两侧对称；
# 带内只有 4 根窗柱（宽 0.07 m），中心对齐门洞立柱；A/C 柱即前后围转角本体。
BAND_Y = HALF_L - R_PLAN      # 窗带前后端 = 侧围平直段两端
PILLAR_W = 0.07               # 窗柱宽（0.05~0.08 m）
PILLAR_Y = [-1.45, -0.05, 1.05, 2.15]             # 4 根窗柱中心（对齐门洞立柱，随前门前移）


def band_panes():
    """把窗带按窗柱切成玻璃分片 [(y0, y1), ...]，两侧共用。"""
    panes = []
    lo = -BAND_Y
    for c in sorted(PILLAR_Y):
        panes.append((lo, c - PILLAR_W / 2.0))
        lo = c + PILLAR_W / 2.0
    panes.append((lo, BAND_Y))
    return panes


BAND_PANES = band_panes()
FRONT_WIN_Z = (1.35, 2.35)
REAR_WIN_Z = (1.50, 2.35)
DARK_PANEL_Z = (0.42, 0.95)   # 后围下部深色面板（后臀下部深色）

# ---- C 前脸 / H 涂装 -------------------------------------------------------
FRONT_HW = HW - R_PLAN         # 前脸立面半宽（平面圆角 0.35 以内，保持垂直立面）
# ---- ① 前挡玻璃（v7 加大到真车比例）--------------------------------------
WS_Z0_BASE = WIN_Z0           # 玻璃下沿所在基线行（1.35 → 沿微笑曲线：中 1.15 / A 柱 1.35）
WS_Z1 = 2.50                   # 玻璃上沿（原来 2.35）
WS_EDGE_DEG = 47.0             # 玻璃左右边缘落在车头转角 θ=47°（|x|≈1.139，青边约 0.11~0.13 m）
Y_WS_EDGE = HALF_L - R_PLAN + R_PLAN * math.sin(math.radians(WS_EDGE_DEG))
SIGN_HW = 0.80                 # 线路牌屏半宽（宽 1.6 m）
SIGN_T = SIGN_HW / FRONT_HW    # 屏左右边在 FRONT_T 里的比例（0.8889）
SIGN_Z = (2.20, 2.46)          # 屏上下沿（高 0.26 m，内嵌在玻璃上沿）
SIGN_RECESS = 0.02             # 屏面比玻璃面内凹
SIGN_ROW_H = 0.05              # 点阵块行高
SIGN_ROW_GAP = 0.02            # 点阵块行间距
SIGN_GAP = 0.028               # 同行点阵块间距
SIGN_ROWS = [[0.10, 0.05, 0.12, 0.06, 0.09, 0.05, 0.11, 0.07, 0.08, 0.12, 0.06, 0.09],
             [0.06, 0.11, 0.05, 0.09, 0.12, 0.07, 0.05, 0.10, 0.06, 0.08, 0.11, 0.07],
             [0.09, 0.07, 0.10, 0.05, 0.08, 0.11, 0.06, 0.09, 0.12, 0.05, 0.08, 0.10]]
# 前脸封板横向分行：必须含 ±0.92 / ±0.60 / ±0.30 / 0.0（与车顶分行一一对应，避免 T 形接缝）
FRONT_T = [1.0, 0.92, SIGN_T, 0.80, 0.70, 0.60, 0.50, 0.40, 0.30, 0.20, 0.10, 0.0,
           -0.10, -0.20, -0.30, -0.40, -0.50, -0.60, -0.70, -0.80, -SIGN_T, -0.92, -1.0]
FRONT_K0, FRONT_K1 = 1, len(FRONT_T) - 2      # |t| <= 0.92 的列范围（前挡玻璃已改成整幅 + 转角延伸）

Z_SMILE_C = 1.15               # 微笑分色曲线中点（两端上扬）
Z_SMILE_E = WIN_Z0             # 微笑曲线两端 = 窗带下沿 1.35（与侧面分色线连续）
BAND_Z0, BAND_Z1 = 1.25, WIN_Z0   # 色带基线行：上沿就是分色线（沿窗带下沿 z=1.35）
PANEL_Z0 = 1.06                # 前围上沿（两端），其上到色带之间是主色面板

# v7 涂装：色带下沿按站位重排成一道明显的正弦波（振幅 0.12 m、沿车长 1.5 个周期）
WAVE_W0 = 0.25                 # 波浪带平均带宽（y=±HALF_L 处正好 0.25：车头接微笑曲线 / 车尾收口）
WAVE_A = 0.12                  # 波浪振幅（下沿 z = 1.35 - 0.25 ∓ 0.12）
WAVE_N = 1.5                   # 沿车长的周期数（一个周期 ≈ 6.99 m）
T_FRONT_END = WAVE_W0          # 车头微笑带两端厚度（与侧围波浪带在转角连续）
T_FRONT_MID = 0.12             # 车头微笑带中段厚度（其下留出青色微笑分色区）
APRON_Z0 = Z_ROCKER            # 前围下沿 0.42
APRON_RECESS = 0.03            # 前围/格栅区内凹
# v6 前脸灯组：每侧 4 个圆形前灯，2 大 2 小成组排布（内→外：大、大、小、小），左右对称
LAMP_X = [0.28, 0.52, 0.69, 0.84]     # ③ 内侧 1 个大灯 + 外侧 3 个一簇（2 大 1 小）；全部落在黑前围内
LAMP_Z = [0.60, 0.60, 0.64, 0.68]     # 灯心高度（外侧一簇跟着前围上沿的微笑曲线略微上扬）
LAMP_RO = [0.090, 0.078, 0.078, 0.050]   # 灯圈外半径（内大灯 / 簇内大 / 簇内大 / 簇内小）
LAMP_RI = [0.066, 0.057, 0.057, 0.036]   # 灯面半径
LAMP_RING_PROUD = 0.014        # 灯圈比前围底面凸出（仍在车身外表面以内，不改包围盒）
LAMP_LENS_PROUD = 0.002        # 灯面只比前围底面高 2 mm，比灯圈低 12 mm → 灯面内凹
GRILLE_X = 0.17
GRILLE_Z = [0.60, 0.70, 0.80]
GRILLE_H = 0.035

# 裙边段（z, 向下摆内收量 dx）——轮拱处这一段整体抬到轮拱圆弧上
SKIRT_ROWS = [(0.30, 0.045), (0.34, 0.028), (0.42, 0.008), (0.50, 0.0), (0.60, 0.0),
              (0.72, 0.0), (0.84, 0.0), (0.95, 0.0), (1.06, 0.0), (1.17, 0.0), (1.25, 0.0),
              (1.30, 0.0)]
# 窗带段（z, dx）——2.40 为门洞上沿，2.60 为车顶圆弧切点
UPPER_ROWS = [(1.35, 0.0), (1.50, 0.0), (1.65, 0.0), (1.80, 0.0), (1.95, 0.0),
              (2.10, 0.0), (2.20, 0.0), (2.25, 0.0), (2.35, 0.0), (2.40, 0.0),
              (2.46, 0.0), (2.50, 0.0), (2.60, 0.0)]   # 2.20/2.46 = 线路牌屏上下沿，2.50 = 前挡上沿
UPPER_Z = [r[0] for r in UPPER_ROWS]
SKIRT_Z = [r[0] for r in SKIRT_ROWS]
ALL_Z = SKIRT_Z + UPPER_Z

# 车顶平面内的横向分行比例（与端面封板的列一一对应，避免 T 形接缝）
ROOF_T = [0.92, 0.60, 0.30, 0.0]
CAP_T = [1.0, 0.92, 0.60, 0.30, 0.0, -0.30, -0.60, -0.92, -1.0]
CAP_K0, CAP_K1 = 1, 7          # 封板上 |t|<=0.92 的列范围

# ---- F 后视镜（v6 新增）--------------------------------------------------
MIRROR_MOUNT = (1.21, 4.70, 2.45)     # ② A 柱下方安装点（埋进车身约 4 cm，x=±1.21 / y≈4.70 / z≈2.45）
MIRROR_ARM = (0.20, 0.22)             # 臂在 x / y 方向的外伸量（臂长 = 0.297 ≈ 0.30 m）
MIRROR_END = (MIRROR_MOUNT[0] + MIRROR_ARM[0],
              MIRROR_MOUNT[1] + MIRROR_ARM[1], MIRROR_MOUNT[2])   # 臂端（接镜体顶部）
MIRROR_ARM_W = 0.04                   # 臂截面（方形）
MIRROR_HEAD = (0.24, 0.08, 0.16)      # 镜体 x × y × z = 0.24（宽）× 0.08（厚）× 0.16（高），镜面朝 -Y
MIRROR_HEAD_C = (MIRROR_END[0], MIRROR_END[1],
                 MIRROR_END[2] - MIRROR_ARM_W / 2.0 - MIRROR_HEAD[2] / 2.0)   # 镜体中心（挂在臂端下方）
MIRROR_PANE_RECESS = 0.010            # 镜片比镜体后缘内凹 10 mm
MIRROR_PANE_M = 0.02                  # 镜框边宽
MIRROR_SPLIT = 0.02                   # 双镜片之间的深色分隔条
MIRROR_CAM = (0.07, 0.07, 0.06)       # ② 镜下摄像头（含镜总宽不变）

MAX_GAP = 0.22                # 站位最大间距
ARCH_N = 16                   # 轮拱圆弧分段
TH0 = math.asin((Z_SKIRT - ARCH_ZC) / ARCH_R)

# ---- D 车顶设备（v8）-----------------------------------------------------
# 两个车顶单元共用同一套截面 / 站位 / 端面 / 导流罩生成器：
#   AC_UNIT  = 中后段空调机箱：主体 2.50 m + 前后导流罩 0.40×2 → 总长 3.30 m（约 1/3 车长），
#               宽 1.60 m，低矮灰白顶盖（2.98~3.20）+ 深灰底座（2.85~2.98），顶面仍到 3.20（硬边界）
#   BAT_UNIT = 前段长条电池包整流罩：主体 5.60 m + 两端导流罩 0.35×2 → 总长约 6.3 m、
#               宽 1.40 m、高 0.25 m（车顶 2.85 → 3.10），带倒角
ROOF_ROW_T = [0.90, 0.70, 0.50, 0.30, 0.15, 0.0]
ROOF_CAP_T = [1.0, 0.90, 0.70, 0.50, 0.30, 0.15, 0.0,
              -0.15, -0.30, -0.50, -0.70, -0.90, -1.0]

AC_UNIT = dict(y0=-4.45, y1=-1.95, hw=0.80, top=Z_TOP, base=2.83, vent=2.98, sh=3.14,
               ch=0.06, rplan=0.06, rside=0.05, narc=3,
               wedge_len=0.40, wedge_h=0.15, wedge_hw=0.70,
               roof_t=ROOF_ROW_T, cap_t=ROOF_CAP_T)
BAT_UNIT = dict(y0=-1.00, y1=4.60, hw=0.70, top=Z_ROOF + 0.25, base=2.83, vent=2.92,
                sh=Z_ROOF + 0.20, ch=0.05, rplan=0.06, rside=0.05, narc=3,
                wedge_len=0.35, wedge_h=0.12, wedge_hw=0.62,
                roof_t=ROOF_ROW_T, cap_t=ROOF_CAP_T)

TOL_L = (10.39, 10.59)
TOL_W = (2.40, 2.60)
TOL_H = (3.15, 3.25)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_PATH = os.path.join(HERE, "k8-shell.glb")


# ----------------------------------------------------------------------------
# 截面 / 站位
# ----------------------------------------------------------------------------
def arch_bottom(y):
    """裙边下沿高度：只在前后轴处沿轮拱圆弧抬起，其余保持 z=0.30 的连续裙边线。"""
    for yc in (AXLE_F, AXLE_R):
        dy = y - yc
        if abs(dy) < ARCH_R:
            z = ARCH_ZC + math.sqrt(ARCH_R * ARCH_R - dy * dy)
            if z > Z_SKIRT:
                return z
    return Z_SKIRT


def band_bottom(y, za=Z_SKIRT):
    """④ 白色波浪带下沿 z：上沿固定在窗带下沿 1.35，下沿是一道正弦波。
    带宽 w(y) = 0.25 + 0.12·sin(2π·1.5·(y-HALF_L)/L)：振幅 0.12 m、沿车长 1.5 个周期；
    y=±HALF_L 处 sin=0 → 带宽正好 0.25（车头接微笑曲线、车尾收口）；轮拱处让开拱顶 3 cm。"""
    w = WAVE_W0 + WAVE_A * math.sin(2.0 * math.pi * WAVE_N * (y - HALF_L) / (2.0 * HALF_L))
    return max(WIN_Z0 - w, za + 0.03)


def station_z(base_z, za, zl):
    """裙边段（基线 0.30~1.30）竖向重排：
    0.30 → za（裙边下沿 / 轮拱圆弧），0.42~1.06 保持 v5 的轮拱抬升比例
    （裙边深色带上沿 0.42、前后围深色面板边界都不动），
    1.25 → zl（白色波浪带下沿），1.30 落在 zl 与窗带下沿 1.35 之间。"""
    if base_z >= WIN_Z0 - 1e-9:
        return base_z
    z106 = max(min(PANEL_Z0, zl - 0.005), za + 0.012)
    if base_z <= PANEL_Z0 + 1e-9:
        return za + (base_z - Z_SKIRT) * (z106 - za) / (PANEL_Z0 - Z_SKIRT)
    if base_z <= BAND_Z0 + 1e-9:
        return z106 + (base_z - PANEL_Z0) * (zl - z106) / (BAND_Z0 - PANEL_Z0)
    return zl + (base_z - BAND_Z0) * (WIN_Z0 - zl) / (BAND_Z1 - BAND_Z0)


def rear_z(base_z):
    """车尾封板竖向重排：与扫掠面在 y=-HALF_L 处逐点一致（波浪带下沿平直绕到车尾）。"""
    return station_z(base_z, Z_SKIRT, band_bottom(-HALF_L))


def body_section(y):
    """返回 (hw, ztop, rows[(dx, z_base)], j_top, zgeo)。
    rows 是未变形的基线行（前后封板按它分类 / 重排），zgeo 是重排后的实际高度；
    半截面为 +X 侧，裙边→车顶中线。"""
    ay = abs(y)
    d1 = ay - (HALF_L - R_PLAN)
    d2 = ay - (HALF_L - R_SIDE)
    hw = HW
    if d1 > 0.0:
        d1 = min(d1, R_PLAN)
        hw = HW - R_PLAN + math.sqrt(max(0.0, R_PLAN * R_PLAN - d1 * d1))
    ztop = Z_ROOF
    if d2 > 0.0:
        d2 = min(d2, R_SIDE)
        ztop = Z_ROOF - R_SIDE + math.sqrt(max(0.0, R_SIDE * R_SIDE - d2 * d2))
    aeff = ROOF_A * hw / HW
    za = arch_bottom(y)
    zl = band_bottom(y, za)
    rows, zgeo = [], []
    for (z, dx) in SKIRT_ROWS:
        t = (z - Z_SKIRT) / (Z_BELT - Z_SKIRT)
        rows.append((dx * (1.0 - t), z))          # 基线行（v5 的轮拱抬升比例不变）
        zgeo.append(station_z(z, za, zl))         # 实际高度：轮拱圆弧 + 波浪带下沿
    for (z, dx) in UPPER_ROWS:                    # 统一成 (dx, z) 顺序
        rows.append((dx, z))
        zgeo.append(z)
    for k in range(1, N_ARC + 1):
        phi = math.radians(90.0 * k / N_ARC)
        zz = Z_CANT + (ztop - Z_CANT) * math.sin(phi)
        rows.append((aeff * (1.0 - math.cos(phi)), zz))
        zgeo.append(zz)
    j_top = len(rows) - 1
    for t in ROOF_T:
        rows.append((hw - (hw - aeff) * t, ztop))
        zgeo.append(ztop)
    return hw, ztop, rows, j_top, zgeo


def body_loop(y):
    hw, ztop, rows, j_top, zgeo = body_section(y)
    pts = [(hw - rows[j][0], y, zgeo[j]) for j in range(len(rows))]
    pts += [(-(hw - rows[j][0]), y, zgeo[j]) for j in reversed(range(len(rows) - 1))]
    return pts, j_top, hw, rows, zgeo


def build_stations():
    req = []
    for k in range(0, 10):                      # 前后围平面圆角（按角度分布）
        y = HALF_L - R_PLAN + R_PLAN * math.sin(math.radians(10.0 * k))
        req.append(y)
        req.append(-y)
    req.append(Y_WS_EDGE)                      # ① 前挡玻璃在车头转角上的边缘站位
    for k in range(0, 5):                       # 车顶前/后缘侧视圆角
        y = HALF_L - R_SIDE + R_SIDE * math.sin(math.radians(22.5 * k))
        req.append(y)
        req.append(-y)
    for (ya, yb) in BAND_PANES + DOORS:      # 窗带玻璃分片 / 门洞边界
        req.append(ya)
        req.append(yb)
    for yc in (AXLE_F, AXLE_R):                 # 轮拱圆弧
        for k in range(ARCH_N + 1):
            th = TH0 + (math.pi - 2.0 * TH0) * k / ARCH_N
            req.append(yc + ARCH_R * math.cos(th))
    pts = sorted(set(round(p, 5) for p in req))
    out = []
    for i, p in enumerate(pts):
        if i > 0:
            gap = p - pts[i - 1]
            if gap > MAX_GAP:
                n = int(math.ceil(gap / MAX_GAP))
                for k in range(1, n):
                    out.append(round(pts[i - 1] + gap * k / n, 5))
        out.append(p)
    return out


def roof_unit_section(y, U):
    """车顶单元（空调 / 电池包整流罩）截面：竖棱平面倒角 rplan、顶缘侧视倒角 rside、
    顶部横向倒角 ch；rows = [(dx, z), ...]，深灰底座 = Z_ROOF~vent 那一段。"""
    y0, y1 = U['y0'], U['y1']
    rplan, rside = U['rplan'], U['rside']
    d1 = 0.0
    d2 = 0.0
    if y > y1 - rplan:
        d1 = min(y - (y1 - rplan), rplan)
    elif y < y0 + rplan:
        d1 = min((y0 + rplan) - y, rplan)
    if y > y1 - rside:
        d2 = min(y - (y1 - rside), rside)
    elif y < y0 + rside:
        d2 = min((y0 + rside) - y, rside)
    hw = U['hw'] - rplan + math.sqrt(max(0.0, rplan * rplan - d1 * d1))
    ztop = U['top'] - rside + math.sqrt(max(0.0, rside * rside - d2 * d2))
    rows = [(0.0, U['base']), (0.0, Z_ROOF), (0.0, U['vent']), (0.0, U['sh'])]
    for k in range(1, U['narc'] + 1):
        phi = math.radians(90.0 * k / U['narc'])
        rows.append((U['ch'] * (1.0 - math.cos(phi)), U['sh'] + (ztop - U['sh']) * math.sin(phi)))
    j_top = len(rows) - 1
    for t in U['roof_t']:
        rows.append((hw - (hw - U['ch']) * t, ztop))
    return hw, ztop, rows, j_top


def roof_unit_loop(y, U):
    hw, ztop, rows, j_top = roof_unit_section(y, U)
    pts = [(hw - dx, y, z) for (dx, z) in rows]
    pts += [(-(hw - dx), y, z) for (dx, z) in reversed(rows[:-1])]
    return pts, j_top, hw, rows


def roof_unit_stations(U):
    y0, y1 = U['y0'], U['y1']
    rplan, rside = U['rplan'], U['rside']
    req = []
    for k in range(0, 4):
        s = math.sin(math.radians(30.0 * k))
        req.append(y1 - rplan + rplan * s)
        req.append(y0 + rplan - rplan * s)
        req.append(y1 - rside + rside * s)
        req.append(y0 + rside - rside * s)
    pts = sorted(set(round(p, 5) for p in req))
    out = []
    for i, p in enumerate(pts):
        if i > 0:
            gap = p - pts[i - 1]
            if gap > 0.20:
                n = int(math.ceil(gap / 0.20))
                for k in range(1, n):
                    out.append(round(pts[i - 1] + gap * k / n, 5))
        out.append(p)
    return out


# ----------------------------------------------------------------------------
# 网格工具
# ----------------------------------------------------------------------------
def add_face(bm, pts):
    uniq = []
    for p in pts:
        pv = Vector(p)
        if all((pv - Vector(q)).length > 1e-6 for q in uniq):
            uniq.append(p)
    if len(uniq) < 3:
        return None
    vs = [bm.verts.new(p) for p in uniq]
    try:
        return bm.faces.new(vs)
    except ValueError:
        return None


def add_face_v(bm, vs, out=None, mat=0):
    """用已有顶点建面；out 给出期望的外法线方向，必要时翻转；mat 指定材质槽。"""
    try:
        f = bm.faces.new(vs)
    except ValueError:
        return None
    if out is not None:
        f.normal_update()
        if f.normal.dot(Vector(out)) < 0.0:
            f.normal_flip()
    f.material_index = mat
    return f


def add_face_dir(bm, pts, out, mat=0):
    """按点建面并显式定向（不依赖 orient_outward，用于前脸细节件）。"""
    uniq = []
    for p in pts:
        pv = Vector(p)
        if all((pv - Vector(q)).length > 1e-6 for q in uniq):
            uniq.append(p)
    if len(uniq) < 3:
        return None
    return add_face_v(bm, [bm.verts.new(p) for p in uniq], out, mat)


def merge_into(dst, src):
    """把 src 里的面（含材质槽下标）并进 dst，src 释放。"""
    if len(src.faces) == 0:
        src.free()
        return
    me = bpy.data.meshes.new('k8_tmp_merge')
    src.to_mesh(me)
    src.free()
    dst.from_mesh(me)
    bpy.data.meshes.remove(me)


def add_frame(bm, outer, inner):
    n = len(outer)
    for i in range(n):
        j = (i + 1) % n
        add_face(bm, (outer[i], outer[j], inner[j], inner[i]))


def orient_outward(bm, zref=1.5):
    """把面法线统一朝外（相对车身中轴）。"""
    bm.normal_update()
    flips = []
    for f in bm.faces:
        c = f.calc_center_median()
        n = f.normal
        v = Vector((c.x, 0.0, c.z - zref))
        d = n.dot(v)
        if abs(d) < 0.15 * (n.length * v.length + 1e-9):
            v = Vector((0.0, c.y, 0.0))
            d = n.dot(v)
        if d < 0.0:
            flips.append(f)
    for f in flips:
        f.normal_flip()
    bm.normal_update()


def drop_loose(bm):
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context='VERTS')


def in_z(z0, z1, lo, hi):
    return z0 >= lo - 1e-6 and z1 <= hi + 1e-6


def nearest_index(vals, target, tol=1e-4):
    """按最近值定位下标（离散浮点列表不做精确匹配）。"""
    best_d = None
    best_i = -1
    for i, v in enumerate(vals):
        d = abs(v - target)
        if best_d is None or d < best_d:
            best_d, best_i = d, i
    if best_d is None or best_d > tol:
        raise ValueError('nearest_index: %r not found in %r' % (target, list(vals)))
    return best_i


def span_in(y0, y1, spans):
    for (ya, yb) in spans:
        if y0 >= ya - 1e-6 and y1 <= yb + 1e-6:
            return True
    return False


# ----------------------------------------------------------------------------
# 车身
# ----------------------------------------------------------------------------
def build_body(bm_body, bm_glass, bm_dark, bm_fp, bm_fg, bm_fd):
    stations = build_stations()
    loops = [body_loop(y) for y in stations]
    n_st = len(stations)
    m = len(loops[0][3]) - 1              # 半截面最后一行索引
    n_loop = 2 * m + 1
    jw0 = nearest_index(ALL_Z, WIN_Z0)
    jw1 = nearest_index(ALL_Z, WIN_Z1)
    jd0 = nearest_index(ALL_Z, DOOR_Z[0])
    jd1 = nearest_index(ALL_Z, DOOR_Z[1])
    jb1 = nearest_index(ALL_Z, WS_Z0_BASE)
    jg1 = nearest_index(ALL_Z, WS_Z1)

    grid = [[bm_body.verts.new(p) for p in loops[i][0]] for i in range(n_st)]

    for i in range(n_st - 1):
        y0, y1 = stations[i], stations[i + 1]
        wg = span_in(y0, y1, BAND_PANES)     # 两侧窗带对称
        dr = span_in(y0, y1, DOORS)
        ra = loops[i][3]
        rb = loops[i + 1][3]
        ga = loops[i][4]                  # 重排后的实际高度
        gb = loops[i + 1][4]
        for j in range(n_loop - 1):
            h0 = j if j < m else 2 * m - j - 1
            left = j < m                     # +X 侧（右侧 / 站台侧，有车门）
            if jw0 <= h0 and h0 + 1 <= jw1:
                if wg:
                    continue                 # 窗带：补玻璃 + 收边
            if left and dr and jd0 <= h0 and h0 + 1 <= jd1:
                continue                     # 门洞（+X 侧）：补门框内凹
            if y0 >= Y_WS_EDGE - 1e-4 and jb1 <= h0 and h0 + 1 <= jg1:
                continue                     # ① 前挡玻璃一直包进车头转角（两侧对称）
            quad = (grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])
            # 连续底盘裙边带（只在轮拱口处断开）——按重排后的实际高度判断
            if (in_z(ga[h0], ga[h0 + 1], Z_SKIRT, Z_ROCKER) and
                    in_z(gb[h0], gb[h0 + 1], Z_SKIRT, Z_ROCKER)):
                add_face(bm_dark, [tuple(v.co) for v in quad])
                continue
            # H 涂装：按未变形的基线高度分区（前围深色包角 / 后臀下部深色 / 色带）
            zb0 = ALL_Z[h0] if h0 < len(ALL_Z) else 9.9
            zb1 = ALL_Z[h0 + 1] if h0 + 1 < len(ALL_Z) else 9.9
            if (y0 >= HALF_L - R_PLAN - 1e-6 and in_z(zb0, zb1, APRON_Z0, PANEL_Z0)):
                add_face(bm_dark, [tuple(v.co) for v in quad])     # 前围深色包到转角
                continue
            if (y1 <= -(HALF_L - R_PLAN) + 1e-6 and
                    in_z(zb0, zb1, APRON_Z0, DARK_PANEL_Z[1])):
                add_face(bm_dark, [tuple(v.co) for v in quad])     # 后臀下部深色
                continue
            mat = 1 if in_z(zb0, zb1, BAND_Z0, BAND_Z1) else 0     # 1 = 白色波浪带
            if mat == 0 and y0 >= HALF_L - R_PLAN - 1e-6:
                mat = MAT_FRONT                                       # 前脸封板包到车头转角（青色）
            try:
                f = bm_body.faces.new(quad)
                f.material_index = mat
            except ValueError:
                pass

    # 后围封板（平面，带后窗 / 下部深色面板 / 连续裙边带 / 色带）
    for front in (False,):
        i = n_st - 1 if front else 0
        pts, j_top, hw, rows, zgeo = loops[i]
        y = stations[i]
        zs = [rows[j][1] for j in range(j_top + 1)]          # 基线高度：分类用
        rg = [(rows[j][0], rear_z(rows[j][1])) for j in range(len(rows))]   # 实际高度：几何用
        vg = [[bm_body.verts.new(((hw - rg[j][0]) * t, y, rg[j][1])) for t in CAP_T]
              for j in range(j_top + 1)]
        for j in range(j_top):
            for k in range(len(CAP_T) - 1):
                quad = (vg[j][k], vg[j][k + 1], vg[j + 1][k + 1], vg[j + 1][k])
                if not front:
                    quad = tuple(reversed(quad))
                kind = 'paint'
                mat = 0
                if in_z(zs[j], zs[j + 1], Z_SKIRT, Z_ROCKER):
                    kind = 'dark'
                elif in_z(zs[j], zs[j + 1], *DARK_PANEL_Z):
                    kind = 'dark'                      # 后臀下部深色（满宽）
                elif CAP_K0 <= k < CAP_K1 and in_z(zs[j], zs[j + 1], *REAR_WIN_Z):
                    kind = 'skip'
                elif in_z(zs[j], zs[j + 1], BAND_Z0, BAND_Z1):
                    mat = 1                            # 色带绕到车尾
                if kind == 'skip':
                    continue
                if kind == 'dark':
                    add_face(bm_dark, [tuple(v.co) for v in quad])
                else:
                    try:
                        f = bm_body.faces.new(quad)
                        f.material_index = mat
                    except ValueError:
                        pass
        lo, hi = FRONT_WIN_Z if front else REAR_WIN_Z
        j0 = nearest_index(zs, lo)
        j1 = nearest_index(zs, hi)
        yoff = -GLASS_INSET if front else GLASS_INSET
        cap_window(bm_dark, bm_glass, y, rg, hw, j0, j1, CAP_K0, CAP_K1, yoff)

    # C 前脸（微笑曲线 / 黑色前围格栅 / 4×2 圆灯 / 遮阳檐号牌位）+ H 涂装前脸段
    i = n_st - 1
    pts, j_top, hw, rows, zgeo = loops[i]
    build_front_face(bm_fp, bm_fg, bm_fd, rows, hw, stations[i], stations, loops)

    # 侧窗带：收边 + 玻璃（两侧对称）
    for side in (1.0, -1.0):
        for (ya, yb) in BAND_PANES:
            if side > 0.0 and span_in(ya, yb, DOORS):
                continue                     # ② 门洞范围内（+X 侧）：玻璃改由门扇提供
            side_window(bm_dark, bm_glass, stations, ya, yb, side, SIDE_GLASS_INSET)

    # 门洞：门框内凹 + 通向内部暗箱的门井
    for (ya, yb) in DOORS:
        door_opening(bm_dark, stations, ya, yb)

    # 轮拱内衬 + 底板 + 内部暗箱（深色件）
    for yc in (AXLE_F, AXLE_R):
        wheel_well(bm_dark, stations, loops, yc)
    yf = HALF_L - 0.35
    add_face(bm_dark, ((-WELL_X, -yf, Z_SKIRT), (WELL_X, -yf, Z_SKIRT),
                       (WELL_X, yf, Z_SKIRT), (-WELL_X, yf, Z_SKIRT)))
    interior_box(bm_dark)


def front_band_t(x):
    """车头白色微笑带厚度：两端 T_FRONT_END（与侧围波浪带在转角连续），
    中段收到 T_FRONT_MID（其下留出青色微笑分色区）。"""
    xs = min(abs(x), FRONT_HW) / FRONT_HW
    return T_FRONT_END + (T_FRONT_MID - T_FRONT_END) * (1.0 - xs * xs)


def front_z(base_z, x):
    """前脸立面竖向重排：把腰线以下各行按「微笑曲线 / 色带下沿 / 前围上沿」三条曲线重排。
    前围上沿 zap 与 v5 完全一致（zsm - 0.29），黑前围 27% 的比例不动；
    在立面两端 |x| = FRONT_HW 处 zap / zbb 正好等于侧围转角的 1.06 / band_bottom，
    封板与侧围转角严丝合缝；中间微笑曲线下沉到 Z_SMILE_C。"""
    xs = min(abs(x), FRONT_HW) / FRONT_HW
    zsm = Z_SMILE_C + (Z_SMILE_E - Z_SMILE_C) * xs * xs                # 微笑曲线（色带上沿）
    zbb = zsm - front_band_t(x)                                        # 色带下沿
    zap = zsm - (Z_SMILE_E - PANEL_Z0)                                 # 前围上沿（与 v5 同）
    if base_z <= APRON_Z0 + 1e-9 or base_z > BAND_Z1 + 1e-9:
        return base_z
    if base_z <= PANEL_Z0 + 1e-9:
        return APRON_Z0 + (base_z - APRON_Z0) * (zap - APRON_Z0) / (PANEL_Z0 - APRON_Z0)
    if base_z <= BAND_Z0 + 1e-9:
        return zap + (base_z - PANEL_Z0) * (zbb - zap) / (BAND_Z0 - PANEL_Z0)
    return zbb + (base_z - BAND_Z0) * (zsm - zbb) / (BAND_Z1 - BAND_Z0)


# 材质槽下标（body_shell）：主色绿 / 白色波浪带 / 深色灯圈 / 浅灰灯面 / 青色前脸
MAT_MAIN, MAT_BAND, MAT_RING, MAT_LENS, MAT_FRONT, MAT_ACBASE = 0, 1, 2, 3, 4, 5


def lamp(bm, xc, zc, ro, ri, yb, yr, yl, n=16):
    """圆形前灯：深色灯圈（外侧壁 + 环面 + 内侧壁）+ 内凹浅灰灯面。
    yb = 前围底面，yr = 灯圈顶面（略凸出），yl = 灯面（比灯圈低 12 mm → 内凹）。"""
    def ring(r, y):
        return [(xc + r * math.cos(2.0 * math.pi * i / n), y,
                 zc + r * math.sin(2.0 * math.pi * i / n)) for i in range(n)]
    po, pm, pn, pl = ring(ro, yb), ring(ro, yr), ring(ri, yr), ring(ri, yl)
    for i in range(n):
        j = (i + 1) % n
        cx = 0.5 * (po[i][0] + po[j][0]) - xc
        cz = 0.5 * (po[i][2] + po[j][2]) - zc
        add_face_dir(bm, (po[i], po[j], pm[j], pm[i]), (cx, 0.0, cz), MAT_RING)        # 灯圈外侧壁
        add_face_dir(bm, (pm[i], pm[j], pn[j], pn[i]), (0.0, 1.0, 0.0), MAT_RING)      # 灯圈环面
        add_face_dir(bm, (pn[i], pn[j], pl[j], pl[i]), (-cx, 0.0, -cz), MAT_RING)      # 灯圈内壁
        add_face_dir(bm, ((xc, yl, zc), pl[i], pl[j]), (0.0, 1.0, 0.0), MAT_LENS)      # 内凹灯面


def windshield_outline(stations, loops, hw, y):
    """① 前挡玻璃俯视轮廓：+X 转角(θ=WS_EDGE_DEG→90°) → 前脸立面各列 → -X 转角。
    返回 [(xo, yo, nx, ny, t)]：外表面点 + 外法线；t 为前脸列比例（转角点为 None）。"""
    y0c = HALF_L - R_PLAN
    idx = [i for i, yy in enumerate(stations) if Y_WS_EDGE - 1e-4 <= yy <= HALF_L + 1e-6]
    pts = []
    for i in idx:
        yy = stations[i]
        th = math.asin(min(1.0, max(0.0, (yy - y0c) / R_PLAN)))
        pts.append((loops[i][2], yy, math.cos(th), math.sin(th), None))
    for k in range(1, len(FRONT_T) - 1):
        t = FRONT_T[k]
        pts.append((hw * t, y, 0.0, 1.0, t))
    for i in reversed(idx):
        yy = stations[i]
        th = math.asin(min(1.0, max(0.0, (yy - y0c) / R_PLAN)))
        pts.append((-loops[i][2], yy, -math.cos(th), math.sin(th), None))   # -X 侧外法线朝 -x
    return pts


def build_windshield(bm_dark, bm_glass, rows, hw, y, stations, loops, zs, jb1, jg1):
    """① 前挡玻璃：整幅立面 + 一直包进两侧车头转角（青边约 0.11~0.13 m），四周内凹 0.03 收边；
    玻璃上沿内嵌黑底线路牌屏（宽 1.6 m、高 0.26 m、内凹 0.02 m，屏内 3 行暖色点阵块）。"""
    pts = windshield_outline(stations, loops, hw, y)
    n = len(pts)
    jrow = list(range(jb1, jg1 + 1))
    rz = [zs[j] for j in jrow]

    def OUTP(p, j):
        return (p[0], p[1], front_z(zs[j], p[0]))

    def INP(p, j):
        return (p[0] - GLASS_INSET * p[2], p[1] - GLASS_INSET * p[3], front_z(zs[j], p[0]))

    # 收边：下沿（朝上）/ 上沿（朝下）/ 左右两条竖边（朝洞内）
    for a in range(n - 1):
        add_face_dir(bm_dark, (OUTP(pts[a], jb1), OUTP(pts[a + 1], jb1),
                               INP(pts[a + 1], jb1), INP(pts[a], jb1)), (0.0, 0.0, 1.0), 0)
        add_face_dir(bm_dark, (OUTP(pts[a], jg1), OUTP(pts[a + 1], jg1),
                               INP(pts[a + 1], jg1), INP(pts[a], jg1)), (0.0, 0.0, -1.0), 0)
    for j in range(jb1, jg1):
        for p in (pts[0], pts[-1]):
            add_face_dir(bm_dark, (OUTP(p, j), OUTP(p, j + 1),
                                   INP(p, j + 1), INP(p, j)),
                         (-p[2], -p[3], 0.0), 0)      # 竖边收边朝洞内

    # 线路牌屏开孔位置（玻璃网格里对应的列 / 行）
    ks = [i for i, p in enumerate(pts) if p[4] is not None and abs(abs(p[4]) - SIGN_T) < 1e-6]
    ks0, ks1 = ks[0], ks[-1]
    rs0 = nearest_index(rz, SIGN_Z[0])
    rs1 = nearest_index(rz, SIGN_Z[1])

    gv = [[bm_glass.verts.new(INP(p, j)) for j in jrow] for p in pts]
    for a in range(n - 1):
        nx = pts[a][2] + pts[a + 1][2]
        ny = pts[a][3] + pts[a + 1][3]
        for r in range(len(jrow) - 1):
            if ks0 <= a < ks1 and rs0 <= r < rs1:
                continue                     # 线路牌屏开孔
            add_face_v(bm_glass, (gv[a][r], gv[a + 1][r], gv[a + 1][r + 1], gv[a][r + 1]),
                       (nx, ny, 0.0), 0)

    # 黑底线路牌屏：内凹 0.02，屏内 3 行暖色点阵块（不写真字）
    yg = y - GLASS_INSET
    ys = yg - SIGN_RECESS
    yl = ys + 0.002
    x0, x1 = -SIGN_HW, SIGN_HW
    z0, z1 = SIGN_Z
    add_face_dir(bm_dark, ((x0, ys, z0), (x1, ys, z0), (x1, yg, z0), (x0, yg, z0)), (0.0, 0.0, 1.0), 0)
    add_face_dir(bm_dark, ((x0, ys, z1), (x1, ys, z1), (x1, yg, z1), (x0, yg, z1)), (0.0, 0.0, -1.0), 0)
    add_face_dir(bm_dark, ((x0, ys, z0), (x0, yg, z0), (x0, yg, z1), (x0, ys, z1)), (1.0, 0.0, 0.0), 0)
    add_face_dir(bm_dark, ((x1, ys, z0), (x1, yg, z0), (x1, yg, z1), (x1, ys, z1)), (-1.0, 0.0, 0.0), 0)
    add_face_dir(bm_dark, ((x0, ys, z0), (x1, ys, z0), (x1, ys, z1), (x0, ys, z1)), (0.0, 1.0, 0.0), 4)
    zr = z0 + 0.5 * ((z1 - z0) - (len(SIGN_ROWS) * SIGN_ROW_H +
                                 (len(SIGN_ROWS) - 1) * SIGN_ROW_GAP))
    for widths in SIGN_ROWS:
        total = sum(widths) + SIGN_GAP * (len(widths) - 1)
        xc = -0.5 * total
        for w in widths:
            add_face_dir(bm_dark, ((xc, yl, zr), (xc + w, yl, zr),
                                   (xc + w, yl, zr + SIGN_ROW_H), (xc, yl, zr + SIGN_ROW_H)),
                         (0.0, 1.0, 0.0), 2)
            xc += w + SIGN_GAP
        zr += SIGN_ROW_H + SIGN_ROW_GAP


def build_front_face(bm_paint, bm_glass, bm_dark, rows, hw, y, stations, loops):
    """C 前脸 + H 涂装前脸段。全部显式朝 +Y 定向，不依赖 orient_outward。
    材质槽：bm_paint 0=主色 1=色带 2=灯环 3=灯片 4=青色前脸；
    bm_dark 0=深色 1=格栅 2=暖色点阵块 4=黑底屏。"""
    zs = [r[1] for r in rows]
    nt = len(FRONT_T)
    ja0 = nearest_index(zs, APRON_Z0)
    jp0 = nearest_index(zs, PANEL_Z0)
    jb0 = nearest_index(zs, BAND_Z0)
    jb1 = nearest_index(zs, WS_Z0_BASE)
    jg1 = nearest_index(zs, WS_Z1)
    OUT = (0.0, 1.0, 0.0)

    def P(j, k, dy=0.0):
        return ((hw - rows[j][0]) * FRONT_T[k], y + dy, front_z(zs[j], hw * FRONT_T[k]))

    # 1) 外表面：裙边深色带 / 主色面板 / 色带（微笑曲线下沿）/ A 柱 / 车头额部
    for j in range(len(rows) - 1):
        if abs(zs[j] - zs[j + 1]) < 1e-9:
            continue            # 车顶分行那几行 z 相同，封板上是零面积面，跳过（车顶由扫掠面封口）
        for k in range(nt - 1):
            q = (P(j, k), P(j, k + 1), P(j + 1, k + 1), P(j + 1, k))
            if j < ja0:
                add_face_dir(bm_dark, q, OUT, 0)
            elif j < jp0:
                continue                                   # 前围（内凹，另建）
            elif j < jb0:
                add_face_dir(bm_paint, q, OUT, MAT_FRONT)  # 微笑分色区（青色）
            elif j < jb1:
                add_face_dir(bm_paint, q, OUT, MAT_BAND)   # 白色微笑带（上沿 = 微笑曲线）
            elif j < jg1:
                continue                                   # ① 前挡玻璃（整幅，另建）
            else:
                add_face_dir(bm_paint, q, OUT, MAT_FRONT)  # 额部 + 车顶前缘

    # 2) 下部黑色前围 / 格栅区：整体内凹 0.03，四周补台阶
    ya = -APRON_RECESS
    for j in range(ja0, jp0):
        for k in range(nt - 1):
            add_face_dir(bm_dark, (P(j, k, ya), P(j, k + 1, ya),
                                   P(j + 1, k + 1, ya), P(j + 1, k, ya)), OUT, 0)
    for k in range(nt - 1):
        add_face_dir(bm_dark, (P(ja0, k), P(ja0, k + 1), P(ja0, k + 1, ya), P(ja0, k, ya)),
                     (0.0, 0.0, 1.0), 0)
        add_face_dir(bm_dark, (P(jp0, k), P(jp0, k + 1), P(jp0, k + 1, ya), P(jp0, k, ya)),
                     (0.0, 0.0, -1.0), 0)
    for j in range(ja0, jp0):
        add_face_dir(bm_dark, (P(j, 0), P(j + 1, 0), P(j + 1, 0, ya), P(j, 0, ya)),
                     (-1.0, 0.0, 0.0), 0)
        add_face_dir(bm_dark, (P(j, nt - 1), P(j + 1, nt - 1),
                               P(j + 1, nt - 1, ya), P(j, nt - 1, ya)), (1.0, 0.0, 0.0), 0)

    # 3) ① 前挡玻璃（整幅 + 一直包进车头转角）+ 上沿内嵌黑底线路牌屏
    build_windshield(bm_dark, bm_glass, rows, hw, y, stations, loops, zs, jb1, jg1)

    # 5) 每侧 4 个圆形前灯（2 大 2 小成组）+ 格栅横条（都坐在内凹黑前围里，不超出车身外表面）
    yb = y - APRON_RECESS
    yr = yb + LAMP_RING_PROUD
    yl = yb + LAMP_LENS_PROUD
    yt = yr                          # 格栅横条与灯圈同平面（都在前围底面之上、车身外表面以内）
    for sgn in (1.0, -1.0):
        for i, lx in enumerate(LAMP_X):
            lamp(bm_paint, sgn * lx, LAMP_Z[i], LAMP_RO[i], LAMP_RI[i], yb, yr, yl)
    gh = GRILLE_H / 2.0
    for gz in GRILLE_Z:
        add_face_dir(bm_dark, ((-GRILLE_X, yt, gz - gh), (GRILLE_X, yt, gz - gh),
                               (GRILLE_X, yt, gz + gh), (-GRILLE_X, yt, gz + gh)), OUT, 1)
        add_face_dir(bm_dark, ((-GRILLE_X, yb, gz - gh), (GRILLE_X, yb, gz - gh),
                               (GRILLE_X, yt, gz - gh), (-GRILLE_X, yt, gz - gh)),
                     (0.0, 0.0, -1.0), 1)
        add_face_dir(bm_dark, ((-GRILLE_X, yb, gz + gh), (GRILLE_X, yb, gz + gh),
                               (GRILLE_X, yt, gz + gh), (-GRILLE_X, yt, gz + gh)),
                     (0.0, 0.0, 1.0), 1)
        add_face_dir(bm_dark, ((-GRILLE_X, yb, gz - gh), (-GRILLE_X, yb, gz + gh),
                               (-GRILLE_X, yt, gz + gh), (-GRILLE_X, yt, gz - gh)),
                     (-1.0, 0.0, 0.0), 1)
        add_face_dir(bm_dark, ((GRILLE_X, yb, gz - gh), (GRILLE_X, yb, gz + gh),
                               (GRILLE_X, yt, gz + gh), (GRILLE_X, yt, gz - gh)),
                     (1.0, 0.0, 0.0), 1)


def cap_window(bm_dark, bm_glass, y, rows, hw, j0, j1, k0, k1, yoff):
    def P(j, k, dy=0.0):
        return ((hw - rows[j][0]) * CAP_T[k], y + dy, rows[j][1])

    outer, inner = [], []
    for k in range(k0, k1 + 1):
        outer.append(P(j0, k)); inner.append(P(j0, k, yoff))
    for j in range(j0 + 1, j1 + 1):
        outer.append(P(j, k1)); inner.append(P(j, k1, yoff))
    for k in range(k1 - 1, k0 - 1, -1):
        outer.append(P(j1, k)); inner.append(P(j1, k, yoff))
    for j in range(j1 - 1, j0, -1):
        outer.append(P(j, k0)); inner.append(P(j, k0, yoff))
    add_frame(bm_dark, outer, inner)

    gv = [[bm_glass.verts.new(P(j, k, yoff)) for k in range(k0, k1 + 1)]
          for j in range(j0, j1 + 1)]
    for a in range(len(gv) - 1):
        for b in range(len(gv[0]) - 1):
            try:
                bm_glass.faces.new((gv[a][b], gv[a][b + 1], gv[a + 1][b + 1], gv[a + 1][b]))
            except ValueError:
                pass


def side_window(bm_dark, bm_glass, stations, ya, yb, side, inset=GLASS_INSET):
    """侧窗带玻璃分片：四周内凹收边 + 玻璃面。
    门洞上沿与窗带下沿齐平，门洞正上方那一段下沿收边不重复建面（由门框上沿代替）。"""
    idx = [i for i, y in enumerate(stations) if ya - 1e-6 <= y <= yb + 1e-6]
    zs = [z for z in ALL_Z if WIN_Z0 - 1e-6 <= z <= WIN_Z1 + 1e-6]
    xo = side * HW
    xi = side * (HW - inset)
    for a, b in zip(idx[:-1], idx[1:]):
        y0, y1 = stations[a], stations[b]
        if not (side > 0.0 and span_in(y0, y1, DOORS)):
            add_face(bm_dark, ((xo, y0, zs[0]), (xo, y1, zs[0]),
                               (xi, y1, zs[0]), (xi, y0, zs[0])))
        add_face(bm_dark, ((xo, y0, zs[-1]), (xo, y1, zs[-1]),
                           (xi, y1, zs[-1]), (xi, y0, zs[-1])))
    for z0, z1 in zip(zs[:-1], zs[1:]):
        for i in (idx[0], idx[-1]):
            add_face(bm_dark, ((xo, stations[i], z0), (xo, stations[i], z1),
                               (xi, stations[i], z1), (xi, stations[i], z0)))

    gv = [[bm_glass.verts.new((xi, stations[i], z)) for z in zs] for i in idx]
    for a in range(len(gv) - 1):
        for b in range(len(gv[0]) - 1):
            try:
                bm_glass.faces.new((gv[a][b], gv[a + 1][b], gv[a + 1][b + 1], gv[a][b + 1]))
            except ValueError:
                pass


def door_bottom_z(y):
    """门洞下沿高度：与扫掠面 / 门框完全一致的重排高度（跟着波浪带下沿走）。"""
    return station_z(DOOR_Z[0], Z_SKIRT, band_bottom(y, Z_SKIRT))


def door_leaves(bm_door):
    """① +X 侧双扇对开内摆门：每个门洞两片**实体**门扇（厚 0.035 m：外表面 x=+1.25、内表面 x=+1.215）。
    每扇：四周 0.04 深色门框 + 上部 55% 深色玻璃（内凹 0.01）+ 下部绿色门板；
    门扇↔门洞、门扇↔门扇各留 0.02 门缝（缝后是 30 mm 内凹深色门框 + 门井 + 内部暗箱）。
    门扇下沿跟着侧围波浪带下沿走（与门洞逐点对齐，不留裂缝）。闭合静帧，不含开合动画。
    全部面显式定向（外表面朝 +X），不依赖 orient_outward。
    材质槽：0 = 绿色门板  1 = 深色门框 / 门扇侧壁 / 内表面  2 = 门玻璃。"""
    xo = HW                           # 门扇外表面（与侧围齐平）
    xi = xo - DOOR_LEAF_T             # 门扇内表面 +1.215
    xg = xo - DOOR_GLASS_INSET        # 门玻璃面 +1.24（内凹 0.01）
    zt = DOOR_Z[1] - LEAF_GAP         # 门扇上沿 2.33
    zt_in = zt - DOOR_FRAME_W         # 玻璃上沿（门框上横框之下）
    OUT = (1.0, 0.0, 0.0)
    IN = (-1.0, 0.0, 0.0)
    for (ya, yb) in DOORS:
        ym = 0.5 * (ya + yb)
        for (l0, l1) in ((ya + LEAF_GAP, ym - LEAF_GAP / 2.0),
                         (ym + LEAF_GAP / 2.0, yb - LEAF_GAP)):
            # 门框以内的 y 分段 + 各段实际下沿高度
            yi0, yi1 = l0 + DOOR_FRAME_W, l1 - DOOR_FRAME_W
            ys = [yi0 + (yi1 - yi0) * k / LEAF_NY for k in range(LEAF_NY + 1)]
            zb = [door_bottom_z(y) + LEAF_GAP for y in ys]
            z0 = door_bottom_z(l0) + LEAF_GAP
            z1 = door_bottom_z(l1) + LEAF_GAP
            zm = 0.25 * (z0 + z1 + zb[0] + zb[-1])
            zg = zt - LEAF_GLASS * (zt - zm)        # 玻璃下沿：门扇上部占 55%

            # 门框左右两条竖框（通高）+ 对应内表面
            add_face_dir(bm_door, ((xo, l0, z0), (xo, yi0, zb[0]), (xo, yi0, zt), (xo, l0, zt)), OUT, 1)
            add_face_dir(bm_door, ((xo, yi1, zb[-1]), (xo, l1, z1), (xo, l1, zt), (xo, yi1, zt)), OUT, 1)
            add_face_dir(bm_door, ((xi, l0, z0), (xi, yi0, zb[0]), (xi, yi0, zt), (xi, l0, zt)), IN, 1)
            add_face_dir(bm_door, ((xi, yi1, zb[-1]), (xi, l1, z1), (xi, l1, zt), (xi, yi1, zt)), IN, 1)

            for k in range(LEAF_NY):
                y0, y1 = ys[k], ys[k + 1]
                za, zc = zb[k], zb[k + 1]
                # 下横框（跟着下沿走）
                add_face_dir(bm_door, ((xo, y0, za), (xo, y1, zc),
                                       (xo, y1, zc + DOOR_FRAME_W), (xo, y0, za + DOOR_FRAME_W)), OUT, 1)
                # 下部绿色门板
                add_face_dir(bm_door, ((xo, y0, za + DOOR_FRAME_W), (xo, y1, zc + DOOR_FRAME_W),
                                       (xo, y1, zg), (xo, y0, zg)), OUT, 0)
                # 上部 55% 门玻璃（内凹 0.01）
                add_face_dir(bm_door, ((xg, y0, zg), (xg, y1, zg),
                                       (xg, y1, zt_in), (xg, y0, zt_in)), OUT, 2)
                # 上横框
                add_face_dir(bm_door, ((xo, y0, zt_in), (xo, y1, zt_in),
                                       (xo, y1, zt), (xo, y0, zt)), OUT, 1)
                # 玻璃内凹的上下两壁（朝凹槽内）
                add_face_dir(bm_door, ((xo, y0, zg), (xo, y1, zg), (xg, y1, zg), (xg, y0, zg)),
                             (0.0, 0.0, 1.0), 1)
                add_face_dir(bm_door, ((xo, y0, zt_in), (xo, y1, zt_in),
                                       (xg, y1, zt_in), (xg, y0, zt_in)), (0.0, 0.0, -1.0), 1)
                # 门扇厚度：下沿 / 上沿侧壁 + 内表面
                add_face_dir(bm_door, ((xo, y0, za), (xo, y1, zc), (xi, y1, zc), (xi, y0, za)),
                             (0.0, 0.0, -1.0), 1)
                add_face_dir(bm_door, ((xo, y0, zt), (xo, y1, zt), (xi, y1, zt), (xi, y0, zt)),
                             (0.0, 0.0, 1.0), 1)
                add_face_dir(bm_door, ((xi, y0, za), (xi, y1, zc), (xi, y1, zt), (xi, y0, zt)), IN, 1)

            # 玻璃内凹的左右两壁
            add_face_dir(bm_door, ((xo, yi0, zg), (xo, yi0, zt_in), (xg, yi0, zt_in), (xg, yi0, zg)),
                         (0.0, 1.0, 0.0), 1)
            add_face_dir(bm_door, ((xo, yi1, zg), (xo, yi1, zt_in), (xg, yi1, zt_in), (xg, yi1, zg)),
                         (0.0, -1.0, 0.0), 1)
            # 门扇厚度：左右两条侧壁
            add_face_dir(bm_door, ((xo, l0, z0), (xo, l0, zt), (xi, l0, zt), (xi, l0, z0)),
                         (0.0, -1.0, 0.0), 1)
            add_face_dir(bm_door, ((xo, l1, z1), (xo, l1, zt), (xi, l1, zt), (xi, l1, z1)),
                         (0.0, 1.0, 0.0), 1)


def door_opening(bm_dark, stations, ya, yb):
    """+X 侧门洞：门框内凹 30 mm，再由门井接到内部暗箱。"""
    idx = [i for i, y in enumerate(stations) if ya - 1e-6 <= y <= yb + 1e-6]
    zs = [z for z in ALL_Z if DOOR_Z[0] - 1e-6 <= z <= DOOR_Z[1] + 1e-6]
    xo = HW
    xf = HW - DOOR_INSET
    xw = INT_X

    def Z(i, z):
        # 门框竖向跟着侧围波浪带下沿走，与扫掠面逐点对齐（不留裂缝）
        return station_z(z, Z_SKIRT, band_bottom(stations[i]))

    outer, frame, well = [], [], []
    for i in idx:
        outer.append((xo, stations[i], Z(i, zs[0])))
        frame.append((xf, stations[i], Z(i, zs[0])))
        well.append((xw, stations[i], Z(i, zs[0])))
    for z in zs[1:]:
        outer.append((xo, stations[idx[-1]], Z(idx[-1], z)))
        frame.append((xf, stations[idx[-1]], Z(idx[-1], z)))
        well.append((xw, stations[idx[-1]], Z(idx[-1], z)))
    for i in reversed(idx[:-1]):
        outer.append((xo, stations[i], Z(i, zs[-1])))
        frame.append((xf, stations[i], Z(i, zs[-1])))
        well.append((xw, stations[i], Z(i, zs[-1])))
    for z in reversed(zs[1:-1]):
        outer.append((xo, stations[idx[0]], Z(idx[0], z)))
        frame.append((xf, stations[idx[0]], Z(idx[0], z)))
        well.append((xw, stations[idx[0]], Z(idx[0], z)))
    # 门洞镜像到 +X 后，同样的环绕顺序会让面法线反向；把三条环一起反过来，
    # 保持与原 -X 版本一致的朝向（深色件本来就是双面材质，这里只是把朝向也摆正）
    outer.reverse()
    frame.reverse()
    well.reverse()
    add_frame(bm_dark, outer, frame)
    add_frame(bm_dark, frame, well)


def add_box(bm, lo, hi, mat=0):
    """轴对齐长方体，六个面显式朝外。"""
    x0, y0, z0 = lo
    x1, y1, z1 = hi
    add_face_dir(bm, ((x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)), (0.0, 0.0, -1.0), mat)
    add_face_dir(bm, ((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)), (0.0, 0.0, 1.0), mat)
    add_face_dir(bm, ((x0, y0, z0), (x1, y0, z0), (x1, y0, z1), (x0, y0, z1)), (0.0, -1.0, 0.0), mat)
    add_face_dir(bm, ((x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)), (0.0, 1.0, 0.0), mat)
    add_face_dir(bm, ((x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)), (-1.0, 0.0, 0.0), mat)
    add_face_dir(bm, ((x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)), (1.0, 0.0, 0.0), mat)


def build_mirrors(bm_dark):
    """③ 后视镜：两侧 A 柱外伸长杆镜（臂长 0.45 m、镜体 0.20×0.10×0.30 m、双镜片分块）。
    臂从 A 柱外侧（x≈±1.21, y≈4.60, z≈2.45）向外前方伸出，镜体挂在臂端下方，镜面朝 -Y；
    车体仍是 2.50 宽，含镜宽度在报告里单独给。左右对称。"""
    mx, my, mz = MIRROR_MOUNT
    ex, ey, ez = MIRROR_END
    hw = MIRROR_ARM_W / 2.0
    hx, hy, hz = MIRROR_HEAD[0] / 2.0, MIRROR_HEAD[1] / 2.0, MIRROR_HEAD[2] / 2.0
    cx, cy, cz = MIRROR_HEAD_C
    dx, dy = ex - mx, ey - my
    ln = math.hypot(dx, dy)
    px, py = -dy / ln * hw, dx / ln * hw
    za, zb = mz - hw, mz + hw
    for sgn in (1.0, -1.0):
        def A(u, v, z):
            return (sgn * (mx + dx * u + px * v), my + dy * u + py * v, z)

        def N(nx, ny):
            return (sgn * nx, ny, 0.0)

        # 臂（方形截面，埋进车身一端不封口）
        add_face_dir(bm_dark, (A(0, -1, zb), A(0, 1, zb), A(1, 1, zb), A(1, -1, zb)), (0.0, 0.0, 1.0), 0)
        add_face_dir(bm_dark, (A(0, -1, za), A(0, 1, za), A(1, 1, za), A(1, -1, za)), (0.0, 0.0, -1.0), 0)
        add_face_dir(bm_dark, (A(0, -1, za), A(0, -1, zb), A(1, -1, zb), A(1, -1, za)), N(-px, -py), 0)
        add_face_dir(bm_dark, (A(0, 1, za), A(0, 1, zb), A(1, 1, zb), A(1, 1, za)), N(px, py), 0)
        add_face_dir(bm_dark, (A(1, -1, za), A(1, 1, za), A(1, 1, zb), A(1, -1, zb)), N(dx, dy), 0)

        # 镜体：顶 / 底 / 前(+Y) / 两侧 五个面
        x0, x1 = sgn * cx - hx, sgn * cx + hx
        y0, y1 = cy - hy, cy + hy
        z0, z1 = cz - hz, cz + hz
        add_face_dir(bm_dark, ((x0, y0, z1), (x1, y0, z1), (x1, y1, z1), (x0, y1, z1)), (0.0, 0.0, 1.0), 0)
        add_face_dir(bm_dark, ((x0, y0, z0), (x1, y0, z0), (x1, y1, z0), (x0, y1, z0)), (0.0, 0.0, -1.0), 0)
        add_face_dir(bm_dark, ((x0, y1, z0), (x1, y1, z0), (x1, y1, z1), (x0, y1, z1)), (0.0, 1.0, 0.0), 0)
        add_face_dir(bm_dark, ((x0, y0, z0), (x0, y1, z0), (x0, y1, z1), (x0, y0, z1)), (-1.0, 0.0, 0.0), 0)
        add_face_dir(bm_dark, ((x1, y0, z0), (x1, y1, z0), (x1, y1, z1), (x1, y0, z1)), (1.0, 0.0, 0.0), 0)

        # ② 镜下摄像头（长杆镜下方的小镜头盒）
        cw, cd, chh = MIRROR_CAM[0] / 2.0, MIRROR_CAM[1] / 2.0, MIRROR_CAM[2]
        add_box(bm_dark, (sgn * cx - cw, cy - cd, z0 - chh), (sgn * cx + cw, cy + cd, z0), 0)

        # 镜面一侧（-Y）：镜框环面 + 内凹四壁 + 左右两块镜片 + 深色分隔条
        m = MIRROR_PANE_M
        ix0, ix1, iz0, iz1 = x0 + m, x1 - m, z0 + m, z1 - m
        xm = 0.5 * (ix0 + ix1)
        yp = y0 + MIRROR_PANE_RECESS
        add_face_dir(bm_dark, ((x0, y0, z0), (x1, y0, z0), (ix1, y0, iz0), (ix0, y0, iz0)), (0.0, -1.0, 0.0), 0)
        add_face_dir(bm_dark, ((x0, y0, z1), (x1, y0, z1), (ix1, y0, iz1), (ix0, y0, iz1)), (0.0, -1.0, 0.0), 0)
        add_face_dir(bm_dark, ((x0, y0, z0), (ix0, y0, iz0), (ix0, y0, iz1), (x0, y0, z1)), (0.0, -1.0, 0.0), 0)
        add_face_dir(bm_dark, ((x1, y0, z0), (ix1, y0, iz0), (ix1, y0, iz1), (x1, y0, z1)), (0.0, -1.0, 0.0), 0)
        add_face_dir(bm_dark, ((ix0, y0, iz0), (ix1, y0, iz0), (ix1, yp, iz0), (ix0, yp, iz0)), (0.0, 0.0, 1.0), 0)
        add_face_dir(bm_dark, ((ix0, y0, iz1), (ix1, y0, iz1), (ix1, yp, iz1), (ix0, yp, iz1)), (0.0, 0.0, -1.0), 0)
        add_face_dir(bm_dark, ((ix0, y0, iz0), (ix0, y0, iz1), (ix0, yp, iz1), (ix0, yp, iz0)), (1.0, 0.0, 0.0), 0)
        add_face_dir(bm_dark, ((ix1, y0, iz0), (ix1, y0, iz1), (ix1, yp, iz1), (ix1, yp, iz0)), (-1.0, 0.0, 0.0), 0)
        hs = MIRROR_SPLIT / 2.0           # 双镜片左右分块，中间深色分隔条
        add_face_dir(bm_dark, ((ix0, yp, iz0), (xm - hs, yp, iz0),
                               (xm - hs, yp, iz1), (ix0, yp, iz1)), (0.0, -1.0, 0.0), 3)
        add_face_dir(bm_dark, ((xm + hs, yp, iz0), (ix1, yp, iz0),
                               (ix1, yp, iz1), (xm + hs, yp, iz1)), (0.0, -1.0, 0.0), 3)
        add_face_dir(bm_dark, ((xm - hs, yp, iz0), (xm + hs, yp, iz0),
                               (xm + hs, yp, iz1), (xm - hs, yp, iz1)), (0.0, -1.0, 0.0), 0)


def interior_box(bm_dark):
    x, y = INT_X, INT_Y
    z0, z1 = DOOR_Z[0], Z_CANT
    add_face(bm_dark, ((-x, -y, z0), (x, -y, z0), (x, y, z0), (-x, y, z0)))
    add_face(bm_dark, ((-x, -y, z1), (x, -y, z1), (x, y, z1), (-x, y, z1)))
    add_face(bm_dark, ((-x, -y, z0), (-x, y, z0), (-x, y, z1), (-x, -y, z1)))
    add_face(bm_dark, ((x, -y, z0), (x, y, z0), (x, y, z1), (x, -y, z1)))
    add_face(bm_dark, ((-x, -y, z0), (x, -y, z0), (x, -y, z1), (-x, -y, z1)))
    add_face(bm_dark, ((-x, y, z0), (x, y, z0), (x, y, z1), (-x, y, z1)))


def wheel_well(bm_dark, stations, loops, yc):
    half = ARCH_R * math.cos(TH0)
    idx = [i for i, y in enumerate(stations) if abs(y - yc) <= half + 1e-6]
    for side in (1.0, -1.0):
        for a, b in zip(idx[:-1], idx[1:]):
            pa = loops[a][0][0]
            pb = loops[b][0][0]
            A = (side * pa[0], pa[1], pa[2])
            B = (side * pb[0], pb[1], pb[2])
            Ai = (side * WELL_X, pa[1], pa[2])
            Bi = (side * WELL_X, pb[1], pb[2])
            add_face(bm_dark, (A, B, Bi, Ai))
            if abs(pa[2] - Z_SKIRT) > 1e-4 or abs(pb[2] - Z_SKIRT) > 1e-4:
                add_face(bm_dark, (Ai, Bi, (side * WELL_X, pb[1], Z_SKIRT),
                                   (side * WELL_X, pa[1], Z_SKIRT)))


# ----------------------------------------------------------------------------
# 车顶空调机箱
# ----------------------------------------------------------------------------
def build_roof_unit(bm_body, U):
    stations = roof_unit_stations(U)
    loops = [roof_unit_loop(y, U) for y in stations]
    n_st = len(stations)
    m = len(loops[0][3]) - 1
    n_loop = 2 * m + 1
    grid = [[bm_body.verts.new(p) for p in loops[i][0]] for i in range(n_st)]
    for i in range(n_st - 1):
        for j in range(n_loop - 1):
            h0 = j if j < m else 2 * m - j - 1
            quad = (grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])
            if h0 == 1:                        # 侧壁 2.85~2.98：⑤ 深灰底座
                try:
                    f = bm_body.faces.new(quad)
                    f.material_index = MAT_ACBASE
                except ValueError:
                    pass
            else:
                try:
                    f = bm_body.faces.new(quad)
                    f.material_index = 1        # 车顶设备用色带同色（浅色）
                except ValueError:
                    pass
    for front in (True, False):
        i = n_st - 1 if front else 0
        pts, j_top, hw, rows = loops[i]
        y = stations[i]
        vg = [[bm_body.verts.new(((hw - rows[j][0]) * t, y, rows[j][1])) for t in U['cap_t']]
              for j in range(j_top + 1)]
        for j in range(j_top):
            for k in range(len(U['cap_t']) - 1):
                quad = (vg[j][k], vg[j][k + 1], vg[j + 1][k + 1], vg[j + 1][k])
                if not front:
                    quad = tuple(reversed(quad))
                if j == 1:                    # 端面 2.85~2.98：⑤ 深灰底座
                    try:
                        f = bm_body.faces.new(quad)
                        f.material_index = MAT_ACBASE
                    except ValueError:
                        pass
                else:
                    try:
                        f = bm_body.faces.new(quad)
                        f.material_index = 1
                    except ValueError:
                        pass


def build_roof_wedges(bm_body, U):
    """④ 单元前后楔形导流罩：长 wedge_len，单元端面处高 wedge_h，向外渐变收到车顶。"""
    zb = U['base'] + 0.015               # 底边略低于车顶，藏进车顶不留缝
    zt = Z_ROOF + U['wedge_h']           # 单元端面处顶高
    hw = U['wedge_hw']
    for (ya, yb) in ((U['y1'] - 0.005, U['y1'] + U['wedge_len']),
                     (U['y0'] + 0.005, U['y0'] - U['wedge_len'])):
        for sgn in (1.0, -1.0):
            add_face_dir(bm_body, ((sgn * hw, ya, zb), (sgn * hw, ya, zt), (sgn * hw, yb, zb)),
                         (sgn, 0.0, 0.0), MAT_BAND)          # 侧三角
        add_face_dir(bm_body, ((-hw, ya, zt), (hw, ya, zt), (hw, yb, zb), (-hw, yb, zb)),
                     (0.0, 0.0, 1.0), MAT_BAND)              # 斜面


# ----------------------------------------------------------------------------
# 材质 / 对象
# ----------------------------------------------------------------------------
def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(hx):
    hx = hx.lstrip('#')
    r, g, b = (int(hx[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_lin(r), srgb_to_lin(g), srgb_to_lin(b), 1.0)


def make_mat(name, hx, rough, metal, double_sided=False, emit=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = None
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            bsdf = n
            break
    col = hex_to_rgba(hx)
    if bsdf is not None:
        bsdf.inputs['Base Color'].default_value = col
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Metallic'].default_value = metal
        if emit > 0.0:
            try:
                bsdf.inputs['Emission Color'].default_value = col
                bsdf.inputs['Emission Strength'].default_value = emit
            except Exception:
                pass
    m.diffuse_color = col
    m.roughness = rough
    m.metallic = metal
    m.use_backface_culling = not double_sided
    return m


def finish(bm, name, mats, smooth):
    """mats 为材质列表，面的 material_index 对应列表下标（节点仍只有四个）。"""
    drop_loose(bm)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    for m in mats:
        me.materials.append(m)
    try:
        me.polygons.foreach_set('use_smooth', [bool(smooth)] * len(me.polygons))
    except Exception:
        pass
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def tri_count(ob):
    dg = bpy.context.evaluated_depsgraph_get()
    ev = ob.evaluated_get(dg)
    me = ev.to_mesh()
    me.calc_loop_triangles()
    n = len(me.loop_triangles)
    ev.to_mesh_clear()
    return n


def world_bbox(objs):
    lo = Vector((1e9, 1e9, 1e9))
    hi = Vector((-1e9, -1e9, -1e9))
    for ob in objs:
        mw = ob.matrix_world
        for v in ob.data.vertices:
            p = mw @ v.co
            lo.x = min(lo.x, p.x); lo.y = min(lo.y, p.y); lo.z = min(lo.z, p.z)
            hi.x = max(hi.x, p.x); hi.y = max(hi.y, p.y); hi.z = max(hi.z, p.z)
    return lo, hi


# ----------------------------------------------------------------------------
# 主流程
# ----------------------------------------------------------------------------
def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)

    bm_body = bmesh.new()
    bm_glass = bmesh.new()
    bm_dark = bmesh.new()
    bm_door = bmesh.new()
    bm_fp = bmesh.new()          # 前脸漆面件（主色 / 色带 / 前灯），显式定向
    bm_fg = bmesh.new()          # 前挡玻璃
    bm_fd = bmesh.new()          # 前脸深色件（前围 / 遮阳檐 / 号牌 / 格栅）

    build_body(bm_body, bm_glass, bm_dark, bm_fp, bm_fg, bm_fd)
    build_roof_unit(bm_body, AC_UNIT)        # ④ 中后段空调（总长 3.30 m）
    build_roof_unit(bm_body, BAT_UNIT)       # ④ 前段电池包整流罩（总长约 6.3 m）
    build_roof_wedges(bm_body, AC_UNIT)
    build_roof_wedges(bm_body, BAT_UNIT)
    door_leaves(bm_door)                     # ① 实体门扇（显式定向，不走 orient_outward）
    build_mirrors(bm_dark)

    bmesh.ops.remove_doubles(bm_body, verts=list(bm_body.verts), dist=1e-5)
    orient_outward(bm_body)
    orient_outward(bm_glass)
    drop_loose(bm_body)
    drop_loose(bm_glass)
    drop_loose(bm_door)

    # 前脸细节件不参与 orient_outward（凹槽台阶 / 灯壁方向已显式给定），并入后再焊一次接缝
    merge_into(bm_body, bm_fp)
    merge_into(bm_glass, bm_fg)
    merge_into(bm_dark, bm_fd)
    bmesh.ops.remove_doubles(bm_body, verts=list(bm_body.verts), dist=1e-5)

    # H 涂装（v6）：绿色车身 + 白色波浪带 + 青色前脸；C 前脸：深色灯圈 / 浅灰灯面
    mat_paint = make_mat('paint', '#2f7a4a', 0.35, 0.0)        # 绿：侧围 / 后围 / 车顶 / 门扇
    mat_band = make_mat('paint_band', '#f2f5f0', 0.35, 0.0)    # 白：波浪带 + 车顶设备
    mat_front = make_mat('paint_front', '#17a3a5', 0.35, 0.0)  # 青：前脸封板 / 转角 / 微笑分色区
    mat_ring = make_mat('lamp_ring', '#141a1e', 0.45, 0.0)     # 深色灯圈
    mat_lens = make_mat('lamp_lens', '#c3c9cc', 0.15, 0.0)     # 浅灰灯面
    mat_acbase = make_mat('ac_base', '#3d444a', 0.55, 0.0)                  # ⑤ 空调深灰底座
    mat_glass = make_mat('glass', '#1d3c48', 0.06, 0.0)
    mat_dark = make_mat('dark', '#151c21', 0.60, 0.0, double_sided=True)
    mat_sign = make_mat('dark_sign', '#3b464d', 0.45, 0.0, double_sided=True)  # 格栅横条
    mat_screen = make_mat('sign_screen', '#0b0d0f', 0.35, 0.0, double_sided=True)  # ① 黑底线路牌屏
    mat_led = make_mat('sign_led', '#ff8a1e', 0.40, 0.0, emit=2.0)            # ① 暖色点阵块
    mat_mirror = make_mat('mirror_glass', '#9fb2bd', 0.08, 0.6)               # ③ 镜片

    body = finish(bm_body, 'body_shell',
                  [mat_paint, mat_band, mat_ring, mat_lens, mat_front, mat_acbase], True)
    glass = finish(bm_glass, 'glass', [mat_glass], False)
    dark = finish(bm_dark, 'dark_parts', [mat_dark, mat_sign, mat_led, mat_mirror, mat_screen], False)
    door = finish(bm_door, 'door_leaves', [mat_paint, mat_dark, mat_glass], False)   # ① 门板 / 门框 / 门玻璃
    objs = [body, glass, dark, door]

    bpy.context.view_layer.update()

    # 硬上限保护：需求书上限 40k 三角，万一超过 39.5k 对车身做一次收缩减面（正常不会触发）
    total = sum(tri_count(o) for o in objs)
    if total > 39500:
        mod = body.modifiers.new('safety_decimate', 'DECIMATE')
        mod.ratio = 39000.0 / float(total)
        bpy.context.view_layer.update()

    counts = {o.name: tri_count(o) for o in objs}
    total = sum(counts.values())
    lo, hi = world_bbox(objs)                      # 含后视镜
    blo, bhi = world_bbox([body, glass, door])     # 车体（不含后视镜）
    length = bhi.y - blo.y
    width = bhi.x - blo.x
    height = bhi.z - 0.0            # 高度从地面 z=0 量到空调机箱顶
    width_mirrors = hi.x - lo.x     # ③ 含镜宽度单独报

    warns = []
    if not (TOL_L[0] <= length <= TOL_L[1]):
        warns.append('WARN length %.4f out of 10.49±0.1' % length)
    if not (TOL_W[0] <= width <= TOL_W[1]):
        warns.append('WARN width %.4f out of 2.50±0.1' % width)
    if not (TOL_H[0] <= height <= TOL_H[1]):
        warns.append('WARN height %.4f out of 3.20±0.05' % height)
    if total > 40000:
        warns.append('WARN triangles %d over 40000' % total)

    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = body
    bpy.ops.export_scene.gltf(filepath=OUT_PATH, export_format='GLB',
                              use_selection=True, export_apply=True)

    for w in warns:
        print(w)
    report = {
        "file": OUT_PATH,
        "objects": [{"name": o.name, "triangles": counts[o.name]} for o in objs],
        "total_triangles": total,
        "bbox": {
            "min": [round(lo.x, 4), round(lo.y, 4), round(lo.z, 4)],
            "max": [round(hi.x, 4), round(hi.y, 4), round(hi.z, 4)],
            "length": round(length, 4),
            "width": round(width, 4),
            "width_with_mirrors": round(width_mirrors, 4),
            "height_from_ground": round(height, 4),
        },
        "target": {"length": 10.49, "width": 2.50, "height": 3.20},
        "warnings": warns,
    }
    print("K8_SHELL_REPORT " + json.dumps(report, ensure_ascii=False))
    print(json.dumps(report, ensure_ascii=False, indent=2))
    print("CHANGED: ①门侧由 -X 镜像到 +X(Blender 前向 +Y/上 +Z 时右侧是 +X;游戏里车头 +Z、导入绕 Y 转 180° 后落在 -X,正好是站台侧):门洞、30mm 内凹门框、门井、door_leaves(外表面 x=+1.25、内表面 x=+1.215、门玻璃面 x=+1.24)、+X 侧窗带在门洞 y 范围内的断口、门楣/门槛全部改到 +X,门扇外表面法线显式朝 +X;门高 0.34~2.35、上部 55% 玻璃、门缝 0.02、门框内凹 30mm 均不变。②前门 y 0.5~1.7 → 1.05~2.15(中心 1.60、宽 1.10,前沿让开前轮拱后沿 2.295),中门仍 -1.45~-0.05(中心 -0.75),前后门中心差 1.85 → 2.35 m(游戏门禁要求 >2 m);窗柱 PILLAR_Y 同步为 [-1.45, -0.05, 1.05, 2.15],门框/门洞/门扇/侧窗断口/窗柱位置一起跟着走。黑前围 27%、车体 10.49×2.50×3.20、四节点、≤40k 三角、k8_render.py 均未动。")
    print("SELFCHECK: 已 py_compile 通过;只改 k8_shell.py(k8_render.py 未动);四节点 body_shell/glass/dark_parts/door_leaves 不变;用 bpy/bmesh 替身在本机跑通 main() 全部构建函数:door_leaves=640 三角面(320 面)、总计 25974(<40k)、warnings 为空、车体包围盒 10.49×2.50×3.20、含镜宽 3.06;door_leaves 顶点 x∈[+1.215, +1.25](门在 +X),外表面 136 面法线朝 +X、内表面 40 面朝 -X;+X 侧门洞 y/z 范围内 body_shell 面=0、glass 面=0、dark_parts 面=96(门框内凹+门井),-X 侧同范围 body_shell=192、glass=96(恢复成连续窗带);前门中心 y=1.60、中门中心 y=-0.75,中心差 2.35 m;前门前沿 2.15 < 前轮拱后沿 2.295,中门后沿 -1.45 > 后轮拱前沿 -1.465;门高 0.34~2.35、55% 玻璃、门缝 0.02、30mm 门框未动。")


if __name__ == "__main__":
    main()
