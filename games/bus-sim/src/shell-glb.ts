import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { QualityLevel } from './quality';
import type { K8BusModel, K8ModelAudit } from './bus-model';

/**
 * 0.9.x Phase 2-7: the K8 GLB shell (Blender v10, 9,076 triangles) is the default skin at
 * high/ultra. `?shell=off` (also `0` / `procedural`) goes back to the procedural Three.js
 * bus; every other value, an absent one included, mounts the shell.
 *
 * The GLB is authored in Blender with +Y forward and +Z up. The exporter maps that to
 * glTF -Z forward, +Y up; the game's bus front is +Z, so the shell is rotated 180° about Y.
 * The doors are authored on Blender +X (the vehicle's right-hand side), which becomes the
 * game's -X (kerb side) after that rotation — the side the stop platform is on.
 *
 * The four GLB nodes are baked into three shared materials: one double-sided vertex-colour
 * paint mesh (body_shell + dark_parts), one transparent glass mesh (glass + mirror_glass)
 * and one RGBA vertex-colour mesh per door leaf. The shell path then costs the same draw
 * calls as the procedural bus: 1 paint + 1 glass + 4 leaves.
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

export type ShellMode = 'glb' | 'off';

export function shellModeFromQuery(params: URLSearchParams | null | undefined): ShellMode {
  const value = params?.get('shell')?.trim().toLowerCase();
  if (value === 'off' || value === '0' || value === 'procedural') return 'off';
  return 'glb';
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
  /** body_shell + dark_parts baked into one double-sided vertex-colour paint mesh. */
  paint: THREE.Mesh;
  /** glass + mirror_glass baked into one transparent vertex-colour mesh. */
  glass: THREE.Mesh;
  doors: { front: THREE.Group; middle: THREE.Group };
  setDoors(front: number, middle: number): void;
  audit: ShellAudit;
}

const DOOR_SWING_DEG = 72;
const SHELL_WIDTH_TOLERANCE_M = 0.02;
const SHELL_LENGTH_M = 10.49;
const SHELL_WIDTH_M = 2.5;
const SHELL_HEIGHT_M = 3.15;

/** Blender-side door layout (metres, +Y forward) mirrored into glTF -Z space. */
const DOOR_LAYOUT = {
  front: { fromZ: -4.70, toZ: -3.60, centerZ: -4.15, widthM: 1.10 },
  middle: { fromZ: 0.025, toZ: 1.375, centerZ: 0.70, widthM: 1.35 },
} as const;
const DOOR_THRESHOLD_M = 0.34;
const DOOR_HEIGHT_M = 2.0;
/** Outer face of the GLB door leaves (k8_shell.py LEAF_OUTER_X); the hinges sit on it. */
const LEAF_OUTER_X_M = 1.24;

type LeafName = 'front-a' | 'front-b' | 'middle-a' | 'middle-b';
type BakedTriangles = { positions: number[]; normals: number[]; colours: number[]; alphas: number[] };

function meshesOf(...nodes: THREE.Object3D[]): THREE.Mesh[] {
  const meshes: THREE.Mesh[] = [];
  for (const node of nodes) {
    node.traverse(object => { if ((object as THREE.Mesh).isMesh) meshes.push(object as THREE.Mesh); });
  }
  return meshes;
}

function materialOf(mesh: THREE.Mesh): THREE.MeshStandardMaterial {
  return (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.MeshStandardMaterial;
}

function geometryFrom(target: BakedTriangles, rgba: boolean): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(target.positions), 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(target.normals), 3));
  // Colours are stored RGB-only and the alpha lives in its own stream, so a 3-component
  // attribute can never be fed a 4-component stream: that mismatch reads every vertex one
  // component late and paints the whole shell in shifting rainbow gradients.
  const vertexCount = target.positions.length / 3;
  if (target.colours.length !== vertexCount * 3) throw new Error('K8 shell bake: colour stream does not match the vertex count');
  if (!rgba) {
    geometry.setAttribute('color', new THREE.BufferAttribute(new Float32Array(target.colours), 3));
    return geometry;
  }
  if (target.alphas.length !== vertexCount) throw new Error('K8 shell bake: alpha stream does not match the vertex count');
  const colours = new Float32Array(vertexCount * 4);
  for (let index = 0; index < vertexCount; index++) {
    colours[index * 4] = target.colours[index * 3];
    colours[index * 4 + 1] = target.colours[index * 3 + 1];
    colours[index * 4 + 2] = target.colours[index * 3 + 2];
    colours[index * 4 + 3] = target.alphas[index];
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colours, 4));
  return geometry;
}

/**
 * Bake every triangle of `meshes` into one non-indexed geometry in `toRoot` space, with each
 * source material's colour as vertex colour. `rgba` adds the alpha channel a door leaf needs
 * (glass material → `glassAlpha`, everything else → 1); the paint and glass meshes use
 * their own material's uniform opacity instead.
 */
function bakeMeshes(meshes: THREE.Mesh[], toRoot: THREE.Matrix4, rgba: boolean, glassAlpha: number): THREE.BufferGeometry {
  const target: BakedTriangles = { positions: [], normals: [], colours: [], alphas: [] };
  const matrix = new THREE.Matrix4();
  const vertex = new THREE.Vector3();
  const direction = new THREE.Vector3();
  for (const mesh of meshes) {
    const geometry = mesh.geometry as THREE.BufferGeometry;
    const position = geometry.getAttribute('position');
    if (!position) continue;
    const normal = geometry.getAttribute('normal');
    const index = geometry.getIndex();
    const material = materialOf(mesh);
    const colour = material.color ?? new THREE.Color(0xffffff);
    const alpha = rgba && /glass/i.test(material.name) ? glassAlpha : 1;
    matrix.multiplyMatrices(toRoot, mesh.matrixWorld);
    const triangleCount = (index ? index.count : position.count) / 3;
    for (let triangle = 0; triangle < triangleCount; triangle++) {
      for (let corner = 0; corner < 3; corner++) {
        const id = index ? index.getX(triangle * 3 + corner) : triangle * 3 + corner;
        vertex.fromBufferAttribute(position, id).applyMatrix4(matrix);
        target.positions.push(vertex.x, vertex.y, vertex.z);
        if (normal) {
          direction.fromBufferAttribute(normal, id).transformDirection(matrix);
          target.normals.push(direction.x, direction.y, direction.z);
        } else target.normals.push(0, 1, 0);
        target.colours.push(colour.r, colour.g, colour.b);
        target.alphas.push(alpha);
      }
    }
  }
  return geometryFrom(target, rgba);
}

/** Split `door_leaves` into the four physical leaves, each one RGBA vertex-colour geometry. */
function splitDoorLeaves(node: THREE.Object3D, toRoot: THREE.Matrix4, glassAlpha: number): Map<LeafName, THREE.BufferGeometry> {
  const targets = new Map<LeafName, BakedTriangles>();
  // The door is picked by its own z range first, then the leaf by that door's centre. Testing
  // the four leaves as one ordered list of predicates put every middle-door triangle into
  // `front-b` (its z is also greater than the front centre), so the middle door got no leaf of
  // its own and its panels swung with the front door's rear hinge — 0.11.0, caught by the
  // leaf/colour gate in `shell-glb.spec.ts`. The GLB carries 160 triangles, 40 per leaf.
  const leafOf = (z: number): LeafName | null => {
    for (const door of ['front', 'middle'] as const) {
      const layout = DOOR_LAYOUT[door];
      if (z < layout.fromZ || z > layout.toZ) continue;
      return z <= layout.centerZ ? `${door}-a` : `${door}-b`;
    }
    return null;
  };
  const matrix = new THREE.Matrix4();
  const centre = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  const direction = new THREE.Vector3();
  node.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh || !mesh.geometry) return;
    const geometry = mesh.geometry as THREE.BufferGeometry;
    const position = geometry.getAttribute('position');
    if (!position) return;
    const normal = geometry.getAttribute('normal');
    const index = geometry.getIndex();
    const material = materialOf(mesh);
    const colour = material.color ?? new THREE.Color(0xffffff);
    const alpha = /glass/i.test(material.name) ? glassAlpha : 1;
    matrix.multiplyMatrices(toRoot, mesh.matrixWorld);
    const triangleCount = (index ? index.count : position.count) / 3;
    for (let triangle = 0; triangle < triangleCount; triangle++) {
      const ids = [0, 1, 2].map(offset => (index ? index.getX(triangle * 3 + offset) : triangle * 3 + offset));
      centre.set(0, 0, 0);
      for (const id of ids) centre.add(vertex.fromBufferAttribute(position, id));
      centre.multiplyScalar(1 / 3).applyMatrix4(matrix);
      const name = leafOf(centre.z);
      if (!name) continue;
      let target = targets.get(name);
      if (!target) { target = { positions: [], normals: [], colours: [], alphas: [] }; targets.set(name, target); }
      for (const id of ids) {
        vertex.fromBufferAttribute(position, id).applyMatrix4(matrix);
        target.positions.push(vertex.x, vertex.y, vertex.z);
        if (normal) {
          direction.fromBufferAttribute(normal, id).transformDirection(matrix);
          target.normals.push(direction.x, direction.y, direction.z);
        } else target.normals.push(0, 1, 0);
        target.colours.push(colour.r, colour.g, colour.b);
        target.alphas.push(alpha);
      }
    }
  });
  const leaves = new Map<LeafName, THREE.BufferGeometry>();
  for (const [name, target] of targets) leaves.set(name, geometryFrom(target, true));
  return leaves;
}

/** Re-origin a leaf onto its hinge so the group rotation swings it about the door edge. */
function leafMesh(geometry: THREE.BufferGeometry, hingeZ: number, material: THREE.Material): THREE.Mesh {
  const position = geometry.getAttribute('position');
  for (let index = 0; index < position.count; index++) {
    position.setXYZ(index, position.getX(index) - LEAF_OUTER_X_M, position.getY(index), position.getZ(index) - hingeZ);
  }
  position.needsUpdate = true;
  geometry.computeBoundingSphere();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.name = 'door leaf panel (shell)';
  return mesh;
}

function buildDoor(
  leaves: Map<LeafName, THREE.BufferGeometry>,
  layout: { fromZ: number; toZ: number; centerZ: number; widthM: number },
  prefix: 'front' | 'middle',
  name: string,
  material: THREE.Material,
): { group: THREE.Group; set(progress: number): void } {
  const group = new THREE.Group(); group.name = name;
  const hingeFront = new THREE.Group(); hingeFront.position.set(LEAF_OUTER_X_M, 0, layout.fromZ); hingeFront.name = `${name} front hinge`;
  const hingeRear = new THREE.Group(); hingeRear.position.set(LEAF_OUTER_X_M, 0, layout.toZ); hingeRear.name = `${name} rear hinge`;
  const frontLeaf = leaves.get(`${prefix}-a`), rearLeaf = leaves.get(`${prefix}-b`);
  // A missing leaf used to leave half a door silently behind (0.11.0). Fail loudly instead, so
  // the loader's fallback keeps the complete procedural bus and records shellState().error.
  if (!frontLeaf || !rearLeaf) throw new Error(`K8 shell bake: the ${prefix} door is missing a leaf`);
  hingeFront.add(leafMesh(frontLeaf, layout.fromZ, material));
  hingeRear.add(leafMesh(rearLeaf, layout.toZ, material));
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
      // Both move toward -X in the shell's own frame, which the root's 180° rotation turns
      // into +X in the game — the cabin side of the kerb-side doors.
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

/** Load, orient, bake, re-hinge and measure the K8 GLB shell. */
export async function loadShellGlb(url: string, quality: QualityLevel = 'high'): Promise<ShellRig> {
  const gltf = await new GLTFLoader().loadAsync(url);
  const sceneRoot = gltf.scene;
  const body = sceneRoot.getObjectByName('body_shell');
  const glass = sceneRoot.getObjectByName('glass');
  const dark = sceneRoot.getObjectByName('dark_parts');
  const doorNode = sceneRoot.getObjectByName('door_leaves');
  if (!body || !glass || !dark || !doorNode) throw new Error('K8 shell GLB is missing body_shell / glass / dark_parts / door_leaves');

  sceneRoot.updateMatrixWorld(true);
  const toRoot = new THREE.Matrix4().copy(sceneRoot.matrixWorld).invert();
  const bodyBox = new THREE.Box3().setFromObject(body);
  const bodySize = bodyBox.getSize(new THREE.Vector3());
  const allBox = boxOf([body, glass, dark]);
  const lengthM = bodySize.z;
  const widthM = bodySize.x;
  // The shell mesh starts at the skirt (y = 0.24); the published height is measured from the ground.
  const heightM = bodyBox.max.y;
  const warnings: string[] = [];
  if (Math.abs(lengthM - SHELL_LENGTH_M) > SHELL_WIDTH_TOLERANCE_M) warnings.push(`length ${lengthM.toFixed(3)}`);
  if (Math.abs(widthM - SHELL_WIDTH_M) > SHELL_WIDTH_TOLERANCE_M) warnings.push(`width ${widthM.toFixed(3)}`);
  if (Math.abs(heightM - SHELL_HEIGHT_M) > SHELL_WIDTH_TOLERANCE_M) warnings.push(`height ${heightM.toFixed(3)}`);
  if (warnings.length) throw new Error(`K8 shell GLB body out of tolerance: ${warnings.join(', ')}`);

  // 0.9.x Phase 2-7: the shell materials and the glass opacity live in bus-model, which the game
  // loads anyway. A static value import here would make this loader — and the query helpers that
  // unit tests import on their own — pull the whole bus model, so it is loaded on demand.
  const { K8_GLASS_OPACITY, k8ShellMaterials } = await import('./bus-model');
  const materials = k8ShellMaterials(quality);
  const paint = new THREE.Mesh(bakeMeshes(meshesOf(body, dark), toRoot, false, K8_GLASS_OPACITY), materials.paint);
  paint.name = 'shell paint';
  const glassMesh = new THREE.Mesh(bakeMeshes(meshesOf(glass), toRoot, false, K8_GLASS_OPACITY), materials.glass);
  glassMesh.name = 'shell glass';
  const leaves = splitDoorLeaves(doorNode, toRoot, K8_GLASS_OPACITY);
  const front = buildDoor(leaves, DOOR_LAYOUT.front, 'front', 'front door (shell)', materials.leaf);
  const middle = buildDoor(leaves, DOOR_LAYOUT.middle, 'middle', 'middle door (shell)', materials.leaf);
  // The GLB's own meshes are never drawn: every triangle was baked above, so free them here.
  for (const mesh of meshesOf(sceneRoot)) {
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) material.dispose();
  }

  const root = new THREE.Group();
  root.name = 'K8 GLB shell';
  root.rotation.y = Math.PI;
  root.add(paint, glassMesh, front.group, middle.group);
  const rig: ShellRig = {
    root, paint, glass: glassMesh,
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

/** One baked mesh's colour stream, measured against its vertex count. */
export interface ShellColourMeshAudit {
  vertices: number;
  colourItems: number;
  itemSize: number;
  /** The colour attribute holds exactly one item per vertex. */
  aligned: boolean;
  distinct: number;
  /** Every component is inside 0..1. */
  inRange: boolean;
}

export interface ShellColourAudit {
  paint: ShellColourMeshAudit;
  glass: ShellColourMeshAudit;
  leaves: Array<ShellColourMeshAudit & { name: string; door: 'front' | 'middle' }>;
}

function colourAuditOf(mesh: THREE.Mesh): ShellColourMeshAudit {
  const position = mesh.geometry.getAttribute('position');
  const colour = mesh.geometry.getAttribute('color');
  const colourItems = colour?.count ?? 0;
  const distinct = new Set<string>();
  let inRange = true;
  if (colour) {
    for (let index = 0; index < colourItems; index++) {
      const r = colour.getX(index);
      const g = colour.getY(index);
      const b = colour.getZ(index);
      if (!(r >= 0 && r <= 1 && g >= 0 && g <= 1 && b >= 0 && b <= 1)) inRange = false;
      distinct.add(`${r.toFixed(4)},${g.toFixed(4)},${b.toFixed(4)}`);
    }
  }
  return {
    vertices: position.count,
    colourItems,
    itemSize: colour?.itemSize ?? 0,
    aligned: colourItems === position.count,
    distinct: distinct.size,
    inRange,
  };
}

/**
 * Structural check on the baked vertex colours. A colour stream fed to the wrong item size
 * reads one component late on every vertex, which paints the whole shell in shifting
 * gradients while draw calls, triangle counts and GLB request counts all stay green — the
 * 0.11.0 defect that only a screenshot exposed. This audit makes it measurable.
 */
export function shellColourAudit(rig: ShellRig): ShellColourAudit {
  const leaves: Array<ShellColourMeshAudit & { name: string; door: 'front' | 'middle' }> = [];
  // Each leaf is reported with the door group it hangs on, so a split that produces four
  // meshes but hangs two of them on the wrong door still fails the gate.
  for (const [door, group] of [['front', rig.doors.front], ['middle', rig.doors.middle]] as const) {
    group.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (mesh.isMesh && mesh.geometry) leaves.push({ name: mesh.name, door, ...colourAuditOf(mesh) });
    });
  }
  return { paint: colourAuditOf(rig.paint), glass: colourAuditOf(rig.glass), leaves };
}
