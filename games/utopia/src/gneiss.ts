import * as T from 'three'
import { materialImage } from './materialImage.ts'

export function mineralTexture(){
  const map=materialImage(new URL('./gneiss.png',import.meta.url),1024)
  map.name='qixia.gneiss.relief-Nx-Ny'
  map.colorSpace=T.NoColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.flipY=false
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=8
  return map
}

// World-aligned projections are independent of the local rock scale.
// Keep the dominant upright face continuous into the bedding of the cliff.
export const mineralShader=`
uniform sampler2D gneiss;
vec3 gneissFinish(inout vec3 a, inout vec3 n,vec3 p,vec3 eye,vec3 light,
                  float day,float damp,float cover){
  float footprint=length(fwidth(p));
  float amount=(1.-smoothstep(.037,.303,footprint))*cover;
  if(amount<.001)return vec3(0.);
  vec3 weight=n*n;
  weight*=weight;
  weight/=max(.001,weight.x+weight.y+weight.z);
  vec3 uv=p*vec3(.7142857,1.428571,.7142857);
  vec3 x=texture2D(gneiss,uv.zy).rgb;
  vec3 y=texture2D(gneiss,vec2(uv.x,uv.z*2.)+vec2(.381,.527)).rgb;
  vec3 z=texture2D(gneiss,uv.xy+vec2(.212,.517)).rgb;
  float field=dot(weight,vec3(x.r,y.r,z.r));
  vec2 sx=(255.*x.gb-128.)/127.;
  vec2 sy=(255.*y.gb-128.)/127.;
  vec2 sz=(255.*z.gb-128.)/127.;
  vec3 bump=weight.x*vec3(0.,sx.yx)+weight.y*vec3(sy.x,0.,sy.y)+weight.z*vec3(sz,0.);
  n=normalize(n+(bump-n*dot(n,bump))*.783*amount);
  float quartz=smoothstep(.52,.881,field);
  float mica=1.-smoothstep(.141,.365,field);
  vec3 albedo=mix(a*.691,a*1.263,field);
  albedo=mix(albedo,vec3(.877,.818,.691),.362*quartz);
  albedo*=1.-.328*mica-.177*damp;
  a=mix(a,albedo,amount);
  float rough=mix(.879-.249*field,.31,damp);
  float highlight=max(0.,dot(eye,reflect(-light,n)));
  float sheen=pow(highlight,mix(72.,14.,rough));
  return vec3(.967,.986,1.)*(.061+.143*quartz+.244*damp)*sheen*amount*day;
}
`
