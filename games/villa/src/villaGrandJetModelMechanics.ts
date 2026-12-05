import * as THREE from 'three';
import { ovalLoop, roundedLoop, turnedSection, type P3 } from './villaVehicleSections.js';
import { VILLA_GRAND_JET as D, VILLA_GRAND_JET_STEPS as STEPS, VILLA_GRAND_JET_GEAR as GEAR, grandJetSkinX } from './villaGrandJetModelDatums.js';
import { J, ease, mix, type GrandJetRig, type JetStock } from './villaGrandJetModelStock.js';

const SHIFT = .040;
export function grandJetStair(fixed: JetStock, rig: GrandJetRig, door: THREE.Bone) {
  const d = D.door, h = d.sill, z = d.z, c = Math.cos(d.angle), s = Math.sin(d.angle);
  const b = rig.stock(door);
  // Grip and lock recess match the curved exterior at the latch waterline.
  const px = -grandJetSkinX(2.22, z);
  b.rod([px - .01, 2.215, z + .212], [px - .01, 2.215, z + .342], .028, J.seal, .028, 10);
  b.rail([[px - .011, 2.207, z + .204], [px - .038, 2.218, z + .233], [px - .038, 2.218, z + .322], [px - .01, 2.208, z + .348]], .013, J.machined);
  for (const dz of [-.30, .30]) fixed.rod([h.x, h.y, z + dz - .090], [h.x, h.y, z + dz + .090], .036, J.steel, .036, 12);
  const steps = STEPS.map((step, i) => {
    // Inverse of the open leaf frame. At the stop each tread TOP, not its
    // hinge or a proxy ramp, is exactly at the published boarding coordinate.
    const dx = step.x - h.x + SHIFT, dy = step.y - h.y;
    const outX = c * dx + s * dy, outY = -s * dx + c * dy;
    const inX = .139 + .008 * i, inY = (STEPS.length - i) * .225;
    const pivot: P3 = [h.x + inX, h.y + inY, z], joint = rig.hinge(`tread-${i + 1}`, pivot, door), part = rig.stock(joint);
    const [x, y] = pivot;
    part.box([x, y - .027, z], [step.depth, .050, step.width], J.graphite);
    part.box([x - step.depth / 2 + .010, y - .009, z], [.020, .016, step.width + .002], J.copper);
    // Grippy, recessed-depth tread lands; never raised beyond the support plane.
    for (const k of [-1, 0, 1]) part.box([x + k * .050, y - .002, z], [.033, .004, step.width - .040], J.seal);
    return { joint, inX, inY, outX, outY };
  });
  // All eight stowed pivots, and separately all eight deployed pivots, lie
  // on one line. Nest three real hollow channels on either side of that line:
  // the foot tread travels past the leaf, but never hangs in mid-air. Tubes
  // retain fixed manufactured lengths; only their overlap and angle change.
  const stringers = [[.00, .00, .905, .084, .058], [.46, .790, .815, .066, .043], [.82, 1.470, .840, .049, .030]].map(([shut, open, length, w, depth], i) => {
    const joint = rig.hinge(`stair-stringer-${i}`, [h.x, h.y, z], door), part = rig.stock(joint);
    for (const side of [-1, 1]) {
      const ring = (y: number, width: number, d: number): P3[] => roundedLoop(width, d, .005, 1)
        .map(([u, v]) => [h.x + u, h.y + y, z + side * .372 + v]);
      part.loft([ring(0, w, depth), ring(length, w, depth), ring(length, w - .009, depth - .008), ring(length - .053, w - .009, depth - .008)], i ? J.steel : J.graphite, [0, 1, 0], true, false);
    }
    return { joint, shut, open };
  });
  // Parallel links unfold two handrails. Their end centres remain physically
  // attached through all phases, instead of switching a ladder mesh on/off.
  const rails = [-1, 1].map((sg) => {
    const x = h.x + .112, zz = z + sg * .428, length = .64, y0 = h.y + .676, y1 = h.y + 1.585;
    const posts = [y0, y1].map((y, i) => { const k = rig.hinge(`rail-${sg}-link-${i}`, [x, y, zz], door);
      const p = rig.stock(k); p.rod([x, y, zz], [x, y - length, zz], .015, J.machined, .015, 8);
      p.rod([x, y, zz - .017], [x, y, zz + .017], .026, J.graphite); return k; });
    const bar = rig.hinge(`rail-${sg}-grip`, [x, y0 - length, zz], door), p = rig.stock(bar);
    p.rail([[x + .010, y0 - length - .044, zz], [x, y0 - length, zz], [x, y1 - length, zz], [x + .011, y1 - length + .046, zz]], .024, J.spruce);
    return { posts, bar, x: x - h.x, y: y0 - length - h.y, length };
  });
  let last = NaN;
  const update = (opening: number) => {
    if (opening === last) return; last = opening;
    const unlock = ease(opening / .13), swing = ease((opening - .085) / .77), deploy = ease((opening - .44) / .56);
    door.position.set(h.x - SHIFT * unlock, h.y + .016 * unlock * (1 - swing), z);
    door.rotation.z = d.angle * swing;
    for (const v of steps) {
      v.joint.position.x = mix(v.inX, v.outX, deploy); v.joint.position.y = mix(v.inY, v.outY, deploy);
      v.joint.rotation.z = mix(-Math.PI / 2, -d.angle, deploy);
    }
    const top = steps[STEPS.length - 1].joint.position, lower = steps[STEPS.length - 2].joint.position;
    const vx = lower.x - top.x, vy = lower.y - top.y, length = Math.hypot(vx, vy), dx = vx / length, dy = vy / length;
    for (const rail of stringers) {
      const travel = mix(rail.shut, rail.open, deploy);
      // Half a tread beyond its hinge, on the underside (outboard when stowed).
      rail.joint.position.x = top.x - vx - dy * .060 + dx * travel;
      rail.joint.position.y = top.y - vy + dx * .060 + dy * travel;
      rail.joint.rotation.z = -Math.atan2(dx, dy);
    }
    const a = (Math.PI - d.angle) * ease((opening - .52) / .45);
    for (const r of rails) {
      for (const link of r.posts) link.rotation.z = a;
      r.bar.position.x = r.x + Math.sin(a) * r.length; r.bar.position.y = r.y + (1 - Math.cos(a)) * r.length;
    }
  };
  return { update, rails };
}

function wheel(b: JetStock, [x, y, z]: P3, w: number, r: number) {
  const lathe = (profile: number[][], col: number) => b.put(turnedSection(profile.map(([u, v]) => [u * w, v * r]), 28), col, [x, y, z]);
  // Both sidewalls crown into the tread; forged rims have a brake behind actual
  // holes between spokes, not a dark cylinder painted on the outside of a tyre.
  lathe([[-.45, .58], [-.505, .71], [-.49, .869], [-.35, .973], [-.20, 1], [.20, 1], [.35, .973], [.49, .869], [.505, .71], [.45, .58]], J.rubber);
  lathe([[-.49, .59], [-.53, .614], [-.51, .542], [-.44, .465], [.44, .465], [.51, .542], [.53, .614], [.49, .59]], J.machined);
  b.rod([x - w * .33, y, z], [x + w * .33, y, z], r * .50, J.graphite, r * .50, 18);
  for (const sg of [-1, 1]) {
    const px = x + sg * w * .465;
    b.rod([px, y, z], [px + sg * .019, y, z], r * .197, J.steel, r * .157, 14);
    for (let j = 0; j < 7; j++) {
      const a = 2 * Math.PI * j / 7;
      b.rod([px + sg * .008, y + Math.cos(a) * r * .16, z + Math.sin(a) * r * .16],
        [px - sg * .003, y + Math.cos(a + .11) * r * .49, z + Math.sin(a + .11) * r * .49], r * .052, J.machined, r * .067, 6);
    }
  }
}
export function grandJetGear(fixed: JetStock, rig: GrandJetRig) {
  const struts: THREE.Bone[] = [], wheels: THREE.Bone[] = [], bayDoors: { bone: THREE.Bone; sign: number }[] = [];
  const hatches: THREE.Bone[] = [];
  GEAR.forEach((w, i) => {
    const sg = Math.sign(w.x), name = ['nose', 'port-main', 'starboard-main'][i];
    const mount: P3 = [...w.trunnion];
    const axle: P3 = [w.x, w.r, w.z], leg = rig.hinge(`${name}-trunnion`, mount), b = rig.stock(leg);
    struts.push(leg);
    const mid: P3 = i ? [sg * 1.74, .78, 3.52] : [0, .70, -8.26];
    b.rod(mount, mid, i ? .092 : .074, J.machined, i ? .080 : .066, 12);
    b.rod(mid, axle, i ? .058 : .048, J.steel, i ? .055 : .045, 10);
    const links: P3[] = [[mid[0], mid[1] + .070, mid[2]], [mid[0], mid[1] - .072, mid[2] + .150], [axle[0], axle[1] + .098, axle[2]]];
    b.rail(links, .022, J.machined, 8);
    const axleWidth = i ? .168 : .205;
    b.rod([w.x - axleWidth, w.r, w.z], [w.x + axleWidth, w.r, w.z], i ? .058 : .045, J.steel, i ? .058 : .045, 10);
    const rolling = rig.hinge(`${name}-wheel`, axle, leg), tyre = rig.stock(rolling); wheels.push(rolling);
    if (i) wheel(tyre, axle, .230, w.r); else for (const k of [-1, 1]) wheel(tyre, [k * .118, w.r, w.z], .156, w.r);
    if (!i) {
      // The nose wheel folds forward into the lower nose; a real hatch in the
      // flight deck floor opens with the strut instead of a painted outline.
      const hatch = rig.hinge('nose-bay-hatch', [0, D.floorY - .014, -9.62]), leaf = rig.stock(hatch);
      leaf.box([0, D.floorY - .016, -9.22], [.86, .020, .80], J.shade);
      leaf.box([0, D.floorY - .030, -9.22], [.78, .016, .72], J.seal);
      hatches.push(hatch);
      return;
    }
    // Recess outside the pressure floor: a double leaf closes over the folded
    // wheel. The skirt returns into its well instead of sealing its mouth.
    const cx = sg * .61, cz = 3.60;
    const ring = (y: number, width: number, depth: number, r: number) => roundedLoop(width, depth, r, 4).map(([u, v]): P3 => [cx + u, y, cz + v]);
    fixed.loft([ring(1.212, 1.44, 1.92, .44), ring(1.045, 1.33, 1.74, .38), ring(0.992, 1.15, 1.36, .22),
      ring(1.002, 1.02, 1.20, .16), ring(1.470, .98, 1.14, .14)], J.shade, [0, -1, 0], false, false);
    for (const k of [-1, 1]) {
      const hx = cx + k * .50, y = 1.006;
      const door = rig.hinge(`${name}-bay-${k}`, [hx, y, cz]), cover = rig.stock(door);
      const plate = (py: number, scale: number): P3[] => roundedLoop(.492 * scale, 1.236 * scale, .070, 3).map(([u, v]) => [cx + k * .246 + u, py, cz + v]);
      cover.loft([plate(y - .016, .995), plate(y + .006, 1)], J.shade, [0, 1, 0]); bayDoors.push({ bone: door, sign: k });
    }
  });
  return { struts, wheels, bayDoors, hatches };
}
