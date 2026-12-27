import * as THREE from 'three';
import type { MotorTyre } from './villaMotorFinish.js';
import type { VillaRoadVehiclePose } from './villaVehicleRig.js';

type Bearing = { axis: THREE.Bone; disc: THREE.Bone; tyre: MotorTyre };
const axles = new WeakMap<THREE.Object3D, (pose: VillaRoadVehiclePose, steer: number) => void>();

/** Turn the two front uprights about one instantaneous centre. Local +Z is
 * forward, positive steering makes the heading decrease. Roll about local X
 * after steering. The contact morph must stay underneath the hub at all times. */
export function wheelArc(x: number, front: boolean, base: number, steering: number) {
  const turn = -Math.tan(steering), along = 1 - turn * x / base;
  return {
    yaw: front ? Math.atan2(turn, along) : 0,
    distance: front ? Math.hypot(turn, along) : along,
  };
}

/** A single palette for all four corners. Rims, discs, bolts and spokes
 * retain their small number of material batches. The collection editor can
 * still work on unturned, unrolled vertices in the original chassis frame. */
export function fitRunningGear(group: THREE.Group, tyres: MotorTyre[], radius: number, repeats: number) {
  const wheels: Bearing[] = tyres.map(tyre => {
    const axis = new THREE.Bone(), disc = new THREE.Bone();
    axis.name = 'wheel-upright'; disc.name = 'wheel-hub';
    axis.position.copy(tyre.mesh.position); axis.add(disc); axis.updateMatrixWorld(true);
    return { axis, disc, tyre };
  });
  // Detached, chassis-local bones keep precision on the far side of the estate.
  // The casing has one influence (yaw only). Its ground contact is still a
  // vertical morph in wheel space, independent of rim phase or body suspension.
  const casing = tyres[0].mesh.geometry;
  const count = casing.getAttribute('position').count;
  const weights = new Uint8Array(count * 4);
  for (let i = 0; i < count; i++) weights[i * 4] = 255;
  casing.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(count * 4), 4));
  casing.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
  for (const { axis, tyre } of wheels) {
    if (axis.position.z < 0) continue;
    const { mesh } = tyre;
    const skin = new THREE.SkinnedMesh(casing, mesh.material);
    skin.position.copy(mesh.position); skin.name = mesh.name;
    skin.castShadow = mesh.castShadow; skin.receiveShadow = mesh.receiveShadow;
    const carrier = new THREE.Skeleton([axis]);
    skin.bindMode = THREE.DetachedBindMode;
    skin.bind(carrier, new THREE.Matrix4().makeTranslation(mesh.position));
    skin.boundingSphere = new THREE.Sphere(new THREE.Vector3(), radius + .06);
    casing.addEventListener('dispose', () => carrier.dispose());
    group.remove(mesh); group.add(skin);
    tyre.mesh = skin;
  }
  const rig = new THREE.Skeleton(wheels.flatMap(w => [w.axis, w.disc]));
  let owner = true;
  for (const mesh of [...group.children]) {
    if (!(mesh instanceof THREE.Mesh) || tyres.some(t => t.mesh === mesh)) continue;
    const g = mesh.geometry as THREE.BufferGeometry;
    const p = g.getAttribute('position'), uv = g.getAttribute('uv');
    const indices = new Uint8Array(p.count * 4), weights = new Uint8Array(p.count * 4);
    const paint = mesh.material.name === 'wheel/turned-alloy' ? new Float32Array(p.count * 3).fill(1) : null;
    const color = new THREE.Color(), stock = mesh.material.color as THREE.Color;
    for (let i = 0; i < p.count; i++) {
      const corner = wheels.findIndex(w => w.axis.position.x * p.getX(i) > 0 && w.axis.position.z * p.getZ(i) > 0);
      // The wheel foundry reserves negative U for the stationary caliper and
      // inlay. Its paint is separate from the rim colour in the collection.
      const tag = uv.getX(i), fixed = tag < -1;
      indices[i * 4] = corner * 2 + (fixed ? 0 : 1); weights[i * 4] = 255;
      if (fixed && paint) {
        color.setHex(-Math.round(tag + 2));
        paint[i * 3] = color.r / stock.r; paint[i * 3 + 1] = color.g / stock.g; paint[i * 3 + 2] = color.b / stock.b;
      }
    }
    g.setAttribute('skinIndex', new THREE.BufferAttribute(indices, 4));
    g.setAttribute('skinWeight', new THREE.BufferAttribute(weights, 4, true));
    if (paint) {
      g.setAttribute('color', new THREE.BufferAttribute(paint, 3));
      mesh.material.vertexColors = true;
    }
    g.userData.animated = true; delete g.userData.villaRigidBatch;
    const part = new THREE.SkinnedMesh(g, mesh.material);
    part.name = mesh.name; part.castShadow = mesh.castShadow; part.receiveShadow = mesh.receiveShadow;
    // Bound every wheel by the hub sphere even while turned. Avoid a
    // per-frame traversal of the deformed stream for shadow or camera culling.
    const bounds = new THREE.Box3().setFromPoints(wheels.map(w => w.axis.position)).expandByScalar(radius + .015);
    part.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
    part.bindMode = THREE.DetachedBindMode;
    part.bind(rig, new THREE.Matrix4());
    group.remove(mesh); group.add(part);
    if (owner) {
      g.addEventListener('dispose', () => rig.dispose());
      owner = false;
    }
  }
  const base = Math.max(...wheels.map(w => w.axis.position.z)) - Math.min(...wheels.map(w => w.axis.position.z));
  const tau = 2 * Math.PI;
  let lastX: number | undefined, lastZ = 0, lastYaw = 0, roll = 0;
  axles.set(group, (pose, steer) => {
    const dx = pose.x - (lastX ?? pose.x), dz = pose.z - lastZ;
    // Integrate actual motion. A blocked car, a respawn, teleporting to
    // the start line or looking around a stationary car must not wind the hubs.
    const heading = lastYaw + Math.atan2(Math.sin(pose.yaw - lastYaw), Math.cos(pose.yaw - lastYaw)) / 2;
    const travel = lastX === undefined || dx * dx + dz * dz > 64 ? 0 : dx * Math.sin(heading) + dz * Math.cos(heading);
    lastX = pose.x; lastZ = pose.z; lastYaw = pose.yaw;
    for (const { axis, disc } of wheels) {
      const arc = wheelArc(axis.position.x, axis.position.z > 0, base, steer);
      axis.rotation.y = arc.yaw;
      disc.rotation.x = (disc.rotation.x + travel * arc.distance / radius) % tau;
      axis.updateMatrixWorld(true);
    }
    // The four deforming casings share one tread pattern. Advance the mould
    // by centre-line distance without rotating the bulge off the pavement.
    roll = (roll + travel / radius) % tau;
    const map = tyres[0].mesh.material.map!;
    map.offset.y = -(roll * repeats / tau) % 1;
  });
}

export function runningGear(group: THREE.Object3D) {
  return axles.get(group);
}
