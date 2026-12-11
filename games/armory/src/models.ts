import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import type { SectionCut } from './section.js';

/**
 * GLB loading, per-instance building and disposal.
 *
 * Assets are resolved through this instance's `host.assetUrl` closure and cached by the
 * resulting immutable URL; there is no module-level asset base. A cached source model is
 * never mutated: every mount clones it, merges the static parts per material and owns the
 * merged geometry and cloned materials, so switching guns cannot leak GPU memory.
 */

export interface GunModel {
  url: string;
  scene: THREE.Object3D;
  /** Root node, matched by exact name. */
  root: THREE.Object3D;
  /** Root extras (Blender coordinates, see rigs). */
  extras: Record<string, unknown>;
  triangles: number;
  parts: number;
  materials: string[];
  box: THREE.Box3;
  size: THREE.Vector3;
}

export interface GunInstance {
  root: THREE.Object3D;
  extras: Record<string, unknown>;
  node(name: string): THREE.Object3D;
  /**
   * Bounding boxes and origins of named source nodes, measured before merging (static
   * meshes are merged away, so they can no longer be queried afterwards).
   */
  boxes: Record<string, THREE.Box3>;
  /** Gun-space bounding box of every named source node, measured before merging. */
  sourceBoxes: Record<string, THREE.Box3>;
  origins: Record<string, THREE.Vector3>;
  /** World rotation of the probed source nodes, measured before merging. */
  quaternions: Record<string, THREE.Quaternion>;
  /**
   * Bounding box of every kept node's merged geometry in that node's own frame, so a
   * label can ride with a moving part.
   */
  localBoxes: Record<string, THREE.Box3>;
  measure: { lengthM: number; heightM: number; widthM: number; triangles: number; parts: number; materials: string[] };
  /** Rearmost x of the whole model: the butt plate, used to place the sight eye behind it. */
  buttX: number;
  /** Draw calls after merging (one mesh per material per rig node). */
  mergedMeshes: number;
  /** Meshes that could not be merged and stayed as they were. */
  unmergedMeshes: number;
  dispose(): void;
}

export class ModelStore {
  private readonly cache = new Map<string, Promise<GunModel>>();

  constructor(private readonly assetUrl: (relativePath: string) => string) {}

  load(path: string, rootName: string, signal?: AbortSignal): Promise<GunModel> {
    const url = this.assetUrl(path);
    const cached = this.cache.get(url);
    if (cached) return cached;
    const pending = fetchGun(url, rootName, signal).catch(error => {
      this.cache.delete(url);
      throw error;
    });
    this.cache.set(url, pending);
    return pending;
  }

  /** Release the cached source models' GPU resources; every mounted instance is gone by then. */
  dispose(): void {
    const pending = [...this.cache.values()];
    this.cache.clear();
    for (const item of pending) void item.then(disposeModel).catch(() => undefined);
  }
}

function disposeModel(model: GunModel): void {
  model.scene.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    mesh.geometry.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) material.forEach(item => item.dispose());
    else material.dispose();
  });
}

async function fetchGun(url: string, rootName: string, signal?: AbortSignal): Promise<GunModel> {
  const response = await fetch(url, { signal, credentials: 'same-origin' });
  if (!response.ok) throw new Error(`模型请求失败（HTTP ${response.status}）`);
  const buffer = await response.arrayBuffer();
  const gltf = await new GLTFLoader().parseAsync(buffer, '');
  const root = gltf.scene.getObjectByName(rootName);
  if (!root) throw new Error(`模型缺少根节点 ${rootName}`);
  root.updateWorldMatrix(true, true);
  let triangles = 0;
  let parts = 0;
  const materials = new Set<string>();
  const box = new THREE.Box3();
  root.traverse(object => {
    const mesh = object as THREE.Mesh;
    if (!mesh.isMesh) return;
    parts++;
    const geometry = mesh.geometry as THREE.BufferGeometry;
    const position = geometry.getAttribute('position');
    triangles += (geometry.index ? geometry.index.count : position.count) / 3;
    const material = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
    if (material?.name) materials.add(material.name);
    box.union(new THREE.Box3().setFromObject(mesh));
  });
  return {
    url,
    scene: gltf.scene,
    root,
    extras: { ...(root.userData ?? {}) } as Record<string, unknown>,
    triangles,
    parts,
    materials: [...materials].sort(),
    box,
    size: box.getSize(new THREE.Vector3()),
  };
}

/**
 * Clone a cached model and merge every static mesh per material.
 *
 * `keep` names the nodes that must survive as nodes (rig pivots and hidden animation
 * parts). Each keep node keeps its own transform and gets one merged mesh per material
 * from its own descendants; the root gets the rest.
 */
export function buildGunInstance(
  model: GunModel,
  keep: readonly string[],
  hidden: readonly string[],
  probes: readonly string[] = [],
  section?: SectionCut,
): GunInstance {
  const boxes: Record<string, THREE.Box3> = {};
  const origins: Record<string, THREE.Vector3> = {};
  const quaternions: Record<string, THREE.Quaternion> = {};
  model.root.updateWorldMatrix(true, true);
  for (const name of probes) {
    const node = model.root.getObjectByName(name);
    if (!node) throw new Error(`模型缺少探测节点 ${name}`);
    boxes[name] = new THREE.Box3().setFromObject(node);
    origins[name] = node.getWorldPosition(new THREE.Vector3());
    quaternions[name] = node.getWorldQuaternion(new THREE.Quaternion());
  }
  // One pass over the source hierarchy: every named node's box is the union of the
  // world-space boxes of the meshes below it.
  const sourceBoxes: Record<string, THREE.Box3> = {};
  const measure = (node: THREE.Object3D): THREE.Box3 | null => {
    const mesh = node as THREE.Mesh;
    let box: THREE.Box3 | null = null;
    if (mesh.isMesh) {
      const geometry = mesh.geometry as THREE.BufferGeometry;
      if (!geometry.boundingBox) geometry.computeBoundingBox();
      if (geometry.boundingBox) box = geometry.boundingBox.clone().applyMatrix4(mesh.matrixWorld);
    }
    for (const child of node.children) {
      const childBox = measure(child);
      if (!childBox) continue;
      box = box ? box.union(childBox) : childBox;
    }
    if (node.name && box) sourceBoxes[node.name] = box;
    return box;
  };
  measure(model.root);

  const root = model.root.clone(true);
  const keepNodes = new Map<string, THREE.Object3D>();
  for (const name of keep) {
    const node = root.getObjectByName(name);
    if (!node) throw new Error(`模型缺少节点 ${name}`);
    keepNodes.set(name, node);
  }
  const stop = new Set<THREE.Object3D>(keepNodes.values());
  const hiddenNodes = new Set<THREE.Object3D>();
  for (const name of hidden) {
    const node = keepNodes.get(name);
    if (!node) throw new Error(`模型缺少隐藏节点 ${name}`);
    node.visible = false;
    hiddenNodes.add(node);
  }

  const ownedGeometries: THREE.BufferGeometry[] = [];
  const ownedMaterials: THREE.Material[] = [];
  const materialMap = new Map<THREE.Material, THREE.Material>();
  const materialFor = (source: THREE.Material): THREE.Material => {
    const existing = materialMap.get(source);
    if (existing) return existing;
    const material = source.clone();
    section?.apply(material);
    materialMap.set(source, material);
    ownedMaterials.push(material);
    return material;
  };

  root.updateWorldMatrix(true, true);
  let mergedMeshes = 0;
  let unmergedMeshes = 0;

  const localBoxes: Record<string, THREE.Box3> = {};

  const mergeInto = (owner: THREE.Object3D, meshes: THREE.Mesh[]) => {
    if (!meshes.length) return;
    const inverse = new THREE.Matrix4().copy(owner.matrixWorld).invert();
    const groups = new Map<THREE.Material, THREE.BufferGeometry[]>();
    const prepared: { mesh: THREE.Mesh; geometry: THREE.BufferGeometry; material: THREE.Material }[] = [];
    for (const mesh of meshes) {
      const geometry = (mesh.geometry as THREE.BufferGeometry).clone();
      // The baked finishes live in the UV atlas, so `uv` has to survive the merge.
      for (const name of Object.keys(geometry.attributes)) {
        if (name !== 'position' && name !== 'normal' && name !== 'uv') geometry.deleteAttribute(name);
      }
      if (!geometry.getAttribute('normal')) geometry.computeVertexNormals();
      if (!geometry.index) {
        const count = geometry.getAttribute('position').count;
        const index = new Uint32Array(count);
        for (let i = 0; i < count; i++) index[i] = i;
        geometry.setIndex(new THREE.BufferAttribute(index, 1));
      }
      geometry.clearGroups();
      geometry.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inverse, mesh.matrixWorld));
      const source = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material;
      const material = materialFor(source);
      const list = groups.get(material) ?? [];
      list.push(geometry);
      groups.set(material, list);
      prepared.push({ mesh, geometry, material });
    }
    const created: { mesh: THREE.Mesh; geometry: THREE.BufferGeometry }[] = [];
    let ok = true;
    for (const [material, list] of groups) {
      const merged = list.length === 1 ? list[0] : mergeGeometries(list, false);
      if (!merged) { ok = false; break; }
      if (list.length > 1) for (const geometry of list) geometry.dispose();
      const mesh = new THREE.Mesh(merged, material);
      mesh.name = `${owner.name}__${material.name}`;
      created.push({ mesh, geometry: merged });
      merged.computeBoundingBox();
      const box = localBoxes[owner.name] ?? new THREE.Box3();
      if (merged.boundingBox) box.union(merged.boundingBox);
      localBoxes[owner.name] = box;
    }
    if (!ok) {
      // Never leave a half-merged gun: keep the original meshes with cloned materials.
      for (const { geometry } of prepared) geometry.dispose();
      for (const { mesh, material } of prepared) mesh.material = material;
      unmergedMeshes += prepared.length;
      return;
    }
    for (const { mesh } of prepared) mesh.removeFromParent();
    for (const { mesh, geometry } of created) {
      owner.add(mesh);
      ownedGeometries.push(geometry);
      mergedMeshes++;
    }
  };

  mergeInto(root, collectDescendants(root, stop));
  for (const node of keepNodes.values()) {
    if (hiddenNodes.has(node)) continue;
    mergeInto(node, collectDescendants(node, stop));
  }
  // Hidden animation parts keep their own meshes, so they need their own material clones:
  // the cached source model must never be modified, and the section cut has to reach them.
  for (const node of hiddenNodes) {
    node.traverse(object => {
      const mesh = object as THREE.Mesh;
      if (!mesh.isMesh) return;
      const source = (Array.isArray(mesh.material) ? mesh.material[0] : mesh.material) as THREE.Material;
      mesh.material = materialFor(source);
      const geometry = mesh.geometry as THREE.BufferGeometry;
      geometry.computeBoundingBox();
      const box = localBoxes[node.name] ?? new THREE.Box3();
      if (geometry.boundingBox) box.union(geometry.boundingBox);
      localBoxes[node.name] = box;
    });
  }

  return {
    root,
    extras: model.extras,
    boxes,
    sourceBoxes,
    origins,
    quaternions,
    localBoxes,
    node(name: string) {
      const node = root.getObjectByName(name);
      if (!node) throw new Error(`模型缺少节点 ${name}`);
      return node;
    },
    measure: {
      lengthM: model.size.x,
      heightM: model.size.y,
      widthM: model.size.z,
      triangles: model.triangles,
      parts: model.parts,
      materials: model.materials,
    },
    buttX: model.box.min.x,
    mergedMeshes,
    unmergedMeshes,
    dispose() {
      for (const geometry of ownedGeometries) geometry.dispose();
      for (const material of ownedMaterials) material.dispose();
      ownedGeometries.length = 0;
      ownedMaterials.length = 0;
      root.removeFromParent();
    },
  };
}

/** Meshes below `owner`, never crossing a kept node and never the owner itself. */
function collectDescendants(owner: THREE.Object3D, stop: Set<THREE.Object3D>): THREE.Mesh[] {
  const out: THREE.Mesh[] = [];
  const walk = (node: THREE.Object3D) => {
    for (const child of node.children) {
      if (stop.has(child)) continue;
      if ((child as THREE.Mesh).isMesh) out.push(child as THREE.Mesh);
      walk(child);
    }
  };
  walk(owner);
  return out;
}

