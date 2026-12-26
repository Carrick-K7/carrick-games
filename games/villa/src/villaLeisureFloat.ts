import * as THREE from 'three';
import { floatHeight, type VillaLeisureState } from './villaLeisure.js';
import { LeisureCraft, turn } from './villaLeisureCraft.js';

/** Heat-sealed air chambers. Keep the middle cylindrical up to the rounded
 * welded end, rather than scaling an ellipsoid into a pointed hull. */
function chamber(length: number, width: number, height: number) {
  const g = new THREE.SphereGeometry(1, 16, 10), p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const u = p.getY(i), y = Math.abs(u) < .001 ? 0 : (length - width) * Math.sign(u);
    p.setXYZ(i, p.getX(i) * width, y + u * width, p.getZ(i) * height);
  }
  g.rotateX(Math.PI / 2).computeVertexNormals();
  return g;
}

export function floatModel(host: THREE.Group, stock: THREE.MeshStandardMaterial) {
  const b = new LeisureCraft(host, 'leisure-pool-raft', stock);
  const cream = 0xffefc5, spa = 0x63bdaa, seam = 0x236665;
  for (let i = 0; i < 5; i++) {
    b.shape(chamber(.932, .087, .089), [(i - 2) * .164, .044, 0], seam, undefined, i % 2 ? spa : cream);
  }
  for (const side of [-1, 1]) {
    const x = .44 * side;
    b.shape(chamber(.985, .112, .116), [x, .077, 0], seam, undefined, 0x53b6ad);
    for (const z of [-.81, -.775, .43, .467]) {
      b.ring([x, .077, z], .114, .0044, cream, [0, 0, 0]);
    }
    for (const p of [-.25, .16]) b.oval([x, .191, p], [.046, .007, .036], seam);
    b.tube([[x, .187, -.25], [x, .247, -.21], [x, .259, -.11], [x, .259, .07],
      [x, .242, .135], [x, .187, .16]], .014, cream);
  }
  const bolster = chamber(.413, .146, .133).rotateY(Math.PI / 2);
  b.shape(bolster, [0, .189, .823], 0xe7aa6c, undefined, cream);
  b.shape(chamber(.41, .089, .081).rotateY(Math.PI / 2), [0, .081, -.912], 0x27716f, undefined, spa);
  // Brass inflation valve and two colour bands on the toe roll.
  b.rod([-.337, .15, -.907], [-.337, .176, -.907], .035, 0x8b6037);
  b.ring([-.337, .175, -.907], .027, .006, 0xfad191);
  for (const x of [-.228, -.197, .197, .228]) b.ring([x, .081, -.912], .086, .004, cream, [0, Math.PI / 2, 0]);
  // A recessed holder keeps the citrus cup level beside the right hand.
  const cx = .415, cz = -.53;
  b.turned([cx, .174, cz], [[0, 0], [.093, 0], [.088, .033], [.058, .033], [.048, .012]], seam);
  b.turned([cx, .185, cz], [[0, 0], [.045, 0], [.057, .141], [.05, .14], [.047, .123], [0, .123]],
    0xcc6b36, 0xffe79b);
  b.ring([cx, .327, cz], .053, .004, cream);
  b.rod([cx + .018, .31, cz], [cx - .026, .447, cz - .022], .005, 0xfffcda);
  b.oval([cx + .033, .329, cz], [.032, .032, .005], 0xffd647, [0, .42, .06]);
  b.ring([cx + .033, .329, cz], .032, .004, 0xe88d34, [0, .42, .06]);
  const raft = b.finish();

  const wakes = [0, 1].map(() => {
    const wake = new THREE.Mesh(new THREE.RingGeometry(.972, 1, 54),
      new THREE.MeshBasicMaterial({ color: 0xf8ffeb, transparent: true, depthWrite: false }));
    wake.name = 'leisure-raft-wake';
    wake.rotation.x = -Math.PI / 2;
    host.add(wake);
    return wake;
  });
  return (s: VillaLeisureState) => {
    const r = s.raft, h = floatHeight(s), t = s.clock;
    host.position.set(r.x, h, r.z);
    host.rotation.y = r.yaw;
    raft.rotation.x = Math.sin(t * 1.68) * .011;
    raft.rotation.z = .009 * Math.sin(t * 1.47);
    const speed = Math.min(1, Math.hypot(r.vx, r.vz));
    for (let i = 0; i < 2; i++) {
      const wake = wakes[i], k = (t * .77 + i / 2) % 1;
      wake.visible = speed > .07;
      wake.position.y = .024 - .009 * Math.sin(t * 1.68);
      wake.scale.set(.62 + .096 * k, 1.045 + .079 * k, 1);
      wake.material.opacity = .59 * Math.sin(turn * .5 * k) * speed;
    }
  };
}
