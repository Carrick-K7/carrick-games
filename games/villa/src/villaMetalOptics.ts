// ANGLE on D3D11 implements even an explicit shadow LOD with SampleCmp.
// Spell out the fixed footprint so no comparison depends on derivatives
// in a variable loop. Keep i, j, k order and one running accumulator.
const grid = [-2, -1, 0, 1, 2];
const footprint = grid.flatMap(x => grid.map(y =>
  `villaJointTap(depth, c, size, bias, radius, slope, vec2(${x}., ${y}.), ratio);`,
)).join('\n  ');
const samples = grid.map(k =>
  `ratio += w * textureLod(depth, vec3(c.xy + offset, z + ${k}. * 0.000067), 0.);`,
).join('\n  ');

/** The live shadow field is much coarser than the shoulders of a sash.
 * Keep the sun and every caster. Sample its depth with a fixed, symmetric
 * footprint on polished millwork, where a rotating per-pixel footprint
 * breaks up a fine line of reflected light. */
export const VILLA_METAL_SHADOW=`
#if defined(USE_SHADOWMAP) && defined(SHADOWMAP_TYPE_PCF) && NUM_DIR_LIGHT_SHADOWS > 0
void villaJointTap(sampler2DShadow depth, vec3 c, vec2 size, float bias, float radius, vec2 slope, vec2 xy, inout float ratio) {
  vec2 offset=xy*radius*0.48/size;
  float w=(3.-abs(xy.x))*(3.-abs(xy.y));
  float z=c.z+bias+clamp(dot(slope,offset),-.0003,.0003);
  ${samples}
}
float villaJointLight(sampler2DShadow depth, vec2 size, float amount, float bias, float radius, vec4 coord) {
  vec3 c=coord.xyz/coord.w;
  // Receiver-plane correction keeps the contact close to an angled face.
  // Use a flat footprint when the projected Jacobian is nearly singular.
  vec3 ax=dFdx(c),ay=dFdy(c);
  float area=ax.x*ay.y-ay.x*ax.y;
  vec2 slope=abs(area)>1.e-14?vec2(ay.y*ax.z-ax.y*ay.z,ax.x*ay.z-ay.x*ax.z)/area:vec2(0.);
  if(any(lessThan(c,vec3(0.)))||any(greaterThan(c,vec3(1.))))return 1.;
  // Tent integral 9 x 9. Five depth comparisons spaced ~8 mm apart
  // across a single projected shadow texel (119.5 m camera depth).
  float ratio=0.;
  ${footprint}
  return mix(1.,ratio/405.,amount);
}
#else
#define villaJointLight getShadow
#endif
`;

export function filterVillaMetalLight(source:string){
  const include='#include <shadowmap_pars_fragment>';
  return source.replace(include,include+'\n'+VILLA_METAL_SHADOW)
    .replace('getShadow( directionalShadowMap[','villaJointLight( directionalShadowMap[');
}
