// In object space so details follow the head and clothes through a turn,
// and do not slide in a cutaway. Keep authored skin and hair colour per ID.
export const portraitSurface = { face: 79, hair: 80, eye: 81, rim: 82 } as const
export const portraitShader = `
vec3 portraitFinish(inout vec3 base,vec3 q,vec3 n,vec3 eye,vec3 sun,vec4 f,float day,float lit){
 vec3 v=normalize(eye);
 float front=max(.0,dot(n,v)), rim=1.-front;
 float light=clamp(.23+.49*day+.28*lit,0.,1.);
 vec3 key=normalize(mix(normalize(vec3(.49,1.,.37)),sun,.69*day)+vec3(.0,.31,.0));
 float shine=clamp(dot(n,normalize(key+v)),0.,1.);
 if(f.x==79.){
   vec2 p=vec2(abs(q.z)-.278,q.y+.116);
   float cheeks=exp(-dot(p*p,vec2(88.,235.)))*smoothstep(.15,.39,q.x);
   base=mix(base,base*vec3(1.058,.7,.688),cheeks*.41);
   // A shallow warm edge on the cheek and a softer jawline.
   float jaw=1.-smoothstep(-.439,-.208,q.y);
   base*=1.-.041*jaw;
   vec3 glow=base*vec3(.146,.077,.046)*rim*rim*max(.0,dot(-key,n));
   return light*(glow+vec3(.035,.029,.019)*pow(shine,23.));
 }
 if(f.x==80.){
   float flow=f.y>1.5 ? atan(q.y,q.x)-.28*q.z : f.y>.5 ? atan(q.z,q.x) : q.z*2.6;
   float strand=flow*19.+3.32*q.y+1.9*sin(4.9*q.y+flow*3.);
   if(f.y>1.5)strand=flow*17.+1.92*sin(q.z*3.4+.7*flow);
   float width=fwidth(strand);
   float tuft=(.065*cos(strand)+.031*cos(2.*strand+.81))*(1.-smoothstep(.32,1.84,width));
   tuft+=.022*cos(5.*strand+q.y*17.)*(1.-smoothstep(.19,.55,width));
   base*=1.+tuft;
   float band=exp(-pow(8.*abs(q.y-.152-.046*sin(3.*flow)),2.));
   float satin=.036*pow(shine,12.)+.023*band*front+.03*rim*rim;
   return light*(vec3(.72,.596,.521)+base*.32)*satin*(1.+tuft*2.7);
 }
 if(f.x==81.){
   float lower=1.-smoothstep(-.429,.015,q.y);
   base=mix(base,vec3(.38,.225,.152),lower*.733);
   return light*(vec3(.059,.077,.093)*pow(rim,2.)+vec3(.157,.164,.173)*pow(shine,78.));
 }
 // Spectacle frame and bridge. A thin curved reflection follows the rim.
 return light*vec3(1.,.846,.611)*(.33*pow(shine,51.)+.088*pow(rim,3.));
}
`
