# 走廊地图审计（Bus Sim）

这套审计是 bus-sim 路网/建筑渲染的机器验收：从冻结的 OSM 走廊库 + 构建出的 `public/packs/*.json` 出发，量七项指标，并用 identity 渲染复核可见性。审计报告在 `docs/bus-map-audit/audit-<version>.{json,md}`，阈值契约在 `audit-thresholds.json`。

## 怎么跑

| 路径 | 触发 | 跑什么 |
|---|---|---|
| PR / 分支 / main push | bus-sim cell 的常规 vitest | `tests/map-audit-sample.test.ts`（抽样 500 m/250 m，约 3,200 点，预算 60 s）+ `tests/map-audit-gate.test.ts`（提交报告阈值 + 输入哈希 + 白名单） |
| 夜间 workflow | `Nightly Corridor Map Audit`（`17 18 * * *` = 02:17 +08） | 全量 `tests/map-audit.spec.ts`：82,902 点 + 450 identity tiles + 20 张证据帧，然后 `MAP_AUDIT_REPORT=audit-<version>.json` 把阈值强制在新报告上 |
| 本地全量 | 手动 | `npm run build:shell && npm run build:game -- bus-sim` 然后 `MAP_AUDIT=1 npx playwright test games/bus-sim/tests/map-audit.spec.ts`（证据帧默认写 `/root/bus-map-audit-evidence/`，可用 `MAP_AUDIT_EVIDENCE` 覆盖） |
| 快速门禁 | 手动 / CI | `npm run check:map-audit -w @carrick/game-bus-sim` |

`audit-thresholds.json` 的 `audit` 字段指向**当前被强制**的报告；pack 输入变化（任何 `public/packs/*.json`）后必须重跑全量审计并把指针指到新报告，否则 `map-audit-gate.test.ts` 会以「输入哈希变旧」判红。

## 「缝隙」的定义（审批口径，0.4.14 起）

横断面每 5 m 一个，横向 0.5 m 一个采样点。**最外侧采样点本来就落在路缘上**，路口修剪还会把绘制出的四边形往里收几厘米。因此：

> 一个缺失的横断面采样点，先**沿横断面法线向中心线回探 0.1 m** 再判定；回探后仍缺失，才算一处「缝隙」。

这与阈值「缝隙 >0.1 m = 0 个」是同一物理口径：它测的是路面之间有没有 >0.1 m 的洞，不是「采样点有没有落在路缘外」。高差（错台 >1 cm）不走这个回探，仍是原口径。

### 5 处历史缝隙的可复现证据

0.4.12 的旧口径（缺失即记缝隙、不回探）报了 5 处；0.4.14 改口径后归零。为证明「不是拿新数据凑出来」，仓库里留了一个**手动**证据 spec，它在当前构建上**按旧口径**重跑并逐处渲染：

```bash
npm run build:shell
npm run build:game -- bus-sim
GAP_EVIDENCE=1 npx playwright test games/bus-sim/tests/gap-evidence.spec.ts
```

输出到 `test-results/gap-evidence/`：

- `gaps.json`：旧口径命中的采样点（`wayId` / 坐标 / 里程 / `surfaceDistanceM` = 0.01 m 步进实测到最近沥青的距离）；
- `NN-<group>-<wayId>-w20.png` / `-w60.png`：每处的同机位俯视图（20 m 视野是 `auditSnapshot` 的下限，红圈=采样点）。

预期结果（2026-12-01，0.4.19 构建）：

| # | 组 | wayId | 坐标 (x, y) | 里程 | 到最近沥青 |
|---|---|---|---|---|---|
| 1 | m288 | `1350045118` | (-26.42, 2812.45) | 1,392.5 m | 0.01 m |
| 2 | m288 | `1413001706` | (31.35, 2802.19) | 42.5 m | 0.01 m |
| 3 | longgang | `724737811` | (397.45, -5816.16) | 4,392.5 m | 0.05 m |
| 4 | longgang | `996321297` | (-616.07, -9385.94) | 397.5 m | 0.01 m |
| 5 | longgang | `1049514875` | (1707.37, 9296.89) | 412.5 m | 0.01 m |

判读：5 处都压在路缘/人行道/绿化带边线上，距最近沥青 1–5 cm（远小于 0.1 m），俯视图里沥青连续、没有背景色横断的洞；第 3 处落在 OSM 真实中分带绿化带的边缘。所以口径修正成立，几何不用改。详细判读见 [`gap-evidence-2026-12-01.md`](gap-evidence-2026-12-01.md)。

## 证据与报告

- 报告：`audit-<version>.md` / `.json`（最新一份由 `audit-thresholds.json` 的 `audit` 指向）
- 阈值：`audit-thresholds.json`（`status: approved`，含孤立沥青白名单）
- 缝隙口径证据：[`gap-evidence-2026-12-01.md`](gap-evidence-2026-12-01.md) + `GAP_EVIDENCE=1` 的手动 spec
- 夜间 workflow：`.github/workflows/map-audit-nightly.yml`

## 基线换指针记录

| 日期 | 从 → 到 | 原因 | 口径/阈值 | 数值 |
|---|---|---|---|---|
| 2026-12-02 | `audit-0.4.19.json` → `audit-0.4.23.json` | 0.4.23 给 driving pack 的每个信号加了 `roadWidthM` 字段（停止线/斑马线按车行道宽裁），`public/packs/*.json` 输入哈希随之变化，门禁按契约要求重跑全量审计 | **阈值与口径一个字未动**（`audit-thresholds.json` 只改 `audit` 指针） | 与 0.4.19 基线**逐项相同**（totals diff 为空）：2,927 ways / 843.1 km / 82,902 采样、coverage 100%、visible 99.994%、missing/phantom/buildingOverlap/junction 全 0 |
| 2026-12-03 | `audit-0.4.23.json` → `audit-0.4.25.json` | 0.4.25 在 chunk building 里写入 OSM `name`（长港 417 个 chunk 一并重建）并在 road-names pack 增加 `crossings`，`public/packs/*.json` 输入哈希随之变化，门禁按契约要求重跑全量审计 | **阈值与口径一个字未动**（`audit-thresholds.json` 只改 `audit` 指针） | 与 0.4.19 基线**逐项相同**（totals diff 为空）：2,927 ways / 843.1 km / 82,902 采样、coverage 100%、visible 99.994%、missing/phantom/buildingOverlap/junction 全 0 |

机器复核方式：`python3 - <<'PY'` 比对新旧报告 `totals` 全部键，或直接看 `git show <换指针提交> -- docs/bus-map-audit/` 里只出现指针与新报告文件。
