import type { PerspectiveCamera, Vector2, Vector3 } from 'three'

// Called after the main camera's matrices are current. The post pass itself
// uses an orthographic quad, so retain the street camera's axes and lens.
export function wetProjection(camera: PerspectiveCamera, up: Vector3, lens: Vector2) {
  up.setFromMatrixColumn(camera.matrixWorldInverse, 1)
  const m = camera.projectionMatrix.elements
  lens.set(m[0], m[5])
}

// Only the opaque street writes a reflection weight into the scene target.
// Normal alpha blending then attenuates it under people, shadows and rain.
// The final canvas, the coastal mirror and the section renderer stay opaque.
export const wetStreetShader = `
uniform float refl;
float rainCrown(vec2 p,float dist){
 vec2 cell=floor(p);
 float tick=time*1.69+hash(cell)*7.;
 float age=fract(tick);
 float seed=hash(cell+floor(tick)*vec2(1.3,7.7));
 vec2 center=.322+.356*vec2(seed,fract(seed*37.2));
 float delta=length(fract(p)-center)-.30*age;
 float width=.016+.009*dist;
 float edge=1.-smoothstep(.0,width,abs(delta));
 float life=smoothstep(0.,.07,age)*(1.-age)*(1.-smoothstep(3.,11.,dist));
 return edge*life*step(seed,.67*rain);
}

float streetWater(inout vec3 col,float sty,vec3 n,vec3 eye){
 if(wet<=0.||refl<.5||capture>.5||terrace>1.5||cameraPosition.y>42.)return 1.;
 if((sty!=7.&&sty!=58.&&sty!=59.)||n.y<.984)return 1.;
 float dist=distance(P,cameraPosition);
 if(dist>=42.)return 1.;
 float damp=wet*(1.-smoothstep(16.,42.,dist))*smoothstep(.984,.999,n.y);
 // Ground-locked depressions continue across adjoining sections of road.
 // Water collects by the drain, with a thinner film on raised paving.
 vec2 p=mat2(.8,.6,-.6,.8)*P.xz;
 float basin=.52*noise(p*.00163)+.31*noise(p.yx*.0058)+.17*noise(p*.023);
 if(sty==7.&&V.y>0.){
   float lateral=abs(V.y==1.?U.y:Q.z*6.08);
   basin+=.127*smoothstep(2.72,3.02,lateral);
 }
 float water=smoothstep(.49,.646,basin+.067*(wet-.8));
 float film=damp*(sty==7.?1.:(sty==58.?.63:.33));
 float grazing=clamp(1.-eye.y,.0,1.);
 float glint=grazing*grazing;
 float ring=0.;
 if(rain>.38&&dist<11.)ring=rainCrown(p*2.26,dist)*(.27+.73*water);
 // Keep a sky colour for objects above the screen, including a subdued
 // glint after the shower. The rain stops without draining the puddles.
 vec3 sky=mix(topSky,haze,glint);
 float beam=max(0.,dot(sun,reflect(-eye,n)));
 sky+=vec3(1.,.836,.62)*day*(1.-rain)*pow(beam,81.);
 col*=1.-damp*(.196+.097*water);
 col=mix(col,sky,film*(.026+.12*water)*(.48+.52*glint));
 col+=vec3(.79,.926,1.)*film*ring*(.148+.162*day);
 float mirror=film*(.07+.48*water)*(.39+.61*glint)*(1.-.84*ring);
 return 1.-mirror;
}
`

// Reproject a reflected view ray into the current frame. A point at positive
// view depth Z on that ray is offset by span * (1 - d/Z). Two depth probes
// locate a facade without sampling the sea mirror from under the road.
export const wetPostShader = `
uniform vec3 wetUp;
uniform vec2 wetLens;
vec3 streetMirror(vec3 col,vec2 uv,float d,float weight){
 if(wetLens.y<=0.)return col;
 vec3 viewRay=vec3((uv*2.-1.)/wetLens,-1.);
 vec3 ray=reflect(viewRay,wetUp);
 if(ray.z>=-.22)return col;
 vec2 span=.5*wetLens*(ray.xy+viewRay.xy*ray.z)/(-ray.z);
 float first=1.-d/max(d,z(uv+span*.42));
 vec2 hit=uv+span*first;
 float next=1.-d/max(d,z(hit));
 // Reject foreground silhouettes and large depth jumps at roof lines.
 float valid=smoothstep(.035,.154,first)*(1.-smoothstep(.045,.223,abs(first-next)));
 vec2 margin=min(hit,1.-hit);
 valid*=smoothstep(.012,.105,min(margin.x,margin.y));
 if(valid<=0.)return col;
 vec2 spread=vec2(.0011,.0039)*(1.26-weight);
 vec3 scene=texture2D(src,hit).rgb*.48;
 scene+=(texture2D(src,hit+spread).rgb+texture2D(src,hit-spread).rgb)*.26;
 return mix(col,scene,weight*valid);
}
`
