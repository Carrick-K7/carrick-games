import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { screenNearLamp, villaLocalLampCount, villaLocalLampLoop } from '../src/villaLocalLampLoop.js';

const stock = THREE.ShaderChunk.lights_fragment_begin;
const tag = '#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && NUM_POINT_LIGHT_SHADOWS == 0\n';

describe('local lamp lighting in the actual Three fragment chunk', () => {
  it('keeps constant shadow samplers and the survey-only algorithm intact, including every other light', () => {
    const revised = villaLocalLampLoop(stock);
    const at = revised.indexOf(tag), alternate = revised.indexOf('\n#else\n', at + tag.length);
    expect(at).toBeGreaterThan(stock.indexOf('#if ( NUM_POINT_LIGHTS > 0 )'));
    const endPragma = '#pragma unroll_loop_end', end = revised.indexOf(endPragma, alternate) + endPragma.length;
    const fallback = revised.slice(alternate + '\n#else\n'.length, end);
    expect(fallback).toContain('getPointShadow( pointShadowMap[ i ]');
    expect(revised.slice(0, at) + fallback + revised.slice(end + '\n#endif\n'.length)).toBe(stock);
    const bounded = revised.slice(at + tag.length, alternate);
    expect(bounded).toContain('int i = 0; i < min( NUM_POINT_LIGHTS, villaLocalLightCount ); ++i');
    expect(bounded).not.toMatch(/unroll_loop|UNROLLED_LOOP_INDEX|pointShadowMap/);
    const math = (s: string) => s.split('\n').map(l => l.trim()).filter(l => /^(pointLight =|getPointLightInfo\(|RE_Direct\()/.test(l));
    expect(math(bounded)).toEqual(math(fallback)); expect(math(bounded)).toHaveLength(3);
  });
  it('opts into the compact survey loop only on software GL and skips only contributions with exactly zero radiance',()=>{
    const guard='#elif !defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS == 0\n';
    const hardware=villaLocalLampLoop(stock),software=villaLocalLampLoop(stock,true);
    const i=software.indexOf(guard),end=software.indexOf('#else\n',i),body=software.slice(i+guard.length,end);
    expect(i).toBeGreaterThan(0);expect(software.slice(0,i)+software.slice(end)).toBe(hardware);
    const live=hardware.slice(hardware.indexOf(tag)+tag.length,hardware.indexOf('#else\n',hardware.indexOf(tag)+tag.length));
    expect(body.replace('if ( directLight.visible ) RE_Direct(', 'RE_Direct(')).toBe(live);
    expect(THREE.ShaderChunk.lights_pars_begin).toContain('light.visible = ( light.color != vec3( 0.0 ) );');
    expect(body).not.toMatch(/pointShadowMap|discard|intensity/);
    expect(villaLocalLampLoop('unrecognised',true)).toBe('unrecognised');
  });
  it('follows the bound renderer array through empty, re-bound, and separately owned camera light lists', () => {
    const slot = { value: [] as unknown[] }, a = villaLocalLampCount(slot), b = villaLocalLampCount({ value: [1,2] });
    expect(a.value).toBe(0);slot.value=Array.from({length:8},(_,i)=>({intensity:i%2}));expect(a.value).toBe(8);
    slot.value.length=3;expect(a.value).toBe(3);slot.value=[];expect(a.value).toBe(0);expect(b.value).toBe(2);
    expect(villaLocalLampCount(undefined).value).toBe(0);
    const unknown=stock.replace('getPointShadow( pointShadowMap','unknownFutureShadow( pointShadowMap');
    expect(villaLocalLampLoop(unknown)).toBe(unknown);expect(villaLocalLampLoop('unrelated chunk')).toBe('unrelated chunk');
  });
});

it('bounds the self-light on each aperture and plaster without suppressing emission, sun, spots or other points',()=>{
  for(const software of [false,true]){
    const full=villaLocalLampLoop(stock,software);
    const point='getPointLightInfo( pointLight, geometryPosition, directLight );';
    for(const chalk of [false,true]){
      const screened=screenNearLamp(full,chalk);
      const sections=screened.split(point);
      expect(sections).toHaveLength(software?4:3);
      for(const loop of sections.slice(1)){
        const cut=loop.indexOf('float lightGap=');
        expect(cut).toBeGreaterThan(0);
        expect(cut).toBeLessThan(loop.indexOf('RE_Direct( directLight'));
      }
      expect(screened.split('float lightGap=')).toHaveLength(sections.length);
      expect(screened.slice(screened.indexOf('#if ( NUM_SPOT_LIGHTS'))).toBe(full.slice(full.indexOf('#if ( NUM_SPOT_LIGHTS')));
      expect(screened).not.toContain('totalEmissiveRadiance');
    }
  }
});

it('bounds the opal bulb only on the registered shade faces, including the software loop',()=>{
  for(const software of [false,true]){
    const full=villaLocalLampLoop(stock,software);
    const houses=screenNearLamp(full,false,false,true);
    const count=full.split('getPointLightInfo(').length-1;
    expect(houses.split('vVillaDiffuser').length-1).toBe(count);
    expect(houses).toContain('mix(1.,mix(.54*lightGap');
    expect(screenNearLamp(full,false)).not.toContain('vVillaDiffuser');
    expect(screenNearLamp(full,false,true)).not.toContain('vVillaDiffuser');
    expect(screenNearLamp(full,true)).not.toContain('vVillaDiffuser');
  }
});
