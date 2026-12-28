// Ray hit against the bottom or first submerged wall in the local frame.
// The surface is opaque so the whole pool participates in normal depth,
// shadow and focus passes, with no dependency on the ocean reflection.
export const poolShader = `
vec3 swimWater(inout vec3 base,inout vec3 n,vec3 eye,vec2 q,vec2 orientation){
  vec2 halfSpan=vec2(1.716,.766);
  vec2 p=q*halfSpan*2.;
  mat2 rot=mat2(orientation.x,-orientation.y,orientation.y,orientation.x);
  vec2 sampleWidth=fwidth(p);
  float detail=1.-smoothstep(.014,.07,max(sampleWidth.x,sampleWidth.y));
  vec3 k=vec3(dot(p,vec2(11.,7.)),dot(p,vec2(-8.,18.)),dot(p,vec2(17.,23.)));
  vec3 wave=k+vec3(.94,-1.52,1.74)*time+.88*sin(k.yzx*.43+time*.52);
  vec3 grad=cos(wave)*detail;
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
  vec3 ripple=sin(wave+1.16*sin(wave.yzx*.74));
  float light=abs(ripple.x+.64*ripple.y+.53*ripple.z);
  float rays=exp(-light*light*31.)*(1.-rain*.89)*day*detail;
  vec2 border=halfSpan-abs(hit);
  float occlusion=exp(-max(0.,min(border.x,border.y))*12.);
  vec3 pool=mix(vec3(.242,.796,.817),vec3(.032,.548,.667),depth*1.63);
  base=pool*(1.-.22*occlusion+.142*detail*chip+.194*grout*detail+.157*rays);
  base+=vec3(.04,.093,.081)*rays;
  float grazing=pow(1.-clamp(dot(eye,n),0.,1.),4.);
  vec3 reflected=reflect(-eye,n);
  vec3 sky=skyColor(reflected);
  float mirror=.095+.635*grazing;
  base*=1.-mirror;
  float sparkle=pow(max(dot(reflected,sun),0.),245.)*day*(1.-rain);
  return sky*mirror+vec3(1.,.95,.861)*sparkle*.36;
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
