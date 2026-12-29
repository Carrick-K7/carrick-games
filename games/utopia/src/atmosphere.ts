import { tyrePlane } from './tyrePlane.ts'
import { fleetCount, citizens, fleet } from './fleet.ts'
import { stature } from './childhood.ts'
import * as T from 'three'
import type { Display } from './renderer.ts'
import type { Kit } from './kit.ts'
import { rand } from './math.ts'
import { models } from './coachwork.ts'
import { haloFragment, haloVertex, quad, spillVertex, spillFragment, streetLights } from './roadLights.ts'
import type { Simulation } from './simulation.ts'

// Local centres of the paired lens meshes in runningGear, emergencyArt and
// coupeArt. On the slope their midpoint and their spacing rotate together.
const lenses = fleet.map(([, length, width], kind) => {
  const belt = models[kind]?.belt ?? ([2, 11, 13].includes(kind) ? .73 : .68)
  return { x: length / 2 + .019, y: belt - .158, z: width * .328 }
})
const emergency = fleet.map(([, length, width]) => [
  { x: length / 2, y: .55, z: width * .36 }, { x: length / 2, y: .49, z: width * .385 },
])
const sport = [{ x: .816, y: .324, z: .273 }, { x: .836, y: .334, z: .295 }]

function dynamic(count: number, vehicle: boolean) {
  const geo = quad()
  function buffer(key: string, size: number) {
    geo.setAttribute(key, new T.InstancedBufferAttribute(new Float32Array(size * count), size).setUsage(T.DynamicDrawUsage))
  }
  buffer('lamp', 3)
  if (vehicle) {
    buffer('lens', 2)
    buffer('surface', 4)
  } else {
    buffer('scaleYaw', 3)
    buffer('grade', 1)
  }
  geo.instanceCount = 0
  return geo
}

export function atmosphere(d: Display, source: Kit) {
  const g = streetLights(source)
  const u = { ...d.u, cabin: { value: 0 } }
  function pool(billboard: boolean, cars = false) {
    const geo = cars ? dynamic(2 * (fleetCount + 1), true) : g
    const mat = new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: billboard ? haloVertex : spillVertex(cars),
      fragmentShader: billboard ? haloFragment : spillFragment(cars),
    })
    const obj = new T.Mesh(geo, mat)
    obj.frustumCulled = false
    d.weather.add(obj)
    return obj
  }
  const lamps = [pool(false), pool(true)],
    head = pool(false, true)

  // Use only the existing contact quad. Elongate the sun-facing footprint
  // away from the sun, and keep its darkest point beneath the wheels/feet.
  const blobs = new T.Mesh(
    dynamic(citizens + fleetCount + 8, false),
    new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `
attribute vec3 lamp, scaleYaw;
attribute float grade;
uniform vec3 sun;
uniform float rain, day;
uniform highp sampler2DShadow depthMap;
uniform mat4 lightPV;
varying vec2 q, stretch;
varying vec2 amount;
void main(){
  vec2 halfSize=scaleYaw.xy;
  float a=scaleYaw.z;
  mat2 rot=mat2(cos(a),-sin(a),sin(a),cos(a));
  float car=step(.6,halfSize.x);
  float proximity=1.-smoothstep(25.,69.,distance(cameraPosition,lamp));
  float direct=day*(1.-.88*rain)*proximity;
  if(direct>.01){
    vec3 s=(lightPV*vec4(lamp+vec3(0.,.34,0.),1.)).xyz*.5+.5;
    if(all(lessThan(abs(s.xy-.5),vec2(.499))))direct*=texture(depthMap,s);
  }
  vec2 shadow=-(sun.xz*rot)*mix(1.31*halfSize.x,.457,car)/max(.51,sun.y);
  shadow*=min(1.,direct*3.);
  vec2 pos=position.xy*(2.*halfSize+abs(shadow))+.5*shadow;
  vec2 off=rot*pos;
  vec3 ground=lamp+vec3(off.x,grade*pos.x,off.y);
  gl_Position=projectionMatrix*viewMatrix*vec4(ground,1.);
  q=pos/halfSize;
  stretch=shadow/halfSize;
  amount=vec2(car,direct);
}`,
      fragmentShader: `
uniform float day;
varying vec2 q, stretch;
varying vec2 amount;
void main(){
  // Rounded rectangle for the chassis, ellipse under a pair of shoes.
  vec2 foot=max(abs(q)-vec2(.49,.31)*amount.x,0.)/(1.-vec2(.49,.31)*amount.x);
  float m=max(0.,1.-dot(foot,foot));
  float t=clamp(dot(q,stretch)/max(.001,dot(stretch,stretch)),0.,1.);
  vec2 edge=q-t*stretch;
  float shade=1.-smoothstep(.16,.89,dot(edge,edge));
  float opacity=m*m*(.47-.11*day)+amount.y*shade*(.31-.14*t);
  gl_FragColor=vec4(.039,.055,.11,opacity);
}`,
    }),
  )
  blobs.frustumCulled = false
  d.weather.add(blobs)
  const r = rand(444), a = []
  for (let i = 0; i < 8200; i++) {
    const x = r(), y = r(), z = r()
    a.push(x, y, z, 0, x, y, z, 1)
  }
  const rain = new T.BufferGeometry()
  rain.setAttribute('drop', new T.Float32BufferAttribute(a, 4))
  rain.setAttribute('position', new T.BufferAttribute(new Float32Array(8200 * 6), 3))
  const downpour = new T.LineSegments(
    rain,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      uniforms: u,
      vertexShader: `
attribute vec4 drop;
uniform float time, terrace, rain, cabin;
uniform vec4 roomCut;
varying float alpha;
void main(){
  float size=fract(dot(drop.xyz,vec3(23.18,31.92,11.65)));
  float speed=12.+8.*size;
  vec3 wind=vec3(1.15+rain*1.4,-speed,.48);
  vec3 p=mod(drop.xyz*60.-cameraPosition+time*wind,60.)-30.;
  float dist=length(p);
  float start=1.03+cabin;
  // Both endpoints use the same exclusion test. Cover the entire slanted
  // streak in the rotated room and avoid clipping a line through the dash.
  if(terrace>1.5){
    vec2 d=(p+cameraPosition).xz-roomCut.xy;
    float c=cos(roomCut.z),s=sin(roomCut.z);
    d=abs(mat2(c,s,-s,c)*d);
    if(max(d.x,d.y)<roomCut.w+.18){gl_Position=vec4(3.,3.,3.,1.);alpha=0.;return;}
  }
  float fade=smoothstep(start,start+1.83,dist)*(1.-smoothstep(18.,30.,dist));
  alpha=fade*(.17+.22*size)*(1.-.88*drop.w)*rain;
  vec3 streak=wind*drop.w*(.011+rain*.016);
  gl_Position=projectionMatrix*viewMatrix*vec4(p+cameraPosition-streak,1.);
}`,
      fragmentShader: `
varying float alpha;
void main(){gl_FragColor=vec4(.81,.909,1.,alpha);}`,
    }),
  )
  downpour.frustumCulled = false
  d.weather.add(downpour)
  // The halo and its reflection must change together. Both meshes use the
  // same geometry, so dispose the previous GPU allocation exactly once.
  const streets = (kit:Kit, network:Simulation['network']) => {
    const combined=streetLights(kit,network.edges,g)
    const previous=lamps[0].geometry
    if(previous===combined)return
    for(const light of lamps)light.geometry=combined
    previous.dispose()
  }
  const update = (w: Simulation) => {
    let index = 0, count = 0
    const coupe = w.coupe?.owned ? w.coupe : undefined
    const dark = w.minutes > 1010 || w.minutes < 435
    const wet = w.weather >= 2 && w.weather <= 4
    const cars = w.cars.length + (coupe ? 1 : 0)
    // Expand the backing geometry as well, since Three caches its initial
    // instance limit. New residents and service vehicles reuse these buffers.
    const needed = cars + w.people.length
    if (needed > blobs.geometry.getAttribute('lamp').count) {
      const old = blobs.geometry
      blobs.geometry = dynamic(2 * needed, false)
      old.dispose()
    }
    if (2 * cars > head.geometry.getAttribute('lamp').count) {
      const old = head.geometry
      head.geometry = dynamic(4 * cars, true)
      old.dispose()
    }
    const { lamp: posn, scaleYaw, grade } = blobs.geometry.attributes
    const { lamp, lens, surface } = head.geometry.attributes
    for (let j = 0; j < cars; j++) {
      const traffic = w.cars[j], car = traffic ?? coupe!
      const l = traffic ? fleet[traffic.kind][1] : 1.66
      const width = traffic ? fleet[traffic.kind][2] : .87
      const plane = tyrePlane(car)
      const slope = Math.tan(plane.slope)
      posn.setXYZ(index, car.x, plane.y + .013, car.z)
      scaleYaw.setXYZ(index, .54 * l + .215, .5 * width + .214, car.a)
      grade.setX(index++, slope)
      if (!dark || (traffic ? traffic.parking?.phase === 'park' : !coupe!.active)) continue
      const tx = Math.cos(car.a), tz = -Math.sin(car.a)
      const cs = Math.cos(plane.slope), sn = Math.sin(plane.slope)
      for (let end = 0; end < (wet ? 2 : 1); end++) {
        const sign = end ? -1 : 1
        const light = !traffic ? sport[end] : traffic.response ? emergency[traffic.kind][end] : lenses[traffic.kind]
        const x = light.x * sign * cs - light.y * sn
        const y = light.x * sign * sn + light.y * cs
        lamp.setXYZ(count, car.x + tx * x, plane.y + y, car.z + tz * x)
        lens.setXY(count, tx * sign, tz * sign)
        surface.setXYZW(count++, y - slope * x - .013, slope * tx, slope * tz, sign * light.z)
      }
    }
    for (const p of w.people) {
      if (p.hidden) continue
      const crossing = p.route?.[0]
      const y = crossing?.started && crossing.cross !== undefined ? .129 : p.y + .012
      posn.setXYZ(index, p.x + p.ox, y, p.z + p.oz)
      const scale = stature(p.age)
      scaleYaw.setXYZ(index, .35 * scale, .31 * scale, 0)
      grade.setX(index++, 0)
    }
    blobs.geometry.instanceCount = index
    posn.needsUpdate = scaleYaw.needsUpdate = grade.needsUpdate = true
    for (const obj of lamps) obj.visible = dark
    head.visible = dark
    head.geometry.instanceCount = count
    if (dark) lamp.needsUpdate = lens.needsUpdate = surface.needsUpdate = true
    u.cabin.value = w.driver || (coupe?.active && coupe.cockpit) ? 1.55 : 0
    downpour.visible = w.weather === 2 || w.weather === 3
    rain.setDrawRange(0, w.weather === 2 ? 4800 : 16400)
  }
  return Object.assign(update,{streets})
}
