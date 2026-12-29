import * as T from 'three'
import { materialImage } from './materialImage.ts'

export function groundTexture(){
  const map=materialImage(new URL('./sward.png',import.meta.url),1024)
  map.name='land.sward.cover-Nx-Nz'
  map.flipY=false
  map.colorSpace=T.NoColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=8
  map.minFilter=T.LinearMipmapLinearFilter
  return map
}

// P is in city coordinates. A second, rotated sample breaks up the
// repeating grain. Bring the second normal back into world XZ before
// bending both samples onto the slope. The fine detail is mip-filtered.
export const swardShader=`
uniform sampler2D sward;
vec3 lawnFinish(inout vec3 a,inout vec3 n,vec3 p,vec3 eye,vec3 light,
                float day,float wet,float soil){
  vec2 d=fwidth(p.xz);
  float resolve=1.-smoothstep(.011,.127,max(d.x,d.y));
  float amount=smoothstep(.38,.88,n.y)*soil;
  if(amount<.001)return vec3(0.);
  vec2 field=p.xz;
  float loam=noise(field*.00191);
  float grain=noise(field*.0097);
  float patchiness=.37*grain+.63*loam;
  float dry=(1.-smoothstep(.21,.417,patchiness))*amount;
  a=mix(a,vec3(.592,.473,.297)*(.79+.372*grain),dry*.52);
  a*=1.+amount*.166*(patchiness-.48);
  if(resolve<=0.)return vec3(0.);
  mat2 turn=mat2(.6,.8,-.8,.6);
  vec2 stepSize=vec2(.83333333,1.66666667);
  vec3 A=texture2D(sward,field*stepSize).rgb;
  vec3 B=texture2D(sward,(turn*field*1.213+vec2(.314,.198))*stepSize).rgb;
  float blend=smoothstep(.23,.723,grain);
  float blades=mix(A.r,B.r,blend);
  vec2 tilt=mix((A.gb*255.-128.)/140.,((B.gb*255.-128.)/140.)*turn,blend);
  float influence=amount*resolve;
  vec3 micro=vec3(tilt.x,0.,tilt.y);
  n=normalize(n+(micro-n*dot(micro,n))*influence*.864);
  vec3 cut=mix(vec3(.791,.814,.798),vec3(1.42,1.367,1.246),blades);
  cut=mix(cut,vec3(1.215,.988,.695),smoothstep(.75,.93,blades)*smoothstep(.39,.74,loam));
  a*=mix(vec3(1.),cut,influence);
  float rough=.958-.164*blades-.297*wet;
  float spec=pow(max(dot(n,normalize(light+eye)),0.),mix(54.,4.,rough));
  return vec3(1.,.972,.822)*influence*day*spec*(.014+.065*wet)*(1.-rough);
}
`
