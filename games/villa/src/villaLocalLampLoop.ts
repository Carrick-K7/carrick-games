import type { IUniform } from 'three';

/** On the live sun pass, expanding the complete physical lighting calculation
 * once per local bulb costs seconds of cold driver compilation. WebGL2 can
 * index a plain uniform array. Keep Three's exact order/BRDF and every lamp;
 * keep its original constant-index code whenever point-shadow samplers exist.
 * On a positively identified software renderer the unshadowed survey pass can
 * also skip RE_Direct where Three computed exactly zero incident RGB. There
 * is no distance/brightness threshold, and neither lamp slots nor BRDF change. */
export function villaLocalLampLoop(chunk: string, softwareSurvey = false): string {
  const head = chunk.indexOf('#if ( NUM_POINT_LIGHTS > 0 ) && defined( RE_Direct )');
  const start = chunk.indexOf('#pragma unroll_loop_start', head), marker = '#pragma unroll_loop_end';
  const end = chunk.indexOf(marker, start), next = chunk.indexOf('#if ( NUM_SPOT_LIGHTS', head);
  if (head < 0 || start < head || end < start || next < end) return chunk;
  const original = chunk.slice(start, end + marker.length);
  const header = 'for ( int i = 0; i < NUM_POINT_LIGHTS; i ++ ) {';
  const shadow = original.indexOf('#if defined( USE_SHADOWMAP )'), close = original.indexOf('#endif', shadow);
  if (!original.includes(header) || !original.includes('pointLight = pointLights[ i ];') || !original.includes('RE_Direct( directLight,') ||
      shadow < 0 || close < shadow || !original.slice(shadow, close).includes('getPointShadow(')) return chunk;
  const plain = original.slice(0, shadow) + original.slice(close + '#endif'.length);
  const loop = plain.replace('#pragma unroll_loop_start', '').replace(header,
    'for ( int i = 0; i < min( NUM_POINT_LIGHTS, villaLocalLightCount ); ++i ) {').replace(marker, '');
  const survey = softwareSurvey ? '#elif !defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS == 0\n' +
    loop.replace('RE_Direct( directLight,', 'if ( directLight.visible ) RE_Direct( directLight,') + '\n' : '';
  return chunk.slice(0, start) + '#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && NUM_POINT_LIGHT_SHADOWS == 0\n' +
    loop + '\n' + survey + '#else\n' + original + '\n#endif\n' + chunk.slice(end + marker.length);
}

/** Three binds `pointLights.value` to the actual camera's light state AFTER
 * onBeforeCompile, and can rebind it for another pass. Do not snapshot the
 * empty template, infer the count from a room, or truncate dim/off slots. */
export function villaLocalLampCount(points: IUniform<ArrayLike<unknown>> | undefined): IUniform<number> {
  return { get value() { return points?.value?.length ?? 0; } };
}

/** The room's six lamp centres describe illuminance several metres from
 * the diffuser. On its own metal or the plaster ten centimetres above it
 * the inverse-square point is inside a shade. Bound the incident term as
 * a finite luminous aperture, with little upward spill behind its plate.
 * Direct sun, room bounce and the emitting glass remain independent. */
export function screenNearLamp(chunk:string,ceiling:boolean,shared=false,cloth=false){
  const call='getPointLightInfo( pointLight, geometryPosition, directLight );';
  // The dark enamel baffle sees the diffuser on the inside of each
  // flute. More local return reaches it than the opaque outside shell.
  const mask=ceiling?
    'mix(.336*lightGap/(.66+lightGap),1.,smoothstep(.23,2.56,lightGap))':
    shared?'mix(.42*lightGap/(.49+lightGap),1.,smoothstep(.38,1.69,lightGap))':
    'mix(.148*lightGap/(.49+lightGap),1.,smoothstep(.38,1.69,lightGap))';
  // The ground bollards and the roof lantern use the very same black
  // enamel. Neither lies inside the residential ceiling elevations.
  // The outer textile shares its material with ordinary household linen.
  // Only the shade circuit sees the opal envelope at close range.
  const scale=cloth?'mix(1.,mix(.54*lightGap/(.42+lightGap),1.,smoothstep(.20,.62,lightGap)),vVillaDiffuser)':
    shared?'mix(1.,'+mask+',step(2.9,vEstateSun.y)*step(vEstateSun.y,7.46))':mask;
  return chunk.split(call).join(call+` {
    vec3 aperture=pointLight.position-geometryPosition;
    float lightGap=dot(aperture,aperture);
    directLight.color*=${scale};
  }`);
}
