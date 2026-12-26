import * as THREE from 'three';
import { VILLA_POND } from './villaEstateLayout.js';
import { VILLA_STREAM, villaStreamSectionAt } from './villaStream.js';
import { CAST_SECONDS, type VillaLeisureState } from './villaLeisure.js';
import { LeisureCraft, ease, mix, speckledFish, turn } from './villaLeisureCraft.js';
import { teaGrip } from './villaTeaGrip.js';

const tip = new THREE.Vector3(0, -.015, -1.372);
function tackle(host: THREE.Group, stock: THREE.MeshStandardMaterial) {
  const rod = new LeisureCraft(host, 'leisure-fly-rod', stock);
  const graphite = 0x183938, gold = 0xd39d54, silver = 0xcfdbd2;
  rod.rod([0, 0, .25], [0, 0, -.17], .024, 0xba804e, .021, 14);
  rod.rod([0, 0, -.156], [0, 0, tip.z], .0145, graphite, .0038, 12);
  for (let j = 0; j < 8; j++) rod.ring([0, 0, .21 - .036 * j], .023, .001, 0x885136, [0, 0, 0]);
  for (const z of [.224, .095, -.087, -.163]) rod.ring([0, 0, z], .022, .0028, gold, [0, 0, 0]);
  for (const z of [-.28, -.67, -.967, -1.19, tip.z]) {
    const r = .016 + .008 * z;
    rod.rod([0, 0, z], [0, 0, z + .038], r, gold);
    rod.ring([0, -r - .007, z], .007, .0019, silver, [0, 0, 0], 10);
  }
  rod.rod([0, -.005, -.004], [0, -.068, -.019], .012, gold);
  rod.rod([-.031, -.085, -.024], [.031, -.085, -.024], .058, graphite, .058, 20);
  for (const side of [-1, 1]) {
    rod.ring([side * .032, -.085, -.024], .052, .006, gold, [0, Math.PI / 2, 0], 20);
    rod.ring([side * .032, -.085, -.024], .039, .006, silver, [0, Math.PI / 2, 0]);
  }
  rod.rod([0, -.085, -.079], [0, -.023, -.29], .0017, 0xe3dec0);
  const pole = rod.finish();
  // Keep the visitor's knitted cuff. Re-seat each finger around the 23 mm
  // cork instead of scaling down the hand and shortening the arm as well.
  const grip = teaGrip();
  grip.name = 'leisure-rod-grip';
  const skin = grip.geometry.getAttribute('position');
  for (let i = 0; i < skin.count; i++) {
    const x = skin.getX(i), y = skin.getY(i), z = skin.getZ(i);
    const r = Math.max(.001, Math.hypot(x, z));
    const at = Math.max(.0243, r - .016 * ease((.138 - r) / .075));
    skin.setXYZ(i, x * at / r, y, z * at / r);
  }
  grip.geometry.computeVertexNormals();
  grip.position.z = .105;
  grip.rotation.set(-Math.PI / 2, 0, -.84, 'ZXY');
  pole.add(grip);
  const crank = new LeisureCraft(pole, 'leisure-fly-reel', stock);
  crank.rod([0, 0, 0], [.016, .034, .016], .006, gold);
  crank.rod([.012, .034, .016], [.037, .034, .016], .009, graphite);
  const handle = crank.finish();
  handle.position.set(.032, -.085, -.024);
  const float = new LeisureCraft(host, 'leisure-float', stock);
  float.turned([0, 0, 0], [[0, -.066], [.012, -.059], [.035, -.024], [.034, .015], [.018, .047], [0, .055]],
    0xec6339, 0xffad38, 16);
  float.ring([0, .008, 0], .034, .004, 0xfff8da);
  float.rod([0, -.091, 0], [0, .164, 0], .006, graphite);
  float.rod([0, .076, 0], [0, .13, 0], .009, 0xfff9ca);
  float.rod([0, .126, 0], [0, .174, 0], .011, 0xff4528, .009);
  const fish = new LeisureCraft(host, 'leisure-river-fish', stock.clone());
  speckledFish(fish);
  return { pole, handle, bobber: float.finish(), catchFish: fish.finish(), scales: fish.stock };
}

function line(host: THREE.Group) {
  // A narrow tube remains visible on browsers where WebGL lineWidth is
  // fixed to one pixel. All sections share one persistent position buffer.
  const count = 14, facets = 5, indices: number[] = [];
  const g = new THREE.BufferGeometry();
  const p = new THREE.BufferAttribute(new Float32Array((count + 1) * facets * 3), 3);
  p.setUsage(THREE.DynamicDrawUsage);
  for (let i = 0; i < count; i++) for (let j = 0; j < facets; j++) {
    const a = i * facets + j, b = i * facets + (j + 1) % facets;
    indices.push(a, b, a + facets, a + facets, b, b + facets);
  }
  g.setAttribute('position', p);
  g.setIndex(indices);
  const thread = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xffeec1, side: THREE.DoubleSide }));
  thread.name = 'leisure-fishing-line';
  host.add(thread);
  const axis = new THREE.Vector3(), side = new THREE.Vector3(), up = new THREE.Vector3();
  return (start: THREE.Vector3, end: THREE.Vector3, slack: number) => {
    axis.subVectors(end, start).normalize();
    side.set(0, axis.z, -axis.y).normalize();
    up.crossVectors(axis, side);
    for (let i = 0; i <= count; i++) {
      const t = i / count, y = mix(start.y, end.y, t) - slack * 4 * t * (1 - t);
      for (let j = 0; j < facets; j++) {
        const a = turn * j / facets, r = Math.cos(a) * .0039, v = Math.sin(a) * .0039;
        p.setXYZ(i * facets + j, mix(start.x, end.x, t) + up.x * v, y + side.y * r + up.y * v,
          mix(start.z, end.z, t) + side.z * r + up.z * v);
      }
    }
    p.needsUpdate = true;
    g.computeBoundingSphere();
  };
}

export function fishingModel(host: THREE.Group, stock: THREE.MeshStandardMaterial) {
  const { pole, handle, bobber, catchFish, scales } = tackle(host, stock);
  const trace = line(host);
  const ring = new THREE.Mesh(new THREE.RingGeometry(.972, 1, 42),
    new THREE.MeshBasicMaterial({ color: 0xfff5d4, transparent: true, depthWrite: false }));
  ring.name = 'leisure-bite-rings';
  ring.rotation.x = -Math.PI / 2;
  host.add(ring);
  const other = ring.clone();
  host.add(other);
  const start = new THREE.Vector3(), eyelet = new THREE.Vector3(), jaw = new THREE.Vector3();
  return (s: VillaLeisureState) => {
    const spot = s.spot!, pond = spot.kind === 'pond';
    const wet = (pond ? VILLA_POND : VILLA_STREAM).waterY - spot.y;
    const { phase, age, clock } = s;
    const casting = phase === 'cast', bite = phase === 'bite', landing = phase === 'reel' || phase === 'caught';
    const release = phase === 'released' && age < 1.05;
    const hook = phase === 'reel' ? Math.sin(Math.PI * Math.min(1, age / .41)) : 0;
    const thrown = phase === 'wait' || bite || landing;
    const t = casting ? age / CAST_SECONDS : thrown ? 1 : 0;
    const arc = Math.sin(Math.PI * t), back = landing ? ease(s.reeled) : 0;
    const lift = landing ? ease(s.reeled * 2.4) : 0;
    const x = s.aim * (pond ? .39 : .215) + .076 * Math.sin(clock * 1.4);
    const z = pond ? -4.22 : villaStreamSectionAt(spot.x + x)!.z - spot.z;
    pole.position.set(.22, 1.071, -.574);
    pole.rotation.set(.292 + .46 * arc - .14 * t + .18 * lift + hook * .203, -.064 * s.aim + .015, 0, 'YXZ');
    handle.rotation.x = s.reeled * turn * 4;
    const dip = bite ? -.094 + .038 * Math.sin(clock * 19) : .009 * Math.sin(clock * 4);
    const flutter = Math.sin(clock * 12);
    bobber.position.set(mix(mix(.055, x, t), .018, back), mix(mix(.64, wet + dip, t) + .826 * arc + .065 * hook,
      1.217 + .012 * flutter, ease(back * 1.55)), mix(mix(-1.36, z, t), -.925, back));
    bobber.rotation.z = bite ? .36 * Math.sin(clock * 16) : .061 * Math.sin(clock * 3);
    start.copy(tip).applyQuaternion(pole.quaternion).add(pole.position);
    eyelet.set(0, .174, 0).applyQuaternion(bobber.quaternion).add(bobber.position);
    trace(start, eyelet, landing ? .016 : .061 + arc * .11);
    catchFish.visible = landing || release && age < .68;
    if (catchFish.visible) {
      scales.color.setHex(pond ? 0xffd687 : 0xffffff);
      catchFish.scale.set(pond ? 1.074 : 1, pond ? 1.314 : 1, 1);
    }
    if (release) {
      const f = Math.min(1, age / .68);
      const fromBank = ease(s.reeled);
      catchFish.position.set(mix(.018, x, f), mix(wet - .11, 1.01, fromBank * (1 - f)) +
        .328 * Math.sin(f * Math.PI), mix(z, -.925, fromBank * (1 - f)));
      catchFish.rotation.set(.12 * flutter, 1.1 * f, .9 - f * 1.92);
    } else if (landing) {
      catchFish.rotation.set(.14 * flutter, .21 * Math.sin(clock * 7), .12 + .928 * lift + .14 * flutter, 'YXZ');
      jaw.set(.161 * catchFish.scale.x, 0, 0).applyQuaternion(catchFish.quaternion);
      catchFish.position.set(0, -.09, 0).applyQuaternion(bobber.quaternion).add(bobber.position).sub(jaw);
    }
    const ripple = phase === 'wait' && age < .92 || bite || landing && back < .12 || release && age > .586;
    ring.visible = other.visible = ripple;
    if (ripple) {
      for (const r of [ring, other]) {
        const u = (age * (bite ? 1.72 : 1.15) + (r === ring ? 0 : .5)) % 1;
        r.position.set(release ? x : bobber.position.x, wet + .021, release ? z : bobber.position.z);
        r.scale.setScalar(.062 + (bite ? .38 : .268) * u);
      }
      ring.material.opacity = bite ? .78 : .43;
    }
  };
}
