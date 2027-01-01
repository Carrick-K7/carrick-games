import { sandTexture } from './backwash.ts'
import { mineralTexture } from './gneiss.ts'
import { groundTexture } from './sward.ts'
import { aggregateTexture } from './bitumen.ts'
import { brickTexture } from './brick.ts'
import { limestoneTexture } from './facadeSurface.ts'
import { nearestShop } from './shopWalls.ts'
import { upholsteryTexture } from './houseSurface.ts'
import { kilnTexture } from './kiln.ts'
import { Waterline } from './crossing.ts'
import { LocalShade } from './localShade.ts'
import { roomDaylight, roomUniforms } from './roomLight.ts'
import { wetProjection } from './wetStreet.ts'
import { mapleSurfaceTexture, mapleTexture } from './maple.ts'
import { flightAt } from './flights.ts'
import { drawFields } from './fieldView.ts'
import * as T from 'three'
import * as shader from './shaders.ts'
import { Kit, signs } from './kit.ts'
import { smooth, sin, cos, TAU, rand } from './math.ts'
import { Refraction } from './refraction.ts'
import { sea, waterGrid, coastTexture, wakeTrack, mirrorInterval, reflectCamera } from './water.ts'
const vec = (c: number) => new T.Vector3((c >> 16) / 255, ((c >> 8) & 255) / 255, (c & 255) / 255)
const uniform = <T>(value: T) => ({ value })
const depth = (w: number, h: number) => new T.DepthTexture(w, h, T.UnsignedIntType)
// Three disposes the framebuffer on resize, but leaves the depth sampler
// pointing at its old extent. A different pass can bind it before the first
// capture (even while that effect is off) and allocate immutable storage
// at the previous size. Give the three optional captures fresh, lazy depth
// textures only when their dimensions change.
function captureDepth(target: T.WebGLRenderTarget) {
  const { width, height, depthTexture } = target
  if (depthTexture && depthTexture.image.width === width && depthTexture.image.height === height)
    return depthTexture
  target.depthTexture = depth(width, height)
  return target.depthTexture
}
function noise() {
  const data = new Uint8Array(256 * 256),
    r = rand(299)
  for (let i = 0; i < data.length; i++) data[i] = r() * 256
  const t = new T.DataTexture(data, 256, 256, T.RedFormat)
  t.wrapS = t.wrapT = T.RepeatWrapping
  t.magFilter = T.LinearFilter
  t.minFilter = T.LinearMipmapLinearFilter
  t.generateMipmaps = true
  t.needsUpdate = true
  return t
}
export class Display {
  private shoreStage = 0
  setShore(stage: number) {
    if (stage === this.shoreStage) return
    const previous = this.u.coast.value
    this.u.coast.value = coastTexture(stage)
    this.shoreStage = stage
    previous.dispose()
  }
  r: T.WebGLRenderer
  reef?: Kit
  scene = new T.Scene()
  cam = new T.PerspectiveCamera(39, 1, 0.16, 2100)
  light = new T.OrthographicCamera(-600, 600, 510, -510, 1, 1540)
  mirror = this.cam.clone()
  shadow = new T.WebGLRenderTarget(1, 1, { depthTexture: depth(1, 1) })
  target = new T.WebGLRenderTarget(1, 1, { depthTexture: depth(1, 1) })
  glow = new T.WebGLRenderTarget(1, 1, { depthBuffer: false })
  reflection = new T.WebGLRenderTarget(1, 1, { depthTexture: depth(1, 1) })
  refraction = new Refraction()
  localShade = new LocalShade()
  waterline = new Waterline()
  u = {
    contactDepth: uniform(this.localShade.atlas.depthTexture),
    contactPV: uniform(this.localShade.projection),
    contactParams: uniform(this.localShade.params),
    subject: uniform(new T.Vector4(0, 0, 0, 0)),
    terrace: uniform(0),
    roomCut: uniform(new T.Vector4()),
    time: uniform(0),
    hour: uniform(12),
    day: uniform(1),
    dusk: uniform(0),
    ...roomUniforms(),
    rain: uniform(0),
    wet: uniform(0),
    sun: uniform(new T.Vector3()),
    vista: uniform(0),
    haze: uniform(vec(0xffeecc)),
    topSky: uniform(vec(0x88dcfb)),
    grain: uniform(noise()),
    signs: uniform(signs()),
    maple: uniform(mapleTexture()),
    mapleSurface: uniform(mapleSurfaceTexture()),
    kilnSurface: uniform(kilnTexture()),
    loomSurface: uniform(upholsteryTexture()),
    brick: uniform(brickTexture()),
    asphalt: uniform(aggregateTexture()),
    sward: uniform(groundTexture()),
    gneiss: uniform(mineralTexture()),
    backwash: uniform(sandTexture()),
    limestone: uniform(limestoneTexture()),
    coast: uniform(coastTexture()),
    traffic: uniform(wakeTrack(0)),
    jets: uniform([new T.Vector4(), new T.Vector4()]),
    capture: uniform(0),
    sandEye: uniform(this.cam.position),
    lightPV: uniform(new T.Matrix4()),
    depthMap: uniform(this.shadow.depthTexture),
    px: uniform(1 / 2048),
    mirrorPV: uniform(new T.Matrix4()),
    mirrorStep: uniform(new T.Vector4(0,0,0,0)),
    reflection: uniform(this.reflection.texture),
    mirrorDepth: uniform(this.reflection.depthTexture),
    mirrorClip: uniform(new T.Vector2(.16,2100)),
    bedColour: uniform(this.refraction.target.texture),
    bedDepth: uniform(this.refraction.target.depthTexture),
    field: uniform(this.refraction.field),
    bedParams: uniform(this.refraction.params),
    refl: uniform(1),
  }
  fx = {
    wetUp: uniform(new T.Vector3()),
    wetLens: uniform(new T.Vector2()),
    priorFrame: this.waterline.source,
    waterline: this.waterline.phase,
    src: uniform(this.target.texture),
    zbuf: uniform(this.target.depthTexture),
    blurred: uniform(this.glow.texture),
    pixel: uniform(new T.Vector2()),
    level: uniform(2),
    street: uniform(0),
    dof: uniform(1),
    day: this.u.day,
    focus: uniform(100),
    nearClip: uniform(0.16),
  }
  mat = new T.ShaderMaterial({ vertexShader: shader.vert, fragmentShader: shader.frag, uniforms: this.u })
  private seaBed = new T.ShaderMaterial({ vertexShader:shader.reefVert, fragmentShader:shader.reefFrag, uniforms:this.u })
  seaShade = new T.ShaderMaterial({ vertexShader:shader.reefVert, fragmentShader:shader.reefDepth, uniforms:this.u, colorWrite:false })
  shadowMat = new T.MeshBasicMaterial({ colorWrite: false })
  private reefSky = new T.ShaderMaterial({
    uniforms: this.u,
    vertexShader: shader.skyVert,
    fragmentShader: shader.reefSkyFrag,
    side: T.BackSide,
    depthWrite: false,
  })
  sky = new T.Mesh(
    new T.SphereGeometry(10, 32, 16),
    new T.ShaderMaterial({
      uniforms: this.u,
      vertexShader: shader.skyVert,
      fragmentShader: shader.skyFrag,
      side: T.BackSide,
      depthWrite: false,
    }),
  )
  water = new T.Mesh(
    waterGrid(),
    new T.ShaderMaterial({
      uniforms: this.u,
      vertexShader: shader.waterVert,
      fragmentShader: shader.waterFrag,
    }),
  )
  quad = new T.Mesh(new T.PlaneGeometry(2, 2), new T.ShaderMaterial())
  ortho = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1)
  post = new T.ShaderMaterial({
    uniforms: this.fx,
    vertexShader: shader.passVert,
    fragmentShader: shader.postFrag,
  })
  blur = new T.ShaderMaterial({
    uniforms: this.fx,
    vertexShader: shader.passVert,
    fragmentShader: shader.blurFrag,
  })
  lastLight = -999
  dirty = true
  count = 0
  calls = 0
  triangles = 0
  staticKits: Kit[] = []
  mobile: Kit[] = []
  lastReflection = -1
  lastMirrorEye = new T.Vector3(1000, 0, 0)
  lastMirrorQ = new T.Quaternion()
  private restoreMoving: boolean[] = []
  showMoving(on: boolean) {
    this.mobile.forEach((k, i) => {
      if (!on) this.restoreMoving[i] = k.root.visible
      k.root.visible = on && this.restoreMoving[i]
    })
  }
  weather = new T.Group()
  level = 2
  constructor(public canvas: HTMLCanvasElement) {
    const r = (this.r = new T.WebGLRenderer({
      canvas,
      antialias: false,
      powerPreference: 'high-performance',
      alpha: false,
      preserveDrawingBuffer: false,
    }))
    r.info.autoReset = false
    this.sky.frustumCulled = false
    this.sky.material.allowOverride = false
    this.reefSky.allowOverride = false
    this.sky.renderOrder = 2
    this.water.position.y = sea
    this.water.renderOrder = 1
    this.scene.add(this.water, this.sky, this.weather)
    // All moving geometry supplies world-space instance matrices. The sea is
    // the only mesh with a fixed nonidentity placement in the city scene.
    this.scene.updateMatrixWorld(true)
    this.scene.matrixWorldAutoUpdate = false
    this.cam.layers.enable(1)
    this.light.layers.enable(3)
    const d = this.shadow.depthTexture!
    d.compareFunction = T.LessEqualCompare
    d.minFilter = d.magFilter = T.LinearFilter
    this.quad.frustumCulled = false
  }
  kit(moving = false, chunk = false) {
    const k = new Kit(this.mat, moving, chunk)
    this.scene.add(k.root)
    if (!moving) this.staticKits.push(k)
    else this.mobile.push(k)
    return k
  }
  testing1080 = false
  resize(level = this.level) {
    this.level = level
    const w = innerWidth,
      h = innerHeight,
      scale =
        Math.min(
          devicePixelRatio,
          level === 2 ? 1.5 : 1,
          Math.sqrt([1200000, 2500000, 4500000][level] / (w * h)),
        ) * [0.84, 1, 1][level]
    this.cam.aspect = this.testing1080 ? 16 / 9 : w / h
    this.cam.updateProjectionMatrix()
    this.r.setSize(
      this.testing1080 ? 1920 : Math.floor(w * scale),
      this.testing1080 ? 1080 : Math.floor(h * scale),
      false,
    )
    const x = this.canvas.width,
      y = this.canvas.height
    this.waterline.reset()
    this.target.samples = level === 2 ? 4 : 0
    this.target.dispose()
    this.target.setSize(x, y)
    this.glow.setSize(Math.ceil(x / 4), Math.ceil(y / 4))
    this.refraction.resize(level,this.r.capabilities.maxTextureSize)
    const res = level === 2 ? .875 : .54
    this.reflection.setSize(Math.ceil(x * res), Math.ceil(y * res))
    this.fx.pixel.value.set(1 / x, 1 / y)
    this.fx.level.value = level
    this.u.refl.value = level > 0 ? 1 : 0
    const tex = [1024, 2048, 4096][level]
    this.shadow.setSize(tex, tex)
    this.localShade.resize(level, this.r.capabilities.maxTextureSize)
    this.u.contactDepth.value = captureDepth(this.localShade.atlas)
    this.u.mirrorDepth.value = captureDepth(this.reflection)
    this.u.bedDepth.value = captureDepth(this.refraction.target)
    this.u.px.value = 1 / tex
    this.dirty = true
    this.lastReflection = -1
  }
  draw(t: number, minutes: number, rain: number, wet: number, focus: number, elapsed=0) {
    const u = this.u,
      r = this.r,
      c = this.cam
    r.info.reset()
    const diving=c.position.y < -1 && !!this.reef?.root.visible
    this.waterline.begin(diving,elapsed,this.target.width,this.target.height,frame=>{
      const target=r.getRenderTarget()
      try{
        this.quad.material=this.post
        r.setRenderTarget(frame)
        r.render(this.quad,this.ortho)
      }finally{r.setRenderTarget(target)}
    })
    const hr = minutes / 60,
      angle = ((hr - 6) / 24) * TAU
    const elev = sin(angle),
      day = smooth((elev + 0.16) / 0.38),
      dusk = Math.exp(-Math.pow((elev - 0.05) / 0.28, 2)) * (1 - rain * 0.83)
    u.time.value = t
    u.traffic.value = wakeTrack(t)
    for (let j = 0; j < 2; j++) {
      const f = flightAt(t, j)
      u.jets.value[j].set(f.x, f.z, f.y, f.yaw)
    }
    u.hour.value = hr
    u.day.value = day
    u.rain.value = rain
    roomDaylight(u, minutes, rain)
    u.wet.value = wet
    u.dusk.value = dusk
    u.haze.value
      .copy(vec(0x395584))
      .lerp(vec(0xd9eff4), day)
      .lerp(vec(0xffb172), dusk * 0.86)
      .lerp(vec(day > 0.5 ? 0xb5cbd5 : 0x33476a), rain * 0.76)
    u.topSky.value
      .copy(vec(0x0e193d))
      .lerp(vec(0x59b3e8), day)
      .lerp(vec(0x766caa), dusk * 0.56)
      .lerp(u.haze.value, rain * 0.65)
    const sun = u.sun.value
      .set(cos(angle), Math.max(0.18, elev * 1.4 + 0.22), 0.52 * sin(angle + 0.83) + 0.55)
      .normalize()
    this.fx.focus.value = focus
    this.fx.nearClip.value = c.near
    u.vista.value = focus
    const enclosed = !!c.userData.closedRoom
    if (!enclosed || this.dirty)
      for (const kit of this.staticKits) {
        kit.detail(c.position, [43, 87, 150][this.level])
        kit.batchOverview()
      }
    const relight = this.dirty || Math.abs(minutes - this.lastLight) > (this.level === 2 ? 8 : 18)
    if (relight) {
      this.lastLight = minutes
      this.dirty = false
      const l = this.light
      l.position.copy(sun).multiplyScalar(741)
      l.position.x += 48
      l.position.z -= 217
      l.lookAt(48, 0, -217)
      l.updateMatrixWorld()
      u.lightPV.value.multiplyMatrices(l.projectionMatrix, l.matrixWorldInverse)
      for (const kit of this.staticKits) kit.clip(l, 3)
      this.showMoving(false)
      this.scene.overrideMaterial = this.shadowMat
      this.sky.visible = this.water.visible = this.weather.visible = false
      r.setRenderTarget(this.shadow)
      r.render(this.scene, l)
      this.sky.visible = this.water.visible = true
      this.weather.visible = true
      this.scene.overrideMaterial = null
      this.showMoving(true)
    }
    c.updateMatrixWorld()
    if (wet > 0 && this.level > 0)
      wetProjection(c, this.fx.wetUp.value, this.fx.wetLens.value)
    // The mirrored camera is reprojected between captures. It moves independently of the waves.
    const move =
      c.position.distanceToSquared(this.lastMirrorEye) > Math.max(0.08, focus * 0.004) ** 2 ||
      1 - Math.abs(c.quaternion.dot(this.lastMirrorQ)) > 0.000007
    if (
      this.level > 0 &&
      c.position.y > -1 &&
      u.terrace.value < 1.5 &&
      (this.lastReflection < 0 || !this.mirror.projectionMatrix.equals(c.projectionMatrix) ||
        relight ||
        (move &&
          (this.count % 4 === 0 ||
            1 - Math.abs(c.quaternion.dot(this.lastMirrorQ)) > 0.0007 ||
            c.position.distanceToSquared(this.lastMirrorEye) > 9)) ||
        Math.abs(this.lastReflection - t) > mirrorInterval(c.position.y, c.projectionMatrix.elements[5], this.reflection.height))
    ) {
      this.lastMirrorEye.copy(c.position)
      this.lastMirrorQ.copy(c.quaternion)
      this.lastReflection = t
      const m = this.mirror
      u.mirrorPV.value.copy(reflectCamera(c, m))
      u.mirrorClip.value.set(m.near,m.far)
      u.capture.value = 1
      this.water.visible = this.weather.visible = false
      m.layers.set(0)
      m.layers.enable(2)
      for (const kit of this.staticKits) {
        kit.detail(c.position, 0)
        kit.clip(m, 2)
      }
      r.setRenderTarget(this.reflection)
      drawFields(r,this.scene,m,this.mobile)
      u.capture.value = 0
      for (const kit of this.staticKits) kit.detail(c.position, [43, 87, 150][this.level])
      this.water.visible = true
      this.weather.visible = true
    }
    // The cached reflection has its own eye. Project just the change
    // of viewpoint to avoid subtracting two large positions in GLSL.
    const eye=c.position,old=this.lastMirrorEye
    u.mirrorStep.value.set(eye.x-old.x,old.y-eye.y,eye.z-old.z,0).applyMatrix4(u.mirrorPV.value)
    if(!diving)this.localShade.render(this,relight,enclosed)
    if (enclosed || diving)
      for (const kit of this.staticKits) kit.root.visible = !!diving && kit === this.reef
    if(diving)this.localShade.render(this,relight,false,true)
    this.refraction.render(this,enclosed||diving)
    this.weather.visible = this.water.visible = !enclosed && !diving
    const wall = nearestShop(c, this.staticKits, u.subject.value.w)
    for (const kit of this.staticKits) if (kit.root.visible) kit.clip(c, 1, wall)
    r.setRenderTarget(this.target)
    // Dynamic fish and the static reef share their own light transport.
    // Never leak the override into a following surface or cutaway view.
    if(diving){
      const previous=this.scene.overrideMaterial
      const daylight=this.sky.material
      try{
        this.sky.material=this.reefSky
        this.scene.overrideMaterial=this.seaBed
        r.render(this.scene,c)
      }finally{
        this.sky.material=daylight
        this.scene.overrideMaterial=previous
      }
    }else drawFields(r,this.scene,c,this.mobile)
    if (enclosed || diving)
      for (const kit of this.staticKits) kit.root.visible = kit !== this.reef || !!diving
    this.weather.visible = this.water.visible = true
    if (this.level > 0) {
      this.quad.material = this.blur
      r.setRenderTarget(this.glow)
      r.render(this.quad, this.ortho)
    }
    this.quad.material = this.post
    r.setRenderTarget(null)
    r.render(this.quad, this.ortho)
    this.count++
    this.calls = r.info.render.calls
    this.triangles = r.info.render.triangles
  }
}
