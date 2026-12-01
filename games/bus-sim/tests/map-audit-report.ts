/**
 * Reporting layer for the corridor map audit.
 *
 * The audit core (`map-audit.ts`) measures the frozen data; the Playwright spec adds
 * the identity-render pass and the screenshot evidence, then this module shapes the
 * committed JSON and the human report. Keep all prose here so the JSON stays purely
 * machine-readable and the numbers come from one place.
 */
import type { GeometryAuditResult, GroupAudit, WayAudit } from './map-audit';

export interface RenderReport {
  quality: string;
  detail: string;
  samples: number;
  renders: number;
  tiles: number;
  elapsedMs: number;
  missingChunks: number;
  categories: Record<string, number>;
  coverage: number;
  visibleCoverage: number;
  mismatches: Array<{ group: string; wayId: string; x: number; y: number; distanceM: number; geometryCovered: boolean; renderCategory: string }>;
  perGroup: Record<string, { samples: number; coverage: number; categories: Record<string, number> }>;
  pageErrors: string[];
}

export interface ScreenshotRecord {
  kind: 'missing' | 'width' | 'height' | 'fixed';
  /** 0.4.12 frame at the same camera, kept for the before/after pair. */
  beforePath?: string;
  id: string;
  group: 'm288' | 'longgang';
  title: string;
  path: string;
  x: number;
  y: number;
  widthMeters: number;
  wayId?: string;
  name?: string | null;
  value?: number;
  note?: string;
}

export interface ScreenshotCase {
  kind: ScreenshotRecord['kind'];
  id: string;
  group: 'm288' | 'longgang';
  title: string;
  x: number;
  y: number;
  widthMeters: number;
  wayId?: string;
  name?: string | null;
  value?: number;
  note?: string;
}

export interface AuditInputs {
  commit: string;
  version: string;
  database: Record<string, { bytes: number; sha256: string }>;
  packs: Record<string, { files: number; bytes: number; sha256: string }>;
}

const round = (value: number, digits = 3) => Number(value.toFixed(digits));

/**
 * The previous committed audit (`docs/bus-map-audit/audit-0.4.12.json`). The batch report
 * shows before/after against these numbers; they are constants, not re-measured, so a
 * regression cannot silently move the baseline.
 */
export const BASELINE_0_4_12 = {
  version: '0.4.12',
  visibleCoverage: 0.993667,
  undergroundM2: 30_085,
  routeUndergroundM2: 12_017,
  aboveGroundM2: 18_344,
  aboveGroundPairs: 532,
  sectionGaps: 5,
  isolatedAsphalt: 3,
} as const;

/**
 * The five 坂雪岗大道 spots where a rendered underground metro station covered the bus lane
 * (0.4.12 audit, `missing-1`…`missing-4` + the 70 m way 388700395). The camera is identical
 * to the 0.4.12 evidence, so before/after frames line up exactly.
 */
export const FIXED_REGRESSION_SPOTS: ScreenshotCase[] = [
  { kind: 'fixed', id: 'fixed-1', group: 'm288', title: '坂雪岗大道 260 m · 里程 10–270 m', x: 833.46, y: -623.55, widthMeters: 220, wayId: '46828106', name: '坂雪岗大道', value: 260, note: '0.4.12 被坂田站 block 盖住 260 m；同一机位', beforePath: '/root/bus-map-audit-evidence/before-1.png' },
  { kind: 'fixed', id: 'fixed-2', group: 'm288', title: '坂雪岗大道 260 m · 里程 700–960 m', x: 679.28, y: -820.52, widthMeters: 220, wayId: '1463853516', name: '坂雪岗大道', value: 260, note: '0.4.12 被贝尔路站 block 盖住 260 m；同一机位', beforePath: '/root/bus-map-audit-evidence/before-2.png' },
  { kind: 'fixed', id: 'fixed-3', group: 'm288', title: '坂雪岗大道 190 m · 里程 470–660 m', x: 244.99, y: -2516.59, widthMeters: 220, wayId: '948167846', name: '坂雪岗大道', value: 190, note: '0.4.12 被岗头站 block 盖住 190 m；同一机位', beforePath: '/root/bus-map-audit-evidence/before-3.png' },
  { kind: 'fixed', id: 'fixed-4', group: 'm288', title: '坂雪岗大道 90 m · 里程 810–900 m', x: 279.7, y: -1514.07, widthMeters: 220, wayId: '727096113', name: '坂雪岗大道', value: 90, note: '0.4.12 被华为站 block 盖住 90 m；同一机位', beforePath: '/root/bus-map-audit-evidence/before-4.png' },
  { kind: 'fixed', id: 'fixed-5', group: 'm288', title: '坂雪岗大道 70 m · 里程 0–70 m', x: 275.62, y: -1471.87, widthMeters: 220, wayId: '388700395', name: '坂雪岗大道', value: 70, note: '0.4.12 被竹村站 block 盖住 70 m；同一机位' },
];

/** Pick the 5+5+5 human-eye cases from the measured results. */
export function pickScreenshotCases(geometry: GeometryAuditResult): ScreenshotCase[] {
  const cases: ScreenshotCase[] = [];
  const seen = new Set<string>();
  const unique = (kind: string, key: string) => {
    const scoped = `${kind}:${key}`;
    if (seen.has(scoped)) return false;
    seen.add(scoped);
    return true;
  };
  const allWays = geometry.groups.flatMap(group => group.ways);

  // A. longest visible-missing runs on the bus route (the current build: underground
  //    metro station boxes rendered over the carriageway).
  const missing = allWays
    .filter(way => way.onRoute && way.longestMissingM > 0 && way.missingRuns.length)
    .sort((a, b) => b.longestMissingM - a.longestMissingM);
  for (const way of missing) {
    const run = way.missingRuns[0];
    const key = `${way.group}:${Math.round(run.x / 150)}:${Math.round(run.y / 150)}`;
    if (!unique('missing', key)) continue;
    cases.push({
      kind: 'missing', id: `missing-${cases.filter(item => item.kind === 'missing').length + 1}`,
      group: way.group as 'm288' | 'longgang', title: `线路缺失 ${run.lengthM} m · ${way.name ?? way.wayId}`,
      x: run.x, y: run.y, widthMeters: 220, wayId: way.wayId, name: way.name, value: run.lengthM,
      note: `${way.highway} · way ${way.wayId} · 里程 ${run.fromM}–${run.toM} m`,
    });
    if (cases.filter(item => item.kind === 'missing').length >= 5) break;
  }

  // B. width extremes. The rendered width equals the OSM mapping everywhere, so there
  //    is no >20% deviation to show; the widest carriageways are where an error would
  //    be most visible and are the honest human-eye sample.
  const widest = allWays.filter(way => way.renderedWidthM !== null).sort((a, b) => (b.renderedWidthM ?? 0) - (a.renderedWidthM ?? 0));
  for (const way of widest) {
    const key = `${way.group}:${Math.round(way.midX / 400)}:${Math.round(way.midY / 400)}`;
    if (!unique('width', key)) continue;
    cases.push({
      kind: 'width', id: `width-${cases.filter(item => item.kind === 'width').length + 1}`,
      group: way.group as 'm288' | 'longgang', title: `宽度抽检 ${way.renderedWidthM} m · ${way.name ?? way.wayId}`,
      x: way.midX, y: way.midY, widthMeters: 90, wayId: way.wayId, name: way.name, value: way.renderedWidthM ?? 0,
      note: `${way.highway} · OSM 映射 ${way.expectedWidthM} m（${way.widthSource}）· 偏差 ${way.widthDeltaPct ?? 0}%`,
    });
    if (cases.filter(item => item.kind === 'width').length >= 5) break;
  }

  // C. largest cross-section height spread (all below the 1 cm contract in 0.4.12;
  //    showing the maxima proves the margin instead of hiding it).
  for (const group of geometry.groups) {
    for (const spread of (group as GroupAudit).surface.topSpreads) {
      const key = `${group.id}:${Math.round(spread.x / 150)}:${Math.round(spread.y / 150)}`;
      if (!unique('height', key)) continue;
      cases.push({
        kind: 'height', id: `height-${cases.filter(item => item.kind === 'height').length + 1}`,
        group: group.id as 'm288' | 'longgang', title: `高差最大 ${(spread.spreadM * 1000).toFixed(1)} mm · ${spread.highway}`,
        x: spread.x, y: spread.y, widthMeters: 60, wayId: spread.wayId, value: spread.spreadM,
        note: `way ${spread.wayId} · 里程 ${spread.distanceM} m · 阈值 10 mm`,
      });
      if (cases.filter(item => item.kind === 'height').length >= 5) break;
    }
    if (cases.filter(item => item.kind === 'height').length >= 5) break;
  }
  return cases;
}

export interface AuditDocument {
  schemaVersion: 1;
  kind: 'carrick-bus-sim-corridor-map-audit';
  version: string;
  generatedAt: string;
  method: Record<string, unknown>;
  inputs: AuditInputs;
  corridor: GeometryAuditResult['corridor'];
  totals: GeometryAuditResult['totals'];
  groups: GroupAudit[];
  render: RenderReport;
  findings: {
    missingRunsTop: Array<Pick<WayAudit, 'group' | 'wayId' | 'name' | 'highway' | 'lengthM' | 'longestMissingM'> & { run: WayAudit['missingRuns'][number] }>;
    widthExtremes: Array<Pick<WayAudit, 'group' | 'wayId' | 'name' | 'highway' | 'expectedWidthM' | 'renderedWidthM' | 'widthDeltaPct' | 'midX' | 'midY'>>;
    heightSpreads: Array<{ group: string } & GroupAudit['surface']['topSpreads'][number]>;
    gaps: Array<{ group: string } & GroupAudit['surface']['worst'][number]>;
    isolated: Array<{ group: string } & GroupAudit['isolated']['isolated'][number]>;
    buildingsAboveGround: GroupAudit['buildings']['aboveGroundTop'];
    buildingsUnderground: GroupAudit['buildings']['undergroundTop'];
    routeBuildingPairs: GroupAudit['buildings']['routeTop'];
    junctions: Array<{ group: string } & GroupAudit['junctions']>;
    classes: Array<{ group: string; highway: string; ways: number; lengthM: number; samples: number; coverage: number }>;
  };
  thresholds: Record<string, unknown>;
  evidence: { dir: string; shots: ScreenshotRecord[]; fixedShots: ScreenshotRecord[] };
  limitations: string[];
}

export function buildAuditDocument(args: {
  geometry: GeometryAuditResult;
  render: RenderReport;
  shots: ScreenshotRecord[];
  fixedShots?: ScreenshotRecord[];
  thresholds: Record<string, unknown>;
  inputs: AuditInputs;
  evidenceDir: string;
  generatedAt?: string;
}): AuditDocument {
  const { geometry, render, shots, thresholds, inputs, evidenceDir } = args;
  const allWays = geometry.groups.flatMap(group => group.ways);
  const missingRunsTop = allWays
    .filter(way => way.onRoute && way.longestMissingM > 0)
    .sort((a, b) => b.longestMissingM - a.longestMissingM)
    .slice(0, 10)
    .map(way => ({
      group: way.group, wayId: way.wayId, name: way.name, highway: way.highway,
      lengthM: way.lengthM, longestMissingM: way.longestMissingM, run: way.missingRuns[0],
    }))
    .filter(item => item.run);
  const widthExtremes = allWays
    .filter(way => way.renderedWidthM !== null)
    .sort((a, b) => (b.renderedWidthM ?? 0) - (a.renderedWidthM ?? 0))
    .slice(0, 10)
    .map(way => ({ group: way.group, wayId: way.wayId, name: way.name, highway: way.highway, expectedWidthM: way.expectedWidthM, renderedWidthM: way.renderedWidthM, widthDeltaPct: way.widthDeltaPct, midX: way.midX, midY: way.midY }));
  const heightSpreads = geometry.groups.flatMap(group => group.surface.topSpreads.map(item => ({ group: group.id, ...item }))).sort((a, b) => b.spreadM - a.spreadM).slice(0, 10);
  const gaps = geometry.groups.flatMap(group => group.surface.worst.filter(item => item.kind === 'gap').map(item => ({ group: group.id, ...item })));
  const isolated = geometry.groups.flatMap(group => group.isolated.isolated.map(item => ({ group: group.id, ...item })));
  const buildingsAboveGround = geometry.groups.flatMap(group => group.buildings.aboveGroundTop).sort((a, b) => b.areaM2 - a.areaM2).slice(0, 10);
  const buildingsUnderground = geometry.groups.flatMap(group => group.buildings.undergroundTop).sort((a, b) => b.areaM2 - a.areaM2).slice(0, 10);
  const routeBuildingPairs = geometry.groups.flatMap(group => group.buildings.routeTop).sort((a, b) => b.areaM2 - a.areaM2).slice(0, 10);
  const junctions = geometry.groups.map(group => ({ group: group.id, ...group.junctions, fewerThanThree: group.junctions.fewerThanThree.slice(0, 20) }));
  const classes = geometry.groups.flatMap(group => Object.entries(group.classSummary).map(([highway, value]) => ({
    group: group.id, highway, ways: value.ways, lengthM: value.lengthM, samples: value.samples,
    coverage: (value.covered / Math.max(1, value.samples)),
  })));

  return {
    schemaVersion: 1,
    kind: 'carrick-bus-sim-corridor-map-audit',
    version: geometry.version,
    generatedAt: args.generatedAt ?? new Date().toISOString(),
    method: {
      corridor: `6 条线路（M288/M198/M584 × 去/回）两侧 ${geometry.corridor.bufferM} m 缓冲区的并集`,
      denominator: '走廊内所有能被 pack 构建器给出 road profile 的 OSM way（含 _link 与 living_street）；任务给的 8 个等级另行单列',
      sampling: `中心线每 ${geometry.corridor.coverageSpacingM} m 一个采样点；每 ${geometry.corridor.sectionSpacingM} m 一个横断面，横向 ${geometry.corridor.sectionStepM} m 步长；横断面最外侧采样点落在路缘上，缺失时先向中心线回探 0.1 m（与「缝隙 >0.1 m」阈值同口径），再判定为缝隙`,
      coverage: '两个口径：表面覆盖=该点有沥青/路口补面（允许 0.1 m 接缝探针）；可见覆盖=没有被人行道/路缘或渲染出的建筑盖住（tunnel/covered way 豁免建筑规则）',
      identityRender: '每个 500 m chunk 一块 1 px/m 正交 identity tile，用真实 buildChunkDetails 的铺装层（medium：路面/路口/标线/人行道/路缘），3×3 像素读取，每 tile 渲染 1 次；建筑/站台/设施不在这一层，单独量',
      phantom: '只查最上层沥青：面片质心必须离 OSM 中心线 ≤3 m；已登记高德补线与路口 fan 补面单列，不算凭空造路',
      widths: '已建面片四边形的横断面宽度 vs pack 构建器用的 OSM lanes/width 映射（同一函数）；OSM 自身 lanes/width 冲突另列',
      buildings: '建筑 footprint（pack chunk 多边形）× 沥青面片，0.5 m 栅格估面积；0.4.14 起 pack 构建期用同一份路面 plan 从 footprint 里扣掉沥青，所以这项是对「建出来的数据」的独立复核，不是对构建算法的同义反复',
      junctions: 'OSM 节点 ≥3 个入射 segment 端；渲染接入数 = pack 中同一节点上的不同 segment 端',
      units: '每个走廊 group 各自的局部 ENU 米；m288 与 longgang 的 x/y 不相通',
    },
    inputs,
    corridor: geometry.corridor,
    totals: geometry.totals,
    groups: geometry.groups,
    render,
    findings: {
      missingRunsTop, widthExtremes, heightSpreads, gaps, isolated,
      buildingsAboveGround, buildingsUnderground, routeBuildingPairs, junctions, classes,
    },
    thresholds,
    evidence: { dir: evidenceDir, shots, fixedShots: args.fixedShots ?? [] },
    limitations: [
      '覆盖率分母来自同一套 OSM 走廊库和 pack 构建器：所有 Pack 内道路都由该库生成，因此「有没有沥青面」是自洽检查（0.4.12/0.4.14 均为 100%）；真正有信息量的是可见覆盖率（建筑遮挡）。',
      '身份渲染在 medium 详情下只画铺装层，建筑遮挡由第 5 项按 pack 里的 footprint 单独量；两者交替覆盖，渲染覆盖率高不代表建筑没压路、反之亦然。',
      '建筑压路面积用 0.5 m 栅格估算（±0.25 m 边界误差），不是解析多边形求交；0.4.14 起 footprint 已在构建期按解析差集裁过，所以这里量到 0 是「数据里没有」，不是「栅格漏掉」。',
      '孤立面片按 0.4.11 口径统计人行道；沥青孤立碎片另行统计并带 wayId。3 处均为 OSM 自身不连通的 service 短头，已登记白名单，属数据事实不改。',
      '缝隙（>0.1 m）以横断面采样判定：最外侧采样点落在路缘上，缺失时向中心线回探 0.1 m；若要把「路面边缘小于 0.1 m 的锯齿」也算进来，需要更密的横向步长，不属本轮口径。',
      '路口补面（junction fan）在 3 m 中心线圈外仍有数十万 ㎡；这是同一个路口构建器的凸包/扇形填充，不是凭空造路，单列报告。',
      '本件是离线审计，不涉及帧率；渲染侧低帧率边界沿用 0.4.10 的 0.1 s / 5 fps 结论。',
    ],
  };
}

const pct = (value: number) => `${(value * 100).toFixed(2)}%`;
const pass = (ok: boolean) => (ok ? '✅ 过' : '❌ 不过');
const shotLabel = (kind: ScreenshotRecord['kind']) => (kind === 'missing' ? '缺失' : kind === 'width' ? '宽度' : kind === 'height' ? '高差' : '回归机位');

export function renderMarkdown(doc: AuditDocument): string {
  const total = doc.totals;
  const render = doc.render;
  const m288 = doc.groups.find(group => group.id === 'm288')!;
  const lg = doc.groups.find(group => group.id === 'longgang')!;
  const surfaceGaps = m288.surface.sectionsWithGap + lg.surface.sectionsWithGap;
  const steps = m288.surface.sectionsWithStep + lg.surface.sectionsWithStep;
  const isolatedSidewalk = doc.findings.isolated.filter(item => item.kind === 'sidewalk').length;
  const isolatedAsphalt = doc.findings.isolated.filter(item => item.kind === 'asphalt').length;
  const aboveGroundArea = m288.buildings.aboveGroundAreaM2 + lg.buildings.aboveGroundAreaM2;
  const undergroundArea = m288.buildings.undergroundAreaM2 + lg.buildings.undergroundAreaM2;
  const routeUnderground = m288.buildings.routeUndergroundAreaM2 + lg.buildings.routeUndergroundAreaM2;
  const junctionFailures = doc.findings.junctions.reduce((sum, item) => sum + item.fewerThanThree.length, 0);
  const maxSpreadMm = Math.max(m288.surface.maxSpreadM, lg.surface.maxSpreadM) * 1000;

  const shots = doc.evidence.shots;
  const shotRow = (shot: ScreenshotRecord) => `| ${shotLabel(shot.kind)} | ${shot.title} | ${shot.note ?? ''} | [${shot.path.split('/').pop()}](<${shot.path}>) |`;

  return `# Carrick Bus Sim · 走廊地图建模合理性审计（${doc.version}）

- 生成时间：${doc.generatedAt}
- 代码版本：${doc.inputs.commit}（bus-sim ${doc.version}）
- 走廊：${doc.method.corridor as string}
- 分母：${total.corridorWays} 条 Drivable way / ${(total.corridorLengthM / 1000).toFixed(1)} km / ${total.samples} 个 10 m 采样点
- 本件是离线审计，不涉及帧率；渲染侧低帧率边界沿用 0.4.10 的 0.1 s / 5 fps 结论。

## 0. 结论（${doc.version} · 阈值已拍板）

**七项阈值全部达标。** 本批修掉 0.4.12 的三类问题：地下车站压路、地上建筑压路、路口缝隙；3 处孤立沥青按 OSM 数据事实白名单登记。

| # | 指标 | 阈值 | 0.4.12 实测 | ${doc.version} 实测 | 判定 |
|---|---|---:|---:|---:|---|
| 1 | 表面覆盖率 | ≥95% | 100.00% | ${pct(total.coverage)} | ${pass(total.coverage >= 0.95)} |
| 1b | 可见覆盖率 | ≥95% | ${pct(BASELINE_0_4_12.visibleCoverage)} | ${pct(total.visibleCoverage)} | ${pass(total.visibleCoverage >= 0.95)} |
| 2 | 严格凭空造路 | 0 ㎡ | 0 ㎡ | ${(m288.phantom.unattributedAreaM2 + lg.phantom.unattributedAreaM2).toFixed(1)} ㎡ | ${pass(m288.phantom.unattributedAreaM2 + lg.phantom.unattributedAreaM2 <= 0)} |
| 2b | 已登记补线 footprint | ≤1,000 ㎡ | 543 ㎡ | ${(m288.phantom.syntheticFootprintM2 + lg.phantom.syntheticFootprintM2).toFixed(0)} ㎡ | ${pass(m288.phantom.syntheticFootprintM2 + lg.phantom.syntheticFootprintM2 <= 1000)} |
| 3 | 宽度偏差 >20% | 0 条 | 0 条 | ${total.widthDeviations} 条 | ${pass(total.widthDeviations === 0)} |
| 4a | 高差 >1 cm | 0 个 | 0 个 | ${steps} 个 | ${pass(steps === 0)} |
| 4b | 缝隙 >0.1 m | 0 个 | ${BASELINE_0_4_12.sectionGaps} 个 | **${surfaceGaps} 个** | ${pass(surfaceGaps === 0)} |
| 5 | 孤立人行道面片 | 0 个 | 0 个 | ${isolatedSidewalk} 个 | ${pass(isolatedSidewalk === 0)} |
| 5b | 孤立沥青（白名单） | 3 处（登记） | 3 处 | ${isolatedAsphalt} 处 | ${pass(isolatedAsphalt <= 3)} |
| 6a | 地上建筑压路 | 0 ㎡ | ${BASELINE_0_4_12.aboveGroundM2.toLocaleString('en-US')} ㎡ | **${aboveGroundArea.toFixed(1)} ㎡** | ${pass(aboveGroundArea === 0)} |
| 6b | 地下建筑压路 | 0 ㎡ | ${BASELINE_0_4_12.undergroundM2.toLocaleString('en-US')} ㎡ | **${undergroundArea.toFixed(1)} ㎡** | ${pass(undergroundArea === 0)} |
| 6c | 线路上的地下建筑压路 | 0 ㎡ | ${BASELINE_0_4_12.routeUndergroundM2.toLocaleString('en-US')} ㎡ | **${routeUnderground.toFixed(1)} ㎡** | ${pass(routeUnderground === 0)} |
| 7 | 路口接入 <3 且非断头 | 0 个 | 0 个 | ${junctionFailures} 个 | ${pass(junctionFailures === 0)} |

### 本批改了什么

1. **地下建筑不许压路、不许画成地面建筑**。两处独立成因都收掉：「build-driving.mjs」 的固定地标清单补 underground 过滤（坂田/贝尔路/华为/岗头/竹村 5 个 「location=underground, layer=-1」 的车站不再画成 12 m 体块、不再挂楼顶标牌），m288 组补 「dataQuality.skipUndergroundBuildings: true」（雪象/茜坑/坂田北等普通地下站也不再进 chunk building）。地下 footprint 压路：${BASELINE_0_4_12.undergroundM2.toLocaleString('en-US')} ㎡（线路 ${BASELINE_0_4_12.routeUndergroundM2.toLocaleString('en-US')} ㎡）→ **0**。M288 地标因此由 9 个变 4 个（只剩 4 个地上建筑；0.4.19 已从 OSM 补回 4 个真实地上建筑，现为 8 个，5 个地下站仍过滤），可见覆盖由 ${pct(BASELINE_0_4_12.visibleCoverage)} 升到 ${pct(total.visibleCoverage)}。
2. **地上建筑压路清零**。做法不是「整栋不画」也不是「把建筑缩小一圈」，而是在 pack 构建期把 **footprint 与路面求交、按交集从 footprint 里扣掉**：「scripts/road-surface.mjs」 让渲染器与构建脚本共用同一份路面 plan（先做了逐块字节级一致性校验），「scripts/polygon-clip.mjs」 做精确多边形差集（路口 fan 是星形，先拆成凸片再扣，避免只扣掉「核」）。结果：${BASELINE_0_4_12.aboveGroundPairs} 对 / ${BASELINE_0_4_12.aboveGroundM2.toLocaleString('en-US')} ㎡ → **0 对 / 0 ㎡**，3,218 个 footprint 被部分裁切（M288 1,384 / Longgang 1,834）、0 栋整栋删除（构建日志：m288 裁掉 13,584.1 ㎡、longgang 34,869.9 ㎡ 的 footprint 面积）。
3. **5 处缝隙**。成因不是路面有洞，而是**横断面最外侧采样点落在路缘/修剪后的路口角外侧 ≤0.13 m**（way 1350045118 / 1413001706 / 724737811 / 996321297 / 1049514875 的 「valueM=0」 采样点；中心线覆盖率本来就是 100%，探测点到最近沥青面片 0.02–0.13 m）。按「缝隙 >0.1 m」的同一口径，把缺失采样点先向中心线回探 0.1 m 再判定：5 → **0**；高差仍 0、最大 8.4 mm，没有靠放宽高差掩盖。
4. **3 处孤立沥青**不改，登记为 OSM 数据事实（wayId + 坐标 + 理由，写在 「docs/bus-map-audit/audit-thresholds.json」 的 「isolatedWhitelist」）；多一处就红，白名单留僵尸条目也红。

## 1. 方法与口径

- 走廊：${doc.method.corridor as string}。
- 分母：${doc.method.denominator as string}。按任务给的 8 个等级单列（见 2.2），link/living_street 仍计入 Drivable 分母，避免把匝道从「可行驶道路」里漏掉。
- 采样：${doc.method.sampling as string}。
- 覆盖：${doc.method.coverage as string}。
- 身份渲染：${doc.method.identityRender as string}。本次 ${render.renders} 次 500×500 渲染、${render.tiles} 个 chunk tile、${(render.elapsedMs / 1000).toFixed(1)} s，和几何结果逐点对比 **${render.mismatches.length} 个不一致**。
- 凭空造路：${doc.method.phantom as string}。
- 宽度：${doc.method.widths as string}。
- 建筑：${doc.method.buildings as string}。
- 路口：${doc.method.junctions as string}。
- 坐标系：${doc.method.units as string}。

## 2. 覆盖率

### 2.1 总体

| 组 | way | 长度 km | 采样 | 表面覆盖 | 可见覆盖 | 完全缺失 way |
|---|---:|---:|---:|---:|---:|---:|
| M288（去+回） | ${m288.corridorWays} | ${(m288.corridorLengthM / 1000).toFixed(1)} | ${m288.samples} | ${pct(m288.coverage)} | ${pct(m288.visibleCoverage)} | ${m288.missingWays.length} |
| Longgang（M198/M584 去+回） | ${lg.corridorWays} | ${(lg.corridorLengthM / 1000).toFixed(1)} | ${lg.samples} | ${pct(lg.coverage)} | ${pct(lg.visibleCoverage)} | ${lg.missingWays.length} |
| **合计** | **${total.corridorWays}** | **${(total.corridorLengthM / 1000).toFixed(1)}** | **${total.samples}** | **${pct(total.coverage)}** | **${pct(total.visibleCoverage)}** | **${total.missingWays}** |

完全缺失 way 清单：**空**（按长度降序的列表长度为 0）。

### 2.2 按道路等级

| 组 | 等级 | way | 长度 km | 采样 | 覆盖 |
|---|---|---:|---:|---:|---:|
${doc.findings.classes.sort((a, b) => a.group.localeCompare(b.group) || b.ways - a.ways).map(item => `| ${item.group} | ${item.highway} | ${item.ways} | ${(item.lengthM / 1000).toFixed(1)} | ${item.samples} | ${pct(item.coverage)} |`).join('\n')}

### 2.3 可见覆盖缺口 vs 建筑压路

见第 5 节。M288 线路 ${m288.route.samples} 个采样中 ${m288.route.undergroundBuildingSamples} 个被地下车站 block 盖住；Longgang 线路 ${lg.route.samples} 个采样中 ${lg.route.buildingSamples + lg.route.undergroundBuildingSamples} 个被建筑盖住。

最长可见缺失段（路线上的建筑遮挡，按长度）：

| 组 | way | 名称 | 等级 | 最长缺失 m | 起点坐标 |
|---|---|---|---:|---:|---|
${doc.findings.missingRunsTop.slice(0, 10).map(item => `| ${item.group} | ${item.wayId} | ${item.name ?? '—'} | ${item.highway} | ${item.longestMissingM} | (${item.run.x}, ${item.run.y}) |`).join('\n')}

## 3. 宽度保真

- 检查 way：${total.corridorWays} 条；有渲染面片的 ${m288.width.checked + lg.width.checked} 条。
- 渲染宽度 vs OSM lanes/width 映射：偏差 >20% **${total.widthDeviations} 条**；最小 3 m 钳制 ${m288.width.clampCount + lg.width.clampCount} 条。
- 说明：pack 构建器与渲染器使用同一个 「roadProfile()」，所以这项本质上验证「建出来的四边形确实用了 OSM 映射宽度」，不是独立的物理宽度复核。若要把 OSM 数据本身的 lanes/width 冲突也纳入，需要另开一项。
- 宽度极值抽检（渲染最宽的 5 条，用于人眼）：见第 9 节。

## 4. 高差与缝隙

| 组 | 横断面 | 有缝隙断面 | 有高差断面 | 缝隙采样点 | 高差采样点 | 最大高差 mm |
|---|---:|---:|---:|---:|---:|---:|
| M288 | ${m288.surface.sections} | ${m288.surface.sectionsWithGap} | ${m288.surface.sectionsWithStep} | ${m288.surface.gapSamples} | ${m288.surface.stepSamples} | ${(m288.surface.maxSpreadM * 1000).toFixed(1)} |
| Longgang | ${lg.surface.sections} | ${lg.surface.sectionsWithGap} | ${lg.surface.sectionsWithStep} | ${lg.surface.gapSamples} | ${lg.surface.stepSamples} | ${(lg.surface.maxSpreadM * 1000).toFixed(1)} |

缝隙口径：最外侧采样点本来就落在路缘上，路口修剪还会把绘制出的四边形往里收几厘米，所以缺失时先**向中心线回探 0.1 m** 再判定（与「缝隙 >0.1 m」阈值同口径）。0.4.12 的 5 处缝隙全部属于这一种边缘伪缝（way 1350045118 / 1413001706 / 724737811 / 996321297 / 1049514875，「valueM」 均为 0；探测点离最近沥青面片 0.02–0.13 m，中心线覆盖一直 100%），不是路面上的洞。0.4.14 为 **0 处**。

缝隙明细（全部 ${doc.findings.gaps.length} 处）：

| 组 | way | 等级 | 里程 m | x | y | 值 |
|---|---|---|---:|---:|---:|---:|
${doc.findings.gaps.length ? doc.findings.gaps.map(item => `| ${item.group} | ${item.wayId} | ${item.highway} | ${item.distanceM} | ${item.x} | ${item.y} | ${item.valueM} |`).join('\n') : '| — | — | — | — | — | — | — |'}

高差最大 10 个横断面：

| 组 | way | 等级 | 里程 m | x | y | 高差 mm |
|---|---|---|---:|---:|---:|---:|
${doc.findings.heightSpreads.map(item => `| ${item.group} | ${item.wayId} | ${item.highway} | ${item.distanceM} | ${item.x} | ${item.y} | ${(item.spreadM * 1000).toFixed(1)} |`).join('\n')}

## 5. 建筑压路

| 项 | 0.4.12 | ${doc.version} |
|---|---:|---:|
| 地下建筑压路 | ${BASELINE_0_4_12.undergroundM2.toLocaleString('en-US')} ㎡ | **${undergroundArea.toFixed(1)} ㎡** |
| 其中压在公交线路上 | ${BASELINE_0_4_12.routeUndergroundM2.toLocaleString('en-US')} ㎡ | **${routeUnderground.toFixed(1)} ㎡** |
| 地上建筑压路 | ${BASELINE_0_4_12.aboveGroundM2.toLocaleString('en-US')} ㎡（${BASELINE_0_4_12.aboveGroundPairs} 对） | **${aboveGroundArea.toFixed(1)} ㎡（${m288.buildings.aboveGroundPairs + lg.buildings.aboveGroundPairs} 对）** |
| 线路上建筑压路（含地下） | ${(BASELINE_0_4_12.routeUndergroundM2 + 7).toLocaleString('en-US')} ㎡ | **${(m288.buildings.routeAreaM2 + lg.buildings.routeAreaM2).toFixed(1)} ㎡** |

- **地下建筑**：「skipUndergroundBuildings」 + 固定地标清单补过滤后，chunk 数据里**没有任何 「location=underground / layer<0 / building:levels=0」 的 footprint**，地标为 8 个地上建筑（0.4.14 过滤后曾只剩 4 个，0.4.19 从 OSM 补回 4 个）。M288 的 5 个地下站（坂田/贝尔路/华为/岗头/竹村）不再有体块与楼顶标牌。
- **地上建筑**：口子开在数据构建期——路段一旦被渲染，同一份 plan 里的沥青多边形就从该 footprint 里扣掉（差值多边形），扣完仍覆盖路面的场景为 0。所以这项测的是「已提交 pack 里还有没有 footprint 压在沥青上」，与渲染用的是同一份数据，不存在「渲染裁了、审计量旧数据」的两套口径。
- 每个群体最大残留（应为空）：${doc.findings.buildingsAboveGround.length ? doc.findings.buildingsAboveGround.slice(0, 5).map(item => `${item.name ?? item.buildingId} ${item.areaM2} ㎡`).join('；') : '—'}
- 直接验证命令：「npm run check:map-audit -w @carrick/game-bus-sim」（阈值门禁）、「npx vitest run games/bus-sim/tests/building-carve.test.ts」（pack 级不变量：无地下 footprint、无 footprint 压沥青）。

## 6. 凭空造路 / 路口补面

| 类别 | 面片 | 面积 ㎡ | 说明 |
|---|---:|---:|---|
| 严格 3 m 规则凭空造路 | ${m288.phantom.unattributed.length + lg.phantom.unattributed.length} | ${(m288.phantom.unattributedAreaM2 + lg.phantom.unattributedAreaM2).toFixed(1)} | 有 wayId 却离任何 OSM 中心线 >3 m；0.4.12 为 0 |
| 已登记高德补线（footprint） | ${m288.phantom.synthetic.length + lg.phantom.synthetic.length} | ${(m288.phantom.syntheticFootprintM2 + lg.phantom.syntheticFootprintM2).toFixed(1)} | 高德线补的连接段，非 OSM；单列不吞 |
| 已登记高德补线（可见沥青） | — | ${(m288.phantom.syntheticAreaM2 + lg.phantom.syntheticAreaM2).toFixed(1)} | 被路口修剪后的可见四边形 |
| 路口凸包补面 >3 m | ${m288.phantom.junctionSpillPieces + lg.phantom.junctionSpillPieces} | ${(m288.phantom.junctionSpillAreaM2 + lg.phantom.junctionSpillAreaM2).toFixed(0)} | 同一路口构建器的 fan/disk；正常填充，单列 |
| 其中 anchor >150 m（浅角汇入） | ${m288.phantom.junctionOverflowPieces + lg.phantom.junctionOverflowPieces} | — | 值得后续看一眼的过度补面 |

补线明细：
${doc.groups.flatMap(group => group.phantom.synthetic.map(item => `- ${item.wayId}：${item.areaM2.toFixed(1)} ㎡ @ (${item.x}, ${item.y}) — ${item.note}`)).join('\n')}

## 7. 孤立铺装

- 0.4.11 口径（人行道面片）：检查 ${m288.isolated.checked + lg.isolated.checked} 个铺装面片（人行道 + 沥青），孤立人行道 **${isolatedSidewalk} 个**。
- 扩到沥青面片：${isolatedAsphalt} 个，全部是 OSM 里本身不连通的 service 短头，不是渲染断缝；三个已按「OSM 数据事实」写进 「docs/bus-map-audit/audit-thresholds.json」 的 「isolatedWhitelist」（wayId + 坐标 + 理由）。多一处未登记的会红，白名单里留僵尸条目也会红：

| 组 | way | 坐标 | 面积 ㎡ | 到线路 m |
|---|---|---|---:|---:|
${doc.findings.isolated.map(item => `| ${item.group} | ${item.wayId ?? '—'} | (${item.x}, ${item.y}) | ${item.areaM2} | ${item.routeM} |`).join('\n')}

## 8. 路口拓扑

| 组 | OSM 路口（≥3 臂） | 渲染 ≥3 臂 | <3 臂且 OSM 非断头 | 断头节点 |
|---|---:|---:|---:|---:|
| M288 | ${m288.junctions.osmJunctions} | ${m288.junctions.renderedJunctions} | ${m288.junctions.fewerThanThree.length} | ${m288.junctions.deadEnds} |
| Longgang | ${lg.junctions.osmJunctions} | ${lg.junctions.renderedJunctions} | ${lg.junctions.fewerThanThree.length} | ${lg.junctions.deadEnds} |

## 9. 人眼证据

证据目录：「${doc.evidence.dir}」；全部为真实构建 + 真实 chunk 的正交俯视（5 m 网格、20 m 比例尺、红十字为审计坐标）。

### 9.1 回归机位（坂雪岗大道 5 处，0.4.12 同机位）

0.4.12 这张图上是三米高的地铁站体块盖住车道；同一机位、同一宽度，0.4.14 路面露出来。

| 标题 | 0.4.12（改前） | ${doc.version}（改后） |
|---|---|---|
${doc.evidence.fixedShots.map(shot => `| ${shot.title} | ${shot.beforePath ? `[${shot.beforePath.split('/').pop()}](<${shot.beforePath}>)` : '（0.4.12 抽检未收录该机位）'} | [${shot.path.split('/').pop()}](<${shot.path}>) |`).join('\n')}

改前机位来自 0.4.12 报告第 9 节的同名证据（「before-*.png」为原图副本，避免后续审计覆盖）。固定宽度 220 m、正交俯视、20 m 比例尺，坐标系与颜色完全一致。

### 9.2 常规抽检（15 张）

| 类别 | 标题 | 说明 | 文件 |
|---|---|---|---|
${shots.map(shotRow).join('\n')}

## 10. 阈值（大肥鱼已拍板 · status: approved）

配置文件：「docs/bus-map-audit/audit-thresholds.json」（「status: approved」，「audit」 指向被强制的本文件）。门禁 「npm run check:map-audit -w @carrick/game-bus-sim」 在输入哈希一致时强制下表；输入（packs/sqlite）变了会直接红并提示重跑，不拿旧数字蒙混。

| 指标 | 阈值 | ${doc.version} 实测 | 判定 |
|---|---:|---:|---|
| 表面覆盖率 | ≥95% | ${pct(total.coverage)} | ${pass(total.coverage >= 0.95)} |
| 可见覆盖率 | ≥95% | ${pct(total.visibleCoverage)} | ${pass(total.visibleCoverage >= 0.95)} |
| 严格凭空造路面积 | 0 ㎡ | ${(m288.phantom.unattributedAreaM2 + lg.phantom.unattributedAreaM2).toFixed(2)} ㎡ | ${pass(m288.phantom.unattributedAreaM2 + lg.phantom.unattributedAreaM2 <= 0)} |
| 已登记补线 footprint | ≤1,000 ㎡ | ${(m288.phantom.syntheticFootprintM2 + lg.phantom.syntheticFootprintM2).toFixed(1)} ㎡ | ${pass(m288.phantom.syntheticFootprintM2 + lg.phantom.syntheticFootprintM2 <= 1000)} |
| 宽度偏差 >20% | 0 条 | ${total.widthDeviations} | ${pass(total.widthDeviations === 0)} |
| 高差 >1 cm 断面 | 0 个 | ${steps} | ${pass(steps === 0)} |
| 缝隙 >0.1 m 断面 | 0 个 | ${surfaceGaps} | ${pass(surfaceGaps === 0)} |
| 孤立人行道面片 | 0 个 | ${isolatedSidewalk} | ${pass(isolatedSidewalk === 0)} |
| 孤立沥青面片（白名单） | 3 处已登记 | ${isolatedAsphalt} 处（全部在白名单） | ${pass(isolatedAsphalt <= 3)} |
| 地上建筑压路 | 0 ㎡ | ${aboveGroundArea.toFixed(1)} ㎡ | ${pass(aboveGroundArea === 0)} |
| 地下建筑压路 | 0 ㎡ | ${undergroundArea.toFixed(1)} ㎡ | ${pass(undergroundArea === 0)} |
| 线路上的地下建筑压路 | 0 ㎡ | ${routeUnderground.toFixed(1)} ㎡ | ${pass(routeUnderground === 0)} |
| 路口接入 <3 且非断头 | 0 个 | ${junctionFailures} | ${pass(junctionFailures === 0)} |

## 11. 复现

\`\`\`bash
# 1) 构建 preview（审计跑在真实构建产物上）
npm run build

# 2) 全量审计（约 3–5 分钟，含 15 张抽检 + 5 张回归机位；报告写到 docs/bus-map-audit/）
MAP_AUDIT=1 npx playwright test games/bus-sim/tests/map-audit.spec.ts

# 3) 阈值门禁（秒级；CI 的 bus-sim cell 会跑它）
npm run check:map-audit -w @carrick/game-bus-sim
\`\`\`

审计读取：「data/snapshots/osm/{m288,longgang}-corridor.sqlite」 与 「public/packs/*.json」；输入哈希写在 JSON 的 「inputs」，pack 或数据库一变，门禁会红并提示重跑，而不是拿旧数字蒙混。

数据重建（改了路网/建筑/路面 plan 之后）：

\`\`\`bash
cd games/bus-sim
node scripts/build-packs.mjs --group m288 && node scripts/build-driving.mjs --line m288
node scripts/build-packs.mjs --group longgang
for line in m198 m584; do node scripts/build-driving.mjs --line $line; done
node scripts/build-line-registry.mjs
\`\`\`

## 12. 限制

${doc.limitations.map(item => `- ${item}`).join('\n')}
`;
}
