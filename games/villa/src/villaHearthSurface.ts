import * as THREE from 'three';
import { hearthPenumbra } from './villaEmberSurface.js';
import { installSurfaceFinish } from './villaSurfaceBounds.js';
import { HOUSE_PRINT, inkUV, type PrintTile } from './villaDomesticArt.js';

/** Use the exact charcoal and ash islands on the library sheet. Its appended
 * tea register changes the texture transform without changing the old UVs. */
function tileBounds(map: THREE.Texture, tile: PrintTile) {
  const a = new THREE.Vector2(...inkUV(tile,0,0)).applyMatrix3(map.matrix);
  const b = new THREE.Vector2(...inkUV(tile,1,1)).applyMatrix3(map.matrix);
  return { value: new THREE.Vector4(a.x,a.y,b.x,b.y) };
}

const coal = `
  #ifdef USE_MAP
    if (villaFire.y > .0) {
      vec3 p = cameraPosition - vViewPosition * mat3(viewMatrix);
      p.x -= villaFire.w;
      if (abs(p.x)<.93 && p.y>.212 && p.y<.59 && p.z>.01 && p.z<.69) {
        float heat = 0.;
        float breath = .58 + .27 * sin(21.*p.x + 14.*p.z + villaFire.x*22.)
                           + .15 * sin(50.*p.z - 12.*p.x - villaFire.x*39.);
        if (all(greaterThanEqual(vMapUv, villaChar.xy)) && all(lessThanEqual(vMapUv, villaChar.zw))) {
          // Bright edges follow the drawn splits in the bark. The sawn ends
          // and outer cinders keep their cooler brown-grey finish.
          float split = 1. - smoothstep(.012,.032,diffuseColor.r);
          float pockets = smoothstep(-.23,.93,sin(19.*p.x+41.*p.y) + .62*cos(37.*p.z+9.*p.x));
          heat = (.08 + 1.42*split) * (.14 + .86*pockets) * breath;
        } else if (all(greaterThanEqual(vMapUv, villaAsh.xy)) && all(lessThanEqual(vMapUv, villaAsh.zw))) {
          vec2 c = p.xz * vec2(32.,43.);
          float emberBand = sin(c.x*.78+3.*c.y) + .7*sin(c.y - 1.34*c.x);
          float bed = 1. - smoothstep(.18,.55,length(vec2(.76*p.x,2.6*(p.z-.351))));
          heat = bed * (.035 + .87*smoothstep(.83,1.46,emberBand)) * breath;
        }
        outgoingLight += vec3(1.36, .16*heat + .036, .008*heat) * heat * villaFire.y;
      }
    }
  #endif`;

const parquet = `
  if (villaFire.y > .0) {
    vec3 p = cameraPosition - vViewPosition * mat3(viewMatrix);
    float dx = p.x - villaFire.w;
    // Only the south-facing hearth mouth can reach this patch. The rug,
    // hearth stones and furniture remain real foreground blockers.
    if (abs(p.y) < .006 && abs(dx)<2.6 && p.z>.75 && p.z<4.4) {
      vec3 toEye = normalize(vViewPosition) * mat3(viewMatrix);
      vec3 ray = reflect(-toEye, normal * mat3(viewMatrix));
      vec3 toFire = vec3(.042*sin(villaFire.x*43.) - dx,.65+.033*sin(villaFire.x*91.),.382-p.z);
      float d = length(toFire);
      float lobe = clamp(dot(ray,toFire/d),.0,1.);
      float polish = .28*pow(lobe,14.) + .72*pow(lobe,59.);
      float edge = (1. - smoothstep(1.25,2.59,abs(dx))) * (1. - smoothstep(1.5,4.39,p.z));
      float grain = .54 + .46 * diffuseColor.r;
      outgoingLight += vec3(1.,.355,.101) * (.086 + .188*villaFire.z) *
        villaFire.y * polish * edge * grain / (.48 + .71*d*d);
    }
  }`;

/** Install after the surveyed lighting and room swatches. No extra reflective
 * camera, proxy floors, log decals, or new texture allocations. */
export function bindHearthSurfaces(scene: THREE.Scene, fire: THREE.IUniform<THREE.Vector4>) {
  const seen = new Set<THREE.MeshStandardMaterial>();
  scene.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh) || !(mesh.material instanceof THREE.MeshStandardMaterial)) return;
    const m = mesh.material;
    const oak = m.name === 'inside/quartered-oak';
    if (seen.has(m) || (!oak && m.map?.name !== 'house-impressions / library press')) return;
    seen.add(m);
    const previous = m.onBeforeCompile.bind(m), key = m.customProgramCacheKey();
    // In the dedicated relief pass the fuel and ash are already selected by
    // the second chart. Supply the live uniform once and skip the printed mask.
    const relief = m.name==='hearth/kinetic-embers' && m.normalMap!==null;
    const bounds = oak || relief ? '' : 'uniform vec4 villaChar, villaAsh;';
    installSurfaceFinish(m, (shader, renderer) => {
      previous(shader, renderer);
      shader.uniforms.villaFire = fire;
      if (!oak && !relief && m.map) {
        shader.uniforms.villaChar = tileBounds(m.map, HOUSE_PRINT.char);
        shader.uniforms.villaAsh = tileBounds(m.map, HOUSE_PRINT.ash);
      }
      shader.fragmentShader = shader.fragmentShader
        .replace('#include <common>', `#include <common>\nuniform vec4 villaFire;\n${bounds}`)
        .replace('#include <opaque_fragment>', `${oak ? parquet : relief ? '' : coal}\n#include <opaque_fragment>`);
      if (relief) shader.fragmentShader=hearthPenumbra(shader.fragmentShader);
    });
    m.customProgramCacheKey = () => key + (oak ? '|hearth-oak-v1' : relief ? '|hearth-field-v1' : '|hearth-coals-v1');
    m.needsUpdate = true;
  });
}
