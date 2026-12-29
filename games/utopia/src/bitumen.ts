import * as T from 'three'
import { materialImage } from './materialImage.ts'

// One texel is 1.5625 mm on the ground. Keep the binding separate from
// wetStreet's screen-space reflection and from the diffuse colour in Kit.
export function aggregateTexture(){
  const map=materialImage(new URL('./asphalt.png',import.meta.url),1024)
  map.name='road.basalt.grit-Nx-Nz'
  map.flipY=false
  map.colorSpace=T.NoColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=8
  map.minFilter=T.LinearMipmapLinearFilter
  return map
}

export const roadMaterial=`
uniform sampler2D asphalt;
// Main-gear pairs touch down at +50. The two directions share one
// groove grid. Narrow transfer marks fade before they become subpixel.
vec3 runwayFinish(vec3 a,vec2 p,float index){
  float shift=index*.163;
  float d=abs(p.x);
  vec2 pixel=fwidth(p);
  float wear=1.-smoothstep(.13,.94,max(pixel.x,pixel.y));
  if(wear<=0.)return a;
  vec2 line=abs(fract(p/vec2(4.5,5.7)+.5)-.5)*vec2(4.5,5.7);
  float joint=1.-smoothstep(.008,.018+max(pixel.x,pixel.y),min(line.x,line.y));
  a*=1.-.239*joint*(1.-smoothstep(.012,.131,max(pixel.x,pixel.y)));
  float press=1.-smoothstep(4.,40.,abs(p.y-47.));
  float wander=noise(vec2(p.y*.059,shift))-.5;
  float tread=abs(abs(p.x+.164*wander)-1.24);
  float envelope=1.-smoothstep(.268,1.04,tread);
  float rubber=.47*noise(vec2(p.x*28.,p.y*.23+shift))+.53*noise(vec2(p.x*6.17+shift,p.y*.118));
  float band=(1.-smoothstep(.034,.112+pixel.x,abs(tread-.196)))*(1.-smoothstep(.043,.26,pixel.x));
  return a*(1.-wear*press*envelope*(.084+.45*rubber+.183*band))*(1.-.042*smoothstep(7.8,8.,d));
}
vec3 roadFinish(inout vec3 a,inout vec3 n,vec3 p,vec3 eye,vec3 key,
                float style,float lateral,float day,float wetness){
  if(n.y<.79)return vec3(0.);
  vec2 st=p.xz/vec2(1.6,.8);
  vec2 grad=max(abs(dFdx(p.xz)),abs(dFdy(p.xz)));
  float near=1.-smoothstep(11.,32.,distance(cameraPosition,p));
  if(near<=0.)return vec3(0.);
  vec3 sample1=texture2D(asphalt,st).rgb;
  if(sample1.r<.01)return vec3(0.);
  float pixel=max(grad.x,grad.y);
  float close=near*(1.-smoothstep(.0034,.016,pixel));
  float grit=sample1.r-.4663;
  vec2 bump=(sample1.gb*255.-128.)/242.;
  float dry=.808-.257*sample1.r;
  float gloss=1.;
  vec3 tint=vec3(.0375);
  float track=1.-smoothstep(.07,.34,abs(abs(abs(lateral)-1.51)-.5));
  float scale=.535;
  if(style==7.){
    float gutter=smoothstep(2.8,2.875,abs(lateral));
    float press=.23*track;
    scale*=1.-press-.235*gutter;
    float broken=noise(p.xz*.067);
    a*=1.+near*(grit*(.46-.137*track)+.064*(broken-.5));
    dry+=.081-.088*track-.034*gutter;
    // Do not repeat streaks on intersections or the unmarked airport apron.
    if(lateral!=0.)a*=1.-near*track*max(.0,.077-.09*broken);
  }else if(style==44.){
    // The roller leaves a thin tooth in the paint. The chipped fraction
    // retains the hue of the underlying carriageway.
    float pore=1.-smoothstep(.228,.336,sample1.r);
    float erosion=smoothstep(.435,.799,noise(p.xz*.094));
    a=mix(a,vec3(.099,.136,.181),pore*close*(.156+.51*erosion));
    a*=1.+near*.133*grit;
    scale=.268;
    dry=.538+.19*pore;
    tint=vec3(.069,.067,.053);
  }else{
    // Precast paving uses finer aggregate than the carriageway. Joint
    // positions use unwrapped street coordinates in pavingStone.
    a*=1.+near*.16*grit;
    scale=.299;
    dry=.696-.116*grit;
    gloss=.82;
  }
  float film=near*wetness;
  n=normalize(n+vec3(bump.x,0.,bump.y)*scale*close*(1.-.65*film));
  float rough=mix(dry,.318,film*.75);
  return near*finishLobe(n,eye,key,rough,tint,.115)*gloss*(.19+.74*day);
}

vec3 streetCasting(inout vec3 a,inout vec3 n,vec3 p,vec3 q,vec3 eye,
                   vec3 key,float region,float daylight,float wetness){
  float near=1.-smoothstep(5.,14.,distance(cameraPosition,p));
  if(near<=0.)return vec3(0.);
  float surface=noise(p.xz*.331);
  float edge=0.;
  if(region==1.&&n.y>.91){
    float r=length(q.xz);
    float w=clamp(fwidth(r),.002,.065);
    float groove=1.-smoothstep(.008,.019+w,abs(r-.418));
    float ring=1.-smoothstep(.008,.016+w,abs(r-.453));
    vec2 st=mat2(.7071,.7071,-.7071,.7071)*q.xz*17.;
    float fade=1.-smoothstep(.28,1.,max(fwidth(st.x),fwidth(st.y)));
    vec2 cell=abs(fract(st)-.5);
    float tooth=(1.-smoothstep(.154,.334,cell.x+cell.y))*fade*(1.-step(.396,r));
    edge=ring;
    a*=1.+near*(.33*tooth-.43*groove+.293*ring);
  }else if(region>1.){
    vec2 rim=abs(q.xz);
    edge=smoothstep(.39,.5,max(rim.x,rim.y));
    a*=1.+near*(edge*.233-.197*(1.-smoothstep(-.39,.36,q.y)));
  }
  a*=1.+near*(surface-.5)*.218;
  vec3 f0=mix(vec3(.088,.112,.14),vec3(.327,.348,.36),edge);
  return near*(.183+.817*daylight)*finishLobe(n,eye,key,.578-.151*edge-.132*wetness,f0,.17);
}

vec3 streetEnamel(inout vec3 a,vec3 n,vec3 p,vec3 q,vec3 eye,
                  vec3 key,float part,float sunup,float rainFilm){
  float d=1.-smoothstep(5.5,13.5,distance(cameraPosition,p));
  if(d<=0.)return vec3(0.);
  float flutes=0.;
  if(part==0.&&n.y>.97){
    float line=q.z*11.;
    float alpha=1.-smoothstep(.18,.54,fwidth(line));
    flutes=(1.-smoothstep(.09,.2,abs(fract(line)-.5)))*alpha;
    flutes*=1.-smoothstep(.348,.417,abs(q.x));
  }else if(part==3.){
    vec2 corner=abs(q.xy)-vec2(.316,.37);
    float screw=1.-smoothstep(.043,.092,length(corner*vec2(.79,1.)));
    a=mix(a,vec3(.828,.713,.45),screw*d);
  }else{
    vec2 axis=abs(q.xz);
    float run=(axis.x>axis.y?q.z:q.x)*(part==1.?6.:13.);
    float alpha=1.-smoothstep(.18,.514,fwidth(run));
    flutes=alpha*(1.-smoothstep(.019,.141,abs(fract(run)-.5)));
    flutes*=1.-smoothstep(.343,.41,abs(q.y));
  }
  a*=1.+d*(.079*(noise(p.xy*.413)-.5)-.319*flutes);
  return d*(.19+.81*sunup)*finishLobe(n,eye,key,.468+.24*flutes-.161*rainFilm,vec3(.063),.12);
}
`
