import { plantMotion } from './plantMotion.ts'
import { trafficShader } from './vehicleSurface.ts'
import { larchShader } from './mountainPath.ts'
import { rimShader } from './riparian.ts'
import { farmSoil } from './farmyard.ts'
import { cropShader } from './crops.ts'
import { snowShader } from './watershed.ts'
import { mineralShader } from './gneiss.ts'
import { swardShader } from './sward.ts'
import { roadMaterial } from './bitumen.ts'
import { civicShader } from './civicSurface.ts'
import { atlasShader } from './signAtlas.ts'
import { facadeShader } from './facadeSurface.ts'
import { curtainShader } from './curtainWall.ts'
import { goodsShader } from './goodsSurface.ts'
import { companionShader } from './companionSurface.ts'
import { homeShader } from './houseSurface.ts'
import { poolShader } from './poolSurface.ts'
import { kilnShader } from './kiln.ts'
import { porchShader } from './porchSurface.ts'
import { wovenShader } from './woven.ts'
import { portraitShader } from './portraitSurface.ts'
import { localShadeShader } from './localShade.ts'
import { cafeSurfaceShader } from './cafeSurface.ts'
import { finishShader } from './finishes.ts'
import { roomShader } from './roomShader.ts'
import { wetPostShader, wetStreetShader } from './wetStreet.ts'
import { tideShader } from './shoreline.ts'
import { outcropShader } from './outcrop.ts'
import { plantingShader } from './planting.ts'
import { tactileShader } from './tactile.ts'
import { pavingShader } from './paving.ts'
import { quiltMaterial } from './quilt.ts'
import { brickShader } from './brick.ts'
import { mapleShader } from './maple.ts'
// Colours are authored in display space. These shaders form a single display-referred pipeline.
export const common = `
uniform float day, dusk, time, wet, hour, rain, vista;
uniform vec3 sun, haze, topSky;
uniform sampler2D grain;
float hash(vec2 p){
 vec3 q=fract(p.xyx*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);
 return fract((q.x+q.y)*q.z);
}
float noise(vec2 p){return texture2D(grain,p).r;}
vec3 mist(vec3 c,vec3 pos){
 float d=length(cameraPosition-pos);
 if(cameraPosition.y< -1. && pos.z>190. && cameraPosition.z>200.){
   float spark=.5+.5*sin(pos.x*4.+sin(pos.z*3.+time*.96)+time*.77)*sin(pos.z*2.4+sin(pos.x*2.-time*.72));
   vec3 lit=c*vec3(.73,1.07,1.11)+vec3(.068,.16,.14)*pow(spark,4.);
   return mix(lit,vec3(.048,.44,.52),1.-exp(-d*.068));
 }
 float altitude=max(abs(cameraPosition.y),vista*.87);
 float mapView=smoothstep(55.,236.,altitude);
 float air=max(0.,d-62.-altitude*.91);
 float a=air*mix(.00107,.00019,mapView)*(1.+rain*.93);
 float cloud=1.-exp(-a*a*1.34-a*.26);
 return mix(c,haze,min(.94,cloud));
}
vec3 skyColor(vec3 r){
 float f=pow(1.-clamp(r.y,0.,1.),4.);
 vec3 c=mix(topSky,haze,f);
 float l=max(0.,dot(r,sun));
 c+=mix(vec3(.66,.83,1.),vec3(1.,.56,.19),day)*(pow(l,12.)*.42*dusk+pow(l,160.)*(.07+day*.2)+smoothstep(.99966,.99974,l)*(.57+.31*day))*(1.-rain);
 return c;
}
`
export const vert = `
attribute vec3 tint;
attribute vec4 fx;
uniform float time;
${plantMotion}
varying vec3 P,N,C,Q,F;
varying vec2 U;
flat varying vec4 V;
void main(){
 mat3 m=mat3(instanceMatrix);
 vec3 size=vec3(length(m[0]),length(m[1]),length(m[2]));
 vec4 p=instanceMatrix*vec4(position,1.);
 if(fx.x==4.)movePlant(p,fx,cameraPosition);
 if(fx.x==27.){
   float line=position.z*10.-.2*sin(.74*p.x+time*1.2)-.14*sin(1.67*p.x-time);
   p.y+=size.y*exp(-line*line*(line<0.?.41:.25))*(1.-smoothstep(.38,.5,abs(position.x)))*(.99+.073*sin(p.x*1.52+time));
 }
 if(fx.x==22.)p.yz+=fx.zw*(fract(time*fx.y+.5)-.5);
 P=p.xyz;N=normalize(m*(normal/(size*size)));
 // Ground cover is a sheared tangent frame on a hillside. Keep the
 // inverse transpose valid on all slopes and on flat roadside beds.
 if((fx.x==60.&&fx.y==1.)||(fx.x==4.&&(fx.y==1.||fx.y==4.)))N=normalize(mat3(cross(m[1],m[2]),cross(m[2],m[0]),cross(m[0],m[1]))*normal);
 C=tint;Q=fx.x==48.?position*size:position;V=fx;U=uv;F=normal;
 gl_Position=projectionMatrix*viewMatrix*p;
}`
const shade = `
uniform highp sampler2DShadow depthMap;
uniform mat4 lightPV;
uniform float px;
float shadows(vec3 p,float bias){
 vec3 s=(lightPV*vec4(p,1.)).xyz*.5+.5;
 if(abs(s.x-.5)>.498||abs(s.y-.5)>.498)return 1.;
 s.z-=bias*px;
 // Rotate the four bilinear taps off the texel axes. Broaden the
 // penumbra in overcast light, keeping the same number of depth reads.
 float radius=px*(.84+.68*rain+.21*dusk);
 vec3 dx=vec3(.88,.41,0.)*radius,dy=vec3(-.41,.88,0.)*radius;
 return .25*(texture(depthMap,s+dx)+texture(depthMap,s-dx)+texture(depthMap,s+dy)+texture(depthMap,s-dy));
}`
const foliageLight=`
   vec2 loc=P.xz+P.y*vec2(.51,.78);
   float branch=noise(loc*.009);
   float speck=noise(loc*.052);
   float canopy=smoothstep(-.55,.41,Q.y+.19*n.y+.37*(branch-.5));
   amb*=.57+.47*canopy+.16*branch;
   a*=mix(vec3(.68,.84,.8),vec3(1.1,1.02,.98),canopy)*(.68+.36*branch+.36*speck);
`
const foliageTone=`
   if(V.z==1.||V.z==2.){
     amb*=mix(1.095,.756,canopy);
     a=mix(a,clamp(a,vec3(.21,.125,.112),vec3(1.,.858,.81)),.792);
   }
   soft=.35;
`

export const frag =
  common +
  shade +
  `
varying vec3 P,N,C,Q,F;
varying vec2 U;
flat varying vec4 V;
uniform sampler2D signs;
${atlasShader}
${mapleShader}
${cafeSurfaceShader}
${finishShader}
${quiltMaterial}
${pavingShader}
${tactileShader}
uniform vec4 jets[2];
uniform vec4 subject;
// The daylight shadow map is cached. Project a soft silhouette on the apron
// every frame so a departing jet never leaves a stationary shadow at its gate.
float jetShade(vec4 f){
  float h=f.z+1.52;
  vec2 pos=P.xz-f.xy+sun.xz*h/max(.24,sun.y);
  if(abs(pos.x)>16.||abs(pos.y)>16.||h>38.)return 0.;
  float a=cos(f.w),b=sin(f.w);
  vec2 q=mat2(a,b,-b,a)*pos;
  q.y=abs(q.y);
  float edge=.13+h*.055;
  float body=length(q-vec2(clamp(q.x,-6.16,7.56),0.))-1.;
  float wing=max(abs(q.x+q.y*.34)-1.81+.14*q.y,q.y-8.39);
  float tail=max(abs(q.x+6.36+q.y*.52)-1.+q.y*.154,q.y-3.26);
  float sd=min(body,min(wing,tail));
  return (1.-smoothstep(-edge,edge,sd))*(1.-smoothstep(6.,38.,h));
}
uniform float terrace,capture;
${wetStreetShader}
${roomShader}
${portraitShader}
${wovenShader}
${homeShader}
${goodsShader}
${civicShader}
${facadeShader}
${brickShader}
${roadMaterial}
${swardShader}
${mineralShader}
${trafficShader}
${curtainShader}
${companionShader}
${porchShader}
${kilnShader}
${poolShader}
${localShadeShader}
void main(){
 if(capture>.5 && P.y<-.873)discard;
 // Keep the traffic legend consistent across seasons, shadows and night lighting.
 if(V.x==30.){gl_FragColor=vec4(C,1.);return;}
 if(V.x==27.){
   float n=noise(P.xz*.04+vec2(time*.012,-time*.036));
   float f=smoothstep(.23,.49,P.y+.33+n*.39+.07*sin(P.x*7.1));
   vec3 c=mix(mix(vec3(.071,.443,.53),vec3(.165,.78,.75),P.y+.92),vec3(.83,1.,.99),f);
   gl_FragColor=vec4(mist(c*(.45+.55*day),P),1.);return;
 }
 if(subject.w>0.){
  vec3 a=subject.xyz-cameraPosition,b=P-cameraPosition;
  float t=dot(a,b)/max(dot(a,a),.01);
  float side=length(b-a*t);
  if(t>0.&&t<1.&&length(P-subject.xyz)>subject.w*1.65 && side<subject.w*(.53+.84*t) && P.y>subject.y-.44){
   float edge=smoothstep(subject.w*.76,subject.w*1.28,side);
   if(hash(floor(gl_FragCoord.xy))>.065+edge)discard;
  }
 }
 vec3 n=normalize(N), eye=normalize(cameraPosition-P);
 vec3 a=C, em=vec3(0.),spec=vec3(0.);
 float amb=1.,soft=0.;
#ifdef UTOPIA_CROPS
 // Fields require both faces. Do not compile a second copy of the
 // whole building, transport and portrait shader for this material.
 const float sty=4.;
 float lit=1.-day;
 if(!gl_FrontFacing)n=-n;
 {
   ${foliageLight}
   ${cropShader}
   ${foliageTone}
 }
#else
 bool wired=V.x>=100., power=V.x>=100.&&V.x<200.;
 float sty=V.x-(wired?(power?100.:200.):0.), lit=1.-day;
 if(sty==4.&&V.y<0.)sty=23.;
 if(sty>=63.&&sty<=65.)a=finishSurface(a,Q,U,n,eye,sun,V.xy);
 float fixture=wired?(power?1.:0.):(terrace<2.5?1.:0.);
 if(sty>=66.&&sty<=78.)spec=cafeSurface(a,P,Q,n,eye,vec4(sty,V.yzw),day,fixture);
 if(sty>=79.&&sty<=82.)spec=portraitFinish(a,Q,n,eye,sun,V,day,fixture);
 if(sty==94.&&F.y>.5){
   if(V.w>0.)spec=parkWater(a,n,eye,Q.xz,V.yz,V.w);
   else if(V.w<0.)spec=parkPaving(a,Q.xz,-V.w);
   else spec=swimWater(a,n,eye,Q.xz,V.yz);
 }
 if(sty==96.&&V.y==5.){
   float r=length(Q.xz);
   a*=1.-.287*(1.-smoothstep(.065,.485,r));
   if(V.z>.5)sty=8.;
 }else if(sty==96.)spec=yardFinish(a,P,Q,U,n,eye,V.y);
 if(sty==95.)spec=exteriorFinish(a,P,Q,n,eye,V.y);
 if(sty==34.)spec=honedStone(a,n,P,Q,eye,sun,V.yzw,day,wet);
 if(sty==35.)spec=balconyGlass(a,n,Q,eye,V.yz,day);
 if(sty==36.){
   if(V.z==1.)a*=1.-.49*smoothstep(.12,.24,abs(Q.x));
   if(V.z==2.)spec=sailRibs(a,n,P,U,eye,sun,day,em);
   else spec=architecturalMetal(a,n,P,eye,sun,V.y,day);
 }
 if(sty==43.)spec=solarGlass(a,Q,n,eye,sun,day);
 if(sty==42.)spec=lathedStone(a,n,P,Q,eye,sun,day);
 if(sty==44.)spec=roadFinish(a,n,P,eye,sun,sty,0.,day,wet);
 if(sty==45.)spec=streetCasting(a,n,P,Q,eye,sun,V.y,day,wet);
 if(sty>=48.&&sty<=52.)spec=autoFinish(a,P,Q,n,eye,sun,V,day,wet);
 if(sty==47.){
   spec=streetEnamel(a,n,P,Q,eye,sun,V.y,day,wet);
   if(V.y==2.){
     float lip=smoothstep(.003,.04,U.x)*(1.-smoothstep(.096,.43,U.x));
     a=mix(a,vec3(.638,.706,.654),lip*.83);
     a*=1.-.858*smoothstep(.09,.854,U.x);
     spec*=1.-.93*smoothstep(.17,.89,U.x);
   }
 }
 if(sty==46.&&V.w==4.){
   a=tideFinish(limestone,a,U,P,V.y,n);
   spec=roadFinish(a,n,P,eye,sun,58.,0.,day,wet);
 }else if(sty==46.){
   vec2 p=Q.xz*V.yz;
   if(V.w==2.){
     float along=V.y>V.z?p.x:p.y;
     float t=along/.037;
     float slot=1.-smoothstep(.186,.249,abs(fract(t)-.5));
     a*=1.-.64*slot*(1.-smoothstep(.21,.63,fwidth(t)));
   }else if(V.w>.5)a=tactileStrip(a,Q.xz,V.yz,n);
   else a=pavingStone(a,vec2(p.x,p.y+4.73),false,n);
   spec=roadFinish(a,n,P,eye,sun,sty,0.,day,wet);
 }
 if(sty==22.){
   float t=Q.x*62.;
   float vis=1.-smoothstep(.156,.62,fwidth(t));
   float q=fract(t);
   float tooth=1.-smoothstep(.093,.176,abs(q-.5));
   a*=1.-vis*tooth*.439;
   spec=vis*(1.-smoothstep(.041,.123,abs(q-.306)))*vec3(.127,.149,.16);
 }
 if(sty==41.)a=runningField(Q,n);
 if(sty==40.)spec=masonryFinish(a,n,P,Q,eye,sun,V.yzw,day,wet);
 if(sty==39.)spec=civicFinish(a,n,Q,eye,sun,V.yz,day);
 if(sty==99.)spec=marketFinish(a,n,P,Q,U,eye,sun,V.yzw,day,fixture);
 if(sty==98.)spec=petFinish(a,n,Q,eye,sun,V.y,day,fixture);
 if(sty==97.)spec=homeFinish(a,n,P,Q,U,eye,sun,V.yzw,day,fixture);
 if(sty==93.)spec=firedClay(a,n,P,eye,U,V,sun,day,wet);
 if(sty==92.){
   if(V.y==5.)a=finishSurface(a,Q,U,n,eye,sun,vec2(63.,V.z));
   spec=entryFinish(a,Q,n,eye,sun,day,V.y,em);
   if(V.y==0.&&V.w>0.){
     float bounce=.128/(.61+dot(V.zw,V.zw));
     em+=lit*a*vec3(1.,.844,.571)*bounce;
   }
 }
 if(sty>=83.&&sty<=91.)spec=garmentFinish(a,Q,U,n,eye,sun,sty,day,fixture);
 if(sty==57.) a=quiltColor(a,U);
 if(sty==58.||sty==59.){
   bool rim=sty==59.;
   vec2 p=V.y==0.?U:vec2(Q.x*V.y,(rim?3.12:4.14)+Q.z*V.z*(rim?.16:2.2));
   if(V.w!=2.)a=pavingStone(a,p,rim,n);
   if(!rim)a=tactileTile(a,p,n,V.w);
   spec=roadFinish(a,n,P,eye,sun,sty,0.,day,wet);
 }
 bool roundBay=sty==13.||sty==32.;
 bool curtain=sty==1.||roundBay||sty==31.||sty==33.;
 bool facade=(sty>=31.&&sty<=33.)||sty==37.;
 if(sty==37.)sty=2.;
 // Homes reserve the street-facing ground floor for a real entrance and
 // separate panes. The upper and rear windows still share the wall mesh.
 bool homeWall=sty==54., casement=sty==55.;
 if((curtain||sty==2.||homeWall||casement) && abs(F.y)<.7){
   bool side=abs(F.x)>.7;
   vec2 st=roundBay?U:vec2(side?Q.z:Q.x,Q.y)+.5;
   vec2 g=st*V.yz;
   vec2 tile=floor(g);
   vec2 f=abs(fract(g)-.5)*2.;
   vec2 df=clamp(fwidth(g)*1.1,.002,.45);
   float r=hash(tile+vec2(V.w,side&&!roundBay?12.:0.));
   vec2 win=curtain?vec2(.925,.83):vec2(.695,.64);
   vec2 pane=1.-smoothstep(win-df,win+df,f);
   float panel=mix(pane.x*pane.y,win.x*win.y,smoothstep(.22,.75,max(df.x,df.y)));
   if(homeWall&&F.z>.7&&tile.y<.5){
     panel=0.;
     if(V.y<3.5&&lit>.0){
       // The lamp sits on the narrow pier between the door and the sash.
       vec2 offset=vec2(Q.x*V.y,g.y-(V.y==3.?.57:.61));
       em+=lit*vec3(.38,.225,.076)*exp(-dot(offset*vec2(24.,37.),offset));
     }
   }
   if(casement)panel=1.;
   vec3 glass=curtain?a:vec3(.225,.355,.443);
   vec3 ref=reflect(-eye,n);
   float stripe=.059*sin(floor(g.x)*2.9+V.w)+.15*st.y + .045*step(.0,ref.x);
   glass=glass*(.8+r*.16)+stripe;
   spec=vec3(.17,.215,.24)*panel*clamp(.5+ref.y*.7+dot(ref,sun)*.44,0.,1.)*day;
   if(sty==2.||homeWall)a=plaster(a,st);
   if(curtain)a=mix(a*.69,glass,panel);else a=mix(a,glass,panel);
   // Within the window, let the curtains recede behind the glass as the
   // viewer walks past. Fade out the folds before they become subpixel.
   float drape=0., revealShade=1.;
   if((homeWall||casement||(wired&&!curtain))&&panel>.0){
     vec2 uv=(fract(g)-.5)/(casement?vec2(1.):win)+.5;
     float detail=1.-smoothstep(.018,.125,df.x);
     if(homeWall||casement){
       // Orient the viewing ray in the pane's frame, including a rotated
       // lot and the reverse face of the same building.
       float axis=side?-sign(F.x):sign(F.z);
       vec2 glance=-vec2(axis*dot(eye,vec3(n.z,0.,-n.x)),eye.y)/max(.21,dot(n,eye));
       float shade, fabric;
       vec3 room=homePane(uv,ref,glance,df,r,lit,fabric,shade);
       drape=fabric*detail;
       revealShade=mix(1.,shade,detail);
       a=mix(a,room,panel*detail);
       spec*=mix(1.,.71*revealShade,detail);
     }else{
       float dx=uv.x+.064*dot(eye,vec3(n.z,0.,-n.x));
       float edge=min(dx,1.-dx);
       float arc=uv.y-.29;
       float draw=.081+.158*r+.16*arc*arc;
       float fold=cos((edge-.45*draw)*110.);
       drape=detail*(1.-smoothstep(draw-.008,draw+.008,edge));
       vec3 linen=vec3(.808,.775,.718)*(.84+.12*fold+.075*uv.y);
       vec3 roomGlass=mix(vec3(.157,.263,.30),vec3(.38,.56,.62),uv.y);
       roomGlass+=.032*step(.45,ref.y);
       a=mix(a,mix(roomGlass,linen,.81*drape),panel*detail*day);
     }
   }
   // Each office suite shares its light and closing time. At a distance the
   // transoms and the indirect ceiling glow merge into a continuous ribbon.
   if(power||lit>.001){
     vec2 uv=fract(g);
     float face=roundBay?0.:(side?12.+sign(F.x):sign(F.z));
     float row=hash(vec2(tile.y+37.,V.w*.029+3.));
     float late=1.-smoothstep(4.35,7.42,hour)+smoothstep(18.84,23.81,hour);
     float closeTime=1.-smoothstep(4.8,7.58,hour)+smoothstep(21.66,24.,hour);
     float ambientNight=clamp((1.-day)*1.19,0.,1.);
     vec2 aa=fwidth(g);
     float farView=smoothstep(.11,.51,max(aa.x,aa.y));
     float level=hash(vec2(V.w*.071+face,tile.y*.91));
     vec3 paneTint=vec3(.10,.16,.23);
     vec3 nightGlow=vec3(0.);
     if(wired){
       // The whole room follows its own switch. Light falls away toward
       // the skirting and the edges of the fabric, behind the street glass.
       float x=uv.x+.066*dot(eye,vec3(n.z,0.,-n.x));
       float sideLight=.42+.58*smoothstep(.0,.33,min(x,1.-x));
       float pool=exp(-6.*abs(uv.y-.69))*(.78+.22*r);
       float falloff=(.35+.26*uv.y+.39*pool)*(.78+.24*r);
       vec3 warm=mix(vec3(1.,.686,.356),vec3(1.,.847,.621),.24+.36*r);
       float cloth=1.-drape*(.42+.16*cos(uv.x*95.));
       if(power)nightGlow=warm*panel*mix(sideLight*falloff*cloth,.426,farView);
       paneTint=vec3(.087,.139,.203)+vec3(.062,.07,.083)*uv.y;
       spec+=vec3(.044,.062,.087)*lit*panel*(.4+.39*uv.y+.21*drape);
     }else if(curtain){
       float run=floor((tile.x+floor(5.*row))/(3.+floor(4.*row)));
       float room=hash(vec2(run*2.61+face,tile.y+V.w*.17));
       float tenant=.43*row+.24*level+.33*room;
       float on=smoothstep(.361,.625,tenant-.245*late);
       if(P.y<2.65)on=.61+.24*room;
       // Slim warm-white cove, softly shaded back wall and recessed mullions.
       float ceiling=.696+.043*level;
       float y=uv.y-ceiling;
       float diffusion=exp(-4.65*abs(y));
       float strip=(1.-smoothstep(.021,.078+aa.y*.55,abs(y)))/(1.+3.5*aa.y);
       float wall=.075+.40*diffusion+.58*strip;
       float divide=smoothstep(.012,.093+aa.x*.4,min(uv.x,1.-uv.x));
       float blinds=.88+.12*smoothstep(.12,.44,uv.y+.12*r);
       float intensity=mix(wall*(.69+.31*divide)*blinds,.246,farView);
       vec3 pearl=mix(vec3(1.,.777,.567),vec3(1.,.941,.854),.12+.75*row);
       float dim=.31+.55*on;
       nightGlow=pearl*mix(panel,win.x*win.y,.83*farView)*intensity*dim*(.039+on)*(.94+.075*r);
       float fres=pow(1.-max(0.,dot(n,eye)),3.);
       float streak=.5+.5*cos(9.*ref.x+2.9*ref.z+st.x*2.7);
       paneTint=(vec3(.063,.093,.13)+C*.124)*(.68+.32*streak+.19*st.y);
       spec+=lit*vec3(.052,.081,.105)*(.22+.48*streak+.48*fres)*(.55+.45*st.y)*panel;
     }else{
       // A domestic window is lit from behind a partly drawn curtain.
       float room=hash(vec2(floor((tile.x+step(.5,row))*.5)+face,V.w*.29+tile.y));
       float on=smoothstep(.45,.65,.28*level+.46*room+.26*r-.239*closeTime);
       float wall=(.35+.48*exp(-4.1*abs(uv.y-.58)))*(.48+.52*smoothstep(.11,.37,uv.x+.105*r));
       float mullion=smoothstep(.0,.038+aa.x*.24,abs(uv.x-.53));
       nightGlow=vec3(1.,.765,.529)*panel*mix(wall*(.5+.5*mullion),.49,farView)*(.061+.94*on)*(1.-.43*drape);
     }
     a=mix(a,curtain&&!wired?paneTint*mix(.67,1.,panel):mix(a,paneTint,panel),ambientNight);
     em+=nightGlow*revealShade*(wired?.08+.94*lit:lit);
   }
   if(facade){
     float localU=roundBay?1.:side?-sign(F.x):sign(F.z);
     curtainWall(a,spec,em,n,eye,g,win,panel,r,day,localU,V.x==33.||V.x==37.,P.y<2.65);
   }
   amb*=.87+.13*st.y;
 }else if(sty==15.||sty==16.){
   // Architectural metal and concealed accent lights have a lower white point
   // than headlamps, signals or the navigational beacons.
   vec3 metal=mix(vec3(.91,.884,.819),vec3(1.,.744,.435),smoothstep(.08,.52,C.r-C.b));
   float uplight=.58+.42*smoothstep(-.25,.5,Q.y);
   em=lit*metal*(sty==15.?.42*uplight:.62);
   a=mix(a,metal*.66,lit);
 }else if(sty==3.&&(V.y==7.||V.y==8.)){
   spec=fountainJet(a,n,eye,U,V.z,V.y);
   em=lit*a*.197;
 }else if(sty==3.||sty==9.||sty==10.){
   bool indoorBulb=(sty==10.&&(V.y==1.||V.y==2.||V.y==3.))||(sty==9.&&V.y==1.);
   if(indoorBulb){
     a*=.61+.106*fixture;
     em=fixture*a*(sty==9.?.152+.627*lit:V.y==2.?.334+.358*lit:.557+.527*lit);
   }else em=a*(sty==10.?1.15:lit*(sty==9.?1.52:1.08));
   if(sty==10.&&V.y==4.){
     vec2 cell=Q.xz*10.;
     float gain=1.-smoothstep(.235,.837,max(fwidth(cell.x),fwidth(cell.y)));
     float spot=1.-smoothstep(.16,.45,length(fract(cell)-.5));
     em*=mix(1.,.4+1.47*spot,gain);
     a*=1.-.43*gain;
   }
 }else if(sty==4.){
   ${foliageLight}
   // Distinct flowers, autumn lobes and folded green foliage. A tiny amount
   // of transmitted light keeps backlit petals from turning grey.
   if(V.y==1.&&V.w>0.){
     if(U.y>.5){
       vec3 petal=U.y<1.5?vec3(1.,.97,.83):U.y<2.5?vec3(1.,.59,.47)
        :U.y<3.5?vec3(1.,.783,.214):U.y<4.5?vec3(.482,.64,.971)
        :U.y<5.5?vec3(.858,.661,.987):vec3(1.,.891,.403);
       a=U.y>7.5?vec3(1.,.909,.469):U.y>6.5?vec3(.929,.497,.04)
        :mix(vec3(.98,.57,.09),petal,smoothstep(.22,.36,U.x));
       amb*=.94+.13*U.x;
       em+=a*.083*day*max(0.,dot(-n,sun));
     }else{
       a*=.673+.554*U.x;
       em+=a*day*max(0.,dot(-n,sun))*.128*U.x;
     }
   }else if(V.y==5.){
     a*=.759+.503*U.x;
     a=mix(a,vec3(.707,.617,.247),.54*smoothstep(.177,.576,U.y));
     a=mix(a,vec3(.338,.188,.115),smoothstep(1.19,1.96,U.y));
     a=mix(a,vec3(.829,.703,.449),smoothstep(2.16,2.92,U.y));
     em+=a*.096*day*max(0.,dot(-n,sun));
   }else if(V.y==4.){
     // Blend all three local projections to keep leaf shapes intact
     // where an oblique projection would graze the silhouette.
     vec3 basis=abs(F);
     basis*=basis;
     basis/=max(.0001,dot(basis,vec3(1.)));
     vec3 tile=Q*vec3(12.3,14.3,11.8)+vec3(V.z,4.31,2.17);
     vec3 footprint=fwidth(tile);
     float scale=max(max(footprint.x,footprint.y),footprint.z);
     float margin=.018+min(.15,scale*.52);
     float growth=0.;
     for(int axis=0;axis<3;axis++){
       vec2 grid=axis==0?tile.zy:axis==1?tile.xz:tile.xy;
       grid=mat2(.964,.263,-.263,.964)*grid;
       vec2 id=floor(grid);
       float trait=hash(id+V.z*4.43);
       vec2 v=fract(grid)-.5;
       float turn=trait*4.5-1.51;
       vec2 leaf=mat2(cos(turn),-sin(turn),sin(turn),cos(turn))*v;
       leaf.x+=.45*leaf.y*leaf.y;
       float rim=abs(leaf.x)+1.23*leaf.y*leaf.y+.27*abs(leaf.y);
       float vein=(1.-smoothstep(.012,.024+margin,abs(leaf.x)))*(1.-smoothstep(.04,.26,scale));
       float blade=1.-smoothstep(.252-margin,.279+margin,rim);
       float bud=blade*(.164+.149*trait+.178*leaf.x+.093*vein);
       float under=noise(grid*.022)*.194+noise(grid*.059)*.106;
       growth+=basis[axis]*(bud+under);
     }
     a*=.598+.391*U.x+mix(growth,.23,smoothstep(.11,.55,scale));
     a=mix(a,a*vec3(1.158,1.054,.884)+vec3(.059,.037,0.),.643*U.y);
     em+=a*day*max(0.,dot(-n,sun))*.167*U.y;
   }else if(V.y==3.){
     a*=.757+.37*U.x+.054*speck;
     a=mix(a,vec3(.56,.542,.138),.44*smoothstep(.57,.994,U.y));
     em+=a*max(0.,dot(-n,sun))*.126*day;
   }else if(V.y==2.){
     float tip=U.x;
     if(V.z==1.){
       a=mix(a,vec3(.986,.731,.77),.21+.53*tip);
       a=mix(a,vec3(.91,.299,.357),.278*U.y);
       a=mix(a,vec3(1.,.637,.26),smoothstep(.53,.97,U.y));
       if(U.y>.98)a=mix(vec3(1.,.647,.163),vec3(1.,.923,.521),smoothstep(.36,.957,tip));
       if(U.y<.07&&tip>.23)a=mix(vec3(.319,.472,.109),vec3(.742,.808,.271),tip);
       em+=vec3(.051,.021,.017)*day;
     }else if(V.z==2.){
       a=mix(vec3(.72,.199,.083),vec3(1.,.734,.19),clamp(.83*tip+.2*U.y+.18*(speck-.5),0.,1.));
     }else if(V.z==3.){
       a=mix(a*vec3(.51,.7,.655),a*vec3(.93,1.26,1.052)+vec3(.074,.108,.013),tip);
     }else a*=.786+.457*tip;
     if(V.z!=1.){
       a=mix(a,a*vec3(1.28,1.094,.89)+vec3(.095,.077,.011),smoothstep(.72,.909,U.y)*.832);
       em+=a*day*max(0.,dot(-n,sun))*(.083+.072*tip);
     }
     amb*=1.087;
   }else if(V.y==0.){
     float fleck=noise((Q.xz+Q.y*vec2(.411,.713))*.224);
     a*=.8+.383*fleck;
     if(V.w>0.){
       float closeView=1.-smoothstep(5.,24.,distance(P,cameraPosition));
       vec2 aligned=V.z==3.?Q.xz+Q.y*vec2(.12,-.21):Q.xz+Q.y*vec2(-.79,.42);
       float ridges=.49*noise(aligned*.134)+.51*noise(aligned*.311);
       a*=mix(1.,.58+.34*ridges+.236*U.y+.18*speck,closeView);
     }
     if(V.z==1.)a=mix(a,vec3(.94,.421,.488),.17);
     if(V.z==2.)a=mix(a,vec3(.72,.245,.051),.19);
   }
   ${foliageTone}
 }else if(sty==56.){
   // Painted timber, with the grain running along the door stiles.
   a*=counterMaple(vec3(Q.y*.61,0.,Q.x),1.,.206);
   if(V.y>0.){
     vec2 delta=V.zw-Q.xy*(V.y==1.?vec2(.8,1.):vec2(.29,.34));
     float lamp=exp(-dot(delta,delta)*1.69);
     em+=lit*lamp*a*vec3(.364,.274,.179);
     float gleam=clamp(dot(n,normalize(eye+vec3(.3,.85,.2))),0.,1.);
     spec+=vec3(.068,.077,.081)*pow(gleam,24.)*day;
   }
 }else if(sty==53.){
   a*=counterMaple(Q,n.y,V.y);
   if(dot(V.zw,V.zw)>.5)spec=mapleCoat(P,Q,n,eye,V.zw,day,terrace<2.5?1.:0.);
 }else if(sty==60.&&V.y>=5.){
    ${farmSoil}
 }else if(sty==60.&&V.y==4.){
    ${rimShader}
 }else if(sty==60.&&V.y==3.){
    vec2 pos=V.z>0.?P.xz:P.zx;
    float id=pos.x*5.584;
    float f=fract(id);
    float seam=1.-smoothstep(0.,.026+.59*fwidth(id),min(f,1.-f));
    a*=.747+.213*hash(vec2(floor(id),.71))+.212*noise(vec2(pos.y*.014,pos.x*.247));
    a*=1.-.55*seam*(1.-smoothstep(.249,.869,fwidth(id)));
    if(V.z>0.&&n.y>.72){
      vec2 r=P.xz-vec2(-190.,-119.);
      float angle=atan(r.x,-r.y),radius=length(r);
      float arc=abs(fract(angle*1.2732395447+.5)-.5);
      float needle=abs(fract(angle*.636619772+.5)-.5);
      float tip=.341+.203*(1.-smoothstep(.0,.245,needle));
      float rose=1.-smoothstep(.066,.072,radius*(.115+arc));
      float edge=min(abs(radius-.616),abs(radius-.659));
      float ring=1.-smoothstep(.006,.009,edge);
      float mark=max(ring,rose*(1.-smoothstep(tip-.012,tip,radius)));
      a=mix(a,mix(vec3(.244,.422,.364),vec3(.874,.709,.381),step(0.,sin(8.*angle))),mark);
      spec+=day*mark*.286*pow(max(0.,dot(eye,reflect(-sun,n))),18.);
    }
 }else if(sty==60.&&V.y==2.){
    ${larchShader}
 }else if(sty==60.&&V.y<0.){
   // The shop window box retains the colour of its awning. Soil and
   // stoneware keep their local orientation when the shop is rotated.
   if(U.x>1.5){
     float clay=noise(Q.xz*.147);
     float grit=noise(Q.xz*.466);
     vec3 earth=mix(vec3(.054,.027,.018),vec3(.218,.136,.074),clay*.69+grit*.31);
     float edge=min(.874-abs(Q.x),.304-abs(Q.z));
     float bed=length(vec2(Q.x-.49*clamp(floor(Q.x/.49+.5),-1.,1.),Q.z+.055));
     float occlusion=(.49+.51*smoothstep(0.,.086,edge))*(.57+.43*smoothstep(.14,.288,bed));
     a=earth*occlusion*(.937-.293*wet);
   }else{
     float fleck=noise(vec2(Q.x+Q.z,Q.y)*.437);
     float lip=smoothstep(.37,.86,U.x);
     float glaze=mix(.748,1.142,smoothstep(.03,.3,U.x))+.124*(fleck-.5);
     a*=glaze;
     a=mix(a,vec3(.64,.572,.479),lip*.58);
     a*=1.-.274*smoothstep(.51,.85,fleck);
     spec=vec3(.156)*day*pow(max(0.,dot(n,normalize(sun+eye))),37.)*(.23+lip);
   }
 }else if(sty==60.&&V.y==1.){
   // Ground cover uses the terrain family. 63-65 finish indoor furniture.
   float fleck=noise(P.xz*.314+P.y*.228);
   if(V.z<.5){
     // Secondary veins emerge from the midrib and turn toward the tip.
     float t=U.x*8.16+U.y*(.787+.462*U.y);
     float line=abs(fract(t)-.5);
     float aa=clamp(fwidth(t),.012,.52);
     float rib=(1.-smoothstep(.014,.074+aa,line))*(1.-smoothstep(.12,.55,aa));
     float vein=smoothstep(.895,.992,U.y);
     float edge=1.-smoothstep(.01,.23,U.y);
     float spot=noise(.194*Q.xz+.482*P.xz);
     a*=vec3(1.065,.924,.73)*(.727+.253*fleck+.146*U.x-.253*edge+.189*spot);
     a*=1.-.384*smoothstep(.643,.969,spot)*(.89-.58*U.y);
     a+=vec3(.094,.068,.021)*(.807*vein+.533*rib)*(.52+.48*U.y);
   }else if(V.z<1.5){
     float lengthwise=U.x+.024*sin(U.y*10.+2.*U.x);
     float bark=noise(vec2(lengthwise*.169,.023*U.y+P.x*.094));
     float eyelet=noise(Q.xz*.129+P.yy*.241);
     float scar=smoothstep(.676,.893,eyelet)*smoothstep(.432,.738,bark);
     a*=.611+.231*fleck+.576*bark+.102*U.x;
     a=mix(a,vec3(.618,.518,.368),.691*scar);
     if(U.y>1.5){
       float r=U.y-2.;
       float growth=.5+.5*cos(29.*r+U.x);
       a=vec3(.681,.451,.244)*(.743+.231*growth+.17*fleck)*(1.-.566*smoothstep(.781,.998,r));
     }
   }else{
     vec2 skin=Q.xz+Q.y*vec2(.421,-.845);
     float pocket=noise(skin*.067+.34*P.xz);
     float nap=noise(skin*.283+.174*P.zx);
     float moss=smoothstep(.37,.766,U.x+.389*(fleck-.5)+.417*(pocket-.49));
     float bloom=smoothstep(.603,.769,pocket+.312*(nap-.5))*(1.-smoothstep(.59,.891,moss));
     vec3 tuft=mix(vec3(.151,.217,.072),vec3(.491,.579,.192),.23*fleck+.77*nap);
     a=mix(a*(.719+.322*fleck+.168*nap),tuft,moss);
     a=mix(a,vec3(.609,.622,.459),.677*bloom);
   }
   amb*=.704+.296*smoothstep(0.,.156,Q.y);
 }else if(sty==60.){
   ${outcropShader}
 }else if(sty==23.||sty==61.||sty==62.){
   ${plantingShader}
 }else if(sty==5.){
   // A single letter needs less atlas width than a full street sign.
   float u=V.w>0.?.5+(U.x-.5)*V.w:U.x;
   float m=texture2D(signs,labelUV(V.y,V.z,vec2(u,U.y))).a;
   a=mix(a,vec3(1.,.99,.9),m);
   em=V.w<0.?a*fixture*lit*(.128+.191*m):a*lit*(.72+.4*m);
 }else if(sty==21.){
    em+=a*lit*.31;
 }else if(sty==19.){
    float m=noise(P.xz*.002);
    float speck=noise(P.xz*.127);
    float wetSand=1.-smoothstep(-.56,.02,P.y+.03*sin(P.x*1.8+time));
    vec2 park=P.xz-vec2(79.,103.);
    float bulbs=exp(-.045*pow(abs(length(park)-8.),2.))+.5*exp(-.08*abs(P.z-88.));
    em+=lit*vec3(.42,.221,.092)*bulbs;
    a*=mix(vec3(.95,.95,.93),vec3(1.04,1.04,1.05),m)*(.937+.132*speck)*(1.-.26*wetSand);
    ${tideShader}
 }else if(sty==18.){
    ${snowShader}
 }else if(sty==7.||sty==8.||sty==17.){
   float grainy=noise(P.xz*.061);
   a*=.955+.09*grainy;
   if(sty==8.||sty==17.){
    float meadow=noise(P.xz*.00087)*.62+.38*noise(P.xz*.007);
    a*=mix(vec3(.66,.84,.73),vec3(1.29,1.13,.96),meadow)*(.9+.19*grainy);
   }
   if(sty==17.){
     float moss=noise(P.xz*.0031);
     vec3 rock=mix(vec3(.34,.34,.30),vec3(.73,.66,.52),smoothstep(-.91,.13,P.y+.23*moss))*(.74+.22*grainy+.22*moss);
     float soil=smoothstep(-.39,.34,P.y+moss*.86-.42)*smoothstep(.32,.69,n.y+.14*moss);
     float gap=noise(P.xz*.016)*.431+noise(P.xz*.0037)*.569;
     float soilFace=smoothstep(.53,.785,gap+.162*(grainy-.5));
     vec3 duff=mix(vec3(.423,.331,.225),vec3(.462,.524,.25),moss);
     a=mix(rock,mix(a,duff*(.741+.381*grainy),soilFace),soil);
     spec=lawnFinish(a,n,P,eye,sun,day,wet,soil);
     spec+=gneissFinish(a,n,P,eye,sun,day,wet,1.-soil);
   }else if(sty==8.){
     spec=lawnFinish(a,n,P,eye,sun,day,wet,1.);
   }
   if(sty==7.){
    float lateral=V.y<=0.?0.:(V.y==1.?U.y:Q.z*6.08);
    if(V.y>0.)a=laneFinish(a,lateral);
    if(V.y<-.5 && n.y>.79)a=runwayFinish(a,vec2(Q.x*18.,P.z),V.z);
    spec=roadFinish(a,n,P,eye,sun,sty,lateral,day,wet);
    // Warm pools on the expressway are centred beneath each span's light.
    vec2 q=abs(P.xz-vec2(-60.,-136.));
    if(lit>0.&&max(q.x,q.y)<55.){
      vec2 approach=vec2(max(q.x,q.y),min(q.x,q.y));
      float lamp=min(length(q-vec2(19.,4.)),length(q-vec2(4.,19.)));
      lamp=min(lamp,length(approach-vec2(50.,2.)));
      if(P.y>3.)lamp=min(lamp,length(q-vec2(11.,2.)));
      em+=lit*vec3(.35,.232,.108)*exp(-lamp*lamp*.071);
    }
   }
 }else if(sty==14.&&n.y>.5){
   vec2 w=vec2(noise(P.xz*.018+time*.0021),noise(P.zx*vec2(.014,.047)-time*.0039))-.5;
   vec3 reflected=reflect(-eye,normalize(vec3(w.x*.146,1.,w.y*.25)));
   float rim=smoothstep(.48,.53,length(Q.xz)+w.x*.037);
   a=mix(a*.82,vec3(.41,.87,.81),.25+rim*.56+w.x*.32+w.y*.34);
   spec=skyColor(reflected)*(.092+.46*pow(1.-clamp(eye.y,0.,1.),3.))+
     vec3(1.,.91,.75)*day*pow(max(dot(sun,reflected),0.),225.);
 }else if(sty==11.){
   em=a*(.4+lit*.86);
 }
#endif
 float nl=dot(n,sun);
 float sh=1.;
 if(nl>-.04){
   float bias=.49+1.22*(1.-max(0.,nl))+.23*rain;
   if(sty==19.||sty==18.)bias+=1.35*(1.-smoothstep(.18,.48,nl));
   sh=shadows(P+n*px*100.,bias);
 }
 float contact=1.;
 if(contactParams.w!=0.&&capture<.5){
   vec2 visibility=localVisibility(P,n,sun,sh);
   sh=visibility.x;
   contact=visibility.y;
 }
 // The departure hall has two rows on either side of the passage.
 // Evaluate the nearest real pendant, clamping its projection to the
 // luminous tube and to the interior of the vault.
 if(abs(P.x-292.7)<8.46&&abs(P.z+16.)<11.78&&P.y>=4.655&&P.y<8.42){
   vec2 hall=P.xz-vec2(292.7,-16.);
   float row=clamp(floor((hall.x+7.46)/3.59+.5),0.,3.);
   float lane=abs(hall.y)<5.5?3.:8.;
   float mount=row==0.?6.198:lane==8.?7.45:7.27;
   float x=-7.46+row*3.59;
   vec3 light=vec3(x+clamp(hall.x-x,-1.483,1.483)-hall.x,
     mount-.052-P.y,sign(hall.y)*lane-hall.y);
   float below=smoothstep(-.09,.23,light.y);
   float diffuse=max(0.,dot(n,light)*inversesqrt(.05+dot(light,light)));
   float cone=(.39+.61*diffuse)*below/(1.+.136*dot(light,light));
   float bounce=1.-smoothstep(7.71,8.45,abs(hall.x));
   float strength=(.67+.33*lit)*bounce;
   em+=a*vec3(1.,.938,.837)*(.133+.486*cone)*strength;
   if(abs(P.y-4.6645)<.001&&n.y>.98){
     vec2 st=hall/.638;
     vec2 seam=abs(fract(st)-.5);
     float bw=max(fwidth(st).x,fwidth(st).y);
     float open=1.-smoothstep(.002,.005+bw,.5-max(seam.x,seam.y));
     a*=1.-.315*open*(1.-smoothstep(.016,.234,bw))+.045*(hash(floor(st))-.5);
     vec3 imageLight=reflect(-eye,n);
     float highlight=max(0.,dot(imageLight,normalize(light)));
     spec+=vec3(.171,.158,.135)*pow(highlight,66.)*strength;
   }
 }
 if(P.x>290.&&P.x<521.&&abs(P.z)<150.&&P.y<7.){
    if(P.y<.184&&n.y>.6){
     float occultation=max(jetShade(jets[0]),jetShade(jets[1]));
     sh*=1.-occultation;
     amb*=1.-.135*occultation;
    }
    if(lit>.03&&P.x<338.&&P.z> -88.&&P.z<56.){
      vec2 q=vec2(P.x-309.,mod(P.z+78.61,24.)-12.);
      float pool=exp(-dot(q,q)*.009);
      em+=a*lit*vec3(.465,.403,.327)*pool*(.77+.23*n.y);
    }
 }
 if(lit>.01&&P.x>49.&&P.z>84.&&P.x<253.&&P.z<223.&&P.y>=.0){
   float spill=exp(-.005*dot(P.xz-vec2(98.,157.),P.xz-vec2(98.,157.)));
   vec2 q=vec2(mod(P.x+6.,12.)-6.,P.z-190.);
   float pool=exp(-dot(q,q)*.028);
   float pavilion=exp(-.009*pow(max(0.,length(P.xz-vec2(197.,175.))-5.),2.));
   float ride=exp(-.007*pow(abs(length((P.xz-vec2(191.,118.))*vec2(.61,1.))-17.),2.));
   float ship=exp(-.008*dot(P.xz-vec2(151.,168.),P.xz-vec2(151.,168.)));
   em+=lit*(.58+.42*max(.0,n.y))*a*(vec3(.50,.27,.137)*(pavilion+.72*pool+ship+.53*ride)+vec3(.13,.45,.56)*spill);
 }
 if(lit>.01&&P.x>342.&&P.z< -256.&&P.z> -390.&&P.y>=.0&&P.y<9.){
   vec2 q=vec2(mod(P.x+4.,9.)-4.,P.z+293.);
   float line=exp(-.017*dot(q,q));
   if(P.x>453.&&P.x<498.)em+=a*lit*vec3(.60,.38,.17)*line;
   if(P.z< -338.&&P.x>359.&&P.x<428.)em+=a*lit*vec3(.37,.445,.48)*(.78+.22*max(0.,n.y));
 }
 vec3 ai=mix(vec3(.251,.309,.421),vec3(.614,.682,.773),day);
 ai=mix(ai,vec3(.6,.54,.62),dusk*.51);
 ai*=.86+.14*n.y+.046*n.x;
 vec3 key=mix(vec3(.16,.20,.26),mix(vec3(.54,.49,.39),vec3(.81,.4,.17),dusk),day);
 key*=1.-.58*rain;
 if((sty>=93.&&sty<=95.)||sty==34.||sty==36.||sty==39.||sty==40.||sty==42.||sty==43.||sty==7.||sty==44.||sty==45.||sty==46.||(sty>=47.&&sty<=52.)||sty==58.||sty==59.)spec*=.31+.69*sh;
 vec3 c=a*amb*(ai+key*(max(nl,0.)*(1.-soft)+soft)*(.07+.93*sh))+em+spec;
 if(sty==4.&&V.z>0.) c/=1.+.671*max(0.,max(c.r,c.g)-.92);
 if(sty==12.||sty==79.) c+=a*mix(vec3(.24,.17,.113),vec3(.246,.183,.143)*(1.-.79*sh*max(nl,0.)),day);
 float roomMask=0.;
 if(terrace>1.5){
  if(roomExtent.x>0.)c+=roomLighting(P,n,a,day,terrace<2.5?1.:0.,roomMask);
  else if(terrace<2.5)c+=a*vec3(.203,.189,.161)*(.53+.47*lit);
 }else if(terrace>.5){
  float bounce=1.-smoothstep(1.22,3.64,length(cameraPosition-P));
  c+=a*vec3(.235,.194,.123)*bounce*lit*(.81+.19*max(0.,n.y));
 }
 if((sty==10.&&V.y>0.&&V.y<=3.)||(sty==9.&&V.y==1.)||(sty==5.&&V.w<0.))c=fixtureColor(c,C,sty);
 else if(roomMask>0.&&sty!=53.)c=roomFinish(c,roomMask,mix(.695,.808,day));
 c*=contact;
 c=mix(c,c*vec3(.76,.83,.92),rain*.45);
 if(sty==53.&&dot(V.zw,V.zw)>.5)c=mapleHighlight(c*counterContact(Q,n.y),day);
 // Traffic leaves the playable world before its next dispatch. Ordered transparency
 // works with opaque instances and removes the distant silhouette progressively.
 // Outbound aircraft pass above the new north shore before fading at sea.
 float edgeFade=sty==18.?0.:P.x>343.?max(smoothstep(412.,624.,P.z),smoothstep(610.,755.,-P.z)):max(smoothstep(290.,495.,P.z),smoothstep(448.,690.,-P.x));
 if(edgeFade>.001&&hash(floor(gl_FragCoord.xy))<edgeFade)discard;
 float coverage=streetWater(c,sty,n,eye);
 gl_FragColor=vec4(mix(mist(c,P),haze,.63*edgeFade),coverage);
}`
export const skyVert = `varying vec3 ray;
void main(){ray=position;gl_Position=(projectionMatrix*viewMatrix*vec4(position+cameraPosition,1.)).xyww;}`
export const skyFrag =
  common +
  `varying vec3 ray;
uniform float capture;
void main(){
 vec3 v=normalize(ray); vec3 c=skyColor(v);
 if(capture<.5 && cameraPosition.y< -1. && cameraPosition.z>190.){
   float rays=noise(v.xz*.023+time*.0003);
   gl_FragColor=vec4(mix(vec3(.048,.44,.52),vec3(.54,.97,.91),smoothstep(-.12,.92,v.y)*(.68+.32*rays)),1.);
   return;
 }
 if(v.y>.001){
  vec2 pos=v.xz/(v.y+.035)*.0035+vec2(.00027,.00008)*time;
  float cloud=noise(pos)*.59+noise(pos*2.15)*.31+noise(pos*5.)*.10;
  c=mix(c,mix(vec3(.94,.965,1.),haze,.33),(.09+.65*day)*smoothstep(.54-rain*.14,.72,cloud)*smoothstep(0.,.17,v.y));
  float clear=(1.-smoothstep(.18,.64,rain))*(1.-smoothstep(.47,.71,cloud));
  c+=step(.9992,hash(floor(v.xy*870.)))*(1.-day)*clear*.31;
 }
 gl_FragColor=vec4(mix(haze,c,smoothstep(-.03,.08,v.y)),1.);
}`
export const waterVert = `varying vec3 P;
uniform float time, rain;
void main(){
 P=(modelMatrix*vec4(position,1.)).xyz;
 float farFade=1.-smoothstep(178.,306.,length(P.xz));
 P.y+=farFade*(1.+rain*.45)*(.049*sin(dot(P.xz,vec2(.18,.37))-time*1.17)+.042*sin(dot(P.xz,vec2(-.32,.14))-time*.92));
 gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
export const waterFrag =
  common +
  shade +
  `
varying vec3 P;
uniform mat4 mirrorPV;
uniform sampler2D reflection,coast;
uniform vec4 traffic[5];
uniform float refl;

float rings(vec2 p,float t){
 vec2 id=floor(p);
 float seed=hash(id);
 float radius=length(fract(p)-.34-.32*vec2(seed,hash(id+12.)));
 float age=fract(1.36*t+seed*45.);
 return (1.-age)*(1.-smoothstep(.008,.038,abs(radius-.33*age)))*step(seed,.65*rain);
}
float trail(vec2 p,vec4 boat,float chop){
 vec2 d=p-boat.xy;
 float speed=max(.01,length(boat.zw));
 vec2 dir=boat.zw/speed;
 float aft=1.-dot(d,dir);
 if(aft<=0.||aft>=7.+3.9*speed||speed<=.085)return 0.;
 float side=abs(dot(d,vec2(dir.y,-dir.x)));
 float span=smoothstep(.0,3.4,aft)*(1.-smoothstep(4.,7.+3.9*speed,aft))*smoothstep(.085,1.,speed);
 float edge=abs(side-.41-.297*aft+chop*.51);
 float v=1.-smoothstep(.046,.49+.022*aft,edge);
 float churn=(1.-smoothstep(.11,.94+aft*.092,side))*(1.-smoothstep(3.,11.,aft));
 return (v+churn*.8)*span;
}
void main(){
 vec2 p=P.xz;
 vec3 toSea=P-cameraPosition;
 float d=length(toSea);
 vec3 e=toSea/d;
 float nearW=1.-smoothstep(76.,315.,d);
 float wind=.87+.46*rain;
 float t=time*wind;
 float ripple=noise(p*vec2(.006,.022)+vec2(-.0011,.0032)*t)-.5;
 float crossW=noise(p.yx*vec2(.009,.029)-vec2(.002,.001)*t)-.5;
 float swell=noise(p*vec2(.0013,.0031)-vec2(.0005,.00034)*t)-.5;
 float chop=noise(p*vec2(.019,.058)+vec2(.004,-.005)*t)-.5;
 float scatter=noise((p+vec2(ripple,crossW))*.012+vec2(.002,.003)*t);
 float distanceToBank=texture2D(coast,(p+vec2(490.,677.))/1120.).r*25.5;
 float beach=smoothstep(55.,69.,p.x)*(1.-smoothstep(143.,158.,p.x))*smoothstep(77.,86.,p.y);
 float shore=distanceToBank+(.38*ripple+.25*swell);
 float rough=wind*(.45+.55*nearW);
 vec2 slope=.011*cos(dot(p,vec2(.18,.37))-time*1.17)*vec2(1.,2.)+
            .01*cos(dot(p,vec2(-.32,.14))-time*.92)*vec2(-1.3,.67);
 slope+=rough*vec2(.083*crossW-.046*ripple+.032*swell,.198*ripple+.082*chop+.063*swell);
 float drops=0.;
 if(rain>.38 && d<120.){
   drops=(rings(p*1.36,t)+.74*rings(p.yx*1.85+12.43,t))*(1.-smoothstep(46.,118.,d));
   slope+=drops*vec2(chop,crossW)*.24;
 }
 float wake=0.;
 for(int i=0;i<5;i++)wake+=trail(p,traffic[i],chop);
 wake*=1.-max(smoothstep(290.,495.,p.y),smoothstep(448.,690.,-p.x));
 slope+=vec2(chop,ripple)*wake*.14;
 vec3 n=normalize(vec3(slope.x,1.,slope.y));
 vec3 ray=reflect(e,n);
 float facing=clamp(dot(n,-e),0.,1.);
 float fres=.072+.89*pow(1.-facing,4.1);
 float sh=shadows(P,.56);
 float shoal=1.-smoothstep(0.,18.+6.*beach,max(0.,shore)+swell*3.1);
 vec3 deep=mix(vec3(.014,.088,.143),vec3(.034,.337,.479),day);
 vec3 shelf=mix(vec3(.031,.227,.26),mix(vec3(.162,.691,.677),vec3(.337,.817,.732),beach),day);
 vec3 water=mix(deep,shelf,.115+.85*shoal);
 water*=1.+swell*.116+nearW*(ripple*.117+chop*.044);
 water=mix(water,vec3(.19,.334,.411),dusk*.46);
 water=mix(water,haze*.49,rain*.35);
 // Bent sunlit ribbons over the sandy shelf. Warped noise avoids a tiled grid at the quay.
 if(day>0.){
   float lens=noise(p*.00273+vec2(swell,ripple)*.0039+vec2(-.00083,.0005)*time);
   float caustic=(1.-smoothstep(.014,.106,abs(lens-.54)))*(.23+.77*scatter);
   water+=vec3(.126,.138,.079)*caustic*day*shoal*shoal*nearW*(.45+beach*.55)*sh;
 }
 // Reproject the flat plane. Distort the image independently in the two
 // horizontal axes so the reflected skyline stays anchored as the camera pans.
 vec4 proj=mirrorPV*vec4(P.x,-.87,P.z,1.);
 vec2 uv=proj.xy/max(.001,proj.w)*.5+.5;
 vec2 off=vec2(slope.x*.186,slope.y*.31)*(.62+.54*nearW);
 vec3 mirror=skyColor(ray);
 if(refl>.5&&proj.w>0.){
   vec2 q=uv+off;
   vec2 bound=min(q,1.-q);
   float guard=smoothstep(.0,.024,min(bound.x,bound.y));
   vec3 reflectionColor=texture2D(reflection,clamp(q,.001,.999)).rgb;
   vec2 spread=vec2(.0011,.0027)*wind;
   reflectionColor=reflectionColor*.58+.21*(texture2D(reflection,q+spread).rgb+texture2D(reflection,q-spread).rgb);
   mirror=mix(mirror,reflectionColor,guard);
 }
 float reflectivity=clamp(.107+fres*.86+.115*(1.-day)+.057*rain,0.,.91);
 vec3 c=mix(water*(.60+.4*sh),mirror,reflectivity);
 float glint=max(0.,dot(ray,sun));
 float sunlit=(day+.28*dusk)*(1.-rain*.94)*sh;
 vec3 sunlight=mix(vec3(1.,.95,.81),vec3(1.,.584,.233),dusk);
 c+=sunlight*(pow(glint,896.)*2.56+pow(glint,124.)*.49+pow(glint,19.)*.215*dusk)*sunlit;
 c+=sunlight*max(0.,-slope.y-.065)*smoothstep(.67,.97,glint)*2.53*sunlit;
 float edge=1.-smoothstep(.05,.61+.28*beach,shore+.15*sin(p.x*1.56+time*1.16));
 float breakLine=abs(shore-(1.98+1.18*sin(p.x*.22+t*1.4)+swell*1.3));
 float surf=(1.-smoothstep(.11,.54,breakLine))*beach;
 float foam=clamp((.68*edge+.67*surf+.92*wake)*(.28+1.11*scatter)+.29*drops,0.,.94);
 c=mix(c,mix(vec3(.153,.32,.42),vec3(.871,.988,.967),day)*(.67+.33*sh),foam);
 gl_FragColor=vec4(mix(mist(c,P),haze,max(smoothstep(650.,1320.,length(P.xz)),smoothstep(575.,1360.,d-max(abs(cameraPosition.y),vista*.92)*.95))),1.);
}`
export const passVert = `varying vec2 U;
void main(){U=uv;gl_Position=vec4(position.xy,0.,1.);}`
export const blurFrag = `varying vec2 U;
uniform sampler2D src;
uniform vec2 pixel;
void main(){
 vec3 b=vec3(0.);
 for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
  vec3 s=texture2D(src,U+vec2(float(i),float(j))*pixel*1.6).rgb;
  b+=s*s*s;
 }
 gl_FragColor=vec4(b/9.,1.);
}`
export const postFrag = `varying vec2 U;
uniform sampler2D src,zbuf,blurred;
uniform vec2 pixel;
uniform float level, dof,day,focus,street;
uniform float nearClip;
float z(vec2 u){return nearClip/(1.-texture2D(zbuf,u).x*(1.-nearClip/2100.));}
${wetPostShader}
void main(){
 vec4 surface=texture2D(src,U);
 vec3 col=surface.rgb;
 float d=z(U);
 if(level>.5&&surface.a<.999)col=streetMirror(col,U,d,1.-surface.a);
 vec3 bloom=vec3(0.),focal=vec3(0.);
 if(level>.5){
  float ao=0.;
  float radius=clamp(1.0/max(1.,d),.0028,.022);
  float range=.38+d*.007;
  float outOfFocus=smoothstep(.36,.91,abs(d-focus)/max(7.,focus))*.71+smoothstep(.32,.54,abs(U.y-.5))*.5;
  float blur=(1.-street)*dof*min(1.,outOfFocus)*(1.-smoothstep(208.,424.,focus));
  for(int i=0;i<8;i++){
   float a=float(i)*2.40;
   vec2 k=vec2(cos(a),sin(a))*(.31+.095*float(i));
   float dif=d-z(U+k*radius*vec2(.68,1.));
   ao+=smoothstep(.08,.47,dif/range)*(1.-smoothstep(.6,2.8,dif/range));
   bloom+=texture2D(blurred,U+k*pixel*14.).rgb;
   if(blur>.01)focal+=texture2D(src,U+k*pixel*blur*3.4).rgb;
  }
  if(blur>.01)col=mix(col,focal*.125,blur*.9);
  col*=1.-.037*ao;
  col+=bloom*.125*mix(.48,.092,day);
 }
 col=(col-.48)*1.052+.48;
 col*=1.022-.165*dot(U-.5,U-.5);
 gl_FragColor=vec4(col,1.);
}`
