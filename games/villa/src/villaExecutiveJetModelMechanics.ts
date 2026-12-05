import * as THREE from 'three';
import { ovalLoop, roundedLoop, turnedSection, type P3 } from './villaVehicleSections.js';
import { VILLA_EXECUTIVE_JET as D, VILLA_EXECUTIVE_JET_STEPS as STEPS, VILLA_EXECUTIVE_JET_GEAR as GEAR, executiveJetSkinX } from './villaExecutiveJetModelDatums.js';
import { J, ease, mix, type JetStock, type JetRig } from './villaExecutiveJetModelStock.js';

const SHIFT = .038;
export function executiveJetStair(fixed: JetStock, rig: JetRig, door: THREE.Bone) {
  const d = D.door, h = d.sill, z = d.z, c = Math.cos(d.angle), s = Math.sin(d.angle);
  const b = rig.stock(door);
  // Grip and lock recess match the curved exterior at the latch waterline.
  const px = -executiveJetSkinX(2.16, z);
  b.rod([px - .01, 2.155, z + .202], [px - .01, 2.155, z + .324], .026, J.seal, .026, 10);
  b.rail([[px - .011, 2.147, z + .194], [px - .038, 2.158, z + .221], [px - .038, 2.158, z + .306], [px - .01, 2.148, z + .330]], .012, J.machined);
  for (const dz of [-.28, .28]) fixed.rod([h.x, h.y, z + dz - .082], [h.x, h.y, z + dz + .082], .033, J.steel, .033, 12);
  const steps = STEPS.map((step, i) => {
    // Inverse of the open leaf frame. At the stop each tread TOP, not its
    // hinge or a proxy ramp, is exactly at the published boarding coordinate.
    const dx = step.x - h.x + SHIFT, dy = step.y - h.y;
    const outX = c * dx + s * dy, outY = -s * dx + c * dy;
    const inX = .131 + .007 * i, inY = (7 - i) * .205;
    const pivot: P3 = [h.x + inX, h.y + inY, z], joint = rig.hinge(`tread-${i + 1}`, pivot, door), part = rig.stock(joint);
    const [x, y] = pivot;
    part.box([x, y - .025, z], [step.depth, .045, step.width], J.graphite);
    part.box([x - step.depth / 2 + .010, y - .008, z], [.020, .015, step.width + .002], J.copper);
    // Grippy, recessed-depth tread lands; never raised beyond the support plane.
    for (const k of [-1, 0, 1]) part.box([x + k * .047, y - .002, z], [.031, .004, step.width - .039], J.seal);
    return { joint, inX, inY, outX, outY };
  });
  // All seven stowed pivots, and separately all seven deployed pivots, lie
  // on one line. Nest three real hollow channels on either side of that line:
  // the foot tread travels past the leaf, but never hangs in mid-air. Tubes
  // retain fixed manufactured lengths; only their overlap and angle change.
  const stringers = [[.00, .00, .805, .077, .053], [.44, .700, .730, .061, .040], [.79, 1.305, .750, .046, .028]].map(([shut, open, length, w, depth], i) => {
    const joint = rig.hinge(`stair-stringer-${i}`, [h.x, h.y, z], door), part = rig.stock(joint);
    for (const side of [-1, 1]) {
      const ring = (y: number, width: number, d: number): P3[] => roundedLoop(width, d, .005, 1)
        .map(([u, v]) => [h.x + u, h.y + y, z + side * .345 + v]);
      part.loft([ring(0, w, depth), ring(length, w, depth), ring(length, w - .008, depth - .007), ring(length - .049, w - .008, depth - .007)], i ? J.steel : J.graphite, [0, 1, 0], true, false);
    }
    return { joint, shut, open };
  });
  // Parallel links unfold two handrails. Their end centres remain physically
  // attached through all phases, instead of switching a ladder mesh on/off.
  const rails = [-1, 1].map((sg) => {
    const x = h.x + .106, zz = z + sg * .400, length = .58, y0 = h.y + .626, y1 = h.y + 1.461;
    const posts = [y0, y1].map((y, i) => { const k = rig.hinge(`rail-${sg}-link-${i}`, [x, y, zz], door);
      const p = rig.stock(k); p.rod([x, y, zz], [x, y - length, zz], .014, J.machined, .014, 8);
      p.rod([x, y, zz - .016], [x, y, zz + .016], .024, J.graphite); return k; });
    const bar = rig.hinge(`rail-${sg}-grip`, [x, y0 - length, zz], door), p = rig.stock(bar);
    p.rail([[x + .010, y0 - length - .041, zz], [x, y0 - length, zz], [x, y1 - length, zz], [x + .011, y1 - length + .043, zz]], .022, J.spruce);
    return { posts, bar, x: x - h.x, y: y0 - length - h.y, length };
  });
  let last = NaN;
  const update = (opening: number) => {
    if (opening === last) return; last = opening;
    const unlock = ease(opening / .13), swing = ease((opening - .085) / .77), deploy = ease((opening - .44) / .56);
    door.position.set(h.x - SHIFT * unlock, h.y + .015 * unlock * (1 - swing), z);
    door.rotation.z = d.angle * swing;
    for (const v of steps) {
      v.joint.position.x = mix(v.inX, v.outX, deploy); v.joint.position.y = mix(v.inY, v.outY, deploy);
      v.joint.rotation.z = mix(-Math.PI / 2, -d.angle, deploy);
    }
    const high = steps[6].joint.position, lower = steps[5].joint.position;
    const vx = lower.x - high.x, vy = lower.y - high.y, length = Math.hypot(vx, vy), dx = vx / length, dy = vy / length;
    for (const rail of stringers) {
      const travel = mix(rail.shut, rail.open, deploy);
      // Half a tread beyond its hinge, on the underside (outboard when stowed).
      rail.joint.position.x = high.x - vx - dy * .055 + dx * travel;
      rail.joint.position.y = high.y - vy + dx * .055 + dy * travel;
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
export function executiveJetGear(fixed: JetStock, rig: JetRig) {
  const struts: THREE.Bone[] = [], wheels: THREE.Bone[] = [], bayDoors: { bone: THREE.Bone; sign: number }[] = [];
  GEAR.forEach((w, i) => {
    const sg = Math.sign(w.x), name = ['nose', 'port-main', 'starboard-main'][i];
    const mount: P3 = [...w.trunnion];
    const axle: P3 = [w.x, w.r, w.z], leg = rig.hinge(`${name}-trunnion`, mount), b = rig.stock(leg);
    struts.push(leg);
    const mid: P3 = i ? [sg * 1.65, .69, 1.61] : [0, .627, -6.29];
    b.rod(mount, mid, i ? .085 : .068, J.machined, i ? .073 : .061, 12);
    b.rod(mid, axle, i ? .053 : .043, J.steel, i ? .051 : .04, 10);
    const links: P3[] = [[mid[0], mid[1] + .064, mid[2]], [mid[0], mid[1] - .065, mid[2] + .140], [axle[0], axle[1] + .092, axle[2]]];
    b.rail(links, .020, J.machined, 8);
    const axleWidth = i ? .155 : .189;
    b.rod([w.x - axleWidth, w.r, w.z], [w.x + axleWidth, w.r, w.z], i ? .053 : .041, J.steel, i ? .053 : .041, 10);
    const rolling = rig.hinge(`${name}-wheel`, axle, leg), tyre = rig.stock(rolling); wheels.push(rolling);
    if (i) wheel(tyre, axle, .208, w.r); else for (const k of [-1, 1]) wheel(tyre, [k * .106, w.r, w.z], .145, w.r);
    if (!i) return;
    // Recess outside the pressure floor: a double leaf closes over the folded
    // wheel. The skirt returns into its well instead of sealing its mouth.
    const cx = sg * .67, cz = 1.74;
    const ring = (y: number, width: number, depth: number, r: number) => roundedLoop(width, depth, r, 4).map(([u, v]): P3 => [cx + u, y, cz + v]);
    fixed.loft([ring(1.21, 1.35, 2.38, .46), ring(1.035, 1.23, 1.95, .39), ring(.976, 1.05, 1.30, .20), ring(.985, .926, 1.17, .15), ring(1.245, .890, 1.13, .13)], J.shade, [0, -1, 0], false, false);
    for (const k of [-1, 1]) {
      const hx = cx + k * .46, y = .989;
      const door = rig.hinge(`${name}-bay-${k}`, [hx, y, cz]), cover = rig.stock(door);
      const plate = (py: number, scale: number): P3[] => roundedLoop(.457 * scale, 1.154 * scale, .066, 3).map(([u, v]) => [cx + k * .228 + u, py, cz + v]);
      cover.loft([plate(y - .014, .995), plate(y + .006, 1)], J.shade, [0, 1, 0]); bayDoors.push({ bone: door, sign: k });
    }
  });
  return { struts, wheels, bayDoors };
}
