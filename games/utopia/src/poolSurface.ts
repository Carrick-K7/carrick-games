// Ray hit against the bottom or first submerged wall in the local frame.
// The surface is opaque so the whole pool participates in normal depth,
// shadow and focus passes, with no dependency on the ocean reflection.
export const poolShader = `
vec3 poolWaves(vec2 pos){
  vec3 k=vec3(dot(pos,vec2(11.,7.)),dot(pos,vec2(-8.,18.)),dot(pos,vec2(17.,23.)));
  return k+vec3(.94,-1.52,1.74)*time+.88*sin(k.yzx*.43+time*.52);
}
// Trace back from the actual tile hit, not the point where the camera
// enters the water. A pool wall blocks rays from outside the coping.
float poolFocus(vec2 hit,float depth,mat2 rot,vec2 halfSpan,float detail){
  vec3 beam=refract(-sun,vec3(0.,1.,0.),.752);
  vec2 entry=hit-depth*(beam.xz*rot)/max(.134,-beam.y);
  vec2 rim=halfSpan-abs(entry);
  float clear=smoothstep(.0,.039,min(rim.x,rim.y));
  vec3 phase=poolWaves(entry);
  vec3 folded=sin(phase+1.16*sin(phase.yzx*.74));
  float light=dot(folded,vec3(1.,.64,.53));
  return exp(-light*light*31.)*(1.-rain*.89)*day*detail*clear;
}
vec3 swimWater(inout vec3 base,inout vec3 n,vec3 eye,vec2 q,vec2 orientation,out vec3 caustic){
  vec2 halfSpan=vec2(1.716,.766);
  vec2 p=q*halfSpan*2.;
  mat2 rot=mat2(orientation.x,-orientation.y,orientation.y,orientation.x);
  vec2 sampleWidth=fwidth(p);
  float detail=1.-smoothstep(.014,.07,max(sampleWidth.x,sampleWidth.y));
  vec3 grad=cos(poolWaves(p))*detail;
  vec2 tilt=(vec2(.033,.014)*grad.x+vec2(-.012,.031)*grad.y+vec2(.012,.023)*grad.z)*(1.+rain*.56);
  vec2 world=rot*tilt;
  n=normalize(vec3(world.x,1.,world.y));
  vec3 beam=refract(-eye,n,.752);
  vec2 slope=(beam.xz*rot)/max(.134,-beam.y);
  vec2 t=(halfSpan-sign(slope)*p)/max(abs(slope),vec2(.0001));
  float depth=min(.52,min(t.x,t.y));
  vec2 hit=clamp(p+slope*depth,-halfSpan,halfSpan);
  vec2 mosaic=hit+halfSpan;
  float wall=1.-smoothstep(.516,.52,depth);
  if(t.x<t.y) mosaic.x+=wall*sign(slope.x)*(depth-.52);
  else mosaic.y+=wall*sign(slope.y)*(depth-.52);
  vec2 st=mosaic*vec2(36.,16.)/(2.*halfSpan);
  vec2 cell=abs(fract(st)-.5);
  float joint=max(cell.x,cell.y);
  float blur=.04+min(.31,length(fwidth(st))*.5);
  float grout=smoothstep(.463-blur,.485+blur,joint);
  float chip=limeFleck(floor(st));
  float rays=poolFocus(hit,depth,rot,halfSpan,detail);
  vec2 border=halfSpan-abs(hit);
  float occlusion=exp(-max(0.,min(border.x,border.y))*12.);
  vec3 pool=mix(vec3(.242,.796,.817),vec3(.032,.548,.667),depth*1.63);
  base=pool*(1.-.22*occlusion+.142*detail*chip+.194*grout*detail);
  caustic=(.157*pool+vec3(.04,.093,.081))*rays;
  float grazing=pow(1.-clamp(dot(eye,n),0.,1.),4.);
  vec3 reflected=reflect(-eye,n);
  vec3 sky=skyColor(reflected);
  float mirror=.095+.635*grazing;
  base*=1.-mirror;
  caustic*=1.-mirror;
  float sparkle=pow(max(dot(reflected,sun),0.),245.)*day*(1.-rain);
  return sky*mirror+vec3(1.,.95,.861)*sparkle*.36;
}

// Circular fountain. Unfold each ninth of the lower dish about its own
// landing point. The wave vanishes before the symmetry seam, while the
// broad ripple field and the reflection cross that seam continuously.
vec3 parkWater(inout vec3 base,inout vec3 n,vec3 eye,vec2 q,vec2 orientation,float span){
  vec2 p=q*span;
  vec2 width=fwidth(p);
  float aa=max(width.x,width.y);
  float nearView=1.-smoothstep(.011,.051,aa);
  mat2 rot=mat2(orientation.x,-orientation.y,orientation.y,orientation.x);
  float r=length(p);
  float spoke=floor(atan(p.y,p.x+.000001)*1.43239449+.5)*.698131701;
  vec2 source=span>1.7?1.037*vec2(cos(spoke),sin(spoke)):vec2(0.);
  vec2 delta=p-source;
  float reach=length(delta);
  float t=time*5.83;
  float envelope=1.-smoothstep(.042,span>1.7?.34:.51,reach);
  float wave=reach*67.-t-.42*sin(time*1.61+reach*32.);
  vec3 k=vec3(dot(p,vec2(-19.,11.)),dot(p,vec2(9.,24.)),dot(p,vec2(-31.,-17.)));
  vec3 moving=k+time*vec3(1.83,-1.31,2.54)+.94*sin(k.zxy*.83-time);
  vec3 swell=cos(moving);
  vec2 slope=vec2(swell.x+.69*swell.z,swell.y-.52*swell.z)*(.031+.024*rain)
    +.158*envelope*cos(wave)*delta/max(.014,reach);
  vec2 world=rot*slope*nearView;
  n=normalize(vec3(world.x,1.,world.y));
  vec3 ray=refract(-eye,n,.752);
  vec2 dr=(ray.xz*rot)/max(.1,-ray.y);
  float radius=span>1.7?span*.477:span*.489;
  float b=dot(p,dr),c=max(.0001,dot(dr,dr));
  float depth=min(span>1.7?.195:.058,max(0.,sqrt(max(0.,b*b+c*(radius*radius-r*r)))-b)/c);
  vec2 hit=p+depth*dr;
  float d=length(hit);
  vec2 tile=hit*vec2(11.,11.)+.5;
  vec2 seam=abs(fract(tile)-.5);
  float joint=smoothstep(.443,.494,max(seam.x,seam.y));
  float chip=hash(floor(tile))-.5;
  float lace=abs(dot(sin(moving+1.73*cos(moving.yzx*.65)),vec3(1.,.68,.53)));
  float glitter=exp(-18.*lace*lace)*day*(1.-.79*rain);
  float wall=exp(-16.*max(0.,radius-d));
  float occlusion=exp(-11.*max(0.,r-(span>1.7?.282:.068)));
  base=mix(base*vec3(.58,.76,.84),vec3(.304,.777,.769),.58-.31*depth);
  base*=1.-.41*occlusion-.28*wall+nearView*(.196*chip+.161*joint+.264*glitter);
  float white=1.-smoothstep(.009,.055,reach+.013*sin(t+moving.z));
  float comb=pow(max(0.,sin(wave)),6.)*envelope;
  base=mix(base,vec3(.82,.97,.97),nearView*clamp(white+.33*comb,0.,1.));
  vec3 reflected=reflect(-eye,n);
  float grazing=pow(1.-clamp(dot(n,eye),0.,1.),3.4);
  float strength=.083+.69*grazing;
  base*=1.-strength;
  return skyColor(reflected)*strength+day*(1.-rain)*vec3(1.,.99,.89)*
    (.52*pow(max(0.,dot(reflected,sun)),187.)+.106*comb*nearView);
}

vec3 parkPaving(inout vec3 base,vec2 q,float span){
  vec2 p=q*span;
  float r=length(p);
  float aa=max(.002,length(fwidth(p)));
  float wedge=atan(p.y,p.x+.00001)*3.81971863;
  float layer=r>2.21?2.:(r>1.871?1.:0.);
  float joint=min(min(abs(r-1.871),abs(r-2.21)),abs(r-2.406));
  float side=abs(fract(wedge+layer*.5)-.5)*r*.261799;
  float mortar=(1.-smoothstep(.003,.008+aa,min(side,joint)))*(1.-smoothstep(.016,.081,aa));
  float fleck=noise(p*8.711);
  vec2 block=vec2(floor(wedge+layer*.5+.5),layer);
  float shade=hash(vec2(mod(block.x,24.),layer));
  float under=1.-smoothstep(1.551,1.71,r);
  base*=vec3(1.,.961,.876)*(.8+.117*shade+.092*fleck-.39*mortar-.29*under);
  return vec3(.012+.031*rain);
}

vec3 fountainJet(inout vec3 base,vec3 n,vec3 eye,vec2 uv,float phase,float model){
  float edge=1.-clamp(dot(eye,n),0.,1.);
  float stream=uv.x*74.-time*22.+phase;
  float sharp=1.-smoothstep(.65,2.91,fwidth(stream));
  float thread=cos(stream+1.47*sin(stream*.61)+sin(uv.y*25.13274)*1.4);
  float beads=.5+.5*thread*sharp;
  vec3 reflected=reflect(-eye,n);
  float gleam=pow(max(0.,dot(reflected,sun)),46.)*day*(1.-rain);
  float churn=model==7.?smoothstep(.51,1.,uv.x):1.;
  base=mix(vec3(.238,.638,.705),vec3(.918,.989,.999),.09+.45*edge+.19*beads+.234*churn);
  return skyColor(reflected)*(.146+.31*edge)+vec3(.194,.242,.239)*(beads*beads+.366*churn)+vec3(.691)*gleam;
}

vec3 yardFinish(inout vec3 base,vec3 p,vec3 q,vec2 uv,vec3 n,vec3 eye,float model){
  float edge=1.-clamp(dot(n,eye),0.,1.);
  float fill=.23+.77*day;
  if(model==4.){
    vec3 refl=reflect(-eye,n);
    float glare=smoothstep(.1,.59,refl.y);
    float light=pow(clamp(dot(normalize(vec3(.12,.61,.8)),refl),0.,1.),8.);
    float radial=smoothstep(.17,.475,length(q.xz));
    base=mix(vec3(.022,.066,.13),vec3(.05,.38,.51),glare)*(1.-.48*radial);
    return fill*(vec3(.154,.446,.569)*(.41*pow(edge,2.)+.52*radial)
      +vec3(.93,.878,.69)*(.59*light+.34*exp(-abs(length(q.xz)-.424)*110.)));
  }
  if(model==3.){
    base*=.88+.22*uv.y+.028*cos(uv.x*37.);
    float vein=sin(uv.x*29.);
    return fill*base*(.213*edge+.084*vein*vein*edge);
  }
  vec2 weaveUV=q.xy*vec2(483.,440.);
  float strand=weave(weaveUV);
  if(model==1.){
    float stripe=min(abs(q.y-.065),abs(q.y-.102));
    float collar=abs(length(vec2(q.x*.896,q.y-.348))-.037);
    float aa=min(.011,.001+fwidth(q.y));
    float trim=1.-smoothstep(.006-aa,.007+aa,min(stripe,collar));
    base=mix(base,vec3(1.,.966,.892),trim);
    base*=1.-.168*binding(q.y-.011,.0014);
  }
  if(model==2.){
    base=mix(base,vec3(.548,.719,.792),1.-smoothstep(.016,.021,q.y));
    base+=vec3(.235,.207,.123)*binding(abs(q.x)-.05,.0016);
  }
  base*=.962+.056*strand+.032*cos(p.x*44.);
  return vec3(.084,.089,.105)*edge*edge*fill;
}

vec3 exteriorFinish(inout vec3 base,vec3 p,vec3 q,vec3 normal,vec3 eye,float model){
  float sheen=dot(normal,eye);
  float rim=pow(1.-clamp(sheen,0.,1.),4.);
  float daylight=.21+.79*day;
  float shine=clamp(dot(normal,normalize(eye+sun)),0.,1.);
  if(model==0.){
    float level=1.-smoothstep(.023,.12,length(fwidth(p)));
    float grit=limeFleck(floor(p.xz*402.))*level;
    base*=.968+.065*grit+.054*noise(p.xz*16.);
    return vec3(.055,.052,.048)*(rim+pow(shine,13.))*daylight;
  }
  float cloud=noise(p.xz*3.+p.y);
  float speck=limeFleck(floor(p.xz*185.))*(1.-smoothstep(.009,.04,length(fwidth(p))));
  base*=.862+cloud*.15+speck*.065-.083*wet;
  return vec3(.09,.132,.148)*(rim+pow(shine,23.)+.124)*daylight*(.72+wet);
}
`
