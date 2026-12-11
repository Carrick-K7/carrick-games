import * as THREE from 'three';

/**
 * Internal parts the section view needs and the exported model does not ship.
 *
 * The model project's section script (`mosin-nagant/scripts/mosin_section.py`) builds the
 * same three parts for its own renders: a firing pin with its spring in a channel of the
 * bolt, and a magazine spring under the follower. Every dimension below is transcribed
 * from that script, so the game shows the same mechanism the reference section shows.
 */

/** Cock-local x of the firing pin's collar: the firing-pin spring seats against it. */
export const PIN_COLLAR_X = 0.1231;
/** Bolt-local x of the firing-pin spring's rear seat. */
export const PIN_SPRING_X = -0.0854;
/** Firing-pin spring length with the striker forward (fired). */
export const PIN_SPRING_LENGTH = 0.05;
/** Magazine spring length with an empty magazine. */
export const MAG_SPRING_LENGTH = 0.05886;
/** Where the magazine spring stands: its lower seat, in gun coordinates. */
export const MAG_SPRING_SEAT = new THREE.Vector3(0.13, -0.075073, 0);

/**
 * The Mosin firing pin: a 91.4 mm solid of revolution with a 4.8 mm shaft, a 6.4 mm
 * collar and a pointed tip, laid out along +X in the cocking piece's own frame.
 */
export function firingPinGeometry(): THREE.BufferGeometry {
  const profile: readonly (readonly [number, number])[] = [
    [0.0691, 0.0000],
    [0.0691, 0.0024],
    [0.1200, 0.0024],
    [0.1200, 0.0032],
    [0.1262, 0.0032],
    [0.1262, 0.0024],
    [0.1540, 0.0024],
    [0.1605, 0.0004],
    [0.1605, 0.0000],
  ];
  const geometry = new THREE.LatheGeometry(profile.map(([x, radius]) => new THREE.Vector2(radius, x)), 40);
  geometry.rotateZ(-Math.PI / 2);
  return geometry;
}

class Helix extends THREE.Curve<THREE.Vector3> {
  constructor(private readonly length: number, private readonly radius: number, private readonly coils: number) {
    super();
  }

  override getPoint(t: number, target = new THREE.Vector3()): THREE.Vector3 {
    const angle = t * this.coils * Math.PI * 2;
    return target.set(t * this.length, Math.cos(angle) * this.radius, Math.sin(angle) * this.radius);
  }
}

/**
 * A coil spring running from 0 to `length` along +X (or +Y), built so that scaling the
 * mesh along that axis compresses it exactly as the section script's keyed scale does.
 */
export function helixGeometry(
  length: number,
  coilRadius: number,
  wireRadius: number,
  coils: number,
  axis: 'x' | 'y' = 'x',
): THREE.BufferGeometry {
  const geometry = new THREE.TubeGeometry(new Helix(length, coilRadius, coils), coils * 18, wireRadius, 8, false);
  if (axis === 'y') geometry.rotateZ(Math.PI / 2);
  return geometry;
}
