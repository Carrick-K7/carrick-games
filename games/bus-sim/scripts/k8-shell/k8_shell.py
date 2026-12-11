# -*- coding: utf-8 -*-
"""
k8_shell.py — 深圳 K8 (CK6100LGEV2) 公交静态外壳程序化生成（Blender 5.2 LTS / 无头运行）
====================================================================================
生成内容：车身外壳（青绿车身 / 黑色车窗带 / 蓝色边带 / 白色车顶 + 车头三块贴片 + 车尾蓝色顶带）
+ 玻璃（侧窗带 / 前后风挡 / 后视镜片）+ 深色件（窗框收边 / 门框 / 轮拱内衬 / 底架 / 灯座 / 格栅 /
后视镜 / 雨刷 / 门槛板）+ 车门扇（双扇对开内摆门：下部青绿门板 + 上部玻璃）。
不含车轮、内饰、文字贴花、灯与线路牌屏——这些由游戏里的程序化车提供（灯实例、光晕、贴花）。

本版（v10）按 0.9.x 真实化 Phase 2-1…2-6 之后的程序化车重做（只动本文件）：
* 车高 3.15：Z_ROOF 2.98、Z_TOP 3.15；侧窗带 1.54–2.58（上下各 5 cm 黑色窗框），蓝色边带 2.58–2.68，
  白色车顶；车头额部与车尾顶的蓝色从 2.73 起，并包住车顶前后端各 0.30 m。
* 裙边下沿 0.24；前后悬长里沿 9° 切线（+3 mm 余量）上收；保险杠下沿就是切线高度；底架是随切线走的
  深色棱柱。
* 轮径 0.9565（半径 0.47825）、轮拱开口 1.186（半径 0.593），开口是「直边 + 半圆」的 U 形，
  衬板在 |x| = 1.19（与程序化车同位置）。
* 门位对齐程序化车：前门 y 3.60–4.70（中心 4.15、宽 1.10），中门 y −1.375–−0.025（中心 −0.70、
  宽 1.35），门洞 z 0.34–2.34。
* 前后封板平面在 HALF_L − 0.002（5.243），贴片凸出 2 mm 到 5.245，灯座凸出 1 mm 到 5.244：
  程序化灯实例（外表面 5.242–5.245）正好露在灯座外面 1 mm。
* 壳不建灯、不建线路牌屏、不建内部暗箱：玻璃在游戏里是半透明的，车厢内饰由程序化车提供；
  漆面在游戏里按双面渲染（单层蒙皮）。

坐标约定（重要）
----------------
* Blender 侧：Z-up，单位米；车头朝 +Y，**右侧（靠路缘 / 站台一侧）是 +X**，原点在车中心地面。
  总长 10.49 沿 Y，总宽 2.50 沿 X，总高 3.15 从地面 z=0 量到车顶空调罩顶面。
* glTF / Three.js 侧：导出后 Y-up，Blender +Y → glTF -Z，即车头朝 -Z。
  在 Three.js 里加载后请把模型绕 Y 轴旋转 180°（rotation.y = Math.PI），
  车头才会朝向 +Z；转完之后 Blender 的 +X（门侧）落在游戏坐标的 -X，正好是车头 +Z 时的右侧。

运行：
    blender -b --factory-startup --python k8_shell.py
输出：
    <脚本所在目录>/k8-shell.glb，并在 stdout 打印 JSON 报告（三角面 / 包围盒 / 接近离去角 / warnings）
"""

import bpy
import bmesh
import math
import os
import json
from mathutils import Vector
from mathutils.geometry import tessellate_polygon

# ----------------------------------------------------------------------------
# 参数（与 games/bus-sim/src/bus-model.ts 的程序化车逐项对齐）
# ----------------------------------------------------------------------------
HALF_L = 10.49 / 2.0          # 半长（+Y 车头）；公告 10490 mm
HW = 2.50 / 2.0               # 半宽（+X 是车门侧 / 靠路缘一侧）；公告 2500 mm
CAP_Y = HALF_L - 0.002        # 前后封板平面 5.243（贴片再凸出 2 mm 到 5.245）
R_PLAN = 0.10                 # 平面转角半径（平面段到 |x| = 1.15，程序化灯 x ≤ 1.10 落在平面段内）
BAND_Y = CAP_Y - R_PLAN       # 侧围平直段端点 5.143
CAP_HW = HW - R_PLAN

Z_SKIRT = 0.24                # 裙边离地间隙（厂家资料）
Z_THRESHOLD = 0.34            # 门槛 / 一级踏步
Z_BELT = 1.09                 # 裙边与腰带分界
WIN_Z0 = 1.54                 # 侧窗带下沿
WIN_Z1 = 2.58                 # 侧窗带上沿
FRAME_H = 0.05                # 上下黑色窗框
Z_RAIL = 2.68                 # 蓝色边带上沿
Z_FOREHEAD = 2.73             # 车头额部 / 车尾顶蓝色下沿
Z_ROOF = 2.98                 # 车顶漆面顶
ROOF_R = 0.10                 # 车顶侧缘 / 前后缘圆角
Z_ARC0 = Z_ROOF - ROOF_R      # 侧围与车顶圆弧切点 2.88
Z_TOP = 3.15                  # 空调罩顶（公告 3150 mm）
ROOF_BLUE_LEN = 0.30          # 车顶前后端蓝色包边长度
ROOF_BLUE_Y = CAP_Y - ROOF_BLUE_LEN

AXLE_F = 2.915
AXLE_R = -2.085
WHEEL_R = 0.47825             # 公告轮胎 275/70R22.5 名义外径 0.9565 / 2
ARCH_R = 0.593                # 轮拱开口 1.186 / 2
ARCH_ZC = WHEEL_R             # 轮心高
ARCH_N = 16
ANGLE_DEG = 9.0               # 公告接近角 / 离去角
MARGIN = 0.003                # 悬长下沿比切线高 3 mm（与程序化车同一余量）
LINER_X = 1.19                # 轮拱衬板（程序化车同位置）
LINER_HOLE_R = WHEEL_R * math.cos(math.pi / 20.0)   # high 档轮胎多边形（20 段）的内切圆

DOOR_Z = (0.34, 2.34)         # 门洞 0.34–2.34（门洞净高 2.0）
DOORS = [(3.60, 4.70), (-1.375, -0.025)]   # 前门（中心 4.15、宽 1.10）/ 中门（中心 −0.70、宽 1.35）
JAMB_W = 0.05                 # 门框立柱宽
LEAF_GAP = 0.02               # 门扇↔门洞、门扇↔门扇
LEAF_OUTER_X = 1.24           # 门扇外表面（比墙面内收 10 mm）
DOOR_LEAF_T = 0.035
DOOR_FRAME_W = 0.04
DOOR_GLASS_INSET = 0.01
LEAF_GLASS_Z0 = 1.08          # 门玻璃下沿（程序化车门叶：门板到 1.08）

PILLAR_W = 0.10
PILLAR_Y = [-4.00, -2.70, -1.375, -0.025, 1.20, 2.40, 3.60, 4.70]
A_PILLAR_Y0 = 4.75
REAR_EDGE_W = 0.07
SIDE_GLASS_INSET = 0.008
N_ARC = 5
N_CORNER = 5
N_BOTTOM = 24
ROOF_T = [0.92, 0.60, 0.30, 0.0]
MAX_GAP = 0.60

# 车头下围顶边（干线巴士涂装；与 bus-model.ts 的 K8_TRUNK_FRONT 同一组推定值）
TRUNK_HW = 1.23
VALLEY = 1.07
DOME_HW = 0.64
DOME_TOP = 1.27
WING_TOP = 1.66
PINSTRIPE = 0.02
APRON_BOTTOM = 0.95

WS_HW = 1.10                  # 前挡玻璃半宽
WS_TOP = 2.565                # 前挡玻璃上沿
WS_R = 0.11
WS_BOTTOM = 1.475             # 前挡玻璃下沿
WS_OPEN_HW = 1.13             # 窗罩开口
WS_OPEN_TOP = 2.60
WS_OPEN_R = 0.12
WS_OPEN_BOTTOM = 1.44
WS_CENTER_Y = 5.16            # 玻璃中心（程序化车：z 5.16 / y 2.02）
WS_CENTER_Z = 2.02
WS_RAKE_DEG = 8.0

REAR_WIN_HW = 0.99
REAR_WIN_TOP = 2.59
REAR_WIN_BOTTOM = 1.61
REAR_WIN_R = 0.13
REAR_OPEN_HW = 1.05
REAR_OPEN_TOP = 2.63
REAR_OPEN_BOTTOM = 1.57
REAR_OPEN_R = 0.13
REAR_WIN_Y = -5.21

# 截面行：裙边 3 行（下沿 / 门槛 / 腰带分界）+ 腰带以上 9 行 + 车顶圆弧 N_ARC 行 + 车顶平面 4 行
SKIRT_ROWS = [Z_SKIRT, Z_THRESHOLD, Z_BELT]
UPPER_ROWS = [1.52, WIN_Z0, WIN_Z0 + FRAME_H, DOOR_Z[1], WIN_Z1 - FRAME_H, WIN_Z1, Z_RAIL, Z_FOREHEAD, Z_ARC0]
# band h0 = 第 h0 行 → 第 h0+1 行（行表：0.24 / 0.34 / 1.09 / 1.52 / 1.54 / 1.59 / 2.34 / 2.53 / 2.58 / 2.68 / 2.73 / 2.88）
J_THRESH = 0      # 0.24 裙边下沿
J_BELT = 2        # 1.09–1.52 腰带（青绿）
J_PIN = 3         # 1.52–1.54 白色细线带（车头转角上是白的）
J_W = 4           # 1.54–1.59 窗带下框（黑）
J_G0 = 5          # 1.59–2.34 玻璃带下半
J_DOOR_TOP = 6    # 2.34–2.53 玻璃带上半；门洞挖到这一行
J_G1 = 7          # 2.53–2.58 窗带上框（黑）
J_RAIL = 8        # 2.58–2.68 蓝色边带
J_FORE = 10       # 2.73 额部 / 车尾顶蓝色下沿
J_ARC0 = 11       # 2.88 车顶圆弧起点

# 材质槽下标
MAT_TEAL, MAT_BLACK, MAT_RAIL, MAT_WHITE, MAT_AC, MAT_AC_TOP = 0, 1, 2, 3, 4, 5
MAT_DARK, MAT_STEEL = 0, 1
MAT_GLASS, MAT_MIRROR = 0, 1
MAT_LEAF_PAINT, MAT_LEAF_DARK, MAT_LEAF_GLASS = 0, 1, 2

# 车顶设备（与程序化车同一组尺寸）
UNIT_ROOF_T = [0.6, 0.0]
UNIT_CAP_T = [1.0, 0.6, 0.0, -0.6, -1.0]
AC_LOWER = dict(x0=0.0, y0=-3.15, y1=0.05, hw=0.975, z0=2.97, z1=3.11, r=0.05, rplan=0.05, rside=0.05, narc=3)
AC_UPPER = dict(x0=0.0, y0=-2.85, y1=-0.25, hw=0.86, z0=3.10, z1=Z_TOP, r=0.01, rplan=0.01, rside=0.01, narc=2)
FRONT_UNIT = dict(x0=0.0, y0=1.15, y1=3.15, hw=0.85, z0=2.97, z1=3.10, r=0.05, rplan=0.05, rside=0.05, narc=3)
HATCH = dict(x0=0.0, y0=3.79, y1=4.51, hw=0.36, z0=2.97, z1=3.00, r=0.02, rplan=0.02, rside=0.02, narc=2)
MIRROR_HEAD = dict(hw=0.08, y0=4.68, y1=4.96, z0=2.20, z1=2.60, r=0.05, rplan=0.05, rside=0.05, narc=3)

TOL_L = (10.47, 10.51)
TOL_W = (2.48, 2.52)
TOL_H = (3.13, 3.17)

HERE = os.path.dirname(os.path.abspath(__file__))
OUT_PATH = os.path.join(HERE, "k8-shell.glb")


# ----------------------------------------------------------------------------
# 下沿 / 车头下围顶边
# ----------------------------------------------------------------------------
def overhang_limit(d):
    """与轮胎相切、与地面成 ANGLE_DEG 的直线在距车轴 d 处的离地高度。"""
    rad = math.radians(ANGLE_DEG)
    return math.tan(rad) * d - WHEEL_R * (1.0 / math.cos(rad) - 1.0)


def overhang_flat_reach():
    """裙边平直段（0.24）最多能伸到离车轴多远。"""
    rad = math.radians(ANGLE_DEG)
    return (Z_SKIRT - MARGIN + WHEEL_R * (1.0 / math.cos(rad) - 1.0)) / math.tan(rad)


def skirt_bottom(y):
    z = Z_SKIRT
    if y > AXLE_F:
        z = max(z, overhang_limit(y - AXLE_F) + MARGIN)
    if y < AXLE_R:
        z = max(z, overhang_limit(AXLE_R - y) + MARGIN)
    return z


def body_bottom(y):
    """侧围下沿：轮拱处是「直边 + 半圆」的 U 形（轮心以下直边、以上半圆），其余走 9° 切线。"""
    for yc in (AXLE_F, AXLE_R):
        dy = abs(y - yc)
        if dy <= ARCH_R + 1e-9:
            return max(skirt_bottom(y), ARCH_ZC + math.sqrt(max(0.0, ARCH_R * ARCH_R - dy * dy)))
    return skirt_bottom(y)


def trunk_boundary(x):
    """车头下围顶边高度：中央穹顶（半椭圆）+ 两侧翼（从谷底向外升到 A 柱下）。"""
    ax = min(abs(x), TRUNK_HW)
    if ax <= DOME_HW:
        return VALLEY + (DOME_TOP - VALLEY) * math.cos(math.asin(ax / DOME_HW))
    t = (ax - DOME_HW) / (TRUNK_HW - DOME_HW)
    return VALLEY + (WING_TOP - VALLEY) * t ** 0.55


def trunk_boundary_points(n=24):
    """顶边折线，从 x = −CAP_HW 到 +CAP_HW（共 2n+1 点，中点 x = 0）。"""
    right = []
    for k in range(0, n + 1):
        a = (k / n) * math.pi / 2.0
        right.append((DOME_HW * math.sin(a), VALLEY + (DOME_TOP - VALLEY) * math.cos(a)))
    t_end = math.sqrt((CAP_HW - DOME_HW) / (TRUNK_HW - DOME_HW))
    for k in range(1, n + 1):
        t = t_end * k / n
        x = CAP_HW if k == n else DOME_HW + (TRUNK_HW - DOME_HW) * t * t
        right.append((x, VALLEY + (WING_TOP - VALLEY) * t ** 1.1))
    left = [(-x, z) for (x, z) in reversed(right[:-1])]
    return left + right


def trunk_lower(pts, distance):
    """折线向青绿一侧（下方）偏移 distance；两端保持竖直边，尖角处取两侧法线的平均。"""
    def normal(a, b):
        dx, dz = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(dx, dz) or 1.0
        return (-dz / ln, dx / ln)

    out = []
    n = len(pts)
    for i, p in enumerate(pts):
        if i == 0 or i == n - 1:
            out.append((p[0], p[1] - distance))
            continue
        bx, bz = normal(pts[i - 1], p)
        ax, az = normal(p, pts[i + 1])
        nx, nz = bx + ax, bz + az
        ln = math.hypot(nx, nz) or 1.0
        out.append((p[0] - distance * nx / ln, p[1] - distance * nz / ln))
    return out


def wing_top(y):
    """侧围「腰带顶 / 窗带下沿」高度：侧围平直段是 1.54；车头转角上跟着下围顶边（翼尖）走。"""
    if y <= BAND_Y - 1e-6:
        return WIN_Z0
    d = min(y - BAND_Y, R_PLAN)
    x = HW - R_PLAN + math.sqrt(max(0.0, R_PLAN * R_PLAN - d * d))
    return trunk_boundary(x)


# ----------------------------------------------------------------------------
# 截面 / 站位
# ----------------------------------------------------------------------------
def body_section(y):
    """返回 (hw, ztop, rows[(dx, z)], j_top, zgeo)。半截面为 +X 侧，裙边 → 车顶中线。"""
    ay = abs(y)
    d1 = ay - BAND_Y
    hw = HW
    if d1 > 0.0:
        d1 = min(d1, R_PLAN)
        hw = HW - R_PLAN + math.sqrt(max(0.0, R_PLAN * R_PLAN - d1 * d1))
    d2 = ay - (CAP_Y - ROOF_R)
    ztop = Z_ROOF
    if d2 > 0.0:
        d2 = min(d2, ROOF_R)
        ztop = Z_ARC0 + math.sqrt(max(0.0, ROOF_R * ROOF_R - d2 * d2))
    zb = body_bottom(y)
    wt = wing_top(y)
    aeff = ROOF_R * hw / HW
    rows, zgeo = [], []
    for z in SKIRT_ROWS:
        rows.append((0.0, z))
        zgeo.append(zb + (z - Z_SKIRT) * (Z_BELT - zb) / (Z_BELT - Z_SKIRT))
    for z in UPPER_ROWS:
        rows.append((0.0, z))
        if z == 1.52:
            zgeo.append(wt - PINSTRIPE)
        elif z == WIN_Z0:
            zgeo.append(wt)
        elif z == WIN_Z0 + FRAME_H:
            zgeo.append(wt + FRAME_H)
        else:
            zgeo.append(z)
    for k in range(1, N_ARC + 1):
        phi = math.radians(90.0 * k / N_ARC)
        zz = Z_ARC0 + (ztop - Z_ARC0) * math.sin(phi)
        rows.append((aeff * (1.0 - math.cos(phi)), zz))
        zgeo.append(zz)
    for t in ROOF_T:
        rows.append((hw - (hw - aeff) * t, ztop))
        zgeo.append(ztop)
    j_top = len(rows) - 1        # 车顶中线下标：必须把车顶平面 4 行算进去（否则左右镜像与材质带全错位）
    return hw, ztop, rows, j_top, zgeo


def body_loop(y):
    hw, ztop, rows, j_top, zgeo = body_section(y)
    pts = [(hw - rows[j][0], y, zgeo[j]) for j in range(len(rows))]
    pts += [(-(hw - rows[j][0]), y, zgeo[j]) for j in reversed(range(len(rows) - 1))]
    return pts, j_top, hw, rows, zgeo


def build_stations():
    req = [CAP_Y, -CAP_Y]
    for k in range(0, 7):                       # 前后围平面转角（15° 一段）
        y = BAND_Y + R_PLAN * math.cos(math.radians(15.0 * k))
        req += [y, -y]
    req += [BAND_Y - 0.002, -(BAND_Y - 0.002)]  # 翼尖在转角末端落回 1.54
    req += [ROOF_BLUE_Y, -ROOF_BLUE_Y]
    for c in PILLAR_Y:
        req += [c - PILLAR_W / 2.0, c + PILLAR_W / 2.0]
    req += [A_PILLAR_Y0, -BAND_Y + REAR_EDGE_W]
    for (ya, yb) in DOORS:
        req += [ya, yb]
    for yc in (AXLE_F, AXLE_R):                 # 轮拱：直边（±R 外 2 mm 处仍是裙边）+ 半圆
        req += [yc - ARCH_R - 0.002, yc - ARCH_R, yc + ARCH_R, yc + ARCH_R + 0.002]
        for k in range(1, ARCH_N):
            req.append(yc + ARCH_R * math.cos(math.pi * k / ARCH_N))
    reach = overhang_flat_reach()
    req += [AXLE_F + reach, AXLE_R - reach]     # 9° 切线折点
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


def span_in(y0, y1, spans):
    for (ya, yb) in spans:
        if y0 >= ya - 1e-6 and y1 <= yb + 1e-6:
            return True
    return False


def span_kind(y0, y1):
    if y0 >= BAND_Y - 1e-6:
        return 'front_arc'
    if y1 <= -BAND_Y + 1e-6:
        return 'rear_arc'
    return 'side'


def band_panes(door_side):
    """侧窗带按窗柱切成玻璃分片；门侧跳过落在门洞里的分片。"""
    panes = []
    lo = -BAND_Y + REAR_EDGE_W
    for c in sorted(PILLAR_Y):
        panes.append((lo, c - PILLAR_W / 2.0))
        lo = c + PILLAR_W / 2.0
    panes.append((lo, A_PILLAR_Y0))
    out = [(a, b) for (a, b) in panes if b - a > 1e-6]
    if door_side:
        out = [(a, b) for (a, b) in out
               if not any(a < d1 - 1e-9 and b > d0 + 1e-9 for (d0, d1) in DOORS)]
    return out


def cap_r(loop, j):
    p = loop[0][j]
    return (p[0], p[2])


def cap_l(loop, j):
    p = loop[0][2 * loop[1] - j]      # 截面环的左半边本身就是负 x，不能再取负
    return (p[0], p[2])


def window_outline(hw, z_top, r_top, bottom_fn, n_arc=N_CORNER, n_bottom=N_BOTTOM):
    """风挡轮廓（x–z）：右边自下而上 → 右上圆角 → 上缘中点 → 左上圆角 → 左边 → 下缘折线。"""
    pts = [(hw, bottom_fn(hw))]
    cx, cz = hw - r_top, z_top - r_top
    for k in range(0, n_arc + 1):
        a = math.radians(90.0 * k / n_arc)
        pts.append((cx + r_top * math.cos(a), cz + r_top * math.sin(a)))
    pts.append((0.0, z_top))
    cx, cz = -hw + r_top, z_top - r_top
    for k in range(0, n_arc + 1):
        a = math.radians(90.0 + 90.0 * k / n_arc)
        pts.append((cx + r_top * math.cos(a), cz + r_top * math.sin(a)))
    pts.append((-hw, bottom_fn(-hw)))
    for k in range(1, n_bottom):
        x = -hw + 2.0 * hw * k / n_bottom
        pts.append((x, bottom_fn(x)))
    return pts


def corner_lift(x, hw, r):
    """圆角矩形下缘在 |x| 处的抬升（两端是半径 r 的圆角）。"""
    ax = abs(x)
    if ax <= hw - r:
        return 0.0
    dx = min(ax - (hw - r), r)
    return r - math.sqrt(max(0.0, r * r - dx * dx))


# ----------------------------------------------------------------------------
# 网格工具
# ----------------------------------------------------------------------------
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
    """按点建面并显式定向。"""
    uniq = []
    for p in pts:
        pv = Vector(p)
        if all((pv - Vector(q)).length > 1e-6 for q in uniq):
            uniq.append(p)
    if len(uniq) < 3:
        return None
    return add_face_v(bm, [bm.verts.new(p) for p in uniq], out, mat)


def add_poly3(bm, loops, out, mat=0):
    """平面多边形（含洞）三角化后建面；loops = [loop, ...]，每个 loop 是 3D 点列表。"""
    n = Vector(out).normalized()
    clean = []
    for lp in loops:                      # 去掉相邻重复点与首尾重复点（scanfill 不接受零长边）
        pts = []
        for p in lp:
            if not pts or (Vector(p) - Vector(pts[-1])).length > 1e-7:
                pts.append(p)
        if len(pts) > 1 and (Vector(pts[0]) - Vector(pts[-1])).length <= 1e-7:
            pts.pop()
        if len(pts) >= 3:
            clean.append(pts)
    loops = clean
    if not loops:
        return 0
    ref = Vector((0.0, 0.0, 1.0)) if abs(n.z) < 0.9 else Vector((1.0, 0.0, 0.0))
    u = n.cross(ref).normalized()
    v = n.cross(u).normalized()
    flat3 = [p for lp in loops for p in lp]
    vecs = [[Vector((Vector(p).dot(u), Vector(p).dot(v))) for p in lp] for lp in loops]
    try:
        tris = tessellate_polygon(vecs)
    except Exception as exc:
        print('WARN tessellate_polygon failed: %s' % exc)
        return 0
    made = 0
    for tri in tris:
        a, b, c = (flat3[i] for i in tri)
        va, vb, vc = Vector(a), Vector(b), Vector(c)
        if (vb - va).cross(vc - va).length < 2e-9:
            continue
        add_face_dir(bm, (a, b, c), tuple(n), mat)
        made += 1
    return made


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


def add_oriented_box(bm, c, d, w, n, hd, hw_, hn, mat=0):
    """任意朝向的长方体：中心 c，三个轴向 d / w / n，半长 hd / hw_ / hn。"""
    c, d, w, n = Vector(c), Vector(d).normalized(), Vector(w).normalized(), Vector(n).normalized()

    def P(sd, sw, sn):
        return tuple(c + d * (sd * hd) + w * (sw * hw_) + n * (sn * hn))

    add_face_dir(bm, (P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1)), tuple(n), mat)
    add_face_dir(bm, (P(-1, -1, -1), P(1, -1, -1), P(1, 1, -1), P(-1, 1, -1)), tuple(-n), mat)
    add_face_dir(bm, (P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1)), tuple(d), mat)
    add_face_dir(bm, (P(-1, -1, -1), P(-1, 1, -1), P(-1, 1, 1), P(-1, -1, 1)), tuple(-d), mat)
    add_face_dir(bm, (P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1)), tuple(w), mat)
    add_face_dir(bm, (P(-1, -1, -1), P(1, -1, -1), P(1, -1, 1), P(-1, -1, 1)), tuple(-w), mat)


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


def weld(bm):
    bmesh.ops.remove_doubles(bm, verts=list(bm.verts), dist=1e-5)


# ----------------------------------------------------------------------------
# 车身扫掠 + 侧窗 + 门洞 + 轮拱 + 底架
# ----------------------------------------------------------------------------
def build_body(bm_body, bm_glass, bm_dark, stations, loops):
    n_st = len(stations)
    m = loops[0][1]
    n_loop = 2 * m + 1
    panes = {True: band_panes(True), False: band_panes(False)}
    grid = [[bm_body.verts.new(p) for p in loops[i][0]] for i in range(n_st)]

    for i in range(n_st - 1):
        y0, y1 = stations[i], stations[i + 1]
        kind = span_kind(y0, y1)
        roof_blue = (y0 >= ROOF_BLUE_Y - 1e-6) or (y1 <= -ROOF_BLUE_Y + 1e-6)
        for j in range(n_loop - 1):
            h0 = j if j < m else 2 * m - j - 1
            door_side = j < m                      # +X 侧（右侧 / 站台侧，有车门）
            quad = (grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])
            if door_side and kind == 'side' and span_in(y0, y1, DOORS) and J_THRESH <= h0 < J_DOOR_TOP:
                continue                           # 门洞
            if kind == 'side' and h0 in (J_G0, J_DOOR_TOP) and span_in(y0, y1, panes[door_side]):
                continue                           # 侧窗玻璃分片
            if h0 <= J_BELT:
                mat = MAT_TEAL
            elif h0 == J_PIN:
                mat = MAT_WHITE if kind == 'front_arc' else MAT_TEAL
            elif h0 in (J_W, J_G0, J_DOOR_TOP, J_G1):
                mat = MAT_BLACK
            elif h0 == J_RAIL:
                mat = MAT_RAIL
            else:
                mat = MAT_RAIL if roof_blue else MAT_WHITE
            try:
                f = bm_body.faces.new(quad)
                f.material_index = mat
            except ValueError:
                pass

    for side, key in ((1.0, True), (-1.0, False)):
        for (ya, yb) in panes[key]:
            side_window(bm_dark, bm_glass, ya, yb, side)
    for (ya, yb) in DOORS:
        door_opening(bm_dark, ya, yb)
    for yc in (AXLE_F, AXLE_R):
        for side in (1.0, -1.0):
            build_arch(bm_dark, yc, side)
    build_underframe(bm_dark)


def side_window(bm_dark, bm_glass, ya, yb, side):
    """侧窗带玻璃分片：四周内凹 8 mm 收边 + 玻璃面。"""
    z0, z1 = WIN_Z0 + FRAME_H, WIN_Z1 - FRAME_H
    xo, xi = side * HW, side * (HW - SIDE_GLASS_INSET)
    add_face_dir(bm_glass, ((xi, ya, z0), (xi, yb, z0), (xi, yb, z1), (xi, ya, z1)), (side, 0.0, 0.0), MAT_GLASS)
    add_face_dir(bm_dark, ((xo, ya, z0), (xo, yb, z0), (xi, yb, z0), (xi, ya, z0)), (0.0, 0.0, 1.0), MAT_DARK)
    add_face_dir(bm_dark, ((xo, ya, z1), (xo, yb, z1), (xi, yb, z1), (xi, ya, z1)), (0.0, 0.0, -1.0), MAT_DARK)
    add_face_dir(bm_dark, ((xo, ya, z0), (xo, ya, z1), (xi, ya, z1), (xi, ya, z0)), (0.0, 1.0, 0.0), MAT_DARK)
    add_face_dir(bm_dark, ((xo, yb, z0), (xo, yb, z1), (xi, yb, z1), (xi, yb, z0)), (0.0, -1.0, 0.0), MAT_DARK)


def door_opening(bm_dark, ya, yb):
    """+X 侧门洞：两侧门框立柱 + 门楣底面 + 不锈钢门槛板（外侧面与裙边共面，省掉）。"""
    xo, xj = HW, HW - 0.08
    z0, z1 = DOOR_Z
    for (y0, y1) in ((ya, ya + JAMB_W), (yb - JAMB_W, yb)):
        add_box(bm_dark, (xj, y0, z0), (xo, y1, z1), MAT_DARK)
    add_face_dir(bm_dark, ((xj, ya, z1), (xo, ya, z1), (xo, yb, z1), (xj, yb, z1)), (0.0, 0.0, -1.0), MAT_DARK)
    xs, za, zb = 0.91, z0 - 0.04, z0
    add_face_dir(bm_dark, ((xs, ya, zb), (xo, ya, zb), (xo, yb, zb), (xs, yb, zb)), (0.0, 0.0, 1.0), MAT_STEEL)
    add_face_dir(bm_dark, ((xs, ya, za), (xo, ya, za), (xo, yb, za), (xs, yb, za)), (0.0, 0.0, -1.0), MAT_STEEL)
    add_face_dir(bm_dark, ((xs, ya, za), (xs, yb, za), (xs, yb, zb), (xs, ya, zb)), (-1.0, 0.0, 0.0), MAT_STEEL)
    add_face_dir(bm_dark, ((xs, ya, za), (xo, ya, za), (xo, ya, zb), (xs, ya, zb)), (0.0, -1.0, 0.0), MAT_STEEL)
    add_face_dir(bm_dark, ((xs, yb, za), (xo, yb, za), (xo, yb, zb), (xs, yb, zb)), (0.0, 1.0, 0.0), MAT_STEEL)


def build_arch(bm_dark, yc, side):
    """轮拱：开口四周 6 cm 深的收边（墙面 → 衬板）+ U 形衬板（挖掉轮胎多边形的内切圆）。"""
    xo, xl = side * HW, side * LINER_X
    arc = [(yc + ARCH_R * math.cos(math.pi - math.pi * k / ARCH_N),
            ARCH_ZC + ARCH_R * math.sin(math.pi * k / ARCH_N)) for k in range(0, ARCH_N + 1)]
    pts = [(yc - ARCH_R, Z_SKIRT)] + arc + [(yc + ARCH_R, Z_SKIRT)]
    for (a, b) in zip(pts[:-1], pts[1:]):
        out = (0.0, yc - 0.5 * (a[0] + b[0]), ARCH_ZC - 0.5 * (a[1] + b[1]))
        add_face_dir(bm_dark, ((xo, a[0], a[1]), (xo, b[0], b[1]), (xl, b[0], b[1]), (xl, a[0], a[1])), out, MAT_DARK)

    ro = ARCH_R + 0.01
    drop = ARCH_ZC - Z_SKIRT
    th0 = -math.asin(drop / LINER_HOLE_R)
    corner = math.atan2(-drop, ro)
    ths = sorted(set([th0, 0.5 * (th0 + corner), corner, 0.5 * corner, 0.0] +
                     [math.pi * k / ARCH_N for k in range(1, ARCH_N)] +
                     [math.pi, math.pi - 0.5 * corner, math.pi - corner, math.pi - 0.5 * (th0 + corner), math.pi - th0]))

    def r_out(th):
        if 0.0 <= th <= math.pi:
            return ro
        return min(ro / max(abs(math.cos(th)), 1e-9), drop / max(abs(math.sin(th)), 1e-9))

    def P(th, r):
        return (xl, yc + r * math.cos(th), ARCH_ZC + r * math.sin(th))

    for (t0, t1) in zip(ths[:-1], ths[1:]):
        add_face_dir(bm_dark, (P(t0, LINER_HOLE_R), P(t1, LINER_HOLE_R), P(t1, r_out(t1)), P(t0, r_out(t0))),
                     (side, 0.0, 0.0), MAT_DARK)


def build_underframe(bm_dark):
    """底架：|x| ≤ 0.9、y ±4.95、顶 0.60，下沿跟着 9° 切线走（与程序化车同一块）。"""
    xs, top = 0.9, 0.60
    ys = [-4.95, AXLE_R - overhang_flat_reach(), AXLE_F + overhang_flat_reach(), 4.95]
    zb = [skirt_bottom(y) for y in ys]
    for a in range(3):
        y0, y1, z0, z1 = ys[a], ys[a + 1], zb[a], zb[a + 1]
        add_face_dir(bm_dark, ((-xs, y0, z0), (xs, y0, z0), (xs, y1, z1), (-xs, y1, z1)), (0.0, 0.0, -1.0), MAT_DARK)
        add_face_dir(bm_dark, ((xs, y0, z0), (xs, y1, z1), (xs, y1, top), (xs, y0, top)), (1.0, 0.0, 0.0), MAT_DARK)
        add_face_dir(bm_dark, ((-xs, y0, z0), (-xs, y1, z1), (-xs, y1, top), (-xs, y0, top)), (-1.0, 0.0, 0.0), MAT_DARK)
    add_face_dir(bm_dark, ((-xs, ys[0], top), (xs, ys[0], top), (xs, ys[-1], top), (-xs, ys[-1], top)),
                 (0.0, 0.0, 1.0), MAT_DARK)
    add_face_dir(bm_dark, ((-xs, ys[0], zb[0]), (xs, ys[0], zb[0]), (xs, ys[0], top), (-xs, ys[0], top)),
                 (0.0, -1.0, 0.0), MAT_DARK)
    add_face_dir(bm_dark, ((-xs, ys[-1], zb[-1]), (xs, ys[-1], zb[-1]), (xs, ys[-1], top), (-xs, ys[-1], top)),
                 (0.0, 1.0, 0.0), MAT_DARK)


# ----------------------------------------------------------------------------
# 车头 / 车尾封板
# ----------------------------------------------------------------------------
def pane_y(z):
    """前挡玻璃平面：中心 (5.16, 2.02)，向后倾 8°。"""
    return WS_CENTER_Y - (z - WS_CENTER_Z) * math.tan(math.radians(WS_RAKE_DEG))


def reveal(bm_dark, opening, pane, y_open, y_pane, zc, out_y):
    """窗洞收边：开口轮廓 ↔ 玻璃轮廓逐点相连（法线朝洞内）。"""
    n = len(opening)
    for i in range(n):
        a, b = opening[i], opening[(i + 1) % n]
        pa, pb = pane[i], pane[(i + 1) % n]
        ya = y_pane(pa[1]) if callable(y_pane) else y_pane
        yb = y_pane(pb[1]) if callable(y_pane) else y_pane
        out = (-0.5 * (a[0] + b[0]), 0.0, zc - 0.5 * (a[1] + b[1]))
        add_face_dir(bm_dark, ((a[0], y_open, a[1]), (b[0], y_open, b[1]), (pb[0], yb, pb[1]), (pa[0], ya, pa[1])),
                     out, MAT_DARK)


def build_front(bm_body, bm_glass, bm_dark, loop):
    y = CAP_Y
    yp = CAP_Y + 0.002
    boundary = trunk_boundary_points()
    lower = trunk_lower(boundary, PINSTRIPE)
    mid = boundary[len(boundary) // 2]

    # 1) 下部青绿封板：保险杠下沿（切线高度）→ 下围顶边
    outer = ([cap_r(loop, j) for j in range(0, J_W + 1)] + list(reversed(boundary))[1:-1] +
             [cap_l(loop, j) for j in range(J_W, -1, -1)])
    add_poly3(bm_body, [[(x, y, z) for (x, z) in outer]], (0.0, 1.0, 0.0), MAT_TEAL)

    # 2) 黑色窗罩（带前挡开口）：开口下缘被下围顶边（两翼）切掉，左右两半各自三角化
    opening = window_outline(WS_OPEN_HW, WS_OPEN_TOP, WS_OPEN_R,
                             lambda x: max(WS_OPEN_BOTTOM, trunk_boundary(x)) + 0.001)
    i_r = 1 + (N_CORNER + 1)                 # 上缘中点
    i_l = i_r + 1 + (N_CORNER + 1)           # 左边下端
    i_b0 = i_l + 1                           # 下缘内部点起点
    i_bmid = i_b0 + N_BOTTOM // 2 - 1        # 下缘 x = 0 的点
    left_hole = opening[i_r:i_bmid + 1]
    right_hole = ([opening[i_r]] + list(reversed(opening[1:i_r])) + [opening[0]] +
                  list(reversed(opening[i_bmid + 1:])) + [opening[i_bmid]])
    left = ([cap_l(loop, j) for j in range(J_W, J_FORE + 1)] + [(0.0, Z_FOREHEAD)] + left_hole + [mid] +
            [p for p in reversed(boundary) if p[0] < -1e-9])
    right = ([cap_r(loop, j) for j in range(J_W, J_FORE + 1)] + [(0.0, Z_FOREHEAD)] + right_hole + [mid] +
             [p for p in boundary if p[0] > 1e-9])
    for poly in (left, right):
        add_poly3(bm_body, [[(x, y, z) for (x, z) in poly]], (0.0, 1.0, 0.0), MAT_BLACK)

    # 3) 额部蓝色边带（贴片，凸出 2 mm）
    #    封板顶边在 Z_ARC0（车顶前缘圆角落到封板平面），所以是一块矩形；共线点交给 scanfill 会得到零面积。
    add_face_dir(bm_body, ((-CAP_HW, yp, Z_FOREHEAD), (CAP_HW, yp, Z_FOREHEAD),
                           (CAP_HW, yp, Z_ARC0), (-CAP_HW, yp, Z_ARC0)), (0.0, 1.0, 0.0), MAT_RAIL)

    # 4) 青绿下围 + 白色细线（贴片，凸出 2 mm）
    apron = lower + [(CAP_HW, APRON_BOTTOM), (-CAP_HW, APRON_BOTTOM)]
    add_poly3(bm_body, [[(x, yp, z) for (x, z) in apron]], (0.0, 1.0, 0.0), MAT_TEAL)
    for i in range(len(boundary) - 1):
        add_face_dir(bm_body, ((boundary[i][0], yp, boundary[i][1]), (boundary[i + 1][0], yp, boundary[i + 1][1]),
                               (lower[i + 1][0], yp, lower[i + 1][1]), (lower[i][0], yp, lower[i][1])),
                     (0.0, 1.0, 0.0), MAT_WHITE)

    # 5) 前挡玻璃（后倾 8°）+ 收边
    pane = window_outline(WS_HW, WS_TOP, WS_R, lambda x: WS_BOTTOM + corner_lift(x, WS_HW, WS_R))
    reveal(bm_dark, opening, pane, y, pane_y, WS_CENTER_Z, 1.0)
    add_poly3(bm_glass, [[(x, pane_y(z), z) for (x, z) in pane]], (0.0, 1.0, 0.0), MAT_GLASS)

    # 6) 灯座（凸出 1 mm，程序化灯实例再露 1 mm）+ 格栅横条（凸出 2 mm）+ 雨刷
    for sgn in (1.0, -1.0):
        x0, x1 = sorted((sgn * 0.50, sgn * 1.14))
        pts = rounded_rect(x0, x1, 0.63, 0.89, 0.05)
        add_poly3(bm_dark, [[(x, y + 0.001, z) for (x, z) in pts]], (0.0, 1.0, 0.0), MAT_DARK)
    for gz in (0.60, 0.67, 0.74):
        add_face_dir(bm_dark, ((-0.65, yp, gz - 0.015), (0.65, yp, gz - 0.015), (0.65, yp, gz + 0.015),
                               (-0.65, yp, gz + 0.015)), (0.0, 1.0, 0.0), MAT_DARK)
    rake = math.radians(WS_RAKE_DEG)
    e_x = Vector((1.0, 0.0, 0.0))
    e_u = Vector((0.0, -math.sin(rake), math.cos(rake)))
    nrm = Vector((0.0, math.cos(rake), math.sin(rake)))
    for sgn in (1.0, -1.0):
        c = Vector((sgn * 0.55, pane_y(1.80), 1.80)) + nrm * 0.012   # 中心高 1.80：下端不越过前平面 5.245
        d = e_u * math.cos(0.48) - e_x * (sgn * math.sin(0.48))
        w = e_x * math.cos(0.48) + e_u * (sgn * math.sin(0.48))
        add_oriented_box(bm_dark, c, d, w, nrm, 0.24, 0.009, 0.009, MAT_DARK)


def rounded_rect(x0, x1, z0, z1, r, n=N_CORNER):
    """圆角矩形轮廓（x–z），逆时针。"""
    pts = []
    for (cx, cz, a0) in ((x1 - r, z0 + r, -90.0), (x1 - r, z1 - r, 0.0), (x0 + r, z1 - r, 90.0), (x0 + r, z0 + r, 180.0)):
        for k in range(n + 1):
            a = math.radians(a0 + 90.0 * k / n)
            pts.append((cx + r * math.cos(a), cz + r * math.sin(a)))
    return pts


def build_rear(bm_body, bm_glass, bm_dark, loop):
    y = -CAP_Y
    yp = y - 0.002
    j_top = loop[1]
    # 1) 整块青绿尾围（带后窗开口）
    outer = ([cap_r(loop, j) for j in range(0, j_top + 1)] +
             [cap_l(loop, j) for j in range(j_top - 1, -1, -1)])
    opening = window_outline(REAR_OPEN_HW, REAR_OPEN_TOP, REAR_OPEN_R,
                             lambda x: REAR_OPEN_BOTTOM + corner_lift(x, REAR_OPEN_HW, REAR_OPEN_R))
    add_poly3(bm_body, [[(x, y, z) for (x, z) in outer], [(x, y, z) for (x, z) in opening]], (0.0, -1.0, 0.0), MAT_TEAL)

    # 2) 顶部蓝色边带（贴片，凸出 2 mm）
    add_face_dir(bm_body, ((-CAP_HW, yp, Z_FOREHEAD), (CAP_HW, yp, Z_FOREHEAD),
                           (CAP_HW, yp, Z_ARC0), (-CAP_HW, yp, Z_ARC0)), (0.0, -1.0, 0.0), MAT_RAIL)

    # 3) 后窗玻璃 + 收边
    pane = window_outline(REAR_WIN_HW, REAR_WIN_TOP, REAR_WIN_R,
                          lambda x: REAR_WIN_BOTTOM + corner_lift(x, REAR_WIN_HW, REAR_WIN_R))
    reveal(bm_dark, opening, pane, y, REAR_WIN_Y, 0.5 * (REAR_OPEN_BOTTOM + REAR_OPEN_TOP), -1.0)
    add_poly3(bm_glass, [[(x, REAR_WIN_Y, z) for (x, z) in pane]], (0.0, -1.0, 0.0), MAT_GLASS)

    # 4) 灯座（凸出 1 mm）+ 格栅横条（凸出 1.5 mm）
    for sgn in (1.0, -1.0):
        x0, x1 = sorted((sgn * 0.76, sgn * 1.12))
        pts = rounded_rect(x0, x1, 0.63, 1.21, 0.05)
        add_poly3(bm_dark, [[(x, y - 0.001, z) for (x, z) in pts]], (0.0, -1.0, 0.0), MAT_DARK)
    for k in range(4):
        gz = 1.22 + 0.1 * k
        add_face_dir(bm_dark, ((-0.75, y - 0.0015, gz - 0.02), (0.75, y - 0.0015, gz - 0.02),
                               (0.75, y - 0.0015, gz + 0.02), (-0.75, y - 0.0015, gz + 0.02)),
                     (0.0, -1.0, 0.0), MAT_DARK)


# ----------------------------------------------------------------------------
# 车门扇
# ----------------------------------------------------------------------------
def door_leaves(bm_door):
    """+X 侧双扇对开内摆门：每个门洞两片实体门扇（外表面 x=1.24、内表面 x=1.205）。
    每扇：四周 0.04 深色门框 + 上部玻璃（外侧内凹 0.01）+ 下部青绿门板；闭合静帧，不含开合动画。
    内表面是门框环 + 内侧玻璃（不再整块封死）：门玻璃从车外能看进车厢，与程序化车门叶一致。"""
    xo = LEAF_OUTER_X
    xi = xo - DOOR_LEAF_T
    xg = xo - DOOR_GLASS_INSET
    z0 = DOOR_Z[0] + LEAF_GAP
    z1 = DOOR_Z[1] - LEAF_GAP
    fw = DOOR_FRAME_W
    zg0 = LEAF_GLASS_Z0
    zg1 = z1 - fw
    out, inn = (1.0, 0.0, 0.0), (-1.0, 0.0, 0.0)
    for (ya, yb) in DOORS:
        ym = 0.5 * (ya + yb)
        for (l0, l1) in ((ya + LEAF_GAP, ym - LEAF_GAP / 2.0), (ym + LEAF_GAP / 2.0, yb - LEAF_GAP)):
            a, b = l0 + fw, l1 - fw
            # 外表面：左右竖框 / 下横框 / 上横框（深色）+ 下部青绿门板 + 上部门玻璃
            add_face_dir(bm_door, ((xo, l0, z0), (xo, a, z0), (xo, a, z1), (xo, l0, z1)), out, MAT_LEAF_DARK)
            add_face_dir(bm_door, ((xo, b, z0), (xo, l1, z0), (xo, l1, z1), (xo, b, z1)), out, MAT_LEAF_DARK)
            add_face_dir(bm_door, ((xo, a, z0), (xo, b, z0), (xo, b, z0 + fw), (xo, a, z0 + fw)), out, MAT_LEAF_DARK)
            add_face_dir(bm_door, ((xo, a, zg1), (xo, b, zg1), (xo, b, z1), (xo, a, z1)), out, MAT_LEAF_DARK)
            add_face_dir(bm_door, ((xo, a, z0 + fw), (xo, b, z0 + fw), (xo, b, zg0), (xo, a, zg0)), out, MAT_LEAF_PAINT)
            add_face_dir(bm_door, ((xg, a, zg0), (xg, b, zg0), (xg, b, zg1), (xg, a, zg1)), out, MAT_LEAF_GLASS)
            # 玻璃内凹四壁
            add_face_dir(bm_door, ((xo, a, zg0), (xo, b, zg0), (xg, b, zg0), (xg, a, zg0)), (0.0, 0.0, 1.0), MAT_LEAF_DARK)
            add_face_dir(bm_door, ((xo, a, zg1), (xo, b, zg1), (xg, b, zg1), (xg, a, zg1)), (0.0, 0.0, -1.0), MAT_LEAF_DARK)
            add_face_dir(bm_door, ((xo, a, zg0), (xo, a, zg1), (xg, a, zg1), (xg, a, zg0)), (0.0, 1.0, 0.0), MAT_LEAF_DARK)
            add_face_dir(bm_door, ((xo, b, zg0), (xo, b, zg1), (xg, b, zg1), (xg, b, zg0)), (0.0, -1.0, 0.0), MAT_LEAF_DARK)
            # 门扇厚度：四边侧壁 + 内表面（门框环 + 下部青绿门板 + 内侧玻璃）
            add_face_dir(bm_door, ((xo, l0, z0), (xo, l1, z0), (xi, l1, z0), (xi, l0, z0)), (0.0, 0.0, -1.0), MAT_LEAF_DARK)
            add_face_dir(bm_door, ((xo, l0, z1), (xo, l1, z1), (xi, l1, z1), (xi, l0, z1)), (0.0, 0.0, 1.0), MAT_LEAF_DARK)
            add_face_dir(bm_door, ((xo, l0, z0), (xo, l0, z1), (xi, l0, z1), (xi, l0, z0)), (0.0, -1.0, 0.0), MAT_LEAF_DARK)
            add_face_dir(bm_door, ((xo, l1, z0), (xo, l1, z1), (xi, l1, z1), (xi, l1, z0)), (0.0, 1.0, 0.0), MAT_LEAF_DARK)
            add_face_dir(bm_door, ((xi, l0, z0), (xi, a, z0), (xi, a, z1), (xi, l0, z1)), inn, MAT_LEAF_DARK)
            add_face_dir(bm_door, ((xi, b, z0), (xi, l1, z0), (xi, l1, z1), (xi, b, z1)), inn, MAT_LEAF_DARK)
            add_face_dir(bm_door, ((xi, a, z0), (xi, b, z0), (xi, b, z0 + fw), (xi, a, z0 + fw)), inn, MAT_LEAF_DARK)
            add_face_dir(bm_door, ((xi, a, z0 + fw), (xi, b, z0 + fw), (xi, b, zg0), (xi, a, zg0)), inn, MAT_LEAF_PAINT)
            add_face_dir(bm_door, ((xi, a, zg1), (xi, b, zg1), (xi, b, z1), (xi, a, z1)), inn, MAT_LEAF_DARK)
            add_face_dir(bm_door, ((xi, a, zg0), (xi, b, zg0), (xi, b, zg1), (xi, a, zg1)), inn, MAT_LEAF_GLASS)


# ----------------------------------------------------------------------------
# 后视镜
# ----------------------------------------------------------------------------
def build_mirrors(bm_dark, bm_glass):
    """两侧 A 柱外伸镜：横臂 + 竖杆 + 圆角镜壳 + 镜面（镜面进玻璃节点）。含镜总宽 3.36 m。"""
    for sgn in (1.0, -1.0):
        a = Vector((sgn * 1.20, 4.82, 2.56))
        b = Vector((sgn * 1.59, 4.82, 2.525))
        d = b - a
        add_oriented_box(bm_dark, (a + b) / 2.0, d, (0.0, 1.0, 0.0), (0.0, 0.0, 1.0),
                         d.length / 2.0, 0.0225, 0.0225, MAT_DARK)
        add_box(bm_dark, (sgn * 1.56 - 0.025, 4.795, 2.38), (sgn * 1.56 + 0.025, 4.845, 2.58), MAT_DARK)
        head = dict(MIRROR_HEAD)
        head['x0'] = sgn * 1.60
        build_unit(bm_dark, head, MAT_DARK)
        add_face_dir(bm_glass, ((sgn * 1.53, 4.675, 2.25), (sgn * 1.67, 4.675, 2.25),
                                (sgn * 1.67, 4.675, 2.55), (sgn * 1.53, 4.675, 2.55)), (0.0, -1.0, 0.0), MAT_MIRROR)
    add_box(bm_dark, (0.7875, -4.6125, 2.98), (0.8125, -4.5875, 3.14), MAT_DARK)   # 天线


# ----------------------------------------------------------------------------
# 车顶设备（圆角盒：平面圆角 rplan、端面侧视圆角 rside、顶缘圆角 r）
# ----------------------------------------------------------------------------
def unit_section(y, U):
    rplan, rside, r = U['rplan'], U['rside'], U['r']
    d1 = d2 = 0.0
    if y > U['y1'] - rplan:
        d1 = min(y - (U['y1'] - rplan), rplan)
    elif y < U['y0'] + rplan:
        d1 = min((U['y0'] + rplan) - y, rplan)
    if y > U['y1'] - rside:
        d2 = min(y - (U['y1'] - rside), rside)
    elif y < U['y0'] + rside:
        d2 = min((U['y0'] + rside) - y, rside)
    hw = U['hw'] - rplan + math.sqrt(max(0.0, rplan * rplan - d1 * d1))
    ztop = U['z1'] - rside + math.sqrt(max(0.0, rside * rside - d2 * d2))
    zarc = ztop - r
    rows = [(0.0, U['z0']), (0.0, zarc)]
    for k in range(1, U['narc'] + 1):
        phi = math.radians(90.0 * k / U['narc'])
        rows.append((r * (1.0 - math.cos(phi)), zarc + r * math.sin(phi)))
    j_top = len(rows) - 1
    for t in UNIT_ROOF_T:
        rows.append((hw - (hw - r) * t, ztop))
    return hw, ztop, rows, j_top


def unit_loop(y, U):
    hw, ztop, rows, j_top = unit_section(y, U)
    x0 = U['x0']
    pts = [(x0 + hw - dx, y, z) for (dx, z) in rows]
    pts += [(x0 - (hw - dx), y, z) for (dx, z) in reversed(rows[:-1])]
    return pts, j_top, hw, rows


def unit_stations(U):
    req = [U['y0'], U['y1']]
    for k in range(0, 4):
        s = math.sin(math.radians(30.0 * k))
        req += [U['y1'] - U['rplan'] + U['rplan'] * s, U['y0'] + U['rplan'] - U['rplan'] * s,
                U['y1'] - U['rside'] + U['rside'] * s, U['y0'] + U['rside'] - U['rside'] * s]
    pts = sorted(set(round(p, 5) for p in req))
    out = []
    for i, p in enumerate(pts):
        if i > 0:
            gap = p - pts[i - 1]
            if gap > 1.0:
                n = int(math.ceil(gap / 1.0))
                for k in range(1, n):
                    out.append(round(pts[i - 1] + gap * k / n, 5))
        out.append(p)
    return out


def build_unit(bm, U, mat):
    """圆角盒单元（显式朝外定向；底面不封口，坐在车顶 / 镜臂上）。"""
    stations = unit_stations(U)
    loops = [unit_loop(y, U) for y in stations]
    n_st = len(stations)
    m = loops[0][1]
    n_loop = 2 * m + 1
    zmid = 0.5 * (U['z0'] + U['z1'])
    grid = [[bm.verts.new(p) for p in loops[i][0]] for i in range(n_st)]
    for i in range(n_st - 1):
        for j in range(n_loop - 1):
            quad = (grid[i][j], grid[i + 1][j], grid[i + 1][j + 1], grid[i][j + 1])
            c = Vector((0.0, 0.0, 0.0))
            for v in quad:
                c += v.co
            c /= 4.0
            add_face_v(bm, quad, (c.x - U['x0'], 0.0, c.z - zmid), mat)
    for front in (True, False):
        i = n_st - 1 if front else 0
        pts, j_top, hw, rows = loops[i]
        y = stations[i]
        vg = [[bm.verts.new((U['x0'] + (hw - rows[j][0]) * t, y, rows[j][1])) for t in UNIT_CAP_T]
              for j in range(j_top + 1)]
        for j in range(j_top):
            for k in range(len(UNIT_CAP_T) - 1):
                add_face_v(bm, (vg[j][k], vg[j][k + 1], vg[j + 1][k + 1], vg[j + 1][k]),
                           (0.0, 1.0 if front else -1.0, 0.0), mat)


# ----------------------------------------------------------------------------
# 材质 / 对象
# ----------------------------------------------------------------------------
def srgb_to_lin(c):
    return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(hx):
    hx = hx.lstrip('#')
    r, g, b = (int(hx[i:i + 2], 16) / 255.0 for i in (0, 2, 4))
    return (srgb_to_lin(r), srgb_to_lin(g), srgb_to_lin(b), 1.0)


def make_mat(name, hx, rough, metal):
    """游戏里漆面按双面渲染（单层蒙皮），这里也一律双面。"""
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
    m.diffuse_color = col
    m.roughness = rough
    m.metallic = metal
    m.use_backface_culling = False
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


def overhang_angle(d, y):
    """过 (d, y) 且与轮胎相切的直线与地面的夹角（度）。"""
    dy = y - WHEEL_R
    ln = math.hypot(d, dy)
    if ln <= WHEEL_R:
        return 90.0
    return math.degrees(math.atan2(dy, d) + math.asin(WHEEL_R / ln))


def measure_angles(objs):
    best = {'approachDeg': 90.0, 'departureDeg': 90.0,
            'approachLimit': None, 'departureLimit': None}
    for ob in objs:
        mw = ob.matrix_world
        for v in ob.data.vertices:
            p = mw @ v.co
            df = p.y - AXLE_F
            if df > 0.0:
                deg = overhang_angle(df, p.z)
                if deg < best['approachDeg']:
                    best['approachDeg'] = round(deg, 3)
                    best['approachLimit'] = {'yM': round(p.y, 4), 'zM': round(p.z, 4)}
            dr = AXLE_R - p.y
            if dr > 0.0:
                deg = overhang_angle(dr, p.z)
                if deg < best['departureDeg']:
                    best['departureDeg'] = round(deg, 3)
                    best['departureLimit'] = {'yM': round(p.y, 4), 'zM': round(p.z, 4)}
    return best


# ----------------------------------------------------------------------------
# 主流程
# ----------------------------------------------------------------------------
def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)

    bm_body = bmesh.new()       # 漆面扫掠 + 前后封板 + 贴片
    bm_units = bmesh.new()      # 车顶设备（显式定向）
    bm_glass = bmesh.new()
    bm_dark = bmesh.new()
    bm_door = bmesh.new()

    stations = build_stations()
    loops = [body_loop(y) for y in stations]
    build_body(bm_body, bm_glass, bm_dark, stations, loops)
    build_front(bm_body, bm_glass, bm_dark, loops[-1])
    build_rear(bm_body, bm_glass, bm_dark, loops[0])
    build_unit(bm_units, AC_LOWER, MAT_AC)
    build_unit(bm_units, AC_UPPER, MAT_AC_TOP)
    build_unit(bm_units, FRONT_UNIT, MAT_AC)
    build_unit(bm_units, HATCH, MAT_AC_TOP)
    door_leaves(bm_door)
    build_mirrors(bm_dark, bm_glass)

    weld(bm_body)
    orient_outward(bm_body)
    merge_into(bm_body, bm_units)
    weld(bm_body)
    for bm in (bm_glass, bm_dark, bm_door):
        weld(bm)

    mat_teal = make_mat('paint_teal', '#33b9a8', 0.48, 0.05)      # 青绿车身 / 门板
    mat_black = make_mat('paint_black', '#151c21', 0.52, 0.16)    # 黑色车窗带 / 窗框 / 窗柱 / 窗罩
    mat_rail = make_mat('paint_rail', '#4a78c0', 0.48, 0.05)      # 蓝色边带 / 额部
    mat_white = make_mat('paint_white', '#f3f7f8', 0.48, 0.05)    # 白色车顶 / 细线
    mat_ac = make_mat('paint_ac', '#dde5e8', 0.48, 0.25)          # 空调罩下层 / 前部整流罩
    mat_ac_top = make_mat('paint_ac_top', '#cfd8db', 0.50, 0.20)  # 空调罩上层 / 检修口
    mat_dark = make_mat('dark', '#151c21', 0.60, 0.0)             # 深色件
    mat_steel = make_mat('steel', '#b9c4c9', 0.30, 0.60)          # 门槛板
    mat_glass = make_mat('glass', '#1d3c48', 0.12, 0.55)          # 玻璃（游戏里半透明）
    mat_mirror = make_mat('mirror_glass', '#9fc4d8', 0.12, 0.55)  # 后视镜片

    body = finish(bm_body, 'body_shell', [mat_teal, mat_black, mat_rail, mat_white, mat_ac, mat_ac_top], True)
    glass = finish(bm_glass, 'glass', [mat_glass, mat_mirror], False)
    dark = finish(bm_dark, 'dark_parts', [mat_dark, mat_steel], False)
    door = finish(bm_door, 'door_leaves', [mat_teal, mat_dark, mat_glass], False)
    objs = [body, glass, dark, door]

    bpy.context.view_layer.update()

    counts = {o.name: tri_count(o) for o in objs}
    total = sum(counts.values())
    lo, hi = world_bbox(objs)                      # 含后视镜
    blo, bhi = world_bbox([body])                 # 车体（与运行时一致：只量 body_shell）
    length = bhi.y - blo.y
    width = bhi.x - blo.x
    height = bhi.z - 0.0            # 高度从地面 z=0 量到空调罩顶
    width_mirrors = hi.x - lo.x     # 含镜宽度单独报
    angles = measure_angles(objs)

    warns = []
    if not (TOL_L[0] <= length <= TOL_L[1]):
        warns.append('WARN length %.4f out of 10.49±0.02' % length)
    if not (TOL_W[0] <= width <= TOL_W[1]):
        warns.append('WARN width %.4f out of 2.50±0.02' % width)
    if not (TOL_H[0] <= height <= TOL_H[1]):
        warns.append('WARN height %.4f out of 3.15±0.02' % height)
    if total > 40000:
        warns.append('WARN triangles %d over 40000' % total)
    if angles['approachDeg'] < 9.0 or angles['departureDeg'] < 9.0:
        warns.append('WARN overhang angle below 9 deg: %s' % json.dumps(angles))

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
            "ground_clearance": round(blo.z, 4),
        },
        "doors": [{"center_y": round(0.5 * (a + b), 4), "width": round(b - a, 4)} for (a, b) in DOORS],
        "angles": angles,
        "stations": len(stations),
        "target": {"length": 10.49, "width": 2.50, "height": 3.15},
        "warnings": warns,
    }
    print("K8_SHELL_REPORT " + json.dumps(report, ensure_ascii=False))
    print(json.dumps(report, ensure_ascii=False, indent=2))


if __name__ == "__main__":
    main()
