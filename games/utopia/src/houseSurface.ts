import { materialImage } from './materialImage.ts'
import * as T from 'three'

export function upholsteryTexture(){
  const map=materialImage(new URL('./loomSurface.png',import.meta.url),2048)
  map.name='home.twill.density-Nx-Ny'
  map.colorSpace=T.NoColorSpace
  map.flipY=false
  map.wrapS=map.wrapT=T.RepeatWrapping
  map.minFilter=T.LinearMipmapLinearFilter
  map.anisotropy=8
  return map
}

// Fabric sizes are in city units. The weave has the same physical repeat
// on different widths, including the mirrored seats of a row house.
export const furnishing={
  parquet:[97,0], seat:(w:number,d:number)=>[97,1,w,d],
  back:(d:number,h:number)=>[97,2,d,h],
  rug:(w:number,d:number)=>[97,3,w,d],
  side:(w:number,h:number)=>[97,4,w,h],
  edge:[97,5], paper:[97,6], leaves:[97,7],
  oak:[97,8], upright:[97,9], drawer:[97,10],
  shade:[97,11], fruit:[97,12], print:[97,13], vinyl:[97,14],
  spine:[97,15], page:[97,16], ebony:[97,17], screenScene:[97,18], reed:[97,19],
}
export const homeShader=`
uniform sampler2D loomSurface;
uniform vec4 petPatch;

float touch(vec2 d,vec2 scale){
  vec2 q=d/scale;
  return exp(-dot(q,q));
}
// A narrow contact term on the receiving floor, independent of the
// directional caster. Fold the lot and section into one room coordinate.
float homeContact(vec3 pos){
  bool upper=roomWindow.z==1. || (roomWindow.z<0. && pos.y>2.);
  float level=upper && roomWindow.z<0.?1.84:0.;
  if(pos.y-level>.278 || roomWindow.x!=1.)return 1.;
  vec2 p=mat2(roomFrame.z,roomFrame.w,-roomFrame.w,roomFrame.z)*(pos.xz-roomFrame.xy);
  float r=roomExtent.x;
  vec2 local=vec2(roomWindow.y>0.?-p.x:p.x,roomExtent.y-p.y);
  float ao=0.;
  if(upper){
    ao+=.29*touch(local-vec2(r-.677,2.74),vec2(.52,.861));
    ao+=.23*touch(local-vec2(-r+.249,4.38),vec2(.185,.573));
    ao+=.15*touch(local-vec2(0.,4.24),vec2(.219,.213));
    ao+=.23*touch(local-vec2(r-.45,1.716),vec2(.29,.273));
  }else{
    vec2 under=local-vec2(r-.429,2.48);
    ao+=.341*touch(under,vec2(.34,.795));
    ao+=.347*touch(abs(under)-vec2(.22,.678),vec2(.047));
    vec2 chair=local-vec2(r-.48,1.14);
    ao+=.17*touch(chair,vec2(.208));
    ao+=.281*touch(abs(chair)-vec2(.149,.14),vec2(.041));
    vec2 tea=local-vec2(r-.54,.50);
    ao+=.175*touch(tea,vec2(.312))+.32*touch(tea,vec2(.127));
    ao+=.314*touch(local-vec2(r-.618,4.47),vec2(.469,.827));
    if(petPatch.w>0.){
      vec2 axis=vec2(cos(petPatch.z),sin(petPatch.z));
      vec2 at=local-petPatch.xy;
      vec2 dog=vec2(dot(at,axis),dot(at,vec2(-axis.y,axis.x)));
      ao+=.302*petPatch.w*touch(dog,vec2(.167,.091));
      ao+=.313*touch(local-vec2(-.27,2.76),vec2(.249,.317));
      ao+=.297*touch(local-vec2(-.35,1.6075),vec2(.116,.208));
    }
  }
  return 1.-min(ao,.601);
}
vec3 homeFinish(inout vec3 base,inout vec3 n,vec3 pos,vec3 q,vec2 uv,vec3 eye,vec3 key,
                vec3 pattern,float day,float powered){
  float role=pattern.x;
  float edge=1.-clamp(dot(n,eye),0.,1.);
  float ambient=.117+.883*max(day,.759*powered);
  float warm=powered*(1.-day);
  vec3 source=mix(key,normalize(vec3(.391,.85,.31)),warm);
  vec3 lightColor=mix(vec3(.95,.969,1.),vec3(1.,.855,.67),warm);
  if(role==0.||role==3.)base*=homeContact(pos);
  if(role==0.){
    // One coordinate system for every slab. The floorboards continue
    // around the stair opening and line up with the cutaway.
    vec2 p=mat2(roomFrame.z,roomFrame.w,-roomFrame.w,roomFrame.z)*(pos.xz-roomFrame.xy);
    vec2 plank=p*vec2(.9259259,9.615385);
    float row=floor(plank.y);
    plank.x+=row*.372+.115*mod(row,3.);
    float unique=limeFleck(floor(plank));
    vec2 f=fract(plank),aa=max(fwidth(p),vec2(.00001));
    vec2 r=min(f,1.-f)*vec2(1.08,.104);
    vec2 gap=1.-smoothstep(vec2(.00044),vec2(.0012)+aa*.83,r);
    vec2 fading=1.-smoothstep(vec2(.007),vec2(.036),aa);
    float groove=max(gap.x*fading.x,gap.y*fading.y);
    vec2 grain=p*vec2(.427,1.426)+vec2(.857*unique,unique*.307);
    float usable=1.-smoothstep(.002,.018,max(aa.x,aa.y));
    base*=counterMaple(vec3(grain.x,0.,grain.y),1.,.387*usable);
    base*=1.+.109*unique-.291*groove;
    vec2 wall=roomExtent.xy-abs(p);
    base*=1.-.163*exp(-max(0.,min(wall.x,wall.y))*12.);
    return lightColor*ambient*(finishLobe(n,eye,source,.437,vec3(.038),.18)*.46+.054*edge*edge);
  }
  if(role<=4.){
    vec2 patchUV=role==2.?q.zy:role==4.?q.xy:q.xz;
    vec2 local=patchUV*pattern.yz;
    float wall=role==2.?q.x:role==4.?q.z:q.y;
    local+=vec2(.019,-.027)*wall;
    vec2 tc=local*vec2(3.125,3.47222);
    vec2 density=fwidth(tc)*vec2(320.,288.);
    float detail=1.-smoothstep(.22,1.14,max(density.x,density.y));
    vec3 thread=texture2D(loomSurface,tc).rgb;
    vec2 relief=(thread.gb*255.-128.)/198.;
    float textureWeight=role==3.?.671:.452;
    float coarse=weave(local*vec2(72.,84.));
    base*=.985+.043*coarse;
    if(thread.r>.001){
      n=fibreNormal(pos,tc,n,relief*textureWeight*detail);
      base*=1.+((thread.r*255.-128.)/384.)*textureWeight*detail;
    }
    if(role==3.){
      vec2 at=(.5-abs(patchUV))*pattern.yz;
      float r=min(at.x,at.y);
      float selvedge=binding(r-.014,.0027)+binding(r-.021,.001);
      base*=1.-.194*selvedge-.165*(1.-smoothstep(0.,.006,r));
    }
    vec3 pile=mix(lightColor,base,.276);
    return ambient*pile*(.016+.13*edge*edge+.026*abs(dot(n,source)));
  }
  if(role==5.){
    float twist=weave(uv*vec2(113.,6.));
    base*=.963+.073*twist;
    return lightColor*.107*edge*ambient;
  }
  if(role==6.||role==13.||role==16.){
    vec2 coord=role==16.?q.zy:uv;
    float grain=weave(coord*vec2(98.,142.));
    base*=.982+.044*grain;
    if(role==16.)base*=.975+.048*weave(coord*vec2(4.,35.));
    return ambient*lightColor*(.027+.089*edge*edge)*(role==13.?1.:.33);
  }
  if(role==7.){
    float rib=binding(uv.x-.5,.011);
    base*=.866+.128*uv.y+.103*rib+.058*cos(uv.x*24.);
    return ambient*base*.174*edge;
  }
  if(role>=8.&&role<=10.){
    // On either face the longitudinal axis stays on the long stile.
    // Both X and Z are needed for the mirrored cupboard and desk fronts.
    vec2 v=role==8.?q.xz:role==9.?vec2(q.y,q.x+q.z):vec2(q.x+q.z,q.y);
    vec2 tick=fwidth(v);
    float wood=1.-smoothstep(.013,.09,max(tick.x,tick.y));
    vec3 board=vec3(v.x*.833,0.,v.y*.862);
    base*=counterMaple(board,1.,.483*wood);
    vec2 st=mapleUV(board,1.);
    vec3 coat=texture2D(mapleSurface,st).rgb;
    if(coat.r>.001)n=fibreNormal(pos,st,n,wood*(coat.gb*255.-128.)/1024.);
    return ambient*lightColor*(.045*edge*edge+.48*finishLobe(n,eye,source,.431,vec3(.042),.224));
  }
  if(role==11.){
    float rib=weave(uv*vec2(79.,11.));
    base*=.981+.092*rib;
    return lightColor*(ambient*.034+powered*(.193+.116*warm))*(1.+.088*rib);
  }
  if(role==12.){
    vec3 r=q*max(1.,pattern.y);
    vec3 cells=64.*r+.563*sin(18.*r.zxy);
    vec3 grain=fract(cells)-.5;
    vec3 width=fwidth(cells);
    float pores=(1.-smoothstep(.24,1.09,max(width.x,max(width.y,width.z))))*
       exp(-dot(grain,grain)*39.);
    base*=.979-.16*pores+.023*sin(17.*r.y+cos(7.*r.x));
    return ambient*lightColor*(.077*edge+.686*finishLobe(n,eye,source,.318,vec3(.043),.151));
  }
  if(role==14.){
    float r=length(q.xz);
    float rings=cos(369.*r)*(1.-smoothstep(.001,.007,fwidth(r)));
    float phase=dot(normalize(q.xz+vec2(.0001)),reflect(-eye,n).xz);
    base*=1.+.085*rings;
    return ambient*lightColor*(.018+.124*pow(abs(phase),8.)+.04*edge);
  }
  if(role==18.){
    // Layered headlands and a sun, drawn in panel space. Planar sheen
    // moves with the eye while the postcard under the glass stays still.
    vec2 m=q.xy*vec2(1.6934,1.);
    float t=.5+m.y, footprint=max(.0012,fwidth(t));
    float sunDisc=1.-smoothstep(.093,.093+footprint,length(m-vec2(.325,.195)));
    vec3 face=mix(vec3(.997,.719,.473),vec3(.141,.403,.58),smoothstep(.34,1.,t));
    face=mix(face,vec3(1.,.957,.691),sunDisc);
    face=mix(vec3(.185,.445,.527),face,smoothstep(.418,.418+footprint,t));
    for(int i=0;i<3;i++){
      float a=float(i);
      float h=.41-.145*a+.091*cos(m.x*4.+a*4.2)+.078*sin(a*6.+m.x*1.7)+.023*cos(m.x*10.+a);
      face=mix(vec3(.17,.361,.411)-a*vec3(.05,.102,.081),face,smoothstep(h,h+footprint,t));
    }
    float pane=smoothstep(.62,.945,reflect(-eye,n).y);
    base=face*.515;
    return face*(.251+.14*warm)+vec3(.097*pane+.054*edge*edge);
  }
  if(role==19.){
    float flute=cos(152.*q.x)*(1.-smoothstep(.005,.026,fwidth(q.x)));
    float sky=smoothstep(-.45,.41,q.y+.019*flute);
    vec3 glass=mix(vec3(.37,.529,.419),vec3(.743,.908,.986),sky);
    base=mix(vec3(.094,.134,.183),glass,day)*(.766+.078*flute);
    return glass*day*(.245+.053*flute)+lightColor*ambient*(.051+.114*edge*edge);
  }
  if(role==15.){
    float pair=binding(abs(q.y)-.366,.009);
    float label=binding(q.y-.068,.116)*smoothstep(.239,.432,abs(q.x));
    base=mix(base,vec3(.979,.837,.549),.54*pair+.23*label);
    return ambient*lightColor*(.057*edge+.081*pair);
  }
  return ambient*lightColor*(.057*edge+.774*finishLobe(n,eye,source,.295,vec3(.04),.159));
}
`
