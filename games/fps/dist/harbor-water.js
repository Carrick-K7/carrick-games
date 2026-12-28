import * as T from './vendor/three.core.js'
import {coast} from './harbour.js?v=2.22.21'

// Low-frequency reflections share the same quay profile as the backdrop.
// No additional scene render, depth readback or animation timer.
export const waterfront={edge:151,first:-178,spacing:49,lots:8}
export function berth(j){
 return {x:166+6*(j%4),z:waterfront.first+j*waterfront.spacing,h:9+(j*7)%8}
}

export function tide(sky,normal){
 const {edge,first,spacing,lots}=waterfront
 const water=new T.Mesh(new T.PlaneGeometry(900,900),new T.ShaderMaterial({
  uniforms:{sky:{value:sky},ripple:{value:normal},phase:{value:0}},
  vertexShader:`varying vec3 p;
  void main(){
   p=(modelMatrix*vec4(position,1.)).xyz;
   gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);
  }`,
  fragmentShader:`varying vec3 p;
  uniform sampler2D ripple,sky;
  uniform float phase;
  void main(){
   vec3 ray=normalize(p-cameraPosition);
   vec2 a=texture2D(ripple,p.xz/vec2(19.,8.)+vec2(.016,-.019)*phase).rg-.5;
   vec2 b=texture2D(ripple,p.zx/vec2(7.,3.)-vec2(.029,.013)*phase).gr-.5;
   vec2 swell=(a+.48*b)*vec2(.23,.34);
   swell.x+=.007*sin(4.1*p.z+2.7*p.x+phase);
   vec3 n=normalize(vec3(swell.x,1.,swell.y));
   vec3 r=reflect(ray,n);
   float d=distance(cameraPosition,p);
   vec2 uv=vec2(.5+atan(r.z,r.x)*.15915494,.067+asin(clamp(r.y,0.,1.))*.87217);
   vec3 cloud=texture2D(sky,uv).rgb;
   float slope=max(.05,abs(r.x));
   float reach=(${edge}.0-abs(p.x))/slope;
   float unit=(p.z+r.z*reach-(${first}.0))/${spacing}.0;
   float j=floor(unit+.5);
   float roof=9.+mod(j*7.,8.);
   float distanceX=reach+(4.+6.*mod(j,4.))/slope;
   float dz=abs(p.z+r.z*distanceX-(${first}.0+j*${spacing}.0));
   float facade=(1.-smoothstep(14.,16.1,dz))*(1.-smoothstep(roof+1.2,roof+1.6,r.y*distanceX));
   float cover=max(1.-smoothstep(.98,1.6,r.y*reach),facade);
   cover*=step(0.,j)*step(j,${lots-1}.0)*step(0.,reach);
   vec3 reflection=mix(cloud,vec3(.09,.118,.125),.84*cover);
   float fresnel=.136+.548*pow(1.-max(0.,dot(-ray,n)),4.);
   float highlight=pow(max(0.,dot(r,normalize(vec3(-.43,.58,-.82)))),95.);
   float shore=smoothstep(0.,3.8,abs(p.x)-${coast.groundX}.0);
   vec3 rgb=mix(vec3(.029,.095,.114),reflection,fresnel);
   rgb+=vec3(.92,.75,.51)*highlight*.39;
   rgb*=.61+.39*shore;
   gl_FragColor=vec4(mix(rgb,vec3(.39,.48,.55),1.-exp(-d*d*.000034)),1.);
   #include <colorspace_fragment>
  }`
 }))
 water.rotation.x=-Math.PI/2
 water.position.y=-1
 return water
}
