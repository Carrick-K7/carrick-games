import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { K8BusModel, K8ModelAudit } from './bus-model';

/**
 * 0.7.0 K8 GLB shell (Blender v9, 25,974 triangles).
 *
 * The GLB is authored in Blender with +Y forward and +Z up. The exporter maps that to
 * glTF -Z forward, +Y up; the game's bus front is +Z, so the shell is rotated 180° about Y.
 * The doors are authored on Blender +X (the vehicle's right-hand side), which becomes the
 * game's -X (kerb side) after that rotation — the side the stop platform is on.
 *
 * `door_leaves` is one merged mesh per material (paint / dark / glass). It is split here
 * into the four physical leaves (front + middle, two leaves each), re-parented onto hinges
 * at the door edges and animated with the same 72° inward swing as the procedural model.
 */

export interface ShellDoorAudit {
  openingWidthM: number;
  openingHeightM: number;
  thresholdM: number;
  swingDeg: number;
}

/**
 * 0.8.2: the procedural Three.js bus is the default skin at every quality tier again.
 * `?shell=glb` (also `on` / `1`) is the only way to mount the GLB shell, and it is still
 * limited to high/ultra by BusScene. Every absent/unknown value means procedural, so the
 * 0.7.4 default-on behaviour is gone.
 */
export type ShellMode = 'glb' | 'off';

export function shellModeFromQuery(params: URLSearchParams | null | undefined): ShellMode {
  const value = params?.get('shell')?.trim().toLowerCase();
  if (value === 'glb' || value === 'on' || value === '1') return 'glb';
  return 'off';
}

export function shellRequestedFromQuery(params: URLSearchParams | null | undefined): boolean {
  return shellModeFromQuery(params) === 'glb';
}

export interface ShellAudit {
  lengthM: number;
  widthM: number;
  heightM: number;
  /** Lowest point of the shell body node above the ground (the GLB has no wheels). */
  groundClearanceM: number;
  /** Bounding width of body + glass + dark parts (mirrors included), reported separately. */
  widthWithMirrorsM: number;
  bodyNodes: string[];
}

export interface ShellRig {
  root: THREE.Group;
  body: THREE.Object3D;
  glass: THREE.Object3D;
  dark: THREE.Object3D;
  doors: { front: THREE.Group; middle: THREE.Group };
  setDoors(front: number, middle: number): void;
  audit: ShellAudit;
}

const DOOR_SWING_DEG = 72;
const SHELL_WIDTH_TOLERANCE_M = 0.02;

/** Blender-side door layout (metres, +Y forward) mirrored into glTF -Z space. */
const DOOR_LAYOUT = {
  front: { fromZ: -2.15, toZ: -1.05, centerZ: -1.60, widthM: 1.10 },
  middle: { fromZ: 0.05, toZ: 1.45, centerZ: 0.75, widthM: 1.40 },
} as const;
const DOOR_THRESHOLD_M = 0.34;
const DOOR_HEIGHT_M = 2.0;

type LeafGeometry = { material: THREE.Material; positions: number[]; normals: number[]; uvs: number[]; index: number[] };

function splitDoorLeaves(node: THREE.Object3D | undefined): Map<'front-a' | 'front-b' | 'middle-a' | 'middle-b', LeafGeometry[]> {
  const leaves = new Map<'front-a' | 'front-b' | 'middle-a' | 'middle-b', LeafGeometry[]>();
  if (!node) return leaves;
  const bins: Array<['front-a' | 'front-b' | 'middle-a' | 'middle-b', (z: number) => boolean]> = [
    ['front-a', z => z <= DOOR_LAYOUT.front.centerZ],
    ['front-b', z => z > DOOR_LAYOUT.front.centerZ],
    ['middle-a', z => z <= DOOR_LAYOUT.middle.centerZ],
    ['middle-b', z => z > DOOR_LAYOUT.middle.centerZ],
  ];
  const insideDoor = (z: number) =>
    (z >= DOOR_LAYOUT.front.fromZ && z <= DOOR_LAYOUT.front.toZ) ||
    (z >= DOOR_LAYOUT.middle.fromZ && z <= DOOR_LAYOUT.middle.toZ);
  node.updateMatrixWorld(true);
  node.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geometry = mesh.geometry as THREE.BufferGeometry;
    const position = geometry.getAttribute('position');
    if (!position) return;
    const normal = geometry.getAttribute('normal');
    const uv = geometry.getAttribute('uv');
    const index = geometry.getIndex();
    const material = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material;
    const triangleCount = (index ? index.count : position.count) / 3;
    const targets = new Map<'front-a' | 'front-b' | 'middle-a' | 'middle-b', LeafGeometry>();
    for (const [name] of bins) targets.set(name, { material, positions: [], normals: [], uvs: [], index: [] });
    const vertex = new THREE.Vector3();
    for (let triangle = 0; triangle < triangleCount; triangle++) {
      const ids = [0, 1, 2].map(offset => (index ? index.getX(triangle * 3 + offset) : triangle * 3 + offset));
      let centreZ = 0;
      for (const id of ids) { vertex.fromBufferAttribute(position, id); centreZ += vertex.z / 3; }
      if (!insideDoor(centreZ)) continue;
      const bin = bins.find(([, test]) => test(centreZ))?.[0];
      if (!bin) continue;
      const target = targets.get(bin)!;
      const base = target.positions.length / 3;
      for (const id of ids) {
        target.positions.push(position.getX(id), position.getY(id), position.getZ(id));
        if (normal) target.normals.push(normal.getX(id), normal.getY(id), normal.getZ(id));
        if (uv) target.uvs.push(uv.getX(id), uv.getY(id));
      }
      target.index.push(base, base + 1, base + 2);
    }
    for (const [name, target] of targets) {
      if (target.index.length === 0) continue;
      const list = leaves.get(name);
      if (list) list.push(target); else leaves.set(name, [target]);
    }
  });
  return leaves;
}

function leafMesh(leaf: LeafGeometry, hingeZ: number, hingeX: number): THREE.Mesh {
  const geometry = new THREE.BufferGeometry();
  const positions = new Float32Array(leaf.positions.length);
  for (let index = 0; index < leaf.positions.length; index += 3) {
    positions[index] = leaf.positions[index] - hingeX;
    positions[index + 1] = leaf.positions[index + 1];
    positions[index + 2] = leaf.positions[index + 2] - hingeZ;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  if (leaf.normals.length) geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(leaf.normals), 3));
  if (leaf.uvs.length) geometry.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(leaf.uvs), 2));
  geometry.setIndex(leaf.index);
  return new THREE.Mesh(geometry, leaf.material);
}

function buildDoor(
  leaves: Map<'front-a' | 'front-b' | 'middle-a' | 'middle-b', LeafGeometry[]>,
  layout: { fromZ: number; toZ: number; centerZ: number; widthM: number },
  prefix: 'front' | 'middle',
  name: string,
): { group: THREE.Group; set(progress: number): void } {
  const group = new THREE.Group(); group.name = name;
  const outerX = 1.25;
  const hingeFront = new THREE.Group(); hingeFront.position.set(outerX, 0, layout.fromZ); hingeFront.name = `${name} front hinge`;
  const hingeRear = new THREE.Group(); hingeRear.position.set(outerX, 0, layout.toZ); hingeRear.name = `${name} rear hinge`;
  for (const leaf of leaves.get(`${prefix}-a`) ?? []) hingeFront.add(leafMesh(leaf, layout.fromZ, outerX));
  for (const leaf of leaves.get(`${prefix}-b`) ?? []) hingeRear.add(leafMesh(leaf, layout.toZ, outerX));
  group.add(hingeFront, hingeRear);
  group.userData.leaves = [hingeFront, hingeRear];
  group.userData.openingWidthM = layout.widthM;
  group.userData.openingHeightM = DOOR_HEIGHT_M;
  group.userData.thresholdM = DOOR_THRESHOLD_M;
  group.userData.swingDeg = DOOR_SWING_DEG;
  const swing = DOOR_SWING_DEG * Math.PI / 180;
  return {
    group,
    set(progress: number) {
      const angle = Math.max(0, Math.min(1, progress)) * swing;
      // The leaf on the front edge swings with -angle; the rear-edge leaf with +angle.
      // Both move toward -X (into the cabin) after the root's 180° rotation.
      hingeFront.rotation.y = -angle;
      hingeRear.rotation.y = angle;
    },
  };
}

function boxOf(objects: THREE.Object3D[]): { lengthM: number; widthM: number; heightM: number; minX: number; maxX: number } {
  const box = new THREE.Box3();
  for (const object of objects) box.expandByObject(object);
  const size = box.getSize(new THREE.Vector3());
  return { lengthM: size.z, widthM: size.x, heightM: size.y, minX: box.min.x, maxX: box.max.x };
}

/** Load, orient, re-hinge and measure the K8 GLB shell. */
export async function loadShellGlb(url: string): Promise<ShellRig> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const sceneRoot = gltf.scene;
  const body = sceneRoot.getObjectByName('body_shell');
  const glass = sceneRoot.getObjectByName('glass');
  const dark = sceneRoot.getObjectByName('dark_parts');
  const doorNode = sceneRoot.getObjectByName('door_leaves');
  if (!body || !glass || !dark || !doorNode) throw new Error('K8 shell GLB is missing body_shell / glass / dark_parts / door_leaves');

  sceneRoot.updateMatrixWorld(true);
  const bodyBox = new THREE.Box3().setFromObject(body);
  const bodySize = bodyBox.getSize(new THREE.Vector3());
  const allBox = boxOf([body, glass, dark]);
  const lengthM = bodySize.z;
  const widthM = bodySize.x;
  // The shell mesh starts at the skirt (y≈0.30); the published height is measured from the ground.
  const heightM = bodyBox.max.y;
  const warnings: string[] = [];
  if (Math.abs(lengthM - 10.49) > SHELL_WIDTH_TOLERANCE_M) warnings.push(`length ${lengthM.toFixed(3)}`);
  if (Math.abs(widthM - 2.5) > SHELL_WIDTH_TOLERANCE_M) warnings.push(`width ${widthM.toFixed(3)}`);
  if (Math.abs(heightM - 3.2) > SHELL_WIDTH_TOLERANCE_M) warnings.push(`height ${heightM.toFixed(3)}`);
  if (warnings.length) throw new Error(`K8 shell GLB body out of tolerance: ${warnings.join(', ')}`);

  const leaves = splitDoorLeaves(doorNode);
  const front = buildDoor(leaves, DOOR_LAYOUT.front, 'front', 'front door (shell)');
  const middle = buildDoor(leaves, DOOR_LAYOUT.middle, 'middle', 'middle door (shell)');
  doorNode.visible = false;

  const root = new THREE.Group();
  root.name = 'K8 GLB shell';
  root.rotation.y = Math.PI;
  root.add(sceneRoot);
  root.add(front.group, middle.group);
  const rig: ShellRig = {
    root, body, glass, dark,
    doors: { front: front.group, middle: middle.group },
    setDoors(frontProgress: number, middleProgress: number) { front.set(frontProgress); middle.set(middleProgress); },
    audit: {
      lengthM, widthM, heightM,
      groundClearanceM: bodyBox.min.y,
      widthWithMirrorsM: allBox.widthM,
      bodyNodes: ['body_shell', 'glass', 'dark_parts', 'door_leaves'],
    },
  };
  rig.setDoors(0, 0);
  return rig;
}

/** Replace the procedural skin with the GLB shell, keeping every moving part. */
export function applyShellToModel(model: K8BusModel, rig: ShellRig): void {
  // The merged static body meshes are the procedural paint/glass/dark skin. Interior parts
  // are merged separately (tagged `interior`), decals keep their textures and the lamp
  // instance mesh stays live, so those are all kept.
  model.body.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    if (mesh.userData.merged === true) { mesh.visible = false; return; }
    if (mesh.userData.decal === true || mesh.userData.lamp === true) return;
    const material = mesh.material as THREE.Material | undefined;
    if (material && (material as THREE.Material & { transparent?: boolean }).transparent) mesh.visible = false;
  });
  for (const door of Object.values(model.doors)) door.visible = false;
  if (rig.root.parent) rig.root.removeFromParent();
  model.root.add(rig.root);
  model.shell = rig;
  model.doors = { front: rig.doors.front, middle: rig.doors.middle };
  model.setDoors = rig.setDoors;
}

/** Model audit for the shell path: dimensions come from the body node, never the scene. */
export function shellModelAudit(model: K8BusModel, base: K8ModelAudit): K8ModelAudit {
  const rig = model.shell!;
  return {
    ...base,
    dimensions: {
      lengthM: rig.audit.lengthM, widthM: rig.audit.widthM, heightM: rig.audit.heightM,
      groundClearanceM: Number(rig.audit.groundClearanceM.toFixed(4)),
    },
    ratios: {
      lengthToWidth: Number((rig.audit.lengthM / rig.audit.widthM).toFixed(4)),
      heightToLength: Number((rig.audit.heightM / rig.audit.lengthM).toFixed(4)),
    },
    measurement: {
      method: 'GLB body_shell bounding box (mirrors reported separately)',
      excluded: ['mirrors (widthWithMirrorsM)'],
      unit: 'm',
    },
    shell: {
      bodyNodes: [...rig.audit.bodyNodes],
      widthWithMirrorsM: Number(rig.audit.widthWithMirrorsM.toFixed(3)),
    },
  };
}
