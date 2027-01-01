import { parkSeat } from './parkArt.ts'
import { machine } from './works.ts'
import { courierPose } from './courier.ts'
import { spots, type Experience } from './leisure.ts'
import { isSite } from './quarters.ts'
import { local, street } from './interiors.ts'
import { unit, dwelling, entrance } from './units.ts'
import { stair, stairBack } from './homeMotion.ts'
import type { Visit } from './venues.ts'
import { asleep, cushionTop, stature, upperFloor } from './childhood.ts'
import { pony, arena, type Activity, type Rides } from './rides.ts'
import { trailLength, climbPitch, climbRange, ferry, gondola, ridgeY } from './places.ts'
import { lotAngle, zoneYaw } from './curves.ts'
import { watch } from './flights.ts'
import { Street, BlockGrid } from './street.ts'
import { built } from './city.ts'
import * as T from 'three'
import { smooth, clamp, lerp, mod, sin, cos, pi, TAU } from './math.ts'
import { widthAt, riverbank } from './stationAccess.ts'
import { trainPoint, stops } from './northLine.ts'
import type { Actor, Person, Simulation } from './simulation.ts'
import { size, type Lot } from './city.ts'
export const home = { x: -10, y: 10, z: 17, d: 203, yaw: 0.319, pitch: 0.478 }

const at = new T.Vector3(),
  aim = new T.Vector3(),
  low = new T.Vector3(),
  high = new T.Vector3()
const down = new T.Plane(new T.Vector3(0, 1, 0), 0)
const pointer = new T.Vector2()
const followOffset = 0.31
const wrap = (a: number) => mod(a + pi, TAU) - pi
export const viewpoints = [
  { name: '海桥望城', eye: [74, 18, 96], look: [4, 10, 46] },
  { name: '灯火中环', eye: [-96, 47, 156], look: [-23, 13, 6] },
  { name: '海风街口', eye: [-37, 3.1, 44], look: [-56, 2.1, 44] },
  { name: '空中花园', eye: [-82, 54, 43], look: [-40, 20, -21] },
  { name: '珊瑚海滩', eye: [140, 18, 106], look: [94, 5, 47] },
  { name: '湾区空港', eye: [596, 226, 166], look: [389, 1, -10] },
  { name: '青岚立交', eye: [-22, 63, -80], look: [-60, 1, -136] },
  { name: '鹭洲新城', eye: [62, 62, -60], look: [106, 6, -145] },
  { name: '松涛书院', eye: [-91.5, 10.8, -156], look: [-105, 4, -181] },
  { name: '中环天际线', eye: [70, 61, 69], look: [-28, 25, -18] },
  { name: '临海栈桥', eye: [63, 15.59, 43.52], look: [-32, 5, 76] },
  { name: '镜水河道', eye: [46.6, 24.24, 36.66], look: [31, 2, -30] },
  { name: '廊桥机位', eye: [343, 17, 7], look: [311, 2, -14] },
  { name: '西港林岛', eye: [-156, 23, 61], look: [-194, 5, 20] },
  { name: '月湾弧桥', eye: [50, 72, 168], look: [19, 5, 49] },
  { name: '青岚环岛', eye: [-79, 28, 4], look: [-90, 1, -16] },
  { name: '禾风岛', eye: [-249, 77, 82], look: [-309, 2, 0] },
  { name: '栖霞山', eye: [-114, 87, -22], look: [-184, 19, -110] },
  { name: '北境雪岭', eye: [-20, 122, -360], look: [-31, 42, -668] },
  { name: '南湾乐园', eye: [127, 64, 166], look: [104, 1, 99] },
  { name: '空港轻轨', eye: [229, 29, 21], look: [264, 4, -16] },
  { name: '风车农舍', eye: [-251, 14, 19], look: [-271, 4, -7] },
  { name: '全城鸟瞰', eye: [87, 1148, -82], look: [73, 0, -229] },
  { name: '西港货运', eye: [-214, 28, 7], look: [-164, 2, -26] },
  { name: '河口航道', eye: [-15, 22, 123], look: [31, 0.5, 53] },
  { name: '远洋船道', eye: [-57, 38, 213], look: [-60, 2, 151] },
  { name: '北郊全景', eye: [9, 541, -221], look: [-22, 0, -396] },
  { name: '杉谷联排', eye: [-171, 14, -268], look: [-183, 2, -295] },
  { name: '白石溪独栋', eye: [261, 16, -444], look: [242, 2, -471] },
]
// Place the eye from the resident's local coordinates. Rewinding the route or
// starting to follow halfway up the flight gives the same unobstructed shot.
function homeEye(v: Visit) {
  const u = unit(v.l, v.unit)
  const x = (v.x - u.x) * u.mirror, back = u.front - v.z
  const flight = -u.w / 2 + stair.x
  let side: number, depth: number, height = 1.35
  if (v.motion?.tread !== undefined) {
    const t = v.motion.tread / stair.end
    // Pass the bookcase before moving sideways into the stairwell. Cross
    // the ceiling only once the lens is above the first tread.
    side = flight + lerp(0.76, 0.05, smooth((t - 0.53) / 0.19))
    depth = 0.32 + 1.02 * smooth(t / 0.76) + 0.76 * smooth((t - 0.78) / 0.22)
    height += upperFloor * smooth((t - 0.52) / 0.48)
  } else if (v.floor) {
    side = Math.max(flight + 0.05, x - 1.87)
    // Keep a view over the landing rail until the resident clears it.
    const landing = smooth((back - stairBack(stair.end)) / (stair.landing - stairBack(stair.end)))
    const bedside = smooth((stairBack(stair.end) - back) / 0.86)
    depth = lerp(2.1 + 0.26 * landing - 0.63 * bedside, 0.74, smooth(x - flight - 0.48))
    height += upperFloor
  } else {
    // Look back at the door, then move along the front window. On the
    // way to the bedroom, align with the divider opening before entering.
    const door = 1 - smooth((back - 0.46) / (stair.start - 0.46))
    const approach = smooth(x / flight) * smooth((back - 0.75) / (stair.start - 0.75))
    const aisle = Math.max(flight - 0.1, -1.2, x - 2.16)
    side = lerp(lerp(aisle, flight + 0.76, approach), 0, smooth((back - 2.78) / 1.24))
    const sofa = v.seated && v.seat > 0 ? v.motion?.bend ?? 1 : 0
    // Keep the eye in the opening during the sideways step at the foot
    // of the bed. That step briefly takes the sleeper back toward the wall.
    const bedside = smooth((x - 0.15) / 0.56) * smooth((back - 3.32) / 0.45)
    side = lerp(side, -0.2, bedside)
    const bedroom = lerp(3.2 * smooth((back - 2.88) / 1.59), 3.25, bedside)
    depth = 0.32 + 1.37 * door + 0.79 * sofa + bedroom
  }
  return { ...street(v.l, u.x + u.mirror * side, u.front - depth), y: height }
}

function indoorEye(v: Visit) {
  if (dwelling(v.l)) return homeEye(v)
  // Stay on the same side through the entrance and queue. Finish sliding
  // at the aisle end (x = 1.59 or 1.2), before the visitor sits down.
  if (v.l.kind === 'library') {
    const right = v.employee ? v.slot : smooth(v.x / 1.59)
    return { ...street(v.l, lerp(1.32, -1.32, right), 1.62), y: 1.62 }
  }
  if (v.employee) {
    // Follow the service aisle behind the espresso machine and monitor.
    const service = smooth((-0.12 - v.z) / 1.21)
    return { ...street(v.l, 2.49, lerp(1.68, -1.32, service)), y: 1.62 + 0.23 * service }
  }
  return { ...street(v.l, lerp(2.49, -0.28, smooth((v.x - 0.45) / 0.75)), 1.84), y: 1.62 }
}

export type Target = Actor | Lot
export const isLot = (a: Target): a is Lot => 'kind' in a && typeof a.kind === 'string'
export class CameraRig {
  now = { ...home }
  goal = { ...home }
  ray = new T.Raycaster()
  blocks = new BlockGrid()
  street: Street | null = null
  activity: Rides | null = null
  rideDistance = 1
  startActivity(mode: Activity, w: Simulation) {
    this.stop()
    this.keys.clear()
    this.offset = 0
    this.tilt = 0
    this.rideDistance = 1
    this.activity = w.rides
    w.rides.enter(mode, w.t)
    if (mode === 'dive' || mode === 'wheel') {
      // A flight from a distant viewpoint can cross the wheel rim or its
      // piers. Start on the current orbit of the swimmer or cabin.
      const eye = w.rides.breakers.camera(mode, w.t)
      Object.assign(this.now, eye)
      Object.assign(this.goal, eye)
    }
  }
  rideCamera(dt: number, w: Simulation) {
    const r = this.activity!
    if (w.speed) r.control(dt, this.keys)
    const g = this.goal
    if (r.mode === 'robot') {
      const m = machine(r.robot, w.supply.state.time)
      Object.assign(g, {
        x: m.x,
        z: m.z,
        y: m.y + 0.82,
        pitch: 0.27,
        d: 4.88,
        yaw: m.pose === 'work' ? 0.8 : 0.3,
      })
    } else if (r.mode in spots) {
      const mode = r.mode as Experience
      if (w.speed) r.breakers.control(mode, dt, this.keys, w.t)
      Object.assign(g, r.breakers.camera(mode, w.t))
    } else if (r.mode === 'bumper') {
      Object.assign(g, {
        x: arena.x,
        y: 0,
        z: arena.z - 1.13,
        d: 50 * Math.max(1, 1.14 / this.cam.aspect),
        pitch: 1.18,
        yaw: 0,
      })
      return
    } else if (r.mode === 'climb') {
      const p = r.hike
      const summit = smooth((r.distance - trailLength + 5.3) / 5.3)
      const angle = Math.atan2(p.x + 192, p.z + 118)
      const yaw = angle + wrap(-2.085 - angle) * summit
      Object.assign(g, {
        x: p.x,
        y: p.y + lerp(0.73, 1.12, summit),
        z: p.z,
        d: lerp(climbRange(r.distance), 4.04, summit),
        pitch: lerp(climbPitch, 0.127, summit),
        yaw,
      })
    } else if (r.mode === 'lift') {
      const p = gondola(w.t, r.cabin)
      Object.assign(g, { x: p.x, y: p.y, z: p.z, d: 9.8, pitch: 0.205, yaw: p.yaw - pi - 0.38 })
    } else if (r.mode === 'ferry') {
      const p = ferry(w.t)
      Object.assign(g, { x: p.x, y: 0.44, z: p.z, d: 22, pitch: 0.37, yaw: p.out ? 1.01 : -1.56 })
    } else if (r.mode === 'horses') {
      const p = pony(w.t, 0)
      Object.assign(g, { x: p.x, y: p.y + 0.4, z: p.z, d: 6.36, pitch: 0.22, yaw: p.a })
    }
    g.yaw += this.offset
    g.pitch = clamp(g.pitch + this.tilt, 0.045, 1.5)
    g.d *= this.rideDistance
  }
  explore(w: Simulation) {
    this.stop()
    this.keys.clear()
    this.street = new Street(w, this.blocks)
    return this.street
  }
  seat: Lot | null = null
  keys = new Set<string>()
  following: Actor | null = null
  indoorDistance = 0
  frontView = false
  airwatch = false
  tour = false
  tourT = 0
  offset = 0
  tilt = 0
  constructor(public cam: T.PerspectiveCamera) {}
  stop() {
    if (this.activity) {
      if (this.activity.mode === 'dive') {
        // Look back along the line from the swimmer to the landing.
        // Keep the beach in frame even at the outer edge of the lagoon.
        const { x, z } = this.activity.breakers
        const [, beachX, beachZ] = spots.dive
        const dx = x - beachX, dz = z - beachZ
        Object.assign(this.now, {
          x: x - dx * .5, y: 1.5, z: z - dz * .5,
          d: 18 + Math.hypot(dx, dz) * .5,
          yaw: Math.atan2(dx, dz), pitch: .225,
        })
      }
      this.keys.clear()
      this.activity.mode = ''
      this.activity.target = null
      this.activity = null
    }
    if (this.street) {
      this.street.close()
      this.street = null
      this.keys.clear()
      Object.assign(this.now, { d: 24, pitch: 0.68, y: 1.3 })
    }
    this.seat = null
    this.airwatch = false
    this.tour = false
    this.indoorDistance = 0
    this.following = null
    this.frontView = false
    this.goal = { ...this.now }
  }
  reset() {
    this.stop()
    this.goal = { ...home }
  }
  voyage() {
    this.stop()
    this.tour = true
    this.tourT = 0
  }
  sit(l: Lot) {
    this.stop()
    this.seat = l
    this.offset = 0.14
    this.tilt = 0.048
  }
  fly(index: number) {
    this.stop()
    const {
      eye: [x, y, z],
      look: [X, Y, Z],
    } = viewpoints[index]
    const d = Math.hypot(x - X, y - Y, z - Z)
    this.goal = { x: X, y: Y, z: Z, d, yaw: Math.atan2(x - X, z - Z), pitch: Math.asin((y - Y) / d) }
  }
  focus(t: Target) {
    this.stop()
    if (isLot(t)) {
      this.goal = {
        x: t.x,
        y: t.h * 0.43,
        z: t.z,
        d: Math.max(t.h * 2.03, 19, size(t) * 1.94),
        yaw: lotAngle(t) + 0.48,
        pitch: 0.44,
      }
    } else {
      this.following = t
      this.offset = followOffset
      this.tilt = 0
      this.goal.d = t.type === 'train' ? 29 : t.type === 'car' ? 12 : 7.3 * Math.max(0.78, stature((t as Person).age))
    }
  }
  // For a selected building, compare the view from each street corner.
  // A low property behind a tower needs a clearer angle or a higher vantage.
  frameLot(target: Lot, lots: Lot[]) {
    if (isSite(target.kind)) {
      Object.assign(this.goal, {
        d: size(target) * 1.59,
        y: target.h * 0.3,
        pitch: 0.59,
        yaw: lotAngle(target) + 0.41,
      })
      return
    }
    const g = this.goal,
      front = g.yaw
    let best = Infinity
    for (const pitch of [0.42, 0.72, 0.98, 1.23]) {
      for (const offset of [0, -0.96, pi / 2, -pi / 2, pi / 2 - 0.96, -pi / 2 - 0.96, pi, pi - 0.96]) {
        const yaw = front + offset,
          x = sin(yaw),
          z = cos(yaw)
        let cost = 4 * (pitch - 0.42) + Math.abs(offset) * 0.21
        for (const l of lots) {
          if (l === target || l.kind === 'park' || l.kind === 'garden') continue
          const dx = l.x - target.x,
            dz = l.z - target.z
          const along = x * dx + z * dz,
            side = Math.abs(z * dx - x * dz)
          const r = size(l) * 0.57
          if (along < 0.1 || along - r > g.d * cos(pitch) || side > r + size(target) * 0.22) continue
          const height = built(l) ? l.h + 1 : 3 + l.h * (l.growth?.progress ?? 0)
          const clearance = g.y * 0.5 + Math.max(0, along - r) * Math.tan(pitch)
          if (height > clearance) cost += Math.min(5, height - clearance) * (side > r ? 0.48 : 1)
        }
        if (cost < best) {
          best = cost
          g.yaw = yaw
          g.pitch = pitch
        }
      }
    }
  }
  portrait(p: Person, weather: number) {
    if (this.following !== p) this.focus(p)
    this.frontView = true
    const umbrella = (weather === 2 || weather === 3) && p.id % 5 !== 0
    this.goal.d = (umbrella ? 2.98 : 2.36) * Math.max(0.72, stature(p.age))
    this.tilt = -0.344
    // Prefer a three-quarter view. At a stop or on a tree-lined street try
    // the other shoulder first if the line of sight crosses a post.
    this.offset = pi + 0.26
    for (const delta of [0.26, -0.32, 0.65, -0.73, 1, -1, 0.02]) {
      const a = p.a + delta
      let clear = true
      for (let d = 0.42; d < this.goal.d + 0.12; d += 0.18) {
        if (this.blocks.hit({ x: p.x + p.ox + d * cos(a), z: p.z + p.oz - d * sin(a) }, p.y)) {
          clear = false
          break
        }
      }
      if (clear) {
        this.offset = pi + delta
        break
      }
    }
  }
  rotate(dx: number, dy: number) {
    if (this.street) {
      this.street.look(dx, dy)
      return
    }
    if (this.tour || this.airwatch) this.stop()
    if (this.activity) {
      this.offset -= dx * 0.005
      this.tilt = clamp(this.tilt + dy * 0.004, -0.41, 1.25)
      return
    }
    if (this.seat) {
      this.offset = clamp(this.offset - dx * 0.004, -1.17, 1.17)
      this.tilt = clamp(this.tilt + dy * 0.004, -0.42, 0.48)
      return
    }
    if (this.following) {
      this.offset -= dx * 0.005
      this.tilt = clamp(this.tilt + dy * 0.005, -0.45, 0.88)
    } else {
      this.goal.yaw -= dx * 0.0053
      this.goal.pitch = clamp(this.goal.pitch + dy * 0.005, 0.066, 1.52)
    }
  }
  pan(dx: number, dy: number) {
    if (this.activity) {
      this.rotate(dx, dy)
      return
    }
    if (this.tour || this.airwatch || this.following || this.seat) this.stop()
    const v = this.goal,
      s = (this.now.d * 0.76) / innerHeight,
      u = dy / Math.max(0.32, sin(this.now.pitch))
    v.x += s * (-cos(v.yaw) * dx - sin(v.yaw) * u)
    v.z += s * (sin(v.yaw) * dx - cos(v.yaw) * u)
  }
  zoom(n: number, x: number, y: number) {
    if (this.seat || this.street) return
    if (this.activity) {
      this.rideDistance = clamp(this.rideDistance * Math.exp(n * 0.00134), 0.54, 2.4)
      return
    }
    if (this.tour || this.airwatch) this.stop()
    const v = this.goal
    const target = clamp(v.d * Math.exp(clamp(n, -250, 250) * 0.00134), 2.1, Math.max(v.d, 1184))
    if (!this.following) {
      const ratio = 1 - target / v.d
      const p = this.ground(x, y)
      if (ratio > 0 && p) {
        v.x += clamp((p.x - v.x) * ratio, -v.d * 0.22, v.d * 0.22)
        v.z += clamp((p.z - v.z) * ratio, -v.d * 0.22, v.d * 0.22)
      }
      if (target > 760 && target > v.d) {
        const u = clamp((target - Math.max(760, v.d)) / Math.max(0.01, 1184 - Math.max(760, v.d)))
        v.x = lerp(v.x, lerp(99, 73, smooth((v.pitch - 0.7) / 0.5)), u)
        v.z = lerp(v.z, -230, u)
      }
      v.y = clamp(1 + (v.y - 1) * (target / v.d), 0.91, 16)
      if (v.x < -135 && v.z < -64 && target < 96) v.y = Math.max(v.y, ridgeY(v.x, v.z) + 1)
    }
    v.d = target
  }
  // The front is the only open face of a shop or dwelling. Cull the street only
  // when *all four* view rays point away from that face, even on an ultrawide.
  private enclosure(l: Lot) {
    const a = lotAngle(l),
      e = this.cam.matrixWorld.elements
    const proj = (i: number) => e[i] * sin(a) + e[i + 2] * cos(a)
    const h = Math.tan((this.cam.fov * pi) / 360)
    if (-proj(8) + h * (Math.abs(proj(0)) * this.cam.aspect + Math.abs(proj(4))) < -0.04)
      this.cam.userData.closedRoom = l
  }
  update(dt: number, w: Simulation, snap = false) {
    this.cam.userData.closedRoom = undefined
    const n = this.now
    const wasInside = w.rooms?.watching === this.following
    if (w.rooms) w.rooms.watching = undefined
    if (this.following?.type === 'person' && !this.street) {
      const p = this.following as Person,
        v = p.visit
      if (w.trip.owner === p && w.trip.indoor) {
        const hall = w.trip.phase !== 'bridge'
        this.cam.position.set(
          p.x - (hall ? 2.09 : 1.61),
          p.y + (hall ? 1.428 : 1.21),
          p.z + (hall ? 0.832 : 0.43),
        )
        this.cam.lookAt(p.x + 0.568, p.y + 0.698, p.z)
        this.cam.rotateY(this.offset * 0.35)
        if (this.cam.near !== 0.045 || this.cam.fov !== 66) {
          this.cam.near = 0.045
          this.cam.fov = 66
          this.cam.updateProjectionMatrix()
        }
        Object.assign(n, { x: p.x, y: p.y + 0.7, z: p.z, d: 3, yaw: -pi / 2, pitch: 0.22 })
        this.cam.updateMatrixWorld()
        return
      }
      if (v && !v.waiting && v.z < entrance(v.l, v.unit).z - 0.24) {
        w.rooms.watching = p
        const eye = indoorEye(v)
        const size = stature(p.age)
        let height = p.y + 0.58 * size
        if (v.motion?.tread !== undefined) {
          // Frame the lower foot as the view rises behind the climber.
          height -= 0.06 * size * sin(pi * v.motion.tread / stair.end)
        } else if (asleep(v)) {
          const rest = 0.4325 + size * lerp(0.28, 0.14, v.motion?.lie ?? 1)
          height = lerp(height, p.y + rest, v.motion?.bend ?? 1)
        } else if (v.seated && (p.age < 18 || dwelling(v.l))) {
          height = lerp(height, cushionTop(v) + 0.32 * size, v.motion?.bend ?? 1)
        }
        const target = { x: p.x, y: height, z: p.z }
        this.cam.position.set(eye.x, eye.y, eye.z)
        this.cam.lookAt(target.x, target.y, target.z)
        this.cam.rotateY(clamp(this.offset - (this.frontView ? pi : followOffset), -0.64, 0.64) * 0.35)
        if (this.cam.near !== 0.055 || this.cam.fov !== 64) {
          this.cam.near = 0.055
          this.cam.fov = 64
          this.cam.updateProjectionMatrix()
        }
        Object.assign(n, { ...target, d: 3, yaw: lotAngle(v.l), pitch: 0.34 })
        this.cam.updateMatrixWorld()
        this.enclosure(v.l)
        return
      }
      // Cut back to the street instead of interpolating the eye through the
      // inside of the home's solid exterior shell.
      if (wasInside) snap = true
    }
    if (this.street) {
      const v = this.street
      v.step(dt, this.keys)
      const yaw = v.yaw,
        pitch = v.pitch - (v.w.coupe?.active ? v.w.coupe.slope : v.car?.slope ?? 0)
      this.cam.position.set(v.x, v.y, v.z)
      this.cam.rotation.set(-pitch, yaw, 0, 'YXZ')
      Object.assign(n, { x: v.x, y: v.y, z: v.z, yaw, pitch, d: 9 })
      const fov = v.car ? 69 : 66
      if (this.cam.fov !== fov || this.cam.near !== 0.16) {
        this.cam.near = 0.16
        this.cam.fov = fov
        this.cam.updateProjectionMatrix()
      }
      this.cam.updateMatrixWorld()
      if (v.building) this.enclosure(v.building)
      return
    }
    if (this.cam.fov !== 39) {
      this.cam.fov = 39
      this.cam.updateProjectionMatrix()
    }
    const key = (s: string) => Number(this.keys.has(s))
    const x = key('KeyD') - key('KeyA'),
      y = key('KeyS') - key('KeyW')
    if (!this.activity && (x || y))
      this.pan(-x * dt * innerHeight * 0.62, -y * dt * innerHeight * 0.62 * Math.max(0.32, sin(n.pitch)))
    const g = this.goal
    if (this.activity) this.rideCamera(dt, w)
    if (this.activity?.mode === 'coaster') {
      const seat = parkSeat('coaster', w.t),
        pitch = Math.asin(clamp(seat.rise ?? 0, -1, 1)) - 0.058 - this.tilt
      const dir = seat.a + this.offset
      const x = seat.x + 0.12 * cos(seat.a),
        z = seat.z - 0.12 * sin(seat.a),
        y = seat.y + 0.094
      this.cam.position.set(x, y, z)
      this.cam.lookAt(x + cos(dir) * cos(pitch), y + sin(pitch), z - sin(dir) * cos(pitch))
      this.cam.near = 0.063
      this.cam.fov = 66
      this.cam.updateProjectionMatrix()
      this.cam.updateMatrixWorld()
      Object.assign(this.now, { ...g, x, y, z, d: 4.6 })
      return
    }
    if (this.airwatch) Object.assign(g, watch(w.t))
    if (this.tour) {
      this.tourT += dt
      const t = this.tourT * 0.033
      g.yaw = 0.36 + t
      g.pitch = 0.398 + 0.19 * sin(1.68 * t)
      g.x = -22 + 38 * sin(0.8 * t)
      g.z = 8 + 19 * sin(1.43 * t) - 112 * Math.pow(0.5 - 0.5 * cos(1.3 * t), 3)
      g.y = 12 + 4 * sin(2 * t)
      g.d = 163 + 27 * cos(2 * t) + 20 * sin(3.3 * t)
      if (g.pitch < 0.3) g.d += 25
    }
    if (this.seat) {
      const a = lotAngle(this.seat),
        x = this.seat.x - 1.55 * cos(a) + 2.55 * sin(a),
        z = this.seat.z + 1.55 * sin(a) + 2.55 * cos(a)
      g.yaw = pi + a + this.offset
      g.pitch = this.tilt
      g.d = 5.2
      g.x = x - g.d * cos(g.pitch) * sin(g.yaw)
      g.z = z - g.d * cos(g.pitch) * cos(g.yaw)
      g.y = 1.035 - g.d * sin(g.pitch)
    }
    if (this.following) {
      const f = this.following
      const person = f.type === 'person' ? (f as Person) : null
      const umbrella = person && this.frontView && (w.weather === 2 || w.weather === 3) && person.id % 5 !== 0
      g.x = f.x + (person?.ox ?? 0)
      g.z = f.z + (person?.oz ?? 0)
      g.y = f.y + (f.type === 'train' ? 1.09 : person ? (umbrella ? 0.8 : 0.588) * stature(person.age) : 0.71)
      g.yaw = f.a - pi / 2 + this.offset
      g.pitch = clamp((f.type === 'train' ? 0.35 : 0.455) + this.tilt, 0.072, 1.52)
      if (person?.home && !person.hidden && dwelling(person.home)) {
        const l = person.home
        if (Math.abs(l.x - g.x) < 8 && Math.abs(l.z - g.z) < 8) {
          const q = local(l, g)
          if (Math.abs(q.x) < 4.5 && q.z >= entrance(l, person.id).z && q.z < 6) {
            // Look down the path, slightly inwards from the trees at its edges.
            const turn = this.offset - (this.frontView ? pi : followOffset)
            const angle = lotAngle(l) + clamp(turn - Math.atan2(q.x * 0.25, g.d), -0.47, 0.47)
            g.yaw += wrap(angle - g.yaw) * clamp((6 - q.z) / 1.65)
          }
        }
      }
      if (f === w.breakfast.truck) {
        const porter = courierPose(w.breakfast)
        if (porter) {
          const { p, loading } = porter
          g.x = lerp(f.x, p.x, 0.52)
          g.z = lerp(f.z, p.z, 0.52)
          if (loading) g.yaw -= 0.48
          g.pitch = clamp((loading ? 0.46 : 0.61) + this.tilt, 0.072, 1.52)
        }
      }
      if (person && person === w.trip.owner) {
        if (w.trip.phase === 'rail') {
          g.d = 23
          g.pitch = 0.29
          g.yaw = f.a + this.offset
        } else if (w.trip.phase === 'wait' || (w.trip.phase === 'transfer' && person.y > 2)) {
          g.d = 5.12
          g.yaw = pi + this.offset
          g.pitch = 0.273
        } else if (w.trip.phase === 'drive') {
          g.d = 10.5
          g.pitch = 0.547
        } else if (w.trip.phase === 'away') {
          g.x = 309
          g.z = -16
          g.d = 112
          g.pitch = 0.42
          g.yaw = 1.16
        } else g.d = 7.41
      }
      if (person?.ride?.phase === 'ride') {
        g.d = 26
        g.pitch = 0.33
        g.yaw = f.a + this.offset + 0.32
      } else if (person?.gate && g.d >= 25.8) g.d = 8.4
      if (person?.hidden && person.at && (!person.visit || person.visit.waiting)) {
        if (!this.indoorDistance) this.indoorDistance = g.d
        const l = person.at
        g.x = l.x
        g.z = l.z
        g.y = l.h * 0.39
        g.pitch = 0.53
        g.yaw = lotAngle(l) + this.offset
        g.d = Math.max(20, l.h * 1.97)
      } else if (this.indoorDistance) {
        g.d = this.indoorDistance
        this.indoorDistance = 0
      }
      // Lift a following camera above nearby roofs on sharp turns.
      if (f.type !== 'train') {
        const back = n.yaw + wrap(g.yaw - n.yaw) * 0.2
        for (const l of w.lots) {
          const dx = l.x - g.x,
            dz = l.z - g.z,
            along = dx * sin(back) + dz * cos(back)
          if (along < 1 || along > g.d + size(l) * 0.63) continue
          if (Math.abs(dx * cos(back) - dz * sin(back)) > size(l) * 0.48) continue
          if (l.h > 4.2 && built(l) && l.kind !== 'garden' && l.kind !== 'park')
            g.pitch = Math.max(g.pitch, Math.acos(clamp((along - size(l) * 0.53) / g.d, 0.52, 1)))
        }
      }
    }
    g.x = clamp(g.x, -395, 630)
    g.z = clamp(g.z, this.airwatch ? -350 : -674, this.airwatch ? 350 : 308)
    const k = snap ? 1 : 1 - Math.exp(-dt * (this.tour ? 1.4 : this.following ? 5.88 : 10.72))
    for (let j of ['x', 'z', 'y', 'pitch', 'd'] as const) n[j] = lerp(n[j], g[j], k)
    n.yaw += wrap(g.yaw - n.yaw) * (this.following && !snap ? 1 - Math.exp(-dt * 3.35) : k)
    const d = n.d * cos(n.pitch)
    this.cam.position.set(
      n.x + d * sin(n.yaw),
      this.activity?.mode === 'dive' && n.y < -3.1
        ? clamp(n.y + n.d * sin(n.pitch), -4.6, -1.19)
        : Math.max(0.69, n.y + n.d * sin(n.pitch)),
      n.z + d * cos(n.yaw),
    )
    const eye = this.cam.position
    if (eye.x < -133 && eye.x > -252 && eye.z < -64 && eye.z > -172)
      eye.y = Math.max(eye.y, ridgeY(eye.x, eye.z) + 1.3)
    // Protect the narrow gap between the road surface and paint, even at
    // atlas distance. A street camera still needs a short near plane.
    const near = clamp((eye.y - 39) * 0.052, 0.16, 29)
    if (Math.abs(this.cam.near - near) > 0.002) {
      this.cam.near = near
      this.cam.updateProjectionMatrix()
    }
    this.cam.lookAt(n.x, n.y, n.z)
    this.cam.updateMatrixWorld()
  }
  screen(x: number, y: number, z: number) {
    const q = at.set(x, y, z).project(this.cam)
    return { x: (1 + q.x) * innerWidth * 0.5, y: (1 - q.y) * innerHeight * 0.5, show: q.z < 1 && q.z > 0 }
  }
  cast(x: number, y: number) {
    pointer.set((x / innerWidth) * 2 - 1, 1 - (y / innerHeight) * 2)
    this.ray.setFromCamera(pointer, this.cam)
    return this.ray.ray
  }
  ground(x: number, y: number) {
    return this.cast(x, y).intersectPlane(down, aim)
  }
  stationHit = -1
  pick(x: number, y: number, w: Simulation, lotsOnly = false) {
    this.stationHit = -1
    const ray = this.cast(x, y),
      bb = new T.Box3()
    let best = Infinity,
      result: Target | null = null
    for (const l of w.lots) {
      const s = size(l) * 0.485
      bb.set(
        low.set(l.x - s, 0, l.z - s),
        high.set(l.x + s, built(l) ? l.h : 3 + l.h * (l.growth?.progress || 0), l.z + s),
      )
      const yaw = zoneYaw(l)
      let test = ray
      if (yaw) {
        test = ray.clone()
        const axis = new T.Vector3(0, 1, 0),
          center = new T.Vector3(l.x, 0, l.z)
        test.origin.sub(center).applyAxisAngle(axis, -yaw).add(center)
        test.direction.applyAxisAngle(axis, -yaw)
      }
      if (test.intersectBox(bb, aim)) {
        const d = aim.distanceTo(test.origin)
        if (d < best) {
          best = d
          result = l
        }
      }
    }
    if (lotsOnly) return result
    let score = 1
    const probe = (a: Actor, px: number, pz: number, r: number) => {
      const y0 = a.y + (a.type === 'train' ? 1 : a.type === 'person' ? 0.57 * stature((a as Person).age) : 0.57),
        q = this.screen(px, y0, pz)
      if (!q.show) return
      const d = at.set(px, y0, pz).distanceTo(ray.origin)
      if (d > best + 0.32) return
      const val = Math.hypot(x - q.x, y - q.y) / Math.max(a.type === 'train' ? 9 : 5, (r * innerHeight) / d)
      if (val < score) {
        score = val
        result = a
      }
    }
    for (const t of w.trains)
      for (let i = -5; i <= 5; i++) {
        const p = trainPoint(t, i * 2)
        probe(t, p.x, p.z, 1.72)
      }
    for (const c of w.cars) probe(c, c.x, c.z, 1.5)
    for (const p of w.people) if (!p.hidden) probe(p, p.x + p.ox, p.z + p.oz, 0.89 * Math.max(0.74, stature(p.age)))
    // A train or a resident takes precedence over the station behind them.
    if (!result || isLot(result)) {
      const stationBox = (id: number, X: number, Y: number, Z: number, W: number, H: number, D: number) => {
        bb.set(low.set(X - W, Y - H, Z - D), high.set(X + W, Y + H, Z + D))
        if (!ray.intersectBox(bb, aim)) return
        const d = aim.distanceTo(ray.origin)
        if (d < best) {
          this.stationHit = id
          best = d
          result = null
        }
      }
      for (const s of stops) {
        stationBox(s.index, s.x, 12.91, s.z, widthAt(s.index) + 1.38, 2.143, 12.32)
        stationBox(s.index, s.x, 7.68, s.z, widthAt(s.index) + 4.36, 0.53, 1.73)
      }
      stationBox(4, riverbank.x, 4.748, -20.29, 0.997, 4.624, 1.013)
      for (let j = 0; j <= 13; j++)
        stationBox(4, riverbank.x, 7.6 - j * 0.558, riverbank.z + j, 1.108, 0.605, 0.539)
    }
    return result
  }
}
