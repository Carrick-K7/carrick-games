import * as T from 'three'
import { materialImage } from './materialImage.ts'

export const masonry=(w:number,h:number,d:number)=>[40,w,h,d]

export function brickTexture(){
  const map=materialImage(new URL('./brick.png',import.meta.url),1024)
  map.name='architecture.brick.clay-Nx-Ny'
  map.flipY=false
  map.colorSpace=T.NoColorSpace
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.anisotropy=8
  map.minFilter=T.LinearMipmapLinearFilter
  return map
}

export const brickShader=`
uniform sampler2D brick;
vec3 masonryFinish(inout vec3 base,inout vec3 n,vec3 p,vec3 q,vec3 eye,
                   vec3 key,vec3 scale,float day,float wetness){
  // Keep the horizontal courses on one plane around all four faces.
  // One unit is two metres. A course contains ten 240 by 75 mm bricks.
  vec3 normal=abs(cross(dFdx(q),dFdy(q)));
  bool top=normal.y>max(normal.x,normal.z);
  vec3 d=(q+.5)*scale;
  vec2 st=(top?d.xz:normal.x>normal.z?d.zy:d.xy)/vec2(1.2,.6);
  vec3 tex=texture2D(brick,st).rgb;
  if(tex.r<.002)tex=vec3(.675,128./255.,128./255.);
  float pixel=max(length(dFdx(st*vec2(10.,16.))),length(dFdy(st*vec2(10.,16.))));
  float visibility=1.-smoothstep(.118,.85,pixel);
  float joint=1.-smoothstep(.205,.498,tex.r);
  float tone=tex.r-.675;
  float film=wetness*(top?.87:.27);
  // Resolve the average mortar colour separately when the bond is subpixel.
  vec3 clay=base*(1.+.49*tone);
  vec3 lime=mix(base,vec3(.89,.792,.68),.68);
  vec3 surface=mix(clay,lime*(.79+.22*tex.r),joint);
  base=mix(mix(base,lime*.851,.169),surface,visibility)*(1.-.149*film);
  n=fibreNormal(p,st,n,visibility*(tex.gb*255.-128.)/148.);
  float rough=mix(.682-.309*tone,.83,joint);
  return finishLobe(n,eye,key,mix(rough,.327,film),vec3(.037),.16)*
    (.31+.69*day)*(.72+.54*film)*(1.-.42*joint);
}

float turfLine(float d,float width,float aa){
  return (1.-smoothstep(width-.5*aa,width+.5*aa,abs(d)))*min(1.,width*2./aa);
}
vec3 runningField(vec3 q,vec3 n){
  if(n.y<.8)return vec3(.48,.193,.139);
  vec2 p=q.xz*vec2(22.,12.8);
  float aa=max(.001,max(length(dFdx(p)),length(dFdy(p))));
  vec2 h=abs(p);
  vec2 g=p/vec2(9.24,4.64);
  float green=1.-smoothstep(.994-.091*aa,1.+.091*aa,length(g));
  vec3 field=mix(vec3(.363,.637,.311),vec3(.45,.706,.357),.5+.5*cos(p.x*2.1)*(1.-smoothstep(.3,1.,aa)));
  float lane=0.;
  for(int i=0;i<=4;i++){
    vec2 d=vec2(9.24,4.64)+vec2(float(i)*.425);
    float inside=length(p/d);
    float distance=(inside-1.)*mix(d.y,d.x,h.x/d.x);
    lane=max(lane,turfLine(distance,.032,aa));
  }
  float marks=max(turfLine(length(p)-1.496,.031,aa),turfLine(p.x,.033,aa));
  marks=max(marks,turfLine(max(h.x-7.35,h.y-2.716),.033,aa));
  marks=max(marks,turfLine(max(6.073-h.x,h.y-1.958),.031,aa));
  marks*=1.-smoothstep(.003,aa+.01,max(h.x-7.396,h.y-2.759));
  vec3 surface=mix(vec3(.745,.303,.212),field,green);
  float start=turfLine(p.x+3.199,.047,aa)*step(0.,p.y)*(1.-green);
  return mix(surface,vec3(.997,.97,.819),max(max(marks,lane),start));
}

vec3 lathedStone(inout vec3 base,inout vec3 n,vec3 p,vec3 q,vec3 eye,vec3 key,float day){
  // Physical lathe coordinates. Sample a full turn with explicit gradients
  // so the angle wrap cannot select a single coarse mip along the seam.
  float radius=length(q.xz);
  if(radius<.04)return vec3(0.);
  vec2 tangent=vec2(-q.z,q.x)/max(.001,radius*radius*6.2831853);
  vec2 st=vec2(atan(q.z,q.x)/6.2831853,q.y/.8);
  vec2 dx=vec2(dot(tangent,dFdx(q.xz)),dFdx(q.y)/.8);
  vec2 dy=vec2(dot(tangent,dFdy(q.xz)),dFdy(q.y)/.8);
  vec3 t=textureGrad(limestone,st,dx,dy).rgb;
  if(t.r<.001)t=vec3(128./255.);
  float near=1.-smoothstep(.014,.077,max(length(dx),length(dy)));
  n=fibreNormal(p,st,n,(t.yz*255.-128.)*(near/640.));
  float flute=.5+.5*cos(st.x*125.6637);
  float fade=1.-smoothstep(.009,.03,max(abs(dx.x),abs(dy.x)));
  float groove=flute*flute*flute*fade*smoothstep(.2,.259,q.y)*(1.-smoothstep(2.104,2.188,q.y));
  base*=(1.+.72*(t.r-.502))*(1.-.139*groove);
  return finishLobe(n,eye,key,.51,vec3(.037),.13)*(.21+.45*day);
}

vec3 solarGlass(inout vec3 base,vec3 q,vec3 n,vec3 eye,vec3 key,float day){
  vec2 uv=q.xz+.5;
  vec2 cell=uv*vec2(8.,12.);
  vec2 edge=abs(fract(cell+.5)-.5);
  vec2 pix=clamp(fwidth(cell),vec2(.002),vec2(1.));
  float bus=turfLine(abs(fract(3.*cell.y+.5)-.5),.026,pix.y*3.);
  float seal=max(turfLine(edge.x,.023,pix.x),turfLine(edge.y,.024,pix.y));
  float pin=1.-smoothstep(.087,.118,length(edge));
  float cloud=pow(max(0.,1.-abs(reflect(-eye,n).y-.34)),5.);
  float index=fract(dot(floor(cell),vec2(.914,.339)));
  base*=.785+index*.255;
  base=mix(base,vec3(.213,.317,.436),.74*bus);
  base=mix(base,vec3(.557,.681,.742),max(seal,pin)*(1.-smoothstep(.18,.856,length(pix))));
  return (finishLobe(n,eye,key,.218,vec3(.038),.15)+cloud*vec3(.12,.25,.29))*(.223+.777*day);
}
`
