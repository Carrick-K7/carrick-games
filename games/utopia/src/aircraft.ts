import * as T from 'three'
import { type Kit } from './kit.ts'
import { pi } from './math.ts'
import { type Flight } from './flights.ts'
import { fuselage, wings, rudder, markings } from './aeroLoft.ts'
import { livery } from './airframeTrim.ts'
import { engines } from './turbofan.ts'
import { gear } from './undercarriage.ts'

const paints = [0x267895, 0xb64e3b, 0x17416c, 0x1a867e, 0xdc6a34, 0x3c5889]
const trim = [0xf0b35d, 0xf3c486, 0x47ccc0, 0xefe3a0, 0xfbd464, 0xe8b268]
export function aircraft(k: Kit, f: Flight, style: number, mobile = true) {
  const { x, y, z, yaw, pitch, roll, phase } = f
  const col = paints[style], accent = trim[style]
  k.at(x, y, z, yaw).grade(pitch)
  if (roll) k.base.multiply(new T.Matrix4().makeRotationX(roll))
  k.add(fuselage, 0, 0, 0, 1, 1, 1, 0xf9f9f3, 48)
  k.add(wings, 0, 0, 0, 1, 1, 1, 0xc6d3d8, 49)
  k.add(rudder, 0, 0, 0, 1, 1, 1, col, 48)
  k.add(markings, 0, 0, 0, 1, 1, 1, accent, 48)
  livery(k, col, accent)
  // Integral of the spool speed during start and run-down.
  const ramp = (d: number) => {
    const t = Math.min(1, Math.max(0, d / 6))
    return 6 * (t ** 3 - .5 * t ** 4) + Math.max(0, d - 6)
  }
  engines(k, col, mobile ? (ramp(phase - 9) - ramp(phase - 183)) * (92 * pi / 174) : 0)
  gear(k, f)
  if (mobile && f.gear > 0.1) for (const s of [-1, 1])
    k.ball(1.18, 1.449, 2.31 * s, 0.261, 0.14, 0.214, 0xfff1c6, 10)
  k.at()
}
export function parked(k: Kit, style: number, z: number) {
  aircraft(
    k,
    {
      x: 223,
      y: 0.126,
      z,
      yaw: pi,
      pitch: 0,
      roll: 0,
      gear: 1,
      id: style,
      phase: 0,
      action: '停靠',
      visible: true,
      city: '',
      runway: 0,
    },
    style,
    false,
  )
}
