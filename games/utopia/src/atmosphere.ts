import { fleetCount, citizens, carLength } from './fleet.ts'
import { stature } from './childhood.ts'
import * as T from 'three'
import { Display } from './renderer.ts'
import { Kit } from './kit.ts'
import { rand } from './math.ts'
import type { Simulation } from './simulation.ts'
// Reuse the exact positions of the lamp meshes for soft spill lights.
export function atmosphere(d: Display, source: Kit) {
  const pts: number[] = []
  for (const bucket of source.buckets.values()) {
    if (bucket.kind !== 'b') continue
    for (let j = 0; j < bucket.fx.length / 4; j++)
      if (bucket.fx[j * 4] === 9) {
        const m = bucket.mat.slice(j * 16, j * 16 + 16)
        if (m[13] < 2.4 || m[13] > 6.1 || Math.abs(m[5] - 0.15) > 0.01) continue
        pts.push(m[12], m[13], m[14])
      }
  }
  const n = pts.length / 3,
    u = { ...d.u }
  const g = new T.InstancedBufferGeometry()
  const quad = new T.PlaneGeometry(1, 1)
  g.index = quad.index
  g.setAttribute('position', quad.attributes.position)
  g.setAttribute('lamp', new T.InstancedBufferAttribute(new Float32Array(pts), 3))
  g.instanceCount = n
  function pool(billboard: boolean, cars = false) {
    const geo = cars ? g.clone() : g
    if (cars) {
      geo.setAttribute('lamp', new T.InstancedBufferAttribute(new Float32Array(3 * 240), 3))
      geo.instanceCount = 0
    }
    const mat = new T.ShaderMaterial({
      uniforms: u,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `attribute vec3 lamp; varying vec2 q;
   void main(){
    q=position.xy*2.;
    ${billboard ? 'vec4 p=viewMatrix*vec4(lamp,1.);p.xy+=q*1.84;gl_Position=projectionMatrix*p;' : 'vec3 p=lamp;p.y-=' + (cars ? '0.' : '2.80') + ';p.xz+=q*' + (cars ? '1.94' : '4.76') + ';gl_Position=projectionMatrix*viewMatrix*vec4(p,1.);'}
   }`,
      fragmentShader: `uniform float day, wet;varying vec2 q;
   void main(){float r=length(q);float f=max(0.,1.-r);
    float power=${billboard ? 'pow(f,4.)*.6+pow(f,20.)*.84' : 'pow(f,2.)*(.33+wet*.22)'};
    gl_FragColor=vec4(vec3(1.,.65,.24),power*(1.-day));
   }`,
    })
    const obj = new T.Mesh(geo, mat)
    obj.frustumCulled = false
    d.weather.add(obj)
    return obj
  }
  const lamps = [pool(false), pool(true)],
    head = pool(false, true)
  function shadows(count: number) {
    const geo = g.clone()
    for (const key of ['lamp', 'scaleYaw'])
      geo.setAttribute(key, new T.InstancedBufferAttribute(new Float32Array(3 * count), 3))
    geo.instanceCount = 0
    return geo
  }
  const blobs = new T.Mesh(
    shadows(citizens + fleetCount + 8),
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
      vertexShader: `attribute vec3 lamp,scaleYaw;varying vec2 q;
  void main(){
   q=position.xy*2.;vec2 p=q*scaleYaw.xy; float a=scaleYaw.z;
   vec3 v=lamp;v.xz+=mat2(cos(a),-sin(a),sin(a),cos(a))*p;
   gl_Position=projectionMatrix*viewMatrix*vec4(v,1.);
  }`,
      fragmentShader: `varying vec2 q;
  void main(){float m=max(0.,1.-dot(q,q));gl_FragColor=vec4(.045,.057,.14,.54*m*m);}`,
    }),
  )
  blobs.frustumCulled = false
  d.weather.add(blobs)
  const r = rand(444),
    a = []
  for (let i = 0; i < 8200; i++) {
    const x = r(),
      y = r(),
      z = r()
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
      vertexShader: `attribute vec4 drop;uniform float time,terrace;uniform vec4 roomCut;
    void main(){
     vec3 p=mod(drop.xyz*72.-cameraPosition+vec3(time*2.,-time*20.,0.),72.)-36.;
     if(terrace>1.5){
       vec2 d=(p+cameraPosition).xz-roomCut.xy;
       float c=cos(roomCut.z),s=sin(roomCut.z);
       d=abs(mat2(c,s,-s,c)*d);
       if(max(d.x,d.y)<roomCut.w){gl_Position=vec4(3.,3.,3.,1.);return;}
     }
     gl_Position=projectionMatrix*viewMatrix*vec4(p+cameraPosition+vec3(-.11,.75,0.)*drop.w,1.);
    }`,
      fragmentShader: `uniform float rain;void main(){gl_FragColor=vec4(.79,.91,1.,.18*rain);}`,
    }),
  )
  downpour.frustumCulled = false
  d.weather.add(downpour)
  return (w: Simulation) => {
    let index = 0
    // A growing family may add several actors at a time. Replace the
    // geometry on expansion to renew Three's cached instancing limit too.
    const needed = w.cars.length + w.people.length
    const capacity = blobs.geometry.getAttribute('lamp').count
    if (needed > capacity) {
      const old = blobs.geometry
      blobs.geometry = shadows(Math.max(needed, 2 * capacity))
      old.dispose()
    }
    const poolGeo = blobs.geometry
    const posn = poolGeo.getAttribute('lamp'),
      size = poolGeo.getAttribute('scaleYaw')
    for (const a of w.cars) {
      posn.setXYZ(index, a.x, a.y + 0.04, a.z)
      size.setXYZ(index++, carLength(a.kind) * 0.83, 1.12, a.a)
    }
    for (const p of w.people) {
      if (p.hidden) continue
      posn.setXYZ(index, p.x + p.ox, p.y + 0.035, p.z + p.oz)
      const scale = stature(p.age)
      size.setXYZ(index++, 0.44 * scale, 0.43 * scale, 0)
    }
    poolGeo.instanceCount = index
    posn.needsUpdate = true
    size.needsUpdate = true
    const dark = w.minutes > 1010 || w.minutes < 435
    for (const obj of lamps) obj.visible = dark
    head.visible = dark
    if (dark) {
      const lit = w.cars.filter((c) => c.parking?.phase !== 'park')
      head.geometry.instanceCount = lit.length
      const pos = head.geometry.getAttribute('lamp')
      lit.forEach((c, i) =>
        pos.setXYZ(i, c.x + Math.cos(c.a) * 2.66, c.y + 0.115, c.z - Math.sin(c.a) * 2.66),
      )
      pos.needsUpdate = true
    }
    downpour.visible = w.weather === 2 || w.weather === 3
    rain.setDrawRange(0, w.weather === 2 ? 4800 : 16400)
  }
}
