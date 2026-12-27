import type * as THREE from 'three';
import { turn } from './villaFurnitureForms.js';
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
    // Depth is relative to the existing face, towards the driver at -Z.
    // Sampled double bezel and stationary pivot, see assets-sources/prepare_villa_dials.py.
    const spin = (profile: P2[], stock: THREE.Material, sides: number) =>
      inside.geometry(turn(profile, sides), stock, [x, y, face], [Math.PI / 2, 0, 0]);
    spin([[0,0],[.0439,0],[.04545,-.00565]], shell, 28);
    spin([[.04545,-.00565],[.0469,-.00825]], metal, 28);
    spin([[.0469,-.00825],[.04915,-.00685]], shell, 28);
    spin([[.04915,-.00685],[.05128,-.00734],[.05175,-.00485]], metal, 28);
    spin([[.05175,-.00485],[.048,.048],[0,.048]], shell, 28);
    spin([[0,-.0085],[.00462,-.00536],[.00555,.0005]], metal, 12);
    inside.beam([x, y, face - .004], [x + .021, y + .029, face - .004], .002, light);
  }
}
