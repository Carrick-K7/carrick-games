import * as THREE from 'three';

/**
 * The AKM ships its 30-round magazine stack as two merged meshes (`AK_Rounds_Case` and
 * `AK_Rounds_Bullet`), hidden because the exterior view never shows them. A section view
 * does, so the stack is taken apart here.
 *
 * Two things the exported bytes do not give directly:
 *
 *  - A cartridge is not one index island. The exporter duplicates vertices at every sharp
 *    edge and every UV seam of the baked atlas, so a round arrives as dozens of islands.
 *    Welding by position restores exactly one component per cartridge.
 *  - The source build script rotates each cartridge onto the magazine curve's tangent
 *    (`q = rotation_difference(+X, t)`), so the shipped stack has every round pointing up
 *    the magazine and overlapping the next one by about 90 %. The script's own docstring
 *    says the rounds are stacked along the curve with the nose towards the receiver, and
 *    the hidden stack is never rendered in the model project, so the defect was invisible.
 *    The game keeps every shipped cartridge and its place on the curve, and only turns it
 *    to lie across the magazine, which is what a double stack is.
 *
 * Nothing in the cached source model is touched: every geometry below is a copy.
 */

/** One cartridge inside a merged source mesh: its triangles and their centroid. */
interface Cartridge {
  triangles: number[];
  centre: THREE.Vector3;
}

/** One cartridge's place in the shipped stack: its head, its axis and its midpoint. */
interface RoundFrame {
  head: THREE.Vector3;
  axis: THREE.Vector3;
  centre: THREE.Vector3;
  halfLength: number;
}

/** Cartridges of a merged mesh, in the order the exporter wrote them. */
function cartridgesOf(geometry: THREE.BufferGeometry): Cartridge[] {
  const index = geometry.getIndex();
  const position = geometry.getAttribute('position');
  if (!index || !position) throw new Error('弹堆网格缺少索引或顶点数据');
  const weld = new Map<string, number>();
  const ids: number[] = [];
  for (let v = 0; v < position.count; v++) {
    const key = `${Math.round(position.getX(v) * 1e5)},${Math.round(position.getY(v) * 1e5)},${Math.round(position.getZ(v) * 1e5)}`;
    let id = weld.get(key);
    if (id === undefined) {
      id = weld.size;
      weld.set(key, id);
    }
    ids.push(id);
  }
  const parent = Array.from({ length: weld.size }, (_, i) => i);
  const find = (value: number): number => {
    let cursor = value;
    while (parent[cursor] !== cursor) {
      parent[cursor] = parent[parent[cursor]];
      cursor = parent[cursor];
    }
    return cursor;
  };
  const triangles = index.count / 3;
  for (let t = 0; t < triangles; t++) {
    const a = find(ids[index.getX(t * 3)]);
    parent[find(ids[index.getX(t * 3 + 1)])] = a;
    parent[find(ids[index.getX(t * 3 + 2)])] = a;
  }
  // Bucket only after every union: a cartridge's first triangle can be reached before the
  // triangle that joins the rest of it.
  const groups = new Map<number, Cartridge>();
  const point = new THREE.Vector3();
  for (let t = 0; t < triangles; t++) {
    const root = find(ids[index.getX(t * 3)]);
    let group = groups.get(root);
    if (!group) {
      group = { triangles: [], centre: new THREE.Vector3() };
      groups.set(root, group);
    }
    group.triangles.push(t);
    for (let k = 0; k < 3; k++) {
      group.centre.add(point.fromBufferAttribute(position, index.getX(t * 3 + k)));
    }
  }
  const cartridges = [...groups.values()];
  for (const cartridge of cartridges) cartridge.centre.multiplyScalar(1 / (cartridge.triangles.length * 3));
  return cartridges;
}

/** Smallest and largest projection of some triangles' vertices onto `axis`. */
function extent(geometry: THREE.BufferGeometry, triangles: readonly number[], axis: THREE.Vector3): [number, number] {
  const index = geometry.getIndex()!;
  const position = geometry.getAttribute('position');
  const point = new THREE.Vector3();
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const t of triangles) {
    for (let k = 0; k < 3; k++) {
      const along = point.fromBufferAttribute(position, index.getX(t * 3 + k)).dot(axis);
      if (along < min) min = along;
      if (along > max) max = along;
    }
  }
  return [min, max];
}

/**
 * A non-indexed copy of some cartridges, transformed. `prefixes` receives the vertex count
 * after every cartridge in order, so a draw range can show the first `n` of them.
 */
function transformCartridges(
  geometry: THREE.BufferGeometry,
  cartridges: readonly Cartridge[],
  matrixOf: (index: number) => THREE.Matrix4,
  prefixes: number[] | null,
): THREE.BufferGeometry {
  const index = geometry.getIndex();
  const position = geometry.getAttribute('position');
  const normal = geometry.getAttribute('normal');
  const uv = geometry.getAttribute('uv');
  if (!index || !position || !normal) throw new Error('弹堆网格缺少索引、顶点或法线数据');
  const vertices = cartridges.reduce((sum, cartridge) => sum + cartridge.triangles.length * 3, 0);
  const positions = new Float32Array(vertices * 3);
  const normals = new Float32Array(vertices * 3);
  // The baked brass and copper live in the UV atlas, so the atlas coordinates ride along.
  const uvs = uv ? new Float32Array(vertices * 2) : null;
  const point = new THREE.Vector3();
  const direction = new THREE.Vector3();
  const rotation = new THREE.Matrix3();
  let cursor = 0;
  let uvCursor = 0;
  cartridges.forEach((cartridge, cartridgeIndex) => {
    const matrix = matrixOf(cartridgeIndex);
    rotation.getNormalMatrix(matrix);
    for (const t of cartridge.triangles) {
      for (let k = 0; k < 3; k++) {
        const vertex = index.getX(t * 3 + k);
        point.fromBufferAttribute(position, vertex).applyMatrix4(matrix);
        direction.fromBufferAttribute(normal, vertex).applyMatrix3(rotation).normalize();
        positions[cursor] = point.x;
        positions[cursor + 1] = point.y;
        positions[cursor + 2] = point.z;
        normals[cursor] = direction.x;
        normals[cursor + 1] = direction.y;
        normals[cursor + 2] = direction.z;
        if (uvs && uv) {
          uvs[uvCursor] = uv.getX(vertex);
          uvs[uvCursor + 1] = uv.getY(vertex);
          uvCursor += 2;
        }
        cursor += 3;
      }
    }
    if (prefixes) prefixes.push(cursor);
  });
  const result = new THREE.BufferGeometry();
  result.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  result.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  if (uvs) result.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  return result;
}

export interface RoundStack {
  /** The magazine stack below the top round; the draw range shows the rounds still in it. */
  stack: THREE.Mesh[];
  /** The top round as its own node: axis along +X, centred on its own origin. */
  top: THREE.Mesh[];
  /** Where the top round rests inside the magazine, and how it is turned there. */
  topRest: { position: THREE.Vector3; quaternion: THREE.Quaternion };
  /** Gun-space centre of the top round's slot. */
  topCentre: THREE.Vector3;
  /** Half the cartridge length, so the chamber position can be derived from a case head. */
  halfLength: number;
  /** How many rounds the shipped stack holds. */
  count: number;
  /** Show `rounds` rounds in the magazine, the top one excluded. */
  setStackRounds(rounds: number): void;
  dispose(): void;
}

const X_AXIS = new THREE.Vector3(1, 0, 0);

/**
 * Split the shipped stack into a draw-range-controlled magazine stack and one movable top
 * round. `caseMesh` and `bulletMesh` are the two hidden source nodes.
 */
export function buildRoundStack(caseMesh: THREE.Mesh, bulletMesh: THREE.Mesh): RoundStack {
  const caseGeometry = caseMesh.geometry;
  const bulletGeometry = bulletMesh.geometry;
  const cases = cartridgesOf(caseGeometry);
  const bullets = cartridgesOf(bulletGeometry);
  if (cases.length !== bullets.length || cases.length < 2) {
    throw new Error('弹堆网格的弹壳与弹头数量不一致');
  }
  // Both meshes are written round by round, so the n-th case belongs to the n-th bullet.
  // Every cartridge is the same shape, so a wrong pairing shows as a varying distance.
  const spans = cases.map((part, i) => part.centre.distanceTo(bullets[i].centre));
  if (spans.some(span => Math.abs(span - spans[0]) > 1e-4)) {
    throw new Error('弹堆网格的弹壳与弹头无法按顺序配对');
  }
  // The bullet sits in the case mouth, so the two centroids give the cartridge axis; the
  // head is the far end of the case and the midpoint uses the cartridge's own length.
  const frames: RoundFrame[] = cases.map((part, i) => {
    const axis = bullets[i].centre.clone().sub(part.centre).normalize();
    const [caseMin, caseMax] = extent(caseGeometry, part.triangles, axis);
    const [bulletMin, bulletMax] = extent(bulletGeometry, bullets[i].triangles, axis);
    const low = Math.min(caseMin, bulletMin);
    const halfLength = (Math.max(caseMax, bulletMax) - low) / 2;
    const head = part.centre.clone().addScaledVector(axis, low - part.centre.dot(axis));
    return { head, axis, centre: head.clone().addScaledVector(axis, halfLength), halfLength };
  });
  const count = cases.length;

  // Canonical frame of a cartridge: axis along +X, centred on its own midpoint.
  const canonical = (frame: RoundFrame): THREE.Matrix4 => {
    const rotation = new THREE.Quaternion().setFromUnitVectors(frame.axis, X_AXIS);
    const matrix = new THREE.Matrix4().makeRotationFromQuaternion(rotation);
    matrix.setPosition(frame.centre.clone().applyQuaternion(rotation).multiplyScalar(-1));
    return matrix;
  };
  // The turn that lays a cartridge across the magazine instead of along it: the shipped
  // axis rotated a quarter turn about the magazine's width axis.
  const across = (frame: RoundFrame): THREE.Quaternion => {
    const direction = new THREE.Vector3(frame.axis.y, -frame.axis.x, 0);
    if (direction.lengthSq() < 1e-12) throw new Error('弹堆网格的弹壳轴向无法旋转');
    return new THREE.Quaternion().setFromUnitVectors(X_AXIS, direction.normalize());
  };
  const placed = (frame: RoundFrame): THREE.Matrix4 => new THREE.Matrix4()
    .makeRotationFromQuaternion(across(frame))
    .setPosition(frame.centre);

  const owned: THREE.BufferGeometry[] = [];
  const casePrefixes: number[] = [];
  const bulletPrefixes: number[] = [];
  const stackCases = cases.slice(1);
  const stackBullets = bullets.slice(1);
  const stackCase = new THREE.Mesh(
    owned[owned.push(transformCartridges(caseGeometry, stackCases, index => placed(frames[index + 1]).multiply(canonical(frames[index + 1])), casePrefixes)) - 1],
    caseMesh.material,
  );
  const stackBullet = new THREE.Mesh(
    owned[owned.push(transformCartridges(bulletGeometry, stackBullets, index => placed(frames[index + 1]).multiply(canonical(frames[index + 1])), bulletPrefixes)) - 1],
    bulletMesh.material,
  );
  const topCase = new THREE.Mesh(
    owned[owned.push(transformCartridges(caseGeometry, [cases[0]], () => canonical(frames[0]), null)) - 1],
    caseMesh.material,
  );
  const topBullet = new THREE.Mesh(
    owned[owned.push(transformCartridges(bulletGeometry, [bullets[0]], () => canonical(frames[0]), null)) - 1],
    bulletMesh.material,
  );
  stackCase.name = 'AK_RoundStack_Case';
  stackBullet.name = 'AK_RoundStack_Bullet';
  topCase.name = 'AK_RoundTop_Case';
  topBullet.name = 'AK_RoundTop_Bullet';

  const setStackRounds = (rounds: number) => {
    const shown = Math.max(0, Math.min(stackCases.length, Math.round(rounds)));
    stackCase.geometry.setDrawRange(0, casePrefixes[Math.max(0, shown - 1)] ?? 0);
    stackBullet.geometry.setDrawRange(0, bulletPrefixes[Math.max(0, shown - 1)] ?? 0);
    stackCase.visible = shown > 0;
    stackBullet.visible = shown > 0;
  };
  setStackRounds(0);

  return {
    stack: [stackCase, stackBullet],
    top: [topCase, topBullet],
    topRest: { position: frames[0].centre.clone(), quaternion: across(frames[0]) },
    topCentre: frames[0].centre.clone(),
    halfLength: frames[0].halfLength,
    count,
    setStackRounds,
    dispose() {
      for (const geometry of owned) geometry.dispose();
    },
  };
}
