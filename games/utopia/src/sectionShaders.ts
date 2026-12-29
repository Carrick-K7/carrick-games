import { civicShader } from './civicSurface.ts'
import { atlasShader } from './signAtlas.ts'
import { facadeShader } from './facadeSurface.ts'
import { goodsShader } from './goodsSurface.ts'
import { companionShader } from './companionSurface.ts'
import { homeShader } from './houseSurface.ts'
import { wovenShader } from './woven.ts'
import { portraitShader } from './portraitSurface.ts'
import { cafeSurfaceShader } from './cafeSurface.ts'
import { finishShader } from './finishes.ts'
import { roomShader } from './roomShader.ts'
import { quiltMaterial } from './quilt.ts'
import { mapleShader } from './maple.ts'
// All colours match Kit's display-referred palette. Orthographic depth is linear.
export const roomVert = `
attribute vec3 tint;
attribute vec4 fx;
varying vec3 P,N,C,Q;
varying vec2 U;
// The material ID and its parameters belong to the whole instance. Even
// constant interpolated values can lose a bit and miss an exact style test.
flat varying vec4 F;
void main(){
  mat3 A=mat3(instanceMatrix);
  vec3 scales=vec3(dot(A[0],A[0]),dot(A[1],A[1]),dot(A[2],A[2]));
  N=normalize(A*(normal/max(scales,vec3(.00000001))));
  P=(instanceMatrix*vec4(position,1.)).xyz;
  C=tint;F=fx;Q=position;U=uv;
  gl_Position=projectionMatrix*viewMatrix*vec4(P,1.);
}`
export const roomFrag = `
precision highp float;
uniform highp sampler2DShadow shade;
uniform sampler2D signs;
${atlasShader}
${mapleShader}
${cafeSurfaceShader}
${finishShader}
${quiltMaterial}
${roomShader}
${portraitShader}
${wovenShader}
${homeShader}
${goodsShader}
${civicShader}
${facadeShader}
${companionShader}
uniform mat4 lightPV;
uniform float pixelSize,day,lamps;
uniform vec2 span;
varying vec3 P,N,C,Q;
varying vec2 U;
flat varying vec4 F;
float rand21(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
float shadeAt(vec3 n){
 vec3 uv=(lightPV*vec4(P+n*.006,1.)).xyz*.5+.5;
 float s=0.;
 for(int j=0;j<12;j++){
  float a=float(j)*2.399963;
  vec2 delta=sqrt(float(j)+.5)*vec2(sin(a),cos(a))*pixelSize*.93;
  s+=texture(shade,vec3(uv.xy+delta,uv.z-.000139));
 }
 return s/12.;
}
void main(){
 vec3 n=normalize(N), c=C, coat=vec3(0.);
 vec3 eye=vec3(viewMatrix[0].z,viewMatrix[1].z,viewMatrix[2].z);
 vec2 wall=span*.5-abs(P.xz);
 float style=F.x;
 float sun=style==52.&&min(wall.x,wall.y)<-2.6?1.:shadeAt(n);
 float height=P.y-.22;
 vec3 key=normalize(-vec3(lightPV[0].z,lightPV[1].z,lightPV[2].z));
 if(style==53.&&dot(F.zw,F.zw)>.5)coat=mapleCoat(P,Q,n,eye,F.zw,day,lamps);
 float lambert=max(dot(n,key),0.);
 float side=dot(n,vec3(-.07,.075,.024));
 float roomMask=0.;
 if(style==52.){
   vec2 outside=max(-wall-.19,vec2(0.));
   float ring=length(outside);
   vec3 bg=mix(vec3(.195,.31,.37),vec3(.801,.861,.824),day);
   bg+=vec3(.155,.118,.069)*(.52+.48*tanh(.4*(P.x+P.z+2.)));
   bg*=1.-.21*(1.-smoothstep(2.,16.,ring));
   bg+=vec3(.08,.108,.098)*exp(-.17*ring);
   bg*=1.-.32*exp(-6.*ring)-.15*exp(-1.8*ring)-.114*(1.-sun)*(1.-smoothstep(1.,2.5,ring));
   gl_FragColor=vec4(bg,1.);return;
 }
 if(style==34.){
   coat=honedStone(c,n,P,Q,eye,key,F.yzw,day,0.);
   lambert=max(dot(n,key),0.);
 }
 if(style==35.)coat=balconyGlass(c,n,Q,eye,F.yz,day);
 if(style==36.)coat=architecturalMetal(c,n,P,eye,key,F.y,day);
 if(style==38.){
   if(F.y<.5){
     vec2 g=(Q.xz+.5)*vec2(13.,5.);
     vec2 aa=max(fwidth(g),vec2(.003));
     vec2 cell=abs(fract(g)-.5);
     vec2 edge=1.-smoothstep(.388-.28*aa,.46+.66*aa,cell);
     float keys=mix(edge.x*edge.y,.67,smoothstep(.38,1.42,max(aa.x,aa.y)));
     c=mix(vec3(.025,.068,.112),vec3(.25,.357,.41),keys);
     coat+=vec3(.048*keys);
   }else{
     vec2 p=Q.xy+.5;
     vec2 aa=clamp(fwidth(p),vec2(.001),vec2(.104));
     float bar=floor(p.x*9.);
     float h=.261+.064*bar+.114*sin(1.97*bar);
     float bars=1.-smoothstep(.294-aa.x,.327+aa.x,abs(fract(p.x*9.)-.5));
     bars*=(1.-smoothstep(h-aa.y,h+aa.y,p.y))*smoothstep(.111,.126,p.y);
     bars*=smoothstep(.052,.089,p.x)*(1.-smoothstep(.911,.95,p.x));
     c=mix(c,mix(vec3(.451,.807,.792),vec3(1.,.728,.284),step(6.,bar)),bars);
     c+=.33*(1.-smoothstep(.021,.028,abs(p.y-.875)));
     coat+=c*.36;
   }
 }
 if(style==39.)coat=civicFinish(c,n,Q,eye,key,F.yz,day);
 if(style==99.){
   coat=marketFinish(c,n,P,Q,U,eye,key,F.yzw,day,lamps);
   lambert=max(dot(n,key),0.);
 }
 if(style==98.)coat=petFinish(c,n,Q,eye,key,F.y,day,lamps);
 if(style==97.||(style==50.&&F.y==97.)){
   coat=homeFinish(c,n,P,Q,U,eye,key,style==50.?vec3(0.):F.yzw,day,lamps);
   lambert=max(dot(n,key),0.);
 }else if(style==50.&&F.y==74.){
   coat=cafeSurface(c,P,Q,n,eye,vec4(74.,0.,F.zw),day,lamps);
 }else if(style==50.){
   vec2 planks=P.xz*vec2(.654,3.65);
   planks.x+=floor(planks.y)*.367;
   vec2 f=fract(planks);
   vec2 seam=min(f,1.-f);
   float grain=sin(226.*P.z+.81*sin(P.x*6.+P.z*15.));
   c*=.93+.104*rand21(floor(planks))+.017*grain;
   c*=1.-.17*(1.-smoothstep(0.,.018,min(seam.x*3.4,seam.y)));
   c*=1.-.138*exp(-6.*max(0.,min(wall.x,wall.y)));
 }
 if(style==51.){
   vec2 p=Q.xy+.5;
   float strip=floor(p.x*10.);
   float top=rand21(vec2(strip,F.y))*.324+.086;
   vec3 sky=mix(vec3(.19,.352,.51),vec3(.557,.793,.894),day);
   c=mix(sky,mix(vec3(.56,.456,.41),vec3(.992,.94,.786),day),1.-p.y);
   if(p.y<top){
     c=mix(vec3(.138,.294,.365),vec3(.464,.684,.707),day)+rand21(vec2(strip,6.))*.094;
     vec2 win=fract(p*vec2(21.,16.));
     if(min(win.x,win.y)>.28&&rand21(floor(p*vec2(21.,16.)))>.38)c+=vec3(.481,.299,.123)*(1.-day);
   }
   c+=vec3(.08)*smoothstep(.69,.8,fract((p.x-.37*p.y)*2.));
   gl_FragColor=vec4(c,1.);return;
 }
 if(style>=63.&&style<=65.)c=finishSurface(c,Q,U,n,key,key,F.xy);
 if(style>=66.&&style<=78.)coat=cafeSurface(c,P,Q,n,eye,F,day,lamps);
 if(style>=79.&&style<=82.)coat=portraitFinish(c,Q,n,eye,key,F,day,lamps);
 if(style>=83.&&style<=91.)coat=garmentFinish(c,Q,U,n,eye,key,style,day,lamps);
 if(style==57.) c=quiltColor(c,U);
 if(style==53.) c*=counterMaple(Q,n.y,F.y);
 if(style==5.){
   float a=texture2D(signs,labelUV(F.y,F.z,U)).a;
   c=mix(c,vec3(1.,.961,.796),a);
 }
 vec3 albedo=(style>=34.&&style<=36.)||style==38.||style==39.||(style>=66.&&style<=91.)||(style>=97.&&style<=99.)||(style==50.&&(F.y==74.||F.y==97.))?c:C;
 float shadow=1.-sun;
 vec3 fill=vec3(.74,.719,.694)+side+vec3(.03,.072,.104)*shadow;
 vec3 diffuse=vec3(1.,.934,.812)*(.36*lambert*sun+.048);
 float soft=1.-.08*exp(-7.*abs(height))*(1.-abs(n.y));
 c*=soft*(fill+diffuse);
 if(roomExtent.x>0.){
   // Keep the directional shadow map for contact under furniture.
   vec3 night=c*vec3(.321,.424,.538);
   c=mix(night,c,day)+roomLighting(P,n,albedo,day,lamps,roomMask)*(.76+.24*sun);
 }else{
   // Illustrative floors have no simulated fixtures or switches.
   vec3 night=c*vec3(.42,.551,.702);
   float downlight=1.-smoothstep(.07,.79,length(P.xz/span));
   vec3 warm=c*vec3(1.18,.91,.636)*(.7+downlight*.41);
   c=mix(mix(night,warm,lamps),c,day);
   c+=vec3(.041,.022,.007)*downlight*lamps;
 }
 if(style==3.||style==9.||style==10.){
   bool fixture=(style==10.&&F.y>0.)||(style==9.&&F.y==1.);
   c+=C*(.31+.42*(1.-day))*(fixture?lamps:1.);
 }
 if(style==5.)c+=.09*C*(F.w<0.?lamps:1.);
 c+=coat;
 if((style==10.&&F.y>0.)||(style==9.&&F.y==1.)||(style==5.&&F.w<0.))c=fixtureColor(c,C,style);
 else if(style!=53.)c=roomFinish(c,roomMask,.782);
 if(style==53.&&dot(F.zw,F.zw)>.5)c=mapleHighlight(c*counterContact(Q,n.y),day);
 gl_FragColor=vec4(c,1.);
}`
export const roomScreen = `
varying vec2 vUv;
void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}
`
export const roomPost = `
uniform sampler2D src,zbuf;
uniform vec2 pixel;
uniform float perPixel,rangeZ;
varying vec2 vUv;
void main(){
 vec2 st=vUv;
 vec3 c=texture2D(src,st).rgb;
 float z=texture2D(zbuf,st).r;
 float ao=0.;
 vec2 v=vec2(1.,0.);
 for(int i=0;i<7;i++){
   float r=1.44+float(i)*1.17;
   vec2 d=v*r*pixel;
   float a=(z-texture2D(zbuf,st+d).r)*rangeZ;
   float b=(z-texture2D(zbuf,st-d).r)*rangeZ;
   float t=perPixel*r;
   float local=min(.11+t*3.,.46);
   ao+=smoothstep(.003,.034+t,max(0.,a+b))*(1.-smoothstep(.02,local,max(a,b)));
   v=mat2(-.737,.676,-.676,-.737)*v;
 }
 c*=1.-.344*ao/7.;
 vec2 edge=st-.5;
 c*=1.-.175*dot(edge,edge);
 c=mix(vec3(dot(c,vec3(.26,.62,.12))),c,1.075);
 gl_FragColor=vec4(c,1.);
}`
