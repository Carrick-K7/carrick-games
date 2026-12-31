import { ferry as catamaran, wakeSeconds } from './hulls.ts'
import { banks } from './valley.ts'
import { districtShore } from './planning.ts'
import { ferry, ferryPort, islandJetty } from './places.ts'
import { worksOutline, beachOutline, mountainFoot, farmOutline } from './places.ts'
import { cycleOutline } from './cycleArt.ts'
import { mod } from './math.ts'
import * as T from 'three'
import { west, east, airIsland, hills, headland } from './map.ts'
import { cos, sin, clamp } from './math.ts'
import { coastNorth,coastSize,coastSpan,coastWest,seaLevel,smoothWater,waterDepth } from './bathymetry.ts'
export const sea = seaLevel
// Coloured shallows and breaking surf share this distance field. Rasterise only
// narrow strips around the quays, airfield and the actual beach ellipses.
export function coastTexture(stage = 0) {
  const N = coastSize, m=N/coastSpan
  // R = distance in decimetres, G and B = beach and rock influence,
  // A = depth in 5 cm city increments. The red channel remains independent.
  const data = new Uint8Array(N*N*4)
  for(let j=0;j<data.length;j+=4)data[j]=255
  const paint = (ax:number,az:number,bx:number,bz:number,r:number,kind:0|1|2|3=0) => {
    const vx = bx - ax,
      vz = bz - az,
      L = vx * vx + vz * vz
    const span=25.5+r
    const x0=Math.max(0,Math.floor((Math.min(ax,bx)-coastWest-span)*m)),
      x1=Math.min(N,Math.ceil((Math.max(ax,bx)-coastWest+span)*m))
    const z0=Math.max(0,Math.floor((Math.min(az,bz)-coastNorth-span)*m)),
      z1=Math.min(N,Math.ceil((Math.max(az,bz)-coastNorth+span)*m))
    for(let j=z0;j<z1;j++){
      const dz=(j+.5)/m+coastNorth-az
      for(let i=x0;i<x1;i++){
        const dx=(i+.5)/m+coastWest-ax
        const t=L?clamp((dx*vx+dz*vz)/L):0
        const ex=dx-vx*t,ez=dz-vz*t
        const dsq=ex*ex+ez*ez
        if(dsq>=span*span)continue
        const id=(j*N+i)*4
        // The type-specific distance cannot be shorter than the minimum.
        const prior=kind?255-data[id+kind]:data[id]
        const limit=prior*.1+r
        if(dsq>limit*limit)continue
        const value=Math.max(0,Math.round((Math.sqrt(dsq)-r)*10))
        if(value<data[id])data[id]=value
        if(kind&&value<prior)data[id+kind]=255-value
      }
    }
  }
  for (const [id, [x, z, w, , d]] of hills.entries()) {
    for (let j = -d; j <= d; j++)
      for (let i = -w; i <= w; i++) {
        const land = headland(id, i / w, j / d) > sea
        if (
          headland(id, (i + 1) / w, j / d) > sea !== land ||
          headland(id, i / w, (j + 1) / d) > sea !== land
        )
          paint(x + i, z + j, x + i + 0.5, z + j + 0.5, 0.45,2)
      }
  }
  const airport = airIsland
  for (const outline of [
    west,
    east,
    airport,
    worksOutline,
    districtShore(stage),
    cycleOutline,
    beachOutline,
    mountainFoot,
    farmOutline,
    ...banks,
  ]) {
    for (let i = 0; i < outline.length; i++) {
      const [x, z] = outline[i],
        [X, Z] = outline[(i + 1) % outline.length]
      const type=outline===beachOutline?1:outline===mountainFoot||outline===farmOutline?2:
        banks.includes(outline)?3:0
      paint(x, z, X, Z, type===1?2.24:outline===airport?0:.85,type)
    }
  }
  paint(-163, -53, -163, -3, 0.3)
  for(let j=0;j<N;j++){
    const z=(j+.5)/m+coastNorth
    for(let i=0;i<N;i++){
      const id=(j*N+i)*4,x=(i+.5)/m+coastWest
      const bank=data[id]*.1
      if(bank>=25.5&&!(Math.abs(x-99)<84&&Math.abs(z-255)<68)){
        data[id+3]=255
        continue
      }
      // Keep a harder edge at nearby masonry, even where a sandy island
      // borders an engineered seawall across a narrow channel.
      for(let k=1;k<=3;k++){
        const amount=data[id+k]/255
        const match=smoothWater(1.-Math.max(0,(1-amount)*25.5-bank)/9)
        data[id+k]=Math.round(255*match*smoothWater(amount*1.44))
      }
      const depth=waterDepth(x,z,bank,data[id+1]/255,data[id+2]/255,data[id+3]/255)
      data[id+3]=Math.round(depth*20)
    }
  }
  const tex = new T.DataTexture(data, N, N, T.RGBAFormat)
  tex.name='marine.distance-sand-rock-depth'
  tex.colorSpace=T.NoColorSpace
  tex.generateMipmaps=true
  tex.minFilter=T.LinearMipmapLinearFilter
  tex.magFilter = T.LinearFilter
  tex.needsUpdate = true
  return tex
}
export function waterGrid() {
  // The central patch moves in whole cells. Vertices remain world-locked
  // during a pan. Increase spacing smoothly outside the short-wave range.
  const half=156, flat=80
  const mesh=new T.PlaneGeometry(2,2,2*half,2*half).rotateX(-Math.PI/2)
  const p=mesh.getAttribute('position')
  const extent=(u:number)=>{
    const j=Math.round(u*half), f=Math.max(0,(Math.abs(j)-flat)/(half-flat))
    return .375*j+Math.sign(j)*(112*f*f+2700*f**6)
  }
  for(let j=0;j<p.count;j++)p.setXYZ(j,extent(p.getX(j)),0,extent(p.getZ(j)))
  return mesh
}
// x, z and signed velocity in world coordinates. Rendering and boat traffic use
// the same simulation clock, including pause, rain, and fast forward.
// Four separate sailings. Away from the piers, inbound and outbound lanes
// cross the horizon. A vessel is never turned around in front of the city.
const shipping = [
  [393, 270],
  [344, 38],
  [554, 17],
  [1, 0],
  [74, 12],
]
const phaseAt = (i: number, t: number) =>
  i === 3 ? t : mod(t + shipping[i][1], shipping[i][0]) / shipping[i][0]
export function portCalls(t: number) {
  const leg = (i: number, out: string, back: string) => {
    const phase = phaseAt(i, t)
    return phase < 0.012 || phase > 0.988 ? '靠港' : phase < 0.5 ? out : back
  }
  return {
    recycle: '回收驳船 · ' + leg(4, '智造岛 → 分选码头', '分选码头 → 智造岛'),
    freight: '货轮 · ' + leg(2, '西港 → 白鹭港', '白鹭港 → 西港'),
    river: '客船 · ' + leg(1, '晴屿湾 → 岚川', '岚川 → 晴屿湾'),
  }
}
export function vessels(t: number) {
  // Channel traffic turns at its home port and travels to open sea. The
  // through service enters off the west edge and leaves beyond the south.
  const westbound = (p: number) => {
    const u = 0.5 - 0.5 * cos(p * 2 * Math.PI)
    return {
      x: -171 - 715 * u ** 3 + 1.96 * sin(p * 2 * Math.PI),
      z: -29 + 167 * sin(Math.min(u * 3.25, 1) * Math.PI * 0.5),
    }
  }
  const channel = (p: number) => ({
    x: 29 + 3.24 * sin(p * 2 * Math.PI),
    z: -71 + 352 * (1 - cos(p * 2 * Math.PI)),
  })
  const merchant = (p: number) => ({ x: -818 + 1130 * p, z: 148 + 620 * p ** 5.7 })
  // Stay clear of the viaduct and both quays even at the turning circles.
  const recycler = (p: number) => {
    const a = p * Math.PI * 2
    const u = 0.5 - 0.5 * cos(a)
    return { x: 468 - 11 * u * u + 2.2 * sin(a), z: -246 + 35 * u }
  }
  return [merchant, channel, westbound, ferry, recycler].map((path, i) => {
    const loop = shipping[i][0],
      p = phaseAt(i, t)
    const a = path(p),
      b = path(p + 0.001 / loop)
    return new T.Vector4(a.x, a.z, 1000 * (b.x - a.x), 1000 * (b.z - a.z))
  })
}
// Each time sample is independently reproducible on seek and pause. Keep
// the raw velocity so a berthed and turning ferry doesn't paint a circle.
export function sailingTrack(t:number){
  const points=wakeSeconds.map(age=>vessels(t-age))
  const path=points[0].map((boat,i)=>{
    const trail=[boat]
    let onRoute=true
    for(let j=1;j<points.length;j++){
      const prev=trail[j-1],pt=points[j][i]
      // Merchant leaves the region and wraps to an offshore spawn.
      if(Math.hypot(pt.x-prev.x,pt.y-prev.y)>32*(wakeSeconds[j]-wakeSeconds[j-1]))onRoute=false
      trail.push(onRoute?pt:new T.Vector4(prev.x,prev.y,0,0))
    }
    return trail
  })
  return path.flat()
}
// Keep the raw navigation samples independent of the hydrodynamic load.
// The scheduled shuttle stops and turns at its berth in place. Its drive
// must ease out before mooring and build up again on departure. Distance
// is evaluated for *each* time sample, preserving foam already in transit.
export function wakeTrack(t:number){
  const path=sailingTrack(t)
  for(let j=0;j<wakeSeconds.length;j++){
    const p=path[3*wakeSeconds.length+j]
    const distance=Math.min(
      Math.hypot(p.x-ferryPort.x,p.y-ferryPort.z),
      Math.hypot(p.x-islandJetty.x,p.y-islandJetty.z))
    const amount=Math.min(1,distance/catamaran.length)
    p.z*=amount
    p.w*=amount
  }
  return path
}

// At altitude, one mirror texel spans more than a passing car moves
// between captures. Bound the motion to one texel at typical street speed.
// Panning, relighting and continuous water displacement are independent.
export function mirrorInterval(eyeY: number, projectionY: number, height: number) {
  const texel = 2 * (eyeY - sea) / (projectionY * height)
  return clamp(texel / 6, .105, .34)
}
export function reflectCamera(c: T.PerspectiveCamera, m: T.PerspectiveCamera) {
  m.copy(c)
  m.position.y = 2 * sea - c.position.y
  const dir = c.getWorldDirection(new T.Vector3())
  dir.y = -dir.y
  m.up.set(0, -1, 0)
  m.lookAt(m.position.clone().add(dir))
  m.updateMatrixWorld()
  return new T.Matrix4().multiplyMatrices(m.projectionMatrix, m.matrixWorldInverse)
}
