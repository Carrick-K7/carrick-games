import * as THREE from 'three';
import type { QualityLevel } from './quality';

export interface K8BusModel {
  root: THREE.Group;
  body: THREE.Group;
  doors: { front: THREE.Group; middle: THREE.Group };
  wheels: THREE.Group[];
  setDoors(front: number, middle: number): void;
}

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
function textPlane(text: string, width: number, height: number, foreground = '#effbff', background = '#0b3f7c') {
  const canvas = document.createElement('canvas'); canvas.width = 512; canvas.height = 128;
  const context = canvas.getContext('2d')!;
  context.fillStyle = background; context.fillRect(0, 0, canvas.width, canvas.height);
  context.fillStyle = foreground; context.font = '700 76px sans-serif'; context.textAlign = 'center'; context.textBaseline = 'middle';
  context.fillText(text, canvas.width / 2, canvas.height / 2 + 4);
  const texture = new THREE.CanvasTexture(canvas); texture.colorSpace = THREE.SRGBColorSpace;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, transparent: true }));
  return { mesh, texture };
}

// CK6100LGEV2 / K8, public dimensions: 10.49 m x 2.50 m x 3.15 m,
// wheelbase 5.00 m, front overhang 2.33 m, rear overhang 3.16 m.
export function buildK8Bus(quality: QualityLevel): K8BusModel {
  const root = new THREE.Group(); root.name = 'BYD K8 CK6100LGEV2';
  const body = new THREE.Group(); root.add(body);
  const blue = 0x0b4f91, white = 0xf3f7fa, accent = 0x2b8ed0, dark = 0x101820, glass = 0x173b50, rubber = 0x12171a;
  const lower = box(2.5, 0.58, 10.44, white, quality, { y: 0.64 });
  body.add(lower);
  const blueBand = box(2.51, 0.42, 10.45, blue, quality, { y: 0.98 });
  body.add(blueBand);
  body.add(box(2.5, 1.72, 10.44, white, quality, { y: 1.98 }));
  const roof = box(2.38, 0.12, 10.2, 0xe4edf2, quality, { y: 2.9 });
  body.add(roof);
  // Battery / air-conditioning volumes on the roof, deliberately not hidden.
  body.add(box(1.85, 0.28, 3.1, 0xd4e2e8, quality, { y: 3.18, z: -0.8, metalness: 0.3, roughness: 0.4 }));
  body.add(box(1.35, 0.18, 1.7, 0xc4d6df, quality, { y: 3.06, z: 2.1 }));

  // Glazing; the door holes are left open in the side strips.
  body.add(box(2.53, 0.78, 3.1, glass, quality, { y: 2.34, z: 2.9, metalness: 0.35, roughness: 0.2 }));
  body.add(box(2.53, 0.78, 3.8, glass, quality, { y: 2.34, z: -1.7, metalness: 0.35, roughness: 0.2 }));
  body.add(box(2.53, 0.9, 1.0, glass, quality, { y: 2.35, z: -4.2, metalness: 0.35, roughness: 0.2 }));
  const windshield = box(2.15, 1.25, 0.06, glass, quality, { y: 2.25, z: 5.21, metalness: 0.35, roughness: 0.18 });
  body.add(windshield);
  const rearGlass = box(1.95, 0.65, 0.06, glass, quality, { y: 2.35, z: -5.25, metalness: 0.35, roughness: 0.18 });
  body.add(rearGlass);
  body.add(box(2.5, 0.35, 0.08, blue, quality, { y: 0.85, z: 5.24 }));
  body.add(box(2.5, 0.35, 0.08, blue, quality, { y: 0.85, z: -5.24 }));
  body.add(box(2.24, 0.24, 0.15, dark, quality, { y: 0.55, z: 5.27 }));
  body.add(box(2.24, 0.24, 0.15, dark, quality, { y: 0.55, z: -5.27 }));
  const rearDisplay = textPlane('M288', 1.65, 0.38);
  rearDisplay.mesh.rotation.y = Math.PI; rearDisplay.mesh.position.set(0, 2.5, -5.35); body.add(rearDisplay.mesh);
  const rearPlate = textPlane('粤B · M288', 1.3, 0.25, '#15232b', '#f0d477');
  rearPlate.mesh.rotation.y = Math.PI; rearPlate.mesh.position.set(0, 0.82, -5.35); body.add(rearPlate.mesh);

  // Front light signature and destination board.
  for (const x of [-0.82, 0.82]) body.add(box(0.36, 0.16, 0.05, 0xf5f1d4, quality, { x, y: 0.97, z: 5.3, emissive: 0x4b431e }));
  for (const x of [-0.82, 0.82]) body.add(box(0.3, 0.13, 0.05, 0xe24b4b, quality, { x, y: 1.0, z: -5.3, emissive: 0x3c0c0c }));
  const destination = textPlane('M288', 2.1, 0.52);
  destination.mesh.position.set(0, 2.92, 5.27);
  body.add(destination.mesh);
  const sideRoute = textPlane('M288  坂田 - 文澜', 2.7, 0.34, '#07345f', '#f3f7fa');
  sideRoute.mesh.rotation.y = Math.PI / 2;
  sideRoute.mesh.position.set(1.262, 1.45, 3.35);
  body.add(sideRoute.mesh);

  // Doors on the right side: front at +3.55 m, middle at -0.55 m (independent groups).
  const frontDoor = new THREE.Group(); frontDoor.name = 'front door';
  const middleDoor = new THREE.Group(); middleDoor.name = 'middle door';
  const makeDoor = (group: THREE.Group, z: number) => {
    group.position.z = z;
    group.add(box(0.04, 1.86, 1.24, dark, quality, { x: 1.263, y: 1.72 }));
    const leafA = new THREE.Group();
    leafA.add(box(0.035, 1.7, 0.55, glass, quality, { x: 1.283, y: 1.86, z: -0.32, metalness: 0.2, roughness: 0.25 }));
    leafA.add(box(0.035, 1.7, 0.04, accent, quality, { x: 1.287, y: 1.86, z: -0.05 }));
    group.add(leafA);
    const leafB = new THREE.Group();
    leafB.add(box(0.035, 1.7, 0.55, glass, quality, { x: 1.283, y: 1.86, z: 0.32, metalness: 0.2, roughness: 0.25 }));
    leafB.add(box(0.035, 1.7, 0.04, accent, quality, { x: 1.287, y: 1.86, z: 0.05 }));
    group.add(leafB);
    group.userData.leaves = [leafA, leafB];
    body.add(group);
  };
  makeDoor(frontDoor, 3.55); makeDoor(middleDoor, -0.55);
  const setDoors = (front: number, middle: number) => {
    for (const [group, progress] of [[frontDoor, front], [middleDoor, middle]] as const) {
      const leaves = group.userData.leaves as THREE.Group[];
      leaves[0].position.z = -0.55 * progress;
      leaves[1].position.z = 0.55 * progress;
    }
  };

  // Mirrors, wipers, steps, and a low-entry sill.
  body.add(box(0.12, 0.1, 0.55, dark, quality, { x: 1.38, y: 2.15, z: 2.7 }));
  body.add(box(0.12, 0.1, 0.55, dark, quality, { x: -1.38, y: 2.15, z: 2.7 }));
  body.add(box(2.2, 0.12, 1.2, 0x9ca9ad, quality, { y: 0.42, z: 3.55 }));
  body.add(box(2.2, 0.12, 1.2, 0x9ca9ad, quality, { y: 0.42, z: -0.55 }));

  const wheels: THREE.Group[] = [];
  const tireMaterial = material(rubber, quality, { roughness: 0.9 });
  const hubMaterial = material(0xaeb9bd, quality, { metalness: 0.7, roughness: 0.3 });
  for (const z of [2.915, -2.085]) for (const x of [-1.02, 1.02]) {
    const wheel = new THREE.Group(); wheel.position.set(x, 0.51, z);
    const tire = new THREE.Mesh(new THREE.CylinderGeometry(0.51, 0.51, 0.28, 16), tireMaterial); tire.rotation.z = Math.PI / 2; wheel.add(tire);
    const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 0.29, 12), hubMaterial); hub.rotation.z = Math.PI / 2; wheel.add(hub);
    wheel.userData.radius = 0.51;
    wheels.push(wheel); body.add(wheel);
  }
  return { root, body, doors: { front: frontDoor, middle: middleDoor }, wheels, setDoors };
}
