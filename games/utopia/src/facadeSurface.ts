// The same honed limestone is used on the street, in the cutaway and on
// roof parapets. Give each course its dimensions instead of stretching one
// slab with the instance. One local unit represents about two metres.
import * as T from 'three'
import { materialImage } from './materialImage.ts'

export const elevation={
  flat:31, round:32, resort:33, stone:(w:number,h:number,d:number)=>[34,w,h,d],
  balustrade:(w:number,h:number)=>[35,w,h], bronze:[36,.317], steel:[36,.409],
  dark:[36,.536], bedroom:37,
}
export function limestoneTexture(){
  const map=materialImage(new URL('./limestone.png',import.meta.url),1024)
  map.name='architecture.shell-limestone.density-Nx-Ny'
  map.flipY=false
  map.colorSpace=T.NoColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=8
  map.minFilter=T.LinearMipmapLinearFilter
  return map
}

export const facadeShader=`
uniform sampler2D limestone;
vec3 honedStone(inout vec3 base,inout vec3 n,vec3 p,vec3 q,vec3 eye,
                vec3 key,vec3 scale,float day,float wetness){
  vec3 face=abs(cross(dFdx(q),dFdy(q)));
  bool onCap=face.y>max(face.x,face.z);
  bool end=face.x>face.z;
  vec2 span=onCap?scale.xz:end?scale.zy:scale.xy;
  vec2 xy=onCap?q.xz:end?q.zy:q.xy;
  vec2 coord=(xy+.5)*span;
  vec2 courses=max(floor(span/vec2(.841,.414)+.5),vec2(1.));
  vec2 cell=(xy+.5)*courses;
  vec2 limits=span/courses;
  vec2 edge=(.5-abs(fract(cell)-.5))*limits;
  vec2 st=(coord+vec2(.29,.13)+.128*scale.xy)/vec2(1.6,.8);
  vec3 stone=texture2D(limestone,st).rgb;
  if(stone.x<.001)stone=vec3(128./255.);
  float silt=stone.x-.50196;
  float pits=max(0.,-silt-.091);
  float rough=clamp(.431-.58*silt+.74*pits,.28,.86);
  float pixel=length(fwidth(coord));
  float near=1.-smoothstep(.008,.038,pixel);
  n=fibreNormal(p,st,n,near*(stone.yz*255.-128.)/640.);
  float joint=min(edge.x,edge.y);
  float gap=1.-smoothstep(.002-pixel*.46,.004+pixel*.61,joint);
  float bevel=1.-smoothstep(.001,.009+pixel*.58,abs(joint-.006));
  float shift=limeFleck(floor(cell)+.91*scale.xy);
  float film=wetness*clamp(.27+.67*n.y,0.,1.);
  base*=(1.+.948*silt-.43*pits)*(.975+.059*shift)*(1.-.121*film);
  base*=1.+(.047*bevel-.61*gap)*near;
  vec3 light=finishLobe(n,eye,key,mix(rough,.247,film),vec3(.039),.18);
  float glint=pow(clamp(1.-dot(eye,n),0.,1.),4.);
  return (light*(.57+.58*film)+vec3(.104*glint+near*.021*bevel))*(1.-gap*near)*(.27+.73*day);
}

vec3 architecturalMetal(inout vec3 base,vec3 n,vec3 p,vec3 eye,vec3 key,float rough,float day){
  vec3 ray=reflect(-eye,n);
  float stripe=1.-smoothstep(.028,.162,abs(ray.y-.17));
  float horizon=smoothstep(-.64,.38,ray.y);
  float fres=pow(clamp(1.-dot(eye,n),0.,1.),3.);
  float width=length(fwidth(p));
  float brush=cos(p.y*1531.)*(1.-smoothstep(.00064,.0034,width));
  base*=.87+.143*horizon+.014*brush;
  vec3 sunSpec=finishLobe(n,eye,key,rough,mix(base,vec3(.825),.24),.178);
  return (sunSpec+base*(.148*fres+.183*stripe+.061*horizon))*(.34+.66*day);
}

// Roof thickness and the silhouette live in the mesh. Continuous UVs
// carry the folded seams and narrow blue glazed strip along each crest.
vec3 sailRibs(inout vec3 a,inout vec3 n,vec3 p,vec2 st,vec3 eye,vec3 key,float day,inout vec3 glow){
  if(st.x<-.01)return architecturalMetal(a,n,p,eye,key,.42,day);
  vec2 uv=st*vec2(5.,9.);
  vec2 aa=clamp(fwidth(uv),.0004,.22);
  vec2 t=fract(uv)-.5, edge=abs(t);
  float line=1.-smoothstep(.003,.009+aa.y,.5-edge.y);
  float fold=1.-smoothstep(.01,.024+aa.x,.5-edge.x);
  float band=1.-smoothstep(.038-aa.x*.45,.044+aa.x*.7,edge.x);
  float rim=1.-smoothstep(.005,.012+aa.x,abs(edge.x-.047));
  float vis=1.-smoothstep(.033,.203,max(aa.x,aa.y));
  float reveal=vis*sign(t.x)*(.197*rim-.401*fold);
  n=fibreNormal(p,st,n,vec2(reveal,-.13*sign(t.y)*vis*line));
  // Light from the foyer is interrupted by the glazing bars.
  glow+=(1.-day)*band*(1.-.88*vis*line)*vec3(.664,.454,.234);
  a=mix(a,vec3(.055,.248,.314),band);
  a=mix(a,vec3(.384,.438,.402),vis*max(fold,rim));
  a*=1.-vis*line*.336;
  vec3 shine=architecturalMetal(a,n,p,eye,key,mix(.53,.197,band),day);
  float sky=smoothstep(-.11,.5,reflect(-eye,n).y);
  return shine*(.56+.53*band)+band*mix(vec3(.282,.209,.128),sky*vec3(.139,.288,.327),day);
}
vec3 balconyGlass(inout vec3 base,vec3 n,vec3 q,vec3 eye,vec2 span,float day){
  vec3 screenFace=abs(cross(dFdx(q),dFdy(q)));
  vec2 uv=vec2(screenFace.x>screenFace.z?q.z:q.x,q.y)+.5;
  vec2 size=span*uv;
  vec2 aa=fwidth(size);
  float bays=max(1.,floor(span.x/.76+.5));
  float dist=(.5-abs(fract(uv.x*bays)-.5))*span.x/bays;
  float join=1.-smoothstep(.002-aa.x*.3,.009+aa.x*.51,dist);
  float rim=1.-smoothstep(.002,.016+aa.y*.36,min(size.y,span.y-size.y));
  float fres=pow(1.-clamp(dot(n,eye),0.,1.),2.);
  float sweep=smoothstep(.32,.92,reflect(-eye,n).y+.23);
  base*=.76+.29*uv.y+.16*sweep;
  base=mix(base,vec3(.137,.304,.33),.5*join);
  return (vec3(.069,.103,.134)*(.17+fres+.67*sweep)+.157*rim)*(.33+.67*day);
}
`
