import { VILLA_RADIANCE_SITES as sites, VILLA_FACADE_STATIONS as stations } from './villaRadianceSites.js';

// The same positions drive capture and the inverse room projection. In long
// rooms use at most two adjacent eyes; let the garage crossfade on both sides
// of the middle eye instead of hopping between the three cars.
const tuple = (p:readonly number[])=>'vec3('+p.map(x=>x.toFixed(5)).join(',')+')';
// Preserve authored order at the 12 mm overlaps. Storing the inclusive
// extents as two compact tables avoids twenty nested branches per BRDF.
// The fourth components are the first survey eye and number of eyes.
function projectionTable(){
  const lo:string[]=[],hi:string[]=[];
  for(let i=0;i<sites.length;){
    const [room,,lower,upper]=sites[i]!;
    let j=i+1;
    while(sites[j]?.[0]===room)j++;
    if(j-i>3)throw Error('Unexpected projection span '+room);
    lo.push('vec4('+tuple(lower)+','+i+'.)');
    hi.push('vec4('+tuple(upper)+','+(j-i)+'.)');
    i=j;
  }
  return `
  const int villaRoomCount=${lo.length};
  const vec4 villaLow[villaRoomCount]=vec4[villaRoomCount](${lo.join(',\n  ')});
  const vec4 villaHigh[villaRoomCount]=vec4[villaRoomCount](${hi.join(',\n  ')});`;
}
export const VILLA_ROOM_RADIANCE = /* glsl */`
#if defined(USE_ENVMAP) && defined(STANDARD)
  #define VILLA_ROOM_FIELD
  uniform highp sampler2DArray villaRoomAtlas;
  uniform vec4 villaLocalClimate;
  uniform vec4 villaLocalSources[${sites.length}];
  // The fourth component is the signed eye spacing in the original
  // projection's units. Keep its own rounding, even for descending X.
  const vec4 villaViewpoints[${sites.length}] = vec4[${sites.length}](
    ${sites.map(([id,eye],i)=>{
      const next=sites[i+1];
      const dx=next?.[0]===id ? next[1][0]-eye[0] : 0;
      return 'vec4('+tuple(eye)+','+dx.toFixed(4)+')';
    }).join(',\n    ')}
  );

  ${projectionTable()}
  vec2 villaOctEncode(vec3 d) {
    d /= max(dot(abs(d),vec3(1.)), .00001);
    vec2 co = d.xz;
    if(d.y<0.) co=(1.-abs(co.yx))*mix(vec2(-1.),vec2(1.),step(vec2(0.),co));
    return co*.5+.5;
  }

  // Tiles are uploaded top-first. A two-pixel guard outside each octahedron
  // makes filtering at the reflected horizon independent of the next band.
  vec2 villaBand(vec2 oct, vec3 tile) {
    return (tile.xy + 2. + oct*tile.z) / vec2(680.,456.);
  }
  vec3 villaEnergy(vec2 uv,int layer) {
    vec3 e=textureLod(villaRoomAtlas,vec3(uv,float(layer)),0.).rgb;
    return (exp2(e*log2(1537.))-1.)/48.;
  }
  vec3 villaBandLight(int layer,vec2 uv) {
    float night=villaLocalClimate.x, rain=villaLocalClimate.y, sunset=villaLocalClimate.z;
    vec4 lamp=villaLocalSources[layer];
    vec3 day=villaEnergy(uv,layer);
    vec3 moon=villaEnergy(uv,layer+24);
    vec3 artificial=max(villaEnergy(uv,layer+48)-moon,vec3(0.));
    day*=mix(vec3(1.),vec3(.67,.76,.84),rain);
    day*=mix(vec3(1.),vec3(1.14,.84,.62),sunset*(1.-rain));
    vec3 outside=mix(day,moon,night)*(1.-.62*lamp.w);
    return outside + artificial*lamp.rgb*(.10 + night*.90 + rain*.175);
  }
  vec3 villaReflectedRoom(vec3 base, vec3 p, vec3 ray, float r) {
    if (villaLocalClimate.w<.5 || r>=.87) return base;
    vec3 lower,upper;
    int first=-1,second=-1;
    float alpha=0.;
    for(int room=0;room<villaRoomCount;room++){
      vec4 lo=villaLow[room],hi=villaHigh[room];
      if(all(greaterThanEqual(p,lo.xyz-.012)) && all(lessThanEqual(p,hi.xyz+.012))){
        lower=lo.xyz;upper=hi.xyz;
        first=int(lo.w);
        if(hi.w>1.){
          if(hi.w>2. && p.x>=villaViewpoints[first+1].x)first++;
          second=first+1;
          float here=villaViewpoints[first].x;
          alpha=smoothstep(0.,1.,(p.x-here)/villaViewpoints[first].w);
        }
        break;
      }
    }
    if(first<0)return base;

    // Hit the wall, soffit or floor in the reflected direction. Ray origins
    // within a wall return are clamped to the inner side of the finish.
    p=clamp(p,lower+.002,upper-.002);
    vec3 limit = mix(lower,upper,step(vec3(0.),ray));
    vec3 t = abs(limit-p)/max(abs(ray),vec3(.000001));
    vec3 hit = p+ray*min(t.x,min(t.y,t.z));
    vec3 a,b;
    float f;
    if (r<.105) {
      a=vec3(0.,0.,448.);b=vec3(452.,0.,224.);f=r/.105;
    } else if (r<.225) {
      a=vec3(452.,0.,224.);b=vec3(452.,228.,112.);f=(r-.105)/.12;
    } else if (r<.42) {
      a=vec3(452.,228.,112.);b=vec3(452.,344.,56.);f=(r-.225)/.195;
    } else if (r<.62) {
      a=vec3(452.,344.,56.);b=vec3(452.,404.,28.);f=(r-.42)/.20;
    } else {
      a=vec3(452.,404.,28.);b=vec3(452.,436.,14.);f=min(1.,(r-.62)/.23);
    }
    // Sample both roughness bands in each contributing eye. Only one copy
    // of the full layered day, night and lamplight path has to be compiled.
    // Blend the bands before the two eyes, in the same order as the survey.
    int bands = second >= 0 && alpha > 0. ? 4 : 2;
    vec3 light=vec3(0.),lowerBand=vec3(0.);
    vec2 oct=vec2(0.);
    for(int plane=0;plane<bands;plane++){
      int eye=plane<2 ? first : second;
      bool high=(plane & 1)!=0;
      if(!high)oct=villaOctEncode(hit-villaViewpoints[eye].xyz);
      vec3 sampleLight=villaBandLight(eye,villaBand(oct,high?b:a));
      if(!high)lowerBand=sampleLight;
      else {
        vec3 current=mix(lowerBand,sampleLight,f);
        light=plane==1 ? current : mix(light,current,alpha);
      }
    }
    // Fade through the boundaries of the volumes, including open doorways.
    // Retain the vertical floor and soffit responses at all heights.
    vec2 edge=min(p.xz-lower.xz,upper.xz-p.xz);
    float weight=(1.-smoothstep(.48,.87,r))*smoothstep(.0,.23,min(edge.x,edge.y));
    // The projection box hits a flat floor even for low rays that would
    // actually be blocked by a sill, the plinth or the bodywork itself.
    // Attenuate this half-space instead of amplifying the aperture twice
    // through the base and coat. Keep high windows at measured radiance.
    float openness=smoothstep(.07,1.18,hit.y-lower.y);
    return mix(base,light*mix(.43,1.,openness),weight);
  }
#endif
`;
export const VILLA_APPLY_RADIANCE = /* glsl */`
#if defined(USE_ENVMAP) && defined(STANDARD)
  vec3 villaSpecRay=normalize(mix(reflect(-geometryViewDir,geometryNormal),geometryNormal,pow4(material.roughness)));
  villaSpecRay=transformDirectionByInverseViewMatrix(villaSpecRay,viewMatrix);
  radiance=villaReflectedRoom(radiance,vEstateSun,villaSpecRay,material.roughness);
  #if defined(USE_CLEARCOAT)
    vec3 villaCoatRay=transformDirectionByInverseViewMatrix(reflect(-geometryViewDir,geometryClearcoatNormal),viewMatrix);
    clearcoatRadiance=villaReflectedRoom(clearcoatRadiance,vEstateSun,villaCoatRay,material.clearcoatRoughness);
  #endif
#endif
`;

// A single world ray is shared by all panes. Blend the nearest two measured
// exterior stations, even across the mullions of a wide picture window.
function facadeRun(start:number, end:number, axis:1|2) {
  const coordinate=axis===1?'p.x':'p.z';
  const lines=[];
  for(let i=start;i<end;i++) {
    const left=stations[i]![axis].toFixed(3), right=stations[i+1]![axis].toFixed(3);
    const condition=i===end-1?'':`if(${coordinate} < ${right}) `;
    lines.push(`${condition}{ layer += ${i}; t=smoothstep(${left},${right},${coordinate}); }`);
  }
  return lines.join(' else ');
}

export const VILLA_FACADE_RADIANCE = /* glsl */`
#if defined(USE_ENVMAP) && defined(STANDARD)
  #define VILLA_FACADE_FIELD
  vec3 villaGardenView(vec3 base,vec3 p,vec3 ray) {
    if (villaLocalClimate.w<.5 || p.y>7.02) return base;
    int layer=p.y<3.5 ? 72 : 84;
    float t=0.;
    if (abs(p.z-9.10)<.22) { ${facadeRun(0,3,1)} }
    else if (abs(p.z+18.30)<.22) { ${facadeRun(4,7,1)} }
    else if (abs(p.x+24.30)<.22) { ${facadeRun(8,10,2)} }
    else if (abs(p.x-28.30)<.22 && p.z>2.) layer+=11;
    else return base;
    vec2 uv=villaBand(villaOctEncode(ray),vec3(0.,0.,448.));
    vec3 sunlit=villaEnergy(uv,layer);
    if(t>0.) sunlit=mix(sunlit,villaEnergy(uv,layer+1),t);
    sunlit*=mix(vec3(1.),vec3(1.12,.73,.46),villaLocalClimate.z);
    sunlit*=mix(vec3(1.),vec3(.50,.61,.72),villaLocalClimate.y);
    float night=smoothstep(.0,1.,villaLocalClimate.x);
    sunlit*=mix(vec3(1.),vec3(.05,.085,.155),night);
    return mix(base,sunlit,.91-.23*night);
  }
#endif
`;
