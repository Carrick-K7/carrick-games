import * as THREE from 'three';
import { LeisureCraft, type Point, turn } from './villaLeisureCraft.js';
import { golfHeight } from './villaGolfCourse.js';
import type { VillaGolfState } from './villaGolf.js';

type Section = [x: number, y: number, z: number, rx: number, rz: number];
const v = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const forest = 0x194e49, sea = 0x357669, ivory = 0xfff4d5, tan = 0xe4aa84;
const dark = 0x22292a, honey = 0xca9451, amber = 0x995d43, glove = 0xf7edd7;
const stone = 0xb6a883, cotton = 0xf2e5bf;
const shaftDirection = v(-.49, .943, -.086).normalize();
export const golfGripPoint = (t: number): Point => [-.044 - .49 * t, .037 + .943 * t, -.041 - .086 * t];

/** Tailored cross sections. Keep the oval contours continuous over the
 * bent knees, neckline and sleeves, with deliberate folds at the seams. */
function profile(b: LeisureCraft, rows: Section[], low: number, high: number, sides = 16) {
  const p: number[] = [], indices: number[] = [];
  for (let i = 0; i < rows.length; i++) {
    const [x, y, z, rx, rz] = rows[i];
    for (let j = 0; j < sides; j++) {
      const a = turn * j / sides;
      p.push(x + rx * Math.cos(a), y, z - rz * Math.sin(a));
      if (!i) continue;
      const k = i * sides + j, next = i * sides + (j + 1) % sides;
      indices.push(k - sides, next - sides, k, next - sides, next, k);
    }
  }
  const last = (rows.length - 1) * sides;
  for (let j = 1; j + 1 < sides; j++) indices.push(0, j + 1, j, last, last + j, last + j + 1);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  b.shape(g, [0, 0, 0], low, undefined, high);
}

function trousers(parent: THREE.Group, stock: THREE.MeshStandardMaterial, side: number) {
  const b = new LeisureCraft(parent, side < 0 ? 'golf/trail-leg' : 'golf/lead-leg', stock);
  const z = .212 * side;
  profile(b, [
    [.021, .007, 0, .139, .052], [.021, .023, 0, .144, .059],
    [.025, .039, 0, .142, .061], [.036, .046, 0, .124, .057],
  ], dark, 0x84745b);
  profile(b, [
    [.026, .034, 0, .144, .059], [.024, .053, 0, .141, .06], [.024, .073, 0, .124, .055],
    [-.011, .089, 0, .094, .048], [-.035, .117, 0, .067, .046], [-.04, .122, 0, .052, .044],
  ], 0xc9c8bc, ivory);
  b.oval([-.082, .074, 0], [.036, .033, .047], forest);
  for (let i = 0; i < 4; i++) {
    const x = i * .016;
    b.rod([x, .106 - .005 * i, -.029], [x + .012, .105 - .005 * i, .028], .003, ivory, .003, 5);
  }
  for (const sign of [-1, 1]) {
    b.tube([[.059, .048, sign * .059], [.014, .067, sign * .059], [-.037, .084, sign * .048]], .005, forest, 4);
  }
  const knee = -.034 * side, hip = -.112 * side;
  profile(b, [
    [-.042, .086, 0, .053, .043], [-.035, .127, 0, .073, .061],
    [-.035, .139, 0, .076, .065], [-.031, .153, 0, .067, .062],
    [-.027, .173, 0, .078, .066], [-.017, .186, 0, .069, .062],
    [-.019, .288, knee * .4, .08, .067], [.009, .427, knee, .069, .068],
    [.018, .468, knee, .086, .071], [.012, .486, knee, .079, .071],
    [.015, .504, knee, .085, .077], [-.045, .681, (hip + knee) / 2, .097, .086],
    [-.098, .81, hip, .125, .093], [-.104, .868, hip, .132, .091],
    [-.096, .935, hip, .118, .08],
  ], stone, cotton);
  b.tube([[-.034, .18, .064 * side], [.008, .442, knee + .069 * side],
    [-.042, .68, .014 * side], [-.085, .92, hip + .083 * side]], .0019, 0xb8aa87);
  const leg = b.finish();
  leg.position.set(-.894, 0, -.156 + z);
  return leg;
}

function upperBody(parent: THREE.Group, stock: THREE.MeshStandardMaterial) {
  const b = new LeisureCraft(parent, 'golf/polo', stock);
  profile(b, [
    [-.003, -.151, 0, .114, .112], [-.019, -.092, 0, .138, .168],
    [-.012, -.031, 0, .126, .171], [0, .011, 0, .116, .157],
  ], stone, cotton);
  profile(b, [[-.006, -.027, 0, .134, .174], [.002, .014, 0, .125, .161]], 0x452e26, 0x603c27);
  b.shape(new THREE.BoxGeometry(.009, .037, .056), [.127, -.005, 0], 0xe1bf80);
  for (const side of [-1, 1]) {
    b.rod([.016, -.034, side * .175], [.022, .027, side * .163], .008, cotton);
    b.rod([.021, -.104, side * .167], [.091, -.032, side * .133], .003, 0x937758);
  }
  profile(b, [
    [.008, .004, 0, .119, .153], [.016, .032, 0, .137, .169], [.018, .057, 0, .139, .175],
    [.032, .074, 0, .128, .16], [.039, .083, 0, .133, .164], [.063, .122, 0, .124, .156],
    [.098, .212, 0, .124, .157], [.142, .309, 0, .141, .185], [.181, .395, 0, .144, .212],
    [.185, .444, 0, .133, .2], [.184, .48, 0, .107, .153], [.196, .508, 0, .071, .077],
  ], 0x133c37, sea, 22);
  b.rod([.187, .483, 0], [.278, .566, 0], .064, amber, .059, 14);
  b.oval([.206, .494, 0], [.092, .041, .103], forest, [0, 0, -.49]);
  for (const side of [-1, 1]) {
    b.tube([[.163, .526, side * .047], [.235, .481, side * .108], [.311, .391, side * .052]], .019, sea);
    b.tube([[.159, .541, side * .047], [.247, .492, side * .109], [.325, .389, side * .05]], .003, ivory);
  }
  b.rod([.319, .421, 0], [.268, .293, 0], .015, forest);
  for (const y of [.374, .347, .32]) b.oval([.304 - (.374 - y) * .42, y, 0], [.0055, .0055, .0055], ivory, undefined, undefined, 6);
  return b.finish();
}

function face(parent: THREE.Group, stock: THREE.MeshStandardMaterial) {
  const b = new LeisureCraft(parent, 'golf/visor', stock);
  profile(b, [
    [.037, -.117, 0, .039, .034], [.028, -.101, 0, .063, .048], [.011, -.06, 0, .081, .063],
    [.005, -.014, 0, .093, .078], [.001, .032, 0, .096, .078], [-.008, .08, 0, .088, .071],
  ], 0xb57552, 0xefbb90);
  b.oval([-.033, .024, 0], [.082, .101, .086], 0x322821, undefined, 0x554133, 18);
  b.oval([.095, -.023, 0], [.02, .028, .015], tan, [0, 0, .32], 0xf4bd98);
  b.tube([[.087, -.064, -.021], [.091, -.065, 0], [.087, -.064, .021]], .0028, 0x8d4336);
  for (const side of [-1, 1]) {
    b.oval([-.019, -.017, .08 * side], [.02, .027, .012], 0xbc7b5a, undefined, tan);
    b.oval([-.018, -.018, .089 * side], [.011, .015, .004], amber);
    b.oval([.091, .004, side * .041], [.013, .026, .043], dark, [0, side * .45, -.073], 0x253f44, 16);
    b.rod([.079, .012, .071 * side], [-.035, .011, .088 * side], .005, dark);
    b.rod([.056, .012, .078 * side], [.03, .012, .083 * side], .0055, honey);
  }
  b.rod([.102, .012, -.017], [.102, .012, .017], .005, dark);
  // Structured cotton cap with a low curved peak and double welt.
  profile(b, [
    [-.004, .041, 0, .111, .091], [-.003, .052, 0, .114, .095], [-.005, .083, 0, .11, .091],
    [-.014, .114, 0, .091, .08], [-.017, .137, 0, .058, .054], [-.019, .146, 0, .017, .012],
  ], 0xd5d0b9, ivory, 22);
  b.oval([.108, .046, 0], [.094, .008, .097], forest, [0, 0, -.105], ivory, 22);
  b.oval([-.019, .148, 0], [.013, .007, .013], forest);
  b.oval([.018, .078, -.091], [.017, .013, .003], forest);
  b.rod([.013, .078, -.095], [.031, .086, -.09], .0027, honey);
  const head = b.finish();
  head.position.set(.294, .602, 0);
  return head;
}

function arm(parent: THREE.Group, stock: THREE.MeshStandardMaterial, side: number) {
  const label = side < 0 ? 'trail' : 'lead';
  const b = new LeisureCraft(parent, 'golf/' + label + '-sleeve', stock);
  profile(b, [
    [0, -.068, 0, .014, .019], [0, -.049, 0, .058, .053], [0, 0, 0, .077, .078],
    [0, .065, 0, .072, .077], [0, .17, 0, .069, .072], [0, .192, 0, .074, .071],
  ], sea, forest);
  b.rod([0, .179, 0], [0, .185, 0], .074, ivory, .074, 16);
  b.rod([0, .187, 0], [0, .19, 0], .074, honey, .074, 16);
  profile(b, [[0, .184, 0, .053, .051], [0, .222, 0, .052, .052], [0, .285, 0, .042, .043], [0, .319, 0, .039, .038]], amber, tan);
  const f = new LeisureCraft(parent, 'golf/' + label + '-forearm', stock);
  f.oval([0, 0, 0], [.043, .044, .043], amber, undefined, tan);
  profile(f, [[0, 0, 0, .039, .039], [0, .052, 0, .048, .047], [0, .099, 0, .048, .048],
    [0, .174, 0, .037, .036], [0, .256, 0, .031, .028], [0, .302, 0, .034, .027]], tan, 0xd79570);
  if (side > 0) {
    f.rod([0, .254, 0], [0, .304, 0], .035, glove, .036, 16);
    f.ring([0, .265, 0], .035, .0029, forest);
  } else {
    f.rod([0, .239, 0], [0, .264, 0], .033, dark, .033, 16);
    f.oval([0, .251, -.031], [.019, .018, .008], honey);
    f.oval([0, .251, -.035], [.016, .016, .006], dark);
  }
  return { upper: b.finish(), lower: f.finish() };
}

/** The upper hand wears an ivory glove. Finger rows encircle the actual
 * 28 mm grip in shaft space. Both wrists turn with the leather, while the
 * two articulated arms are solved from their separate shoulder sockets. */
function grip(base: THREE.Group, stock: THREE.MeshStandardMaterial, side: number) {
  const lead = side > 0, tint = lead ? glove : tan, shade = lead ? 0xcac9bc : amber;
  const b = new LeisureCraft(base, lead ? 'golf/lead-glove' : 'golf/trail-hand', stock);
  const wrist = v(-.061, .033, .043 * side);
  b.oval([-.037, .008, .024 * side], [.038, .048, .026], shade, [.04, .47 * side, .48], tint, 16);
  b.oval(wrist.toArray(), [.034, .031, .029], shade, undefined, tint);
  b.oval([.002, .004, .028 * side], [.028, .039, .017], shade, undefined, tint);
  for (let i = 0; i < 4; i++) {
    const y = -.029 + i * .0186;
    const path: Point[] = [[-.012, y + .006, side * .028], [.008, y + .001, side * .024],
      [.021, y, side * .012], [.024, y, -.002 * side], [.019, y, -.015 * side], [.004, y + .005, -.024 * side]];
    b.tube(path, .0097 - i * .00035, tint, 11);
    b.oval(path[5], [.009, .008, .009], tint, undefined, undefined, 8);
  }
  b.tube([[-.049, .023, side * .022], [-.032, .021, -.007 * side], [-.025, 0, -.021 * side],
    [-.018, -.021, -.026 * side], [-.007, -.032, -.026 * side]], .0116, tint);
  b.oval([-.007, -.032, -.026 * side], [.012, .012, .011], tint);
  if (lead) {
    b.oval([-.021, .007, .047], [.022, .023, .004], 0xdfded1);
    b.oval([-.019, .007, .051], [.011, .012, .002], forest);
  } else b.oval([-.006, -.03, .036], [.006, .008, .0015], 0xf6cab0);
  const hand = b.finish();
  hand.position.set(...golfGripPoint(lead ? .955 : .862));
  hand.quaternion.setFromUnitVectors(v(0, 1), shaftDirection);
  return { hand, wrist: wrist.applyQuaternion(hand.quaternion).add(hand.position) };
}

const along = v(0, 1);
function fitLimb(part: THREE.Group, a: THREE.Vector3, b: THREE.Vector3, rest: number, axis: THREE.Vector3) {
  axis.subVectors(b, a);
  part.position.copy(a);
  part.scale.y = axis.length() / rest;
  part.quaternion.setFromUnitVectors(along, axis.normalize());
}

export function createGolfPlayer(club: THREE.Group, pivot: THREE.Group, base: THREE.Group) {
  const stock = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .78 });
  stock.name = 'golf/cotton-and-leather';
  const player = new THREE.Group();
  player.name = 'golf/player';
  club.add(player);
  const polo = upperBody(player, stock), cap = face(polo, stock);
  const arms = [-1, 1].map(side => ({
    side, ...arm(player, stock, side), ...grip(base, stock, side), leg: trousers(player, stock, side),
  }));
  const ground = new THREE.Mesh(new THREE.CircleGeometry(1, 24),
    new THREE.MeshBasicMaterial({ color: 0x162f24, opacity: .24, depthWrite: false, transparent: true }));
  ground.name = 'golf/player-contact';
  ground.rotation.x = -Math.PI / 2;
  ground.scale.set(.232, .375, 1);
  player.add(ground);
  const shoulder = v(), elbow = v(), wrist = v(), axis = v(), bend = v();
  const shoulderLength = .319, forearmLength = .302;
  const rest = v(...golfGripPoint(.929));
  let lastX = NaN, lastZ = NaN, lastHeading = NaN;
  return (s: VillaGolfState, angle: number, gap: number) => {
    // Plant both feet for the full swing, including when the club draws
    // away from the ball. Re-sample the turf only after a new aim/lie.
    if (lastX !== s.origin.x || lastZ !== s.origin.z || lastHeading !== s.heading) {
      const sin = Math.sin(s.heading), cos = Math.cos(s.heading);
      const level = (x: number, z: number) => golfHeight({
        x: club.position.x + cos * x + sin * z, z: club.position.z + cos * z - sin * x,
      }) - club.position.y;
      for (const { leg } of arms) {
        const dy = level(leg.position.x, leg.position.z);
        leg.position.y = dy - .006;
        leg.scale.y = 1 - dy / .935;
      }
      ground.position.set(-.899, level(-.899, -.156) + .002, -.156);
      lastX = s.origin.x; lastZ = s.origin.z; lastHeading = s.heading;
    }
    const pull = Math.sin(angle);
    // Only the hands travel through this short arc. The long shaft swings
    // through the larger arc about them. Keep the heel off the turf while
    // returning the striking face to the exact impact datum.
    pivot.position.set(rest.x - .038 * pull * pull, rest.y + .074 * pull + .117 * pull * pull,
      rest.z - gap - .206 * pull);
    pivot.rotation.x = angle;
    polo.position.set(-.986, .944, -.158 - .026 * pull);
    polo.rotation.set(-.05 * pull, .49 * pull, -.029, 'YXZ');
    cap.rotation.set(0, -.38 * pull - .069, -.781 + .085 * pull, 'YXZ');
    for (const arm of arms) {
      const side = arm.side;
      shoulder.set(.169, .435, .169 * side).applyQuaternion(polo.quaternion).add(polo.position);
      wrist.copy(arm.wrist).add(base.position).applyQuaternion(pivot.quaternion).add(pivot.position);
      // Solve the elbow from the two bone lengths. The outer elbow plane
      // keeps the wrists together without folding both arms into the chest.
      axis.subVectors(wrist, shoulder);
      const d = axis.length();
      axis.normalize();
      const alongBone = (d * d + shoulderLength ** 2 - forearmLength ** 2) / (2 * d);
      const radius = Math.sqrt(Math.max(.0001, shoulderLength ** 2 - alongBone ** 2));
      bend.set(-.94, -.54, .77 * side);
      bend.addScaledVector(axis, -bend.dot(axis)).normalize();
      elbow.copy(shoulder).addScaledVector(axis, alongBone).addScaledVector(bend, radius);
      fitLimb(arm.upper, shoulder, elbow, shoulderLength, axis);
      fitLimb(arm.lower, elbow, wrist, forearmLength, axis);
    }
  };
}
