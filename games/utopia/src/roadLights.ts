import * as T from 'three'
import { near, nearest, sampleAt } from './curves.ts'
import { deckY, IX } from './express.ts'
import { edges } from './map.ts'
import type { Kit } from './kit.ts'

// Extract the actual light boxes once. Do not lower every pool by the
// same amount: a viaduct lantern is taller than a street light and its
// receiving surface follows the local grade, not the ground below.
export function streetLights(source: Kit, roads = edges, fixed?: T.InstancedBufferGeometry) {
  // Keep the immutable map as a CPU template. A district edit replaces
  // just its suffix, never appending to the previously edited layout.
  const seed = (key:string):number[] => fixed ? Array.from(fixed.getAttribute(key).array) : []
  const lamps = seed('lamp'), surfaces = seed('surface'), lanes = seed('lane')
  for (const { kind, fx, mat } of source.buckets.values()) {
    if (kind !== 'b') continue
    for (let i = 0; i < mat.length; i += 16) {
      if (fx[i / 4] !== 9 || Math.abs(mat[i + 5] - .15) > .011) continue
      const w = Math.hypot(mat[i], mat[i + 2]), d = Math.hypot(mat[i + 8], mat[i + 10])
      const x = mat[i + 12], y = mat[i + 13], z = mat[i + 14]
      const tx = mat[i] / w, tz = mat[i + 2] / w
      let height = 2.97 - .12, slope = 0, reach = 1, lateral = 0, span = 3.04
      if (Math.abs(w - .239) < .001 && Math.abs(d - .514) < .001) {
        for (const e of roads) {
          if (!near({ x, z }, e, 3)) continue
          const { d, gap } = nearest({ x, z }, e)
          if (Math.abs(gap - 2.76) > .06) continue
          const p = sampleAt(e, d)
          lateral = (z - p.z) * tx - (x - p.x) * tz
          if (e.walkOnly) {
            height = 2.97 - .244
            span = 5.2
          }
          if (e.bridge) {
            slope = sampleAt(e, d + .5).y - sampleAt(e, d - .5).y
            reach = .41
          }
          break
        }
      } else if (Math.abs(w - .27) < .001 && Math.abs(d - .5) < .001) {
        height = 3.825 - .12
        lateral = 1.99
        slope = (deckY(x - IX + .5) - deckY(x - IX - .5)) * tx
        reach = .49
      } else if (Math.abs(w - .47) < .001 && Math.abs(d - .95) < .001) {
        height = 3.23 - .221
        span = 3.6
        lateral = 1.35
        reach = .38
      } else continue
      lamps.push(x, y, z)
      lanes.push(-tz / span, tx / span, lateral / span)
      surfaces.push(height, slope * tx, slope * tz, reach)
    }
  }
  if (fixed && lamps.length === fixed.instanceCount * 3) return fixed
  const geo = quad()
  geo.setAttribute('lamp', new T.InstancedBufferAttribute(new Float32Array(lamps), 3))
  geo.setAttribute('lane', new T.InstancedBufferAttribute(new Float32Array(lanes), 3))
  geo.setAttribute('surface', new T.InstancedBufferAttribute(new Float32Array(surfaces), 4))
  geo.instanceCount = lamps.length / 3
  return geo
}

export function quad() {
  const geo = new T.InstancedBufferGeometry(), plane = new T.PlaneGeometry(1, 1)
  geo.index = plane.index
  geo.setAttribute('position', plane.attributes.position)
  return geo
}

export const haloVertex = `
attribute vec3 lamp;
varying vec2 q;
void main(){
  q=position.xy*2.;
  vec4 p=viewMatrix*vec4(lamp,1.);
  p.xy+=q*1.68;
  gl_Position=projectionMatrix*p;
}`
export const haloFragment = `
uniform float day, rain;
varying vec2 q;
void main(){
  float f=max(0.,1.-length(q));
  gl_FragColor=vec4(vec3(1.,.698,.346),(.38*pow(f,4.)+.79*pow(f,17.))*(1.-day)*(1.+.4*rain));
}`

// A single local quad carries diffuse spill and the wet specular lobe.
// Intersect the eye-to-virtual-light line with the road. Stretch the
// reflection along that line, breaking it up with world-locked ripples.
export function spillVertex(car: boolean) {
  return `
attribute vec3 lamp;
attribute vec4 surface;
${car ? 'attribute vec2 lens;' : 'attribute vec3 lane;'}
uniform float wet;
varying vec2 q, water;
varying vec3 reflection;
varying float strength;
void main(){
  vec2 corner=position.xy*2.;
  vec3 ground=lamp-vec3(0.,surface.x,0.);
  vec3 eye=cameraPosition-ground;
  float altitude=eye.y-dot(eye.xz,surface.yz);
  float dist=length(eye.xz);
  float projected=dist*surface.x/(surface.x+max(.05,altitude));
  vec2 axis=dist>.001?eye.xz/dist:vec2(1.,0.);
  strength=wet*smoothstep(.04,.44,altitude)*(1.-smoothstep(15.,60.,length(eye)));
  ${car ? `
  // Two lenses share one geometry instance. The light travels along the
  // tilted chassis, but the glint moves toward the viewer as the car turns.
  vec2 forward=lens, side=vec2(-forward.y,forward.x);
  float spread=min(projected,3.45);
  vec2 p=vec2((corner.x+1.)*2.45,corner.y*1.49);
  vec2 offset=p.x*forward+p.y*side;
  q=p;
  vec2 ray=vec2(dot(axis,forward),dot(axis,side));
  reflection=vec3((dot(p,ray)-spread)/(1.07+spread*.44),dot(p,vec2(-ray.y,ray.x)),surface.w);
  strength*=smoothstep(.53,.94,ray.x);
  ` : `
  float scale=surface.w;
  float spread=min(projected,9.*scale);
  float extend=spread*smoothstep(.0,.2,strength);
  vec2 p=vec2(corner.x*(4.6*scale+.5*extend)+.5*extend,corner.y*4.6*scale);
  vec2 offset=p.x*axis+p.y*vec2(-axis.y,axis.x);
  q=p/(4.6*scale);
  reflection=vec3((p.x-spread)/(2.91*scale+spread*.17),p.y/(.27+.021*spread),dot(offset,lane.xy)+lane.z);
  strength*=.54+.46*smoothstep(.9,4.,spread);
  `}
  ground+=vec3(offset.x,dot(offset,surface.yz),offset.y);
  water=ground.xz;
  gl_Position=projectionMatrix*viewMatrix*vec4(ground,1.);
}`
}

export function spillFragment(car: boolean) {
  return `
uniform float day, wet;
uniform sampler2D grain;
varying vec2 q, water;
varying vec3 reflection;
varying float strength;
void main(){
  ${car ? `
  float gap=abs(reflection.z);
  float beam=smoothstep(0.,.68,q.x)*(1.-smoothstep(1.23,4.87,q.x));
  float power=.215*beam*(1.-smoothstep(0.,.49+.125*q.x,abs(abs(q.y)-gap)));
  vec2 lobe=vec2(reflection.x,(abs(reflection.y)-gap*.71)/.158);
  vec3 tint=vec3(1.,.854,.571);
  if(reflection.z<0.){
    tint=vec3(.738,.076,.046);
    power*=.21*(1.-smoothstep(.81,2.2,q.x))*wet;
  }
  ` : `
  vec2 lobe=reflection.xy;
  float f=max(0.,1.-length(q));
  float power=f*f*(.285+wet*.074);
  vec3 tint=vec3(1.,.702,.352);
  `}
  float r=dot(lobe,lobe);
  if(strength>.001&&r<4.){
    float rough=texture2D(grain,water*.041).r;
    float core=1.-smoothstep(.0,1.15,r);
    float skirt=1.-smoothstep(.0,4.,r);
    power+=strength*(.37*core+.093*skirt)*(.29+rough*1.49);
  }
  ${car ? `
  power*=smoothstep(.01,.47,q.x)*(1.-smoothstep(3.61,4.89,q.x))*(1.-smoothstep(1.07,1.49,abs(q.y)));
  ` : 'power*=1.-smoothstep(.88,1.,abs(reflection.z));'}
  gl_FragColor=vec4(tint,power*(1.-day));
}`
}
