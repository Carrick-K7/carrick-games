import * as THREE from 'three';
import { CAR_DOOR_SECONDS } from './villaActivities.js';
import { villaTerrainOrientation } from './villaEstateLayout.js';
import { PLAYER_RADIUS, setVillaColliderNarrowPhase, type VillaCollider } from './villaWorld.js';

const smooth = (t: number) => t * t * (3 - 2 * t);

export interface VillaRoadVehiclePose {
  readonly x: number;
  readonly z: number;
  readonly yaw: number;
  readonly steering?: number;
  readonly braking?: boolean;
  readonly handbrake?: boolean;
}

export interface VillaRoadVehicleDoorNode {
  root: THREE.Group;
  bounds: THREE.Box3;
  driver: boolean;
}

export interface VillaRoadVehicleRigOptions<TState, TPose extends VillaRoadVehiclePose> {
  root: THREE.Group;
  wheelRotor: THREE.Object3D;
  localBody: THREE.Box3;
  initialBody: VillaCollider;
  homeBodyOverride?: { x: number; z: number; body: VillaCollider };
  doors: readonly VillaRoadVehicleDoorNode[];
  openAngle: number;
  maxSteer: number;
  fallbackPose: TPose;
  selectPose: (state: TState) => TPose | undefined;
  isDoorOpen: (state: TState) => boolean;
  registerColliders: (colliders: readonly VillaCollider[]) => void;
  updateContact: () => void;
  brakeLight: THREE.MeshStandardMaterial;
  updateCockpit?: (pose: TPose) => boolean;
  seedState?: TState;
}

/** Shared OBB narrow-phase collider registration, terrain pose, steering rotor
 * and smooth driver-door rig for the estate's road vehicles. */
export function bindVillaRoadVehicleRig<TState, TPose extends VillaRoadVehiclePose>(
  options: VillaRoadVehicleRigOptions<TState, TPose>,
): {
  colliders: VillaCollider[];
  update(time: number, state: TState): boolean;
  readonly doorProgress: number;
} {
  const {
    root,
    wheelRotor,
    localBody,
    initialBody,
    homeBodyOverride,
    doors,
    openAngle,
    maxSteer,
    fallbackPose,
    selectPose,
    isDoorOpen,
    registerColliders,
    updateContact,
    brakeLight,
    updateCockpit,
    seedState,
  } = options;

  const runningLight = brakeLight.emissiveIntensity;
  const nodes = [{ root, bounds: localBody }, ...doors];
  const world = new THREE.Box3();
  const query = new THREE.Vector3();
  const colliders: VillaCollider[] = nodes.map(() => ({ ...initialBody }));
  const inverses = nodes.map(() => new THREE.Matrix4());
  registerColliders(colliders);

  for (let i = 0; i < nodes.length; i++) {
    setVillaColliderNarrowPhase(colliders[i], (p, height) => {
      if (p.y + height <= colliders[i].minY || p.y >= colliders[i].maxY) return false;
      query.set(p.x, p.y, p.z).applyMatrix4(inverses[i]);
      const b = nodes[i].bounds;
      const dx = query.x - THREE.MathUtils.clamp(query.x, b.min.x, b.max.x);
      const dz = query.z - THREE.MathUtils.clamp(query.z, b.min.z, b.max.z);
      return dx * dx + dz * dz < PLAYER_RADIUS * PLAYER_RADIUS;
    });
  }

  const updateColliders = () => {
    root.updateWorldMatrix(true, true);
    for (let i = 0; i < nodes.length; i++) {
      inverses[i].copy(nodes[i].root.matrixWorld).invert();
      world.copy(nodes[i].bounds).applyMatrix4(nodes[i].root.matrixWorld);
      if (
        i === 0 &&
        homeBodyOverride &&
        root.position.x === homeBodyOverride.x &&
        root.position.z === homeBodyOverride.z &&
        root.rotation.y === 0
      ) {
        Object.assign(colliders[0], homeBodyOverride.body);
      } else {
        Object.assign(colliders[i], {
          minX: world.min.x,
          maxX: world.max.x,
          minY: world.min.y,
          maxY: world.max.y,
          minZ: world.min.z,
          maxZ: world.max.z,
        });
      }
    }
  };

  let progress = 0;
  let previousTime: number | undefined;
  let previousPose = seedState
    ? ''
    : `${fallbackPose.x}/${fallbackPose.z}/${fallbackPose.yaw}/${THREE.MathUtils.clamp(fallbackPose.steering || 0, -maxSteer, maxSteer) * 4.5}`;

  const update = (time: number, state: TState): boolean => {
    if (!Number.isFinite(time)) return false;
    const candidate = selectPose(state) ?? fallbackPose;
    const pose = Number.isFinite(candidate.x) && Number.isFinite(candidate.z) && Number.isFinite(candidate.yaw)
      ? candidate
      : fallbackPose;
    const terrain = villaTerrainOrientation(pose.x, pose.z, pose.yaw);
    const wheelAngle = THREE.MathUtils.clamp(pose.steering || 0, -maxSteer, maxSteer) * 4.5;
    const signature = `${pose.x}/${pose.z}/${pose.yaw}/${wheelAngle}`;
    const moved = signature !== previousPose;
    previousPose = signature;

    root.position.set(pose.x, terrain.y, pose.z);
    root.rotation.set(terrain.pitch, pose.yaw, terrain.roll, terrain.order);
    wheelRotor.rotation.z = wheelAngle;
    brakeLight.emissiveIntensity = pose.braking || pose.handbrake ? 1.65 : runningLight;

    const cockpitChanged = updateCockpit ? updateCockpit(pose) : false;
    const target = isDoorOpen(state) ? 1 : 0;
    const before = progress;
    if (time === 0 || (previousTime !== undefined && time < previousTime)) {
      progress = target;
    } else if (previousTime !== undefined) {
      const delta = Math.max(0, time - previousTime) / CAR_DOOR_SECONDS;
      progress = target > progress ? Math.min(target, progress + delta) : Math.max(target, progress - delta);
      if (Math.abs(progress - target) < 1e-9) progress = target;
    }
    previousTime = time;

    if (!moved && before === progress) return cockpitChanged;
    if (moved) updateContact();
    const angle = openAngle * smooth(progress);
    for (const door of doors) door.root.rotation.y = door.driver ? angle : 0;
    updateColliders();
    return true;
  };

  if (seedState !== undefined) {
    update(0, seedState);
  } else {
    updateContact();
    updateColliders();
  }

  return {
    colliders,
    update,
    get doorProgress() {
      return progress;
    },
  };
}
