// Painted plaster, timber and enamel keep their existing IDs. Only the
// entrance's reflective fittings and woven mat use these additional layers.
export const brassPlate = 92
export const shadeGlass = [92, 1]
export const lobbyGlass = [92, 2]
export const coir = [92, 3]
export const zinc = [92, 4]
export const verticalMoulding = [92,5,1], horizontalMoulding = [92,5,0]

export const porchShader = `
vec3 entryFinish(inout vec3 base,vec3 q,vec3 n,vec3 eye,vec3 sun,float day,float model,out vec3 glow){
  glow=vec3(0.);
  float angle=clamp(dot(n,eye),0.,1.);
  float edge=1.-angle;
  vec3 refl=reflect(-eye,n);
  vec3 key=normalize(sun*.61+vec3(.2,.78,.14));
  float fill=.21+.79*day;
  float shine=clamp(dot(n,normalize(eye+key)),0.,1.);
  // Milled jambs and lintels have a continuous section. A face UV
  // would produce a false lacquer stripe at every change of slope.
  if(model==5.){
    float coat=pow(shine,22.)*.096+.058*edge*edge;
    base*=.936+.064*smoothstep(-.2,.48,q.z);
    return vec3(.99,.891,.74)*coat*fill;
  }
  if(model==1.){
    float azimuth=atan(q.z,q.x)*32.;
    float flutes=cos(azimuth)*(1.-smoothstep(.48,2.5,fwidth(azimuth)));
    float core=exp(-q.y*q.y*5.3);
    base*=.73+.19*core+.042*flutes;
    glow=vec3(1.,.69,.345)*(1.-day)*(.44+.39*core+.073*flutes);
    return vec3(.12,.093,.066)*fill*(pow(shine,27.)+edge*edge);
  }
  if(model==2.){
    float sky=smoothstep(-.11,.72,refl.y);
    float satin=weave(q.xy*vec2(66.,29.));
    base=mix(vec3(.154,.282,.302),vec3(.458,.614,.685),.38+q.y*.56+.25*sky);
    base*=1.+.022*satin;
    return vec3(.14,.187,.214)*fill*(.22+.5*sky+.59*pow(edge,3.));
  }
  if(model==3.){
    vec2 uv=q.xz*vec2(128.,57.);
    float tufts=weave(uv);
    float detail=1.-smoothstep(.23,.66,length(fwidth(uv)));
    float s=.5-max(abs(q.x),abs(q.z));
    float border=binding(s-.071,.012);
    base*=1.+.066*tufts-.22*border-.23*(1.-smoothstep(.028,.035,s));
    base+=detail*.089*limeFleck(floor(uv));
    return vec3(.039,.021,.011)*edge*fill;
  }
  // An upper reflection from the sky, a dark horizon band and a softer
  // lower bounce. The edge stays warm on brass and neutral on zinc.
  float line=.11+refl.y;
  float band=exp(-33.*line*line);
  float sky=smoothstep(-.21,.68,refl.y);
  vec3 alloy=model==4.?vec3(.74,.823,.853):vec3(1.,.719,.36);
  vec3 sheen=mix(alloy,vec3(.973,.963,.92),.63*pow(edge,4.));
  float polish=model==4.?.39:1.;
  vec3 spec=fill*sheen*(.038+sky*.196+.217*pow(edge,4.)+.466*pow(shine,52.))*polish;
  base*=1.-(.114+.234*band)*polish;
  return spec;
}

// Cast the viewing ray through a shallow reveal. Use its first hit
// on a jamb, sill or back wall. The curtain hangs on a second plane.
vec3 homePane(vec2 uv,vec3 ref,vec2 glance,vec2 footprint,float seed,float dark,
              out float cloth,out float depthShade){
  vec2 toEdge=mix(uv,1.-uv,step(vec2(0.),glance));
  vec2 hit=toEdge/max(abs(glance),vec2(.0001));
  float reach=min(.42,min(hit.x,hit.y));
  vec2 wall=clamp(uv+reach*glance,0.,1.);
  float face=smoothstep(.372,.42,reach);
  float jamb=1.-face;
  vec2 inset=min(uv,1.-uv)/(.017+footprint);
  float seal=smoothstep(.11,1.22,min(inset.x,inset.y));
  vec2 drape=uv+min(.093,reach)*glance;
  float drop=.08+seed*.167+.195*pow(abs(drape.y-.36),2.);
  float inner=min(drape.x,1.-drape.x);
  float width=.005+.49*footprint.x;
  float fold=(inner-.58*drop)*116.+.63*sin(drape.y*7.);
  float gathers=1.-smoothstep(.003,.036,footprint.x);
  float running=.63*cos(fold)+.29*cos(2.*fold-.47);
  cloth=(1.-smoothstep(drop-width,drop+width,inner))*smoothstep(.027,.088,reach);
  float tape=smoothstep(.005,.039,abs(drape.y-.36));
  vec3 linen=mix(vec3(.871,.825,.723),vec3(.66,.75,.764),seed*.653);
  linen*=.737+.171*drape.y+.124*running*gathers-.086*(1.-tape);
  vec3 room=mix(vec3(.187,.298,.336),vec3(.427,.546,.567),wall.y);
  float soffit=smoothstep(.86,.99,wall.y);
  room*=.77+.23*face-.144*soffit;
  float crossbar=.055*(1.-smoothstep(.0,.074,abs(wall.y-.58)));
  room-=vec3(crossbar*face);
  depthShade=(.66+.34*seal)*(1.-.27*jamb);
  vec3 glass=mix(room,linen,cloth*.78)*depthShade;
  float angle=clamp(dot(glance,glance)*.26,.0,1.);
  float sky=smoothstep(-.13,.4,ref.y);
  vec3 reflection=mix(vec3(.165,.229,.19),vec3(.501,.697,.79),sky);
  reflection+=vec3(.139,.102,.071)*exp(-72.*pow(abs(ref.y-.215),2.));
  glass=mix(glass,reflection,(.19+.364*angle)*seal);
  return mix(glass,glass*vec3(.362,.42,.5),dark);
}
`
