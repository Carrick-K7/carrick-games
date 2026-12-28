import * as T from 'three'
import { elevation } from './facadeSurface.ts'
import { type Kit, custom, cream, gold, ink, iron, labels, sign } from './kit.ts'
import { finish } from './finishes.ts'
import { design, titleOf } from './designs.ts'
import { shrub } from './botany.ts'
import type { Lot } from './city.ts'

// A folded return has three exposed faces. Its two ends are socketed
// into the crossing members and its rear lip sits inside the glazing.
// Use the six matching BoxGeometry groups to avoid invisible caps.
function returnChannel(vertical:boolean){
  const shape=new T.BoxGeometry()
  const faces=shape.index!.array
  const groups=vertical?[0,1,4]:[2,3,4]
  const visible=groups.flatMap(side=>Array.from(faces.slice(side*6,side*6+6)))
  shape.clearGroups()
  shape.setIndex(visible)
  return custom(shape)
}
const post=returnChannel(true),rail=returnChannel(false)
const tube=custom(new T.CylinderGeometry(.5,.5,1,10,1,true))
const planter=custom(new T.CylinderGeometry(.5,.5,1,18,1,true))

// The podium sits below the first setback at 2.64. Leave a clear recessed
// threshold between the glass returns, with the sign on the canopy lip.
export function officeFront(k: Kit, l: Lot, r: () => number) {
  const style = design(l),
    frame = [0x176270, 0x76472d, 0x334967, 0x117a76, 0x315578, 0x3e714e][style],
    trim = [gold, 0xe9b873, 0xa7cbde, 0xa9e2cf, 0x73d9da, 0xdba871][style],
    stone = r() < .5 ? cream : 0xe3dac9,
    glass = r() < .5 ? 0x39748a : 0x456778,
    span = [3.73, 3.48, 4.21, 3.7, 4.29, 4.66][style],
    rounded = style === 0 || style === 3,
    close = k.near
  // Reuse the old storefront's four random draws, including the planter.
  k.box(0, 1.28, -.31, 6.78, 2.18, 5.6, glass, [elevation.flat, 6, 1, l.id])
  k.box(0, .31, -.35, 6.95, .24, 5.7, iron, finish.enamel)
  k.box(0, 2.483, 0, 7.11, .334, 6.59, stone, elevation.stone(7.11,.334,6.59))
  for (const s of [-1, 1]) {
    k.box(2.252*s, 1.275, 2.78, 2.276, 2.17, .66, glass, [elevation.flat, 2, 1, l.id + s])
    k.box(2.29*s, .31, 2.82, 2.35, .24, .77, iron, finish.enamel)
    for (const a of [-1, 1]) k.box(3.37*s, 1.26, a*3.09, .238, 2.15, .26, stone, elevation.stone(.238,2.15,.26))
    k.box(1.151*s, 1.267, 2.907, .153, 2.16, .633, frame, finish.enamel)
    k.box(.522*s, 1.059, 2.533, 1.033, 1.725, .082, 0x508a9e, [1, 1, 1, l.id + 7])
  }
  k.add(rounded ? 'round' : 'b', 0, 1.989, 3.336, span, .159, 1.634, frame)
  k.box(0, 2.27, 4.023, 3.177, .58, .189, frame, finish.enamel)
  sign(k, 0, 2.27, 4.128, 3.092, .546, frame, labels.indexOf(titleOf(l)))

  k.near = true
  // Suspended limestone soffit. Leave a clear reveal around each light.
  k.box(0,1.893,3.298,1.246,.035,1.265,stone,elevation.stone(1.246,.035,1.265))
  k.box(0,1.882,3.927,1.749,.055,.04,frame,elevation.bronze)
  k.box(0,1.919,4.074,span-.456,.046,.058,trim,elevation.bronze)
  for(const side of [-1,1]){
    const x=side*1.145
    k.box(x,1.05,3.235,.146,1.677,.017,stone,finish.plaster)
    k.add(rail,side*2.243,2.232,3.145,2.079,.105,.147,frame,elevation.bronze)
    for(const dx of [1.262,2.102,3.184]){
      const u=side*dx
      k.add(post,u,1.341,3.125,.042,1.791,.066,trim,[36,.319,1])
    }
    for(const y of [.449,1.027,1.851])
      k.add(rail,side*2.243,y,3.126,2.079,.045,.074,frame,elevation.steel)
  }
  k.box(0, .198, 3.061, 2.11, .016, 1.096, ink)
  k.box(0, 2.559, 4.035, 3.194, .04, .2, trim, finish.enamel)
  for (const s of [-1, 1]) {
    k.box(s*.537, .395, 2.586, 1.054, .108, .033, frame, finish.enamel)
    k.box(s*.537, .911, 2.586, 1.045, .044, .035, trim, finish.enamel)
    for (const x of [.037, 1.034]) k.box(s*x, 1.068, 2.592, .065, 1.751, .064, frame, finish.enamel)
    for (const y of [.764, 1.203]) k.rod(.145*s, y, 2.57, .145*s, y, 2.647, .036, trim, finish.enamel, 'b')
    k.rod(.145*s, .764, 2.64, .145*s, 1.203, 2.64, .032, trim, elevation.bronze, tube)
    k.box(1.151*s,1.067,3.23,.071,1.664,.033,trim,15)
    k.box(s*.725, 1.902, 3.393, .133, .024, .932, cream, 16)
    k.box(s*2.243, .44, 3.166, 2.041, .047, .093, trim, finish.enamel)
    if (style === 2 || style === 4) {
      for (const d of [-1, 1])
        k.rod(s*(2.251 + .766*d), .46, 3.163, s*2.251, 2.35, 3.163, .071, trim, finish.enamel, 'b')
    } else {
      const count = [2, 3, 0, 4, 0, 5][style]
      for (let i = 0; i < count; i++)
        k.box(s*(3.171 - i*.213), 1.369, 3.166, .059, 1.826, .119, trim, finish.enamel, s*.31)
    }
    if (rounded) k.add(tube, s*(span/2-.155), 1.053, 3.536, .129, 1.727, .129, stone)
    else {
      k.box(s*1.42, 1.51, 3.136, .15, .204, .071, frame, finish.enamel)
      k.rod(s*1.42, 1.935, 3.986, s*1.42, 1.506, 3.147, .069, trim, finish.enamel, 'b')
    }
  }
  k.box(-1.148, 1.017, 3.268, .147, .234, .049, ink, finish.enamel)
  k.box(-1.148, 1.066, 3.297, .097, .054, .011, 0x7ad9c8, 3)
  k.add(planter,2.786,.408,3.661,.564,.438,.564,0x714c39,elevation.bronze)
  k.cyl(2.786, .616, 3.661, .609, .054, trim)
  shrub(k, 2.786, 3.661, .756, r, .641)
  k.near = close
}
