import * as T from 'three'
import { custom } from './kit.ts'

// Only unfold the plane in the translucent pass. Shadow and occlusion
// passes see a point rather than an opaque sheet across the window.
export const paneVert = `
varying vec2 st;
varying float mask;
varying vec3 rgb, world, normalW;
attribute vec3 tint;
attribute vec4 fx;
void main(){
 st=uv;
 mask=fx.y;
 vec4 p=instanceMatrix*vec4(st-.5,0.,1.);
 gl_Position=projectionMatrix*viewMatrix*p;
 world=p.xyz;
 normalW=normalize(instanceMatrix[2].xyz);
 rgb=tint;
}`
export const paneFrag = `
precision highp float;
varying vec2 st;
varying float mask;
varying vec3 rgb, world, normalW;
uniform vec3 sun, topSky, haze;
uniform float day;
void main(){
 vec3 view=normalize(cameraPosition-world);
 vec3 n=gl_FrontFacing?normalW:-normalW;
 if(mask==2.){
   // Lens curvature is confined to the front lamp, leaving the
   // instrument cover and transit windows optically flat.
   vec3 up=vec3(0.,1.,0.);
   vec3 axis=normalize(cross(up,n));
   vec2 r=st-.5;
   n=normalize(n+.77*(r.x*axis+r.y*up));
 }
 float face=clamp(dot(n,view),0.,1.);
 float fres=pow(1.-face,4.);
 vec3 ray=reflect(-view,n);
 vec3 reflected=mix(haze,topSky,smoothstep(-.07,.61,ray.y));
 float sunlit=day*pow(max(0.,dot(ray,sun)),116.);
 float sheen=smoothstep(.09,.31,ray.y)-smoothstep(.33,.41,ray.y);
 vec2 border=.5-abs(st-.5);
 float edge=min(border.x,border.y);
 if(mask>.5){edge=.5-length(st-.5);if(edge<0.)discard;}
 float trim=1.-smoothstep(.003,.013+fwidth(edge)*.52,edge);
 vec3 col=mix(rgb*(.51+.49*day),reflected,.28+.25*sheen+.34*fres);
 col+=vec3(.85,.71,.52)*sunlit;
 if(mask==2.){
   float radius=length(st-.5);
   float ribs=.5+.5*cos(96.*radius);
   float light=dot(normalize(vec2(.316,1.)),st-.5);
   col+=vec3(.081,.134,.16)*ribs*smoothstep(.106,.414,radius);
   col+=vec3(.435,.521,.537)*smoothstep(.263,.384,light);
 }
 col*=1.-trim*.56;
 float strength=mask==1.?.41:mask==2.?.63:1.;
 gl_FragColor=vec4(col,strength*min(.89,.183+.125*day+.072*sheen+.41*fres+.27*trim+.29*sunlit));
}`
const cache = new WeakMap<T.ShaderMaterial,T.ShaderMaterial>()
function glass(parent:T.ShaderMaterial){
  const known=cache.get(parent)
  if(known)return known
  const { day, sun, topSky, haze }=parent.uniforms
  const material=new T.ShaderMaterial({
    uniforms:{ day, sun, topSky, haze },vertexShader:paneVert,fragmentShader:paneFrag,
    transparent:true,side:T.DoubleSide,depthWrite:false,
  })
  material.forceSinglePass=true
  cache.set(parent,material)
  const release=()=>{
    parent.removeEventListener('dispose',release)
    cache.delete(parent)
    material.dispose()
  }
  parent.addEventListener('dispose',release)
  return material
}
const quad=new T.PlaneGeometry(1,1).scale(0,0,1)
quad.name='transit-pane'
export const transitPane=custom(quad,glass)
