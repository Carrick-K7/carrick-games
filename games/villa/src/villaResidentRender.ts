import * as THREE from 'three';
import { blendResidentPose, createVillaResidentRig, sampleResidentClip, type ResidentPose, type VillaResidentRig } from './villaResidentModel.js';
import type { ResidentSpec } from './villaResidentData.js';
import { VILLA_RESIDENT_PLACES, villaResidentSeatFit, type VillaResidentId } from './villaResidentDailyLife.js';
import type { VillaResident, VillaResidentsState } from './villaResidents.js';
import type { VillaCollider, VillaPosition } from './villaWorld.js';

/** SUSPENDED in 1.25.1. The two optional residents (呼呼 Huhu, 啾啾 Jiujiu) shipped switched off in
 *  1.25.0 and were taken out of the online build in 1.25.1: the terminal switch, the play-as controls
 *  and every runtime creation path are gone, and `carrick:villa:residents:v1` is neither read nor
 *  written, so a saved "on" from 1.25.0 no longer does anything.
 *
 *  This module, and the resident sources beside it, stay in the repository but are not referenced by
 *  the game entry, so nothing of them reaches the published bundle. Restoring the feature means
 *  wiring this renderer back into `villaScene.ts`, re-adding the terminal switch and the runtime
 *  paths in `villa.ts`; the art assets and the redo notes live on branch `feat/villa-125-art`. */

/** What the renderer needs from the scene it draws into. */
export interface VillaResidentRenderHost {
  /** The scene the bodies are added to. */
  readonly scene: THREE.Scene;
  /** The vehicle-only obstacle lists the bodies are pushed into. */
  readonly drivingObstacles: VillaCollider[];
  readonly pickupObstacles: VillaCollider[];
  readonly suvObstacles: VillaCollider[];
  readonly scooterObstacles: VillaCollider[];
  /** The surveyed sun, so a body created later still gets the room irradiance its furniture gets. */
  readonly surveyedSun?: { wireReceiver(material: THREE.Material): void } | null;
}

/** One skinned pose per resident, cross-faded whenever the state machine changes clip. */
interface ResidentScratch { key: string; from: ResidentPose; now: ResidentPose; out: ResidentPose; idle: ResidentPose; blend: number; last: number }
const _residentQuat = new Float32Array(4);
/** out[k..] = a * b (or conj(a) * b), normalized. Reading and writing the same slot is safe. */
function mulPoseRotation(out: Float32Array, k: number, a: Float32Array, ka: number, b: Float32Array, kb: number, conjugate = false): void {
  const s = conjugate ? -1 : 1, ax = s * a[ka]!, ay = s * a[ka + 1]!, az = s * a[ka + 2]!, aw = a[ka + 3]!, bx = b[kb]!, by = b[kb + 1]!, bz = b[kb + 2]!, bw = b[kb + 3]!;
  const x = aw * bx + ax * bw + ay * bz - az * by, y = aw * by - ax * bz + ay * bw + az * bx, z = aw * bz + ax * by - ay * bx + az * bw, w = aw * bw - ax * bx - ay * by - az * bz;
  const length = Math.hypot(x, y, z, w) || 1;
  out[k] = x / length; out[k + 1] = y / length; out[k + 2] = z / length; out[k + 3] = w / length;
}

/** The scene side of the suspended residents: the rigs, their poses and their vehicle boxes. */
export class VillaResidentRenderer {
  private rigs: Map<VillaResidentId, VillaResidentRig> | null = null;
  private scratch = new Map<VillaResidentId, ResidentScratch>();
  private obstacles: readonly VillaCollider[] | null = null;

  constructor(private readonly host: VillaResidentRenderHost) {}

  /** Residents are optional: nothing is built, and no obstacle list changes, until the game hands
   *  over the decoded specs. A failure leaves no half-built rig behind for the caller to switch off. */
  setResidents(specs: readonly ResidentSpec[] | null, obstacles: readonly VillaCollider[] | null): void {
    const lists = [this.host.drivingObstacles, this.host.pickupObstacles, this.host.suvObstacles, this.host.scooterObstacles];
    const drop = () => {
      if (!this.obstacles) return;
      for (const list of lists) for (const box of this.obstacles) { const index = list.indexOf(box); if (index >= 0) list.splice(index, 1); }
      this.obstacles = null;
    };
    if (!specs) {
      if (this.rigs) { for (const rig of this.rigs.values()) rig.dispose(); this.rigs = null; this.scratch = new Map(); }
      drop();
      return;
    }
    if (!obstacles || this.obstacles === obstacles) return;
    drop();
    if (!this.rigs) {
      const rigs = new Map<VillaResidentId, VillaResidentRig>();
      try {
        for (const spec of specs) {
          const rig = createVillaResidentRig(spec);
          // The surveyed sun registers materials while it is built, so a body created later has to be
          // handed over: without this it misses the room irradiance and sun occlusion its furniture gets.
          this.host.surveyedSun?.wireReceiver(rig.material);
          this.host.scene.add(rig.root);
          rigs.set(spec.id, rig);
        }
      }
      catch (error) { for (const rig of rigs.values()) rig.dispose(); throw error; }
      this.rigs = rigs; this.scratch = new Map();
    }
    this.obstacles = obstacles;
    for (const list of lists) list.push(...obstacles);
  }

  /** Bodies currently drawn; published so a browser gate can prove the default path has none. */
  get drawCount(): number {
    let count = 0;
    if (this.rigs) for (const rig of this.rigs.values()) if (rig.mesh.visible) count++;
    return count;
  }

  private pose(rig: VillaResidentRig, r: VillaResident, time: number): ResidentPose {
    let s = this.scratch.get(r.id);
    if (!s) { s = { key: '', from: rig.newPose(), now: rig.newPose(), out: rig.newPose(), idle: rig.newPose(), blend: 1, last: time }; this.scratch.set(r.id, s); }
    const key = r.phase + '/' + r.clip;
    if (key !== s.key) { s.key = key; s.from.rotations.set(s.out.rotations); s.from.positions.set(s.out.positions); s.blend = 0; }
    const sit = rig.clips.get('sit')!, idle = rig.clips.get('idle')!;
    if (r.phase === 'seated' && r.clip === 'idle') {
      // A sitter with nothing to do holds the seated pose and borrows only the idle clip's small motions.
      sampleResidentClip(sit, sit.duration, s.now);
      sampleResidentClip(idle, time, s.idle);
      for (const bone of rig.subtle) {
        mulPoseRotation(_residentQuat, 0, idle.rotations, bone * 4, s.idle.rotations, bone * 4, true);
        mulPoseRotation(s.now.rotations, bone * 4, s.now.rotations, bone * 4, _residentQuat, 0);
      }
    } else sampleResidentClip(rig.clips.get(r.clip) ?? idle, r.phase === 'stand' ? Math.max(0, sit.duration - r.clipTime) : r.clipTime, s.now);
    // The state owns the yaw, so a turning clip contributes its stepping but never its baked root rotation.
    if (r.clip === 'turn') s.now.rotations.set(rig.rootRest, 0);
    s.blend = Math.min(1, s.blend + Math.max(0, Math.min(0.1, time - s.last)) / 0.22); s.last = time;
    return blendResidentPose(s.from, s.now, s.blend * s.blend * (3 - 2 * s.blend), s.out);
  }

  /** Advance the bodies: pose, seat fit, contact shadow and who is drawn. */
  update(time: number, state: VillaResidentsState | undefined, eye: VillaPosition): void {
    if (!this.rigs || !state?.enabled) return;
    for (const r of state.residents) {
      const rig = this.rigs.get(r.id), metrics = state.metrics[r.id];
      if (!rig || !metrics) continue;
      const pose = this.pose(rig, r, time);
      // A seat above the authored height lifts the whole body; a lower one folds the legs instead.
      const onSeat = (r.phase === 'sit' || r.phase === 'seated' || r.phase === 'stand') && !!r.at;
      const fit = onSeat ? villaResidentSeatFit(VILLA_RESIDENT_PLACES[r.at!].seatSurface, metrics.seatHeight) : { lift: 0, fold: 0 };
      const weight = onSeat ? rig.seatWeight(rig.hipsY(pose)) : 0, lift = fit.lift * weight;
      rig.root.position.set(r.x, r.y + lift, r.z); rig.root.rotation.y = r.yaw;
      rig.apply(pose, r.clip === 'tea' ? ['cupR'] : r.clip === 'read' ? ['bookL'] : [], fit.fold * weight);
      rig.setContactHeight(0.014 - lift);
      // The body the player currently is stays invisible, and a body the camera stands inside is not drawn either.
      const inside = Math.hypot(r.x - eye.x, r.z - eye.z) < 0.55 && Math.abs(r.y - eye.y) < 2;
      rig.setDrawn(state.controlled !== r.id && !inside, true);
    }
  }
}
