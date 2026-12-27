import type * as THREE from 'three';
import { coachLine } from './villaCoachwork.js';
import type { VillaModelBuilder } from './villaModel.js';
import { sectionLoft, type P2, type P3 } from './villaVehicleSections.js';

// A stepped five-clock binnacle. Lower the outer shoulders to follow the
// windshield sweep, leaving the central rev counter over the steering rim.
export const VILLA_DIALS = [-2, -1, 0, 1, 2].map(k => ({
  k, x: .41 + k * .104, y: .882 - k * k * .007, face: .572,
}));

export function buildVillaDials(inside: VillaModelBuilder, shell: THREE.Material, metal: THREE.Material, light: THREE.Material) {
  const seat: P2[] = [[-.262, .792], [.262, .792], [.247, .834], [.216, .847],
    [.087, .861], [-.087, .861], [-.216, .847], [-.247, .834]];
  inside.geometry(sectionLoft([.578, .665].map(z => seat.map(([x, y]): P3 => [.41 + x, y, z]))), shell);
  for (const { x, y, face } of VILLA_DIALS) {
    inside.cylinder(x, y, face + .024, .052, .052, .048, shell, [Math.PI / 2, 0, 0], 26);
    coachLine(inside, t => [x + .047 * Math.cos(2 * Math.PI * t), y + .047 * Math.sin(2 * Math.PI * t), face - .001],
      metal, .003, 28);
    inside.beam([x, y, face - .004], [x + .021, y + .029, face - .004], .002, light);
  }
}
