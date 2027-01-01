import { bedGap, seaLevel } from './bathymetry.ts'
import { HedgeBatch } from './hedgeBatch.ts'
import type { ShopWalls } from './shopWalls.ts'
import { rigidBounds } from './tileBounds.ts'
import { PartBounds, type PartVolume } from './partBounds.ts'
import { ShopOpening } from './shopOpening.ts'
import { atlas } from './signAtlas.ts'
import { MapBatch } from './mapBatch.ts'
import { boulder, specimens } from './outcrop.ts'
import * as T from 'three'
import { shops, hotelNames, towerNames } from './shops.ts'
import { pi } from './math.ts'
// One unit is approximately two metres. All solid parts share one material.
export type FX = number | number[]
export const gold = 0xffc56d,
  cream = 0xfff6dd,
  ink = 0x354759,
  iron = 0x718695,
  glass = 0x498398,
  paper = 0xf8f7ec
export const shapes: Record<string, T.BufferGeometry> = {
  b: new T.BoxGeometry(),
  pole: new T.CylinderGeometry(0.5, 0.5, 1, 10),
  rim: new T.TorusGeometry(0.5, 0.012, 4, 22),
  bud: new T.IcosahedronGeometry(0.55, 0),
  post: new T.CylinderGeometry(0.517, 0.517, 1, 7),
  lowring: new T.TorusGeometry(0.5, 0.012, 6, 42),
  c: new T.CylinderGeometry(0.5, 0.5, 1, 18),
  disc: new T.CylinderGeometry(0.5, 0.5, 1, 42),
  cone: new T.CylinderGeometry(0.02, 0.5, 1, 18),
  orb: new T.SphereGeometry(0.5, 16, 11),
  leaf: new T.IcosahedronGeometry(0.5, 1),
  soft: new T.IcosahedronGeometry(0.5, 1),
  boulder: boulder(16),
  cobble: boulder(8),
  outcrop: boulder(6),
  tuft: new T.IcosahedronGeometry(0.5, 2),
  ring: new T.TorusGeometry(0.5, 0.012, 9, 84),
  plane: new T.PlaneGeometry(1, 1),
  wedge: new T.CylinderGeometry(0, 0.706, 1, 4).rotateY(pi / 4),
}
// Retain the original irregular tufts for crops. Coastal rock has a
// separate profile and material so water marks cannot appear in a field.
const rocks = shapes.tuft.getAttribute('position'),
  faces = shapes.tuft.getAttribute('normal')
for (let i = 0; i < rocks.count; i++) {
  const x = rocks.getX(i),
    y = rocks.getY(i),
    z = rocks.getZ(i)
  const v = 1 + 0.088 * Math.sin(x * 6.2 + y * 11.2 + z * 3.3) + 0.063 * Math.cos(z * 11 + x * 7 - y * 3)
  rocks.setXYZ(
    i,
    x * v + 0.147 * y,
    y * v * (1.18 - 0.85 * y * y) + 0.028 * Math.cos(x * 7.1 + z * 6),
    z * v - 0.093 * x,
  )
  faces.setXYZ(
    i,
    x * 1.92 + 0.16 * Math.sin(y * 9 + z * 6),
    y * 2.44 + 0.13 * Math.sin(x * 14),
    z * 2 + 0.17 * Math.sin(y * 7 + x * 7),
  )
}
function bevel(curveSegments = 5) {
  const s = new T.Shape()
  const r = 0.105
  s.moveTo(-0.5 + r, -0.5)
  s.lineTo(0.5 - r, -0.5)
  s.quadraticCurveTo(0.5, -0.5, 0.5, -0.5 + r)
  s.lineTo(0.5, 0.5 - r)
  s.quadraticCurveTo(0.5, 0.5, 0.5 - r, 0.5)
  s.lineTo(-0.5 + r, 0.5)
  s.quadraticCurveTo(-0.5, 0.5, -0.5, 0.5 - r)
  s.lineTo(-0.5, -0.5 + r)
  s.quadraticCurveTo(-0.5, -0.5, -0.5 + r, -0.5)
  return new T.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false, curveSegments })
    .translate(0, 0, -0.5)
    .rotateX(-pi / 2)
}
shapes.round = bevel()
shapes.chamfer = bevel(1)
function cut(g: T.BufferGeometry) {
  const p = g.getAttribute('position'),
    u = g.getAttribute('uv')
  for (let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) + 0.5, p.getY(i) + 0.5)
  return g
}
shapes.disc = cut(shapes.disc)
let id = 0
export const distantCanopies = new Map<string, string>([
  ['round', 'chamfer'],
  ['orb', 'soft'],
  ['disc', 'c'],
  ['ring', 'lowring'],
  ['c', 'pole'],
  ['tuft', 'soft'],
  ['boulder', 'cobble'],
])
export const horizonCanopies = new Map<string, string>([['round', 'b']])
export const mapCanopies = new Map<string, string>([
  ['boulder', 'outcrop'],
  ['orb', 'bud'],
  ['tuft', 'bud'],
  ['ring', 'rim'],
  ['c', 'post'],
])
const mapDistance = 480
// Cast hardware has sub-centimetre openings. Keep the full mesh near
// the observer and a second, closed solid with the same holes farther out.
export const closeCastings = new Set<string>()
// Keep roof courses in local groups so a nearby villa cannot force a
// full tile profile on an entire district in the other side of the view.
export const tiledRoofs = new Set<string>()
export const marketParts = new Set<string>()
export const woodyDetail = new Set<string>()
export const groundCover = new Set<string>()
export const fineFoliage = new Set<string>()
export const streetGroups = new Set<string>()
export const forestGroups = new Set<string>()
for(let i=1;i<specimens.length;i++){
  const name=specimens[i]
  shapes[name]=boulder(40,i)
  shapes[name+'Mid']=boulder(8,i)
  shapes[name+'Low']=boulder(6,i)
  distantCanopies.set(name,name+'Mid')
  mapCanopies.set(name,name+'Low')
  forestGroups.add(name)
}
type InstanceEffect = (parent: T.ShaderMaterial) => T.ShaderMaterial
const effects = new Map<string, InstanceEffect>()
// Layer 4 belongs to contact shadows. Only submerged opaque instances
// participate in the refraction pass on layer 5.
export const bedLayer=5
export const submergedShapes=new Set<string>()
export function custom(g: T.BufferGeometry, effect?: InstanceEffect) {
  const k = 'shape' + id++
  shapes[k] = g
  if (effect) effects.set(k, effect)
  return k
}
// Opt in only rigid shapes with no shader displacement. Static kits keep
// their existing tile/LOD bounds; registration doesn't create a new draw.
const partBounds = new Map<string, PartBounds>()
export function rigidShape(geometry: T.BufferGeometry, volume: PartVolume) {
  const kind = custom(geometry)
  partBounds.set(kind, new PartBounds(geometry, volume))
  return kind
}
export function land(pts: number[][]) {
  const s = new T.Shape(pts.map(([x, z]) => new T.Vector2(x, -z)))
  return custom(
    new T.ExtrudeGeometry(s, { bevelEnabled: false, depth: 1 }).translate(0, 0, -0.5).rotateX(-pi / 2),
  )
}
type Bucket = {
  part?: PartBounds
  bounds?: T.Box3
  windBounds?: T.Box3
  shops?: Set<ShopOpening> | null
  kind: string
  mat: number[]
  col: number[]
  fx: number[]
  controls?: Map<number, number>
  levels?: number[]
  full?: T.BufferGeometry
  reduced?: T.BufferGeometry
  skyline?: T.BufferGeometry
  overview?: T.BufferGeometry
  mesh?: T.InstancedMesh
  cap: number
  near: boolean
}
// One stable counting sort per static tile. Far views draw a prefix of the
// same instance buffers. No buffer rewrite or per-instance JS in the render loop.
function bands(b: Bucket, n: number) {
  const counts = [0, 0, 0, 0],
    groups = new Uint8Array(n)
  const m = b.mat
  for (let i = 0; i < n; i++) {
    const o = i * 16
    const size = Math.max(
      m[o] ** 2 + m[o + 1] ** 2 + m[o + 2] ** 2,
      m[o + 4] ** 2 + m[o + 5] ** 2 + m[o + 6] ** 2,
      m[o + 8] ** 2 + m[o + 9] ** 2 + m[o + 10] ** 2,
    )
    const j = size > 1.21 ? 0 : size > 0.25 ? 1 : size > 0.0529 ? 2 : 3
    groups[i] = j
    counts[j]++
  }
  b.levels = [counts[0], counts[0] + counts[1], n - counts[3], n]
  if (counts.includes(n)) return
  const controls = b.controls && new Map<number, number>()
  const off = [0, ...b.levels]
  const mat = new Array<number>(n * 16),
    col = new Array<number>(n * 3),
    fx = new Array<number>(n * 4)
  for (let i = 0; i < n; i++) {
    const j = off[groups[i]]++
    if (controls) {
      const key = b.controls?.get(i)
      if (key !== undefined) controls.set(j, key)
    }
    for (let k = 0; k < 16; k++) mat[16 * j + k] = m[16 * i + k]
    for (let k = 0; k < 3; k++) col[3 * j + k] = b.col[3 * i + k]
    for (let k = 0; k < 4; k++) fx[4 * j + k] = b.fx[4 * i + k]
  }
  b.controls = controls
  b.mat = mat
  b.col = col
  b.fx = fx
}
const temp = new T.Matrix4(),
  q = new T.Quaternion(),
  e = new T.Euler(),
  s = new T.Vector3(),
  p = new T.Vector3(),
  v = new T.Vector3(),
  up = new T.Vector3(0, 1, 0)
export class Kit {
  buckets = new Map<string, Bucket>()
  // Wind moves static foliage and live crop instances in the local sun projection.
  readonly swaying: Bucket[] = []
  // Only swaying plants get the special wind shader in the shadow atlas.
  readonly viewBatches: Bucket[] = []
  // The oblique bed camera shears X/Z, but its near plane is always
  // horizontal. Only revisit tiles that can reach that plane.
  readonly bedBuckets: Bucket[] = []
  private hedges?: HedgeBatch
  // Optional control indices travel with their instances through the LOD sort.
  // Only occupied buildings need a mapping, never the moving actors.
  control?: (fx: number[], x: number, y: number) => number | undefined
  root = new T.Group()
  readonly walls: ShopWalls[] = []
  private previousWall?: ShopWalls
  private openings:ShopOpening[]=[]
  private shop?:ShopOpening
  enterShop(width:number,depth:number,height:number){
    if(this.chunk && !this.dynamic){
      this.shop=new ShopOpening(this.base,width/2,depth,height)
      this.openings.push(this.shop)
    }
  }
  leaveShop(){this.shop=undefined}
  private observer?: T.Vector3
  private lastEye = new T.Vector3(Infinity, Infinity, Infinity)
  private lastDetail = -1
  private safeStep2 = 0
  private batch?: MapBatch
  private mapAltitude = Infinity
  private readonly views = new Map<number, T.Matrix4>()
  private readonly projection = new T.Matrix4()
  private readonly frustum = new T.Frustum()
  originX = 0
  base = new T.Matrix4()
  near = false
  constructor(
    public material: T.ShaderMaterial,
    public dynamic = false,
    public chunk = false,
  ) {}
  at(x = 0, y = 0, z = 0, a = 0) {
    this.base.makeRotationY(a).setPosition(x + this.originX, y, z)
    return this
  }
  grade(angle: number) {
    if (angle) this.base.multiply(temp.makeRotationZ(angle))
    return this
  }
  // Detail local to one moving vehicle. Read the translated origin
  // so a gangway or a passing gondola cannot refine the entire line.
  nearOrigin(range: number) {
    const e=this.observer, m=this.base.elements
    return !e || (e.x-m[12])**2+(e.y-m[13])**2+(e.z-m[14])**2<range*range
  }
  reset(eye?: T.Vector3) {
    this.hedges?.dispose()
    this.hedges=undefined
    this.batch?.dispose()
    this.batch = undefined
    this.observer = this.dynamic ? eye : undefined
    this.walls.length = 0
    this.previousWall = undefined
    this.openings.length=0
    this.leaveShop()
    for (const b of this.buckets.values()) {
      b.controls = undefined
      b.shops=undefined
      b.mat.length = b.col.length = b.fx.length = 0
    }
    this.at()
  }
  add(
    k: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: number,
    f: FX = 0,
    a = 0,
    rx = 0,
    rz = 0,
  ) {
    if(k==='boulder' && f===60){
      const code=Math.imul(Math.floor(x*781),37139)^Math.imul(Math.floor(z*943),58513)
      k=specimens[(code>>>7)&3]
    }
    if (a === 0 && rx === 0 && rz === 0) {
      // The local transform has a diagonal basis. Apply the actor's existing
      // rotation once without constructing a quaternion for every small part.
      const v = this.base.elements
      temp
        .copy(this.base)
        .scale(s.set(w, h, d))
        .setPosition(
          v[0] * x + v[4] * y + v[8] * z + v[12],
          v[1] * x + v[5] * y + v[9] * z + v[13],
          v[2] * x + v[6] * y + v[10] * z + v[14],
        )
      this.instance(k, c, f, x, y)
    } else {
      q.setFromEuler(e.set(rx, a, rz, 'YXZ'))
      this.part(k, x, y, z, w, h, d, c, f)
    }
  }
  part(k: string, x: number, y: number, z: number, w: number, h: number, d: number, c: number, f: FX) {
    temp.compose(p.set(x, y, z), q, s.set(w, h, d)).premultiply(this.base)
    this.instance(k, c, f, x, y)
  }
  private instance(k: string, c: number, f: FX, x: number, y: number) {
    const m = temp.elements
    // Moving pieces are resubmitted every frame, without static tiles.
    // Select their mesh in world space, retaining the exact transform and FX.
    const eye = this.observer
    if (eye && k !== 'b' && distantCanopies.has(k)) {
      const d2 = (m[12] - eye.x) ** 2 + (m[13] - eye.y) ** 2 + (m[14] - eye.z) ** 2
      if (d2 > 74 ** 2) {
        const far = d2 > 178 ** 2
        k = (far ? mapCanopies.get(k) ?? horizonCanopies.get(k) : undefined) ?? distantCanopies.get(k)!
      }
    }
    let key = (this.near ? '!' : '') + k
    if (
      this.chunk &&
      (this.near || streetGroups.has(k) || forestGroups.has(k) || ['b', 'leaf', 'c', 'tuft', 'boulder', 'round', 'orb', 'disc'].includes(k))
    ) {
      const tile = streetGroups.has(k) ? 96 : closeCastings.has(k) ? 18 : marketParts.has(k) ? 24 : tiledRoofs.has(k) ? 32 : woodyDetail.has(k) ? (forestGroups.has(k) ? 72 : 20) : groundCover.has(k) ? 16 : fineFoliage.has(k) ? 44 : 96
      key += ':' + Math.floor(m[12] / tile) + ',' + Math.floor(m[14] / tile)
    }
    let b = this.buckets.get(key)
    if (!b) {
      b = { kind: k, mat: [], col: [], fx: [], cap: 0, near: this.near }
      this.buckets.set(key, b)
    }
    if(marketParts.has(k) && b.shops!==null){
      if(!this.shop)b.shops=null
      else (b.shops??=new Set()).add(this.shop)
    }
    if (this.control && Array.isArray(f)) {
      const slot = this.control(f, x, y)
      if (slot !== undefined) (b.controls ??= new Map()).set(b.mat.length / 16, slot)
    }
    b.mat.push(
      m[0],
      m[1],
      m[2],
      m[3],
      m[4],
      m[5],
      m[6],
      m[7],
      m[8],
      m[9],
      m[10],
      m[11],
      m[12],
      m[13],
      m[14],
      m[15],
    )
    b.col.push((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255)
    if (typeof f === 'number') b.fx.push(f, 0, 0, 0)
    else b.fx.push(f[0], f[1] || 0, f[2] || 0, f[3] || 0)
  }
  box(x: number, y: number, z: number, w: number, h: number, d: number, c: number, f: FX = 0, a = 0) {
    this.add('b', x, y, z, w, h, d, c, f, a)
  }
  cyl(x: number, y: number, z: number, d: number, h: number, c: number, f: FX = 0) {
    this.add('c', x, y, z, d, h, d, c, f)
  }
  ball(x: number, y: number, z: number, w: number, h: number, d: number, c: number, f: FX = 0) {
    this.add('orb', x, y, z, w, h, d, c, f)
  }
  rod(
    x: number,
    y: number,
    z: number,
    X: number,
    Y: number,
    Z: number,
    d: number,
    c: number,
    f: FX = 0,
    k = 'c',
  ) {
    const l = v.set(X - x, Y - y, Z - z).length()
    if (l < 0.0001) return
    q.setFromUnitVectors(up, v.normalize())
    this.part(k, (x + X) / 2, (y + Y) / 2, (z + Z) / 2, d, l, d, c, f)
  }
  flush() {
    this.hedges?.dispose()
    this.hedges=undefined
    this.batch?.dispose()
    this.batch = undefined
    this.lastDetail = -1
    this.mapAltitude = this.dynamic ? Infinity : mapDistance
    this.views.clear()
    this.swaying.length=0
    this.viewBatches.length=0
    this.bedBuckets.length=0
    for (const b of this.buckets.values()) {
      const count = b.mat.length / 16
      if (!count) {
        if (b.mesh) {
          b.mesh.count = 0
          b.mesh.visible = false
        }
        continue
      }
      b.levels = undefined
      if (
        !this.dynamic &&
        this.chunk &&
        count > 24 &&
        (specimens.includes(b.kind)||['b', 'round', 'c', 'orb', 'tuft', 'leaf', 'disc'].includes(b.kind))
      )
        bands(b, count)
      if (b.cap < count) {
        if (b.mesh) {
          b.full?.dispose()
          b.reduced?.dispose()
          b.skyline?.dispose()
          b.overview?.dispose()
          b.mesh.dispose()
          this.root.remove(b.mesh)
        }
        b.cap = this.dynamic ? Math.ceil(count * 1.15) + 12 : count
        // Large plants share immutable position, normal and UV buffers between tiles.
        // Only the instance attributes need to be unique per draw.
        const base = shapes[b.kind]
        const copy = (src: T.BufferGeometry) => {
          if (!this.chunk || this.dynamic || src.getAttribute('position').count < 600) return src.clone()
          const geo = new T.BufferGeometry()
          for (const [key, a] of Object.entries(src.attributes)) geo.setAttribute(key, a)
          if (src.index) geo.setIndex(src.index)
          if (fineFoliage.has(b.kind) && src.boundingSphere) geo.boundingSphere=src.boundingSphere.clone()
          return geo
        }
        const g = copy(base)
        g.setAttribute('tint', new T.InstancedBufferAttribute(new Float32Array(b.cap * 3), 3))
        g.setAttribute('fx', new T.InstancedBufferAttribute(new Float32Array(b.cap * 4), 4))
        b.full = g
        if (!this.dynamic) {
          const variant = (name?: string) => {
            if (!name) return
            const geo = copy(shapes[name])
            geo.name = name
            for (const key of ['tint', 'fx']) geo.setAttribute(key, g.getAttribute(key))
            return geo
          }
          b.reduced = variant(distantCanopies.get(b.kind))
          b.skyline = variant(horizonCanopies.get(b.kind))
          b.overview = variant(mapCanopies.get(b.kind))
        }
        // Measurement-only kits have no material or GPU resources.
        // Keep their complete instance list without creating a glass pass.
        const effect = this.material && effects.get(b.kind)
        b.mesh = new T.InstancedMesh(g, effect ? effect(this.material) : this.material, b.cap)
        if (this.dynamic) {
          b.part = partBounds.get(b.kind)
          b.mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
          if(submergedShapes.has(b.kind))b.mesh.layers.enable(bedLayer)
        }
        b.mesh.frustumCulled = !this.dynamic
        b.mesh.matrixAutoUpdate = false
        b.mesh.matrixWorldAutoUpdate = false
        this.root.add(b.mesh)
      }
      const m = b.mesh!
      m.visible = true
      m.geometry = b.full!
      m.count = count
      m.instanceMatrix.array.set(b.mat)
      m.instanceMatrix.needsUpdate = true
      for (const [name, array] of [
        ['tint', b.col],
        ['fx', b.fx],
      ] as const) {
        const a = m.geometry.getAttribute(name)
        a.array.set(array)
        a.needsUpdate = true
      }
      if (this.dynamic) {
        if(m.layers.isEnabled(bedLayer))this.bedBuckets.push(b)
        // Field meshes use per-instance growth, jitter and species in both passes.
        if(b.fx[0]===4 && b.fx[1]>=6){
          this.swaying.push(b)
          this.viewBatches.push(b)
        } else if(b.part) this.viewBatches.push(b)
      } else {
        if(b.fx[0]===4 && (forestGroups.has(b.kind)||fineFoliage.has(b.kind)))
          this.swaying.push(b)
        m.computeBoundingSphere()
        b.bounds = this.chunk && !effects.has(b.kind)
          ? rigidBounds(m, b.fx, [b.full, b.reduced, b.skyline, b.overview], b.bounds)
          : undefined
        b.windBounds = this.chunk && !effects.has(b.kind) && !b.bounds
          ? rigidBounds(m, b.fx, [b.full, b.reduced, b.skyline, b.overview], b.windBounds, true)
          : undefined
        m.layers.disable(bedLayer)
        const sphere=m.boundingSphere!
        const top=seaLevel+bedGap+.001
        // A wide grove may have a sphere several storeys below the water
        // while even its lowest moving leaf stays above the bed camera.
        const envelope=b.bounds ?? b.windBounds
        if(!effects.has(b.kind) && sphere.center.y-sphere.radius<=top && (!envelope || envelope.min.y<=top))
          this.bedBuckets.push(b)
        if (b.near || b.levels || b.reduced || b.overview) {
          const s = m.boundingSphere!
          this.mapAltitude = Math.max(this.mapAltitude, s.center.y + s.radius + mapDistance)
        }
      }
    }
  }
  // Static instances have world-space bounding spheres. Cache the exact
  // frustum result per camera. The near/far detail policy still runs separately.
  clip(camera: T.Camera, layer: number, wall?: ShopWalls) {
    if (this.dynamic) return
    const pv = this.projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse)
    const last = this.views.get(layer)
    if (last?.equals(pv) && (layer !== 1 || this.previousWall === wall)) {
      this.hedges?.project(layer,false)
      return
    }
    if (layer === 1) this.previousWall = wall
    if (last) last.copy(pv)
    else this.views.set(layer, pv.clone())
    this.frustum.setFromProjectionMatrix(pv)
    // The local and global shadow maps and the mirror use separate layers.
    if(layer===1)for(const room of this.openings)room.visible=room.check(camera,this.frustum)
    for (const b of layer===bedLayer ? this.bedBuckets : this.buckets.values()) {
      const mesh = b.mesh
      if (!mesh?.boundingSphere || !b.mat.length) continue
      mesh.frustumCulled = false
      mesh.layers.disable(0)
      let seen=this.frustum.intersectsSphere(mesh.boundingSphere)
      if (seen && b.bounds) seen = this.frustum.intersectsBox(b.bounds)
      if (seen && layer === 1 && wall) {
        const volume = b.bounds ?? b.windBounds
        if (volume && wall.hides(volume)) seen = false
      }
      if(seen && layer===1 && b.shops){
        seen=false
        for(const shop of b.shops)if(shop.visible){seen=true;break}
      }
      if (seen) mesh.layers.enable(layer)
      else mesh.layers.disable(layer)
    }
    this.hedges?.project(layer,true)
  }
  // Only the renderer opts in, once the main view, mirror and shadow
  // agree on the last detail level. Inspection tools still see each tile.
  batchOverview() {
    if(!this.chunk)return
    if(!this.hedges && this.swaying.length){
      // Only complete static tiles can share a draw. Keep variable counts,
      // independent materials and controlled attributes on their original mesh.
      const fixed=this.swaying.filter(b=>!b.levels && !b.controls && !effects.has(b.kind) &&
        (!b.near || b.fx[1]===4))
      this.hedges=new HedgeBatch(this.root,fixed)
      this.views.clear()
    }
    if (this.lastDetail !== -2) return
    this.batch ??= new MapBatch(this.root, this.buckets.values())
    this.batch.show(true)
  }
  detail(eye: T.Vector3, dist: number) {
    // Above every detail boundary the mirror and main view select the
    // same geometry and instance counts. Frustum clipping remains per pass.
    const overview = eye.y > this.mapAltitude && dist <= 150
    const key = overview ? -2 : dist
    // A small dolly can still cross a level on one of the densely spaced
    // retail tiles. Cache only up to the nearest sphere boundary. Distance
    // to a fixed sphere changes by at most the camera displacement.
    if (this.lastDetail === key && (overview || eye.equals(this.lastEye) ||
      eye.distanceToSquared(this.lastEye) < this.safeStep2)) return
    this.hedges?.invalidate()
    let margin = .7
    this.batch?.show(false)
    this.lastDetail = key
    this.lastEye.copy(eye)
    for (const b of this.buckets.values()) {
      const m = b.mesh,
        s = m?.boundingSphere
      if (!m || !s || !b.mat.length) continue
      const d = Math.sqrt(eye.distanceToSquared(s.center)) - s.radius
      if (b.near) {
        const reach = fineFoliage.has(b.kind) ? 0.42 : 0.61
        if (dist > 0) margin = Math.min(margin, Math.abs(d - dist * reach))
        m.visible = dist > 0 && d < dist * reach
        if (!m.visible) continue
      }
      if (b.levels) {
        margin = Math.min(margin, Math.abs(d - mapDistance), Math.abs(d - 225), Math.abs(d - 109))
        m.count = b.levels[d > mapDistance ? 0 : d > 225 ? 1 : d > 109 ? 2 : 3]
        if (!m.count) {
          m.visible = false
          continue
        }
        m.visible = true
      }
      const boundary = closeCastings.has(b.kind) ? 9 : marketParts.has(b.kind) ? 15
        : tiledRoofs.has(b.kind) ? 25 : woodyDetail.has(b.kind) ? 14 : groundCover.has(b.kind) ? 9 : Math.max(49, dist * .49)
      if (b.overview) margin = Math.min(margin, Math.abs(d - mapDistance))
      if (b.skyline && dist) margin = Math.min(margin, Math.abs(d - 178))
      if (b.reduced) margin = Math.min(margin, Math.abs(d - boundary))
      if (b.overview && d > mapDistance) m.geometry = b.overview
      else if (b.skyline && (d > 178 || !dist)) m.geometry = b.skyline
      else if (b.reduced && d > boundary) m.geometry = b.reduced
      else m.geometry = b.full!
    }
    this.safeStep2 = margin * margin
  }
}
export const labels = [
  '晴屿百货',
  'BAY COFFEE',
  '海 风 书 店',
  'CARRICK UTOPIA',
  '湾岸食堂',
  'SUN MART',
  '青 旅 店',
  '花 与 茶',
  '晴屿中央站',
  '展 望 台',
  '青屿设计',
  'O C E A N',
  '灯塔码头',
  '珊瑚湾站',
  '湾区空港',
  '骑行驿站',
  '↑  鹭洲    ↗  中环',
  '↑  中环    ↗  西港',
  '↑  西港    ↗  松涛',
  '↑  松涛    ↗  鹭洲',
  '山岚图书馆',
  '社 区 诊 所',
  '海风咖啡',
  '今日特调',
  ...shops.slice(1).map((s) => s.name),
  'A1 空港快线',
  'A1',
  'A2',
  'A3',
  'A4',
  'A5',
  'A6',
  '湾区空港站',
  '冰果小屋',
  '浪花商店',
  '椰子汽水',
  '南湾乐园',
  '出发大厅',
  'A',
  'B',
  'C',
  '白石溪站',
  '晴川里站',
  '北湾河口站',
  '鹭洲站',
  '中环站',
  '杉谷大学',
  '枫桥老街',
  '晴川科技园',
  '白石湖',
  '风铃帆船会',
  '西港物流',
  'UTOPIA',
  '枫糖饼铺',
  '春和茶楼',
  '山谷陶坊',
  '杉谷山货',
  '北河线',
  '直梯 ↑',
  '↓ 地面',
  '↓ 站厅',
  '↑ 站台',
  '↑ 进站   出站 ↓',
  '↓ 出站',
  '地面出口 →',
  '← 地面出口',
  '滨河步道 →',
  '中环商务区 →',
  '追浪飞车',
  '海湾之眼',
  '远航海盗船',
  '云端飞椅',
  '智能制造',
  '云端休憩',
  '清洁能源',
  '生态温室',
  '珊瑚礁浮潜',
  '白浪冲浪社',
  '摩托艇码头',
  '循环净水',
  '再生分选',
  '备件仓库',
  '鲜送 117',
  '温室冷链',
  '青岚南接线',
  '北桥快速路',
  '中环天桥',
  '青岚天桥',
  '林荫天桥',
  '北桥西天桥',
  '北桥东天桥',
  '潮汐新城',
  '白石溪',
  '潮汐天桥',
  '潮汐快速路',
  '潮汐高架',
  '海岸环线',
  '北郊快线',
  '港湾观光线',
  ...towerNames,
  ...hotelNames,
  '综合医院', '社区学校', '消防救援站', '街区警局',
]
export function signs() {
  return atlas(labels)
}
export function sign(
  k: Kit,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  c: number,
  i: number,
  a = 0,
) {
  k.add('plane', x, y, z, w, h, 1, c, [5, i, labels.length], a)
}
