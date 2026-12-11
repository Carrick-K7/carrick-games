import * as THREE from 'three';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { VILLA_WEAPONS, type VillaWeaponSpec } from './villaWeaponData.js';
import type { VillaCollider } from './villaWorld.js';

/** The weapon display lives on the snooker-facing side of the z=3 wall, so the
 *  striker sees it over their shoulder. The wall itself is never rebuilt: the
 *  rack hangs on the existing plaster at z=2.89 and faces the table at -Z.
 */
export const VILLA_WEAPON_RACK = {
  centreX: 9.15,
  wallFaceZ: 2.89,
  width: 1.58,
  bottom: 0.70,
  top: 2.42,
  /** Cradle heights, top shelf first, in the historical display order. */
  levels: { ak47: 2.00, mosinNagant: 1.52, mp5k: 1.00 },
  /** Distance from the wall face to the centre line of a displayed gun. */
  standOff: 0.085,
} as const;

export const VILLA_WEAPON_RACK_NAMES = ['AK47', 'MosinNagant', 'MP5K'] as const;

/** Hotspot for the rack lights; the id stays 'replicas' so saved states and
 *  the audio inventory keep working after the cabinet was removed. */
export const VILLA_WEAPON_RACK_HOTSPOT = {
  id: 'replicas' as const,
  x: VILLA_WEAPON_RACK.centreX,
  y: 0,
  z: VILLA_WEAPON_RACK.wallFaceZ - 1.02,
  radius: 1.15,
  name: 'Wall weapon display · display lights',
  zh: '墙面武器展示架 · 开关射灯',
};

function decodeBase64(text: string): Uint8Array {
  const binary = atob(text);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

/** Rebuild one packed firearm: quantised positions, packed normals and a
 *  palette index per vertex. The palette is sRGB and becomes linear here. */
export function villaWeaponGeometry(spec: VillaWeaponSpec): THREE.BufferGeometry {
  const mesh = decodeBase64(spec.mesh);
  const indices = decodeBase64(spec.indices);
  const view = new DataView(mesh.buffer, mesh.byteOffset, mesh.byteLength);
  const positions = new Float32Array(spec.vertexCount * 3);
  const normals = new Float32Array(spec.vertexCount * 3);
  const colors = new Float32Array(spec.vertexCount * 3);
  const [minX, minY, minZ] = spec.bounds.min;
  const [maxX, maxY, maxZ] = spec.bounds.max;
  const span = [Math.max(1e-6, maxX - minX), Math.max(1e-6, maxY - minY), Math.max(1e-6, maxZ - minZ)];
  for (let index = 0; index < spec.vertexCount; index += 1) {
    const base = index * 10;
    // The packer writes little-endian uint16 (struct '<H'), so every read
    // has to ask for little endian explicitly; DataView defaults to big
    // endian and byte-swaps every coordinate into a scrambled cloud.
    positions[index * 3] = minX + (view.getUint16(base, true) / 65535) * span[0];
    positions[index * 3 + 1] = minY + (view.getUint16(base + 2, true) / 65535) * span[1];
    positions[index * 3 + 2] = minZ + (view.getUint16(base + 4, true) / 65535) * span[2];
    normals[index * 3] = view.getInt8(base + 6) / 127;
    normals[index * 3 + 1] = view.getInt8(base + 7) / 127;
    normals[index * 3 + 2] = view.getInt8(base + 8) / 127;
    const colour = new THREE.Color(spec.palette[view.getUint8(base + 9)]);
    colors[index * 3] = colour.r;
    colors[index * 3 + 1] = colour.g;
    colors[index * 3 + 2] = colour.b;
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const indexArray = new Uint16Array(spec.triangleCount * 3);
  const indexView = new DataView(indices.buffer, indices.byteOffset, indices.byteLength);
  for (let index = 0; index < indexArray.length; index += 1) indexArray[index] = indexView.getUint16(index * 2, true);
  geometry.setIndex(new THREE.BufferAttribute(indexArray, 1));
  geometry.userData.villaRigidBatch = true;
  return geometry;
}

/** Builds the wall rack: a dark backboard, one steel cradle per firearm, an
 *  engraved nameplate and a single picture light over the whole display. */
export function createVillaWeaponRack(parent: THREE.Object3D): {
  root: THREE.Group;
  colliders: VillaCollider[];
  gunNames: string[];
  setLights(on: boolean): void;
} {
  const b = new VillaModelBuilder(parent, 'villaWeaponRack');
  const board = villaMaterial('#4b423a', .68);
  const steel = villaMaterial('#8d949a', .3, .85);
  const brass = villaMaterial('#b08a3c', .34, .9);
  const felt = villaMaterial('#5a2f2b', .92);
  const lamp = new THREE.MeshStandardMaterial({ color: '#ffe4b2', emissive: '#ffc575', emissiveIntensity: .85 });
  const centreX = VILLA_WEAPON_RACK.centreX;
  const faceZ = VILLA_WEAPON_RACK.wallFaceZ;
  const height = VILLA_WEAPON_RACK.top - VILLA_WEAPON_RACK.bottom;
  const midY = (VILLA_WEAPON_RACK.top + VILLA_WEAPON_RACK.bottom) / 2;
  b.at(centreX, 0, faceZ, 0, () => {
    // Backboard with a felt liner and steel edge rails.
    b.box(0, midY, -.028, VILLA_WEAPON_RACK.width, height, .055, board, .008);
    b.box(0, midY, -.062, VILLA_WEAPON_RACK.width - .12, height - .12, .016, felt, .004);
    for (const side of [-1, 1]) {
      b.box(side * (VILLA_WEAPON_RACK.width / 2 - .02), midY, -.045, .035, height - .04, .09, steel, .006);
    }
    b.box(0, VILLA_WEAPON_RACK.top + .015, -.05, VILLA_WEAPON_RACK.width + .04, .05, .1, board, .008);
    b.box(0, VILLA_WEAPON_RACK.bottom - .015, -.05, VILLA_WEAPON_RACK.width + .04, .05, .1, board, .008);
    // One picture light: brass housing over a warm emissive strip.
    b.box(0, VILLA_WEAPON_RACK.top + .10, -.12, VILLA_WEAPON_RACK.width - .3, .05, .07, brass, .008);
    b.box(0, VILLA_WEAPON_RACK.top + .075, -.14, VILLA_WEAPON_RACK.width - .34, .022, .05, lamp, .004);
    for (const side of [-1, 1]) {
      b.beam([side * (VILLA_WEAPON_RACK.width / 2 - .18), VILLA_WEAPON_RACK.top + .10, -.12],
        [side * (VILLA_WEAPON_RACK.width / 2 - .18), VILLA_WEAPON_RACK.top + .02, -.02], .012, brass);
    }
  });
  const gunNames: string[] = [];
  const specs = new Map(VILLA_WEAPONS.map((spec) => [spec.id, spec]));
  const plates: string[] = [];
  for (const id of ['ak47', 'mosinNagant', 'mp5k'] as const) {
    const spec = specs.get(id);
    if (!spec) continue;
    const level = VILLA_WEAPON_RACK.levels[id];
    const half = spec.length / 2;
    const drop = Math.abs(spec.bounds.min[2]);
    gunNames.push(spec.name);
    plates.push(spec.name === 'MosinNagant' ? 'MOSIN NAGANT' : spec.name);
    b.at(centreX, 0, faceZ, 0, () => {
      // Two steel cradles per gun: a ledge and an upturned lip that the
      // receiver or the magazine rests against.
      for (const side of [-1, 1]) {
        const x = side * half * .58;
        b.box(x, level - .022, -.105, .05, .026, .17, steel, .005);
        b.box(x, level + .012, -.185, .05, .07, .022, steel, .005);
      }
      b.box(0, level - .045, -.075, half * 1.25, .012, .05, steel, .004);
      // Engraved nameplate under the firearm: a brass plate with a dark
      // recessed band. No decal texture, so the display costs no GPU budget.
      b.box(0, level - .175, -.075, .38, .1, .016, brass, .004);
      b.box(0, level - .175, -.084, .3, .022, .006, board, .002);
    });
    const geometry = villaWeaponGeometry(spec);
    const mesh = new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .72, metalness: .02 }));
    mesh.name = 'weapon-' + id;
    // The source models run +X to the muzzle and +Z up; the rack turns them
    // nose-up so every muzzle points the same way along the wall.
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(centreX, level + drop, faceZ - VILLA_WEAPON_RACK.standOff);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    b.root.add(mesh);
  }
  b.finish();
  // A very shallow box so nobody walks through the racks themselves.
  const colliders: VillaCollider[] = [{
    minX: centreX - VILLA_WEAPON_RACK.width / 2, maxX: centreX + VILLA_WEAPON_RACK.width / 2,
    minZ: faceZ - .22, maxZ: faceZ, minY: 0, maxY: VILLA_WEAPON_RACK.top + .2,
  }];
  b.root.userData = {
    replicaNames: gunNames,
    displayNames: plates,
    wall: 'z=3',
    facing: '-Z',
    open: true,
    locked: false,
    shelfCount: 3,
    triangles: VILLA_WEAPONS.reduce((sum, spec) => sum + spec.triangleCount, 0),
    vertices: VILLA_WEAPONS.reduce((sum, spec) => sum + spec.vertexCount, 0),
  };
  return {
    root: b.root,
    colliders,
    gunNames,
    setLights(on: boolean) {
      lamp.emissiveIntensity = on ? .85 : 0;
      lamp.color.set(on ? '#ffe4b2' : '#6a6152');
    },
  };
}
