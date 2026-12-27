import { BufferGeometry, Float32BufferAttribute } from 'three'
import { custom, type Kit } from './kit.ts'
import { headRatio, stature } from './childhood.ts'
import { lieDown, sleepDuration } from './homeMotion.ts'
import { sin, smooth } from './math.ts'
import type { Person } from './simulation.ts'

// A single shared shell, open underneath. Across the bed the cloth rounds
// over the shoulders, falls down either side and rests on the fitted sheet.
// Along it, the knees sit lower than the chest and the toes lift the foot.
function cover() {
  const g = new BufferGeometry(), pos: number[] = [], uv: number[] = [], index: number[] = []
  const half = [0, .04, .08, .115, .14, .156, .17, .18, .19, .198, .204, .209, .212, .213]
  const count = half.length * 2 - 1
  for (let j = 0; j <= 44; j++) {
    const t = j / 44, chest = 1 - smooth((t - .31) / .27)
    const toes = smooth((t - .61) / .14)
    const crest = .200 + .146 * chest + .012 * toes
    for (let i = 0; i < count; i++) {
      const side = i - half.length + 1, a = half[Math.abs(side)]
      const x = Math.sign(side) * a
      const hem = Math.sqrt(Math.max(0, 1 - (a / .213) ** 16))
      const fall = smooth((a - .094) / .106)
      const folds = .007 * sin(68 * x + t * 4) + .004 * sin(32 * t + 19 * x)
      const top = crest - fall * (.037 + .040 * chest) + folds + .012 * Math.exp(-((t - .066) ** 2) * 420)
      const y = .001 + hem * top * Math.sqrt(1 - smooth((t - .881) / .119))
      pos.push(x, y, t)
      uv.push(i / (count - 1), t)
      if (j && i) {
        const p = j * count + i, q = p - count
        index.push(q - 1, p - 1, q, q, p - 1, p)
      }
    }
  }
  g.setAttribute('position', new Float32BufferAttribute(pos, 3))
  g.setAttribute('uv', new Float32BufferAttribute(uv, 2))
  g.setIndex(index)
  g.computeVertexNormals()
  return custom(g)
}

export const quilt = cover()
const colors = [0x559fa6, 0x7a89b9, 0xc96951, 0x649cab, 0xb2798a]

export function blanket(k: Kit, p: Person, height: number, surface: number, time: number) {
  const v = p.visit!
  const t = v.motion?.time ?? sleepDuration
  if (t <= lieDown) return
  const spread = smooth((t - lieDown) / (sleepDuration - lieDown))
  // Reverse the same stroke on waking. The binding lifts first, then the
  // cloth gathers at the foot before either leg swings out into the aisle.
  const foot = .649 - .037 * spread, lip = -.069 + .207 * (headRatio(p.age) - 1)
  const length = height * (foot - lip) * spread
  const end = height * foot - (1 - stature(p.age)) * .19
  const lift = .76 * smooth(spread / .219) + .24 * smooth(spread / .35)
  const rise = 1 + .009 * sin(time * 1.8 + p.id)
  k.at(p.x, surface, p.z, p.a - v.a)
  k.add(quilt, 0, 0, end - length, height, height * lift * rise, length,
    colors[(v.l.seed + v.unit + (v.floor ?? 0)) % colors.length], 57)
}

export const quiltMaterial = `
vec3 quiltColor(vec3 base, vec2 uv){
  vec2 line=abs(fract(uv*vec2(8.,9.))-.5);
  float seam=smoothstep(.445,.493,max(line.x,line.y));
  float border=abs(uv.x-.5);
  float band=step(uv.y,.123)+step(.482,border);
  vec3 ivory=vec3(1.,.918,.772);
  vec3 cloth=base*(1.04-.115*seam-.021*cos(uv.x*166.)-.2*smoothstep(.37,.49,border));
  float check=mod(floor(uv.x*8.)+floor(uv.y*9.),2.);
  cloth=mix(cloth,ivory,.077*check+.13*step(.819,uv.y)*step(uv.y,.866));
  vec3 trim=mix(ivory,base,step(.032,uv.y)*step(uv.y,.054));
  return mix(cloth,trim,min(1.,band));
}
`
