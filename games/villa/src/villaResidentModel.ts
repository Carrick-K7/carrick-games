import * as THREE from 'three';
import type { ResidentClip, ResidentSpec } from './villaResidentData.js';

/** Runtime half of the generated resident data: decode, skin, sample poses. The data
 *  module itself is only ever reached through a dynamic import, so a session that never
 *  enables residents never requests it. Nothing here touches the DOM or a GL context. */

export const RESIDENT_MESH_STRIDE = 18;
export const RESIDENT_POSITION_SCALE = 8000;
export const RESIDENT_NORMAL_SCALE = 127;
export const RESIDENT_ROTATION_SCALE = 32767;
/** Gates on generated data, not authoring targets. */
export const RESIDENT_TRIANGLE_BUDGET = 14_000;
export const RESIDENT_VERTEX_BUDGET = 9_000;
export const RESIDENT_BONE_BUDGET = 32;
export const RESIDENT_PALETTE_BUDGET = 48;
export const RESIDENT_CLIPS = ['idle', 'walk', 'turn', 'sit', 'stand', 'tea', 'read', 'wave'] as const;
export type ResidentClipName = typeof RESIDENT_CLIPS[number];
/** Every rig carries both props; a clip that does not list one hides it. */
const PROP_BONES = ['cupR', 'bookL'] as const;

const BASE64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const BASE64_VALUES = (() => {
  const table = new Int16Array(128).fill(-1);
  for (let i = 0; i < BASE64.length; i++) table[BASE64.charCodeAt(i)] = i;
  return table;
})();

/** Whitespace and padding tolerant; no `atob`, so Node and the browser decode identically. */
export function decodeResidentBase64(text: string): Uint8Array {
  const out = new Uint8Array(Math.ceil(text.length * 3 / 4));
  let acc = 0, bits = 0, length = 0;
  for (let i = 0; i < text.length; i++) {
    const code = text.charCodeAt(i);
    if (code === 61) break;
    if (code === 10 || code === 13 || code === 32 || code === 9) continue;
    const value = code < 128 ? BASE64_VALUES[code]! : -1;
    if (value < 0) throw new Error(`Resident data: invalid base64 byte at ${i}`);
    acc = ((acc << 6) | value) & 0xfff; bits += 6;
    if (bits >= 8) { bits -= 8; out[length++] = (acc >> bits) & 0xff; }
  }
  return out.subarray(0, length);
}

export interface ResidentMeshData {
  vertexCount: number; indexCount: number; triangles: number;
  positions: Float32Array; normals: Float32Array; colors: Float32Array;
  skinIndices: Uint16Array; skinWeights: Float32Array; indices: Uint16Array;
}

/** Structural gate before anything is built: a malformed spec must fail loudly and
 *  leave the feature switched off, never render a half-skinned body. */
export function assertResidentSpec(spec: ResidentSpec): void {
  const fail = (reason: string): never => { throw new Error(`Resident ${spec.id}: ${reason}`); };
  if (spec.bones.length < 1 || spec.bones.length > RESIDENT_BONE_BUDGET) fail(`${spec.bones.length} bones`);
  let roots = 0;
  spec.bones.forEach((bone, i) => {
    if (bone.parent === -1) roots++;
    else if (bone.parent < 0 || bone.parent >= spec.bones.length || bone.parent === i) fail(`bone ${bone.name} has parent ${bone.parent}`);
    if (![...bone.position, ...bone.quaternion].every(Number.isFinite)) fail(`bone ${bone.name} is not finite`);
  });
  if (roots !== 1) fail(`${roots} root bones`);
  if (spec.palette.length < 1 || spec.palette.length > RESIDENT_PALETTE_BUDGET) fail(`${spec.palette.length} palette colours`);
  if (!spec.palette.every(hex => /^#[0-9a-f]{6}$/i.test(hex))) fail('palette entries must be #rrggbb');
  if (!Number.isInteger(spec.vertexCount) || spec.vertexCount < 1 || spec.vertexCount > RESIDENT_VERTEX_BUDGET) fail(`${spec.vertexCount} vertices`);
  if (!Number.isInteger(spec.indexCount) || spec.indexCount % 3 !== 0 || spec.indexCount / 3 > RESIDENT_TRIANGLE_BUDGET) fail(`${spec.indexCount} indices`);
  if (![spec.height, spec.seatHeight, spec.stride].every(v => Number.isFinite(v) && v > 0)) fail('height, seatHeight and stride must be positive');
  const hips = spec.bones.findIndex(bone => bone.name === 'hips');
  if (hips < 0) fail('no hips bone');
  for (const name of RESIDENT_CLIPS) {
    const clips = spec.clips.filter(clip => clip.name === name);
    if (clips.length !== 1) fail(`${clips.length} clips named ${name}`);
    const clip = clips[0]!;
    if (!(clip.fps > 0) || !Number.isInteger(clip.frames) || clip.frames < 1) fail(`clip ${name} has ${clip.frames} frames at ${clip.fps} fps`);
    if (!clip.positionBones.includes(hips)) fail(`clip ${name} never moves the hips`);
    if (clip.positionBones.some(bone => bone < 0 || bone >= spec.bones.length)) fail(`clip ${name} positions an unknown bone`);
  }
}

export function decodeResidentMesh(spec: ResidentSpec): ResidentMeshData {
  const bytes = decodeResidentBase64(spec.mesh);
  if (bytes.length !== spec.vertexCount * RESIDENT_MESH_STRIDE) {
    throw new Error(`Resident ${spec.id}: mesh is ${bytes.length} bytes, expected ${spec.vertexCount * RESIDENT_MESH_STRIDE}`);
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const palette = spec.palette.map(hex => new THREE.Color(hex));
  const n = spec.vertexCount, positions = new Float32Array(n * 3), normals = new Float32Array(n * 3), colors = new Float32Array(n * 3),
    skinIndices = new Uint16Array(n * 4), skinWeights = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const o = i * RESIDENT_MESH_STRIDE, v = i * 3;
    positions[v] = view.getInt16(o, true) / RESIDENT_POSITION_SCALE;
    positions[v + 1] = view.getInt16(o + 2, true) / RESIDENT_POSITION_SCALE;
    positions[v + 2] = view.getInt16(o + 4, true) / RESIDENT_POSITION_SCALE;
    const nx = view.getInt8(o + 6) / RESIDENT_NORMAL_SCALE, ny = view.getInt8(o + 7) / RESIDENT_NORMAL_SCALE, nz = view.getInt8(o + 8) / RESIDENT_NORMAL_SCALE;
    const length = Math.hypot(nx, ny, nz);
    if (!(length > 0.5 && length < 1.5)) throw new Error(`Resident ${spec.id}: vertex ${i} has a ${length.toFixed(3)} normal`);
    normals[v] = nx / length; normals[v + 1] = ny / length; normals[v + 2] = nz / length;
    const colour = palette[view.getUint8(o + 9)];
    if (!colour) throw new Error(`Resident ${spec.id}: vertex ${i} has palette index ${view.getUint8(o + 9)}`);
    colors[v] = colour.r; colors[v + 1] = colour.g; colors[v + 2] = colour.b;
    let sum = 0;
    for (let k = 0; k < 4; k++) {
      const joint = view.getUint8(o + 10 + k), weight = view.getUint8(o + 14 + k);
      if (joint >= spec.bones.length) throw new Error(`Resident ${spec.id}: vertex ${i} weights bone ${joint}`);
      skinIndices[i * 4 + k] = joint; skinWeights[i * 4 + k] = weight / 255; sum += weight;
    }
    if (sum !== 255) throw new Error(`Resident ${spec.id}: vertex ${i} weights sum to ${sum}`);
  }
  const indexBytes = decodeResidentBase64(spec.indices);
  if (indexBytes.length !== spec.indexCount * 2) throw new Error(`Resident ${spec.id}: indices are ${indexBytes.length} bytes, expected ${spec.indexCount * 2}`);
  const indexView = new DataView(indexBytes.buffer, indexBytes.byteOffset, indexBytes.byteLength);
  const indices = new Uint16Array(spec.indexCount);
  for (let i = 0; i < spec.indexCount; i++) {
    const index = indexView.getUint16(i * 2, true);
    if (index >= n) throw new Error(`Resident ${spec.id}: index ${i} points at vertex ${index}`);
    indices[i] = index;
  }
  return { vertexCount: n, indexCount: spec.indexCount, triangles: spec.indexCount / 3, positions, normals, colors, skinIndices, skinWeights, indices };
}

export interface ResidentClipData {
  name: string; fps: number; frames: number; loop: boolean; duration: number;
  props: readonly string[]; positionBones: readonly number[];
  /** frames × bones × 4 absolute local rotations. */
  rotations: Float32Array;
  /** frames × positionBones × 3 absolute local positions. */
  positions: Float32Array;
  /** bones × 3 rest local positions, used for every bone a clip never moves. */
  rest: Float32Array;
}

export function decodeResidentClip(spec: ResidentSpec, clip: ResidentClip): ResidentClipData {
  const bones = spec.bones.length, moving = clip.positionBones.length, stride = bones * 8 + moving * 6;
  const bytes = decodeResidentBase64(clip.bytes);
  if (bytes.length !== clip.frames * stride) throw new Error(`Resident ${spec.id}: clip ${clip.name} is ${bytes.length} bytes, expected ${clip.frames * stride}`);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const rotations = new Float32Array(clip.frames * bones * 4), positions = new Float32Array(clip.frames * moving * 3);
  for (let frame = 0; frame < clip.frames; frame++) {
    let o = frame * stride;
    for (let bone = 0; bone < bones; bone++, o += 8) {
      const k = (frame * bones + bone) * 4;
      const x = view.getInt16(o, true) / RESIDENT_ROTATION_SCALE, y = view.getInt16(o + 2, true) / RESIDENT_ROTATION_SCALE,
        z = view.getInt16(o + 4, true) / RESIDENT_ROTATION_SCALE, w = view.getInt16(o + 6, true) / RESIDENT_ROTATION_SCALE;
      const length = Math.hypot(x, y, z, w);
      if (!(length > 0.9 && length < 1.1)) throw new Error(`Resident ${spec.id}: clip ${clip.name} frame ${frame} bone ${bone} has a ${length.toFixed(3)} rotation`);
      rotations[k] = x / length; rotations[k + 1] = y / length; rotations[k + 2] = z / length; rotations[k + 3] = w / length;
    }
    for (let m = 0; m < moving; m++, o += 6) {
      const k = (frame * moving + m) * 3;
      positions[k] = view.getInt16(o, true) / RESIDENT_POSITION_SCALE;
      positions[k + 1] = view.getInt16(o + 2, true) / RESIDENT_POSITION_SCALE;
      positions[k + 2] = view.getInt16(o + 4, true) / RESIDENT_POSITION_SCALE;
    }
  }
  const rest = new Float32Array(bones * 3);
  spec.bones.forEach((bone, i) => rest.set(bone.position, i * 3));
  return { name: clip.name, fps: clip.fps, frames: clip.frames, loop: clip.loop, props: clip.props, positionBones: clip.positionBones, rotations, positions, rest,
    duration: clip.loop ? clip.frames / clip.fps : Math.max(0, (clip.frames - 1) / clip.fps) };
}

export interface ResidentPose { rotations: Float32Array; positions: Float32Array }

export function createResidentPose(spec: ResidentSpec): ResidentPose {
  const bones = spec.bones.length, rotations = new Float32Array(bones * 4), positions = new Float32Array(bones * 3);
  spec.bones.forEach((bone, i) => { rotations.set(bone.quaternion, i * 4); positions.set(bone.position, i * 3); });
  return { rotations, positions };
}

function mixRotation(out: Float32Array, k: number, ax: number, ay: number, az: number, aw: number, bx: number, by: number, bz: number, bw: number, t: number): void {
  if (ax * bx + ay * by + az * bz + aw * bw < 0) { bx = -bx; by = -by; bz = -bz; bw = -bw; }
  const x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t, w = aw + (bw - aw) * t;
  const length = Math.hypot(x, y, z, w) || 1;
  out[k] = x / length; out[k + 1] = y / length; out[k + 2] = z / length; out[k + 3] = w / length;
}

/** Looping clips wrap frame N-1 → 0; one-shot clips clamp on their last frame. */
export function sampleResidentClip(clip: ResidentClipData, time: number, out: ResidentPose): ResidentPose {
  const frames = clip.frames, bones = out.rotations.length / 4, moving = clip.positionBones.length;
  out.positions.set(clip.rest);
  if (frames < 1 || !(clip.duration > 0)) return out;
  const span = clip.duration, local = clip.loop ? ((time % span) + span) % span : Math.max(0, Math.min(span, time));
  const cursor = local * clip.fps, first = Math.min(frames - 1, Math.floor(cursor)), blend = cursor - first;
  const second = clip.loop ? (first + 1) % frames : Math.min(frames - 1, first + 1);
  for (let bone = 0; bone < bones; bone++) {
    const a = (first * bones + bone) * 4, b = (second * bones + bone) * 4, k = bone * 4;
    mixRotation(out.rotations, k, clip.rotations[a]!, clip.rotations[a + 1]!, clip.rotations[a + 2]!, clip.rotations[a + 3]!,
      clip.rotations[b]!, clip.rotations[b + 1]!, clip.rotations[b + 2]!, clip.rotations[b + 3]!, blend);
  }
  for (let m = 0; m < moving; m++) {
    const bone = clip.positionBones[m]!;
    if (bone >= bones) continue;
    const a = (first * moving + m) * 3, b = (second * moving + m) * 3, k = bone * 3;
    out.positions[k] = clip.positions[a]! + (clip.positions[b]! - clip.positions[a]!) * blend;
    out.positions[k + 1] = clip.positions[a + 1]! + (clip.positions[b + 1]! - clip.positions[a + 1]!) * blend;
    out.positions[k + 2] = clip.positions[a + 2]! + (clip.positions[b + 2]! - clip.positions[a + 2]!) * blend;
  }
  return out;
}

export function blendResidentPose(a: ResidentPose, b: ResidentPose, t: number, out: ResidentPose): ResidentPose {
  const bones = a.rotations.length / 4;
  for (let bone = 0; bone < bones; bone++) {
    const k = bone * 4, p = bone * 3;
    mixRotation(out.rotations, k, a.rotations[k]!, a.rotations[k + 1]!, a.rotations[k + 2]!, a.rotations[k + 3]!,
      b.rotations[k]!, b.rotations[k + 1]!, b.rotations[k + 2]!, b.rotations[k + 3]!, t);
    out.positions[p] = a.positions[p]! + (b.positions[p]! - a.positions[p]!) * t;
    out.positions[p + 1] = a.positions[p + 1]! + (b.positions[p + 1]! - a.positions[p + 1]!) * t;
    out.positions[p + 2] = a.positions[p + 2]! + (b.positions[p + 2]! - a.positions[p + 2]!) * t;
  }
  return out;
}

/** Bones the seat fit needs. The generated data always carries these exact names. */
export interface ResidentSeatBones {
  hips: number; thigh: readonly [number, number]; shin: readonly [number, number]; foot: readonly [number, number];
  upperArm: readonly [number, number]; hand: readonly [number, number];
}

export function residentSeatBones(spec: ResidentSpec): ResidentSeatBones {
  const at = (name: string) => { const index = spec.bones.findIndex(bone => bone.name === name); if (index < 0) throw new Error(`Resident ${spec.id}: no ${name} bone`); return index; };
  return { hips: at('hips'), thigh: [at('thighL'), at('thighR')], shin: [at('shinL'), at('shinR')], foot: [at('footL'), at('footR')],
    upperArm: [at('upperArmL'), at('upperArmR')], hand: [at('handL'), at('handR')] };
}

/** Thigh and shin lengths in metres; the schedule uses the thigh to keep knees past a cushion front. */
export function residentLegLengths(spec: ResidentSpec): { thigh: number; shin: number } {
  const seat = residentSeatBones(spec), length = (bone: number) => Math.hypot(...spec.bones[bone]!.position);
  return { thigh: length(seat.shin[0]), shin: length(seat.foot[0]) };
}

const _rootQ = new THREE.Quaternion(), _hipsQ = new THREE.Quaternion(), _inverse = new THREE.Quaternion(), _swing = new THREE.Quaternion(), _parentQ = new THREE.Quaternion();
const _chainQ = new THREE.Quaternion(), _chainV = new THREE.Vector3(), _local = new THREE.Vector3(), _oldDir = new THREE.Vector3(), _oldPoint = new THREE.Vector3();
const _hip = new THREE.Vector3(), _newKnee = new THREE.Vector3(), _newAnkle = new THREE.Vector3(), _axis = new THREE.Vector3(), _pole = new THREE.Vector3();
const _from = new THREE.Vector3(), _to = new THREE.Vector3(), _delta = new THREE.Vector3(), _want = new THREE.Vector3();
const SIDES = [0, 1].map(() => ({ thighQ: new THREE.Quaternion(), shinQ: new THREE.Quaternion(), footQ: new THREE.Quaternion(), armQ: new THREE.Quaternion(),
  hip: new THREE.Vector3(), knee: new THREE.Vector3(), ankle: new THREE.Vector3(), hand: new THREE.Vector3(), shoulder: new THREE.Vector3() }));

/** Model-space orientation: everything from the root bone down, excluding the rig's own world transform. */
function modelQuaternion(bone: THREE.Object3D, out: THREE.Quaternion): THREE.Quaternion {
  const chain: THREE.Object3D[] = [];
  for (let node: THREE.Object3D | null = bone; node; node = node.parent) { if (node instanceof THREE.SkinnedMesh) break; chain.unshift(node); }
  out.identity();
  for (const node of chain) out.multiply(node.quaternion);
  return out;
}

function modelOrigin(bone: THREE.Object3D, out: THREE.Vector3): THREE.Vector3 {
  const chain: THREE.Object3D[] = [];
  for (let node: THREE.Object3D | null = bone; node; node = node.parent) { if (node instanceof THREE.SkinnedMesh) break; chain.unshift(node); }
  out.set(0, 0, 0); _chainQ.identity();
  for (const node of chain) { out.add(_local.copy(node.position).applyQuaternion(_chainQ)); _chainQ.multiply(node.quaternion); }
  return out;
}

/** A seat lower than the authored one drops the pelvis by `fold` and re-folds both legs so the feet
 *  stay exactly where the authored pose put them. Only shortest swings are applied, so limb twists
 *  survive; a hand resting on a thigh rides up with it, while a raised cup is left alone. */
export function foldResidentLegs(bones: readonly THREE.Bone[], seat: ResidentSeatBones, fold: number): void {
  if (!(fold > 1e-3)) return;
  const hips = bones[seat.hips]!, rootQ = modelQuaternion(hips.parent!, _rootQ), hipsQ = _hipsQ.copy(rootQ).multiply(hips.quaternion);
  for (let side = 0; side < 2; side++) {
    const s = SIDES[side]!, thigh = bones[seat.thigh[side]]!, shin = bones[seat.shin[side]]!, foot = bones[seat.foot[side]]!;
    s.thighQ.copy(hipsQ).multiply(thigh.quaternion); s.shinQ.copy(s.thighQ).multiply(shin.quaternion); s.footQ.copy(s.shinQ).multiply(foot.quaternion);
    s.hip.copy(thigh.position).applyQuaternion(hipsQ).add(modelOrigin(hips, _chainV));
    s.knee.copy(shin.position).applyQuaternion(s.thighQ).add(s.hip);
    s.ankle.copy(foot.position).applyQuaternion(s.shinQ).add(s.knee);
    modelOrigin(bones[seat.hand[side]]!, s.hand); modelOrigin(bones[seat.upperArm[side]]!, s.shoulder);
  }
  hips.position.add(_delta.set(0, -fold, 0).applyQuaternion(_inverse.copy(rootQ).invert()));
  for (let side = 0; side < 2; side++) {
    const s = SIDES[side]!, thigh = bones[seat.thigh[side]]!, shin = bones[seat.shin[side]]!, foot = bones[seat.foot[side]]!;
    const upper = bones[seat.upperArm[side]]!, l1 = shin.position.length(), l2 = foot.position.length();
    _hip.copy(s.hip); _hip.y -= fold;
    _axis.copy(s.ankle).sub(_hip);
    const reach = Math.min(l1 + l2 - 1e-4, Math.max(Math.abs(l1 - l2) + 1e-4, _axis.length()));
    _axis.normalize();
    const along = (l1 * l1 - l2 * l2 + reach * reach) / (2 * reach), rise = Math.sqrt(Math.max(0, l1 * l1 - along * along));
    _pole.copy(s.knee).sub(s.hip); _pole.addScaledVector(_axis, -_pole.dot(_axis));
    if (_pole.lengthSq() < 1e-10) { _pole.set(0, 0, 1); _pole.addScaledVector(_axis, -_pole.dot(_axis)); }
    _pole.normalize();
    _newKnee.copy(_hip).addScaledVector(_axis, along).addScaledVector(_pole, rise);
    _newAnkle.copy(_hip).addScaledVector(_axis, reach);
    _from.copy(shin.position).normalize().applyQuaternion(s.thighQ); _to.copy(_newKnee).sub(_hip).normalize();
    s.thighQ.premultiply(_swing.setFromUnitVectors(_from, _to));
    thigh.quaternion.copy(_inverse.copy(hipsQ).invert()).multiply(s.thighQ);
    _from.copy(foot.position).normalize().applyQuaternion(s.shinQ); _to.copy(_newAnkle).sub(_newKnee).normalize();
    s.shinQ.premultiply(_swing.setFromUnitVectors(_from, _to));
    shin.quaternion.copy(_inverse.copy(s.thighQ).invert()).multiply(s.shinQ);
    foot.quaternion.copy(_inverse.copy(s.shinQ).invert()).multiply(s.footQ);
    // The thigh's own direction is still in _from/_to's source frame: measure the hand against it first.
    const oldLength = _oldDir.copy(s.knee).sub(s.hip).length(); _oldDir.normalize();
    const t = Math.max(0, Math.min(1, _to.copy(s.hand).sub(s.hip).dot(_oldDir) / oldLength));
    _oldPoint.copy(s.hip).addScaledVector(_oldDir, t * oldLength);
    const weight = 1 - THREE.MathUtils.smoothstep(_oldPoint.distanceTo(s.hand), 0.12, 0.24);
    if (weight < 1e-3) continue;
    _delta.copy(_hip).addScaledVector(_to.copy(_newKnee).sub(_hip).normalize(), t * oldLength).sub(_oldPoint);
    _want.copy(s.hand).addScaledVector(_delta, weight);
    _from.copy(s.hand).sub(s.shoulder).normalize(); _to.copy(_want).sub(s.shoulder).normalize();
    if (_from.lengthSq() < 0.5 || _to.lengthSq() < 0.5) continue;
    upper.quaternion.copy(_inverse.copy(modelQuaternion(upper.parent!, _parentQ)).invert()).multiply(modelQuaternion(upper, s.armQ).premultiply(_swing.setFromUnitVectors(_from, _to)));
  }
}

export interface VillaResidentRig {
  readonly id: string;
  readonly root: THREE.Group;
  readonly mesh: THREE.SkinnedMesh;
  /** The body's only material, typed so the scene can hand it to the surveyed sun without a cast. */
  readonly material: THREE.MeshStandardMaterial;
  readonly shadow: THREE.Mesh;
  readonly bones: readonly THREE.Bone[];
  readonly clips: ReadonlyMap<string, ResidentClipData>;
  /** The root bone's rest rotation: a turning clip is overridden with it because the state owns the yaw. */
  readonly rootRest: Float32Array;
  /** Bones that keep breathing, swaying and blinking on top of a held seated pose. */
  readonly subtle: readonly number[];
  newPose(): ResidentPose;
  /** Model-space hip height of a pose, and the standing/seated heights the seat weight is derived from. */
  hipsY(pose: ResidentPose): number;
  readonly standHipsY: number; readonly sitHipsY: number;
  seatWeight(hipsY: number): number;
  /** One skinned draw plus its soft contact disc; props not named here (or always visible) collapse. */
  apply(pose: ResidentPose, props: readonly string[], fold?: number): void;
  setDrawn(drawn: boolean, contactShadow: boolean): void;
  /** Contact disc height in rig space, so a lifted sitter still grounds its shadow on the floor. */
  setContactHeight(y: number): void;
  dispose(): void;
}

function contactDisc(): THREE.BufferGeometry {
  const segments = 20, bands = [[.23, .95], [.49, .64], [.73, .26], [.91, .055], [1, 0]] as const;
  const position = [0, 0, 0], color = [1, 1, 1, 1], index: number[] = [];
  bands.forEach(([radius, alpha], band) => {
    for (let i = 0; i < segments; i++) {
      const a = i * Math.PI * 2 / segments, p = 1 + band * segments + i, q = 1 + band * segments + (i + 1) % segments;
      position.push(radius * Math.cos(a), radius * Math.sin(a), 0); color.push(1, 1, 1, alpha);
      if (!band) index.push(0, p, q); else index.push(p - segments, p, q, p - segments, q, q - segments);
    }
  });
  const geometry = new THREE.BufferGeometry();
  geometry.setIndex(index);
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(position, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(color, 4));
  return geometry;
}

/** Bind while the rig is still at the origin: the bind matrix and the bone inverses then
 *  describe the generated rest pose exactly, whatever transform the caller applies later. */
export function createVillaResidentRig(spec: ResidentSpec): VillaResidentRig {
  assertResidentSpec(spec);
  const data = decodeResidentMesh(spec);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(data.positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(data.normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(data.colors, 3));
  geometry.setAttribute('skinIndex', new THREE.BufferAttribute(data.skinIndices, 4));
  geometry.setAttribute('skinWeight', new THREE.BufferAttribute(data.skinWeights, 4));
  geometry.setIndex(new THREE.BufferAttribute(data.indices, 1));
  const material = new THREE.MeshStandardMaterial({ name: `villa-resident/${spec.id}`, vertexColors: true, roughness: .86, metalness: 0 });
  const bones = spec.bones.map(bone => {
    const node = new THREE.Bone();
    node.name = `resident-${spec.id}-${bone.name}`;
    node.position.set(bone.position[0], bone.position[1], bone.position[2]);
    node.quaternion.set(bone.quaternion[0], bone.quaternion[1], bone.quaternion[2], bone.quaternion[3]);
    return node;
  });
  const rootBoneIndex = spec.bones.findIndex(bone => bone.parent === -1), rootBone = bones[rootBoneIndex]!;
  spec.bones.forEach((bone, i) => { if (bone.parent >= 0) bones[bone.parent]!.add(bones[i]!); });
  const root = new THREE.Group();
  root.name = `villa-resident-${spec.id}`;
  const mesh = new THREE.SkinnedMesh(geometry, material);
  mesh.name = `villa-resident-${spec.id}/body`;
  // A moving body receives the existing shade but never becomes a frozen caster in the baked sun map.
  mesh.castShadow = false; mesh.receiveShadow = true;
  root.add(mesh);
  mesh.add(rootBone);
  const skeleton = new THREE.Skeleton(bones);
  mesh.bind(skeleton);
  geometry.computeBoundingBox();
  mesh.boundingBox = geometry.boundingBox!.clone().expandByScalar(.3);
  mesh.boundingSphere = mesh.boundingBox.getBoundingSphere(new THREE.Sphere());
  geometry.addEventListener('dispose', () => skeleton.dispose());
  const shadowMaterial = new THREE.MeshBasicMaterial({ color: 0x25372b, transparent: true, opacity: .26, vertexColors: true, depthWrite: false });
  const shadow = new THREE.Mesh(contactDisc(), shadowMaterial);
  shadow.name = `villa-resident-${spec.id}/contact-shadow`;
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.014;
  shadow.scale.set(.31, .37, 1);
  root.add(shadow);
  const clips = new Map(spec.clips.map(clip => [clip.name, decodeResidentClip(spec, clip)]));
  const always = new Set(spec.alwaysProps);
  const propBones = new Map<string, number>();
  spec.bones.forEach((bone, i) => { if ((PROP_BONES as readonly string[]).includes(bone.name) || always.has(bone.name) || spec.clips.some(clip => clip.props.includes(bone.name))) propBones.set(bone.name, i); });
  const seatBones = residentSeatBones(spec), rootRest = new Float32Array(spec.bones[rootBoneIndex]!.quaternion);
  const rootQ = new THREE.Quaternion(rootRest[0]!, rootRest[1]!, rootRest[2]!, rootRest[3]!), hipsIndex = seatBones.hips * 3;
  const hipsY = (pose: ResidentPose) => _chainV.set(pose.positions[hipsIndex]!, pose.positions[hipsIndex + 1]!, pose.positions[hipsIndex + 2]!).applyQuaternion(rootQ).y;
  const probe = createResidentPose(spec), sit = clips.get('sit')!;
  const standHipsY = hipsY(sampleResidentClip(clips.get('idle')!, 0, probe)), sitHipsY = hipsY(sampleResidentClip(sit, sit.duration, probe)), span = standHipsY - sitHipsY;
  const subtle = ['spine', 'chest', 'neck', 'head', 'earL', 'earR', 'lidL', 'lidR', 'upperArmL', 'upperArmR'].map(name => spec.bones.findIndex(bone => bone.name === name)).filter(index => index >= 0);
  return {
    id: spec.id, root, mesh, material, shadow, bones, clips, rootRest, subtle, standHipsY, sitHipsY,
    newPose: () => createResidentPose(spec),
    hipsY,
    seatWeight: y => span > 1e-6 ? Math.max(0, Math.min(1, (standHipsY - y) / span)) : 0,
    apply(pose, props, fold = 0) {
      for (let i = 0; i < bones.length; i++) {
        const bone = bones[i]!, k = i * 4, p = i * 3;
        bone.quaternion.set(pose.rotations[k]!, pose.rotations[k + 1]!, pose.rotations[k + 2]!, pose.rotations[k + 3]!);
        bone.position.set(pose.positions[p]!, pose.positions[p + 1]!, pose.positions[p + 2]!);
      }
      for (const [name, i] of propBones) bones[i]!.scale.setScalar(always.has(name) || props.includes(name) ? 1 : 0);
      if (fold > 1e-3) foldResidentLegs(bones, seatBones, fold);
    },
    setDrawn(drawn, contactShadow) { mesh.visible = drawn; shadow.visible = drawn && contactShadow; },
    setContactHeight(y) { shadow.position.y = y; },
    dispose() {
      root.removeFromParent();
      geometry.dispose(); material.dispose(); skeleton.dispose();
      shadow.geometry.dispose(); shadowMaterial.dispose();
    },
  };
}
