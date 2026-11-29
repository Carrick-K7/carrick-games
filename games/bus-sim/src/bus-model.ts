import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import type { QualityLevel } from './quality';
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
    const radius = Number(wheel.userData.radius) || 0.4783;
    wheel.rotation.order = 'YXZ';
    wheel.rotation.y = index < FRONT_WHEEL_COUNT ? pose.steerAngleRad : 0;
    wheel.rotation.x = wheelSpinRadians(pose.odometerMeters, radius);
  }
}

export interface K8BusModel {
  root: THREE.Group;
  body: THREE.Group;
  doors: { front: THREE.Group; middle: THREE.Group };
  wheels: THREE.Group[];
  setDoors(front: number, middle: number): void;
}

/** K8 两门都是双内摆门（公开资料），开门时门叶向车内折入约 72°。 */
const DOOR_SWING_RAD = 1.26;

type MaterialOptions = { metalness?: number; roughness?: number; emissive?: number };
function material(color: number, quality: QualityLevel, options: MaterialOptions = {}) {
  if (quality === 'high' || quality === 'ultra') {
    return new THREE.MeshStandardMaterial({
      color, metalness: options.metalness ?? 0.16, roughness: options.roughness ?? 0.52,
      emissive: options.emissive ?? 0x000000,
    });
  }
  return new THREE.MeshLambertMaterial({ color, emissive: options.emissive ?? 0x000000 });
}
function glassMaterial(color: number, quality: QualityLevel) {
  if (quality === 'high' || quality === 'ultra') {
    return new THREE.MeshStandardMaterial({ color, metalness: 0.55, roughness: 0.12, envMapIntensity: 1.1 });
  }
  return new THREE.MeshLambertMaterial({ color });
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
function textPlane(text: string, width: number, height: number, foreground = '#effbff', background: string | null = '#0b3f7c', fontPx = 76) {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
  const context = canvas.getContext('2d')!;
  if (background) { context.fillStyle = background; context.fillRect(0, 0, canvas.width, canvas.height); }
  context.fillStyle = foreground; context.font = `700 ${fontPx}px sans-serif`; context.textAlign = 'center'; context.textBaseline = 'middle';
  context.fillText(text, canvas.width / 2, canvas.height / 2 + 4);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace; texture.anisotropy = 4;
  const opaque = background !== null;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, transparent: !opaque }));
  return { mesh, texture };
}
function roundedRectShape(width: number, height: number, radiusTop: number, radiusBottom: number) {
  const halfWidth = width / 2, halfHeight = height / 2;
  const top = Math.max(0.01, Math.min(radiusTop, halfWidth - 0.01, halfHeight - 0.01));
  const bottom = Math.max(0.01, Math.min(radiusBottom, halfWidth - 0.01, halfHeight - 0.01));
  const shape = new THREE.Shape();
  shape.moveTo(-halfWidth + bottom, -halfHeight);
  shape.lineTo(halfWidth - bottom, -halfHeight);
  shape.quadraticCurveTo(halfWidth, -halfHeight, halfWidth, -halfHeight + bottom);
  shape.lineTo(halfWidth, halfHeight - top);
  shape.quadraticCurveTo(halfWidth, halfHeight, halfWidth - top, halfHeight);
  shape.lineTo(-halfWidth + top, halfHeight);
  shape.quadraticCurveTo(-halfWidth, halfHeight, -halfWidth, halfHeight - top);
  shape.lineTo(-halfWidth, -halfHeight + bottom);
  shape.quadraticCurveTo(-halfWidth, -halfHeight, -halfWidth + bottom, -halfHeight);
  return shape;
}
/** Rounded front/rear silhouette extruded a few centimetres. */
function fascia(width: number, height: number, radiusTop: number, radiusBottom: number, depth: number, color: number, quality: QualityLevel) {
  const geometry = new THREE.ExtrudeGeometry(roundedRectShape(width, height, radiusTop, radiusBottom), {
    depth, bevelEnabled: quality !== 'low', bevelSize: 0.018, bevelThickness: 0.018, bevelSegments: 2, curveSegments: 10,
  });
  geometry.translate(0, 0, -depth / 2);
  return new THREE.Mesh(geometry, material(color, quality, { metalness: 0.05, roughness: 0.48 }));
}
/** Flat rounded glass pane facing +Z; put it on a fascia or mirror housing. */
function pane(width: number, height: number, radius: number, color: number, quality: QualityLevel) {
  const geometry = new THREE.ShapeGeometry(roundedRectShape(width, height, radius, radius), 10);
  return new THREE.Mesh(geometry, glassMaterial(color, quality));
}

// CK6100LGEV2 / K8, public type-approval dimensions: 10.49 m x 2.50 m x 3.15 m,
// wheelbase 5.00 m, front overhang 2.33 m, rear overhang 3.16 m. Livery is the
// 西部公汽 blue/white "city silhouette" scheme; exact paint values are 推定 from
// public photos, not a published colour table.
export function buildK8Bus(quality: QualityLevel): K8BusModel {
  const root = new THREE.Group(); root.name = 'BYD K8 CK6100LGEV2';
  const body = new THREE.Group(); body.name = 'body'; root.add(body);

  const length = K8_SPECS.lengthM, width = K8_SPECS.widthM, height = K8_SPECS.heightM;
  const halfLength = length / 2;                          // 5.245 bumper faces
  const wallHalf = width / 2;                             // 1.25 body side
  const wallEnd = halfLength - 0.045;                     // 5.20 wall/fascia joint
  const frontAxleZ = halfLength - K8_SPECS.frontOverhangM; // 2.915
  const rearAxleZ = -halfLength + K8_SPECS.rearOverhangM;  // -2.085
  const wheelRadius = K8_SPECS.tireOuterRadiusM;           // 0.4783 (推定 tire radius)
  const detailed = quality !== 'low';
  const pbr = quality === 'high' || quality === 'ultra';

  // 西部公汽蓝白配色（推定）：白底 + 深蓝裙边 + 天蓝腰带 + “城市剪影”轮廓。
  const white = 0xf3f7f8, blue = 0x0b4f96, sky = 0x3d9fd0, dark = 0x151c21, glass = 0x1d3c48,
    rubber = 0x14181b, silver = 0xb9c4c9, amber = 0xe8a33d, red = 0xd63a30, cabin = 0x0a0f12;

  // ---- 底架：挡住轮拱/门洞视线，不遮挡车轮 ----
  body.add(box(1.4, 0.78, 10.2, dark, quality, { y: 0.7 }));
  body.add(box(2.28, 0.04, 10.2, cabin, quality, { y: 1.06 }));

  // ---- 侧墙：白腰带 + 玻璃带 + 蓝裙边；右侧留前门/中门两个真开洞 ----
  const frontDoorCenter = 4.15, frontDoorWidth = 1.05;
  const middleDoorCenter = -0.7, middleDoorWidth = 1.34;
  const frontDoorStart = frontDoorCenter - frontDoorWidth / 2, frontDoorEnd = frontDoorCenter + frontDoorWidth / 2;
  const middleDoorStart = middleDoorCenter - middleDoorWidth / 2, middleDoorEnd = middleDoorCenter + middleDoorWidth / 2;
  const rightSegments: Array<[number, number]> = [
    [-wallEnd, middleDoorStart], [middleDoorEnd, frontDoorStart], [frontDoorEnd, wallEnd],
  ];
  const archHalf = 0.64;
  const frontArchStart = frontAxleZ - archHalf, frontArchEnd = frontAxleZ + archHalf;
  const rearArchStart = rearAxleZ - archHalf, rearArchEnd = rearAxleZ + archHalf;

  const addWall = (side: 1 | -1, zFrom: number, zTo: number) => {
    const len = zTo - zFrom;
    if (len <= 0.02) return;
    const x = side * (wallHalf - 0.025), z = (zFrom + zTo) / 2;
    body.add(box(0.05, 0.36, len, white, quality, { x, y: 1.28, z }));                    // 白腰带 1.10–1.46
    body.add(box(0.02, 0.08, len, sky, quality, { x: side * (wallHalf - 0.005), y: 1.50, z })); // 天蓝细条
    body.add(box(0.045, 1.04, len, glass, quality, { x: side * 1.232, y: 2.06, z, metalness: 0.55, roughness: 0.12 })); // 侧窗 1.54–2.58
    body.add(box(0.035, 1.04, 0.07, dark, quality, { x: side * 1.25, y: 2.06, z: zFrom + 0.035 }));
    body.add(box(0.035, 1.04, 0.07, dark, quality, { x: side * 1.25, y: 2.06, z: zTo - 0.035 }));
    // 深色上下窗框 + 细窗柱：公交侧窗是黑胶条分格，不是白色车柱。
    body.add(box(0.03, 0.06, len, dark, quality, { x: side * 1.252, y: 2.555, z }));
    body.add(box(0.03, 0.06, len, dark, quality, { x: side * 1.252, y: 1.565, z }));
    for (let pz = zFrom + 1.55; pz < zTo - 0.45; pz += 1.55) {
      body.add(box(0.03, 1.0, 0.055, dark, quality, { x: side * 1.252, y: 2.06, z: pz }));
    }
    // “城市剪影”涂装：白腰带上的蓝灰色建筑轮廓（推定色值）。
    if (detailed) {
      const silhouettes = [0.16, 0.09, 0.24, 0.12, 0.2, 0.1, 0.26, 0.14];
      let index = 0;
      for (let pz = zFrom + 0.3; pz < zTo - 0.3; pz += 0.62) {
        const h = silhouettes[index++ % silhouettes.length];
        body.add(box(0.018, h, 0.24, sky, quality, { x: side * 1.252, y: 1.12 + h / 2, z: pz }));
      }
    }
  };
  const addSkirt = (side: 1 | -1, zFrom: number, zTo: number) => {
    const len = zTo - zFrom;
    if (len <= 0.02) return;
    body.add(box(0.035, 0.78, len, blue, quality, { x: side * (wallHalf - 0.01), y: 0.71, z: (zFrom + zTo) / 2 }));
    body.add(box(0.02, 0.045, len, sky, quality, { x: side * 1.252, y: 1.055, z: (zFrom + zTo) / 2 }));
  };

  addWall(-1, -wallEnd, wallEnd);
  for (const [from, to] of rightSegments) addWall(1, from, to);
  addSkirt(-1, -wallEnd, rearArchStart); addSkirt(-1, rearArchEnd, frontArchStart); addSkirt(-1, frontArchEnd, wallEnd);
  addSkirt(1, -wallEnd, rearArchStart); addSkirt(1, rearArchEnd, middleDoorStart);
  addSkirt(1, middleDoorEnd, frontArchStart); addSkirt(1, frontArchEnd, frontDoorStart);
  addSkirt(1, frontDoorEnd, wallEnd);

  // A 柱：把前挡和侧窗真正分开，侧窗带止于 A 柱后。
  for (const side of [-1, 1] as const) {
    body.add(box(0.075, 1.02, 0.28, white, quality, { x: side * (wallHalf - 0.012), y: 2.07, z: wallEnd - 0.24 }));
    body.add(box(0.03, 0.06, 0.3, dark, quality, { x: side * 1.253, y: 2.575, z: wallEnd - 0.24 }));
  }

  // ---- 圆角前脸：白色上围 + 深蓝下围 + 独立前挡 ----
  const frontWhite = fascia(2.47, 1.78, 0.26, 0.06, 0.10, white, quality);
  frontWhite.position.set(0, 1.96, wallEnd - 0.05); body.add(frontWhite);
  const frontBlue = fascia(2.5, 0.82, 0.06, 0.16, 0.12, blue, quality);
  frontBlue.position.set(0, 0.72, wallEnd - 0.04); body.add(frontBlue);
  const windshieldBase = 5.228;
  body.add(new THREE.Mesh(new THREE.ShapeGeometry(roundedRectShape(2.3, 1.18, 0.12, 0.12), 10), material(dark, quality, { metalness: 0.2, roughness: 0.25 })).translateZ(windshieldBase));
  const windshield = pane(2.22, 1.1, 0.11, glass, quality);
  windshield.position.set(0, 2.08, windshieldBase + 0.012); body.add(windshield);
  // 前挡下方车身色横梁和雨刷。
  body.add(box(2.24, 0.1, 0.03, white, quality, { y: 1.48, z: windshieldBase + 0.006 }));
  for (const side of [-1, 1] as const) {
    const wiper = box(0.018, 0.48, 0.018, dark, quality);
    wiper.position.set(side * 0.55, 1.52, windshieldBase + 0.03); wiper.rotation.z = side * 0.48; body.add(wiper);
  }
  // 路牌、灯组、格栅、保险杠、车牌。
  body.add(box(2.18, 0.34, 0.035, dark, quality, { y: 2.73, z: wallEnd + 0.045 }));
  const destination = textPlane('M288  文澜', 1.92, 0.24, '#ffbe45', '#0e0e0e', 54);
  destination.mesh.position.set(0, 2.73, wallEnd + 0.066); body.add(destination.mesh);
  for (const side of [-1, 1] as const) {
    body.add(rounded(0.72, 0.26, 0.04, 0.05, dark, quality, { x: side * 0.86, y: 0.76, z: wallEnd + 0.035 }));
    body.add(box(0.32, 0.11, 0.02, 0xf8f2d6, quality, { x: side * 0.94, y: 0.79, z: wallEnd + 0.058, emissive: 0x4a4322 }));
    body.add(box(0.17, 0.08, 0.02, amber, quality, { x: side * 0.71, y: 0.78, z: wallEnd + 0.058, emissive: 0x3a2408 }));
    body.add(box(0.08, 0.06, 0.02, red, quality, { x: side * 1.08, y: 0.55, z: wallEnd + 0.05, emissive: 0x2a0504 }));
  }
  body.add(rounded(2.5, 0.46, 0.14, 0.08, blue, quality, { y: 0.47, z: wallEnd - 0.02 }));
  body.add(box(2.3, 0.11, 0.06, dark, quality, { y: 0.285, z: wallEnd + 0.02 }));
  for (let slat = 0; slat < 3; slat++) body.add(box(1.3, 0.03, 0.02, dark, quality, { y: 0.56 + slat * 0.07, z: wallEnd + 0.048 }));
  const badge = textPlane('BYD', 0.5, 0.16, '#f2f6f8', null, 64);
  badge.mesh.position.set(0, 0.98, wallEnd + 0.05); body.add(badge.mesh);
  const frontPlate = textPlane('粤B · M288', 1.0, 0.22, '#17202a', '#f2d36b', 56);
  frontPlate.mesh.position.set(0, 0.5, wallEnd + 0.075); body.add(frontPlate.mesh);

  // ---- 圆角车尾：独立后窗 + 灯组 + 保险杠 ----
  const rearWhite = fascia(2.47, 1.78, 0.24, 0.06, 0.10, white, quality);
  rearWhite.position.set(0, 1.96, -wallEnd + 0.05); rearWhite.rotation.y = Math.PI; body.add(rearWhite);
  const rearBlue = fascia(2.5, 0.82, 0.06, 0.16, 0.12, blue, quality);
  rearBlue.position.set(0, 0.72, -wallEnd + 0.04); rearBlue.rotation.y = Math.PI; body.add(rearBlue);
  const rearBase = -5.228;
  const rearGasket = new THREE.Mesh(new THREE.ShapeGeometry(roundedRectShape(2.08, 1.02, 0.14, 0.14), 10), material(dark, quality, { metalness: 0.2, roughness: 0.25 }));
  rearGasket.position.set(0, 2.12, rearBase); rearGasket.rotation.y = Math.PI; body.add(rearGasket);
  const rearWindow = pane(1.98, 0.92, 0.13, glass, quality);
  rearWindow.position.set(0, 2.12, rearBase - 0.012); rearWindow.rotation.y = Math.PI; body.add(rearWindow);
  body.add(box(2.14, 0.32, 0.035, dark, quality, { y: 2.73, z: -wallEnd - 0.045 }));
  const rearDisplay = textPlane('M288', 1.3, 0.24, '#ffbe45', '#0e0e0e', 62);
  rearDisplay.mesh.rotation.y = Math.PI; rearDisplay.mesh.position.set(0, 2.73, -wallEnd - 0.066); body.add(rearDisplay.mesh);
  for (const side of [-1, 1] as const) {
    body.add(rounded(0.36, 0.58, 0.04, 0.05, dark, quality, { x: side * 0.94, y: 0.92, z: -wallEnd - 0.035 }));
    body.add(box(0.27, 0.4, 0.02, red, quality, { x: side * 0.94, y: 0.98, z: -wallEnd - 0.06, emissive: 0x3a0a07 }));
    body.add(box(0.22, 0.08, 0.02, amber, quality, { x: side * 0.94, y: 0.74, z: -wallEnd - 0.06, emissive: 0x2a1a04 }));
  }
  for (let slat = 0; slat < 4; slat++) body.add(box(1.5, 0.04, 0.02, dark, quality, { y: 1.22 + slat * 0.1, z: -wallEnd - 0.075 }));
  body.add(rounded(2.5, 0.46, 0.14, 0.08, blue, quality, { y: 0.47, z: -wallEnd + 0.02 }));
  body.add(box(2.3, 0.11, 0.06, dark, quality, { y: 0.285, z: -wallEnd - 0.02 }));
  const rearPlate = textPlane('粤B · M288', 1.05, 0.22, '#17202a', '#f2d36b', 56);
  rearPlate.mesh.rotation.y = Math.PI; rearPlate.mesh.position.set(0, 0.62, -wallEnd - 0.075); body.add(rearPlate.mesh);
  const rearBadge = textPlane('BYD', 0.46, 0.15, '#f2f6f8', null, 64);
  rearBadge.mesh.rotation.y = Math.PI; rearBadge.mesh.position.set(0, 1.05, -wallEnd - 0.075); body.add(rearBadge.mesh);

  // ---- 圆角车顶 + 空调罩 + 检修口，最高点对齐公告 3150 mm ----
  const roof = rounded(2.48, 0.32, 10.2, 0.1, white, quality, { y: 2.74 });
  body.add(roof);
  body.add(rounded(2.34, 0.035, 9.9, 0.02, 0xe6edf0, quality, { y: 2.902 }));
  body.add(rounded(1.95, 0.19, 3.2, 0.06, 0xdde5e8, quality, { y: 3.0, z: -1.55, metalness: 0.25, roughness: 0.48 }));
  body.add(rounded(1.72, 0.08, 2.6, 0.03, 0xcfd8db, quality, { y: 3.085, z: -1.55, metalness: 0.2, roughness: 0.5 }));
  for (const z of [-2.9, -2.55, -2.2]) body.add(box(1.9, 0.02, 0.06, dark, quality, { y: 2.94, z }));
  body.add(rounded(1.7, 0.2, 2.0, 0.05, 0xe3eaec, quality, { y: 2.99, z: 2.15, metalness: 0.2, roughness: 0.5 }));
  body.add(rounded(0.72, 0.03, 0.72, 0.02, 0xcfd8db, quality, { y: 2.925, z: 4.15 }));
  body.add(box(0.025, 0.16, 0.025, dark, quality, { x: 0.8, y: 3.08, z: -4.6 }));
  if (detailed) {
    body.add(box(1.2, 0.025, 0.13, dark, quality, { y: 3.125, z: -0.2 }));
    body.add(box(1.2, 0.025, 0.13, dark, quality, { y: 3.125, z: 2.2 }));
    body.add(box(1.2, 0.025, 0.13, dark, quality, { y: 3.125, z: -2.9 }));
  }

  // ---- 后视镜：双支撑臂 + 圆角镜壳 + 镜面 ----
  for (const side of [-1, 1] as const) {
    const arm = box(0.42, 0.045, 0.045, dark, quality, { x: side * 1.38, y: 2.56, z: 4.82 });
    arm.rotation.z = -side * 0.08; body.add(arm);
    body.add(box(0.05, 0.2, 0.05, dark, quality, { x: side * 1.56, y: 2.48, z: 4.82 }));
    body.add(rounded(0.16, 0.4, 0.28, 0.05, dark, quality, { x: side * 1.6, y: 2.4, z: 4.82 }));
    const mirror = pane(0.22, 0.3, 0.03, 0x9fc4d8, quality);
    mirror.position.set(side * 1.6, 2.4, 4.675); mirror.rotation.y = side > 0 ? 0 : Math.PI; body.add(mirror);
    body.add(box(0.06, 0.05, 0.05, amber, quality, { x: side * 1.585, y: 2.26, z: 4.7, emissive: 0x3a2408 }));
  }

  // ---- 车轮：前单胎 + 后双胎，轮距来自公告；挂在 root 上，车身侧倾时不跟着歪 ----
  const tireMaterial = material(rubber, quality, { roughness: 0.92 });
  const hubMaterial = material(silver, quality, { metalness: 0.7, roughness: 0.3 });
  const capMaterial = material(0x2b3338, quality, { metalness: 0.4, roughness: 0.5 });
  const wheelSegments = quality === 'ultra' ? 24 : quality === 'high' ? 20 : 14;
  const wheels: THREE.Group[] = [];
  const addWheel = (x: number, z: number, wheelWidth: number) => {
    const wheel = new THREE.Group(); wheel.position.set(x, wheelRadius, z);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius, wheelRadius, wheelWidth, wheelSegments), tireMaterial);
    tire.rotation.z = Math.PI / 2; wheel.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius * 0.52, wheelRadius * 0.52, wheelWidth + 0.012, Math.max(10, wheelSegments / 2)), hubMaterial);
    hub.rotation.z = Math.PI / 2; wheel.add(hub);
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(wheelRadius * 0.18, wheelRadius * 0.18, wheelWidth + 0.03, 10), capMaterial);
    cap.rotation.z = Math.PI / 2; wheel.add(cap);
    wheel.userData.radius = wheelRadius;
    wheels.push(wheel); root.add(wheel);
    return wheel;
  };
  addWheel(-K8_SPECS.frontTrackM / 2, frontAxleZ, 0.275);
  addWheel(K8_SPECS.frontTrackM / 2, frontAxleZ, 0.275);
  for (const side of [-1, 1] as const) {
    addWheel(side * (K8_SPECS.rearTrackM / 2 - 0.135), rearAxleZ, 0.24);
    addWheel(side * (K8_SPECS.rearTrackM / 2 + 0.135), rearAxleZ, 0.24);
  }
  // 轮拱：车身侧围开口 + 内侧暗色衬板 + 圆弧装饰圈，正好停在白腰带下沿。
  if (detailed) {
    const linerMaterial = material(0x090d10, quality, { roughness: 0.9 });
    for (const side of [-1, 1] as const) for (const axle of [frontAxleZ, rearAxleZ]) {
      const liner = new THREE.Mesh(new THREE.CircleGeometry(0.65, 20, 0, Math.PI), linerMaterial);
      liner.position.set(side * 1.17, wheelRadius, axle); liner.rotation.y = side > 0 ? -Math.PI / 2 : Math.PI / 2; body.add(liner);
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 6, 18, Math.PI), linerMaterial);
      arch.position.set(side * (wallHalf + 0.004), wheelRadius, axle); arch.rotation.y = Math.PI / 2; body.add(arch);
    }
    for (const side of [-1, 1] as const) {
      const flap = box(0.22, 0.34, 0.02, rubber, quality, { x: side * 0.99, y: 0.28, z: rearAxleZ - 0.48 });
      body.add(flap);
    }
  }

  // ---- 车门：真开洞 + 门槽 + 双内摆门叶，门楣带门灯 ----
  const makeDoor = (name: string, center: number, opening: number) => {
    const group = new THREE.Group(); group.name = name; group.position.z = center;
    const leafWidth = opening / 2 - 0.005;
    const makeLeaf = (pivotZ: number, toward: 1 | -1) => {
      const hinge = new THREE.Group(); hinge.position.set(wallHalf - 0.062, 0, pivotZ);
      const panel = new THREE.Group(); panel.position.z = toward * leafWidth / 2;
      panel.add(box(0.04, 0.56, leafWidth - 0.02, blue, quality, { y: 0.73 }));
      panel.add(box(0.04, 0.1, leafWidth, white, quality, { y: 1.05 }));
      panel.add(box(0.03, 1.38, leafWidth - 0.06, glass, quality, { y: 1.79, metalness: 0.5, roughness: 0.14 }));
      panel.add(box(0.05, 2.02, 0.04, dark, quality, { y: 1.45, z: -(leafWidth / 2 - 0.02) }));
      panel.add(box(0.05, 2.02, 0.04, dark, quality, { y: 1.45, z: leafWidth / 2 - 0.02 }));
      panel.add(box(0.04, 0.06, leafWidth, dark, quality, { y: 2.48 }));
      panel.add(box(0.04, 0.05, leafWidth, dark, quality, { y: 0.47 }));
      hinge.add(panel);
      return hinge;
    };
    const frontLeaf = makeLeaf(opening / 2 - 0.005, -1);
    const rearLeaf = makeLeaf(-opening / 2 + 0.005, 1);
    group.add(frontLeaf, rearLeaf);
    // 门槽：门框内缩 6 cm，门叶坐在槽里，外侧留一圈深色胶条。
    for (const z of [center - opening / 2 + 0.03, center + opening / 2 - 0.03]) {
      body.add(box(0.08, 2.12, 0.06, white, quality, { x: wallHalf - 0.04, y: 1.45, z }));
    }
    body.add(box(0.09, 0.16, opening, white, quality, { x: wallHalf - 0.04, y: 2.53, z: center }));
    body.add(box(0.08, 0.12, opening, blue, quality, { x: wallHalf - 0.04, y: 0.37, z: center }));
    body.add(box(0.05, 0.05, 0.2, amber, quality, { x: wallHalf + 0.008, y: 2.56, z: center, emissive: 0x3a2408 }));
    // 内侧暗腔与不锈钢门槛。
    body.add(box(0.05, 2.08, opening - 0.04, cabin, quality, { x: 1.15, y: 1.45, z: center }));
    body.add(box(0.3, 0.04, opening - 0.08, silver, quality, { x: wallHalf - 0.02, y: 0.39, z: center }));
    body.add(box(0.02, 0.03, opening - 0.08, amber, quality, { x: wallHalf + 0.012, y: 0.405, z: center }));
    // 外圈胶条：让门槽从远处也看得出来。
    for (const z of [center - opening / 2, center + opening / 2]) {
      body.add(box(0.012, 2.14, 0.035, dark, quality, { x: wallHalf + 0.006, y: 1.46, z }));
    }
    body.add(box(0.012, 0.035, opening, dark, quality, { x: wallHalf + 0.006, y: 2.535, z: center }));
    group.userData.leaves = [frontLeaf, rearLeaf];
    body.add(group);
    return group;
  };
  const frontDoor = makeDoor('front door', frontDoorCenter, frontDoorWidth);
  const middleDoor = makeDoor('middle door', middleDoorCenter, middleDoorWidth);

  // ---- 线路标识（M288） ----
  const rightSide = textPlane('M288  坂田 ↔ 文澜', 1.85, 0.26, '#0b3f7c', '#f4f8fb', 44);
  rightSide.mesh.rotation.y = Math.PI / 2; rightSide.mesh.position.set(wallHalf + 0.016, 1.27, 2.35); body.add(rightSide.mesh);
  const leftSide = textPlane('M288  坂田 ↔ 文澜', 1.85, 0.26, '#0b3f7c', '#f4f8fb', 44);
  leftSide.mesh.rotation.y = -Math.PI / 2; leftSide.mesh.position.set(-wallHalf - 0.016, 1.27, 3.1); body.add(leftSide.mesh);
  if (detailed) {
    const operator = textPlane('西部公汽', 0.95, 0.22, '#f4f8fb', '#0b4f96', 48);
    operator.mesh.rotation.y = Math.PI / 2; operator.mesh.position.set(wallHalf + 0.016, 1.27, -3.7); body.add(operator.mesh);
  }

  const setDoors = (front: number, middle: number) => {
    for (const [door, progress] of [[frontDoor, front], [middleDoor, middle]] as const) {
      const leaves = door.userData.leaves as THREE.Group[];
      const angle = Math.max(0, Math.min(1, progress)) * DOOR_SWING_RAD;
      leaves[0].rotation.y = angle;
      leaves[1].rotation.y = -angle;
    }
  };

  root.userData.spec = { length, width, height, wheelbase: K8_SPECS.wheelbaseM, wheelRadius, pbr };
  return { root, body, doors: { front: frontDoor, middle: middleDoor }, wheels, setDoors };
}
