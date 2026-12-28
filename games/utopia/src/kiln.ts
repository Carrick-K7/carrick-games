import { materialImage } from './materialImage.ts'
import * as T from 'three'

export function kilnTexture(){
  const map = materialImage(new URL('./kilnSurface.png',import.meta.url),2048)
  map.flipY=false
  map.name='roof.clay.R-Nx-Ny'
  map.colorSpace=T.NoColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=8
  map.minFilter=T.LinearMipmapLinearFilter
  return map
}

export const kilnShader = `
uniform sampler2D kilnSurface;
vec3 firedClay(inout vec3 base,inout vec3 n,vec3 pos,vec3 eye,vec2 tile,vec4 f,vec3 sun,float day,float wetness){
  vec2 st=tile*vec2(.138,.129)+vec2(.217*f.z,.29*f.w);
  vec3 density=texture2D(kilnSurface,st).rgb;
  float coarse=max(fwidth(tile.x),fwidth(tile.y));
  float detail=1.-smoothstep(.22,.68,coarse);
  float relief=1.-smoothstep(.056,.33,coarse);
  vec2 edge=fract(tile);
  float fired=limeFleck(floor(tile)+f.zw*7.);
  float overlap=1.-smoothstep(.021,.195,edge.y);
  float lip=exp(-abs(edge.y-.92)*53.);
  float arch=cos(6.2831853*edge.x);
  float roughness=density.r<.01?.582:density.r;
  float speck=(roughness-.582)*relief;
  base*=1.+detail*(.119*fired-.128*overlap+.047*lip+.036*arch)-.59*speck;
  float damp=wetness*(.86-.136*arch*detail);
  base*=1.-.105*damp;
  vec2 slope=(density.gb*255.-128.)/640.;
  if(density.r>.01)n=fibreNormal(pos,st,n,slope*relief);
  float rough=mix(.58,roughness,relief)*(1.-damp*.48);
  vec3 spec=finishLobe(n,eye,sun,rough,vec3(.04),.167);
  float edgeGlow=pow(1.-clamp(dot(n,eye),0.,1.),3.);
  return spec*(.74*day)+vec3(.79,.908,1.)*(.016+.126*edgeGlow)*(.22+.78*day)*(.69+.82*damp);
}
`
