import * as THREE from 'three';
import type { SightEye } from '../firearm.js';

/**
 * The export scripts write the root custom properties in **Blender** coordinates
 * (+X muzzle, +Z up, −Y the shooter's right). glTF is +X muzzle, +Y up, +Z the shooter's
 * right, so a point maps `(x, y, z) → (x, z, −y)` and a Blender rotation about +Y becomes
 * a glTF rotation about +Z with the opposite sign.
 */

const Z_AXIS = new THREE.Vector3(0, 0, 1);

export function blenderToGl(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x, z, -y);
}

export function numberExtra(extras: Record<string, unknown>, key: string): number {
  const value = extras[key];
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`rig: missing numeric extra ${key}`);
  }
  return value;
}

export function vectorExtra(extras: Record<string, unknown>, key: string): THREE.Vector3 {
  const value = extras[key];
  if (!Array.isArray(value) || value.length !== 3 || !value.every(item => typeof item === 'number' && Number.isFinite(item))) {
    throw new Error(`rig: missing vector extra ${key}`);
  }
  return blenderToGl(value[0], value[1], value[2]);
}

export function listExtra(extras: Record<string, unknown>, key: string, length: number): number[] {
  const value = extras[key];
  if (!Array.isArray(value) || value.length !== length || !value.every(item => typeof item === 'number' && Number.isFinite(item))) {
    throw new Error(`rig: missing list extra ${key}`);
  }
  return value as number[];
}

/** Apply a Blender rotation about +Y (radians) to a glTF node. */
export function setYaw(node: THREE.Object3D, blenderAngle: number): void {
  node.quaternion.setFromAxisAngle(Z_AXIS, -blenderAngle);
}

export function yawQuaternion(blenderAngle: number): THREE.Quaternion {
  return new THREE.Quaternion().setFromAxisAngle(Z_AXIS, -blenderAngle);
}

export const radians = (degrees: number) => (degrees * Math.PI) / 180;

export const ease = (u: number) => {
  const x = Math.max(0, Math.min(1, u));
  return x * x * (3 - 2 * x);
};

/** Smoothstep over [a, b], as used by the action scripts' seg(). */
export function seg(f: number, a: number, b: number): number {
  if (f <= a) return 0;
  if (f >= b) return 1;
  const u = (f - a) / (b - a);
  return u * u * (3 - 2 * u);
}

/**
 * How far behind the butt plate the sight view's eye sits.
 *
 * A human eye relief would put the camera above the stock comb, where the receiver cover
 * and the bolt fill the lower half of the picture. From just behind the butt the whole
 * gun is in front of the camera, the stock stays out of frame and the sights frame the
 * target instead.
 */
export const SIGHT_EYE_BEHIND_BUTT_M = 0.06;

/**
 * Eye at `eyeX` on the line through the rear notch's top edge and the front post's tip.
 * Both points are read from the shipped geometry, so the post tip always sits level with
 * the notch instead of hiding behind the leaf.
 */
export function sightEyeFromBoxes(
  notch: THREE.Box3 | undefined,
  post: THREE.Box3 | undefined,
  eyeX: number,
): SightEye | null {
  if (!notch || !post || notch.isEmpty() || post.isEmpty()) return null;
  const notchTop = new THREE.Vector3((notch.min.x + notch.max.x) / 2, notch.max.y, (notch.min.z + notch.max.z) / 2);
  const postTip = new THREE.Vector3((post.min.x + post.max.x) / 2, post.max.y, (post.min.z + post.max.z) / 2);
  const dir = notchTop.clone().sub(postTip);
  if (dir.lengthSq() < 1e-12) return null;
  dir.normalize();
  if (Math.abs(dir.x) < 1e-6) return null;
  const relief = (eyeX - notchTop.x) / dir.x;
  if (!(relief > 0)) return null;
  return { position: notchTop.addScaledVector(dir, relief), target: postTip };
}
