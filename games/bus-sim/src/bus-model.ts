import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { QualityLevel } from './quality';
import { createLampHalo, lampPalette, type K8Lamps } from './lights';
import type { ShellRig } from './shell-glb';
import { K8_SPECS } from './driving';

/** 前轴单胎：前两个 wheel group 参与转向，后四个只滚。 */
export const FRONT_WHEEL_COUNT = 2;
export interface WheelPose {
  /** Signed path length since reset/jump; forward is positive. */
  odometerMeters: number;
  /** Front-wheel steer angle in radians (positive = left yaw in map frame). */
  steerAngleRad: number;
}

/** Rolling angle for a travelled distance: delta = distance / radius, sign follows direction. */
export function wheelSpinRadians(odometerMeters: number, radiusM: number): number {
  return odometerMeters / Math.max(0.05, Math.abs(radiusM));
}

/**
 * Apply real geometry rotation: every wheel spins about its axle by distance / radius,
 * and the front pair yaws to the steering angle. Euler order YXZ keeps the spin axis
 * aligned with the steered wheel instead of the chassis.
 */
export function applyWheelPose(wheels: THREE.Group[], pose: WheelPose): void {
  for (const [index, wheel] of wheels.entries()) {
    const radius = Number(wheel.userData.radius) || K8_MODEL.wheelRadiusM;
    wheel.rotation.order = 'YXZ';
    wheel.rotation.y = index < FRONT_WHEEL_COUNT ? pose.steerAngleRad : 0;
    wheel.rotation.x = wheelSpinRadians(pose.odometerMeters, radius);
  }
}

/**
 * 公告建模契约（0.3.6 起按 W17-4 验收表，0.9.x 起改按工信部公告对齐）。长/宽/高/轴距/
 * 前后悬/轮距取公告值；轮径取公告轮胎 275/70R22.5 的名义外径 0.9565 m；车高取公告
 * 基础状态 3150 mm（选装顶置膨胀水箱时 3250 mm）。下面标「推定」的量测自参考照片，不是公告表。
 */
export const K8_MODEL = {
  model: K8_SPECS.model,
  /** 公告 10490 mm */
  lengthM: K8_SPECS.lengthM,
  /** 公告 2500 mm（不含后视镜） */
  widthM: K8_SPECS.widthM,
  /** 公告 3150 mm（选装顶置膨胀水箱时 3250 mm） */
  heightM: K8_SPECS.heightM,
  /** 公告 5000 mm */
  wheelbaseM: K8_SPECS.wheelbaseM,
  /** 公告 2330 mm */
  frontOverhangM: K8_SPECS.frontOverhangM,
  /** 公告 3160 mm */
  rearOverhangM: K8_SPECS.rearOverhangM,
  /** 公告接近角 9° */
  approachAngleDeg: K8_SPECS.approachAngleDeg,
  /** 公告离去角 9° */
  departureAngleDeg: K8_SPECS.departureAngleDeg,
  /** 公告轮胎 275/70R22.5 的名义外径 0.9565 m / 2 */
  wheelRadiusM: K8_SPECS.tireOuterRadiusM,
  /** 轮拱开口直径（推定量自参考照片：轮拱内缘 / 轮胎外廓 ≈ 1.24）→ 1.24 × 0.9565 */
  wheelArchOpeningM: 1.186,
  /** 前门净宽（推定：同型低地板双内摆 1.0–1.2 m） */
  frontDoorWidthM: 1.10,
  /** 中门净宽（推定：同型双内摆 1.2–1.4 m） */
  middleDoorWidthM: 1.35,
  /** 门洞净高（推定：低入口公交 1.9–2.1 m） */
  doorHeightM: 2.0,
  /** 一级踏步 / 门槛离地（W17-4 ≈340 mm） */
  doorThresholdM: 0.34,
  /** 侧窗下沿（参考照片比例推定） */
  windowBottomM: 1.54,
  /** 侧窗上沿（参考照片比例推定） */
  windowTopM: 2.58,
  /** 窗柱宽（参考照片比例推定） */
  windowPillarM: 0.10,
  /** 前挡风玻璃与铅垂面夹角（参考照片比例推定） */
  windshieldRakeDeg: 8,
  /** 前围上圆角半径（参考照片比例推定） */
  frontCornerRadiusM: 0.26,
  /** 后围上圆角半径（参考照片比例推定） */
  rearCornerRadiusM: 0.24,
  /** 双内摆门开启角（推定） */
  doorSwingDeg: 72,
} as const;

const DOOR_SWING_RAD = K8_MODEL.doorSwingDeg * Math.PI / 180;

/** 公告接近角 / 离去角（工信部公告 9°/9°）。 */
export const K8_APPROACH_ANGLE_DEG = K8_MODEL.approachAngleDeg;
export const K8_DEPARTURE_ANGLE_DEG = K8_MODEL.departureAngleDeg;

/**
 * 接近角 / 离去角的切线：与轮胎（半径 R、轮心高 R）相切、与地面成 angleDeg 的直线，在距车轴
 * d 处的离地高度 y = tanθ·d − R·(1/cosθ − 1)。车轴之前 / 之后的任何车身点都不能低于它。
 */
export function overhangLimitM(distanceFromAxleM: number, angleDeg: number, radiusM = K8_MODEL.wheelRadiusM): number {
  const rad = THREE.MathUtils.degToRad(angleDeg);
  return Math.tan(rad) * distanceFromAxleM - radiusM * (1 / Math.cos(rad) - 1);
}

/**
 * 过 (d, y) 且与轮胎相切的直线与地面的夹角（度）：φ + asin(R / L)，φ 为轮心到该点的方位角，
 * L 为轮心到该点的距离。点在轮胎圆内（L ≤ R）时不限制，返回 90。
 */
export function overhangAngleDeg(distanceFromAxleM: number, heightM: number, radiusM = K8_MODEL.wheelRadiusM): number {
  const dy = heightM - radiusM;
  const length = Math.hypot(distanceFromAxleM, dy);
  if (length <= radiusM) return 90;
  return THREE.MathUtils.radToDeg(Math.atan2(dy, distanceFromAxleM) + Math.asin(radiusM / length));
}

/** 建模余量：悬长件下沿比 9° 切线高 3 mm，合并烘焙成 float32 后的舍入不会把顶点压到线下。 */
export const K8_OVERHANG_MARGIN_M = 0.003;

/** 裙边平直段（离地 skirtBottomM）最多能伸到离车轴多远：切线（+余量）升到 skirtBottomM 的地方。 */
export function overhangFlatReachM(angleDeg: number, skirtBottomM: number, radiusM = K8_MODEL.wheelRadiusM): number {
  const rad = THREE.MathUtils.degToRad(angleDeg);
  return (skirtBottomM - K8_OVERHANG_MARGIN_M + radiusM * (1 / Math.cos(rad) - 1)) / Math.tan(rad);
}

export type K8Lights = K8Lamps;

export interface K8BusModel {
  root: THREE.Group;
  body: THREE.Group;
  doors: { front: THREE.Group; middle: THREE.Group };
  wheels: THREE.Group[];
  /** 0.6.3: the six wheels are three InstancedMeshes; call after `applyWheelPose`. */
  syncWheelInstances(): void;
  wheelInstances: THREE.InstancedMesh[];
  axles: { frontZ: number; rearZ: number };
  lights: K8Lights;
  setDoors(front: number, middle: number): void;
  /** 0.9.x Phase 2-7: present when the GLB shell is mounted (the default skin at high/ultra). */
  shell?: ShellRig;
}

export interface K8DoorAudit {
  widthM: number;
  heightM: number;
  thresholdM: number;
  /** Door centre along the body axis, positive toward the front bumper (m). */
  centerZM: number;
  /** 0.4.2: which side of the bus the door serves; the right side is -X body local. */
  side: 'right';
  /** Door hinge lateral offset in body local metres (-X = right of the bus). */
  lateralOffsetM: number;
  leafCount: number;
  swingDeg: number;
}

export interface K8ModelAudit {
  model: string;
  dimensions: { lengthM: number; widthM: number; heightM: number; groundClearanceM: number };
  ratios: { lengthToWidth: number; heightToLength: number };
  axles: { wheelbaseM: number; frontOverhangM: number; rearOverhangM: number; frontAxleZ: number; rearAxleZ: number };
  /** 接近 / 离去角（0.9.x Phase 2-6）：实测最小切线角（度）与限制它的车身点（车身坐标）。 */
  angles: { approachDeg: number; departureDeg: number; approachLimit: { zM: number; yM: number } | null; departureLimit: { zM: number; yM: number } | null };
  wheel: { diameterM: number; radiusM: number; archOpeningM: number; archToDiameterRatio: number; diameterToHeightRatio: number };
  doors: { front: K8DoorAudit; middle: K8DoorAudit };
  windows: { bottomM: number; topM: number; bandM: number; bandToHeightRatio: number; pillarWidthM: number; pillarCount: number };
  windshield: { rakeDeg: number };
  fascia: { frontCornerRadiusM: number; rearCornerRadiusM: number };
  measurement: { method: string; excluded: string[]; unit: 'm' };
  /** 0.7.0 GLB shell audit: body-node dimensions and mirror width reported separately. */
  shell?: { bodyNodes: string[]; widthWithMirrorsM: number };
}

type MaterialOptions = { metalness?: number; roughness?: number; emissive?: number };
/**
 * 0.6.1: one material per (colour, quality, options). Before this every `box()` allocated
 * its own material, so merging flat body parts by material was impossible. Shared
 * materials are skipped by `disposeObject` (`userData.shared`), which is what makes the
 * merge stable across quality rebuilds.
 */
const busMaterialCache = new Map<string, THREE.Material>();
function material(color: number, quality: QualityLevel, options: MaterialOptions = {}) {
  const metalness = options.metalness ?? 0.16, roughness = options.roughness ?? 0.52, emissive = options.emissive ?? 0x000000;
  const key = `body|${color}|${quality}|${metalness}|${roughness}|${emissive}`;
  const cached = busMaterialCache.get(key);
  if (cached) return cached;
  const created = quality === 'high' || quality === 'ultra'
    ? new THREE.MeshStandardMaterial({ color, metalness, roughness, emissive })
    : new THREE.MeshLambertMaterial({ color, emissive });
  created.userData.shared = true;
  busMaterialCache.set(key, created);
  return created;
}
/**
 * 0.9.x Phase 2-4：玻璃半透明，车内从车外看得见。深蓝绿底色保留，透明度 0.5（外观取值，
 * 设计验收可调）；不写深度，玻璃后面的内饰与远侧玻璃按绘制顺序混合。
 */
export const K8_GLASS_OPACITY = 0.5;
const glassMaterialCache = new Map<string, THREE.Material>();
function glassMaterial(color: number, quality: QualityLevel) {
  const key = `glass|${color}|${quality}`;
  const cached = glassMaterialCache.get(key);
  if (cached) return cached;
  const created = quality === 'high' || quality === 'ultra'
    ? new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.12, envMapIntensity: 1.1, transparent: true, opacity: K8_GLASS_OPACITY, depthWrite: false })
    : new THREE.MeshLambertMaterial({ color, transparent: true, opacity: K8_GLASS_OPACITY, depthWrite: false });
  created.userData.shared = true;
  glassMaterialCache.set(key, created);
  return created;
}
/** 合并后的静态玻璃（侧窗带 + 后窗）共用一张顶点色透明材质，与 paint / glass 桶分开排序。 */
const glassBucketMaterialCache = new Map<QualityLevel, THREE.Material>();
function glassBucketMaterial(quality: QualityLevel) {
  const cached = glassBucketMaterialCache.get(quality);
  if (cached) return cached;
  const created = quality === 'high' || quality === 'ultra'
    ? new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.12, envMapIntensity: 1.1, transparent: true, opacity: K8_GLASS_OPACITY, depthWrite: false })
    : new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true, opacity: K8_GLASS_OPACITY, depthWrite: false });
  created.userData.shared = true;
  glassBucketMaterialCache.set(quality, created);
  return created;
}
function box(width: number, height: number, depth: number, color: number, quality: QualityLevel, options: MaterialOptions & { x?: number; y?: number; z?: number } = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material(color, quality, options));
  mesh.position.set(options.x ?? 0, options.y ?? 0, options.z ?? 0);
  return mesh;
}
/** Soft body panels. Low/medium keep boxes for the software-rendered floor. */
function rounded(width: number, height: number, depth: number, radius: number, color: number, quality: QualityLevel, options: MaterialOptions & { x?: number; y?: number; z?: number } = {}) {
  const geometry = quality === 'high' || quality === 'ultra'
    ? new RoundedBoxGeometry(width, height, depth, 2, radius)
    : new THREE.BoxGeometry(width, height, depth);
  const mesh = new THREE.Mesh(geometry, material(color, quality, options));
  mesh.position.set(options.x ?? 0, options.y ?? 0, options.z ?? 0);
  return mesh;
}
/**
 * 0.4.22 穿模修复：尾灯与灯壳留 5 mm 间隙（0.4.21 只差 1 mm，远看出现红白横纹），
 * 车顶天线底面落到车顶 2.98 m（0.4.21 浮空 2 cm）。
 */
const ROOF_TOP_Y_M = 2.98;
const ANTENNA_HEIGHT_M = 0.16;
const ANTENNA_CENTER_Y_M = ROOF_TOP_Y_M + ANTENNA_HEIGHT_M / 2;
export const REAR_HOUSING_DEPTH_M = 0.03;
export const REAR_HOUSING_Z_M = -5.222;
export const REAR_LAMP_DEPTH_M = 0.003;
export const REAR_LAMP_Z_M = -5.2435;
/**
 * 尾围板的斜边厚度（ExtrudeGeometry 的 bevelThickness，非 low 档才有）。
 * Phase 2-5：尾围板原本在 −5.177 m，斜边让它的外表面正好落在 −5.245 m，与尾灯外表面共面，
 * 尾灯上半截（1.09–1.18 m）在实机上出现红白横纹；尾围板整体内收 4 mm。
 */
export const FASCIA_BEVEL_M = 0.018;
export const REAR_PANEL_Z_M = -5.173;

export function rearAssemblyAudit() {
  const housingRear = REAR_HOUSING_Z_M - REAR_HOUSING_DEPTH_M / 2;
  const lampRear = REAR_LAMP_Z_M + REAR_LAMP_DEPTH_M / 2;
  const antennaBaseY = ANTENNA_CENTER_Y_M - ANTENNA_HEIGHT_M / 2;
  return {
    lampHousingClearanceM: housingRear - lampRear,
    antennaBaseY,
    antennaBaseAboveRoofM: antennaBaseY - ROOF_TOP_Y_M,
  };
}

/** Text/plate decals never count toward the envelope measurement: they sit millimetres proud of the paint. */
function textPlaneUncached(text: string, width: number, height: number, foreground = '#effbff', background: string | null = '#0b3f7c', fontPx = 76, canvasWidth = 512) {
  let texture: THREE.CanvasTexture | null = null;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), background !== null
    ? new THREE.MeshBasicMaterial({ color: foreground })
    : new THREE.MeshBasicMaterial({ color: foreground, transparent: true }));
  if (typeof document !== 'undefined') {
    // 车牌等窄贴花用更窄的画布，字形不被横向压扁。
    const canvas = document.createElement('canvas'); canvas.width = canvasWidth; canvas.height = 128;
    const context = canvas.getContext('2d')!;
    if (background) { context.fillStyle = background; context.fillRect(0, 0, canvas.width, canvas.height); }
    context.fillStyle = foreground; context.textAlign = 'center'; context.textBaseline = 'middle';
    // Long line/destination names must shrink, never clip: fit inside the 512×128 texture.
    let font = fontPx;
    context.font = `700 ${font}px sans-serif`;
    while (font > 16 && context.measureText(text).width > canvas.width - 20) {
      font -= 2; context.font = `700 ${font}px sans-serif`;
    }
    context.fillText(text, canvas.width / 2, canvas.height / 2 + 4);
    texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
    mesh.material = new THREE.MeshBasicMaterial({ map: texture, transparent: background === null });
  }
  mesh.userData.auditExclude = true;
  mesh.userData.decal = true;
  return { mesh, texture };
}

/**
 * 0.9.x Phase 2-4：同文同色的贴花共用一个材质实例，合并后 8 张贴花只剩 5 个绘制单元，
 * 给静态玻璃那张透明网格腾出余量（最差 overview low 正好卡在 80）。
 */
const decalMaterialCache = new Map<string, THREE.MeshBasicMaterial>();
function textPlane(text: string, width: number, height: number, foreground = '#effbff', background: string | null = '#0b3f7c', fontPx = 76, canvasWidth = 512) {
  const key = `${text}|${foreground}|${background}|${fontPx}|${canvasWidth}`;
  let decalMaterial = decalMaterialCache.get(key);
  if (!decalMaterial) {
    decalMaterial = textPlaneUncached(text, width, height, foreground, background, fontPx, canvasWidth).mesh.material as THREE.MeshBasicMaterial;
    decalMaterialCache.set(key, decalMaterial);
  }
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), decalMaterial);
  mesh.userData.auditExclude = true;
  mesh.userData.decal = true;
  return { mesh, texture: decalMaterial.map ?? null };
}
function roundedRectShape(width: number, height: number, radiusTop: number, radiusBottom: number, centerY = 0) {
  const halfWidth = width / 2, halfHeight = height / 2;
  const top = Math.max(0.01, Math.min(radiusTop, halfWidth - 0.01, halfHeight - 0.01));
  const bottom = Math.max(0.01, Math.min(radiusBottom, halfWidth - 0.01, halfHeight - 0.01));
  const shape = new THREE.Shape();
  shape.moveTo(-halfWidth + bottom, centerY - halfHeight);
  shape.lineTo(halfWidth - bottom, centerY - halfHeight);
  shape.quadraticCurveTo(halfWidth, centerY - halfHeight, halfWidth, centerY - halfHeight + bottom);
  shape.lineTo(halfWidth, centerY + halfHeight - top);
  shape.quadraticCurveTo(halfWidth, centerY + halfHeight, halfWidth - top, centerY + halfHeight);
  shape.lineTo(-halfWidth + top, centerY + halfHeight);
  shape.quadraticCurveTo(-halfWidth, centerY + halfHeight, -halfWidth, centerY + halfHeight - top);
  shape.lineTo(-halfWidth, centerY - halfHeight + bottom);
  shape.quadraticCurveTo(-halfWidth, centerY - halfHeight, -halfWidth + bottom, centerY - halfHeight);
  return shape;
}
/** Rounded front/rear silhouette extruded a few centimetres, optionally pierced by a glass opening. */
function fascia(
  width: number, height: number, radiusTop: number, radiusBottom: number, depth: number,
  color: number, quality: QualityLevel,
  options: { end: 'front' | 'rear'; opening?: { width: number; height: number; centerY: number; radius: number } },
) {
  const shape = roundedRectShape(width, height, radiusTop, radiusBottom);
  if (options.opening) shape.holes.push(roundedRectShape(options.opening.width, options.opening.height, options.opening.radius, options.opening.radius, options.opening.centerY));
  const geometry = new THREE.ExtrudeGeometry(shape, {
    depth, bevelEnabled: quality !== 'low', bevelSize: FASCIA_BEVEL_M, bevelThickness: FASCIA_BEVEL_M, bevelSegments: 2, curveSegments: 10,
  });
  geometry.translate(0, 0, -depth / 2);
  const mesh = new THREE.Mesh(geometry, material(color, quality, { metalness: 0.05, roughness: 0.48 }));
  mesh.userData.fascia = { ...options, cornerRadiusM: radiusTop, widthM: width, heightM: height };
  return mesh;
}
/** Flat rounded glass pane facing +Z; put it on a fascia or mirror housing. */
function pane(width: number, height: number, radius: number, color: number, quality: QualityLevel) {
  const geometry = new THREE.ShapeGeometry(roundedRectShape(width, height, radius, radius), 10);
  return new THREE.Mesh(geometry, glassMaterial(color, quality));
}

/**
 * 0.9.x Phase 2-5「干线巴士涂装」的车头形状。照片比例，推定值，不是官方图纸：
 * 青绿下围的顶边 = 中央穹顶（半椭圆）+ 两侧翼（从谷底向外升到 A 柱下），与黑色窗罩的交界处
 * 一圈白色细线；路牌上方是蓝色额部。色值同样由公开照片取色推定。
 */
export const K8_TRUNK_TEAL = 0x33b9a8;
export const K8_TRUNK_RAIL = 0x4a78c0;
export const K8_TRUNK_FRONT = {
  halfWidthM: 1.23,        // 与前围板同宽
  bottomM: 0.95,           // 盖住黑色窗罩与下围板重叠的那一段（窗罩底边）
  valleyM: 1.07,           // 穹顶与翼之间的谷底
  domeHalfWidthM: 0.64,
  domeTopM: 1.27,          // 低于前挡开口底边 1.44
  wingTopM: 1.66,          // 翼尖在车身侧缘
  pinstripeM: 0.02,
  foreheadFromM: 2.73,     // 额部蓝色边带下沿（路牌顶边之上）
} as const;

/** 车头下围顶边折线，从左缘到右缘；右半 = 穹顶 + 翼，左半镜像。 */
export function trunkFrontBoundary(): Array<[number, number]> {
  const { halfWidthM, valleyM, domeHalfWidthM, domeTopM, wingTopM } = K8_TRUNK_FRONT;
  const steps = 24;
  const right: Array<[number, number]> = [];
  for (let index = 0; index <= steps; index++) {
    const angle = (index / steps) * Math.PI / 2;
    right.push([domeHalfWidthM * Math.sin(angle), valleyM + (domeTopM - valleyM) * Math.cos(angle)]);
  }
  for (let index = 1; index <= steps; index++) {
    const t = index / steps;
    right.push([domeHalfWidthM + (halfWidthM - domeHalfWidthM) * t * t, valleyM + (wingTopM - valleyM) * Math.pow(t, 1.1)]);
  }
  const left = right.slice(0, -1).reverse().map(([x, y]) => [-x, y] as [number, number]);
  return [...left, ...right];
}

/** 折线向青绿一侧（下方）偏移 distance；两端保持竖直边，尖角处取两侧法线的平均。 */
function offsetBoundary(boundary: Array<[number, number]>, distance: number): Array<[number, number]> {
  const normal = (from: [number, number], to: [number, number]): [number, number] => {
    const dx = to[0] - from[0], dy = to[1] - from[1], length = Math.hypot(dx, dy) || 1;
    return [-dy / length, dx / length];
  };
  return boundary.map(([x, y], index) => {
    if (index === 0 || index === boundary.length - 1) return [x, y - distance];
    const before = normal(boundary[index - 1], [x, y]), after = normal([x, y], boundary[index + 1]);
    const nx = before[0] + after[0], ny = before[1] + after[1], length = Math.hypot(nx, ny) || 1;
    return [x - distance * nx / length, y - distance * ny / length];
  });
}

function polygonShape(points: Array<[number, number]>): THREE.Shape {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let index = 1; index < points.length; index++) shape.lineTo(points[index][0], points[index][1]);
  shape.closePath();
  return shape;
}

/** 围板轮廓里 foreheadFromM 以上的那一条（额部蓝色边带）；圆角与 fascia() 的轮廓一致。 */
export function trunkForeheadShape(cornerRadiusM: number, widthM = 2.46, heightM = 1.90, centerYM = 1.90): THREE.Shape {
  const cutY = K8_TRUNK_FRONT.foreheadFromM;
  const halfWidth = widthM / 2, top = centerYM + heightM / 2, arcStart = top - cornerRadiusM;
  const rise = Math.min(1, Math.max(0, (cutY - arcStart) / cornerRadiusM));
  const t = 1 - Math.sqrt(1 - rise);                      // 圆角二次曲线升到 cutY 的参数
  const edgeX = halfWidth - cornerRadiusM * t * t, controlX = halfWidth - cornerRadiusM * t;
  const shape = new THREE.Shape();
  shape.moveTo(-edgeX, cutY);
  shape.quadraticCurveTo(-controlX, top, -(halfWidth - cornerRadiusM), top);
  shape.lineTo(halfWidth - cornerRadiusM, top);
  shape.quadraticCurveTo(controlX, top, edgeX, cutY);
  shape.closePath();
  return shape;
}

/** 车头三块薄片：青绿下围、白色细线、蓝色额部。 */
export function trunkFrontShapes(): { apron: THREE.Shape; pinstripe: THREE.Shape; forehead: THREE.Shape } {
  const boundary = trunkFrontBoundary();
  const lower = offsetBoundary(boundary, K8_TRUNK_FRONT.pinstripeM);
  return {
    apron: polygonShape([...lower, [K8_TRUNK_FRONT.halfWidthM, K8_TRUNK_FRONT.bottomM], [-K8_TRUNK_FRONT.halfWidthM, K8_TRUNK_FRONT.bottomM]]),
    pinstripe: polygonShape([...boundary, ...lower.slice().reverse()]),
    forehead: trunkForeheadShape(K8_MODEL.frontCornerRadiusM),
  };
}

/** 干线涂装车头几何的自检值（给单测与审计用，不参与建模）。 */
export function trunkFrontAudit() {
  const boundary = trunkFrontBoundary();
  const at = (x: number) => boundary.reduce((best, point) => (Math.abs(point[0] - x) < Math.abs(best[0] - x) ? point : best));
  return {
    domeTopM: at(0)[1], valleyM: at(K8_TRUNK_FRONT.domeHalfWidthM)[1], wingTopM: at(K8_TRUNK_FRONT.halfWidthM)[1],
    windshieldBottomM: 1.44, pinstripeM: K8_TRUNK_FRONT.pinstripeM, points: boundary.length,
  };
}

function auditExcluded(object: THREE.Object3D): boolean {
  let current: THREE.Object3D | null = object;
  while (current) {
    if (current.userData.auditExclude) return true;
    current = current.parent;
  }
  return false;
}

function auditNumber(value: number, digits = 4): number {
  return Number(value.toFixed(digits));
}

/**
 * Pure measurement of a built K8. It reads the real geometry (Mesh bounding boxes,
 * tyre cylinder radius, glass pane rotation, wheel-arch torus radius) instead of
 * repeating the build constants. Decals and mirrors are excluded because the
 * type-approval width does not include mirrors.
 */
export function measureK8Bus(model: K8BusModel): K8ModelAudit {
  // 0.6.2: the static shell is merged after this measurement was taken on the real
  // geometry (fascia/window band/pillars/wheel arches become part of the shell buckets).
  // The merge keeps every vertex, so the recorded envelope is still this model's envelope;
  // `bus-merge.test.ts` re-checks the merged bounding box against it.
  const snapshot = model.root.userData.envelope as K8ModelAudit | undefined;
  if (snapshot) return JSON.parse(JSON.stringify(snapshot)) as K8ModelAudit;
  const bodyPosition = model.body.position.clone();
  const bodyRotation = model.body.rotation.clone();
  const leafRotations = Object.values(model.doors).flatMap(door => (door.userData.leaves as THREE.Group[] | undefined ?? []).map(leaf => leaf.rotation.clone()));
  try {
    // Audit the static model, not a pitched/rolled frame or an open-door pose.
    model.body.position.set(0, 0, 0); model.body.rotation.set(0, 0, 0);
    for (const door of Object.values(model.doors)) for (const leaf of (door.userData.leaves as THREE.Group[] | undefined ?? [])) leaf.rotation.set(0, 0, 0);
    model.root.updateMatrixWorld(true);
    const inverseRoot = new THREE.Matrix4().copy(model.root.matrixWorld).invert();
    const bounds = new THREE.Box3();
    const windowBounds = new THREE.Box3();
    // 离地间隙单独统计：挡泥板本来就挂得比裙边低，不算车体最低点。
    const clearanceBounds = new THREE.Box3();
    const found: { windshield?: THREE.Mesh; frontFascia?: THREE.Mesh; rearFascia?: THREE.Mesh; wheelArch?: THREE.Mesh } = {};
    const pillars: THREE.Mesh[] = [];
    const localMatrix = new THREE.Matrix4();
    const transformed = new THREE.Box3();
    // 接近 / 离去角：逐顶点量（切线与轮胎相切），限制点记下来供门禁与证据核对。
    const angle = { approachDeg: 90, departureDeg: 90, approachLimit: null as { zM: number; yM: number } | null, departureLimit: null as { zM: number; yM: number } | null };
    const vertex = new THREE.Vector3();
    model.root.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh || !mesh.geometry) return;
      // 0.6.2: instance matrices place each lamp; the InstancedMesh's own geometry box is a
      // unit cube at the body origin and would stretch the measured envelope by -0.5 m.
      if ((mesh as THREE.InstancedMesh).isInstancedMesh) return;
      if (mesh.userData.windshield) found.windshield = mesh;
      if (mesh.userData.fascia) {
        // The front/rear cap is built from an upper (rounded) and a lower (bumper)
        // fascia; the envelope radius is the larger upper-corner value.
        const fascia = mesh.userData.fascia as { end: 'front' | 'rear'; cornerRadiusM: number };
        if (fascia.end === 'front' && (!found.frontFascia || fascia.cornerRadiusM > Number(found.frontFascia.userData.fascia.cornerRadiusM))) found.frontFascia = mesh;
        if (fascia.end === 'rear' && (!found.rearFascia || fascia.cornerRadiusM > Number(found.rearFascia.userData.fascia.cornerRadiusM))) found.rearFascia = mesh;
      }
      if (mesh.userData.wheelArch) found.wheelArch = mesh;
      if (mesh.userData.windowPillar) pillars.push(mesh);
      if (auditExcluded(mesh)) return;
      if (!mesh.geometry.boundingBox) mesh.geometry.computeBoundingBox();
      localMatrix.multiplyMatrices(inverseRoot, mesh.matrixWorld);
      transformed.copy(mesh.geometry.boundingBox!).applyMatrix4(localMatrix);
      bounds.union(transformed);
      if (!mesh.userData.clearanceExclude) clearanceBounds.union(transformed);
      if (mesh.userData.windowBand) windowBounds.union(transformed);
      const position = mesh.geometry.getAttribute('position');
      for (let index = 0; index < position.count; index++) {
        vertex.fromBufferAttribute(position, index).applyMatrix4(localMatrix);
        const frontDistance = vertex.z - model.axles.frontZ;
        if (frontDistance > 0) {
          const deg = overhangAngleDeg(frontDistance, vertex.y);
          if (deg < angle.approachDeg) { angle.approachDeg = deg; angle.approachLimit = { zM: vertex.z, yM: vertex.y }; }
        }
        const rearDistance = model.axles.rearZ - vertex.z;
        if (rearDistance > 0) {
          const deg = overhangAngleDeg(rearDistance, vertex.y);
          if (deg < angle.departureDeg) { angle.departureDeg = deg; angle.departureLimit = { zM: vertex.z, yM: vertex.y }; }
        }
      }
    });

    const lengthM = bounds.max.z - bounds.min.z;
    const widthM = bounds.max.x - bounds.min.x;
    // 公告车高自地面起算（轮胎贴地，y = 0），不是网格包围盒高度：二踏结构把底架抬到
    // 裙边离地间隙之后，包围盒下沿已经不在地面上。
    const heightM = bounds.max.y;
    const groundClearanceM = clearanceBounds.min.y;
    const frontOverhangM = bounds.max.z - model.axles.frontZ;
    const rearOverhangM = model.axles.rearZ - bounds.min.z;
    const wheelbaseM = model.axles.frontZ - model.axles.rearZ;

    const tire = model.wheels[0]?.children[0] as THREE.Mesh | undefined;
    const tireParameters = (tire?.geometry as THREE.CylinderGeometry | undefined)?.parameters;
    const wheelDiameterM = tireParameters ? tireParameters.radiusTop * 2 : K8_MODEL.wheelRadiusM * 2;
    const archParameters = (found.wheelArch?.geometry as THREE.TorusGeometry | undefined)?.parameters;
    const archOpeningM = archParameters ? (archParameters.radius + archParameters.tube) * 2 : K8_MODEL.wheelArchOpeningM;

    let rakeDeg = 0;
    if (found.windshield) {
      const windshield = found.windshield;
      if (!windshield.geometry.boundingBox) windshield.geometry.computeBoundingBox();
      windshield.updateMatrix();
      const paneBounds = windshield.geometry.boundingBox!.clone().applyMatrix4(windshield.matrix);
      rakeDeg = THREE.MathUtils.radToDeg(Math.atan2(Math.abs(paneBounds.max.z - paneBounds.min.z), Math.abs(paneBounds.max.y - paneBounds.min.y)));
    }

    const doorAudit = (door: THREE.Group): K8DoorAudit => {
      const hinge = (door.userData.leaves as THREE.Group[] | undefined ?? [])[0];
      return {
        widthM: auditNumber(Number(door.userData.openingWidthM)),
        heightM: auditNumber(Number(door.userData.openingHeightM)),
        thresholdM: auditNumber(Number(door.userData.thresholdM)),
        centerZM: auditNumber(door.position.z),
        side: 'right',
        lateralOffsetM: auditNumber(hinge ? hinge.position.x : -1),
        leafCount: (door.userData.leaves as THREE.Group[] | undefined ?? []).length,
        swingDeg: Number(door.userData.swingDeg),
      };
    };
    const pillarWidths = pillars.map(pillar => (pillar.geometry as THREE.BoxGeometry).parameters?.depth ?? 0).filter(width => width > 0);
    const pillarWidthM = pillarWidths.length ? pillarWidths.reduce((sum, value) => sum + value, 0) / pillarWidths.length : 0;
    const windowBottomM = windowBounds.isEmpty() ? 0 : windowBounds.min.y;
    const windowTopM = windowBounds.isEmpty() ? 0 : windowBounds.max.y;
    const windowBandM = windowTopM - windowBottomM;

    return {
      model: K8_MODEL.model,
      dimensions: {
        lengthM: auditNumber(lengthM), widthM: auditNumber(widthM), heightM: auditNumber(heightM),
        groundClearanceM: auditNumber(groundClearanceM),
      },
      ratios: {
        lengthToWidth: auditNumber(lengthM / widthM, 3),
        heightToLength: auditNumber(heightM / lengthM, 3),
      },
      axles: {
        wheelbaseM: auditNumber(wheelbaseM), frontOverhangM: auditNumber(frontOverhangM), rearOverhangM: auditNumber(rearOverhangM),
        frontAxleZ: auditNumber(model.axles.frontZ), rearAxleZ: auditNumber(model.axles.rearZ),
      },
      wheel: {
        diameterM: auditNumber(wheelDiameterM), radiusM: auditNumber(wheelDiameterM / 2),
        archOpeningM: auditNumber(archOpeningM), archToDiameterRatio: auditNumber(archOpeningM / wheelDiameterM, 3),
        diameterToHeightRatio: auditNumber(wheelDiameterM / heightM, 4),
      },
      doors: { front: doorAudit(model.doors.front), middle: doorAudit(model.doors.middle) },
      windows: {
        bottomM: auditNumber(windowBottomM), topM: auditNumber(windowTopM), bandM: auditNumber(windowBandM),
        bandToHeightRatio: auditNumber(windowBandM / heightM, 4), pillarWidthM: auditNumber(pillarWidthM), pillarCount: pillars.length,
      },
      windshield: { rakeDeg: auditNumber(rakeDeg, 2) },
      fascia: {
        frontCornerRadiusM: auditNumber(Number(found.frontFascia?.userData.fascia?.cornerRadiusM)),
        rearCornerRadiusM: auditNumber(Number(found.rearFascia?.userData.fascia?.cornerRadiusM)),
      },
      angles: {
        approachDeg: auditNumber(angle.approachDeg, 3), departureDeg: auditNumber(angle.departureDeg, 3),
        approachLimit: angle.approachLimit ? { zM: auditNumber(angle.approachLimit.zM), yM: auditNumber(angle.approachLimit.yM) } : null,
        departureLimit: angle.departureLimit ? { zM: auditNumber(angle.departureLimit.zM), yM: auditNumber(angle.departureLimit.yM) } : null,
      },
      measurement: {
        method: 'Mesh 包围盒（车体坐标，车高自地面 y=0 起算，离地间隙取挡泥板以外的最低点；前挡按玻璃平面 z/y 跨度反算倾角，轮径取轮胎圆柱 radiusTop×2，轮拱取圆环 radius+tube 外径；接近/离去角逐顶点按与轮胎相切的切线量，车轮、贴花、后视镜除外）',
        excluded: ['文字/车牌贴花', '后视镜', '挡泥板（仅离地间隙）'], unit: 'm',
      },
    };
  } finally {
    model.body.position.copy(bodyPosition); model.body.rotation.copy(bodyRotation);
    let index = 0;
    for (const door of Object.values(model.doors)) for (const leaf of (door.userData.leaves as THREE.Group[] | undefined ?? [])) leaf.rotation.copy(leafRotations[index++]);
    model.root.updateMatrixWorld(true);
  }
}

// CK6100LGEV2 / K8. 公告尺寸 10.49 × 2.50 × 3.15 m，轴距 5.00 m，前/后悬 2.33/3.16 m；
// 轮径取公告轮胎 275/70R22.5 的名义外径 0.9565 m（公告未给轮径）。
// Livery is the 干线巴士涂装 the CK6100LGEV2 fleet carried when it entered service (the blue/white
// "city silhouette" scheme some M500 buses were repainted into from 2017 is a later variant):
// 青绿车身 + 黑色车窗带 + 窗上蓝色边带 + 白色车顶，色值由公开照片取色推定，不是官方色表。
// Phase 2-5 removed the operator name and the maker badge, so the body carries no real trade mark.
/**
 * 车牌号是编的（用户要求换掉用线路名占位的车牌）：深圳纯电动大型车号牌格式，粤B + 5 位数字 + D。
 * 这是虚构号段，不对应任何真实车辆；`K8Livery.plate` 仍然可以覆盖它。
 */
export const K8_PLATE = '58207D';
export interface K8Livery {
  /** Line shown on the front LED, rear display and side decals, e.g. M198. */
  lineName?: string
  /** Terminal shown next to the line name on the front LED. */
  destination?: string
  /** Short origin/destination for the side decal; defaults preserve the M288 livery. */
  sideFrom?: string
  sideTo?: string
  plate?: string
}
/**
 * 0.4.5 cabin interior. The 0.4.2 model hid the hollow body with a dark inner cavity;
 * with real seats and grab poles that cavity is gone, so opening a door shows a cabin
 * instead of a black panel. Everything here is tagged `userData.interior` so the
 * interior audit can render the cabin in isolation.
 *
 * 0.9.x Phase 2-2：按二踏结构重建，并换成原厂 31 座布局。
 * 来源等级：踏步数「二踏」、原厂乘客座位 31、后山五排来自公开的厂家/深交资料（P）；
 * 门槛 0.34 m 来自 W17-4（R）；主地板 0.64 m、后山甲板 1.02 m、座椅与轮包的具体位置、
 * 司机台高度都是推定（I）——公告没有给这些值。
 */
function addCabinInterior(body: THREE.Group, quality: QualityLevel, layout: {
  doorZones: Array<[number, number]>;
  deckFrontZ: number;
  frontAxleZ: number;
  archHalf: number;
}) {
  const colors = {
    floor: 0x9aa0a3, ceiling: 0xe4e8ea, liner: 0xcfd6d8, seat: 0x24506e, cushion: 0x2f6d94,
    base: 0x38434a, pole: 0xb9c4c9, sign: 0x141b21, screen: 0x1f6f8f, reader: 0x2b3540,
    housing: 0x38434a, nosing: 0xe8a33d, dash: 0x1f272c,
  };
  const tag = <T extends THREE.Object3D>(object: T): T => { object.userData.interior = true; return object; };
  const named = <T extends THREE.Object3D>(object: T, name: string): T => { object.name = name; return tag(object); };
  /** 落地件下沉 5 mm，底面不与踏面共面。 */
  const stand = (bottom: number, top: number) => ({ height: top - bottom + 0.005, y: (bottom + top - 0.005) / 2 });

  const mainFloorY = 0.64;                        // 主地板（二踏的第二级）
  const deckY = 1.02;                             // 后山甲板（后轮顶 0.9565 + 间隙）
  const thresholdY = K8_MODEL.doorThresholdM;     // 0.34 一级踏步 / 门槛
  // 地板半宽固定 1.180 m，不随墙面外表面走：前轮胎外侧面在 1.182 m（公告前轮距 2.089 m 的一半
  // + 胎宽 0.275 m 的一半），轮拱衬板在 1.19 m，地板边缘必须留在两者之后。Phase 2-5 把墙面外表面
  // 放到公告半宽 1.250 m 之后侧墙内表面变成 1.200 m，地板若跟着外移 2 mm 就会与轮胎外侧面共面，
  // 拱口里轮胎顶面与地板边缘互相遮挡。
  const floorHalf = 1.18;
  const stepWellX = 0.948;                        // 门内立面位置（门槛板内缘）
  const frontWallZ = 5.12, rearWallZ = -5.12;
  const { doorZones, deckFrontZ, frontAxleZ, archHalf } = layout;
  const zones = [...doorZones].sort((left, right) => left[0] - right[0]);

  // ---- 地板：主地板在门洞处切出踏步井；后山甲板盖在后轮上方 ----
  const floor = named(new THREE.Group(), '地板');
  const addFloorPiece = (from: number, to: number, cut: boolean) => {
    if (to - from < 0.05) return;
    const width = cut ? floorHalf + stepWellX : floorHalf * 2;
    const x = cut ? (floorHalf - stepWellX) / 2 : 0;
    floor.add(tag(box(width, 0.05, to - from, colors.floor, quality, { x, y: mainFloorY - 0.025, z: (from + to) / 2 })));
  };
  let cursor = deckFrontZ;
  for (const [from, to] of zones) {
    // 太短的整块并进后面的门洞段，门洞踏步井一直顶到甲板立面。
    if (from - cursor >= 0.05) { addFloorPiece(cursor, from, false); cursor = from; }
    addFloorPiece(cursor, to, true);
    cursor = to;
  }
  addFloorPiece(cursor, frontWallZ, false);
  body.add(floor);
  const deck = named(new THREE.Group(), '后山甲板');
  deck.add(tag(box(floorHalf * 2, 0.04, deckFrontZ - rearWallZ, colors.floor, quality, { y: deckY - 0.02, z: (deckFrontZ + rearWallZ) / 2 })));
  body.add(deck);
  // 甲板立面 + 中间踏步（0.64 → 0.83 → 1.02）+ 黄色踏步警示边（各凸出 2 mm，不与踏面共面）。
  const riser = stand(mainFloorY, deckY);
  body.add(named(box(floorHalf * 2, riser.height, 0.04, colors.liner, quality, { y: riser.y, z: deckFrontZ + 0.02 }), '甲板立面'));
  const step = stand(mainFloorY, mainFloorY + 0.19);
  body.add(named(box(0.64, step.height, 0.32, colors.base, quality, { y: step.y, z: deckFrontZ + 0.20 }), '甲板踏步'));
  body.add(named(box(0.644, 0.022, 0.05, colors.nosing, quality, { y: mainFloorY + 0.181, z: deckFrontZ + 0.337 }), '踏步警示边'));
  body.add(named(box(floorHalf * 2 + 0.004, 0.022, 0.06, colors.nosing, quality, { y: deckY - 0.009, z: deckFrontZ + 0.032 }), '踏步警示边'));
  // 门内立面：门槛 0.34 → 主地板 0.64，每个门洞一道。
  for (const [from, to] of zones) {
    const doorRiser = stand(thresholdY, mainFloorY - 0.05);
    body.add(named(box(0.04, doorRiser.height, to - from, colors.liner, quality, { x: -(stepWellX - 0.02), y: doorRiser.y, z: (from + to) / 2 }), '门内立面'));
  }
  // 前轮包：盖住前轮顶部（0.9565 m），外侧面停在轮拱衬板内侧 1.16 m。
  for (const side of [-1, 1] as const) {
    const housing = stand(mainFloorY, deckY);
    body.add(named(box(0.40, housing.height, archHalf * 2 + 0.124, colors.housing, quality, { x: side * 0.96, y: housing.y, z: frontAxleZ }), '前轮包'));
  }

  // ---- 座椅：原厂 31 座（司机座椅另计）----
  const addSeat = (x: number, z: number, floorY: number, pedestal = true) => {
    const seat = named(new THREE.Group(), '座椅');
    // 0.9.x P0：坐垫原来悬空；底座下沉 5 mm 进地板、上端插入坐垫 10 mm，任何两个面都不共面。
    const cushionY = floorY + (pedestal ? 0.36 : 0.055);
    if (pedestal) seat.add(tag(box(0.30, 0.315, 0.30, colors.base, quality, { x, y: floorY + 0.1525, z })));
    seat.add(tag(box(0.44, 0.12, 0.44, colors.cushion, quality, { x, y: cushionY, z })));
    seat.add(tag(box(0.44, 0.56, 0.10, colors.seat, quality, { x, y: cushionY + 0.36, z: z - 0.19 })));
    body.add(seat);
  };
  // 后山甲板 5 排：前 4 排 2+2（过道 0.56 m），末排 5 连座（无过道）= 21 座。
  const deckRows = 5, deckFirstZ = deckFrontZ - 0.55, deckLastZ = -4.83;
  const deckPitch = (deckFirstZ - deckLastZ) / (deckRows - 1);
  for (let row = 0; row < deckRows; row++) {
    const z = deckFirstZ - deckPitch * row;
    const xs = row === deckRows - 1 ? [-0.94, -0.47, 0, 0.47, 0.94] : [-0.94, -0.50, 0.50, 0.94];
    for (const x of xs) addSeat(x, z, deckY);
  }
  // 前轮包：左右各 2 座，直接坐在轮包顶面 = 4 座。
  for (const side of [-1, 1] as const) for (const z of [frontAxleZ - 0.315, frontAxleZ + 0.385]) addSeat(side * 0.96, z, deckY, false);
  // 中部左侧（+X，非车门侧）3 排双人座 = 6 座；右侧是中门站立区。
  for (const z of [1.55, 0.75, -0.05]) for (const x of [0.50, 0.94]) addSeat(x, z, mainFloorY);

  // ---- 司机区：司机台、司机座椅（不计入 31 座）、方向盘、仪表台 ----
  const driverFloorY = mainFloorY + 0.16;
  const platform = stand(mainFloorY, driverFloorY);
  body.add(named(box(0.90, platform.height, 0.90, colors.base, quality, { x: 0.74, y: platform.y, z: 4.34 }), '司机台'));
  const driverSeat = named(new THREE.Group(), '司机座椅');
  driverSeat.add(tag(box(0.30, 0.315, 0.30, colors.base, quality, { x: 0.74, y: driverFloorY + 0.1525, z: 4.30 })));
  driverSeat.add(tag(box(0.48, 0.12, 0.48, colors.seat, quality, { x: 0.74, y: driverFloorY + 0.36, z: 4.30 })));
  driverSeat.add(tag(box(0.48, 0.70, 0.12, colors.seat, quality, { x: 0.74, y: driverFloorY + 0.76, z: 4.08 })));
  body.add(driverSeat);
  const steeringWheel = tag(new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.022, 8, 20), material(colors.pole, quality, { metalness: 0.6, roughness: 0.3 })));
  steeringWheel.name = '方向盘'; steeringWheel.position.set(0.74, 1.30, 4.72); steeringWheel.rotation.x = 0.436; body.add(steeringWheel);
  const column = tag(box(0.05, 0.05, 0.40, colors.dash, quality, { x: 0.74, y: 1.30 - 0.4226 * 0.20, z: 4.72 + 0.9063 * 0.20 }));
  column.name = '转向柱'; column.rotation.x = 0.436; body.add(column);
  const dash = stand(mainFloorY, 1.26);
  body.add(named(box(1.30, dash.height, 0.30, colors.dash, quality, { x: 0.52, y: dash.y, z: 4.95 }), '仪表台'));

  // ---- 扶手：立杆落在各自地板上，横杆沿过道两侧 ----
  const poles: Array<[number, number, number]> = [
    [0.35, 3.62, mainFloorY], [0.24, 0.55, mainFloorY],
    [-0.36, deckFrontZ - 0.10, deckY], [0.36, deckFrontZ - 0.10, deckY],
    [-0.24, -2.31, deckY], [0.24, -2.31, deckY],
    [-0.24, -3.75, deckY], [0.24, -3.75, deckY],
  ];
  for (const [from, to] of zones) for (const z of [from + 0.12, to - 0.12]) poles.push([-0.75, z, mainFloorY]);
  for (const [x, z, floorY] of poles) {
    const height = 2.62 - floorY;
    const pole = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, height, 8), material(colors.pole, quality, { metalness: 0.6, roughness: 0.3 })));
    pole.name = '扶手立杆'; pole.position.set(x, floorY + height / 2, z); body.add(pole);
  }
  for (const side of [-1, 1] as const) {
    const bar = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 8.6, 8), material(colors.pole, quality, { metalness: 0.6, roughness: 0.3 })));
    bar.name = '扶手横杆'; bar.rotation.x = Math.PI / 2; bar.position.set(side * 0.25, 2.3, 0.1); body.add(bar);
  }

  // ---- 车顶内饰、前部线路牌与牌屏、刷卡机 ----
  // Phase 2-4：两块不透明的「侧窗内壁」撤掉了——它们原本挡在玻璃后面，玻璃透明后必须撤，
  // 否则从车外还是看不到车内。
  const ceiling = tag(box(2.2, 0.02, 9.8, colors.ceiling, quality, { y: 2.62 }));
  ceiling.name = '车顶内饰'; body.add(ceiling);
  const sign = tag(box(1.5, 0.3, 0.06, colors.sign, quality, { y: 2.24, z: 4.6 }));
  sign.name = '前部线路牌'; body.add(sign);
  const screen = tag(box(1.34, 0.2, 0.02, colors.screen, quality, { y: 2.24, z: 4.56, emissive: 0x0d3d4d }));
  screen.name = '前部线路牌屏'; body.add(screen);
  const reader = tag(box(0.18, 0.3, 0.12, colors.reader, quality, { x: -0.86, y: 1.25, z: 3.85 }));
  reader.name = '刷卡机'; body.add(reader);
  const readerPole = tag(box(0.04, 0.46, 0.04, colors.pole, quality, { x: -0.86, y: mainFloorY + 0.23, z: 3.85 }));
  readerPole.name = '刷卡机立柱'; body.add(readerPole);
}

/**
 * 0.6.3: shell/内枲 merges are by material *class* (paint vs glass, plastic vs metal), with
 * each piece's colour baked into vertex colours. The exact-material merge still cost 19
 * shell draws; the class merge keeps the paint sheen per class and loses only the small
 * roughness differences inside a class.
 */
type MergeClass = 'paint' | 'glass' | 'plastic' | 'metal';
const classMaterialCache = new Map<string, THREE.Material>();
function classMaterial(kind: MergeClass, quality: QualityLevel) {
  const key = `${kind}|${quality}`;
  const cached = classMaterialCache.get(key);
  if (cached) return cached;
  const standard = quality === 'high' || quality === 'ultra';
  let created: THREE.Material;
  if (!standard) created = new THREE.MeshLambertMaterial({ vertexColors: true });
  else if (kind === 'glass') created = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.55, roughness: 0.12, envMapIntensity: 1.1 });
  else if (kind === 'metal') created = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.6, roughness: 0.3 });
  else created = new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.16, roughness: 0.52 });
  created.userData.shared = true;
  classMaterialCache.set(key, created);
  return created;
}
function mergeClass(material: THREE.Material, quality: QualityLevel): MergeClass {
  const params = material as THREE.MeshStandardMaterial;
  const metalness = Number(params.metalness ?? 0);
  if (quality === 'low' || quality === 'medium') return 'paint';
  if (metalness > 0.4) return 'glass';
  return 'paint';
}
function interiorClass(material: THREE.Material, quality: QualityLevel): MergeClass {
  const params = material as THREE.MeshStandardMaterial;
  if (quality === 'low' || quality === 'medium') return 'plastic';
  return Number(params.metalness ?? 0) > 0.4 ? 'metal' : 'plastic';
}

/** Bake a piece's geometry into a bucket geometry with its paint colour as vertex colours. */
function bakePiece(mesh: THREE.Mesh, matrix: THREE.Matrix4) {
  const material = mesh.material as THREE.Material;
  const geometry = mesh.geometry.clone();
  geometry.applyMatrix4(matrix);
  const flat = geometry.index ? geometry.toNonIndexed() : geometry;
  if (flat !== geometry) geometry.dispose();
  for (const attribute of Object.keys(flat.attributes)) if (attribute !== 'position' && attribute !== 'normal') flat.deleteAttribute(attribute);
  const count = flat.getAttribute('position').count;
  const colour = (material as THREE.MeshStandardMaterial).color ?? new THREE.Color(0xffffff);
  const colours = new Float32Array(count * 3);
  for (let index = 0; index < count; index++) {
    colours[index * 3] = colour.r; colours[index * 3 + 1] = colour.g; colours[index * 3 + 2] = colour.b;
  }
  flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
  return flat;
}

/**
 * 0.6.2: merge the cabin interior by material. The isolated cabin render only needs the
 * meshes to stay tagged `interior`; the part counts measured by `interiorAudit` are recorded
 * on the root before the merge (`userData.interiorParts`).
 */
function mergeInteriorParts(body: THREE.Group, quality: QualityLevel) {
  body.updateMatrixWorld(true);
  const toBody = new THREE.Matrix4().copy(body.matrixWorld).invert();
  const buckets = new Map<MergeClass, THREE.BufferGeometry[]>();
  const consumed: THREE.Mesh[] = [];
  const emptied = new Set<THREE.Object3D>();
  body.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !inheritedFlag(object, 'interior')) return;
    const partMaterial = mesh.material as THREE.Material | undefined;
    if (!partMaterial || Array.isArray(mesh.material) || partMaterial.transparent) return;
    if ((partMaterial as THREE.MeshBasicMaterial).map) return;
    mesh.updateWorldMatrix(true, false);
    const kind = interiorClass(partMaterial, quality);
    const flat = bakePiece(mesh, new THREE.Matrix4().multiplyMatrices(toBody, mesh.matrixWorld));
    const list = buckets.get(kind);
    if (list) list.push(flat); else buckets.set(kind, [flat]);
    consumed.push(mesh);
    if (mesh.parent && mesh.parent !== body && mesh.parent.userData.interior === true) emptied.add(mesh.parent);
  });
  let merged = 0;
  for (const [kind, geometries] of buckets) {
    const combined = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
    if (geometries.length > 1) for (const geometry of geometries) geometry.dispose();
    if (!combined) continue;
    const mesh = new THREE.Mesh(combined, classMaterial(kind, quality));
    mesh.name = `interior merged ${merged++}`;
    mesh.userData.interior = true;
    mesh.userData.interiorMerged = true;
    body.add(mesh);
  }
  for (const mesh of consumed) { mesh.removeFromParent(); mesh.geometry.dispose(); }
  for (const parent of emptied) if (parent !== body && parent.children.length === 0) parent.removeFromParent();
  return merged;
}

function insideDoor(object: THREE.Object3D | null): boolean {
  let walk = object;
  while (walk) {
    if (walk.name === 'front door' || walk.name === 'middle door') return true;
    walk = walk.parent;
  }
  return false;
}

/** Flags that may sit on a group (mirrors, seats), not only on the mesh itself. */
function inheritedFlag(object: THREE.Object3D, flag: string): boolean {
  let walk: THREE.Object3D | null = object;
  while (walk) { if (walk.userData?.[flag] === true) return true; walk = walk.parent; }
  return false;
}

/**
 * 0.6.1: merge the static body shell into one mesh per shared material. Interior parts,
 * door leaves (they animate), textured decals and audit-tagged parts stay individual.
 * Geometry is converted to non-indexed so Box/RoundedBox/Extrude pieces merge cleanly.
 */
function mergeStaticBodyParts(body: THREE.Group, quality: QualityLevel) {
  body.updateMatrixWorld(true);
  const toBody = new THREE.Matrix4().copy(body.matrixWorld).invert();
  const buckets = new Map<MergeClass, THREE.BufferGeometry[]>();
  const glassPieces: THREE.BufferGeometry[] = [];
  const consumed: THREE.Mesh[] = [];
  let before = 0;
  body.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    before++;
    if (inheritedFlag(object, 'interior') || insideDoor(object)) return;
    if (mesh.userData.windshield) return; // the envelope audit reads this pane's own rotation
    const partMaterial = mesh.material as THREE.Material | undefined;
    if (!partMaterial || Array.isArray(mesh.material)) return;
    if ((partMaterial as THREE.MeshBasicMaterial).map) return; // decals keep their texture
    if (mesh.userData.lamp === true) return;                 // Phase 2-5：光晕是透明实例网格，烘进玻璃桶会丢实例矩阵
    if (partMaterial.transparent) {                          // 0.9.x Phase 2-4：静态玻璃并成一张透明网格
      if (mesh.userData.decal === true) return;              // 贴花归 mergeTexturedDecals（无 DOM 时徽标贴花没有贴图）
      mesh.updateWorldMatrix(true, false);
      glassPieces.push(bakePiece(mesh, new THREE.Matrix4().multiplyMatrices(toBody, mesh.matrixWorld)));
      consumed.push(mesh);
      return;
    }
    if (partMaterial.userData.shared !== true) return;        // lamp isolates stay movable
    mesh.updateWorldMatrix(true, false);
    const kind = mergeClass(partMaterial, quality);
    const flat = bakePiece(mesh, new THREE.Matrix4().multiplyMatrices(toBody, mesh.matrixWorld));
    const list = buckets.get(kind);
    if (list) list.push(flat); else buckets.set(kind, [flat]);
    consumed.push(mesh);
  });
  let merged = 0;
  for (const [kind, geometries] of buckets) {
    const combined = geometries.length === 1 ? geometries[0] : mergeGeometries(geometries, false);
    if (geometries.length > 1) for (const geometry of geometries) geometry.dispose();
    if (!combined) continue;
    const mesh = new THREE.Mesh(combined, classMaterial(kind, quality));
    mesh.name = `body merged ${merged}`;
    mesh.userData.merged = true;
    body.add(mesh);
    merged++;
  }
  if (glassPieces.length) {
    const combined = glassPieces.length === 1 ? glassPieces[0] : mergeGeometries(glassPieces, false);
    if (glassPieces.length > 1) for (const geometry of glassPieces) geometry.dispose();
    if (combined) {
      const mesh = new THREE.Mesh(combined, glassBucketMaterial(quality));
      mesh.name = 'body glass';
      mesh.userData.merged = true;
      mesh.userData.glass = true;
      body.add(mesh);
      merged++;
    }
  }
  for (const mesh of consumed) { mesh.removeFromParent(); mesh.geometry.dispose(); }
  body.updateMatrixWorld(true);
  return { before, merged, consumed: consumed.length };
}

/**
 * 0.6.3: merge one door leaf into a single mesh. The leaf's panels have different paint
 * colours (blue skirt, white belt, dark glass band, dark frames), so the per-material merge
 * still cost four draws per leaf; baking each material's colour into vertex colours lets one
 * material draw the whole leaf. The hinge group and its rotation are untouched.
 */
const leafMaterialCache = new Map<QualityLevel, THREE.Material>();
function leafMaterial(quality: QualityLevel) {
  const cached = leafMaterialCache.get(quality);
  if (cached) return cached;
  // Phase 2-4：整片门叶进透明通道（玻璃顶点 alpha 0.5、其余 alpha 1），仍是每扇门叶一个绘制单元。
  const created = quality === 'high' || quality === 'ultra'
    ? new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.3, roughness: 0.5, transparent: true })
    : new THREE.MeshLambertMaterial({ vertexColors: true, transparent: true });
  created.userData.shared = true;
  leafMaterialCache.set(quality, created);
  return created;
}

/**
 * 0.9.x Phase 2-7：GLB 壳用的三张共享材质。漆面是 paint 桶材质的克隆并改成双面（壳是单层蒙皮，
 * 从车厢里看也要有墙）；玻璃是玻璃桶材质的克隆并改成双面单通道（壳的玻璃是单片，从车外看得到
 * 远侧车窗、从车内看得到近侧车窗，每片仍只画一层）；门扇是实体，沿用程序化门叶材质。克隆只改
 * side / forceSinglePass，程序化车自己的桶材质不受影响。
 */
const shellMaterialCache = new Map<QualityLevel, { paint: THREE.Material; glass: THREE.Material; leaf: THREE.Material }>();
export function k8ShellMaterials(quality: QualityLevel): { paint: THREE.Material; glass: THREE.Material; leaf: THREE.Material } {
  const cached = shellMaterialCache.get(quality);
  if (cached) return cached;
  const paint = classMaterial('paint', quality).clone();
  paint.side = THREE.DoubleSide;
  paint.userData.shared = true;
  const glass = glassBucketMaterial(quality).clone();
  glass.side = THREE.DoubleSide;
  glass.forceSinglePass = true;
  glass.userData.shared = true;
  const created = { paint, glass, leaf: leafMaterial(quality) };
  shellMaterialCache.set(quality, created);
  return created;
}

function mergeLeafParts(leaf: THREE.Group, quality: QualityLevel) {
  leaf.updateMatrixWorld(true);
  const toLeaf = new THREE.Matrix4().copy(leaf.matrixWorld).invert();
  const pieces: THREE.BufferGeometry[] = [];
  const consumed: THREE.Mesh[] = [];
  leaf.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || Array.isArray(mesh.material)) return;
    const material = mesh.material as THREE.MeshBasicMaterial | undefined;
    if (!material || material.map) return;   // Phase 2-4：透明玻璃也并进来，按顶点透明度区分
    mesh.updateWorldMatrix(true, false);
    const geometry = mesh.geometry.clone();
    geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toLeaf, mesh.matrixWorld));
    const flat = geometry.index ? geometry.toNonIndexed() : geometry;
    if (flat !== geometry) geometry.dispose();
    for (const attribute of Object.keys(flat.attributes)) if (attribute !== 'position' && attribute !== 'normal') flat.deleteAttribute(attribute);
    const count = flat.getAttribute('position').count;
    const colour = material.color ?? new THREE.Color(0xffffff);
    const alpha = material.transparent ? material.opacity : 1;
    const colours = new Float32Array(count * 4);
    for (let index = 0; index < count; index++) {
      colours[index * 4] = colour.r; colours[index * 4 + 1] = colour.g; colours[index * 4 + 2] = colour.b; colours[index * 4 + 3] = alpha;
    }
    flat.setAttribute('color', new THREE.BufferAttribute(colours, 4));
    pieces.push(flat);
    consumed.push(mesh);
  });
  if (!pieces.length) return 0;
  const combined = pieces.length === 1 ? pieces[0] : mergeGeometries(pieces, false);
  if (pieces.length > 1) for (const geometry of pieces) geometry.dispose();
  if (!combined) return 0;
  const mesh = new THREE.Mesh(combined, leafMaterial(quality));
  mesh.name = 'door leaf panel';
  leaf.add(mesh);
  for (const original of consumed) { original.removeFromParent(); original.geometry.dispose(); }
  return 1;
}

/**
 * 0.9.x Phase 2-4：把共用同一材质实例的贴花并成一个网格（保留 UV）。前后车牌、两侧线路字、
 * 前后徽标各是一张贴图，所以 8 个贴花 → 5 个绘制单元。
 */
function mergeTexturedDecals(body: THREE.Group) {
  body.updateMatrixWorld(true);
  const toBody = new THREE.Matrix4().copy(body.matrixWorld).invert();
  const groups = new Map<THREE.Material, THREE.Mesh[]>();
  body.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || mesh.userData.decal !== true || Array.isArray(mesh.material)) return;
    const material = mesh.material as THREE.Material | undefined;
    if (!material) return;
    const list = groups.get(material);
    if (list) list.push(mesh); else groups.set(material, [mesh]);
  });
  let merged = 0;
  for (const [material, meshes] of groups) {
    if (meshes.length < 2) continue;
    const pieces = meshes.map(mesh => {
      mesh.updateWorldMatrix(true, false);
      const geometry = mesh.geometry.clone();
      geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(toBody, mesh.matrixWorld));
      const flat = geometry.index ? geometry.toNonIndexed() : geometry;
      if (flat !== geometry) geometry.dispose();
      return flat;
    });
    const combined = mergeGeometries(pieces, false);
    for (const geometry of pieces) geometry.dispose();
    if (!combined) continue;
    const mesh = new THREE.Mesh(combined, material);
    mesh.name = 'decal merged';
    mesh.userData.decal = true;
    mesh.userData.auditExclude = true;
    body.add(mesh);
    for (const original of meshes) { original.removeFromParent(); original.geometry.dispose(); }
    merged++;
  }
  return merged;
}

export function buildK8Bus(quality: QualityLevel, livery: K8Livery = {}): K8BusModel {
  const lineName = livery.lineName ?? 'M288';
  const sideText = `${lineName}  ${livery.sideFrom ?? '坂田'} ↔ ${livery.sideTo ?? '文澜'}`;
  const plateText = `粤B·${livery.plate ?? K8_PLATE}`;
  // Record what was actually painted on the bus. A rebuild that forgets to pass the line
  // livery shows up here as the M288 default, so diagnostics/tests can catch the rebrand.
  const appliedLivery = {
    lineName,
    destination: livery.destination ?? null,
    sideFrom: livery.sideFrom ?? null,
    sideTo: livery.sideTo ?? null,
    plate: livery.plate ?? K8_PLATE,
  };
  const root = new THREE.Group(); root.name = 'BYD K8 CK6100LGEV2';
  root.userData.livery = appliedLivery;
  const body = new THREE.Group(); body.name = 'body'; root.add(body);

  const length = K8_MODEL.lengthM, width = K8_MODEL.widthM, height = K8_MODEL.heightM;
  const halfLength = length / 2;                          // 5.245 bumper faces
  // 墙面外表面直接落在公告半宽 1.250 m（见下）。
  const wallEnd = halfLength - 0.045;                     // 5.20 wall/fascia joint
  const frontAxleZ = halfLength - K8_MODEL.frontOverhangM; // 2.915
  const rearAxleZ = -halfLength + K8_MODEL.rearOverhangM;  // -2.085
  const wheelRadius = K8_MODEL.wheelRadiusM;               // 0.47825（名义外径 0.9565 m）
  const archHalf = K8_MODEL.wheelArchOpeningM / 2;         // 0.593
  const detailed = quality !== 'low';
  const pbr = quality === 'high' || quality === 'ultra';

  // 0.9.x Phase 2-5「干线巴士涂装」（CK6100LGEV2 投放时的涂装；色值由公开照片取色，推定）：
  // 青绿车身 + 黑色车窗带 + 窗上蓝色边带 + 白色车顶与空调罩。蓝白“城市剪影”是 2017 年起
  // 部分 M500 车辆改涂的后续变体，不再作为本车涂装。
  const white = 0xf3f7f8, teal = K8_TRUNK_TEAL, rail = K8_TRUNK_RAIL, dark = 0x151c21, glass = 0x1d3c48,
    rubber = 0x14181b, silver = 0xb9c4c9, amber = 0xe8a33d, red = 0xd63a30, cabin = 0x0a0f12;
  // 0.9.x 公告对齐：原来靠凸出 2 mm 的天蓝细条 / 城市剪影撑到公告半宽；干线涂装没有这两样，
  // 墙面外表面直接落在公告半宽 1.250 m，实测车宽仍是公告 2.500 m。
  const wallHalf = width / 2;                              // 1.250 body side

  // ---- 底架：0.9.x 二踏结构把下沿抬到裙边离地间隙 0.24 m（厂家资料），顶面伸进主地板 1 cm；
  //      宽度收到 1.8 m，两侧不伸进车门踏步井 ----
  // 底架在 9° 切线轮廓（skirtBottomAt / profilePanel）定义之后创建，见下。
  // ---- 侧墙：白腰带 + 玻璃带 + 蓝裙边；右侧留前门/中门两个真开洞 ----
  // 0.9.x Phase 2-7：门位与 GLB 壳一致（前门中心 +4.15 / 中门 −0.70，净宽 1.10 / 1.35）。
  const frontDoorCenter = 4.15, frontDoorWidth = K8_MODEL.frontDoorWidthM;
  const middleDoorCenter = -0.7, middleDoorWidth = K8_MODEL.middleDoorWidthM;
  const frontDoorStart = frontDoorCenter - frontDoorWidth / 2, frontDoorEnd = frontDoorCenter + frontDoorWidth / 2;
  const middleDoorStart = middleDoorCenter - middleDoorWidth / 2, middleDoorEnd = middleDoorCenter + middleDoorWidth / 2;
  // 0.4.2: the door side (-X, right of the bus) is the segmented wall; the far
  // side (+X) is a continuous wall, otherwise the doors would sit on solid panels
  // and the far side would show two black holes where the openings are.
  const doorSegments: Array<[number, number]> = [
    [-wallEnd, middleDoorStart], [middleDoorEnd, frontDoorStart], [frontDoorEnd, wallEnd],
  ];
  const frontArchStart = frontAxleZ - archHalf, frontArchEnd = frontAxleZ + archHalf;
  const rearArchStart = rearAxleZ - archHalf, rearArchEnd = rearAxleZ + archHalf;
  const skirtBottom = 0.24;                                         // 裙边离地间隙 240 mm（厂家资料）
  const beltBottom = 1.09, beltTop = K8_MODEL.windowBottomM;        // 1.09–1.54
  const windowBottom = K8_MODEL.windowBottomM, windowTop = K8_MODEL.windowTopM; // 1.54–2.58
  const windowBand = windowTop - windowBottom;                       // 1.04
  const roofBottom = 2.66, roofTop = 2.98;
  // ---- 0.9.x Phase 2-6 接近 / 离去角 9°/9°（公告）：车轴之前 / 之后的任何车身点都不能低于与轮胎
  //      相切的 9° 切线。裙边、底架与门槛下板的下沿从 0.24 m 起沿切线上收（+3 mm 余量）。----
  const skirtBottomAt = (z: number): number => {
    const front = z > frontAxleZ ? overhangLimitM(z - frontAxleZ, K8_APPROACH_ANGLE_DEG) : -Infinity;
    const rear = z < rearAxleZ ? overhangLimitM(rearAxleZ - z, K8_DEPARTURE_ANGLE_DEG) : -Infinity;
    return Math.max(skirtBottom, front + K8_OVERHANG_MARGIN_M, rear + K8_OVERHANG_MARGIN_M);
  };
  const frontKneeZ = frontAxleZ + overhangFlatReachM(K8_APPROACH_ANGLE_DEG, skirtBottom);
  const rearKneeZ = rearAxleZ - overhangFlatReachM(K8_DEPARTURE_ANGLE_DEG, skirtBottom);
  /** 侧视轮廓（车身 z–y 平面）沿 X 挤出 depth：下沿走 skirtBottomAt（+lift），上沿 top，外表面在 xOuter。 */
  const profilePanel = (zFrom: number, zTo: number, top: number, depth: number, xOuter: number, colour: number, lift = 0): THREE.Mesh => {
    const breaks = [zFrom, zTo];
    for (const knee of [frontKneeZ, rearKneeZ]) if (knee > zFrom + 1e-6 && knee < zTo - 1e-6) breaks.push(knee);
    breaks.sort((left, right) => left - right);
    const shape = new THREE.Shape();
    shape.moveTo(breaks[0], skirtBottomAt(breaks[0]) + lift);
    for (const z of breaks.slice(1)) shape.lineTo(z, skirtBottomAt(z) + lift);
    shape.lineTo(zTo, top);
    shape.lineTo(zFrom, top);
    shape.closePath();
    const mesh = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }), material(colour, quality));
    // 局部 X → 车身 Z，局部 Y → 车身 Y，挤出方向（局部 +Z）→ 车身 -X（与轮拱补板同一套朝向）。
    mesh.rotation.y = -Math.PI / 2;
    mesh.position.set(xOuter, 0, 0);
    return mesh;
  };
  // 底架：下沿跟着 9° 切线走（原为 0.24–0.60 m 的整块），顶面伸进主地板 1 cm；宽 1.8 m，不伸进踏步井。
  body.add(profilePanel(-4.95, 4.95, 0.60, 1.8, 0.9, dark));
  const pillarWidth = K8_MODEL.windowPillarM;

  const addWall = (side: 1 | -1, zFrom: number, zTo: number) => {
    const len = zTo - zFrom;
    if (len <= 0.02) return;
    const z = (zFrom + zTo) / 2;
    body.add(box(0.05, beltTop - beltBottom, len, teal, quality, { x: side * (wallHalf - 0.025), y: (beltBottom + beltTop) / 2, z })); // 青绿腰带 1.09–1.54
    const sideGlass = box(0.04, windowBand, len, glass, quality, { x: side * (wallHalf - 0.028), y: (windowBottom + windowTop) / 2, z, metalness: 0.55, roughness: 0.12 });
    sideGlass.material = glassMaterial(glass, quality);   // Phase 2-4：半透明，进玻璃桶而不是 paint 桶
    sideGlass.userData.windowBand = true;
    body.add(sideGlass);
    body.add(box(0.05, 0.1, len, rail, quality, { x: side * (wallHalf - 0.025), y: windowTop + 0.05, z })); // 窗上蓝色边带 2.58–2.68
    body.add(box(0.028, 0.05, len, dark, quality, { x: side * (wallHalf - 0.014), y: windowTop - 0.025, z })); // 上窗框
    body.add(box(0.028, 0.05, len, dark, quality, { x: side * (wallHalf - 0.014), y: windowBottom + 0.025, z })); // 下窗框
    // 公交侧窗是黑胶条分格，不是白色车柱；窗柱宽度进 audit。
    for (let pz = zFrom + 1.55; pz < zTo - 0.45; pz += 1.55) {
      const pillar = box(0.03, 1.0, pillarWidth, dark, quality, { x: side * (wallHalf - 0.015), y: (windowBottom + windowTop) / 2, z: pz });
      pillar.userData.windowPillar = true;
      body.add(pillar);
    }
    for (const edge of [zFrom + 0.035, zTo - 0.035]) body.add(box(0.028, windowBand, 0.07, dark, quality, { x: side * (wallHalf - 0.014), y: (windowBottom + windowTop) / 2, z: edge }));
  };
  const addSkirt = (side: 1 | -1, zFrom: number, zTo: number) => {
    if (zTo - zFrom <= 0.02) return;
    // 下沿按 9° 切线上收（见 skirtBottomAt）；外表面与墙面同在 wallHalf。
    body.add(profilePanel(zFrom, zTo, beltBottom, 0.05, side > 0 ? wallHalf : -wallHalf + 0.05, teal));
  };

  addWall(1, -wallEnd, wallEnd);
  for (const [from, to] of doorSegments) addWall(-1, from, to);
  addSkirt(1, -wallEnd, rearArchStart); addSkirt(1, rearArchEnd, frontArchStart); addSkirt(1, frontArchEnd, wallEnd);
  addSkirt(-1, -wallEnd, rearArchStart); addSkirt(-1, rearArchEnd, middleDoorStart);
  addSkirt(-1, middleDoorEnd, frontArchStart); addSkirt(-1, frontArchEnd, frontDoorStart); addSkirt(-1, frontDoorEnd, wallEnd);

  // ---- 轮拱上角补板（0.9.x Phase 2-3）----
  // 裙边在轮拱处是矩形切口（axle ± archHalf，高到 beltBottom），拱圈是半圆（外径 archHalf，
  // 拱顶 wheelRadius + archHalf = 1.071 m），拱圈外侧的两个上角会漏出车内。按拱圈外径补一块
  // 与裙边同厚（0.05 m）的青绿色面板：矩形减去半圆。与裙边同属 paint 类合并，不新增绘制单元；
  // 外表面与墙面同在 wallHalf，不改变车宽。
  const archFillShape = new THREE.Shape();
  archFillShape.moveTo(-archHalf, 0);
  archFillShape.lineTo(-archHalf, beltBottom - wheelRadius);
  archFillShape.lineTo(archHalf, beltBottom - wheelRadius);
  archFillShape.lineTo(archHalf, 0);
  archFillShape.absarc(0, 0, archHalf, 0, Math.PI, false);
  const archFillGeometry = new THREE.ExtrudeGeometry(archFillShape, { depth: 0.05, bevelEnabled: false, curveSegments: 18 });
  for (const side of [-1, 1] as const) for (const axle of [frontAxleZ, rearAxleZ]) {
    const fill = new THREE.Mesh(archFillGeometry, material(teal, quality));
    // 局部 X → 车身 Z，局部 Y → 车身 Y，挤出方向（局部 +Z）→ 车身 -X。
    fill.rotation.y = -Math.PI / 2;
    fill.position.set(side > 0 ? wallHalf : -wallHalf + 0.05, wheelRadius, axle);
    body.add(fill);
  }

  // A 柱：把前挡和侧窗真正分开，侧窗带止于 A 柱后。外表面与车身同宽（1.25 m）；
  // 干线涂装里 A 柱属于黑色车窗带（照片：车头黑窗罩沿 A 柱向后包住侧窗）。
  for (const side of [-1, 1] as const) {
    body.add(box(0.05, 1.02, 0.28, dark, quality, { x: side * (wallHalf - 0.025), y: 2.07, z: wallEnd - 0.24 }));
    body.add(box(0.028, 0.06, 0.3, dark, quality, { x: side * (wallHalf - 0.014), y: 2.575, z: wallEnd - 0.24 }));
  }

  // ---- 圆角前脸：黑色窗罩（带前挡开口）+ 青绿下围 + 蓝色额部 + 倾斜前挡 ----
  const windshieldRake = THREE.MathUtils.degToRad(K8_MODEL.windshieldRakeDeg);
  const windshieldBottom = 1.46, windshieldHeight = 1.12, windshieldCenterY = 2.02;
  // 黑色窗罩整体内收 2 mm：青绿下围 / 蓝色额部的外表面与保险杠外表面（5.245 m）共面，
  // 实测车长仍是公告 10.49 m。
  const frontMask = fascia(2.46, 1.90, K8_MODEL.frontCornerRadiusM, 0.08, 0.10, dark, quality, {
    end: 'front', opening: { width: 2.26, height: 1.16, centerY: 2.02 - 1.90, radius: 0.12 },
  });
  frontMask.position.set(0, 1.90, 5.175); body.add(frontMask);
  const frontFaceZ = frontMask.position.z + 0.05 + (detailed ? FASCIA_BEVEL_M : 0);     // 5.243 / 5.225
  const frontLower = fascia(2.46, 0.36, 0.08, 0.12, 0.10, teal, quality, { end: 'front' });
  frontLower.position.set(0, 0.91, 5.175); body.add(frontLower);
  // 干线涂装车头：青绿下围顶边是「两翼 + 中央穹顶」形，与黑色窗罩交界处一圈 2 cm 白色细线，
  // 路牌上方是蓝色额部。三块都是 4 mm 厚的挤出片，外表面落在 frontFaceZ + 2 mm，并入 paint 桶，
  // 不新增绘制单元；下围底边压到窗罩底边（0.95 m），盖住窗罩与下围板重叠的那一段。
  const frontShapes = trunkFrontShapes();
  const frontPaint: Array<[THREE.Shape, number]> = [[frontShapes.apron, teal], [frontShapes.pinstripe, white], [frontShapes.forehead, rail]];
  for (const [shape, colour] of frontPaint) {
    const piece = new THREE.Mesh(new THREE.ExtrudeGeometry(shape, { depth: 0.004, bevelEnabled: false }), material(colour, quality, { metalness: 0.05, roughness: 0.48 }));
    piece.position.set(0, 0, frontFaceZ - 0.002); body.add(piece);
  }
  // 前挡玻璃：底边 1.46 m 在保险杠上方，顶边向后倾 8°（W17-4 推定）。
  const windshieldCenterZ = 5.16;
  // Phase 2-4：前挡后面那块深色背板撤掉了——它原本把车内挡成一片黑，玻璃透明后必须撤。
  const windshield = pane(2.20, 1.10, 0.11, glass, quality);
  windshield.rotation.x = -windshieldRake;
  windshield.position.set(0, windshieldCenterY, windshieldCenterZ);
  windshield.userData.windshield = true;
  body.add(windshield);
  // 前围下缘车身色横梁和雨刷。
  for (const side of [-1, 1] as const) {
    const wiper = box(0.018, 0.48, 0.018, dark, quality);
    wiper.position.set(side * 0.55, 1.50, 5.225); wiper.rotation.z = side * 0.48; body.add(wiper);
  }
  // 路牌、灯组、格栅、保险杠、车牌。
  const destination = textPlane(`${lineName}  ${livery.destination ?? '文澜'}`, 2.18, 0.34, '#ffbe45', '#0e0e0e', 54);
  // 路牌落在黑色窗罩上、蓝色额部之下（原来 2.56–2.90 m 顶边高出了围板轮廓 5 cm）。
  destination.mesh.position.set(0, 2.55, 5.2455); body.add(destination.mesh);
  const lampParts: {
    frontTurn: Partial<Record<'left' | 'right', THREE.Mesh>>;
    rearTurn: Partial<Record<'left' | 'right', THREE.Mesh>>;
    brake: Partial<Record<'left' | 'right', THREE.Mesh>>;
    position: Partial<Record<'left' | 'right', THREE.Mesh>>;
  } = { frontTurn: {}, rearTurn: {}, brake: {}, position: {} };
  for (const side of [-1, 1] as const) {
    const key = side > 0 ? 'left' : 'right';
    body.add(rounded(0.72, 0.26, 0.04, 0.05, dark, quality, { x: side * 0.86, y: 0.76, z: 5.224 }));
    const headlamp = box(0.32, 0.11, 0.003, 0xf8f2d6, quality, { x: side * 0.94, y: 0.79, z: 5.2435, emissive: 0x4a4322 });
    body.add(headlamp); lampParts.position[key] = headlamp;
    const frontTurn = box(0.17, 0.08, 0.003, amber, quality, { x: side * 0.71, y: 0.78, z: 5.2435, emissive: 0x3a2408 });
    body.add(frontTurn); lampParts.frontTurn[key] = frontTurn;
    body.add(box(0.08, 0.06, 0.003, red, quality, { x: side * 1.08, y: 0.55, z: 5.2435, emissive: 0x2a0504 }));
  }
  // 保险杠下沿：9° 切线（+余量）在保险杠外表面处的限值，向上取整到厘米（low/medium 档是直角盒，
  // 外表面下棱就是最低点；high/ultra 的圆角只会更高）。
  const bumperTop = 0.73;
  const frontBumperBottom = Math.ceil((overhangLimitM(halfLength - frontAxleZ, K8_APPROACH_ANGLE_DEG) + K8_OVERHANG_MARGIN_M) * 100) / 100;
  const frontBumper = rounded(2.5, bumperTop - frontBumperBottom, 0.14, 0.08, teal, quality, { y: (bumperTop + frontBumperBottom) / 2, z: 5.175 });
  body.add(frontBumper);
  // 下唇（原 0.24–0.35 m）低于 9° 切线在车头的限值 0.366 m，Phase 2-6 撤掉；保险杠下沿按切线上收。
  for (let slat = 0; slat < 3; slat++) body.add(box(1.3, 0.03, 0.003, dark, quality, { y: 0.60 + slat * 0.07, z: 5.2435 }));
  // 0.9.x Phase 2-5 无商标涂装：原「BYD」厂标贴花撤掉了，车头车尾都不带真实厂标。
  // 大型车号牌 440 × 220 mm（公告不含号牌尺寸，按号牌规格）；画布收窄到 320 px，字形不被压扁。
  const frontPlate = textPlane(plateText, 0.44, 0.22, '#17202a', '#f2d36b', 56, 320);
  frontPlate.mesh.position.set(0, 0.55, 5.2455); body.add(frontPlate.mesh);

  // ---- 圆角车尾：带后窗开口的青绿尾围 + 顶部蓝色边带 + 灯组 + 保险杠 ----
  // 车尾没有取到公开照片：尾围整块青绿、顶部一条蓝色边带，是按前脸与车侧边带类比的推定。
  const rearPanel = fascia(2.46, 1.90, K8_MODEL.rearCornerRadiusM, 0.08, 0.10, teal, quality, {
    end: 'rear', opening: { width: 2.10, height: 1.06, centerY: 2.10 - 1.90, radius: 0.13 },
  });
  rearPanel.position.set(0, 1.90, REAR_PANEL_Z_M); rearPanel.rotation.y = Math.PI; body.add(rearPanel);
  const rearLower = fascia(2.46, 0.36, 0.08, 0.12, 0.10, teal, quality, { end: 'rear' });
  rearLower.position.set(0, 0.91, -5.175); rearLower.rotation.y = Math.PI; body.add(rearLower);
  const rearFaceZ = REAR_PANEL_Z_M - 0.05 - (detailed ? FASCIA_BEVEL_M : 0);     // −5.241 / −5.223
  const rearBand = new THREE.Mesh(new THREE.ExtrudeGeometry(trunkForeheadShape(K8_MODEL.rearCornerRadiusM), { depth: 0.004, bevelEnabled: false }), material(rail, quality, { metalness: 0.05, roughness: 0.48 }));
  rearBand.position.set(0, 0, rearFaceZ + 0.002); rearBand.rotation.y = Math.PI; body.add(rearBand);
  const rearWindow = pane(1.98, 0.98, 0.13, glass, quality);
  rearWindow.position.set(0, 2.10, -5.21); rearWindow.rotation.y = Math.PI; body.add(rearWindow);
  const rearDisplay = textPlane(lineName, 2.14, 0.32, '#ffbe45', '#0e0e0e', 62);
  // 尾路牌同样落在蓝色边带之下（原来顶边 2.89 m 高出了围板轮廓）。
  rearDisplay.mesh.rotation.y = Math.PI; rearDisplay.mesh.position.set(0, 2.55, -5.2455); body.add(rearDisplay.mesh);
  for (const side of [-1, 1] as const) {
    const key = side > 0 ? 'left' : 'right';
    body.add(rounded(0.36, 0.58, REAR_HOUSING_DEPTH_M, 0.05, dark, quality, { x: side * 0.94, y: 0.92, z: REAR_HOUSING_Z_M }));
    const tail = box(0.27, 0.4, REAR_LAMP_DEPTH_M, red, quality, { x: side * 0.94, y: 0.98, z: REAR_LAMP_Z_M, emissive: 0x3a0a07 });
    body.add(tail); lampParts.brake[key] = tail;
    const rearTurn = box(0.22, 0.08, REAR_LAMP_DEPTH_M, amber, quality, { x: side * 0.94, y: 0.74, z: REAR_LAMP_Z_M, emissive: 0x2a1a04 });
    body.add(rearTurn); lampParts.rearTurn[key] = rearTurn;
  }
  // 0.6.2: the eight lamp boxes become one InstancedMesh; the state lives in instance
  // colour (see `applyLights`), so the lamps keep per-lamp states without eight materials.
  const palette = lampPalette();
  const lampMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), new THREE.MeshBasicMaterial({ color: 0xffffff }), 8);
  lampMesh.name = 'K8 lamp instances';
  lampMesh.userData.lamp = true;
  lampMesh.material.userData.shared = false;
  const lampSlots: K8Lamps['slots'] = { frontTurn: { left: 0, right: 0 }, rearTurn: { left: 0, right: 0 }, brake: { left: 0, right: 0 }, position: { left: 0, right: 0 } };
  {
    const matrix = new THREE.Matrix4();
    const order = [
      ['frontTurn', 'left'], ['frontTurn', 'right'], ['rearTurn', 'left'], ['rearTurn', 'right'],
      ['brake', 'left'], ['brake', 'right'], ['position', 'left'], ['position', 'right'],
    ] as const;
    order.forEach(([kind, side], index) => {
      const lamp = lampParts[kind][side]!;
      const box = lamp.geometry as THREE.BoxGeometry;
      const scale = new THREE.Vector3(box.parameters.width, box.parameters.height, box.parameters.depth);
      matrix.compose(lamp.position, lamp.quaternion, scale);
      lampMesh.setMatrixAt(index, matrix);
      lamp.removeFromParent(); lamp.geometry.dispose();
      lampSlots[kind][side] = index;
      lampMesh.setColorAt(index, kind === 'brake' ? palette.brakeOff : kind === 'position' ? palette.position : palette.turnOff);
    });
    lampMesh.instanceMatrix.needsUpdate = true;
    lampMesh.instanceColor!.needsUpdate = true;
    body.add(lampMesh);
  }
  // 0.9.x Phase 2-5：灯组光晕（加色面片，颜色跟随灯实例）。
  const lampHalo = createLampHalo(lampMesh);
  body.add(lampHalo);
  // 格栅条外表面原来正好落在 −5.241 m：Phase 2-5 第一步把尾围板内收 4 mm 之后两者共面，
  // 会互相遮挡；外移 2 mm 打破共面（仍在外廓 −5.245 m 以内）。
  for (let slat = 0; slat < 4; slat++) body.add(box(1.5, 0.04, 0.02, dark, quality, { y: 1.22 + slat * 0.1, z: -5.233 }));
  const rearBumperBottom = Math.ceil((overhangLimitM(K8_MODEL.rearOverhangM, K8_DEPARTURE_ANGLE_DEG) + K8_OVERHANG_MARGIN_M) * 100) / 100;
  const rearBumper = rounded(2.5, bumperTop - rearBumperBottom, 0.14, 0.08, teal, quality, { y: (bumperTop + rearBumperBottom) / 2, z: -5.175 });
  body.add(rearBumper);
  // 下唇（原 0.24–0.35 m）低于 9° 切线在车尾的限值 0.498 m，Phase 2-6 撤掉；保险杠下沿按切线上收。
  const rearPlate = textPlane(plateText, 0.44, 0.22, '#17202a', '#f2d36b', 56, 320);
  rearPlate.mesh.rotation.y = Math.PI; rearPlate.mesh.position.set(0, 0.62, -5.2455); body.add(rearPlate.mesh);

  // ---- 圆角车顶 + 空调罩 + 检修口，最高点对齐公告 3150 mm ----
  body.add(rounded(2.48, 0.32, 10.2, 0.1, white, quality, { y: 2.82 }));          // 2.66–2.98
  // 干线涂装：车顶前后端各包一条蓝色边（比白色车顶盒大 2 mm 的圆角盒，只盖住前后 0.3 m），
  // 让额部的蓝色一直包到车顶边（照片：前额为蓝色）；不改变车高 / 车宽 / 车长。
  for (const z of [4.952, -4.952]) body.add(rounded(2.484, 0.324, 0.30, 0.1, rail, quality, { y: 2.82, z }));
  body.add(rounded(2.34, 0.03, 9.9, 0.02, 0xe6edf0, quality, { y: 2.96 }));       // 车顶顶板
  body.add(rounded(1.95, 0.13, 3.2, 0.05, 0xdde5e8, quality, { y: 3.045, z: -1.55, metalness: 0.25, roughness: 0.48 })); // 2.98–3.11
  body.add(rounded(1.72, 0.04, 2.6, 0.01, 0xcfd8db, quality, { y: 3.13, z: -1.55, metalness: 0.2, roughness: 0.5 }));    // 3.11–3.15
  for (const z of [-2.9, -2.55, -2.2]) body.add(box(1.9, 0.02, 0.06, dark, quality, { y: 2.955, z }));
  body.add(rounded(1.7, 0.2, 2.0, 0.05, 0xe3eaec, quality, { y: 3.00, z: 2.15, metalness: 0.2, roughness: 0.5 }));
  body.add(rounded(0.72, 0.03, 0.72, 0.02, 0xcfd8db, quality, { y: 2.985, z: 4.15 }));
  body.add(box(0.025, ANTENNA_HEIGHT_M, 0.025, dark, quality, { x: 0.8, y: ANTENNA_CENTER_Y_M, z: -4.6 }));
  if (detailed) {
    for (const z of [-0.2, 2.2, -2.9]) body.add(box(1.2, 0.025, 0.13, dark, quality, { y: 2.985, z }));
  }

  // ---- 后视镜：双支撑臂 + 圆角镜壳 + 镜面；不计入公告宽（auditExclude） ----
  for (const side of [-1, 1] as const) {
    const mirrorGroup = new THREE.Group(); mirrorGroup.userData.auditExclude = true;
    const arm = box(0.42, 0.045, 0.045, dark, quality, { x: side * 1.38, y: 2.56, z: 4.82 });
    arm.rotation.z = -side * 0.08; mirrorGroup.add(arm);
    mirrorGroup.add(box(0.05, 0.2, 0.05, dark, quality, { x: side * 1.56, y: 2.48, z: 4.82 }));
    mirrorGroup.add(rounded(0.16, 0.4, 0.28, 0.05, dark, quality, { x: side * 1.6, y: 2.4, z: 4.82 }));
    const mirror = pane(0.22, 0.3, 0.03, 0x9fc4d8, quality);
    mirror.position.set(side * 1.6, 2.4, 4.675); mirror.rotation.y = side > 0 ? 0 : Math.PI; mirrorGroup.add(mirror);
    mirrorGroup.add(box(0.06, 0.05, 0.05, amber, quality, { x: side * 1.585, y: 2.26, z: 4.7, emissive: 0x3a2408 }));
    body.add(mirrorGroup);
  }

  // ---- 车轮：前单胎 + 后双胎，轮距来自公告；挂在 root 上，车身侧倾时不跟着歪 ----
  const tireMaterial = material(rubber, quality, { roughness: 0.92 });
  const hubMaterial = material(silver, quality, { metalness: 0.7, roughness: 0.3 });
  const capMaterial = material(0x2b3338, quality, { metalness: 0.4, roughness: 0.5 });
  const wheelSegments = quality === 'ultra' ? 24 : quality === 'high' ? 20 : 14;
  const wheels: THREE.Group[] = [];
  const addWheel = (x: number, z: number, wheelWidth: number) => {
    // 0.6.3: the wheel group is a pure transform anchor (spin + steer); the visible tyres
    // are three InstancedMeshes so six wheels cost three draw calls, not eighteen.
    const wheel = new THREE.Group(); wheel.position.set(x, wheelRadius, z);
    wheel.userData.radius = wheelRadius;
    wheel.userData.widthM = wheelWidth;
    wheels.push(wheel); root.add(wheel);
    return wheel;
  };
  addWheel(-K8_SPECS.frontTrackM / 2, frontAxleZ, 0.275);
  addWheel(K8_SPECS.frontTrackM / 2, frontAxleZ, 0.275);
  for (const side of [-1, 1] as const) {
    addWheel(side * (K8_SPECS.rearTrackM / 2 - 0.135), rearAxleZ, 0.24);
    addWheel(side * (K8_SPECS.rearTrackM / 2 + 0.135), rearAxleZ, 0.24);
  }
  const wheelInstances = (() => {
    // 0.6.4: one InstancedMesh for the whole wheel — tyre, hub and cap are baked into a
    // single geometry with vertex colours; the instance matrix is the wheel group's
    // transform times the wheel width, so rolling and steering stay per instance.
    const widthOne = (geometry: THREE.BufferGeometry) => geometry;
    const parts: Array<{ geometry: THREE.BufferGeometry; color: number }> = [
      { geometry: widthOne(new THREE.CylinderGeometry(wheelRadius, wheelRadius, 1, wheelSegments, 1, false, Math.PI / 2).rotateZ(Math.PI / 2)), color: 0x14181b },
      { geometry: widthOne(new THREE.CylinderGeometry(wheelRadius * 0.52, wheelRadius * 0.52, 1, Math.max(10, wheelSegments / 2)).rotateZ(Math.PI / 2)), color: 0xb9c4c9 },
      { geometry: widthOne(new THREE.CylinderGeometry(wheelRadius * 0.18, wheelRadius * 0.18, 1, 10).rotateZ(Math.PI / 2)), color: 0x2b3338 },
    ];
    const baked: THREE.BufferGeometry[] = [];
    for (const part of parts) {
      const flat = part.geometry.index ? part.geometry.toNonIndexed() : part.geometry;
      for (const attribute of Object.keys(flat.attributes)) if (attribute !== 'position' && attribute !== 'normal') flat.deleteAttribute(attribute);
      const count = flat.getAttribute('position').count;
      const colour = new THREE.Color(part.color);
      const colours = new Float32Array(count * 3);
      for (let index = 0; index < count; index++) {
        colours[index * 3] = colour.r; colours[index * 3 + 1] = colour.g; colours[index * 3 + 2] = colour.b;
      }
      flat.setAttribute('color', new THREE.BufferAttribute(colours, 3));
      baked.push(flat);
    }
    const wheelGeometry = mergeGeometries(baked, false)!;
    for (const geometry of baked) geometry.dispose();
    const standard = quality === 'high' || quality === 'ultra';
    const wheelMaterial = standard
      ? new THREE.MeshStandardMaterial({ vertexColors: true, metalness: 0.45, roughness: 0.55 })
      : new THREE.MeshLambertMaterial({ vertexColors: true });
    wheelMaterial.userData.shared = false;
    const mesh = new THREE.InstancedMesh(wheelGeometry, wheelMaterial, wheels.length);
    mesh.name = 'K8 wheels';
    mesh.userData.noMerge = true;
    root.add(mesh);
    const widths = wheels.map(wheel => Number(wheel.userData.widthM));
    const matrix = new THREE.Matrix4(), scale = new THREE.Matrix4();
    const syncWheelInstances = () => {
      for (const [index, wheel] of wheels.entries()) {
        wheel.updateMatrix();
        scale.makeScale(widths[index], 1, 1);
        matrix.multiplyMatrices(wheel.matrix, scale);
        mesh.setMatrixAt(index, matrix);
      }
      mesh.instanceMatrix.needsUpdate = true;
    };
    syncWheelInstances();
    return { rig: [mesh], syncWheelInstances };
  })();
  // 轮拱：车身侧围开口 + 内侧暗色衬板 + 圆弧装饰圈，正好停在白腰带下沿。衬板各档都要有
  // （0.9.x Phase 2-3：low 档此前没有衬板，后轮拱处能看到后山甲板以上的车厢）；装饰圈和
  // 挡泥板仍只在非 low 档。
  const linerMaterial = material(0x090d10, quality, { roughness: 0.9 });
  // 衬板：U 形（轮拱半圆 + 轮心以下的直边，下沿到裙边下沿）挖掉轮胎多边形的内切圆，正面朝车外，
  // 位于 1.19 m —— 墙面内表面（1.198）之内、地板 / 后山甲板 / 前轮包外侧面（≤1.18）之外，
  // 所以轮拱开口里看不到任何内饰。此前是朝车内的半圆（背面剔除，等于没挡），而且在 1.17 m，
  // 地板边缘 1.18 m 反而露在它前面。
  const LINER_X = 1.19;
  const linerRadius = archHalf, linerBottom = skirtBottom - wheelRadius;
  // 挖孔半径取轮胎多边形的内切圆（各档分段不同：low 14 / high 20 / ultra 24）。用真圆会留下
  // 一圈最多 12 mm 的缝（轮胎多边形的边在真圆以内），从车外能直接看穿到底架。
  const linerHole = wheelRadius * Math.cos(Math.PI / wheelSegments);
  // 交点纵坐标是轮心以下的 linerBottom（= 裙边下沿 − 轮心高），不是离地高度；用错会让圆弧起点
  // 比下沿低 0.46 mm，把离地间隙审计拉到 0.2395。
  const tyreZh = Math.sqrt(Math.max(0, linerHole * linerHole - linerBottom * linerBottom));
  const tyreStart = Math.atan2(linerBottom, tyreZh);
  const linerShape = new THREE.Shape();
  linerShape.moveTo(-linerRadius, linerBottom);
  linerShape.lineTo(-linerRadius, 0);
  linerShape.absarc(0, 0, linerRadius, Math.PI, 0, true);
  linerShape.lineTo(linerRadius, linerBottom);
  linerShape.lineTo(tyreZh, linerBottom);
  linerShape.absarc(0, 0, linerHole, tyreStart, Math.PI - tyreStart, false);
  linerShape.lineTo(-linerRadius, linerBottom);
  const linerGeometry = new THREE.ShapeGeometry(linerShape, 24);
  for (const side of [-1, 1] as const) for (const axle of [frontAxleZ, rearAxleZ]) {
    const liner = new THREE.Mesh(linerGeometry, linerMaterial);
    liner.position.set(side * LINER_X, wheelRadius, axle); liner.rotation.y = side > 0 ? Math.PI / 2 : -Math.PI / 2; body.add(liner);
  }
  if (detailed) {
    for (const side of [-1, 1] as const) for (const axle of [frontAxleZ, rearAxleZ]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(archHalf - 0.045, 0.045, 6, 18, Math.PI), linerMaterial);
      arch.position.set(side * (wallHalf - 0.045), wheelRadius, axle); arch.rotation.y = Math.PI / 2;
      arch.userData.wheelArch = { openingM: archHalf * 2 };
      body.add(arch);
    }
    for (const side of [-1, 1] as const) {
      const flap = box(0.22, 0.34, 0.02, rubber, quality, { x: side * 0.99, y: 0.28, z: rearAxleZ - 0.48 });
      flap.userData.clearanceExclude = true;   // 挡泥板挂得比裙边低，不计入离地间隙
      body.add(flap);
    }
  }

  // ---- 车门：真开洞 + 门槽 + 双内摆门叶，门楣带门灯；门洞/门槛尺寸进 audit ----
  // 0.4.2: the doors are on the RIGHT-hand side of the bus (kerb side in China).
  // Body local +X is the left side, so every door part lives on -X; the hinges and
  // the inward swing therefore mirror relative to the 0.4.1 model.
  const doorSide = -1;
  const makeDoor = (name: string, center: number, opening: number) => {
    const group = new THREE.Group(); group.name = name; group.position.z = center;
    const threshold = K8_MODEL.doorThresholdM, doorHeight = K8_MODEL.doorHeightM;
    const leafWidth = opening / 2 - 0.005;
    const makeLeaf = (pivotZ: number, toward: 1 | -1) => {
      const hinge = new THREE.Group(); hinge.position.set(doorSide * (wallHalf - 0.062), 0, pivotZ);
      const panel = new THREE.Group(); panel.position.z = toward * leafWidth / 2;
      panel.add(box(0.04, 0.64, leafWidth - 0.02, teal, quality, { y: threshold + 0.32 }));
      panel.add(box(0.04, 0.10, leafWidth, teal, quality, { y: threshold + 0.69 }));
      const leafGlass = box(0.03, 1.20, leafWidth - 0.06, glass, quality, { y: threshold + 1.27, metalness: 0.5, roughness: 0.14 });
      leafGlass.material = glassMaterial(glass, quality);   // Phase 2-4：门叶合并时按顶点透明度烘进去，不另加网格
      panel.add(leafGlass);
      panel.add(box(0.05, doorHeight, 0.04, dark, quality, { y: threshold + doorHeight / 2, z: -(leafWidth / 2 - 0.02) }));
      panel.add(box(0.05, doorHeight, 0.04, dark, quality, { y: threshold + doorHeight / 2, z: leafWidth / 2 - 0.02 }));
      panel.add(box(0.04, 0.06, leafWidth, dark, quality, { y: threshold + doorHeight - 0.03 }));
      panel.add(box(0.04, 0.05, leafWidth, dark, quality, { y: threshold + 0.025 }));
      hinge.add(panel);
      return hinge;
    };
    const frontLeaf = makeLeaf(opening / 2 - 0.005, -1);
    const rearLeaf = makeLeaf(-opening / 2 + 0.005, 1);
    group.add(frontLeaf, rearLeaf);
    // 门槽：门框内缩 6 cm，门叶坐在槽里，外侧留一圈深色胶条。
    for (const z of [center - opening / 2 + 0.03, center + opening / 2 - 0.03]) {
      body.add(box(0.08, 2.12, 0.06, dark, quality, { x: doorSide * (wallHalf - 0.04), y: 1.45, z }));
    }
    // 门楣在车窗带的高度里（2.34–2.58 m），与门框立柱同属黑色车窗带（照片：车门四周是黑框）。
    body.add(box(0.09, 0.24, opening, dark, quality, { x: doorSide * (wallHalf - 0.045), y: threshold + doorHeight + 0.12, z: center }));
    // 门槛下的青绿板：下沿跟着裙边走（高 1 cm），前门在悬长里所以要按 9° 切线上收。
    body.add(profilePanel(center - opening / 2, center + opening / 2, threshold + 0.03, 0.08, -wallHalf + 0.08, teal, 0.01));
    body.add(box(0.05, 0.05, 0.2, amber, quality, { x: doorSide * (wallHalf - 0.025), y: 2.56, z: center, emissive: 0x3a2408 }));
    // 不锈钢门槛（一级踏步面 = 0.34 m）；0.9.x 起内缘伸到门内立面底下（x = -0.908）。
    body.add(box(0.34, 0.04, opening - 0.08, silver, quality, { x: doorSide * (wallHalf - 0.17), y: threshold - 0.02, z: center }));
    body.add(box(0.02, 0.03, opening - 0.08, amber, quality, { x: doorSide * (wallHalf - 0.011), y: threshold + 0.005, z: center }));
    // 外圈胶条：让门槽从远处也看得出来。
    for (const z of [center - opening / 2, center + opening / 2]) {
      body.add(box(0.012, 2.14, 0.035, dark, quality, { x: doorSide * (wallHalf - 0.006), y: 1.46, z }));
    }
    body.add(box(0.012, 0.035, opening, dark, quality, { x: doorSide * (wallHalf - 0.006), y: threshold + doorHeight + 0.02, z: center }));
    group.userData.leaves = [frontLeaf, rearLeaf];
    group.userData.openingWidthM = opening;
    group.userData.openingHeightM = doorHeight;
    group.userData.thresholdM = threshold;
    group.userData.swingDeg = K8_MODEL.doorSwingDeg;
    body.add(group);
    return group;
  };
  const frontDoor = makeDoor('front door', frontDoorCenter, frontDoorWidth);
  const middleDoor = makeDoor('middle door', middleDoorCenter, middleDoorWidth);

  // ---- 0.4.5 车厢内饰；0.9.x Phase 2-2 改成二踏结构 + 原厂 31 座 ----
  addCabinInterior(body, quality, {
    doorZones: [[frontDoorStart, frontDoorEnd], [middleDoorStart, middleDoorEnd]],
    deckFrontZ: -1.40,
    frontAxleZ,
    archHalf,
  });
  // ---- 线路标识（按当前线路） ----
  // 贴花比墙面凸出 2 mm。干线涂装的车侧文字是青绿底上的白字（照片：白色「MAIN-LINE 干线」字样），
  // 所以线路字也改成白字、无底色；运营商标志与「MAIN-LINE 干线」字样按无商标口径不做。
  const decalProud = 0.002;
  const rightSide = textPlane(sideText, 1.85, 0.26, '#f4f8fb', null, 44);
  rightSide.mesh.rotation.y = Math.PI / 2; rightSide.mesh.position.set(wallHalf + decalProud, 1.27, 2.35); body.add(rightSide.mesh);
  // 0.4.2: the line decal on the door side sits between the two doors, so it cannot
  // float across the front-door opening now that the doors moved to -X.
  const leftSide = textPlane(sideText, 1.85, 0.26, '#f4f8fb', null, 44);
  leftSide.mesh.rotation.y = -Math.PI / 2; leftSide.mesh.position.set(-wallHalf - decalProud, 1.27, 1.5); body.add(leftSide.mesh);
  // 0.9.x Phase 2-5 无商标涂装：原「西部公汽」企业名贴花撤掉了，车身不带真实企业名或厂标。

  const setDoors = (front: number, middle: number) => {
    for (const [door, progress] of [[frontDoor, front], [middleDoor, middle]] as const) {
      const leaves = door.userData.leaves as THREE.Group[];
      const angle = Math.max(0, Math.min(1, progress)) * DOOR_SWING_RAD;
      // Mirror the inward swing for the right-hand side: a positive hinge
      // rotation would swing the leaves OUT of the body there.
      leaves[0].rotation.y = -angle;
      leaves[1].rotation.y = angle;
    }
  };

  const axles = { frontZ: frontAxleZ, rearZ: rearAxleZ };
  root.userData.spec = { length, width, height, wheelbase: K8_MODEL.wheelbaseM, wheelRadius, pbr, model: K8_MODEL.model };
  root.userData.axles = axles;
  const lights: K8Lights = { mesh: lampMesh, slots: lampSlots, palette, halo: lampHalo };
  const model: K8BusModel = { root, body, doors: { front: frontDoor, middle: middleDoor }, wheels, wheelInstances: wheelInstances.rig, syncWheelInstances: wheelInstances.syncWheelInstances, axles, lights, setDoors };
  // 0.6.2 draw-call pass. Measure the envelope on the real geometry first: the audit panels
  // (fascia, window band/pillars, wheel arches, mirrors outside the type-approval width) are
  // then merged into the shell, and every vertex is kept, so the snapshot describes this model.
  root.userData.envelope = measureK8Bus(model);
  const interiorParts: Record<string, number> = {};
  root.traverse(object => { if (!object.name || !inheritedFlag(object, 'interior')) return; interiorParts[object.name] = (interiorParts[object.name] ?? 0) + 1; });
  root.userData.interiorParts = interiorParts;
  let totalBefore = 0, interiorBefore = 0;
  root.traverse(object => { if (!(object as THREE.Mesh).isMesh) return; totalBefore++; if (object.userData.interior === true) interiorBefore++; });
  body.updateMatrixWorld(true);
  const interiorMerged = mergeInteriorParts(body, quality);
  for (const door of [frontDoor, middleDoor]) for (const leaf of door.userData.leaves as THREE.Group[]) mergeLeafParts(leaf, quality);
  const mergeStats = mergeStaticBodyParts(body, quality);
  const decalsMerged = mergeTexturedDecals(body);
  let totalAfter = 0;
  root.traverse(object => { if ((object as THREE.Mesh).isMesh) totalAfter++; });
  root.userData.mergeStats = { ...mergeStats, interiorBefore, interiorMerged, totalBefore, totalAfter, decalsMerged };
  return model;
}
