import * as THREE from 'three';
import { VILLA_INDOOR_CONTACT_GRID as g, VILLA_INDOOR_FINE_GRID } from './villaInteriorContactGrid.js';
import { VILLA_BEDROOM_LAYOUT, VILLA_BED_FEET as feet, VILLA_STAND_FEET as pads } from './villaBedroomLayout.js';
import { VILLA_LIVING_SOFA as sofa } from './villaLivingLayout.js';

// Both projections start above the rug to keep the pile out of the occluders.
// At the very foot, restore this short missing contact directly on the wool.
const bedCentre = ({bed}: typeof VILLA_BEDROOM_LAYOUT[keyof typeof VILLA_BEDROOM_LAYOUT]) =>
  `vec4(${bed.x},${bed.z},${(bed.width / 2).toFixed(3)},${Math.cos(bed.yaw).toFixed(1)})`;
const cushionPitch = (sofa.width - .50) / sofa.cushions;
export const VILLA_RUG_CONTACT_GLSL = `
  if (vEstateSun.y > 3.6 && vEstateSun.y < 3.66 && vEstateSun.x < -15.) {
    vec4 bed = vEstateSun.z > -5. ? ${bedCentre(VILLA_BEDROOM_LAYOUT.master)} : ${bedCentre(VILLA_BEDROOM_LAYOUT.guest)};
    vec2 relativeBed = vEstateSun.xz - bed.xy;
    vec2 p = abs(relativeBed);
    float station = relativeBed.y * bed.w;
    float leg = station > 0. ? ${feet.head} : ${feet.foot};
    float foot = length(vec2(p.x - (bed.z - ${feet.inset}), station - leg));
    float rail = length(max(p - vec2(bed.z - .10, 1.69), vec2(0.)));
    vec2 drawer = abs(vec2(p.x-bed.z-.55,station-1.27));
    float shoe = length(drawer-vec2(${pads.x},${pads.z}));
    diffuseColor.rgb *= mix(.37, 1., smoothstep(.024, .089, shoe))
                      * mix(.31, 1., smoothstep(.045, .208, foot))
                      * mix(.74, 1., smoothstep(.02, .46, rail));
  } else if (vEstateSun.y > .0 && vEstateSun.y < .06) {
    vec2 p = vEstateSun.xz - vec2(${sofa.x.toFixed(3)}, ${sofa.z.toFixed(3)});
    vec2 chaise = p + vec2(${((sofa.cushions - 1) * cushionPitch / 2).toFixed(4)}, 1.04);
    float foot = min(length(abs(p) - vec2(${(sofa.width / 2 - .16).toFixed(3)}, .51)),
                     length(vec2(abs(chaise.x) - .29, chaise.y + .51)));
    float frame = min(length(max(abs(p) - vec2(${(sofa.width / 2 - .13).toFixed(3)}, .47), vec2(0.))),
                      length(max(abs(chaise) - vec2(${(cushionPitch / 2 - .08).toFixed(4)}, .49), vec2(0.))));
    diffuseColor.rgb *= mix(.32, 1., smoothstep(.035, .19, foot))
                      * mix(.71, 1., smoothstep(.04, .48, frame));
  }`;

export function createNeutralIndoorContacts(): THREE.DataTexture {
  const map = new THREE.DataTexture(Uint8Array.of(255, 255), 1, 1, THREE.RGFormat);
  map.name = 'villa/fixed-floor-irradiance-fallback';
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  return map;
}

export function createIndoorContacts(unpack: (src: Uint8Array, expected: number) => Uint8Array, packed: Uint8Array, fine = false): THREE.DataTexture {
  const grid = fine ? VILLA_INDOOR_FINE_GRID : g;
  const size = grid.w * grid.h, field = unpack(packed, size * 4), pixels = new Uint8Array(field.length);
  for (let f = 0; f < 2; f++) for (let i = 0; i < size; i++) {
    pixels[2 * (f * size + i)] = field[(f * 2) * size + i]!;
    pixels[2 * (f * size + i) + 1] = field[(f * 2 + 1) * size + i]!;
  }
  const map = new THREE.DataTexture(pixels, grid.w, grid.h * 2, THREE.RGFormat);
  map.name = fine ? 'villa/fine-floor-irradiance-and-sun' : 'villa/fixed-floor-irradiance-and-sun';
  map.minFilter = map.magFilter = THREE.LinearFilter;
  map.generateMipmaps = false;
  map.needsUpdate = true;
  return map;
}

export const VILLA_FLOOR_CONTACT_GLSL = `uniform sampler2D villaFloorContact;
 vec2 villaFixedFloor(vec3 p,float inRoom){
    if(inRoom<.5 || p.y>=7.1)return vec2(1.0);
    float level=p.y>=3.5?1.:0.,h=p.y-3.6*level;
    if(h<-.02 || h>.18)return vec2(1.0);
    vec2 u=(p.xz-vec2(${g.x0},${g.z0}))/vec2(${g.w * g.p},${g.h * g.p});
    if(any(lessThan(u,vec2(.001)))||any(greaterThan(u,vec2(.999))))return vec2(1.0);
    // Decay away from the receiver plane; no phantom shadow on high shelves,
    // moving leaves or the underside of the floor above. No lookup outdoors.
    return mix(texture2D(villaFloorContact,vec2(u.x,(level+u.y)*.5)).rg,vec2(1.0),smoothstep(.041,.18,h));
 }`;
