import * as T from 'three'
import { materialImage } from './materialImage.ts'
import { swellShader } from './waterSpectrum.ts'

export function sandTexture(){
  const map=materialImage(new URL('./backwash.png',import.meta.url),1024)
  map.name='south-bay.sand.height-Nx-Nz'
  map.colorSpace=T.NoColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.flipY=false
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=8
  return map
}
export const sandShader=`
uniform sampler2D backwash;
${swellShader}
// The second reading is rotated in the sand plane. Transform its normal
// back into the first coordinate frame before adding it to the bevel.
vec3 swashFinish(inout vec3 a,inout vec3 normal,vec3 p,vec3 eye,float saturation){
  vec2 q=p.xz;
  vec2 width=fwidth(q);
  float widthM=max(width.x,width.y);
  float detail=1.-smoothstep(.009,.063,widthM);
  float mid=1.-smoothstep(.044,.403,widthM);
  mat2 rot=mat2(.6,.8,-.8,.6);
  float surge=sin(dot(q,vec2(.42,.169))-1.87*time);
  float shore=smoothstep(.011,.746,-p.y);
  float shelf=noise(q*.0049);
  float cut=noise((rot*q)*vec2(.0031,.0187));
  vec2 rate=vec2(1./.72,1./.36);
  vec3 fine=texture2D(backwash,q*rate).rgb;
  vec3 grainy=texture2D(backwash,(rot*q)*rate*.431+vec2(.258,.746)).rgb;
  float quartz=mix(fine.r,grainy.r,.36+.21*(shelf-.5));
  vec2 slope=(fine.gb*255.-128.)/140.*.694+((grainy.gb*255.-128.)/140.*rot)*.357;
  float wave=p.y+.87-elevation(q);
  // A thin skin of water fills the pores at the edge of the swash.
  // Keep larger ripples visible while the fine quartz becomes submerged.
  float exposedGrain=smoothstep(.008,.095,wave);
  float breaker=wave-.063-.072*surge-.103*(cut-.5);
  float current=1.-smoothstep(-.031,.171,breaker);
  float damp=max(saturation*.76,max(current,smoothstep(.02,.48,-p.y+(shelf-.5)*.146)));
  float belt=p.y+.218+.067*sin(p.x*.812+p.z*.636)+.119*(cut-.5)+.063*(grainy.r-.5);
  // A faint second strand and pools behind raised sand. Reflections are
  // confined to the damp part of the beach and die in cast shadow.
  float detritus=(1.-smoothstep(.011,.066,abs(belt)))*smoothstep(.247,.71,cut);
  float roll=dot(q,vec2(2.731,6.923))+7.123*shelf;
  float crest=sin(roll)+.277*sin(roll*2.13+cut);
  vec3 bump=vec3(slope.x,0.,slope.y)*detail*(.622-.389*damp)*(.36+.64*exposedGrain);
  bump+=vec3(.019,0.,.039)*cos(roll)*mid;
  normal=normalize(normal+bump-normal*dot(bump,normal));
  float stain=.337*damp+.106*detritus+.043*shore;
  a=mix(a,vec3(1.,.866,.633),.166*cut);
  a*=1.+.146*(shelf-.5)+.108*(cut-.5)+.041*crest*mid+.456*(quartz-.5)*detail*(.31+.69*exposedGrain)-stain;
  a*=mix(vec3(1.),vec3(1.,.924,.857),damp);
  float roughness=mix(.932-.173*quartz,.391-.162*quartz,damp);
  vec3 ray=reflect(-eye,normal);
  float glint=pow(max(0.,dot(sun,ray)),mix(125.,9.,roughness));
  float fres=pow(1.-max(.0,dot(eye,normal)),4.);
  vec3 spec=glint*vec3(.423,.381,.243)*day*(1.-.84*rain)*(1.-roughness);
  // The damp sheen collects in broad hollows, below the tops of the
  // ripples. Do not invert the grain map: that erases the quartz contrast.
  float hollow=.128*(shelf-.5)+.214*(cut-.5)-.079*crest*mid+.071*(.5-grainy.r);
  float puddle=smoothstep(-.128,.086,hollow)*smoothstep(.16,.92,saturation);
  float sheen=damp*(.031+.277*fres)*(.38+.62*day);
  sheen+=puddle*(.174+.111*fres)*(.97-.72*day);
  spec+=skyColor(ray)*sheen;
  float edge=breaker+.027*(noise(q*.054)-.5)+.036*(shelf-.5);
  float streak=1.-smoothstep(.007,.064+widthM*.322,abs(edge));
  float lace=smoothstep(.37,.729,.47*cut+.31*noise(q*.126)+.22*grainy.r);
  a=mix(a,vec3(.829,.872,.815),.68*streak*lace*current*mid);
  return spec;
}`
