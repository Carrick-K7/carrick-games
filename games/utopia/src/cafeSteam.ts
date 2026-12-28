// All four vertices coincide in the ordinary depth pass. Only this colour
// pass unfolds the card, keeping the vapour out of shadow maps and AO.
import * as T from 'three'
import { custom } from './kit.ts'

export const steamVert = `
attribute vec4 fx;
attribute vec3 tint;
varying vec2 st;
varying vec3 rgb;
varying vec2 phase;
void main(){
 vec4 anchor=instanceMatrix[3];
 anchor.y+=uv.y*length(instanceMatrix[1].xyz);
 vec4 v=viewMatrix*anchor;
 v.x+=(uv.x-.5)*length(instanceMatrix[0].xyz);
 gl_Position=projectionMatrix*v;
 rgb=tint;
 st=uv;
 phase=fx.yz;
}`
export const steamFrag = `
precision highp float;
varying vec2 st;
varying vec3 rgb;
varying vec2 phase;
void main(){
 float y=st.y, t=phase.x;
 float birth=smoothstep(.012,.175,y);
 float fade=birth*(1.-smoothstep(.17,1.,y));
 float density=0.;
 for(int i=0;i<3;i++){
   float strand=float(i)-1.;
   float u=y*6.2-t*2.25+strand*1.97;
   float x=st.x-.5-strand*(.112+.042*y);
   x-=(.017+.076*y)*sin(u)+.041*sin(1.52*u+y*strand);
   float width=.021+.055*y+.014*(.5+.5*sin(2.3*u));
   float line=x/width;
   density+=exp(-line*line)*(.61+.39*cos(1.31*u-3.*strand));
 }
 float soft=1.-smoothstep(.065,.29,fwidth(st.x));
 gl_FragColor=vec4(rgb,.305*density*fade*phase.y*soft);
}`

const materials = new WeakMap<T.ShaderMaterial, T.ShaderMaterial>()
function vapour(parent:T.ShaderMaterial) {
  const known = materials.get(parent)
  if (known) return known
  const m = new T.ShaderMaterial({
    vertexShader: steamVert, fragmentShader: steamFrag,
    transparent: true, depthWrite: false, depthTest: true,
  })
  materials.set(parent, m)
  const release = () => {
    parent.removeEventListener('dispose', release)
    materials.delete(parent)
    m.dispose()
  }
  parent.addEventListener('dispose', release)
  return m
}
export const steam = custom(new T.PlaneGeometry(1,1).scale(0,0,1), vapour)
