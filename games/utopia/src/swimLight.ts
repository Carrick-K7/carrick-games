// Every piece is authored in the same rest frame. The identical map acts
// on the adjoining body and appendage; colour coordinates stay on the skin.
export const swimVertex=`
vec3 bend(vec3 p,vec4 rig){
  float kind=rig.x,part=rig.y,t=rig.z;
  if(kind<=27.){
    float aft=max(.016-p.x,0.);
    float wave=t*(kind==25.?7.47:kind==26.?6.96:6.38)-5.278*aft;
    float swing=sin(wave);
    p.z+=.427*aft*aft*swing;
    p.x+=.025*aft*aft*swing*swing;
    if(part==3.){
      float fan=smoothstep(.012,.137,.106-p.x);
      p.z+=sign(p.z)*fan*.037*sin(t*5.421);
      p.y+=.023*fan*cos(t*5.421);
    }
  }else if(kind==28.){
    float side=abs(p.z);
    if(part==12.||part==13.){
      bool big=part==12.;
      float radius=big?.308:.208;
      float span=max(0.,side-radius);
      float phase=t*2.09-span*(big?.87:.39);
      float angle=big?-.573*sin(phase):.292*sin(phase+.51);
      float tilt=angle*smoothstep(.0,.15,span);
      float y=p.y+.071;
      p.y=-.071+cos(tilt)*y+sin(tilt)*span;
      p.z+=sign(p.z)*((cos(tilt)-1.)*span-sin(tilt)*y);
      p.x+=span*.088*cos(phase);
    }
    if(p.x>.52&&part!=12.)p.y+=.022*sin(1.037*t)*smoothstep(.54,.71,p.x);
  }else if(kind==29.){
    // Bank into each stroke. The roll is zero across the roots and grows
    // continuously to the tips. Keep the long trailing whip in the wake.
    float span=max(0.,abs(p.z)-.183);
    float phase=t*2.51-span*.898+.573*p.x;
    float a=.531*sin(phase)*smoothstep(.0,.937,span);
    float y=p.y;
    p.y=cos(a)*y+span*sin(a);
    p.z+=sign(p.z)*((cos(a)-1.)*span-sin(a)*y);
    float tail=max(0.,-.696-p.x);
    p.y+=.061*tail*sin(t*2.41-2.73*tail);
    p.z+=.137*tail*tail*sin(t*2.517-2.178*tail);
  }
  return p;
}
void poseSwimmer(inout vec3 q,inout vec3 normalIn,vec4 rig){
  vec3 tangent=normalize(cross(abs(normalIn.x)<.7?vec3(1.,0.,0.):vec3(0.,1.,0.),normalIn));
  vec3 bitangent=cross(normalIn,tangent);
  vec3 p=bend(q,rig);
  vec3 a=bend(q+tangent*.0007,rig)-p;
  vec3 b=bend(q+bitangent*.0007,rig)-p;
  normalIn=normalize(cross(a,b));
  q=p;
}
`

export const swimFilm=`
float varnish(float distanceToEdge,float width){
  return 1.-smoothstep(-width,width,distanceToEdge);
}
vec3 fishPaint(float kind,vec3 a,float detail){
  vec3 navy=vec3(.046,.091,.136);
  float x=Q.x,y=Q.y;
  float width=max(.00086,.731*fwidth(x)+.37*fwidth(y));
  if(kind==25.){
    // All three saddles wrap over the top of a single unbroken body.
    float tail=abs(x+.211-.017*cos(y*20.))-.022;
    float saddle=abs(x+.036-.014*sin(27.*y)-.029*exp(-426.*(y-.048)*(y-.048)))
      -.046-.012*max(0.,-sin(y*18.));
    float collar=abs(x-.167+.02*sin(19.*y-.26))-.03;
    float d=min(tail,min(saddle,collar));
    a=mix(a,navy,varnish(d-.013,width));
    a=mix(a,vec3(1.,.989,.901),varnish(d,width));
  }else if(kind==26.){
    // A tapered ink ribbon and a dark loop, with blue enclosed inside.
    float y0=.12-.968*(x-.04)*(x-.04);
    float stripe=abs(y-y0)-.034-.023*(1.-smoothstep(-.19,.2,x));
    float loop=length((vec2(x,y)-vec2(-.108,.036))/vec2(.119,.077));
    float eye=length((vec2(x,y)-vec2(-.106,.047))/vec2(.074,.041));
    float d=min(min(stripe,(loop-1.)*.076),y0+.048-y);
    d=max(d,(1.-eye)*.041);
    a=mix(a,vec3(.032,.062,.166),varnish(d,width));
    a+=vec3(.011,.122,.175)*varnish(abs(y-y0+.047)-.004,width);
  }else{
    float line=abs(y+.04+.014*cos(x*12.));
    float stalk=length((vec2(x,y)-vec2(-.268,-.008))/vec2(.046,.011));
    a=mix(a,vec3(1.,.952,.77),.314*varnish(line-.006,width)+.686*varnish(stalk*.014-.014,width));
  }
  vec2 cells=vec2(x*79.,y*84.);
  cells.x+=.5*mod(floor(cells.y),2.);
  float roll=max(0.,cos(6.283185*length(fract(cells)-.5)));
  a*=.969+.058*roll*detail+.092*smoothstep(-.155,.143,y);
  return a;
}
// Marbled growth on the upper scutes. The cellular scale field wraps
// along the neck and around either flipper in undeformed coordinates.
float scales(vec2 uv,float width){
  vec2 centre=floor(uv);
  vec2 f=fract(uv);
  float first=9.,second=10.;
  for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
    vec2 q=vec2(float(i),float(j));
    vec2 uv0=centre+q;
    vec2 offset=vec2(hash(uv0),hash(uv0+13.71));
    vec2 s=q+.219+.562*offset-f;
    float d=dot(s,s);
    second=min(second,max(d,first));
    first=min(first,d);
  }
  return varnish(sqrt(second)-sqrt(first)-.115,width);
}
vec3 turtlePaint(vec3 colour,float part,float detail){
  if(part==9.||part==10.){
    vec2 uv=Q.xz*vec2(4.27,7.13);
    float fibre=noise(uv*.081);
    float wood=sin(7.88*uv.x-1.829*uv.y+sin(uv.y*4.67)+fibre*3.812);
    float edge=1.-smoothstep(.416,.626,U.x);
    float bloom=smoothstep(.31,.94,U.x);
    float gold=smoothstep(.322,.991,wood)*(.24+.574*fibre)*detail;
    colour=mix(colour,vec3(.844,.628,.216),gold);
    colour*=.693+.407*bloom+.167*edge;
  }else if(part==1.){
    vec2 q=Q.xz;
    float fold=abs(q.y+.008*sin(q.x*41.));
    float cut=abs(fract(q.x*5.26+.131-.199*sin(8.143*abs(q.y)))-.5)*.19;
    float line=min(fold,cut);
    // Growth follows each scute from the sulcus inward. The central
    // scutes stay pale. Old edges take on a warm, uneven amber tone.
    float side=abs(q.y)/(.474*(1.+.161*q.x/.648));
    float outline=length(vec2(q.x/.648,side));
    float edge=smoothstep(.51,1.,outline);
    float band=fract(q.x*5.26+.131-.199*sin(8.143*abs(q.y)))-.5;
    float grain=noise(q*1.417);
    float ridge=min(.176,fold)*.19;
    float distanceToRim=min(1.-outline,ridge*5.7);
    vec2 radial=vec2((abs(band)-.5)*1.976,.572-1.57*distanceToRim);
    float amber=smoothstep(.0,.11,.115-line)*(.67+.33*grain);
    float ring=length(radial)+.029*grain;
    float level=1.-smoothstep(.009,.067,fwidth(ring));
    float streaks=level*(.5+.5*cos(67.*ring+sin(ring*17.)))*detail;
    colour=mix(colour,vec3(.569,.284,.111),.212*edge+.27*amber);
    colour*=.942+.126*grain+.061*streaks;
    colour+=vec3(.104,.074,.041)*smoothstep(.003,.013,line)*(1.-smoothstep(.013,.04,line))*detail;
    colour*=.557+.443*smoothstep(.001,.007+fwidth(line),line);
  }else if(part>=11.&&part<=13.){
    vec2 plane=(part==11.?vec2(Q.x,Q.y+.516*abs(Q.z)):Q.xz);
    vec2 cells=plane*(part==11.?25.14:19.69);
    float width=max(.013,length(fwidth(cells))*.47);
    float seam=scales(cells,width);
    float islands=1.-smoothstep(.08,.336,width);
    float belly=1.-smoothstep(-.107,.008,Q.y);
    colour=mix(colour,vec3(.851,.847,.579),.636*belly);
    colour=mix(colour,vec3(.941,.879,.619),seam*.717*islands*detail);
    colour*=.817+.251*noise(plane*.407);
  }
  return colour;
}
vec3 rayPaint(vec3 colour,float part){
  float side=abs(Q.z)/1.462;
  float h=Q.y-.019*side*side+.021*side;
  float top=smoothstep(-.019,.009,h);
  if(part==15.)top=smoothstep(-.059,.003,Q.y);
  vec2 cells=Q.xz*vec2(9.07,8.37);
  cells.x+=.5*mod(floor(cells.y),2.);
  vec2 id=floor(cells);
  vec2 jitter=(vec2(hash(id),hash(id+.79))-.5)*.353;
  float d=length(fract(cells)-.5-jitter);
  float r=.113+.097*hash(id+5.228);
  float w=max(.012,.488*length(fwidth(Q.xz)*8.71));
  float flecks=varnish(d-r,w)*(1.-smoothstep(.22,.52,w));
  float edge=1.-smoothstep(1.23,1.461,abs(Q.z));
  vec3 back=mix(colour,vec3(.815,.934,.957),flecks*edge);
  vec3 belly=mix(vec3(.37,.538,.643),vec3(.966,.951,.866),edge);
  if(part==15.){
    // Roll the lip colour around the same oval used for the snout.
    // Its narrow top surface must not read as part of the white belly.
    float rim=length((Q.xz-vec2(.744,0.))/vec2(.174,.142));
    float mantle=smoothstep(.625,.814,Q.x);
    float tip=smoothstep(.59,.989,rim)*mantle;
    float fold=1.-smoothstep(.0,.061,abs(Q.y+.059));
    back=mix(back,vec3(.132,.229,.295),.714*mantle);
    // Keep a narrow cream margin visible against the dark sea. Let the
    // underside recover its pale colour around the mouth and nostrils.
    float cheek=smoothstep(.44,.71,Q.x);
    float lower=1.-smoothstep(-.094,-.06,Q.y);
    float border=1.-smoothstep(.002,.019,abs(Q.y+.061));
    vec3 margin=vec3(.878,.789,.627);
    belly=mix(belly,vec3(.632,.527,.431),(.348+.381*fold)*cheek);
    belly=mix(belly,vec3(.434,.318,.277),tip*.567);
    belly=mix(belly,margin,.73*lower+.26*border*tip);
    top=max(top,.397*mantle*smoothstep(-.061,-.038,Q.y));
  }
  return mix(belly,back,top);
}
void coat(inout vec3 a,inout float gloss,inout float translucency,vec3 n,vec3 ray,float detail){
  float kind=V.x,part=V.y;
  if(kind<=27.){
    if(part==0.)a=fishPaint(kind,a,detail);
    if(part>=1.&&part<=3.){
      float edge=part==2.?U.y:U.x;
      float rays=part==2.?U.x:part==3.?U.y:.5+Q.y/max(.051,.089+U.x*.27);
      float lobe=cos(92.402*rays+.612*sin(8.41*edge));
      float highlight=smoothstep(.51,.98,lobe)*(1.-smoothstep(.015,.074,fwidth(rays)));
      float line=smoothstep(.82,.906,edge);
      vec3 pigment=kind==25.?vec3(.059,.1,.137):kind==26.?vec3(.035,.089,.226):vec3(.994,.57,.098);
      a=mix(a,pigment,.891*line);
      a=mix(a,vec3(1.,.947,.816),.66*smoothstep(.95,.995,edge));
      a+=vec3(.095,.092,.061)*highlight;
      translucency=.371;
    }
  }else if(kind==28.){
    a=turtlePaint(a,part,detail);
    if(part==9.||part==10.)gloss=.384;
  }else if(kind==29.&&(part==0.||part==15.)){
    a=rayPaint(a,part);
    gloss=part==15.?.109:.213;
    translucency=part==15.?.036:.145;
  }
  if(part==4.||part==5.){
    float rim=pow(1.-max(0.,dot(-ray,n)),2.);
    a+=vec3(.108,.195,.252)*rim;
    gloss=.736;
  }
  if(part==7.)gloss=.943;
}
`
