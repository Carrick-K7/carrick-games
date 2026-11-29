import * as THREE from 'three';
import type { QualityLevel } from './quality';
import { K8_SPECS } from './driving';

export interface K8BusModel {
  root: THREE.Group;
  body: THREE.Group;
  doors: { front: THREE.Group; middle: THREE.Group };
  wheels: THREE.Group[];
  setDoors(front: number, middle: number): void;
}

/** K8 两门都是双内摆门（公开资料），开门时门叶向车内折入约 72°。 */
const DOOR_SWING_RAD = 1.26;

function material(color: number, quality: QualityLevel, options: { metalness?: number; roughness?: number; emissive?: number } = {}) {
  if (quality === 'high' || quality === 'ultra') {
    return new THREE.MeshStandardMaterial({ color, metalness: options.metalness ?? 0.15, roughness: options.roughness ?? 0.55, emissive: options.emissive ?? 0x000000 });
  }
  return new THREE.MeshLambertMaterial({ color, emissive: options.emissive ?? 0x000000 });
}
function box(width: number, height: number, depth: number, color: number, quality: QualityLevel, options: { x?: number; y?: number; z?: number; metalness?: number; roughness?: number; emissive?: number } = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(width, height, depth), material(color, quality, options));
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

// CK6100LGEV2 / K8, public type-approval dimensions: 10.49 m x 2.50 m x 3.15 m,
// wheelbase 5.00 m, front overhang 2.33 m, rear overhang 3.16 m. Livery is the
// 西部公汽 blue/white "city silhouette" scheme; exact paint values are 推定 from
// public photos, not a published colour table.
export function buildK8Bus(quality: QualityLevel): K8BusModel {
  const root = new THREE.Group(); root.name = 'BYD K8 CK6100LGEV2';
  const body = new THREE.Group(); body.name = 'body'; root.add(body);

  const length = K8_SPECS.lengthM, width = K8_SPECS.widthM, height = K8_SPECS.heightM;
  const halfLength = length / 2;                         // 5.245, bumper faces
  const wallHalf = width / 2;                            // 1.25 body side
  const wallEnd = halfLength - 0.045;                    // 5.20 wall/fascia joint
  const frontAxleZ = halfLength - K8_SPECS.frontOverhangM; // 2.915
  const rearAxleZ = -halfLength + K8_SPECS.rearOverhangM;  // -2.085
  const wheelRadius = K8_SPECS.tireOuterRadiusM;          // 0.4783 (推定 tire radius)
  const detailed = quality !== 'low';

  // 西部公汽蓝白配色（推定）：白底 + 深蓝裙边 + 天蓝腰带 + “城市剪影”轮廓。
  const white = 0xf2f6f8, blue = 0x0b4f96, sky = 0x2f8fc4, dark = 0x151c21, glass = 0x14303c,
    rubber = 0x15191c, silver = 0xb7c2c7, amber = 0xe8a33d, red = 0xd63a30, cabin = 0x0b1013;

  // ---- 底架：挡住轮拱/门洞视线，不遮挡车轮 ----
  body.add(box(1.4, 0.78, 10.2, dark, quality, { y: 0.7 }));
  body.add(box(2.28, 0.04, 10.2, cabin, quality, { y: 1.06 }));

  // ---- 侧墙：分色带；右侧留前门/中门两个真开洞 ----
  const frontDoorCenter = 4.15, frontDoorWidth = 1.05;
  const middleDoorCenter = -0.7, middleDoorWidth = 1.34;
  const frontDoorStart = frontDoorCenter - frontDoorWidth / 2, frontDoorEnd = frontDoorCenter + frontDoorWidth / 2;
  const middleDoorStart = middleDoorCenter - middleDoorWidth / 2, middleDoorEnd = middleDoorCenter + middleDoorWidth / 2;
  const rightSegments: Array<[number, number]> = [
    [-wallEnd, middleDoorStart], [middleDoorEnd, frontDoorStart], [frontDoorEnd, wallEnd],
  ];
  const archHalf = 0.62;
  const frontArchStart = frontAxleZ - archHalf, frontArchEnd = frontAxleZ + archHalf;
  const rearArchStart = rearAxleZ - archHalf, rearArchEnd = rearAxleZ + archHalf;

  const addWall = (side: 1 | -1, zFrom: number, zTo: number) => {
    const len = zTo - zFrom;
    if (len <= 0.02) return;
    const x = side * (wallHalf - 0.03), z = (zFrom + zTo) / 2;
    body.add(box(0.06, 0.36, len, white, quality, { x, y: 1.28, z }));                 // 1.10–1.46 白腰带
    body.add(box(0.02, 0.08, len, sky, quality, { x: side * (wallHalf - 0.012), y: 1.5, z })); // 1.46–1.54 天蓝条
    body.add(box(0.04, 1.04, len, glass, quality, { x: side * 1.232, y: 2.06, z, metalness: 0.4, roughness: 0.18 })); // 1.54–2.58 车窗带
    body.add(box(0.06, 0.28, len, white, quality, { x, y: 2.72, z }));                 // 2.58–2.86 上沿
    // 窗框、立柱：深色上下轨 + 车身色立柱。
    body.add(box(0.02, 0.05, len, dark, quality, { x: side * 1.256, y: 2.555, z }));
    body.add(box(0.02, 0.05, len, dark, quality, { x: side * 1.256, y: 1.565, z }));
    for (let pz = zFrom + 0.75; pz < zTo - 0.25; pz += 1.5) {
      body.add(box(0.03, 1.02, 0.09, white, quality, { x: side * 1.255, y: 2.06, z: pz }));
    }
    // “城市剪影”涂装：白腰带上的蓝灰色建筑轮廓（推定色值）。
    if (detailed) {
      const silhouettes = [0.16, 0.09, 0.24, 0.12, 0.2, 0.1, 0.26, 0.14];
      let index = 0;
      for (let pz = zFrom + 0.3; pz < zTo - 0.3; pz += 0.62) {
        const h = silhouettes[index++ % silhouettes.length];
        body.add(box(0.02, h, 0.24, sky, quality, { x: side * 1.253, y: 1.12 + h / 2, z: pz }));
      }
    }
  };

  const addSkirt = (side: 1 | -1, zFrom: number, zTo: number) => {
    const len = zTo - zFrom;
    if (len <= 0.02) return;
    body.add(box(0.062, 0.78, len, blue, quality, { x: side * 1.221, y: 0.71, z: (zFrom + zTo) / 2 }));
    body.add(box(0.02, 0.05, len, sky, quality, { x: side * 1.255, y: 1.055, z: (zFrom + zTo) / 2 }));
  };

  addWall(-1, -wallEnd, wallEnd);
  for (const [from, to] of rightSegments) addWall(1, from, to);
  // 裙边避开四个轮拱（轮子必须露出来）。
  addSkirt(-1, -wallEnd, rearArchStart); addSkirt(-1, rearArchEnd, frontArchStart); addSkirt(-1, frontArchEnd, wallEnd);
  addSkirt(1, -wallEnd, rearArchStart); addSkirt(1, rearArchEnd, middleDoorStart);
  addSkirt(1, middleDoorEnd, frontArchStart); addSkirt(1, frontArchEnd, frontDoorStart);
  addSkirt(1, frontDoorEnd, wallEnd);

  // ---- 前脸 ----
  body.add(box(width, 2.54, 0.09, white, quality, { y: 1.59, z: wallEnd - 0.045 }));
  body.add(box(width, 0.78, 0.03, blue, quality, { y: 0.71, z: wallEnd + 0.002 }));
  body.add(box(2.28, 1.18, 0.03, dark, quality, { y: 2.08, z: wallEnd + 0.003 }));
  body.add(box(2.16, 1.06, 0.04, glass, quality, { y: 2.09, z: wallEnd + 0.012, metalness: 0.45, roughness: 0.16 }));
  body.add(box(2.0, 0.28, 0.03, dark, quality, { y: 2.72, z: halfLength - 0.02 }));
  const destination = textPlane('M288  文澜', 1.88, 0.22, '#ffbe45', '#0e0e0e', 54);
  destination.mesh.position.set(0, 2.72, halfLength - 0.001); body.add(destination.mesh);
  const badge = textPlane('BYD', 0.5, 0.16, '#f2f6f8', null, 64);
  badge.mesh.position.set(0, 0.96, halfLength + 0.001); body.add(badge.mesh);
  for (const side of [-1, 1] as const) {
    body.add(box(0.62, 0.3, 0.04, dark, quality, { x: side * 0.84, y: 0.78, z: wallEnd + 0.02 }));
    body.add(box(0.38, 0.12, 0.02, 0xf8f2d6, quality, { x: side * 0.84, y: 0.81, z: halfLength - 0.012, emissive: 0x4a4322 }));
    body.add(box(0.16, 0.07, 0.02, 0xd98a2b, quality, { x: side * 1.16, y: 0.78, z: halfLength - 0.012, emissive: 0x3a2408 }));
  }
  body.add(box(width, 0.38, 0.05, blue, quality, { y: 0.48, z: halfLength - 0.025 }));
  body.add(box(2.3, 0.1, 0.04, dark, quality, { y: 0.3, z: halfLength - 0.025 }));
  for (let slat = 0; slat < 3; slat++) body.add(box(1.2, 0.03, 0.02, dark, quality, { y: 0.58 + slat * 0.07, z: halfLength - 0.012 }));
  for (const side of [-1, 1] as const) {
    const wiper = box(0.02, 0.5, 0.02, dark, quality, { x: side * 0.52, y: 1.62, z: halfLength - 0.01 });
    wiper.rotation.z = side * 0.42; body.add(wiper);
  }

  // ---- 车尾 ----
  body.add(box(width, 2.54, 0.09, white, quality, { y: 1.59, z: -wallEnd + 0.045 }));
  body.add(box(width, 0.78, 0.03, blue, quality, { y: 0.71, z: -wallEnd - 0.002 }));
  body.add(box(2.1, 1.0, 0.03, dark, quality, { y: 2.12, z: -wallEnd - 0.003 }));
  body.add(box(1.94, 0.84, 0.04, glass, quality, { y: 2.12, z: -wallEnd - 0.012, metalness: 0.45, roughness: 0.16 }));
  const rearDisplay = textPlane('M288', 1.3, 0.24, '#ffbe45', '#0e0e0e', 62);
  rearDisplay.mesh.rotation.y = Math.PI; rearDisplay.mesh.position.set(0, 2.72, -halfLength + 0.001); body.add(rearDisplay.mesh);
  const rearPlate = textPlane('粤B · M288', 1.05, 0.22, '#17202a', '#f2d36b', 56);
  rearPlate.mesh.rotation.y = Math.PI; rearPlate.mesh.position.set(0, 0.62, -halfLength + 0.001); body.add(rearPlate.mesh);
  for (const side of [-1, 1] as const) {
    body.add(box(0.34, 0.46, 0.04, dark, quality, { x: side * 0.92, y: 0.86, z: -wallEnd - 0.02 }));
    body.add(box(0.26, 0.3, 0.02, red, quality, { x: side * 0.92, y: 0.9, z: -halfLength + 0.012, emissive: 0x3a0a07 }));
    body.add(box(0.2, 0.08, 0.02, amber, quality, { x: side * 0.92, y: 0.68, z: -halfLength + 0.012, emissive: 0x2a1a04 }));
  }
  for (let slat = 0; slat < 4; slat++) body.add(box(1.5, 0.04, 0.02, dark, quality, { y: 1.16 + slat * 0.1, z: -halfLength + 0.012 }));
  body.add(box(width, 0.38, 0.05, blue, quality, { y: 0.48, z: -halfLength + 0.025 }));
  body.add(box(2.3, 0.1, 0.04, dark, quality, { y: 0.3, z: -halfLength + 0.025 }));

  // ---- 车顶：电池包 + 空调 + 检修口，最高点对齐公告 3150 mm ----
  body.add(box(2.4, 0.08, 10.2, 0xe6edf0, quality, { y: 2.9 }));
  body.add(box(1.9, 0.16, 3.0, silver, quality, { y: 3.01, z: -1.5, metalness: 0.35, roughness: 0.45 }));
  body.add(box(1.5, 0.21, 2.2, 0xdde5e8, quality, { y: 3.035, z: 2.1, metalness: 0.25, roughness: 0.5 }));
  body.add(box(0.7, 0.04, 0.7, 0xcfd8db, quality, { y: 3.0, z: 4.3 }));
  if (detailed) {
    body.add(box(1.2, 0.03, 0.14, dark, quality, { y: 3.135, z: 1.1 }));
    body.add(box(1.2, 0.03, 0.14, dark, quality, { y: 3.135, z: 3.1 }));
  }

  // ---- 后视镜（两侧） ----
  for (const side of [-1, 1] as const) {
    body.add(box(0.45, 0.05, 0.05, dark, quality, { x: side * 1.42, y: 2.56, z: 4.5 }));
    body.add(box(0.05, 0.18, 0.05, dark, quality, { x: side * 1.58, y: 2.47, z: 4.5 }));
    body.add(box(0.12, 0.42, 0.26, dark, quality, { x: side * 1.62, y: 2.42, z: 4.5 }));
    body.add(box(0.24, 0.32, 0.02, 0x9fc4d8, quality, { x: side * 1.62, y: 2.42, z: 4.37 }));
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
  // 轮拱装饰圈，正好停在白腰带下沿。
  if (detailed) {
    const archMaterial = material(0x0d1216, quality, { roughness: 0.8 });
    for (const side of [-1, 1] as const) for (const axle of [frontAxleZ, rearAxleZ]) {
      const arch = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.045, 6, 16, Math.PI), archMaterial);
      arch.position.set(side * (wallHalf + 0.004), wheelRadius, axle); arch.rotation.y = Math.PI / 2; body.add(arch);
    }
  }

  // ---- 车门：真开洞 + 双内摆门叶，门楣带门灯 ----
  const makeDoor = (name: string, center: number, opening: number) => {
    const group = new THREE.Group(); group.name = name; group.position.z = center;
    const leafWidth = opening / 2 - 0.005;
    const makeLeaf = (pivotZ: number, toward: 1 | -1) => {
      const hinge = new THREE.Group(); hinge.position.set(wallHalf - 0.012, 0, pivotZ);
      const panel = new THREE.Group(); panel.position.z = toward * leafWidth / 2;
      panel.add(box(0.05, 0.54, leafWidth - 0.02, blue, quality, { y: 0.72 }));
      panel.add(box(0.05, 0.1, leafWidth, white, quality, { y: 1.03 }));
      panel.add(box(0.035, 1.38, leafWidth - 0.05, glass, quality, { y: 1.77, metalness: 0.4, roughness: 0.2 }));
      panel.add(box(0.05, 2.06, 0.045, dark, quality, { y: 1.48, z: -(leafWidth / 2 - 0.022) }));
      panel.add(box(0.05, 2.06, 0.045, dark, quality, { y: 1.48, z: leafWidth / 2 - 0.022 }));
      panel.add(box(0.05, 0.06, leafWidth, dark, quality, { y: 2.48 }));
      panel.add(box(0.05, 0.05, leafWidth, dark, quality, { y: 0.47 }));
      hinge.add(panel);
      return hinge;
    };
    const frontLeaf = makeLeaf(opening / 2 - 0.005, -1);
    const rearLeaf = makeLeaf(-opening / 2 + 0.005, 1);
    group.add(frontLeaf, rearLeaf);
    // 门框、门楣、门槛与内饰暗腔。
    body.add(box(0.05, 2.1, 0.06, white, quality, { x: wallHalf + 0.003, y: 1.47, z: center - opening / 2 + 0.03 }));
    body.add(box(0.05, 2.1, 0.06, white, quality, { x: wallHalf + 0.003, y: 1.47, z: center + opening / 2 - 0.03 }));
    body.add(box(0.06, 0.34, opening, white, quality, { x: wallHalf - 0.03, y: 2.69, z: center }));
    body.add(box(0.02, 0.05, opening, dark, quality, { x: wallHalf + 0.006, y: 2.53, z: center }));
    body.add(box(0.06, 0.1, opening, blue, quality, { x: wallHalf - 0.03, y: 0.37, z: center }));
    body.add(box(0.05, 2.08, opening - 0.04, cabin, quality, { x: 1.16, y: 1.47, z: center }));
    body.add(box(0.3, 0.05, opening - 0.08, 0x8e999e, quality, { x: wallHalf + 0.09, y: 0.39, z: center }));
    body.add(box(0.06, 0.06, 0.2, amber, quality, { x: wallHalf + 0.008, y: 2.56, z: center, emissive: 0x3a2408 }));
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

  root.userData.spec = { length, width, height, wheelbase: K8_SPECS.wheelbaseM, wheelRadius };
  return { root, body, doors: { front: frontDoor, middle: middleDoor }, wheels, setDoors };
}
