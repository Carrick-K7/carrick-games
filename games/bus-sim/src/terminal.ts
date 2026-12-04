import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeLabel } from './labels';
import type { BusRoute } from './data';
import type { QualityLevel } from './quality';

/**
 * 0.4.5 皇庭广场公交首末站：架空层公交场站。
 *
 * 实证（非政府开放数据，README 参数来源表逐条记录）：
 * - 深圳交通百科：公交场站；皇庭广场北侧架空层；占地 7215.52 ㎡；限高 4.3 m；
 *   发车位 7 个纵列分布；M198 停东侧站台。
 * - 深圳新闻网 2019-04-19：占地 7216 ㎡；站内公交停车位 16 个；进出口各 1。
 * - 深圳阳光采购平台 2025-04-25 改造招标：福华路与福田中心五路路口西南侧架空层。
 *
 * 场景只按「规格」建模：顶板净高 4.3 m、7 个纵列发车位、16 个停车位、东侧站台。
 * 7215.52 ㎡ 是真实占地；本模型的顶板投影取 120 m × 62 m（7,440 ㎡），
 * 差 +3.1%，属于「空间摆不下时允许缩放但比例要对」的显式推定值。
 */

export const TERMINAL_STOP_NAME = '皇庭广场公交首末站';
export const TERMINAL_SPEC = {
  areaM2: 7215.52,
  clearHeightM: 4.3,
  departureBays: 7,
  parkingSpaces: 16,
  source: '深圳交通百科 / 深圳新闻网 2019-04-19 / 深圳阳光采购平台 2025-04-25（非政府开放数据）',
} as const;

/**
 * 0.4.18 结构线（大肥鱼 2026-12-01 规格）：不补整面墙，只沿顶板边缘加「柱 + 檐口 + 栏杆」
 * 三类结构线，再立一块场站标牌，让 6 m 跟车视角和街面视角都读得出「下面是空的」。
 *
 * 尺寸取的是「20–60 m 外还能看出是一条线」的值：檐口压顶 0.7 m 高配 0.22 m 阴影缝，
 * 栏杆 1.08 m 高、柱距 3 m，立柱 0.5 m 见方、不越过 4.3 m 净高。实测参数（7215.52 ㎡ /
 * 4.3 m / 7 发车位 / 16 停车位）与路线数据不动。
 */
export const TERMINAL_STRUCTURE = {
  eave: { copingHeightM: 0.7, copingDepthM: 0.42, revealHeightM: 0.22, revealDepthM: 0.32 },
  railing: { heightM: 1.08, postSpacingM: 3, postSizeM: 0.1, railHeightM: 0.07, toePlateHeightM: 0.16 },
  columns: { sizeM: 0.5, kerbInsetM: 1.4, deckEdgeInsetM: 0.3, rearInsetM: 3, color: 0x5c6468 },
  sign: { alongM: 10, edgeOffsetM: 0.32, widthM: 6.4, heightM: 1.25, bottomM: 4.82 },
} as const;

/** 檐口下的两排立柱与外圈梁对齐，顶板侧沿一柱一梁，读起来才像结构而不是贴片。 */
const COLUMN_ALONGS = [-28, -12, 4, 20, 36, 52, 68, 86];

export interface TerminalBay {
  alongM: number;
  lateralM: number;
  widthM: number;
  lengthM: number;
}

export interface TerminalLayout {
  enabled: true;
  stopName: string;
  /** Route tangent heading (radians) at the first stop's route distance. */
  heading: number;
  /** Lane anchor of the first stop (map metres); the local frame origin. */
  anchor: { x: number; y: number };
  /** Local +X is along the route, +Z (map -y side) is the right-hand kerb side. */
  footprint: { alongFromM: number; alongToM: number; lateralFromM: number; lateralToM: number; areaM2: number };
  roof: { alongM: number; lateralM: number; widthM: number; lengthM: number; clearHeightM: number };
  bays: TerminalBay[];
  parking: TerminalBay[];
  platform: TerminalBay;
  /** 0.4.11 readable roof: solid segments, an open kerb-side band and a glazed skylight. */
  roofPlan: {
    /** Open band from the kerb edge; no slab above the platform front, so the follow
     *  camera can see the bays/paint instead of a solid grey plane. */
    openFrontM: number;
    segments: Array<{ alongM: number; lateralM: number; lengthM: number; widthM: number }>;
    openings: Array<{ alongM: number; lateralM: number; lengthM: number; widthM: number; glass: boolean }>;
  };
  /** Frozen Amap stop coordinate, in the terminal. */
  frozenStop: { x: number; y: number; alongM: number; lateralM: number };
  /** Rendered boarding point: the kerb platform centre where the bus door opens. */
  boarding: { x: number; y: number; alongM: number; lateralM: number; laneDistanceM: number; insidePlatform: boolean };
  platformContainsFrozenStop: boolean;
}

function headingAt(route: BusRoute, distance: number): number {
  const points = route.points;
  if (points.length < 2) return 0;
  let travelled = 0;
  for (let index = 1; index < points.length; index++) {
    const a = points[index - 1], b = points[index];
    const dx = b.x - a.x, dy = b.y - a.y;
    const segment = Math.hypot(dx, dy);
    if (segment <= 0) continue;
    if (travelled + segment >= distance || index === points.length - 1) {
      const next = points[Math.min(points.length - 1, index + 1)];
      const sx = next.x - b.x, sy = next.y - b.y;
      const length = Math.hypot(sx, sy) || segment;
      return Math.atan2((dy / segment + sy / length) / 2, (dx / segment + sx / length) / 2);
    }
    travelled += segment;
  }
  return 0;
}

export function isTerminalRoute(route: BusRoute): boolean {
  return route.stops.length > 0 && route.stops[0].name === TERMINAL_STOP_NAME;
}

function contains(bay: TerminalBay, alongM: number, lateralM: number): boolean {
  return Math.abs(alongM - bay.alongM) <= bay.lengthM / 2 + 1e-6
    && Math.abs(lateralM - bay.lateralM) <= bay.widthM / 2 + 1e-6;
}

/** Pure layout builder: no THREE, no DOM. Unit tests read this directly. */
export function terminalLayout(route: BusRoute): TerminalLayout | null {
  if (!isTerminalRoute(route)) return null;
  const stop = route.stops[0];
  const heading = headingAt(route, stop.routeDistance);
  const tangent = { x: Math.cos(heading), y: Math.sin(heading) };
  const right = { x: Math.sin(heading), y: -Math.cos(heading) };
  const anchor = { x: stop.anchorX ?? stop.x, y: stop.anchorY ?? stop.y };
  const rel = (x: number, y: number) => ({ along: (x - anchor.x) * tangent.x + (y - anchor.y) * tangent.y, lateral: (x - anchor.x) * right.x + (y - anchor.y) * right.y });
  const frozen = rel(stop.x, stop.y);
  const laneHalf = Math.max(1.5, (stop.laneWidth ?? 3.5) / 2);
  const lateralFrom = laneHalf + 0.2;
  const lateralTo = lateralFrom + 60;
  const alongFrom = -30, alongTo = 90;
  const platformDepth = 26;
  const platform = { alongM: 0, lateralM: lateralFrom + platformDepth / 2, widthM: platformDepth, lengthM: 30 };
  const boardingLateral = laneHalf + 0.17 + 1.2;
  const boarding = {
    alongM: 0,
    lateralM: boardingLateral,
    laneDistanceM: boardingLateral,
    insidePlatform: false,
  };
  boarding.insidePlatform = Math.abs(boarding.alongM - platform.alongM) <= platform.lengthM / 2
    && Math.abs(boarding.lateralM - platform.lateralM) <= platform.widthM / 2;
  const toWorld = (along: number, lateral: number) => ({ x: anchor.x + tangent.x * along + right.x * lateral, y: anchor.y + tangent.y * along + right.y * lateral });
  const boardingPoint = toWorld(boarding.alongM, boarding.lateralM);
  const bays: TerminalBay[] = [];
  for (let index = 0; index < TERMINAL_SPEC.departureBays; index++) {
    bays.push({ alongM: -18 + index * 15, lateralM: lateralFrom + 31.75, widthM: 3.5, lengthM: 14 });
  }
  const parking: TerminalBay[] = [];
  for (let row = 0; row < 2; row++) {
    for (let index = 0; index < 8; index++) {
      parking.push({ alongM: -24 + index * 7, lateralM: lateralFrom + 42 + row * 7.5, widthM: 6, lengthM: 2.8 });
    }
  }
  const platformBay = { alongM: platform.alongM, lateralM: platform.lateralM, widthM: platform.widthM, lengthM: platform.lengthM };
  // 0.4.11: a fully closed 120 x 62 m slab reads as a grey plane from the 6 m follow camera.
  // Keep a 10 m open band along the kerb (beams + columns still read as the elevated slab)
  // and a glazed 8 m skylight over the parking rows, so bays and parking paint are visible.
  const openFront = 10;
  const solidFrom = lateralFrom + openFront;
  // Glazed bands directly above the bay row and the two parking rows, so the overview
  // camera sees the paint slabs instead of a continuous grey slab.
  const bayGlass = { from: lateralFrom + 28, to: lateralFrom + 36 };
  const parkingGlass = { from: lateralFrom + 40, to: lateralFrom + 54 };
  const middle = (alongFrom + alongTo) / 2, span = alongTo - alongFrom;
  const glass = (from: number, to: number) => ({ alongM: middle, lateralM: (from + to) / 2, lengthM: span, widthM: to - from, glass: true });
  const roofPlan = {
    openFrontM: openFront,
    segments: [
      { alongM: middle, lateralM: (solidFrom + bayGlass.from) / 2, lengthM: span, widthM: bayGlass.from - solidFrom },
      { alongM: middle, lateralM: (bayGlass.to + parkingGlass.from) / 2, lengthM: span, widthM: parkingGlass.from - bayGlass.to },
      { alongM: middle, lateralM: (parkingGlass.to + lateralTo) / 2, lengthM: span, widthM: lateralTo - parkingGlass.to },
    ],
    openings: [
      { alongM: middle, lateralM: (lateralFrom + solidFrom) / 2, lengthM: span, widthM: openFront, glass: false },
      glass(bayGlass.from, bayGlass.to),
      glass(parkingGlass.from, parkingGlass.to),
    ],
  };
  return {
    enabled: true,
    stopName: stop.name,
    heading,
    anchor,
    footprint: { alongFromM: alongFrom, alongToM: alongTo, lateralFromM: lateralFrom, lateralToM: lateralTo, areaM2: (alongTo - alongFrom) * (lateralTo - lateralFrom) },
    roof: { alongM: (alongFrom + alongTo) / 2, lateralM: (lateralFrom - 0.05 + lateralTo) / 2, widthM: lateralTo - (lateralFrom - 0.05), lengthM: alongTo - alongFrom, clearHeightM: TERMINAL_SPEC.clearHeightM },
    bays,
    parking,
    platform: platformBay,
    roofPlan,
    frozenStop: { x: stop.x, y: stop.y, alongM: frozen.along, lateralM: frozen.lateral },
    boarding: { ...boardingPoint, alongM: boarding.alongM, lateralM: boarding.lateralM, laneDistanceM: boarding.laneDistanceM, insidePlatform: boarding.insidePlatform },
    platformContainsFrozenStop: contains(platformBay, frozen.along, frozen.lateral),
  };
}

/**
 * 0.6.3: terminal materials are cached per (kind, colour) and marked shared so the static
 * structure can be merged by material without invalidating every neighbouring mesh.
 */
const terminalLambertCache = new Map<number, THREE.MeshLambertMaterial>();
const terminalBasicCache = new Map<number, THREE.MeshBasicMaterial>();
function lambert(color: number) {
  const cached = terminalLambertCache.get(color);
  if (cached) return cached;
  const created = new THREE.MeshLambertMaterial({ color });
  created.userData.shared = true;
  terminalLambertCache.set(color, created);
  return created;
}
function basic(color: number) {
  const cached = terminalBasicCache.get(color);
  if (cached) return cached;
  const created = new THREE.MeshBasicMaterial({ color });
  created.userData.shared = true;
  terminalBasicCache.set(color, created);
  return created;
}

/**
 * 0.4.20 W66-2: the east platform is the large beige plane the follow camera looks at, and
 * from 15 m behind the bus it read as one blank apron. Paint the 7 departure bays and the 16
 * parking spaces onto that plane using the same spec counts, so the surface carries the
 * terminal's real information instead of a flat fill. This is paint only — the measured
 * footprint, clear height, bay/parking counts and the apron layout stay untouched.
 */
export interface TerminalPlatformSlot {
  alongM: number;
  lateralM: number;
  /** Slot size along the route, metres. */
  alongSizeM: number;
  /** Slot size across the platform depth, metres. */
  lateralSizeM: number;
}

export interface TerminalPlatformPaintPlan {
  heightM: number;
  bays: TerminalPlatformSlot[];
  parking: TerminalPlatformSlot[];
}

export function terminalPlatformPaint(layout: TerminalLayout): TerminalPlatformPaintPlan {
  const platform = layout.platform;
  const nearLateral = platform.lateralM - platform.widthM / 2;
  // 0.52 m platform slab top (0.18 base + 0.34 slab) + 12 mm so paint never z-fights.
  const heightM = 0.18 + 0.34 + 0.012;
  const bayWidthM = layout.bays[0]?.widthM ?? 3.5;
  const bayDepthM = layout.bays[0]?.lengthM ?? 14;
  const bayStart = platform.alongM - (layout.bays.length * bayWidthM) / 2 + bayWidthM / 2;
  const bays = layout.bays.map((_bay, index) => ({
    alongM: bayStart + index * bayWidthM,
    lateralM: nearLateral + bayDepthM / 2,
    alongSizeM: bayWidthM,
    lateralSizeM: bayDepthM,
  }));
  // Two rows of eight at the rear of the platform. Bay depth + both rows exactly fill the
  // 26 m platform depth, so the paint plan adds no new mass and no new footprint.
  const parkingWidthM = layout.parking[0]?.lengthM ?? 2.8;
  const parkingDepthM = layout.parking[0]?.widthM ?? 6;
  const rowLateral = nearLateral + bayDepthM + parkingDepthM / 2;
  const parkingStart = platform.alongM - (8 * parkingWidthM) / 2 + parkingWidthM / 2;
  const parking = layout.parking.map((_spot, index) => ({
    alongM: parkingStart + (index % 8) * parkingWidthM,
    lateralM: rowLateral + Math.floor(index / 8) * parkingDepthM,
    alongSizeM: parkingWidthM,
    lateralSizeM: parkingDepthM,
  }));
  return { heightM, bays, parking };
}

export interface TerminalPlatformPaintAudit {
  bays: number;
  parking: number;
  heightM: number;
  /** Every platform paint slot lies inside the east platform footprint. */
  insidePlatform: boolean;
}

/** Count the platform paint by object name and prove it sits on the platform, not the apron. */
export function terminalPlatformPaintAudit(layout: TerminalLayout, group: THREE.Group): TerminalPlatformPaintAudit {
  const plan = terminalPlatformPaint(layout);
  const counts = terminalObjectCounts(group);
  const platform = layout.platform;
  const tangent = { x: Math.cos(layout.heading), y: Math.sin(layout.heading) };
  const right = { x: Math.sin(layout.heading), y: -Math.cos(layout.heading) };
  // 0.6.3: slot centres are recorded on the real hierarchy before the merge; the merged
  // terminal no longer has one object per painted slot.
  const recorded = group.userData.terminalPaintCentres as Record<string, Array<{ x: number; y: number }>> | undefined;
  const inside = (name: string) => {
    const centres = recorded?.[name] ?? [];
    // Legacy fallback for a group built before 0.6.3 (tests may construct one by hand).
    if (!recorded) {
      const box = new THREE.Box3(), centre = new THREE.Vector3();
      group.updateMatrixWorld(true);
      group.traverse(object => {
        if (object.name !== name) return;
        box.setFromObject(object).getCenter(centre);
        centres.push({ x: centre.x, y: -centre.z });
      });
    }
    let found = 0;
    for (const centre of centres) {
      const dx = centre.x - layout.anchor.x, dy = centre.y - layout.anchor.y;
      const along = dx * tangent.x + dy * tangent.y;
      const lateral = dx * right.x + dy * right.y;
      if (Math.abs(along - platform.alongM) <= platform.lengthM / 2 + 0.6
        && Math.abs(lateral - platform.lateralM) <= platform.widthM / 2 + 0.6) found += 1;
    }
    return found;
  };
  const bays = counts['站台发车位线'] ?? 0;
  const parking = counts['站台停车位线'] ?? 0;
  return {
    bays, parking, heightM: plan.heightM,
    insidePlatform: (bays === 0 || inside('站台发车位线') === bays)
      && (parking === 0 || inside('站台停车位线') === parking),
  };
}

export interface TerminalStructurePlan {
  /** 柱：kerb（路边一排）/ deck-edge（檐口下一排）/ rear / interior。 */
  columns: Array<{ alongM: number; lateralM: number; role: 'kerb' | 'deck-edge' | 'rear' | 'interior' }>;
  /** 顶板四条边的檐口压顶与阴影缝。lengthAlongM/lengthLateralM 是本地轴长度。 */
  eaves: Array<{ edge: 'kerb' | 'rear' | 'start' | 'end'; alongM: number; lateralM: number; lengthAlongM: number; lengthLateralM: number }>;
  /** 顶板边缘一圈细栏杆：只做线，不做墙。 */
  railing: { runs: Array<{ edge: 'kerb' | 'rear' | 'start' | 'end'; from: { alongM: number; lateralM: number }; to: { alongM: number; lateralM: number } }>; heightM: number; roofTopM: number; postSpacingM: number };
  sign: { alongM: number; lateralM: number; widthM: number; heightM: number; bottomM: number };
}

/** Pure structure plan (no THREE): unit tests assert the "线而不是墙" invariants on it. */
export function terminalStructure(layout: TerminalLayout): TerminalStructurePlan {
  const { alongFromM, alongToM, lateralFromM, lateralToM } = layout.footprint;
  const spanAlong = alongToM - alongFromM;
  const spanLateral = lateralToM - lateralFromM;
  const alongCenter = (alongFromM + alongToM) / 2;
  const lateralCenter = (lateralFromM + lateralToM) / 2;
  const frontEdge = lateralFromM + layout.roofPlan.openFrontM;
  const coping = TERMINAL_STRUCTURE.eave;
  const columns: TerminalStructurePlan['columns'] = [];
  for (const alongM of COLUMN_ALONGS) {
    columns.push({ alongM, lateralM: lateralFromM + TERMINAL_STRUCTURE.columns.kerbInsetM, role: 'kerb' });
    columns.push({ alongM, lateralM: frontEdge - TERMINAL_STRUCTURE.columns.deckEdgeInsetM, role: 'deck-edge' });
  }
  // The rear/interior rows are the 0.4.5 positions; the kerb and deck-edge rows are 0.4.18.
  for (const alongM of [-28, 0, 30, 60, 88]) columns.push({ alongM, lateralM: lateralToM - TERMINAL_STRUCTURE.columns.rearInsetM, role: 'rear' });
  for (const alongM of [15, 45]) columns.push({ alongM, lateralM: lateralCenter, role: 'interior' });
  const roofEdge = (edge: 'kerb' | 'rear' | 'start' | 'end') => {
    if (edge === 'kerb') return { alongM: alongCenter, lateralM: frontEdge, lengthAlongM: spanAlong, lengthLateralM: coping.copingDepthM };
    if (edge === 'rear') return { alongM: alongCenter, lateralM: lateralToM, lengthAlongM: spanAlong, lengthLateralM: coping.copingDepthM };
    if (edge === 'start') return { alongM: alongFromM, lateralM: lateralCenter, lengthAlongM: coping.copingDepthM, lengthLateralM: spanLateral };
    return { alongM: alongToM, lateralM: lateralCenter, lengthAlongM: coping.copingDepthM, lengthLateralM: spanLateral };
  };
  const edges = ['kerb', 'rear', 'start', 'end'] as const;
  return {
    columns,
    eaves: edges.map(edge => ({ edge, ...roofEdge(edge) })),
    railing: {
      runs: [
        { edge: 'kerb', from: { alongM: alongFromM, lateralM: frontEdge }, to: { alongM: alongToM, lateralM: frontEdge } },
        { edge: 'rear', from: { alongM: alongFromM, lateralM: lateralToM }, to: { alongM: alongToM, lateralM: lateralToM } },
        { edge: 'start', from: { alongM: alongFromM, lateralM: lateralFromM }, to: { alongM: alongFromM, lateralM: lateralToM } },
        { edge: 'end', from: { alongM: alongToM, lateralM: lateralFromM }, to: { alongM: alongToM, lateralM: lateralToM } },
      ],
      heightM: TERMINAL_STRUCTURE.railing.heightM,
      roofTopM: TERMINAL_SPEC.clearHeightM + 0.4,
      postSpacingM: TERMINAL_STRUCTURE.railing.postSpacingM,
    },
    sign: {
      alongM: TERMINAL_STRUCTURE.sign.alongM,
      lateralM: frontEdge + TERMINAL_STRUCTURE.sign.edgeOffsetM,
      widthM: TERMINAL_STRUCTURE.sign.widthM,
      heightM: TERMINAL_STRUCTURE.sign.heightM,
      bottomM: TERMINAL_STRUCTURE.sign.bottomM,
    },
  };
}

function slab(widthM: number, heightM: number, depthM: number, color: number, name: string, x: number, y: number, z: number, rotationY: number) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(widthM, heightM, depthM), lambert(color));
  mesh.name = name;
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotationY;
  return mesh;
}

/** Build the terminal in world coordinates; local frame: +X along the route, +Z to the right. */
export function buildTerminalGroup(layout: TerminalLayout, _quality: QualityLevel): THREE.Group {
  const group = new THREE.Group();
  group.name = `terminal ${layout.stopName}`;
  group.userData.terminal = layout;
  const tangent = { x: Math.cos(layout.heading), y: Math.sin(layout.heading) };
  const right = { x: Math.sin(layout.heading), y: -Math.cos(layout.heading) };
  const at = (along: number, lateral: number) => ({
    x: layout.anchor.x + tangent.x * along + right.x * lateral,
    y: layout.anchor.y + tangent.y * along + right.y * lateral,
  });
  const place = (along: number, lateral: number, height: number) => {
    const point = at(along, lateral);
    return { x: point.x, y: height, z: -point.y };
  };
  const rotation = layout.heading;
  const { alongFromM, alongToM, lateralFromM, lateralToM } = layout.footprint;
  const alongCenter = (alongFromM + alongToM) / 2;
  const lateralCenter = (lateralFromM + lateralToM) / 2;
  const apron = place(alongCenter, lateralCenter, 0.09);
  group.add(slab(alongToM - alongFromM, 0.18, lateralToM - lateralFromM, 0x6d7278, '场站地面', apron.x, apron.y, apron.z, rotation));
  // Roof slab: 4.3 m clear height under a 0.4 m podium slab, extended 2 m over the bus lane
  // edge so the stop reads as "inside the terminal", not a kerbside line.
  const roofGroup = new THREE.Group(); roofGroup.name = '场站顶棚';
  for (const segment of layout.roofPlan.segments) {
    const point = place(segment.alongM, segment.lateralM, TERMINAL_SPEC.clearHeightM + 0.2);
    roofGroup.add(slab(segment.lengthM, 0.4, segment.widthM, 0x8f9396, '顶棚板', point.x, point.y, point.z, rotation));
  }
  group.add(roofGroup);
  // 0.4.11 structure cues: cross beams over the open band, a glazed skylight over the
  // parking rows, and a readable terminal name plate. The front edge beam is the 0.4.18
  // eave coping (one member instead of two coincident boxes that hid each other).
  const beamY = TERMINAL_SPEC.clearHeightM + 0.12;
  const frontEdge = layout.footprint.lateralFromM + layout.roofPlan.openFrontM;
  for (const along of [-28, -12, 4, 20, 36, 52, 68, 86]) {
    const point = place(along, layout.footprint.lateralFromM + layout.roofPlan.openFrontM / 2, beamY);
    group.add(slab(0.35, 0.4, layout.roofPlan.openFrontM, 0x3c4347, '顶棚梁', point.x, point.y, point.z, rotation));
  }
  for (const opening of layout.roofPlan.openings.filter(item => item.glass)) {
    const point = place(opening.alongM, opening.lateralM, TERMINAL_SPEC.clearHeightM + 0.1);
    const pane = new THREE.Mesh(new THREE.BoxGeometry(opening.lengthM, 0.06, opening.widthM), new THREE.MeshLambertMaterial({ color: 0x9fc6d8, transparent: true, opacity: 0.35 }));
    pane.name = '场站天窗';
    pane.position.set(point.x, point.y, point.z);
    pane.rotation.y = rotation;
    group.add(pane);
  }
  // 0.4.18 场站标牌：立在顶板侧沿、面朝来车方向的一块牌子，不做门头墙。
  const structure = terminalStructure(layout);
  {
    const sign = structure.sign;
    const postHeight = sign.bottomM - (TERMINAL_SPEC.clearHeightM + 0.4);
    for (const lateral of [sign.lateralM - sign.widthM / 2 + 0.3, sign.lateralM + sign.widthM / 2 - 0.3]) {
      const point = place(sign.alongM, lateral, TERMINAL_SPEC.clearHeightM + 0.4 + postHeight / 2);
      group.add(slab(0.14, postHeight, 0.14, 0x3c4347, '场站站名牌立柱', point.x, point.y, point.z, rotation));
    }
    const plate = place(sign.alongM, sign.lateralM, sign.bottomM + sign.heightM / 2);
    group.add(slab(0.1, sign.heightM + 0.1, sign.widthM + 0.1, 0x2f363a, '场站站名牌背板', plate.x, plate.y, plate.z, rotation));
    const labelPoint = place(sign.alongM - 0.06, sign.lateralM, sign.bottomM + sign.heightM / 2);
    let signMesh: THREE.Object3D;
    try {
      signMesh = makeLabel(layout.stopName, sign.widthM, sign.heightM, { font: 64 }).mesh;
      signMesh.position.set(labelPoint.x, labelPoint.y, labelPoint.z);
      signMesh.rotation.y = rotation - Math.PI / 2;
    } catch {
      // Node tests have no canvas; a plain plate keeps the structure audit meaningful.
      signMesh = slab(0.02, sign.heightM, sign.widthM, 0xf4f0e6, '场站站名', labelPoint.x, labelPoint.y, labelPoint.z, rotation);
    }
    signMesh.name = '场站站名';
    group.add(signMesh);
  }
  // 0.4.18 沿街两排立柱：路边一排在檐口下沿，顶板边缘一排在梁下，撑起「下面是空的」。
  for (const column of structure.columns) {
    const point = place(column.alongM, column.lateralM, TERMINAL_SPEC.clearHeightM / 2);
    group.add(slab(TERMINAL_STRUCTURE.columns.sizeM, TERMINAL_SPEC.clearHeightM, TERMINAL_STRUCTURE.columns.sizeM, TERMINAL_STRUCTURE.columns.color, '场站立柱', point.x, point.y, point.z, rotation));
  }
  // An interior back wall and three rooftop units keep the 4.3 m deck from reading as
  // a floating plate; the deck edge itself is now the coping + railing above.
  const perimeter = (alongM: number, lateralM: number, widthM: number, depthM: number, heightM: number, yM: number, name: string, color: number) => {
    const point = place(alongM, lateralM, yM);
    group.add(slab(widthM, heightM, depthM, color, name, point.x, point.y, point.z, rotation));
  };
  const roofTopY = TERMINAL_SPEC.clearHeightM + 0.4;
  const spanAlong = alongToM - alongFromM;
  const spanLateral = lateralToM - lateralFromM;
  // 0.4.18: the 0.8 m parapet band is replaced by the eave coping + thin railing below,
  // so the deck edge reads as a line instead of a low solid wall.
  for (const [along, lateral, widthM, depthM] of [[-18, lateralFromM + 8, 6, 4], [30, lateralFromM + 12, 7, 5], [66, lateralFromM + 6, 5, 4]] as const) {
    perimeter(along, lateral, widthM, depthM, 1.1, roofTopY + 0.55, '屋顶设备', 0x9a9c98);
  }
  for (const segment of layout.roofPlan.segments) {
    const soffitPoint = place(segment.alongM, segment.lateralM, TERMINAL_SPEC.clearHeightM - 0.035);
    const soffit = new THREE.Mesh(new THREE.BoxGeometry(segment.lengthM, 0.05, segment.widthM), basic(0x8d9295));
    soffit.name = '场站顶棚底面';
    soffit.position.set(soffitPoint.x, soffitPoint.y, soffitPoint.z);
    soffit.rotation.y = rotation;
    group.add(soffit);
  }
  for (const along of [-12, 24, 60]) {
    const stripPoint = place(along, lateralFromM + 14, TERMINAL_SPEC.clearHeightM - 0.12);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(24, 0.06, 0.3), basic(0xfff2cc));
    strip.name = '场站照明';
    strip.position.set(stripPoint.x, stripPoint.y, stripPoint.z);
    strip.rotation.y = rotation;
    group.add(strip);
  }
  // 0.4.18 顶板侧沿：浅色檐口压顶 + 深色阴影缝，四条边都只做一条线。
  const coping = TERMINAL_STRUCTURE.eave;
  const roofTopM = structure.railing.roofTopM;
  const band = (widthM: number, heightM: number, depthM: number, color: number, name: string, along: number, lateral: number, height: number) => {
    // Unlit coping/reveal bands: the inward-facing side of a 0.7 m band sits in the
    // deck's own shadow from the follow camera, and a Lambert face turns into exactly
    // the "big grey band" this change is meant to remove.
    const point = place(along, lateral, height);
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(widthM, heightM, depthM), basic(color));
    mesh.name = name;
    mesh.position.set(point.x, point.y, point.z);
    mesh.rotation.y = rotation;
    group.add(mesh);
  };
  for (const edge of structure.eaves) {
    band(edge.lengthAlongM, coping.copingHeightM, edge.lengthLateralM, 0xd8d1bd, '场站檐口',
      edge.alongM, edge.lateralM, roofTopM - coping.copingHeightM / 2);
    band(edge.lengthAlongM + 0.02, coping.revealHeightM, edge.lengthLateralM + 0.02, 0x2b3134, '场站檐口暗缝',
      edge.alongM, edge.lateralM, roofTopM - coping.copingHeightM - coping.revealHeightM / 2);
  }
  // 0.4.18 顶板边缘一圈细栏杆：合并成一个网格（1 次 draw call），只做线不做墙。
  {
    const railing = TERMINAL_STRUCTURE.railing;
    const railHeights = [roofTopM + 0.14, roofTopM + 0.56, roofTopM + railing.heightM - 0.04];
    const pieces: THREE.BufferGeometry[] = [];
    const addPiece = (widthM: number, heightM: number, depthM: number, along: number, lateral: number, height: number) => {
      const point = place(along, lateral, height);
      const geometry = new THREE.BoxGeometry(widthM, heightM, depthM);
      geometry.rotateY(rotation);
      geometry.translate(point.x, point.y, point.z);
      pieces.push(geometry);
    };
    for (const run of structure.railing.runs) {
      const alongRun = run.from.alongM !== run.to.alongM;
      const length = alongRun ? Math.abs(run.to.alongM - run.from.alongM) : Math.abs(run.to.lateralM - run.from.lateralM);
      const posts = Math.max(2, Math.round(length / railing.postSpacingM) + 1);
      for (let index = 0; index < posts; index++) {
        const t = index / (posts - 1);
        addPiece(railing.postSizeM, railing.heightM, railing.postSizeM,
          run.from.alongM + (run.to.alongM - run.from.alongM) * t,
          run.from.lateralM + (run.to.lateralM - run.from.lateralM) * t,
          roofTopM + railing.heightM / 2);
      }
      const midAlong = (run.from.alongM + run.to.alongM) / 2;
      const midLateral = (run.from.lateralM + run.to.lateralM) / 2;
      for (const height of railHeights) {
        if (alongRun) addPiece(length, railing.railHeightM, 0.06, midAlong, midLateral, height);
        else addPiece(0.06, railing.railHeightM, length, midAlong, midLateral, height);
      }
      // Toe plate: a 0.16 m band at the deck edge keeps the railing readable at 40–60 m
      // where three 7 cm rails are under a pixel wide.
      if (alongRun) addPiece(length, railing.toePlateHeightM, 0.06, midAlong, midLateral, roofTopM + railing.toePlateHeightM / 2);
      else addPiece(0.06, railing.toePlateHeightM, length, midAlong, midLateral, roofTopM + railing.toePlateHeightM / 2);
    }
    const merged = mergeGeometries(pieces, false);
    if (merged) {
      const mesh = new THREE.Mesh(merged, lambert(0x39424a));
      mesh.name = '场站栏杆';
      group.add(mesh);
    }
    for (const piece of pieces) piece.dispose();
  }
  perimeter(alongCenter, lateralToM - 0.3, spanAlong - 0.6, 0.35, TERMINAL_SPEC.clearHeightM, TERMINAL_SPEC.clearHeightM / 2 + 0.09, '场站背景墙', 0x8a8577);
  // East platform: 30 m along the kerb, 26 m deep, 0.34 m above the apron.
  const platformPoint = place(layout.platform.alongM, layout.platform.lateralM, 0.18 + 0.17);
  group.add(slab(layout.platform.lengthM, 0.34, layout.platform.widthM, 0xb9b3a4, '东侧站台', platformPoint.x, platformPoint.y, platformPoint.z, rotation));
  const marking = (parent: THREE.Group, along: number, lateral: number, widthM: number, depthM: number) => {
    const point = place(along, lateral, 0.2);
    parent.add(slab(widthM, 0.02, depthM, 0xf6f8f7, '停车线', point.x, point.y, point.z, rotation));
  };
  // 0.4.20 W66-2: the 30 x 26 m east platform is the beige plane the follow camera sees.
  // Paint the spec's 7 departure bays and 16 parking spaces onto it as a visible plan. The
  // paint lives inside the same named groups as the apron outlines, so the 7/16 acceptance
  // counts stay unchanged; the separate '站台发车位线' / '站台停车位线' child groups are what
  // the platform gate counts by object name.
  const platformPaint = terminalPlatformPaint(layout);
  const paintSlot = (parent: THREE.Group, slot: TerminalPlatformSlot, name: string) => {
    const child = new THREE.Group(); child.name = name;
    const line = (along: number, lateral: number, widthM: number, depthM: number) => {
      const point = place(along, lateral, platformPaint.heightM);
      child.add(slab(widthM, 0.02, depthM, 0xf6f8f7, '站台标线', point.x, point.y, point.z, rotation));
    };
    line(slot.alongM - slot.alongSizeM / 2, slot.lateralM, 0.18, slot.lateralSizeM);
    line(slot.alongM + slot.alongSizeM / 2, slot.lateralM, 0.18, slot.lateralSizeM);
    line(slot.alongM, slot.lateralM + slot.lateralSizeM / 2, slot.alongSizeM, 0.18);
    parent.add(child);
  };
  // One named group per departure bay / parking space: the acceptance gate counts
  // 7 bays and 16 spaces, not the individual paint strips.
  for (const [index, bay] of layout.bays.entries()) {
    const bayGroup = new THREE.Group(); bayGroup.name = '发车位标线';
    marking(bayGroup, bay.alongM, bay.lateralM - bay.widthM / 2, bay.lengthM, 0.3);
    marking(bayGroup, bay.alongM, bay.lateralM + bay.widthM / 2, bay.lengthM, 0.3);
    marking(bayGroup, bay.alongM + bay.lengthM / 2, bay.lateralM, 0.3, bay.widthM);
    paintSlot(bayGroup, platformPaint.bays[index], '站台发车位线');
    group.add(bayGroup);
  }
  for (const [index, spot] of layout.parking.entries()) {
    const spotGroup = new THREE.Group(); spotGroup.name = '停车位';
    marking(spotGroup, spot.alongM - spot.lengthM / 2, spot.lateralM, 0.25, spot.widthM);
    marking(spotGroup, spot.alongM + spot.lengthM / 2, spot.lateralM, 0.25, spot.widthM);
    marking(spotGroup, spot.alongM, spot.lateralM + spot.widthM / 2, spot.lengthM, 0.25);
    paintSlot(spotGroup, platformPaint.parking[index], '站台停车位线');
    group.add(spotGroup);
  }
  recordTerminalAudit(group);
  mergeTerminalMeshes(group);
  return group;
}

/** Counts and painted-slot centres are measured on the real hierarchy, before the merge. */
function recordTerminalAudit(group: THREE.Group) {
  group.updateMatrixWorld(true);
  group.userData.terminalCounts = terminalObjectCounts(group);
  const centres: Record<string, Array<{ x: number; y: number }>> = {};
  group.traverse(object => {
    if (object.name !== '站台发车位线' && object.name !== '站台停车位线') return;
    const centre = new THREE.Box3().setFromObject(object).getCenter(new THREE.Vector3());
    (centres[object.name] ??= []).push({ x: centre.x, y: -centre.z });
  });
  group.userData.terminalPaintCentres = centres;
}

/**
 * 0.6.3: merge the static terminal by (material, object name). Buckets keep the object name
 * so the facade raycast still classifies 柱/檐口/栏杆/站名/墙 by its `startsWith` prefixes;
 * the acceptance counts and painted-slot centres were recorded before the merge.
 */
function mergeTerminalMeshes(group: THREE.Group) {
  group.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(group.matrixWorld).invert();
  const buckets = new Map<string, { material: THREE.Material; name: string; list: THREE.BufferGeometry[] }>();
  const consumed: THREE.Mesh[] = [];
  group.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || (mesh as THREE.InstancedMesh).isInstancedMesh || Array.isArray(mesh.material)) return;
    const material = mesh.material as THREE.MeshBasicMaterial | undefined;
    if (!material || material.map || material.transparent || material.userData.shared !== true) return;
    mesh.updateWorldMatrix(true, false);
    const geometry = mesh.geometry.clone();
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    for (const attribute of Object.keys(flat.attributes)) if (attribute !== 'position' && attribute !== 'normal') flat.deleteAttribute(attribute);
    const name = mesh.name || 'part';
    const key = `${material.uuid}|${name}`;
    const bucket = buckets.get(key) ?? { material, name, list: [] };
    bucket.list.push(flat);
    buckets.set(key, bucket);
    consumed.push(mesh);
  });
  let merged = 0;
  for (const bucket of buckets.values()) {
    const combined = bucket.list.length === 1 ? bucket.list[0] : mergeGeometries(bucket.list, false);
    if (bucket.list.length > 1) for (const geometry of bucket.list) geometry.dispose();
    if (!combined) continue;
    const mesh = new THREE.Mesh(combined, bucket.material);
    mesh.name = `${bucket.name} 合并`;
    mesh.userData.merged = true;
    group.add(mesh);
    merged++;
  }
  for (const mesh of consumed) { mesh.removeFromParent(); mesh.geometry.dispose(); }
  group.updateMatrixWorld(true);
}


/** Count the named terminal objects the 0.4.5 acceptance gate reads. */
export function terminalObjectCounts(group: THREE.Group): Record<string, number> {
  // 0.6.3: the structure is merged into per-material meshes; the acceptance counts were
  // taken on the real hierarchy at build time.
  const recorded = group.userData.terminalCounts as Record<string, number> | undefined;
  if (recorded) return { ...recorded };
  const counts: Record<string, number> = {};
  group.traverse(object => {
    if (!object.name) return;
    counts[object.name] = (counts[object.name] ?? 0) + 1;
  });
  return counts;
}

export interface TerminalReadability {
  follow: { bays: number; parking: number };
  overview: { bays: number; parking: number };
  edgeVisible: boolean;
  roofSegments: number;
  beams: number;
}

interface LocalPoint { along: number; lateral: number; height: number }

/** Segment vs axis-aligned box (local terminal frame, metres). */
function segmentHitsBox(a: LocalPoint, b: LocalPoint, min: LocalPoint, max: LocalPoint): boolean {
  let t0 = 0, t1 = 1;
  const axis = (origin: number, delta: number, lo: number, hi: number): boolean => {
    if (Math.abs(delta) < 1e-9) return origin >= lo && origin <= hi;
    let near = (lo - origin) / delta, far = (hi - origin) / delta;
    if (near > far) [near, far] = [far, near];
    t0 = Math.max(t0, near); t1 = Math.min(t1, far);
    return t0 <= t1;
  };
  return axis(a.along, b.along - a.along, min.along, max.along)
    && axis(a.lateral, b.lateral - a.lateral, min.lateral, max.lateral)
    && axis(a.height, b.height - a.height, min.height, max.height);
}

/**
 * 0.4.11 acceptance: from the shipped follow camera (15 m behind the bus, 1.9 m to the
 * right, 6 m high) and from the overview camera, how many bay / parking paint slabs are
 * actually visible (not blocked by the roof or its soffit)? The open kerb band and the
 * glazed skylight exist so these counts stay non-zero instead of the camera seeing one
 * continuous grey slab.
 */
export function terminalReadability(layout: TerminalLayout): TerminalReadability {
  const tangent = { x: Math.cos(layout.heading), y: Math.sin(layout.heading) };
  const right = { x: Math.sin(layout.heading), y: -Math.cos(layout.heading) };
  const local = (worldX: number, worldY: number, height: number): LocalPoint => {
    const dx = worldX - layout.anchor.x, dy = worldY - layout.anchor.y;
    return { along: dx * tangent.x + dy * tangent.y, lateral: dx * right.x + dy * right.y, height };
  };
  const toWorld = (along: number, lateral: number) => ({
    x: layout.anchor.x + tangent.x * along + right.x * lateral,
    y: layout.anchor.y + tangent.y * along + right.y * lateral,
  });
  const followPoint = toWorld(-15, 1.9);
  const followCamera = local(followPoint.x, followPoint.y, 6.0);
  const overviewPoint = toWorld(0, 0);
  const overviewCamera = local(overviewPoint.x + 420, overviewPoint.y - 520, 780);
  const solids = layout.roofPlan.segments;
  const blocks = (camera: LocalPoint, target: LocalPoint) => solids.some(segment => segmentHitsBox(camera, target, {
    along: segment.alongM - segment.lengthM / 2, lateral: segment.lateralM - segment.widthM / 2, height: TERMINAL_SPEC.clearHeightM - 0.06,
  }, {
    along: segment.alongM + segment.lengthM / 2, lateral: segment.lateralM + segment.widthM / 2, height: TERMINAL_SPEC.clearHeightM + 0.4,
  }));
  const count = (camera: LocalPoint, gaps: Array<{ alongM: number; lateralM: number }>) => gaps.filter(gap => !blocks(camera, { along: gap.alongM, lateral: gap.lateralM, height: 0.2 })).length;
  const edgeTarget = { along: 0, lateral: layout.footprint.lateralFromM + layout.roofPlan.openFrontM - 0.6, height: TERMINAL_SPEC.clearHeightM + 0.12 };
  return {
    follow: { bays: count(followCamera, layout.bays), parking: count(followCamera, layout.parking) },
    overview: { bays: count(overviewCamera, layout.bays), parking: count(overviewCamera, layout.parking) },
    edgeVisible: !blocks(followCamera, edgeTarget),
    roofSegments: layout.roofPlan.segments.length,
    beams: 0,
  };
}
