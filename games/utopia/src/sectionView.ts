import { roomDaylight, roomUniforms, setRoomLights, petPatch } from './roomLight.ts'
import { cafeMotion, cafeHands } from './cafeArt.ts'
import * as T from 'three'
import type { Lot } from './city.ts'
import { Kit } from './kit.ts'
import { unit, unitCount, dwelling } from './units.ts'
import { room } from './interiors.ts'
import { petScene } from './petView.ts'
import { pedestrian } from './residents.ts'
import { type Person, type Simulation } from './simulation.ts'
import { clamp, sin, cos, mod, pi, smooth } from './math.ts'
import type { Display } from './renderer.ts'
import { furnish, layout, roomsOf } from './sectionRooms.ts'
import { roomVert, roomFrag, roomScreen, roomPost } from './sectionShaders.ts'

const box = (n: number) =>
  new T.WebGLRenderTarget(n, n, { depthTexture: new T.DepthTexture(n, n, T.UnsignedIntType) })
const uniform = <V>(value: V) => ({ value })
const standard = 0.647,
  tilt = 0.62,
  quarter = pi / 2
type Face = { p: Person; x: number; y: number; z: number; head: T.Vector3; feet: T.Vector3 }

// Lives only while a cutaway is open. This uses the city's WebGL context, but
// skips submission of the city, reflections and weather while inside.
export class Section {
  lot: Lot
  floor = 0
  unit = 0
  low = false
  plan = false
  yaw = standard
  turn = 0
  pitch = tilt
  zoom = 1
  scale = 1
  panX = 0
  panY = 0
  focusPet = false
  size: ReturnType<typeof layout>
  builtKey = ''
  hot: Person | null = null
  people: Face[] = []
  nearLight = false
  shadowDirty = true
  cam = new T.OrthographicCamera(-1, 1, 1, -1, 0.05, 96)
  sun = new T.OrthographicCamera(-8, 8, 8, -8, 1, 72)
  scene = new T.Scene()
  shadow = box(2048)
  private key = new T.Vector3()
  target = box(1)
  depthMat = new T.MeshBasicMaterial({ colorWrite: false })
  u = {
    ...roomUniforms(),
    day: uniform(1),
    skyCycle: uniform(new T.Vector2()),
    lamps: uniform(1),
    span: uniform(new T.Vector2()),
    shade: uniform(this.shadow.depthTexture),
    lightPV: uniform(new T.Matrix4()),
    pixelSize: uniform(1 / this.shadow.width),
    signs: uniform<T.Texture | null>(null),
    maple: uniform<T.Texture | null>(null),
    loomSurface: uniform<T.Texture | null>(null),
    limestone: uniform<T.Texture | null>(null),
    mapleSurface: uniform<T.Texture | null>(null),
  }
  output = {
    src: uniform(this.target.texture),
    zbuf: uniform(this.target.depthTexture),
    pixel: uniform(new T.Vector2()),
    perPixel: uniform(1),
    rangeZ: uniform(this.cam.far - this.cam.near),
  }
  mat = new T.ShaderMaterial({ vertexShader: roomVert, fragmentShader: roomFrag, uniforms: this.u })
  post = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms: this.output,
      vertexShader: roomScreen,
      fragmentShader: roomPost,
      depthTest: false,
      depthWrite: false,
    }),
  )
  model = new Kit(this.mat)
  peopleKit = new Kit(this.mat, true)
  ground = new Kit(this.mat)
  constructor(l: Lot, j = 0, f = 0) {
    this.lot = l
    this.unit = mod(j, unitCount(l))
    this.floor = clamp(f, 0, roomsOf(l).length - 1)
    this.size = layout(l, this.unit)
    const depth = this.shadow.depthTexture!
    depth.compareFunction = T.LessEqualCompare
    depth.minFilter = depth.magFilter = T.LinearFilter
    this.ground.box(0, -0.382, 0, 180, 0.059, 180, 0xffffff, 52)
    this.ground.flush()
    this.scene.add(this.ground.root, this.model.root, this.peopleKit.root)
    this.post.frustumCulled = false
  }
  dispose() {
    for (const k of [this.peopleKit, this.model, this.ground])
      for (const b of k.buckets.values()) {
        b.full?.dispose()
        b.reduced?.dispose()
        b.skyline?.dispose()
        b.overview?.dispose()
        b.mesh?.dispose()
      }
    this.depthMat.dispose()
    this.shadow.dispose()
    this.target.dispose()
    this.post.geometry.dispose()
    this.post.material.dispose()
    this.mat.dispose()
    this.people.length = 0
  }
  roll(delta: number) {
    this.focusPet = false
    this.turn += delta
    this.panX = 0
    this.panY = 0
  }
  level(f: number) {
    if (this.focusPet) this.home()
    this.floor = clamp(f, 0, roomsOf(this.lot).length - 1)
    this.hot = null
  }
  select(j: number) {
    if (this.focusPet) this.home()
    this.unit = mod(j, unitCount(this.lot))
    this.hot = null
    this.panX = 0
    this.panY = 0
  }
  home() {
    this.focusPet = false
    this.turn = Math.round(this.turn / 4) * 4
    this.zoom = 1
    this.panX = 0
    this.panY = 0
    this.plan = false
    this.low = false
  }
  magnify(delta: number, x = 0.5, y = 0.5) {
    this.focusPet = false
    const old = this.zoom
    this.zoom = clamp(old * Math.exp(-delta * 0.00165), 0.74, 3.8)
    const change = this.zoom / old
    this.panX = clamp((this.panX - x + 0.5) * change + x - 0.5, -0.7, 0.7)
    this.panY = clamp((this.panY - y + 0.5) * change + y - 0.5, -0.7, 0.7)
  }
  pan(dx: number, dy: number) {
    this.focusPet = false
    this.panX = clamp(this.panX + dx, -0.7, 0.7)
    this.panY = clamp(this.panY + dy, -0.7, 0.7)
  }
  pick(x: number, y: number, width: number, height: number) {
    let who: Person | null = null,
      best = Infinity
    for (const face of this.people) {
      const a = face.head,
        b = face.feet
      const ax = (a.x + 1) * 0.5 * width,
        ay = (1 - a.y) * 0.5 * height,
        by = (1 - b.y) * 0.5 * height
      const bx = (b.x + 1) * 0.5 * width
      const dx = bx - ax, dy = by - ay
      const span = dx * dx + dy * dy
      const u = span ? clamp(((x - ax) * dx + (y - ay) * dy) / span) : 0
      const radius = Math.max(15, Math.sqrt(span) * 0.423)
      const score = Math.hypot(x - ax - u * dx, y - ay - u * dy)
      if (score < radius && score < best) {
        best = score
        who = face.p
      }
    }
    return who
  }
  prepare(w: Simulation, dt: number, width: number, height: number, snap = false) {
    const l = this.lot,
      f = this.floor,
      j = this.unit
    const ease = snap ? 1 : 1 - Math.exp(-14 * dt)
    this.yaw += (standard + this.turn * quarter - this.yaw) * ease
    this.pitch += ((this.plan ? pi * 0.499 : tilt) - this.pitch) * ease
    this.scale += (this.zoom - this.scale) * ease
    const q = mod(Math.round((this.yaw - standard) / quarter), 4)
    const light = room(l) ? w.rooms.light(l, j, w.minutes) : true
    // Update the portrait and place settings when the household changes.
    const family = dwelling(l) && w.people.filter(p => p.home === l && p.id % unitCount(l) === j)
      .map(p => [p.id, p.age < 18, p.age < 12, p.hobby, p.visit?.l === l && p.visit.phase === '在家用餐'].join(':'))
      .join(',')
    const key = [f, j, q, this.plan || this.low, light, family].join('/')
    if (key !== this.builtKey) {
      this.size = furnish(this.model, w, l, j, f, q, this.plan || this.low)
      setRoomLights(this.u, l, j, f)
      const m = this.size,
        r = 0.64 * Math.hypot(m.width, m.depth) + 0.75
      this.u.span.value.set(m.width, m.depth)
      Object.assign(this.sun, { left: -r, right: r, bottom: -r, top: r })
      this.sun.updateProjectionMatrix()
      this.shadowDirty = true
      this.builtKey = key
    }
    const m = this.size,
      c = this.cam
    const day = smooth((sin((w.minutes / 720 - 0.5) * pi) + 0.18) / 0.44)
    this.u.day.value = day * (1 - (w.weather === 3 ? 0.25 : w.weather ? 0.09 : 0))
    const damp = [0, .36, .67, 1, .18][w.weather]
    this.u.skyCycle.value.set(4 * day * (1 - day) * (1 - .82 * damp), damp)
    roomDaylight(this.u, w.minutes, damp)
    const local=this.u.roomSun.value
    if (this.u.roomExtent.value.x>0) {
      // Let the cutaway follow the real azimuth. Near sunset use a higher
      // fill direction, otherwise the nearest wall hides the whole floor.
      const weight=local.w*.86
      this.key.set(local.x*weight,1+(local.y-1)*weight,local.z*weight+.14*(1-weight))
        .normalize().multiplyScalar(31)
      this.key.y+=.5
    } else this.key.set(12,24,16)
    if (this.shadowDirty || this.key.distanceToSquared(this.sun.position)>.0001) {
      this.sun.position.copy(this.key)
      this.sun.lookAt(0,.5,0)
      this.sun.updateMatrixWorld()
      this.u.lightPV.value.multiplyMatrices(this.sun.projectionMatrix,this.sun.matrixWorldInverse)
      this.shadowDirty=true
    }
    this.u.lamps.value = light ? 1 : 0
    this.nearLight = light
    const b = this.pitch,
      ratio = width / height
    // Level the plan relative to the front door, taking the shortest turn.
    const y = this.yaw
    const yaw = y - (mod(y + pi, 2 * pi) - pi) * smooth((b - tilt) / (0.499 * pi - tilt))
    const cs = Math.abs(cos(yaw)),
      sn = Math.abs(sin(yaw))
    const wp = (m.width + 0.47) * cs + (m.depth + 0.47) * sn
    const hp = ((m.width + 0.47) * sn + (m.depth + 0.47) * cs) * sin(b) + (m.height + 0.56) * cos(b)
    const tall = ratio < 0.93
    const screenH = typeof innerHeight === 'number' ? innerHeight : height
    const available = clamp(1 - (screenH < 556 && ratio > 1 ? 118 : tall ? 245 : 200) / screenH, 0.42, 0.87)
    // The journal opens on the play rug. Keep the point of interest anchored
    // across resizes until the player takes control of the cutaway camera.
    if (this.focusPet) this.scale = this.zoom = tall ? 2.32 : 1.68
    const span = Math.max(hp / available, wp / (ratio * (tall ? 0.89 : 0.832))) / this.scale
    const targetY = m.height * 0.45
    if (this.focusPet) {
      const u = unit(l, j),
        x = u.x - m.cx,
        z = u.front - 2.1 - m.cz
      this.panX = -(cos(yaw) * x - sin(yaw) * z) / (span * ratio)
      this.panY = ((0.44 - targetY) * cos(b) - (sin(yaw) * x + cos(yaw) * z) * sin(b)) / span - 0.045
    }
    const cx = -this.panX * span * ratio,
      cy = (this.panY + (tall ? 0.02 : 0.015)) * span
    Object.assign(c, {
      left: cx - (span * ratio) / 2,
      right: cx + (span * ratio) / 2,
      top: cy + span / 2,
      bottom: cy - span / 2,
    })
    c.position.set(sin(yaw) * cos(b) * 36, targetY + sin(b) * 36, cos(yaw) * cos(b) * 36)
    c.lookAt(0, targetY, 0)
    c.updateProjectionMatrix()
    c.updateMatrixWorld()
    this.output.perPixel.value = span / height
    this.output.pixel.value.set(1 / width, 1 / height)
    this.peopleKit.reset()
    const cafe = !f && l === w.breakfast.shop ? w.breakfast.scene(w) : undefined
    if (cafe) {
      cafeMotion(this.peopleKit, cafe)
      this.shadowDirty = true
    }
    const pet = !f && w.pets.at(l, j)
    petPatch(this.u.petPatch.value,pet)
    if (pet) {
      petScene(this.peopleKit, pet, m)
      this.shadowDirty = true
    }
    this.people.length = 0
    // Convert the occupied floor to the cutaway's local coordinates.
    for (const p of w.rooms.blocks.get(l.id) ?? []) {
      const v = p.visit
      if (!v || v.waiting || v.unit !== j || (v.floor ?? 0) !== f) continue
      const x = v.x - m.cx, y = p.y - f * m.height, z = v.z - m.cz
      if (Math.abs(x) > m.width * 0.5 || Math.abs(z) > m.depth * 0.5 + 0.25) continue
      const local = { ...p, x, y, z, a: v.a, ox: 0, oz: 0 }
      pedestrian(this.peopleKit, local, 1, false, w.t, cafeHands(cafe, p.id))
      // Use the rendered body's frame so the hit segment turns and reclines
      // with the resident, including the frames between standing and resting.
      const pose = this.peopleKit.base
      const bend = v.motion?.bend ?? (v.seated ? 1 : 0)
      const feet = new T.Vector3(v.seated ? 0.25 * bend : 0, 0, 0).applyMatrix4(pose)
      if (v.seated) feet.y = p.age < 18 ? Math.max(y, feet.y) : y
      const head = new T.Vector3(0, 0.9, 0).applyMatrix4(pose)
      this.people.push({ p, x, y, z, head: head.project(c), feet: feet.project(c) })
    }
    if (this.hot && !this.people.some((a) => a.p === this.hot)) this.hot = null
    this.peopleKit.flush()
  }
  draw(d: Display) {
    const r = d.r,
      high = d.level === 2
    this.u.signs.value = d.u.signs.value
    this.u.maple.value = d.u.maple.value
    this.u.loomSurface.value = d.u.loomSurface.value
    this.u.limestone.value = d.u.limestone.value
    this.u.mapleSurface.value = d.u.mapleSurface.value
    const width = d.canvas.width,
      height = d.canvas.height
    this.target.samples = high ? 4 : d.level === 1 ? 2 : 0
    if (this.target.width !== width || this.target.height !== height) this.target.setSize(width, height)
    r.info.reset()
    if (this.shadowDirty || this.people.length) {
      // Only the small indoor scene casts shadows. Never feed the floor its own depth map.
      this.scene.overrideMaterial = this.depthMat
      this.ground.root.visible = false
      r.setRenderTarget(this.shadow)
      r.render(this.scene, this.sun)
      this.ground.root.visible = true
      this.scene.overrideMaterial = null
      this.shadowDirty = this.people.length > 0
    }
    r.setRenderTarget(this.target)
    r.render(this.scene, this.cam)
    r.setRenderTarget(null)
    r.render(this.post, d.ortho)
    d.calls = r.info.render.calls
    d.triangles = r.info.render.triangles
  }
}
