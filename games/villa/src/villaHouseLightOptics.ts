import * as THREE from 'three';
import { VILLA_CURTAIN_BAYS, type CurtainRoom } from './villaCurtains.js';
import type { VillaHomeState } from './villaHome.js';
import { VILLA_ENTRY_CIRCUIT, VILLA_LAMP_LIMITS } from './villaHouseLights.js';
import { VillaModelBuilder, villaMaterial } from './villaModel.js';
import { millSection } from './villaArchitecturalStock.js';

const warm = new THREE.Color('#ff974e'), white = new THREE.Color('#fff6ef');
/** Interpolate the authored warm-white fittings in linear light. At the
 * original 3200 K setting, bedside and utility optics keep their own tint. */
export function tintVillaLamp(base: THREE.Color, kelvin: number): THREE.Color {
  const { min, initial, max } = VILLA_LAMP_LIMITS.kelvin;
  return kelvin < initial ? base.lerp(warm, (initial - kelvin) / (initial - min))
    : kelvin > initial ? base.lerp(white, (kelvin - initial) / (max - initial)) : base;
}

// The centre of the opal underside, below the porch's folded oak slats.
export const VILLA_ENTRY_BULB = { x: 0, y: 2.802, z: 10.22 } as const;
const coveZ = (z: number) => z - Math.sign(z) * .245;
const coveWidth = (left: number, right: number) => right - left - .04;
const uniform = () => ({ value: new THREE.Vector4(0, 0, 0, 0) });
export function fitVillaHouseOptics(parent: THREE.Object3D) {
  const b = new VillaModelBuilder(parent, 'villa-hidden-uplights');
  const enamel = villaMaterial('#d9cbb2', .53, .23);
  enamel.name = 'villa-light / satin valance';
  const diffuser = (id: string) => {
    const m = villaMaterial('#e9dfca', .66);
    m.name = 'villa-diffuser/' + id;
    m.emissiveIntensity = 0;
    return m;
  };
  const lenses = { living: diffuser('living'), master: diffuser('master'), guest: diffuser('guest') };
  const houseBounce = { villaLivingCove: uniform(), villaMasterCove: uniform(), villaGuestCove: uniform() };
  const output = { living: houseBounce.villaLivingCove, master: houseBounce.villaMasterCove, guest: houseBounce.villaGuestCove };
  for (const [room, x0, x1, y, z] of VILLA_CURTAIN_BAYS) {
    // Bent metal returns hide the upward-facing strip from a seated eye.
    // The channel is carried on a rear web at the 3.30 m plaster soffit,
    // in front of the linen so neither moving cloth nor the rail clips it.
    const width = coveWidth(x0, x1);
    b.at((x0 + x1) * .5, y + 3.155, coveZ(z), z > 0 ? 0 : Math.PI, () => {
      b.geometry(millSection('x', width, [[-.052,.042],[-.052,.003],[-.043,-.006],[.054,-.006],
        [.064,.003],[.064,.146],[.053,.146],[.053,.008],[-.042,.008],[-.042,.042]]), enamel);
      b.geometry(millSection('x', width - .028, [[-.029,.008],[-.029,.015],[-.023,.019],
        [.023,.019],[.029,.015],[.029,.008]]), lenses[room]);
    });
  }
  const entry = diffuser('entry');
  const portico={opal:entry,flux:{value:new THREE.Color(0)}};
  const p = VILLA_ENTRY_BULB;
  b.at(p.x, p.y, p.z, 0, () => {
    b.geometry(millSection('x', 1.27, [[-.059,.006],[-.071,.014],[-.071,.054],
      [.071,.054],[.071,.014],[.059,.006],[.050,.006],[.050,.020],[-.050,.020],[-.050,.006]]), enamel);
    b.geometry(millSection('x', 1.24, [[-.050,.021],[-.050,.009],[-.043,.001],[0,-.002],
      [.043,.001],[.050,.009],[.050,.021]]), entry);
    for (const side of [-1, 1]) b.box(side * .627, .014, 0, .016, .017, .109, enamel, 0);
  });
  b.finish();
  const update = (home: VillaHomeState) => {
    const lights = home.lighting;
    const night = .055 + home.darkness * .945 + home.rain * .10;
    for (const id of ['living', 'master', 'guest'] as const) {
      const lens = lenses[id];
      const gain = home.lightLevels[id] * lights.indirectLevels[id] * night;
      const color = tintVillaLamp(lens.emissive.setHex(0xffcd94), lights.temperatures[id]);
      lens.emissiveIntensity = gain * 2.2;
      output[id].value.set(color.r * gain, color.g * gain, color.b * gain, home.curtainShade?.[id] ?? 0);
    }
    tintVillaLamp(entry.emissive.setHex(0xffd29a), lights.temperatures[VILLA_ENTRY_CIRCUIT]);
    entry.emissiveIntensity = home.lightLevels[VILLA_ENTRY_CIRCUIT] * lights.entryLevel * 3.2;
    portico.flux.value.copy(entry.emissive).multiplyScalar(entry.emissiveIntensity / 3.2);
  };
  return { houseBounce, update, portico };
}
export type VillaHouseBounce = ReturnType<typeof fitVillaHouseOptics>['houseBounce'];

// Inline the few finite spans in each suite. No uniform loop or additional
// texture read. Geometry and lighting agree even at the open balcony door.
function coveRegion(room: CurtainRoom, uniformName: string) {
  const bays = VILLA_CURTAIN_BAYS.filter(([id]) => id === room);
  const [, , , base, z] = bays[0];
  const value = (n: number) => n.toFixed(4);
  const nearest = (x: string, trim: boolean) => bays.map(([, left, right]) =>
    `(abs(${x} - (${value((left + right) / 2)})) - ${value((trim ? coveWidth(left, right) : right - left) / 2)})`)
    .reduce((a, b) => `min(${a},${b})`);
  // Project onto the actual window from the same sun basis used by the
  // daylight bake (-24, 26, 24). No direct sun enters a north-facing bay.
  const cast = z < 0 ? '' : `
    float reach = ${value(z)} - p.z;
    float hitX = p.x - reach;
    float hitY = p.y - ${value(base)} + reach * (26.0/24.0);
    float across = 1.0 - smoothstep(-.06,.06,${nearest('hitX', false)});
    float below = 1.0 - smoothstep(2.98,3.10,hitY);
    daylight.r *= 1.0 - .86 * source.a * villaRoomClimate.x * across * below * step(0.0,reach);`;
  return `
    vec4 source = ${uniformName};
    float depth = abs(p.z - (${value(coveZ(z))}));
    float lateral = max(0.0, ${nearest('p.x', true)});
    float height = max(0.0, ${value(base + 3.3)} - p.y);
    ${cast}
    float radial = depth * depth + lateral * lateral;
    daylight.g *= 1.0 - .54 * source.a / (1.0 + .045 * radial);
    float wash = .58 / (1.0 + 3.6 * radial + 19.0 * height * height);
    float reflected = .115 / (1.0 + .24 * (radial + height * height));
    return source.rgb * (wash + reflected);`;
}
/** A finite cove washes the plaster directly above its lip and returns a
 * broader, weaker term to fabrics below. It enters the physical material's
 * diffuse irradiance before floor contacts. No glow over the final image. */
export const VILLA_HOUSE_BOUNCE_GLSL = `
  uniform vec4 villaLivingCove, villaMasterCove, villaGuestCove;
  vec3 villaHouseBounce(vec3 p, inout vec3 daylight) {
    if (daylight.b < .5 || p.x > -2.0 || p.y > 7.0) return vec3(0.0);
    if (p.y < 3.5 && p.z > 0.0) { ${coveRegion('living', 'villaLivingCove')} }
    if (p.y >= 3.5 && p.x < -4.0) {
      if (p.z > 0.0) { ${coveRegion('master', 'villaMasterCove')} }
      if (p.z < -9.0) { ${coveRegion('guest', 'villaGuestCove')} }
    }
    return vec3(0.0);
  }
`;
