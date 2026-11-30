import * as THREE from 'three';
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

function lambert(color: number) { return new THREE.MeshLambertMaterial({ color }); }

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
  // 0.4.11 structure cues: beams along the open kerb edge and across the open band, a
  // glazed skylight over the parking rows, and a readable terminal name plate.
  const beamY = TERMINAL_SPEC.clearHeightM + 0.12;
  const frontEdge = layout.footprint.lateralFromM + layout.roofPlan.openFrontM;
  {
    const point = place(0, frontEdge, beamY);
    group.add(slab(120, 0.45, 0.45, 0x3c4347, '顶棚梁', point.x, point.y, point.z, rotation));
  }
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
  {
    const signPoint = place(6, frontEdge - 0.1, TERMINAL_SPEC.clearHeightM + 1.1);
    let signMesh: THREE.Object3D | null = null;
    try {
      const label = makeLabel('皇庭广场公交场站', 9, 1.4, { font: 56 });
      signMesh = label.mesh;
      signMesh.position.set(signPoint.x, signPoint.y, signPoint.z);
      signMesh.rotation.y = rotation + Math.PI / 2;
    } catch {
      // Node tests have no canvas; a plain plate keeps the structure audit meaningful.
      signMesh = slab(0.16, 1.4, 9, 0xf4f0e6, '场站站名', signPoint.x, signPoint.y, signPoint.z, rotation);
    }
    signMesh.name = '场站站名';
    group.add(signMesh);
  }
  for (const along of [-28, 0, 30, 60, 88]) {
    for (const lateral of [lateralFromM + 1.2, lateralToM - 3]) {
      const point = place(along, lateral, TERMINAL_SPEC.clearHeightM / 2 + 0.09);
      group.add(slab(0.4, TERMINAL_SPEC.clearHeightM, 0.4, 0x6f7578, '场站立柱', point.x, point.y, point.z, rotation));
    }
  }
  for (const along of [15, 45]) {
    const point = place(along, lateralCenter, TERMINAL_SPEC.clearHeightM / 2 + 0.09);
    group.add(slab(0.4, TERMINAL_SPEC.clearHeightM, 0.4, 0x6f7578, '场站立柱', point.x, point.y, point.z, rotation));
  }
  // Podium reading: a parapet band, a dark eave under the slab edge, an interior back
  // wall and two rooftop units so the 4.3 m deck does not read as a floating plate.
  const perimeter = (alongM: number, lateralM: number, widthM: number, depthM: number, heightM: number, yM: number, name: string, color: number) => {
    const point = place(alongM, lateralM, yM);
    group.add(slab(widthM, heightM, depthM, color, name, point.x, point.y, point.z, rotation));
  };
  const roofTopY = TERMINAL_SPEC.clearHeightM + 0.4;
  const spanAlong = alongToM - alongFromM;
  const spanLateral = lateralToM - lateralFromM;
  // Parapet + eave + rooftop units so the 4.3 m deck reads as a podium roof, and an
  // unlit soffit plane under the slab so the street camera (4.2 m) under the terminal
  // sees a lit ceiling instead of a black underside.
  perimeter(alongCenter, lateralToM - 0.15, spanAlong, 0.3, 0.8, roofTopY + 0.4, '场站女儿墙', 0xb3aa9a);
  perimeter(alongFromM + 0.15, lateralCenter, 0.3, spanLateral, 0.8, roofTopY + 0.4, '场站女儿墙', 0xb3aa9a);
  perimeter(alongToM - 0.15, lateralCenter, 0.3, spanLateral, 0.8, roofTopY + 0.4, '场站女儿墙', 0xb3aa9a);
  for (const [along, lateral, widthM, depthM] of [[-18, lateralFromM + 8, 6, 4], [30, lateralFromM + 12, 7, 5], [66, lateralFromM + 6, 5, 4]] as const) {
    perimeter(along, lateral, widthM, depthM, 1.1, roofTopY + 0.55, '屋顶设备', 0x9a9c98);
  }
  for (const segment of layout.roofPlan.segments) {
    const soffitPoint = place(segment.alongM, segment.lateralM, TERMINAL_SPEC.clearHeightM - 0.035);
    const soffit = new THREE.Mesh(new THREE.BoxGeometry(segment.lengthM, 0.05, segment.widthM), new THREE.MeshBasicMaterial({ color: 0x8d9295 }));
    soffit.name = '场站顶棚底面';
    soffit.position.set(soffitPoint.x, soffitPoint.y, soffitPoint.z);
    soffit.rotation.y = rotation;
    group.add(soffit);
  }
  for (const along of [-12, 24, 60]) {
    const stripPoint = place(along, lateralFromM + 14, TERMINAL_SPEC.clearHeightM - 0.12);
    const strip = new THREE.Mesh(new THREE.BoxGeometry(24, 0.06, 0.3), new THREE.MeshBasicMaterial({ color: 0xfff2cc }));
    strip.name = '场站照明';
    strip.position.set(stripPoint.x, stripPoint.y, stripPoint.z);
    strip.rotation.y = rotation;
    group.add(strip);
  }
  perimeter(alongCenter, lateralFromM + layout.roofPlan.openFrontM, spanAlong, 0.32, 0.3, TERMINAL_SPEC.clearHeightM - 0.05, '场站檐口', 0x2f363a);
  perimeter(alongCenter, lateralToM - 0.16, spanAlong, 0.32, 0.3, TERMINAL_SPEC.clearHeightM - 0.05, '场站檐口', 0x2f363a);
  perimeter(alongFromM + 0.16, lateralCenter, 0.32, spanLateral, 0.3, TERMINAL_SPEC.clearHeightM - 0.05, '场站檐口', 0x2f363a);
  perimeter(alongToM - 0.16, lateralCenter, 0.32, spanLateral, 0.3, TERMINAL_SPEC.clearHeightM - 0.05, '场站檐口', 0x2f363a);
  perimeter(alongCenter, lateralToM - 0.3, spanAlong - 0.6, 0.35, TERMINAL_SPEC.clearHeightM, TERMINAL_SPEC.clearHeightM / 2 + 0.09, '场站背景墙', 0x8a8577);
  // East platform: 30 m along the kerb, 26 m deep, 0.34 m above the apron.
  const platformPoint = place(layout.platform.alongM, layout.platform.lateralM, 0.18 + 0.17);
  group.add(slab(layout.platform.lengthM, 0.34, layout.platform.widthM, 0xb9b3a4, '东侧站台', platformPoint.x, platformPoint.y, platformPoint.z, rotation));
  const marking = (parent: THREE.Group, along: number, lateral: number, widthM: number, depthM: number) => {
    const point = place(along, lateral, 0.2);
    parent.add(slab(widthM, 0.02, depthM, 0xf6f8f7, '停车线', point.x, point.y, point.z, rotation));
  };
  // One named group per departure bay / parking space: the acceptance gate counts
  // 7 bays and 16 spaces, not the individual paint strips.
  for (const bay of layout.bays) {
    const bayGroup = new THREE.Group(); bayGroup.name = '发车位标线';
    marking(bayGroup, bay.alongM, bay.lateralM - bay.widthM / 2, bay.lengthM, 0.3);
    marking(bayGroup, bay.alongM, bay.lateralM + bay.widthM / 2, bay.lengthM, 0.3);
    marking(bayGroup, bay.alongM + bay.lengthM / 2, bay.lateralM, 0.3, bay.widthM);
    group.add(bayGroup);
  }
  for (const spot of layout.parking) {
    const spotGroup = new THREE.Group(); spotGroup.name = '停车位';
    marking(spotGroup, spot.alongM - spot.lengthM / 2, spot.lateralM, 0.25, spot.widthM);
    marking(spotGroup, spot.alongM + spot.lengthM / 2, spot.lateralM, 0.25, spot.widthM);
    marking(spotGroup, spot.alongM, spot.lateralM + spot.widthM / 2, spot.lengthM, 0.25);
    group.add(spotGroup);
  }
  return group;
}

/** Count the named terminal objects the 0.4.5 acceptance gate reads. */
export function terminalObjectCounts(group: THREE.Group): Record<string, number> {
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
