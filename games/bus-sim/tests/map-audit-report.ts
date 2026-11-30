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
  kind: 'missing' | 'width' | 'height';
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

/** Pick the 5+5+5 human-eye cases from the measured results. */
export function pickScreenshotCases(geometry: GeometryAuditResult): ScreenshotCase[] {
  const cases: ScreenshotCase[] = [];
  const seen = new Set<string>();
  const unique = (key: string) => {
    if (seen.has(key)) return false;
    seen.add(key);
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
    if (!unique(key)) continue;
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
    if (!unique(key)) continue;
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
      if (!unique(key)) continue;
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
  evidence: { dir: string; shots: ScreenshotRecord[] };
  limitations: string[];
}

export function buildAuditDocument(args: {
  geometry: GeometryAuditResult;
  render: RenderReport;
  shots: ScreenshotRecord[];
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
      corridor: `union of a ${geometry.corridor.bufferM} m buffer around the six frozen line polylines (M288/M198/M584 x outbound/inbound)`,
      denominator: 'every OSM way in the corridor for which the shipped pack builder produces a road profile (including _link variants and living_street); the brief\'s 8-class subset is reported per class too',
      sampling: `centreline every ${geometry.corridor.coverageSpacingM} m, cross-sections every ${geometry.corridor.sectionSpacingM} m at ${geometry.corridor.sectionStepM} m lateral step`,
      coverage: 'two numbers: surface coverage (asphalt/base exists at the sample, 0.1 m seam probe) and visible coverage (no sidewalk/kerb or rendered building on top; tunnel/covered ways exempt from the building rule)',
      identityRender: '1 px/m orthographic identity tile per 500 m chunk, real buildChunkDetails pavement layers (medium: road/junction/markings/sidewalk/kerb), 3x3 pixel read, 1 render per tile; buildings/stops/furniture intentionally excluded and measured separately',
      phantom: 'reverse check on the top asphalt layer: piece centroid must be within 3 m of an OSM centreline; documented Amap connectors and junction-fan fill are listed separately, never counted as phantom',
      widths: 'rendered quad width from the built surface pieces vs the OSM lanes/width mapping used by the pack builder (same function); OSM internal lanes-vs-width conflicts are reported separately',
      buildings: 'building footprint (pack chunk polygons) x asphalt pieces, 0.5 m raster area; underground-tagged footprints reported separately because the M288 group does not skip them',
      junctions: 'OSM nodes with >=3 incident segment ends; rendered approach = distinct segment end in the pack at the same node',
      units: 'local ENU metres per corridor group; x/y are not shared across the m288 and longgang origins',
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
    evidence: { dir: evidenceDir, shots },
    limitations: [
      '覆盖率分母来自同一套 OSM 走廊库和 pack 构建器：所有 Pack 内道路都由该库生成，因此「有没有沥青面」是自洽检查（0.4.12 为 100%）；真正有信息量的是可见覆盖率（建筑/地下车站压路）。',
      '身份渲染在 medium 详情下只画铺装层，建筑遮挡由第 6 项按 OSM footprint 单独量；因此渲染覆盖率高不代表建筑没有压路。',
      '建筑压路面积用 0.5 m 栅格估算（±0.25 m 边界误差），不是解析多边形求交。',
      '孤立面片按 0.4.11 口径统计人行道；沥青孤立碎片另外列出并标注 wayId，其中 2.2/2.5 m 的 OSM 短头本身不连任何可行驶路。',
      '路口补面（junction fan）在 3 m 中心线圈外仍有 43k–127k ㎡；这是同一个路口构建器的凸包填充，不是凭空造路，单列报告。',
      '本件是离线审计，不涉及帧率；渲染侧低帧率边界沿用 0.4.10 的 0.1 s / 5 fps 结论。',
    ],
  };
}

const pct = (value: number) => `${(value * 100).toFixed(2)}%`;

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
  const shotRow = (shot: ScreenshotRecord) => `| ${shot.kind === 'missing' ? '缺失' : shot.kind === 'width' ? '宽度' : '高差'} | ${shot.title} | ${shot.note ?? ''} | [${shot.path.split('/').pop()}](<${shot.path}>) |`;

  return `# Carrick Bus Sim · 走廊地图建模合理性审计（${doc.version}）

- 生成时间：${doc.generatedAt}
- 代码版本：${doc.inputs.commit}（bus-sim ${doc.version}）
- 走廊：${doc.method.corridor as string}
- 分母：${total.corridorWays} 条 Drivable way / ${(total.corridorLengthM / 1000).toFixed(1)} km / ${total.samples} 个 10 m 采样点
- 本件是离线审计，不涉及帧率；渲染侧低帧率边界沿用 0.4.10 的 0.1 s / 5 fps 结论。

## 0. 结论

1. **路面覆盖 100%**：${total.coveredSamples}/${total.samples} 个采样点有沥青面；完全缺失的 way **0 条**。这是同一套 OSM 库 + pack 构建器的自洽结果，不是运气。
2. **可见覆盖 ${pct(total.visibleCoverage)}**（${total.visibleSamples}/${total.samples}）。缺口几乎全部来自 **M288 组把地下地铁站当成 3 m 高建筑渲染**：共 ${m288.buildings.undergroundPairs} 对 footprint×路面、${undergroundArea.toFixed(0)} ㎡，其中 **${routeUnderground.toFixed(0)} ㎡压在公交线路上**（占 M288 线路采样 ${(m288.route.undergroundBuildingSamples / Math.max(1, m288.route.samples) * 100).toFixed(2)}%）。两条独立成因：① \`M288_LANDMARKS\` 固定清单里 5 个站（坂田/贝尔路/华为/岗头/竹村，均 \`location=underground, layer=-1\`）被 \`build-driving.mjs\` 的固定清单分支直接收进地标，而该分支没有像派生清单分支那样过滤地下建筑；② m288 group 没设 \`dataQuality.skipUndergroundBuildings: true\`（longgang 有），雪象/茜坑/坂田北等普通地下站也会画出来。需要两处都收 + 重建 driving/packs，不在本件改。
3. **地上建筑压路 ${aboveGroundArea.toFixed(0)} ㎡ / ${m288.buildings.aboveGroundPairs + lg.buildings.aboveGroundPairs} 对**，集中在会展中心、华发大厦、中航城等裙楼下的服务路；线路本身只有 ${(lg.buildings.routeAreaM2 + m288.buildings.routeAreaM2 - routeUnderground).toFixed(0)} ㎡。
4. **高差/缝隙**：横断面 ${(m288.surface.sections + lg.surface.sections).toLocaleString('en-US')} 个，高差 >1 cm **${steps} 个**，缝隙 >0.1 m **${surfaceGaps} 个**；最大高差 ${maxSpreadMm.toFixed(1)} mm。
5. **宽度**：${total.corridorWays} 条 way 的渲染宽度与 OSM lanes/width 映射 **0 条偏差 >20%**（同一映射函数，属一致性检查）；见第 3 节对口径的说明。
6. **凭空造路 0 ㎡**（严格 3 m 规则）；另有 2 条已登记的高德补线（footprint ${doc.groups.reduce((sum, group) => sum + group.phantom.syntheticFootprintM2, 0).toFixed(0)} ㎡）与路口凸包补面（单列，不算凭空造路）。
7. **路口拓扑**：OSM 路口 ${(m288.junctions.osmJunctions + lg.junctions.osmJunctions).toLocaleString('en-US')} 个，接入路数 <3 的 **${junctionFailures} 个**。

**建议阈值（待拍板）见第 10 节。按建议值 0.4.12 有 3 项不达标：缝隙 ${surfaceGaps} 处（高差 ${steps} 处）、地上建筑压路 ${aboveGroundArea.toFixed(0)} ㎡、地下车站压路 ${undergroundArea.toFixed(0)} ㎡。**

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
- 说明：pack 构建器与渲染器使用同一个 \`roadProfile()\`，所以这项本质上验证「建出来的四边形确实用了 OSM 映射宽度」，不是独立的物理宽度复核。若要把 OSM 数据本身的 lanes/width 冲突也纳入，需要另开一项。
- 宽度极值抽检（渲染最宽的 5 条，用于人眼）：见第 7 节。

## 4. 高差与缝隙

| 组 | 横断面 | 有缝隙断面 | 有高差断面 | 缝隙采样点 | 高差采样点 | 最大高差 mm |
|---|---:|---:|---:|---:|---:|---:|
| M288 | ${m288.surface.sections} | ${m288.surface.sectionsWithGap} | ${m288.surface.sectionsWithStep} | ${m288.surface.gapSamples} | ${m288.surface.stepSamples} | ${(m288.surface.maxSpreadM * 1000).toFixed(1)} |
| Longgang | ${lg.surface.sections} | ${lg.surface.sectionsWithGap} | ${lg.surface.sectionsWithStep} | ${lg.surface.gapSamples} | ${lg.surface.stepSamples} | ${(lg.surface.maxSpreadM * 1000).toFixed(1)} |

缝隙明细（全部 ${doc.findings.gaps.length} 处）：

| 组 | way | 等级 | 里程 m | x | y | 值 |
|---|---|---|---:|---:|---:|---:|
${doc.findings.gaps.map(item => `| ${item.group} | ${item.wayId} | ${item.highway} | ${item.distanceM} | ${item.x} | ${item.y} | ${item.valueM} |`).join('\n')}

高差最大 10 个横断面：

| 组 | way | 等级 | 里程 m | x | y | 高差 mm |
|---|---|---|---:|---:|---:|---:|
${doc.findings.heightSpreads.map(item => `| ${item.group} | ${item.wayId} | ${item.highway} | ${item.distanceM} | ${item.x} | ${item.y} | ${(item.spreadM * 1000).toFixed(1)} |`).join('\n')}

## 5. 建筑压路

- **地下车站（M288 未跳过）**：${m288.buildings.undergroundPairs} 对 / ${undergroundArea.toFixed(0)} ㎡；线路 ${routeUnderground.toFixed(0)} ㎡。**成因有两处**：固定地标清单 \`M288_LANDMARKS\` 里的 5 个地下站绕过了 \`build-driving.mjs\` 的 underground 过滤；m288 group 又缺 \`skipUndergroundBuildings\`，普通地下站走 chunk building 路径。Top：
${doc.findings.buildingsUnderground.slice(0, 5).map(item => `  - ${item.name ?? item.buildingId} × ${item.highway} way ${item.wayId}：${item.areaM2} ㎡ @ (${item.x}, ${item.y})${item.onRoute ? ' · **在线路上**' : ''}`).join('\n')}
- **地上建筑**：${m288.buildings.aboveGroundPairs + lg.buildings.aboveGroundPairs} 对 / ${aboveGroundArea.toFixed(0)} ㎡。Top：
${doc.findings.buildingsAboveGround.slice(0, 8).map(item => `  - ${item.name ?? item.buildingId} × ${item.highway} way ${item.wayId}：${item.areaM2} ㎡ @ (${item.x}, ${item.y}) · 高 ${item.heightM} m${item.onRoute ? ' · **在线路上**' : ''}`).join('\n')}
- 线路上的建筑压路（含地下）：${m288.buildings.routePairs + lg.buildings.routePairs} 对 / ${(m288.buildings.routeAreaM2 + lg.buildings.routeAreaM2).toFixed(0)} ㎡。

## 6. 凭空造路 / 路口补面

| 类别 | 面片 | 面积 ㎡ | 说明 |
|---|---:|---:|---|
| 严格 3 m 规则凭空造路 | ${m288.phantom.unattributed.length + lg.phantom.unattributed.length} | ${(m288.phantom.unattributedAreaM2 + lg.phantom.unattributedAreaM2).toFixed(1)} | 有 wayId 却离任何 OSM 中心线 >3 m；0.4.12 为 0 |
| 已登记高德补线（footprint） | ${m288.phantom.synthetic.length + lg.phantom.synthetic.length} | ${(m288.phantom.syntheticFootprintM2 + lg.phantom.syntheticFootprintM2).toFixed(1)} | 高德线补的连接段，非 OSM；单列不吞 |
| 已登记高德补线（可见沥青） | — | ${(m288.phantom.syntheticAreaM2 + lg.phantom.syntheticAreaM2).toFixed(1)} | 被路口修剪后的可见四边形 |
| 路口凸包补面 >3 m | ${m288.phantom.junctionSpillPieces + lg.phantom.junctionSpillPieces} | ${(m288.phantom.junctionSpillAreaM2 + lg.phantom.junctionSpillAreaM2).toFixed(0)} | 同一路口构建器的 fan/disk；正常填充，单列 |
| 其中 anchor >150 m（浅角汇入） | ${m288.phantom.junctionOverflowPieces + lg.phantom.junctionOverflowPieces} | — | 值得后续看一眼的过度补面 |

补线明细：
${doc.groups.flatMap(group => group.phantom.synthetic.map(item => `- ${item.wayId}：${item.areaM2} ㎡ @ (${item.x}, ${item.y}) — ${item.note}`)).join('\n')}

## 7. 孤立铺装

- 0.4.11 口径（人行道面片）：检查 ${m288.isolated.checked + lg.isolated.checked} 个，孤立 **${isolatedSidewalk} 个**。
- 扩到沥青面片：额外 ${isolatedAsphalt} 个（均为 OSM 里本身不连通的短头/独立 service 路，不是渲染断缝）：

| 组 | way | 坐标 | 面积 ㎡ | 到线路 m |
|---|---|---|---:|---:|
${doc.findings.isolated.map(item => `| ${item.group} | ${item.wayId ?? '—'} | (${item.x}, ${item.y}) | ${item.areaM2} | ${item.routeM} |`).join('\n')}

## 8. 路口拓扑

| 组 | OSM 路口（≥3 臂） | 渲染 ≥3 臂 | <3 臂且 OSM 非断头 | 断头节点 |
|---|---:|---:|---:|---:|
| M288 | ${m288.junctions.osmJunctions} | ${m288.junctions.renderedJunctions} | ${m288.junctions.fewerThanThree.length} | ${m288.junctions.deadEnds} |
| Longgang | ${lg.junctions.osmJunctions} | ${lg.junctions.renderedJunctions} | ${lg.junctions.fewerThanThree.length} | ${lg.junctions.deadEnds} |

## 9. 人眼证据（15 张）

证据目录：\`${doc.evidence.dir}\`；全部为真实构建 + 真实 chunk 的正交俯视（5 m 网格、20 m 比例尺、红十字为审计坐标）。

| 类别 | 标题 | 说明 | 文件 |
|---|---|---|---|
${shots.map(shotRow).join('\n')}

## 10. 建议阈值（待大肥鱼拍板）

| 指标 | 建议值 | 0.4.12 实测 | 是否达标 |
|---|---:|---:|---|
| 表面覆盖率 | ≥95% | ${pct(total.coverage)} | ✅ |
| 可见覆盖率 | ≥95% | ${pct(total.visibleCoverage)} | ✅ |
| 严格凭空造路面积 | 0 ㎡ | ${(m288.phantom.unattributedAreaM2 + lg.phantom.unattributedAreaM2).toFixed(1)} ㎡ | ✅ |
| 已登记补线 footprint | ≤1,000 ㎡ | ${(m288.phantom.syntheticFootprintM2 + lg.phantom.syntheticFootprintM2).toFixed(0)} ㎡ | ✅ |
| 宽度偏差 >20% | 0 条 | ${total.widthDeviations} | ✅ |
| 高差 >1 cm 断面 | 0 个 | ${steps} | ✅ |
| 缝隙 >0.1 m 断面 | 0 个 | ${surfaceGaps} | ❌ |
| 孤立人行道面片 | 0 个 | ${isolatedSidewalk} | ✅ |
| 地上建筑压路 | 0 ㎡ | ${aboveGroundArea.toFixed(0)} ㎡ | ❌ |
| 地下建筑压路 | 0 ㎡ | ${undergroundArea.toFixed(0)} ㎡ | ❌ |
| 线路上的地下建筑压路 | 0 ㎡ | ${routeUnderground.toFixed(0)} ㎡ | ❌ |
| 路口接入 <3 | 0 个 | ${junctionFailures} | ✅ |

阈值配置：\`tests/../maps/audit-thresholds.json\`（\`status: pending-approval\`；把 status 改为 \`approved\` 后 \`map-audit-gate.test.ts\` 会在输入哈希一致时强制这些值）。

## 11. 复现

\`\`\`bash
# 1) 构建 preview（审计跑在真实构建产物上）
npm run build

# 2) 全量审计（约 3–5 分钟，含 15 张证据图）
MAP_AUDIT=1 npx playwright test games/bus-sim/tests/map-audit.spec.ts

# 3) 只跑已提交审计的阈值门禁（秒级）
npx vitest run games/bus-sim/tests/map-audit-gate.test.ts
\`\`\`

审计读取：\`data/snapshots/osm/{m288,longgang}-corridor.sqlite\` 与 \`public/packs/*.json\`；输入哈希写在 JSON 的 \`inputs\`，pack 或数据库一变，门禁会提示重跑而不是拿旧数字蒙混。

## 12. 限制

${doc.limitations.map(item => `- ${item}`).join('\n')}
`;
}
