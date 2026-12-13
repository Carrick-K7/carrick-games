import * as THREE from 'three';
import type {
  ChamberState, EjectPort, FirearmMeasure, FirearmRig, RecoilSpec, SelectorMode, SightEye,
} from '../firearm.js';
import type { GunInstance } from '../models.js';
import { ease, numberExtra, setYaw, SIGHT_EYE_BEHIND_BUTT_M, sightEyeFromBoxes, vectorExtra, yawQuaternion } from './extras.js';
import { buildRoundStack } from './rounds.js';

export const AK_ROOT = 'AK_Root';
export const AK_NODES = {
  carrier: 'AK_Carrier',
  bolt: 'AK_Bolt',
  trigger: 'AK_Trigger',
  selector: 'AK_Selector',
  magazine: 'AK_Magazine',
} as const;
/**
 * Hidden animation parts: the spent case is the ejection template, and the two round nodes
 * are the 30-round magazine stack the section view shows.
 */
export const AK_HIDDEN = ['AK_Case_Spent', 'AK_Rounds_Case', 'AK_Rounds_Bullet'] as const;
export const AK_KEEP = [...Object.values(AK_NODES), ...AK_HIDDEN] as const;
/** Source nodes measured before merging (they are static meshes). */
export const AK_PROBES = ['AK_Barrel', 'AK_RearSight_Notch', 'AK_FrontSight_Post', 'AK_Case_Spent'] as const;

const MAG_ROCK_END = 0.45;

function firstMesh(node: THREE.Object3D, name: string): THREE.Mesh {
  let found: THREE.Mesh | null = null;
  node.traverse(object => {
    if (!found && (object as THREE.Mesh).isMesh) found = object as THREE.Mesh;
  });
  if (!found) throw new Error(`模型节点 ${name} 没有网格`);
  return found;
}

export function createAkRig(instance: GunInstance): FirearmRig {
  const extras = instance.extras;
  const carrier = instance.node(AK_NODES.carrier);
  const bolt = instance.node(AK_NODES.bolt);
  const trigger = instance.node(AK_NODES.trigger);
  const selector = instance.node(AK_NODES.selector);
  const magazine = instance.node(AK_NODES.magazine);
  const spent = instance.node('AK_Case_Spent') as THREE.Mesh;

  const travel = numberExtra(extras, 'CARRIER_TRAVEL');
  const turn = numberExtra(extras, 'BOLT_TURN');
  const trigMax = numberExtra(extras, 'TRIG_MAX');
  const selSafe = numberExtra(extras, 'SEL_ANGLE');
  const selAuto = numberExtra(extras, 'SEL_AUTO');
  const selSemi = numberExtra(extras, 'SEL_SEMI');
  const magRock = numberExtra(extras, 'MAG_ROCK');
  const magDrop = numberExtra(extras, 'MAG_DROP_Z');
  const muzzleX = numberExtra(extras, 'MUZZLE_X');
  const carrierRest = carrier.position.x;
  const magPivot = vectorExtra(extras, 'MAG_PIVOT');
  const trigPivot = vectorExtra(extras, 'TRIG_PIVOT');
  const barrelOrigin = instance.origins.AK_Barrel ?? new THREE.Vector3();

  // Fail loudly when the exported rest pose is not the one the extras describe.
  if (trigger.position.distanceTo(trigPivot) > 1e-4) throw new Error('AK rig: trigger pivot does not match TRIG_PIVOT');
  if (magazine.position.distanceTo(magPivot) > 1e-4) throw new Error('AK rig: magazine pivot does not match MAG_PIVOT');
  if (selector.quaternion.angleTo(yawQuaternion(selSafe)) > 1e-3) throw new Error('AK rig: selector rest pose does not match SEL_ANGLE');

  // ------------------------------------------------------------------ magazine rounds
  const stack = buildRoundStack(
    firstMesh(instance.node('AK_Rounds_Case'), 'AK_Rounds_Case'),
    firstMesh(instance.node('AK_Rounds_Bullet'), 'AK_Rounds_Bullet'),
  );
  const stackGroup = new THREE.Group();
  stackGroup.name = 'AK_RoundStack';
  for (const mesh of stack.stack) stackGroup.add(mesh);
  const topGroup = new THREE.Group();
  topGroup.name = 'AK_RoundTop';
  for (const mesh of stack.top) topGroup.add(mesh);
  instance.root.add(stackGroup, topGroup);

  /**
   * The rounds live in gun space at rest, so they follow the magazine by taking the
   * magazine node's own transform relative to its rest pose. `rest` is the object's own
   * rest transform: the stack is baked in gun space, the top round carries its own.
   */
  magazine.updateMatrix();
  const magazineRestInverse = magazine.matrix.clone().invert();
  const identity = new THREE.Matrix4();
  const topRest = new THREE.Matrix4().compose(
    stack.topRest.position, stack.topRest.quaternion, new THREE.Vector3(1, 1, 1),
  );
  const followMagazine = (object: THREE.Object3D, rest: THREE.Matrix4) => {
    magazine.updateMatrix();
    object.matrix.copy(magazine.matrix).multiply(magazineRestInverse).multiply(rest);
    object.matrix.decompose(object.position, object.quaternion, object.scale);
  };

  /**
   * Where the top round sits when it is chambered: its case head against the spent case's
   * head, on the bore axis. The spent case is the model's own chamber reference.
   */
  const spentBox = instance.boxes.AK_Case_Spent;
  const chamberPosition = spentBox
    ? new THREE.Vector3(
      spentBox.min.x + stack.halfLength,
      (spentBox.min.y + spentBox.max.y) / 2,
      (spentBox.min.z + spentBox.max.z) / 2,
    )
    : stack.topCentre.clone();
  const spentRestX = spent.position.x;

  let magazineCount = stack.count;
  let chamber: ChamberState = 'live';

  const placeTop = () => {
    topGroup.visible = magazineCount > 0;
    if (chamber === 'live') {
      topGroup.position.copy(chamberPosition);
      topGroup.quaternion.identity();
      topGroup.scale.set(1, 1, 1);
    } else {
      followMagazine(topGroup, topRest);
    }
  };

  const sight = sightEyeFromBoxes(
    instance.boxes.AK_RearSight_Notch,
    instance.boxes.AK_FrontSight_Post,
    instance.buttX - SIGHT_EYE_BEHIND_BUTT_M,
  );

  const eject = {
    position: vectorExtra(extras, 'CASE_P0'),
    velocity: vectorExtra(extras, 'CASE_V'),
    spin: vectorExtra(extras, 'CASE_SPIN'),
    gravity: numberExtra(extras, 'CASE_G'),
  };
  const recoilSpec: RecoilSpec = {
    pivot: vectorExtra(extras, 'SHOULDER'),
    dx: numberExtra(extras, 'RECOIL_DX'),
    ry: numberExtra(extras, 'RECOIL_RY'),
  };

  stack.setStackRounds(magazineCount - 1);
  spent.visible = false;
  followMagazine(stackGroup, identity);
  placeTop();

  return {
    id: 'ak47',
    kind: 'semi-auto',
    hasSelector: true,
    root: instance.root,

    setTrigger(t: number) {
      setYaw(trigger, trigMax * t);
    },

    setBolt(t: number) {
      // The action script turns the bolt over the first quarter of the carrier travel.
      carrier.position.x = carrierRest - travel * t;
      bolt.rotation.x = turn * Math.min(1, t / 0.25);
      // The fired case rides the bolt face back to the port.
      if (chamber === 'spent') spent.position.x = spentRestX - travel * t;
    },

    setBoltLift() {
      // Semi-automatic: the bolt turn is driven by the carrier travel above.
    },

    setMagazine(t: number) {
      const rock = magRock * ease(t / MAG_ROCK_END);
      const drop = magDrop * ease((t - MAG_ROCK_END) / (1 - MAG_ROCK_END));
      setYaw(magazine, rock);
      magazine.position.set(magPivot.x, magPivot.y + drop, magPivot.z);
      followMagazine(stackGroup, identity);
      if (chamber !== 'live') followMagazine(topGroup, topRest);
    },

    setSelector(mode: SelectorMode) {
      const angle = mode === 'safe' ? selSafe : mode === 'auto' ? selAuto : selSemi;
      setYaw(selector, angle);
    },

    setCocked() {
      // No separate cocking piece on this model.
    },

    setRounds(count: number) {
      magazineCount = Math.max(0, Math.min(stack.count, Math.round(count)));
      stack.setStackRounds(magazineCount - 1);
      placeTop();
    },

    setFeed(t: number) {
      // The bolt strips the top round out of the magazine and drives it into the chamber.
      if (t <= 0) { placeTop(); return; }
      followMagazine(topGroup, topRest);
      const u = ease(t);
      topGroup.position.lerp(chamberPosition, u);
      topGroup.quaternion.slerp(new THREE.Quaternion(), u);
    },

    setClip() {
      // No stripper clip on this model.
    },

    setClipLoad() {
      // The magazine is a box magazine; there is no clip to press in.
    },

    setChamber(state: ChamberState) {
      chamber = state;
      spent.visible = state === 'spent';
      if (state !== 'spent') spent.position.x = spentRestX;
      placeTop();
    },

    ejectPort(): EjectPort {
      return {
        position: eject.position.clone(),
        velocity: eject.velocity.clone(),
        spin: eject.spin.clone(),
        gravity: eject.gravity,
      };
    },

    muzzle() {
      return new THREE.Vector3(muzzleX, barrelOrigin.y, barrelOrigin.z);
    },

    sightEye(): SightEye | null {
      return sight ? { position: sight.position.clone(), target: sight.target.clone() } : null;
    },

    recoil() {
      return { pivot: recoilSpec.pivot.clone(), dx: recoilSpec.dx, ry: recoilSpec.ry };
    },

    spentCase() {
      const material = (Array.isArray(spent.material) ? spent.material[0] : spent.material) as THREE.Material;
      return { geometry: spent.geometry as THREE.BufferGeometry, material };
    },

    measure(): FirearmMeasure {
      return {
        ...instance.measure,
        movingParts: Object.keys(AK_NODES).length,
        extras,
      };
    },

    dispose() {
      stackGroup.removeFromParent();
      topGroup.removeFromParent();
      stack.dispose();
    },
  };
}
