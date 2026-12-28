// Shared by the perspective and cutaway passes. IDs below 100 are reserved
// for unpowered surfaces. The digits on each gauge are painted scale marks.
export const cafeFinish = {
  case: [66, 1],
  paint: 66,
  brass: [67, .26],
  brushed: [67, .385],
  nickel: [67, .22],
  porcelain: 68,
  cup: [68, 1],
  dial: 69,
  display: 70,
  coffee: 71,
  crumb: 72,
  tile: 73,
  floor: 74,
  weave: 75,
  steam: 76,
  tray: 77,
  spindle: [78, 1],
  slab: [78, 2],
  crosspiece: [78, 0],
}

export const cafeSurfaceShader = `
float cafeStroke(float d,float w,float aa){
 return 1.-smoothstep(w-aa,w+aa,abs(d));
}
float cafePanel(vec2 p,vec2 extent,float radius){
 vec2 b=abs(p)-extent+radius;
 return length(max(b,0.))+min(max(b.x,b.y),0.)-radius;
}

// A powder-coated dial, ceramic scale, sweet spot and a red overpressure
// arc. UVs and the projected width keep ticks attached at all resolutions.
vec3 brewDial(vec2 p,vec3 ink){
 float r=length(p), a=atan(p.x,p.y+.000001);
 float aa=max(.002,length(fwidth(p))*.52);
 float ticks=(a+2.40)/.20, stepNo=floor(ticks+.5);
 float major=1.-step(.5,mod(stepNo,4.));
 float angular=abs(ticks-stepNo)*.2*r;
 float sweep=1.-smoothstep(2.40,2.40+aa,abs(a));
 float alive=sweep*(1.-smoothstep(.08,.22,aa));
 vec3 scale=mix(ink*1.13,vec3(.98,.842,.556),cafeStroke(r-.895,.012,aa));
 vec3 band=mix(vec3(.313,.774,.624),vec3(.973,.36,.212),step(1.,a));
 float ribbon=cafeStroke(r-.784,.044,aa)*alive*smoothstep(-.71,-.66,a);
 scale=mix(scale,band,ribbon);
 float wheel=step(.43,r)*step(r,.89)*cafeStroke(angular,mix(.013,.024,major),aa);
 wheel*=smoothstep(.66-major*.148-aa,.66-major*.148+aa,r);
 scale=mix(scale,vec3(1.,.934,.803),wheel*alive);
 float button=1.-smoothstep(.238-aa,.238+aa,r);
 return mix(scale,ink*.54,button);
}

vec3 tillFace(vec2 p){
 float aa=max(.003,length(fwidth(p))*.54);
 vec3 c=vec3(.057,.138,.163);
 // A receipt icon and two miniature item lines. No generated text or
 // dependency on the UI font atlas.
 float frame=cafePanel(p+vec2(.266,0.),vec2(.135,.279),.023);
 c=mix(c,vec3(.596,.895,.784),1.-smoothstep(-aa,aa,frame));
 for(int i=0;i<3;i++){
   float y=float(i)*.144-.144;
   float line=cafePanel(p-vec2(.116,y),vec2(i==0?.128:.18,.023),.017);
   c=mix(c,i==0?vec3(.995,.672,.233):vec3(.644,.807,.743),1.-smoothstep(-aa,aa,line));
 }
 return c;
}

vec3 beanSeal(vec3 base,vec3 q,float aa){
 vec2 r=mat2(.86,-.51,.51,.86)*(q.xy-vec2(0.,.081));
 float seed=length(r*vec2(1.41,1.));
 float slit=cafeStroke(r.x+.0034*sin(r.y*132.),.0014,aa);
 float mask=(1.-smoothstep(.022-aa,.022+aa,seed))*(1.-slit)*step(.059,q.z);
 return mix(base,vec3(.123,.346,.303),mask*(1.-smoothstep(.002,.009,aa)));
}

float cafeNoise(vec2 xy){
 vec3 p=fract(xy.xyx*vec3(.1031,.11369,.13787));
 p+=dot(p,p.yzx+19.19);
 return fract((p.x+p.y)*p.z);
}

vec3 rosetta(vec2 p,float milk){
 float aa=max(.004,.53*length(fwidth(p)));
 float r=length(p);
 float ring=r+.012*sin(17.*p.x+9.*p.y)+.008*cos(21.*p.y);
 float coarse=1.-smoothstep(.048,.21,aa);
 float swirl=.5+.5*cos(34.*r+1.8*sin(p.y*7.+3.*p.x));
 vec3 espresso=mix(vec3(.295,.126,.068),vec3(.68,.334,.151),smoothstep(.56,.97,ring));
 vec3 crema=mix(vec3(.687,.36,.175),vec3(.921,.599,.322),smoothstep(.713,.936,ring));
 crema*=1.+.056*(swirl-.5)*coarse;
 vec3 drink=mix(espresso,crema,smoothstep(.06,.727,milk));
 drink*=1.-.35*smoothstep(.929,1.,ring);
 // Pour a succession of mirrored leaves. Pull the pale central stem
 // down through a pair of rounded lobes in the last part of the pour.
 p.x+=.018*sin(5.*p.y);
 float x=abs(p.x), leaves=0.;
 for(int i=0;i<5;i++){
   float j=float(i), reach=.662-.073*j;
   float u=x/reach;
   float lobe=.064+.048*sin(u*3.14159);
   float y=.443-j*.195-.268*u*u+.063*sin(3.14159*u);
   float tip=length(vec2((u-.44)*1.76,(p.y-y)/lobe))-1.;
   leaves=max(leaves,(1.-smoothstep(-10.*aa,10.*aa,tip))*smoothstep(j*.115,j*.115+.223,milk));
 }
 float heart=length(vec2(x-.108,p.y+.501))-.143;
 heart=min(heart,max(.957*x+.68*(p.y+.41)-.154,-p.y-.531));
 float stem=max(x-.026,max(p.y-.68,-p.y-.417));
 float pull=1.-smoothstep(-aa,aa,min(heart,stem));
 float white=max(leaves,pull*smoothstep(.69,.98,milk));
 return mix(drink,vec3(1.,.947,.777),white*coarse);
}

vec3 toast(vec3 base,vec3 q,vec3 n,vec2 variant){
 bool crust=variant.x==1.;
 bool cut=variant.x==3.;
 vec2 st=cut?vec2(q.z*2.,q.y*.14):abs(n.y)>.60?q.xz:vec2(q.z+sign(q.z)*q.x*-.42,q.y*.21);
 // Project along each sloping side. The two halves face opposite ways
 // after the cut, so the underside must retain the same pore size.
 if(!cut&&abs(n.y)<.60)st.x=abs(q.x)<.032?q.z:(q.z-sign(q.z)*q.x)*.7071;
 st.x+=variant.y*2.6;
 st=mat2(.91,.413,-.413,.91)*st;
 st+=.007*vec2(sin(st.y*38.+st.x*22.),sin(st.x*36.+st.y*14.));
 vec2 px=fwidth(st);
 float broad=1.-smoothstep(.018,.106,max(px.x,px.y));
 float radius=.247+.048*sin(13.*st.y+2.*sin(21.*st.x));
 float fleck=0.;
 for(int i=0;i<2;i++){
   float s=i==0?13.:34.;
   vec2 cell=st*s;
   float grain=cafeNoise(floor(cell));
   vec2 d=fract(cell)-.5+.51*(vec2(cafeNoise(floor(cell)+4.),cafeNoise(floor(cell)+7.))-.5);
   float r=radius*(.28+.83*grain);
   float aa=max(.019,length(px)*s*.51);
   float pore=1.-smoothstep(r-aa,r+aa,length(d));
   fleck+=(.087*(grain-.5)-.227*pore+.067*cafeStroke(length(d)-r,.071,aa))*(1.-smoothstep(.257,.845,aa));
 }
 if(variant.x==2.&&n.y>.56){
   float rib=abs(fract(3.514*q.z+.496+.012*sin(q.x*26.))-.5);
   float line=1.-smoothstep(.053,.154,rib);
   float t=smoothstep(.001,.081,q.x)*(1.-smoothstep(.783,.924,abs(q.z)+q.x));
   base=mix(base,vec3(.57,.233,.086),.688*line*t*broad);
 }
 if(crust)base*=.917+.19*smoothstep(-.5,.46,q.y)+.051*cos(q.z*31.+sin(q.x*23.))*broad;
 else if(!cut)base*=1.-.122*smoothstep(.584,.98,length(q.xz));
 return base*(1.+fleck*vec3(.77,1.,1.34));
}

// Static, measured footprints on the maple. Q is the same unrotated
// counter geometry for both cameras, including a rotated shop lot.
float counterContact(vec3 q,float ny){
 if(ny<.55)return 1.;
 vec2 p=vec2(-.916,-.88)+q.xz*vec2(3.943,.637);
 float d=cafePanel(p-vec2(.205,-.932),vec2(.3775,.2545),.022);
 d=min(d,cafePanel(p-vec2(-1.23,-.993),vec2(.309,.1985),.045));
 d=min(d,cafePanel(p-vec2(.812,-.885),vec2(.0985,.057),.014));
 d=min(d,min(length(p-vec2(-2.62,-.702)),length(p-vec2(-2.368,-.702)))-.101);
 float detail=1.-smoothstep(.022,.073,length(fwidth(p)));
 return 1.-detail*(.365*exp(-max(0.,d)*133.)+.249*exp(-max(0.,d)*31.));
}

vec3 cafeFloor(vec3 base,vec2 p){
 vec2 g=p*vec2(.58,3.1847);
 float row=floor(g.y);
 g.x+=.841*cafeNoise(vec2(1.7,row));
 vec2 board=floor(g), local=fract(g)-.5;
 float tint=cafeNoise(board);
 // Follow the long grain of each board. Continuous gradients across
 // board IDs avoid artificial mip blurring at the end of a plank.
 vec2 uv=vec2(g.x*.59+tint,g.y*.542+tint*4.67);
 vec2 scale=vec2(.342,1.726);
 float fiber=textureGrad(maple,uv,dFdx(p)*scale,dFdy(p)*scale).r;
 vec2 edge=(.5-abs(local))*vec2(1.724,.314);
 float seam=min(edge.x,edge.y),aa=max(.0002,.45*length(fwidth(p)));
 float detail=1.-smoothstep(.021,.071,aa);
 float join=1.-smoothstep(.002-aa,.004+aa,seam);
 float glint=cafeStroke(seam-.007,.0014,aa);
 float ao=1.-smoothstep(.0,.21,2.15-abs(p.y));
 float shadow=cafePanel(p-vec2(-.916,-.88),vec2(1.89,.265),.04);
 vec2 desk=vec2(abs(p.x)-1.77,p.y-1.35);
 shadow=min(shadow,cafePanel(vec2(abs(desk.x)-.46,desk.y),vec2(.065,.236),.019));
 shadow=min(shadow,length(abs(desk+vec2(0.,.627))-vec2(.212,.191))-.023);
 shadow=min(shadow,length(p-vec2(.919,1.82))-.151);
 base*=.944+.116*tint-.128*ao;
 base*=1.+.287*(fiber-.5)*vec3(.8,1.,1.08);
 base*=1.+detail*(.09*glint-.34*join);
 base*=1.-.378*exp(-max(shadow,0.)*36.)-.219*exp(-max(shadow,0.)*6.);
 return base;
}

vec3 upholstery(vec3 base,vec2 st){
 vec2 thread=st*vec2(191.,227.);
 float detail=1.-smoothstep(.28,1.31,length(fwidth(thread)));
 vec2 filaments=cos(thread*6.28318);
 float crosshatch=filaments.x*filaments.y;
 float fleck=cafeNoise(floor(thread*.5));
 base*=1.+(.066*crosshatch+.089*(fleck-.5))*detail;
 return base;
}

// Linear local geometry supplies reflections. The diffuse pass, light
// switches, exterior mist, shadows and cutaway AO still belong to the game.
vec3 cafeSurface(inout vec3 base,vec3 p,vec3 q,vec3 n,vec3 eye,vec4 tag,float day,float lamps){
 float style=tag.x, size=length(fwidth(p));
 float fine=1.-smoothstep(.005,.024,size);
 vec3 reflected=reflect(-eye,n);
 float facing=clamp(dot(n,eye),0.,1.);
 float rim=pow(1.-facing,3.);
 float rough=.318, metal=0.;
 vec3 extra=vec3(0.);
 if(style==78.){
   // Turned spindles use the lathe's Y, seats and slabs the XZ plane.
   vec2 aligned=tag.y==1.?q.yx:tag.y==2.?q.xz:q.xy;
   base*=counterMaple(vec3(aligned.x*.76,0.,aligned.y*1.26),1.,.282);
   rough=.46;
 }else if(style==77.){
   base*=counterMaple(q,n.y,.288);
   if(n.y>.55){
     vec2 local=vec2(.745,.406)*q.xz;
     // A sliding plate stays on the tray. The second contact appears
     // only when the barista actually lowers the cup.
     float plate=length(local+vec2(.169,0.))-.128;
     float mug=length(local-vec2(.189,0.))-.056;
     float occlusion=.54*exp(-max(0.,plate)*32.)+tag.y*(.41*exp(-max(0.,mug)*69.)+.264*exp(-max(0.,mug)*24.));
     base*=1.-min(occlusion,.73);
   }
   return vec3(0.);
 }else if(style==66.){
   // A pressed flange around the original three hollow cooling slots.
   // Use the actual recess depth for occlusion, not screen-space stripes.
   if(tag.y==1.){
     float vent=(1.-smoothstep(-.208,-.19,q.x))*step(.36,q.z);
     base*=1.-.76*vent*smoothstep(.002,.050,.5-q.z);
     base*=1.-.20*step(-.19,q.x)*step(.36,q.z)*smoothstep(.003,.032,.5-q.z);
     base*=.975+.04*q.y;
   }else rough=.367;
 }else if(style==67.){
   metal=1.;
   rough=tag.y;
   // Narrow hairline variations in part coordinates, filtered before
   // they shrink below one pixel.
   float g=q.y*164.+.94*sin(q.z*9.);
   float detail=1.-smoothstep(.5,2.65,fwidth(g));
   base*=.966+.032*detail*sin(g+.37*sin(3.*g));
 }else if(style==68.){
   rough=.202;
   if(tag.y==1.){
     float aa=max(.0003,size*.48);
     float edge=cafeStroke(q.y-.122,.0023,aa);
     float foot=cafeStroke(q.y-.011,.0036,aa);
     base=beanSeal(base,q,aa);
     base=mix(base,vec3(.746,.413,.186),fine*max(foot,.79*edge));
     base*=.859+.141*smoothstep(.005,.066,q.y);
   }
 }else if(style==69.){
   rough=.16;
   base=brewDial(q.xy*2.,base);
   float pane=1.-smoothstep(.071,.132,abs(q.x+.43*q.y+.21));
   extra+=vec3(.042,.073,.078)*pane*fine;
 }else if(style==70.){
   base=mix(vec3(.068,.099,.117),tillFace(q.xy),lamps);
   extra+=base*lamps*(.102+.216*(1.-day));
   rough=.19;
 }else if(style==71.){
   base=rosetta(q.xz*2.,tag.y);
   rough=.204+.047*tag.y;
 }else if(style==72.){
   base=toast(base,q,n,tag.yz);
   return vec3(0.);
 }else if(style==73.){
   vec2 st=q.xy*vec2(.32,.152);
   float d=cafePanel(st,vec2(.158,.074),.009);
   float aa=max(.0007,.57*length(fwidth(st)));
   float lip=1.-smoothstep(.002-aa,.009+aa,-d);
   float bevel=cafeStroke(d+.006,.0024,aa);
   float tint=.017*cos(st.x*31.+sin(st.y*44.)+tag.y);
   base*=.962+tint-.19*lip*fine+.198*bevel*fine*smoothstep(-.088,.066,st.y);
   rough=.232+.119*lip;
 }else if(style==74.){
   base=cafeFloor(base,q.xz*tag.zw);
   rough=.494;
 }else if(style==75.){
   vec2 st=tag.y==2.?q.xy:q.xz;
   if(tag.y==3.)st*=tag.zw;
   base=upholstery(base,st);
   float shade=1.-smoothstep(.002,.043,length(fwidth(st)));
   if(tag.y==2.){
     vec2 tuft=vec2(st.x-clamp(floor(st.x/.119+.5),-1.,1.)*.119,st.y+.005);
     base*=1.-.39*exp(-dot(tuft,tuft)*1471.)*shade;
   }
   return vec3(.038,.061,.059)*rim*(.31+.52*day+.17*lamps);
 }
 vec3 glow=vec3(1.,.771,.497)*lamps*mix(.96,.48,day);
 vec3 sky=vec3(.777,.92,1.)*mix(.095,.977,day);
 float pane=exp(-34.*pow(abs(reflected.x+.38*reflected.z+.34),2.));
 float upper=smoothstep(-.42,.85,reflected.y);
 float strip=exp(-155.*pow(abs(reflected.y-.32+.07*reflected.x),2.));
 vec3 proxy=sky*(.091+.43*pane+.49*upper)+glow*(.106+.54*strip);
 vec3 specColor=mix(vec3(.042),mix(vec3(.52),base,.72),metal);
 vec3 reflection=finishLobe(n,eye,normalize(vec3(-.48,.54,.69)),rough,specColor,.23)*sky;
 reflection+=finishLobe(n,eye,normalize(vec3(.61,.74,.27)),rough,specColor,.28)*glow;
 if(metal>.5){
   base*=.48+.22*upper+.081*strip;
   extra+=proxy*mix(base,vec3(1.),.22)*(.52+.25*rim);
   extra+=.46*reflection/(1.+reflection*1.7);
 }else{
   base*=.957;
   extra+=proxy*(.057+.152*rim)+.92*reflection/(1.+reflection*4.);
 }
 return mix(extra*.53,extra,fine);
}
`
