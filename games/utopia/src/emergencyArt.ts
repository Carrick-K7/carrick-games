import { responseShell } from './coachwork.ts'
import { wheels } from './runningGear.ts'
import { enamelPaint, smokedGlass } from './vehicleSurface.ts'
import { tyrePlane } from './tyrePlane.ts'
import type { Kit } from './kit.ts'
import type { Car } from './simulation.ts'
import { fleet } from './fleet.ts'

export function emergencyVehicle(
  k: Kit,
  c: Car,
  kind: 'health' | 'fire' | 'police',
  t: number,
  near: boolean,
  active: boolean,
  detail=near,
  fine=detail,
) {
  const [, L, w] = fleet[c.kind]
  const police = kind === 'police',
    fire = kind === 'fire'
  const white = 0xfffdf4,
    navy = 0x183251,
    green = 0x009663,
    red = 0xe54132,
    silver = 0xc4d3d6
  const body = fire ? red : white,
    stripe = police ? navy : fire ? 0xffda66 : green
  const roof = police ? 1.12 : 1.32,
    cab = police ? 0 : L * 0.29
  const shape = near ? 'round' : 'b'
  const plane = tyrePlane(c)
  k.at(c.x, plane.y, c.z, c.a).grade(plane.slope)
  k.box(0, 0.22, 0, L * 0.96, 0.17, w * (near ? .496 : .94), navy)
  if (near && c.kind===12) k.add(responseShell[police?0:1],0,0,0,1,1,1,body,enamelPaint)
  else k.add(shape, 0, 0.47, 0, L, 0.5, w, body, enamelPaint)
  k.add(shape, cab, (roof + 0.65) / 2, 0, L * (police ? 0.68 : 0.35), roof - 0.65, w * 0.94, 0x264558, smokedGlass)
  k.add(shape, cab, roof, 0, L * (police ? 0.61 : 0.37), 0.1, w * 0.97, body, enamelPaint)
  if (!police) k.add(shape, -L * 0.2, 1, 0, L * 0.6, 0.86, w, body, enamelPaint)
  k.box(cab, roof + 0.08, 0, 0.19, 0.06, w * 0.83, navy)
  k.box(L / 2, 0.46, 0, 0.04, 0.19, w * 0.49, navy)
  for (const s of [-1, 1]) {
    const z = (s * w) / 2
    const lit = active && (Math.floor(t * 6) % 2 === 0) === s > 0
    k.box(
      cab,
      roof + 0.16,
      z * 0.42,
      0.17,
      0.12,
      w * 0.36,
      s > 0 ? (lit ? 0xff7558 : red) : lit ? 0x6aeaff : 0x2664cd,
      lit ? 10 : 0,
    )
    k.box(0, 0.6, z, L * 0.98, 0.105, 0.018, stripe)
    k.box(L / 2, 0.55, z * 0.72, 0.05, 0.12, 0.2, 0xffecaa, 9)
    k.box(-L / 2, 0.49, z * 0.77, 0.05, 0.16, 0.15, red, 9)
    k.box(cab, (roof + 0.7) / 2, z * 0.94, 0.06, roof - 0.7, 0.024, body)
    if (fire) {
      k.box(-L * 0.2, 1.5, z * 0.43, L * 0.56, 0.09, 0.06, silver)
      for (const x of [-0.34, -0.06]) {
        k.box(L * x, 1, z, L * 0.23, 0.55, 0.025, silver)
        if (near) k.box(L * x, 0.81, z + s * 0.02, 0.16, 0.035, 0.03, navy)
        if (detail) for (let j=-3;j<=3;j++)
          k.box(L*x,1.04+j*.059,z+s*.015,L*.211,.012,.011,0x73848a,49)
      }
    } else if (!police) {
      k.box(-L * 0.2, 1.04, z, 0.45, 0.15, 0.03, green)
      k.box(-L * 0.2, 1.04, z, 0.15, 0.45, 0.034, green)
    } else {
      k.box(0.18, 0.6, z + s * 0.01, 0.17, 0.19, 0.03, 0xffbd42)
    }
  }
  wheels(k,c,police ? .208 : .24,near,detail,fine)
  if (near && !police) {
    // Rear doors stay visible behind the default chase camera.
    const back = -L * 0.5
    k.box(back - 0.015, 0.63, 0, 0.034, 0.105, w * 0.94, stripe)
    if (fire) {
      k.box(back - 0.012, 0.99, 0, 0.032, 0.65, w * 0.71, navy)
      for (let i = 0; i < 7; i++) k.box(back - 0.033, 0.744 + i * 0.082, 0, 0.018, 0.067, w * 0.65, silver)
      k.box(back - 0.049, 0.81, 0, 0.02, 0.037, 0.2, navy)
    } else {
      for (const s of [-1, 1]) k.box(back - 0.023, 1.13, s * 0.22, 0.038, 0.29, 0.34, 0x264558)
      k.box(back - 0.031, 0.87, 0, 0.025, 0.9, 0.013, silver)
      k.box(back - 0.038, 0.82, 0, 0.028, 0.04, 0.15, navy)
    }
    k.box(back - 0.018, 0.42, 0, 0.03, 0.088, 0.22, white)
  }
  if (fire) {
    for (let i = -4; i <= 4; i++) k.box(L * (-0.2 + i * 0.062), 1.5, 0, 0.049, 0.045, w * 0.43, white)
  } else if (!police) {
    k.box(-L * 0.2, 1.43, 0, 0.58, 0.03, 0.19, green)
    k.box(-L * 0.2, 1.43, 0, 0.19, 0.034, 0.58, green)
  }
}
