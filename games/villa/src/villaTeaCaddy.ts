import * as THREE from 'three';
import { vessel } from './villaFittingGeometry.js';
import { villaMaterial } from './villaModel.js';
import { teaSlipUV } from './villaTeaLabels.js';
import { TEA_COLLECTION } from './villaTeaCollection.js';
import { TEA_TABLE } from './villaTeaRoom.js';
import type { TeaRoomState } from './villaTeaRoom.js';

/** The working leaf caddy on the tea table. Table-local metres: the service
 * group stands at the table origin, so the jar sits where the visitor's right
 * hand reaches from the south-east host's corner. */
export const TEA_CADDY = {
  x: .06, y: TEA_TABLE.top, z: .50,
  /** Outer radius of the belly and the height of the mouth above the table. */
  radius: .093, height: .105,
  /** Where the dry dose lies inside the jar. */
  dose: { x: .06, y: TEA_TABLE.top + .020, z: .50 },
  /** Where the removed lid comes to rest, flat on the table. */
  lidRest: { x: .225, y: TEA_TABLE.top + .006, z: .478 },
} as const;
/** The scoop's own rest, shared with the tea service so the dose never jumps. */
export const TEA_CADDY_SCOOP_REST = { x: -.246, y: TEA_TABLE.top + .008, z: .418 } as const;

/** One wide-mouth stoneware jar with a fitted walnut lid. The body never
 * moves; only the lid is lifted off, so the slip on the belly stays readable. */
export function createTeaCaddy(parent: THREE.Object3D, paper?: THREE.Material) {
  const root = new THREE.Group(); root.name = 'tea-room/tea-caddy';
  root.position.set(TEA_TABLE.x + TEA_CADDY.x, TEA_CADDY.y, TEA_TABLE.z + TEA_CADDY.z);
  parent.add(root);
  // Plain standard materials: the kiln finishes carry a vertex-colour
  // attribute, and a bare vessel() geometry has none, so they would render black.
  const glaze = villaMaterial(0xa4b7a2, .34);
  const wood = villaMaterial(0x6d4f33, .58);
  const brass = villaMaterial(0xb79962, .41, .58);
  // Underside, foot ring, belly, shoulder, neck, lip, then back down the
  // cavity: a real jar with a wall, not a solid cylinder with a dark disc.
  const body = vessel([[0, 0], [.062, 0], [.074, .004], [.084, .016], [.0905, .036], [.093, .060],
    [.0915, .082], [.086, .098], [.0815, .104], [.0755, .1055], [.0745, .100], [.074, .020], [0, .018]], 28);
  const jar = new THREE.Mesh(body, glaze); jar.name = 'tea-room/caddy-body';
  jar.castShadow = jar.receiveShadow = true; root.add(jar);
  // A raised foot ring leaves the belly's underside off the table top.
  const foot = new THREE.Mesh(vessel([[0, .0], [.070, .0], [.074, .004], [.070, .006], [.058, .006], [.056, .0]], 24), wood);
  foot.name = 'tea-room/caddy-foot'; foot.receiveShadow = true; root.add(foot);

  const lid = new THREE.Group(); lid.name = 'tea-room/caddy-lid'; root.add(lid);
  const cap = new THREE.Mesh(vessel([[0, 0], [.072, 0], [.084, .003], [.088, .008], [.085, .013], [.070, .015],
    [.030, .015], [.026, .019], [.030, .024], [.022, .028], [.010, .030], [0, .030]], 28), wood);
  cap.name = 'tea-room/caddy-cap'; cap.castShadow = cap.receiveShadow = true; lid.add(cap);
  const knob = new THREE.Mesh(vessel([[0, .026], [.012, .026], [.015, .030], [.013, .036], [.007, .039], [0, .040]], 16), brass);
  knob.name = 'tea-room/caddy-knob'; knob.castShadow = true; lid.add(knob);

  // The printed slip from the same tea register the cabinet uses. It names the
  // tea the jar actually holds, so the caddy is readable without the HUD.
  let slip: THREE.Mesh | null = null;
  if (paper) {
    const band = new THREE.CylinderGeometry(TEA_CADDY.radius + .0004, TEA_CADDY.radius + .0004, .026, 20, 1, true, -.62, 1.24);
    slip = new THREE.Mesh(band, paper); slip.name = 'tea-room/caddy-slip';
    slip.position.set(0, .056, 0); slip.visible = false; root.add(slip);
  }
  let cell = -1;
  const setSlip = (next: number) => {
    if (!slip || next === cell) return; cell = next;
    if (next < 0) { slip.visible = false; return; }
    teaSlipUV(slip.geometry, next);
    slip.geometry.getAttribute('uv').needsUpdate = true;
    slip.visible = true;
  };
  setSlip(-1);
  // The lid lifts clear and is set down on the table; it never hovers.
  const mouth = new THREE.Vector3(0, TEA_CADDY.height, 0), rest = new THREE.Vector3(
    TEA_CADDY.lidRest.x - TEA_CADDY.x, TEA_CADDY.lidRest.y - TEA_CADDY.y, TEA_CADDY.lidRest.z - TEA_CADDY.z);
  let open = 0;
  const update = (state?: TeaRoomState, dt = 0) => {
    // The jar holds a tea only between taking the leaves and brewing them.
    const held = !!state?.leaf && (state.phase === 'idle' ||
      state.gongfu !== undefined && state.phase === 'steeping' && state.elapsed < 3.68);
    setSlip(held ? TEA_COLLECTION.findIndex(t => t.id === state!.leaf) : -1);
    const target = held ? 1 : 0;
    const step = Math.max(0, Math.min(1, dt / .28));
    open += Math.max(-step, Math.min(step, target - open));
    lid.position.set(mouth.x + (rest.x - mouth.x) * open, mouth.y + (rest.y - mouth.y) * open + Math.sin(Math.PI * open) * .028,
      mouth.z + (rest.z - mouth.z) * open);
    lid.rotation.z = .04 * Math.sin(Math.PI * open);
    return held;
  };
  return { root, lid, update, setSlip, held: () => open > .5 };
}
