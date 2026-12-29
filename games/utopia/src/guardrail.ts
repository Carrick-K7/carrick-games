import { elevation as e } from './facadeSurface.ts'
import { ExtrudeGeometry, Shape } from 'three'
import { type Kit, custom, cream, ink, iron } from './kit.ts'

const enamel = 0x215564, amber = 0xffc456

// On curved roads the frame follows each post. The editable district uses
// one frame for its entire straight barrier and supplies a local X offset.
export function guardPost(k: Kit, z: number, index: number, bridge: boolean, offset?: number) {
  const x = offset ?? 0, s = Math.sign(z), marked = index % 3 === 1
  // These three uprights provide the original BlockGrid footprints. Keep
  // all the fittings short so they never create extra navigation obstacles.
  if (bridge) k.box(x, 0.43, z, 0.084, 0.51, 0.084, iron, e.steel)
  else if (offset !== undefined) k.box(x, 0.438, z, 0.093, 0.621, 0.112, iron, e.steel)
  else k.box(x, 0.435, z, 0.096, 0.626, 0.088, iron, e.steel)
  if (!bridge && marked) k.box(x, 0.61, z - s * 0.067, 0.167, 0.122, 0.041, amber, 3)

  // Reuse the street's instanced boxes for the flared steel shoes and
  // collars. Leave the continuous rails and the reflector rhythm at distance.
  const near = k.near
  k.near = true
  k.box(x, 0.242, z, 0.176, 0.043, 0.143, ink, e.dark)
  for (const d of [-1, 1])
    k.add('b', x + d * 0.05, 0.294, z, 0.042, 0.092, 0.109, enamel, 0, 0, 0, d * 0.4)
  if (bridge) {
    k.box(x, 0.426, z, 0.148, 0.081, 0.127, enamel, e.steel)
    k.box(x, 0.665, z, 0.146, 0.144, 0.148, enamel, e.steel)
    // A warm inset faces the promenade at every third joint.
    if (marked) {
      k.box(x, 0.664, z - s * 0.076, 0.089, 0.095, 0.016, ink, e.dark)
      k.box(x, 0.664, z - s * 0.086, 0.063, 0.069, 0.009, amber, 3)
    } else k.box(x, 0.665, z - s * 0.074, 0.074, 0.024, 0.017, cream, e.steel)
  } else {
    // The district's solid cap is taller than the original ribbon.
    const top = offset === undefined ? 0.741 : 0.767
    k.box(x, top - 0.019, z, 0.141, 0.069, 0.148, enamel, e.steel)
    k.box(x, 0.457, z, 0.134, 0.062, 0.135, ink, e.dark)
    if (marked) {
      k.box(x, 0.61, z - s * 0.063, 0.208, 0.154, 0.031, ink, e.dark)
      k.add('b', x, 0.61, z - s * 0.089, 0.027, 0.116, 0.006, cream, 3, 0, 0, s * 0.49)
    }
  }
  k.near = near
}

// One double-sided rolled profile. Fixed streets sweep these stations
// around their path. Editable segments instance a single capped extrusion.
const lip = Array.from({length:17},(_,i)=>[
  .044+.021*Math.sin(i*Math.PI/8)**2, .451+.258*i/16,
])
export const corrugation = [...lip.map(([z,y])=>[-z,y]), ...lip.slice().reverse()]
const outline = new Shape()
for (const [i,[z,y]] of corrugation.entries()) {
  if(i===0) outline.moveTo(-z,y)
  else outline.lineTo(-z,y)
}
outline.closePath()
export const rolledRail=custom(new ExtrudeGeometry(outline,{depth:1,bevelEnabled:false,steps:1})
  .translate(0,0,-.5).rotateY(Math.PI/2))

export function endCap(k:Kit,x:number,z:number) {
  k.add('round',x,.585,z,.077,.287,.157,enamel,e.steel)
  k.box(x,.604,z-Math.sign(z)*.077,.071,.13,.013,amber,3)
}
export function fasteners(k:Kit,x:number,z:number) {
  const old=k.near
  k.near=true
  for(const s of [-1,1])for(const y of [.5155,.6445]){
    k.add('pole',x,y,z+.071*s,.049,.017,.049,ink,e.dark,0,Math.PI/2)
    k.add('pole',x,y,z+.083*s,.034,.012,.034,iron,e.steel,0,Math.PI/2)
  }
  k.near=old
}
