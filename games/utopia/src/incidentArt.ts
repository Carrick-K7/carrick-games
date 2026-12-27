import type { Kit } from './kit.ts'
import type { Simulation } from './simulation.ts'

export function incidentArt(k: Kit, w: Simulation) {
  for (const call of w.services.state.calls) {
    if (call.stage === 3) continue
    const lot = w.lots.find((l) => l.id === call.lot)
    if (!lot) continue
    const t = w.t + call.no,
      s = (call.stage === 2 ? 0.58 : 1) * (1 + 0.07 * Math.sin(t * 5)),
      color = call.kind === 'health' ? 0x34ead4 : call.kind === 'police' ? 0x429cff : 0xff7834
    k.at(lot.x, lot.h + 3.5 + Math.sin(t * 3) * 0.18, lot.z, t * 0.65)
    k.add('lowring', 0, -s, 0, 1.6 * s, 1.6 * s, 1.6 * s, color, 10, 0, Math.PI / 2)
    if (call.kind === 'health') {
      k.box(0, 0, 0, 0.47 * s, 1.6 * s, 0.47 * s, color, 10)
      k.box(0, 0, 0, 1.6 * s, 0.47 * s, 0.47 * s, color, 10)
      k.box(0, 0, 0, 0.47 * s, 0.47 * s, 1.6 * s, color, 10)
    } else if (call.kind === 'police') {
      k.cyl(0, -0.4 * s, 0, 1.64 * s, 0.24 * s, 0x183452)
      k.ball(0, 0, 0, 1.36 * s, 1.36 * s, 1.36 * s, color, 10)
      k.box(0, 0, 0, 1.48 * s, 0.25 * s, 0.26 * s, 0xe0fbff, 10, t * 5)
    } else {
      k.ball(0, -0.2 * s, 0, 1.3 * s, 1.42 * s, 1.3 * s, color, 10)
      k.ball(0.16 * s, 0.32 * s, 0, 0.73 * s, (1.5 + 0.22 * Math.sin(t * 9)) * s, 0.73 * s, 0xffc75b, 10)
      for (let i = 0; i < 3; i++) {
        const u = (t * 0.61 + i / 3) % 1,
          d = s * (1 - u) * 0.8
        k.ball(u * s, (1.3 + u * 2) * s, 0, d, d, d, 0x82909a)
      }
    }
  }
  k.at()
}
