import { BufferGeometry, Float32BufferAttribute } from 'three'
import { custom, type Kit } from './kit.ts'
import { bedOrigin, pillowTilt } from './sleepSupport.ts'
import { headRatio } from './childhood.ts'
import { lieDown, sleepDuration } from './homeMotion.ts'
import { sin, smooth } from './math.ts'
import type { Person } from './simulation.ts'

// A single shared shell, open underneath. Across the bed the cloth rounds
// over the shoulders, falls down either side and rests on the fitted sheet.
// Along it, the knees sit lower than the chest and the toes lift the foot.
function cover() {
  const g = new BufferGeometry(), pos: number[] = [], uv: number[] = [], index: number[] = []
  const half = [0, .04, .08, .115, .14, .156, .17, .18, .19, .198, .204, .209, .212, .2128, .21298, .213]
  const count = half.length * 2 - 1
  // Start on the underside, then curl around the sewn edge. This closes
  // the bright slit above the shoulders at pillow level.
  for (let j = -8; j <= 56; j++) {
    const t = Math.max(0,j / 56), chest = 1 - smooth((t - .31) / .27)
    const curl = Math.min(Math.PI,-Math.min(0,j)*Math.PI/7)
    const edge = -.021 * Math.sin(curl) + (j===-8 ? .101 : 0)
    const toes = smooth((t - .61) / .14)
    const crest = .203 + .105 * chest + .013 * toes
    const neckline = Math.exp(-t*t*137)
    for (let i = 0; i < count; i++) {
      const side = i - half.length + 1, a = half[Math.abs(side)]
      const x = Math.sign(side) * a
      const hem = Math.sqrt(Math.max(0, 1 - (a / .213) ** 16))
      const fall = smooth((a - .094) / .106)
      const folds = .007 * sin(68 * x + t * 4) + .004 * sin(32 * t + 19 * x)
      const sideFold = .024*chest*smooth((a-.114)/.069)
      const lip = (.044+.012*fall)*neckline + .016*(1-Math.cos(curl))
      const top = crest - lip - fall * (.037 + .032 * chest) - sideFold + folds + .01*Math.exp(-((t-.102)**2)*371)
      const y = .001 + hem * top * Math.sqrt(1 - smooth((t - .881) / .119))
      pos.push(x, y, t+edge+.021*neckline*(1-fall))
      // Reserve texture space for the drop down the sides, so a
      // stitched border never expands into a full-height white panel.
      uv.push(.5+.48*x/.426+.26*Math.sign(side)*(1-hem), t + .012*Math.sin(curl))
      if (j>-8 && i) {
        const p = pos.length / 3 - 1, q = p - count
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
  const ratio = headRatio(p.age)
  const tilt = pillowTilt(height, ratio)
  const end = bedOrigin(height, ratio, tilt) + height * (foot - .51)
  const lift = .76 * smooth(spread / .219) + .24 * smooth(spread / .35)
  // A child's steeper pillow angle lifts the collar, buttons and pocket.
  // Leave enough room for their highest point even on the exhalation.
  const rise = 1 + 1.67 * Math.max(0,tilt-.112) + .009 * sin(time * 1.8 + p.id)
  k.at(p.x, surface, p.z, p.a - v.a)
  k.add(quilt, 0, 0, end - length, height, height * lift * rise, length,
    colors[(v.l.seed + v.unit + (v.floor ?? 0)) % colors.length], 57)
}

export const quiltMaterial = `
vec3 quiltColor(vec3 base, vec2 uv){
  vec2 line=abs(fract(uv*vec2(8.,9.))-.5);
  vec2 aa=max(fwidth(uv)*vec2(8.,9.),vec2(.001));
  vec2 row=smoothstep(.462-aa,.495+aa,line)*(1.-smoothstep(.21,.51,aa));
  float seam=max(row.x,row.y);
  float border=abs(uv.x-.5);
  float band=1.-smoothstep(.119,.125,uv.y)+smoothstep(.481,.487,border);
  vec3 ivory=vec3(1.,.918,.772);
  vec3 cloth=base*(1.04-.125*seam-.021*cos(uv.x*166.)-.18*smoothstep(.37,.49,border));
  float check=mod(floor(uv.x*8.)+floor(uv.y*9.),2.);
  cloth=mix(cloth,ivory,.072*check+.13*step(.819,uv.y)*step(uv.y,.866));
  float pin=smoothstep(.047,.053,uv.y)*(1.-smoothstep(.069,.075,uv.y));
  float stitch=exp(-pow(293.*abs(uv.y-.104),2.))*smoothstep(-.04,.32,cos(uv.x*240.));
  vec3 trim=mix(ivory,base,pin+.32*stitch*(1.-smoothstep(.06,.28,aa.x)));
  float fibre=cos(uv.x*889.+sin(19.*uv.y))*cos(uv.y*1351.);
  float yarn=1.+.041*fibre*(1.-smoothstep(.003,.012,max(aa.x,aa.y)));
  return mix(cloth,trim,min(1.,band))*yarn;
}
`
