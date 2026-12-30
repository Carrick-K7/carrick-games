import { BufferGeometry, Float32BufferAttribute } from 'three'
import { cos, sin, TAU } from './math.ts'

// All three resolutions sample the same strata. At map scale only
// the broad base and inclined crown still cover distinct pixels.
export const specimens=['boulder','quarryJoint','quarryShale','quarryFan']
export function boulder(sides: number,form=0) {
  const p: number[] = [], indices: number[] = []
  const rings = [[
    [-.54, .28], [-.27, .494], [-.075, .501], [.082, .431],
    [.106, .456], [.319, .403], [.39, .318], [.445, .174],
  ],[
    [-.527,.341],[-.323,.469],[-.262,.486],[-.156,.473],
    [-.114,.43],[.214,.423],[.373,.38],[.427,.341],
  ],[
    [-.488,.312],[-.273,.467],[-.203,.423],[-.171,.519],
    [.049,.497],[.083,.355],[.169,.406],[.39,.213],
  ],[
    [-.506,.331],[-.414,.421],[-.297,.454],[-.068,.471],
    [.079,.439],[.192,.374],[.277,.351],[.433,.193],
  ]][form]
  const profile = sides === 6 ? [rings[1], rings[5]]
    : sides === 8 ? [rings[0], rings[1], rings[4], rings[5], rings[7]] : rings
  for (const [i, [y, r]] of profile.entries()) {
    for (let j = 0; j < sides; j++) {
      const a = TAU * j / sides
      const u=cos(a),v=sin(a), step=TAU/(form===1?4:form===2?7:5)
      // A block cut by two orthogonal joints, interleaved shale ledges
      // and a fluted radial fan. Each has a distinct bedding angle.
      const face=cos(step*.5)/cos(a-step*Math.round(a/step))
      const notch=Math.exp(-92*(v+.32*y-.084)**2)*Math.max(0,u)
      const size=form===1?face*(1.285+.081*cos(3*a+y))*(1-.247*notch)
        :form===2?(.926+.068*sin(4*a-.5*y)+.05*sin(a*7.))*(1-.156*notch)
        :form===3?face*(1.081+.089*cos(5*a+5*y)+.035*cos(11*a-y*4))
        :1 + .096 * cos(3 * a + y) - .087 * sin(5 * a + y * 3)
      const radius=r*size
      const x=radius*u+(form===2?.311:form===3?-.12:.14)*y
      const z=radius*v*(form===2?.788:form===3?1.087:1)-.11*y
      const h=form===1?-.141*x+.034*z+.017*sin(3*a)
        :form===2?.229*x+.112*z+.013*sin(5*a)
        :form===3?.078*x-.186*z+.051*cos(3*a-y)
        :.084*x-.117*z+.034*cos(4*a+y)
      p.push(x,y+h,z)
      if (i) {
        const u = i * sides + j, v = i * sides + (j + 1) % sides
        indices.push(u - sides, u, v, v, v - sides, u - sides)
      }
    }
  }
  const top = p.length / 3, start = top - sides
  p.push(form===2?.144:form===3?-.052:.063, form===2?.488:.474, -.046, form===2?-.161:form===3?.055:-.077, form===2?-.607:-.561, .071)
  for (let j = 0; j < sides; j++) {
    const next = (j + 1) % sides
    indices.push(top, start + next, start + j, top + 1, j, next)
  }
  const g = new BufferGeometry()
  g.setAttribute('position', new Float32BufferAttribute(p, 3))
  g.setIndex(indices)
  g.computeVertexNormals()
  return g
}

export const outcropShader = `
   // A coarse bedding plane follows each rotated outcrop. Smaller veins
   // are sampled in world space so adjacent stones never share a stamp.
   vec2 st=P.xz+vec2(.73,-.69)*P.y;
   float chip=noise(st*.019);
   float grainy=noise(st*.162);
   float layer=Q.y-.084*Q.x+.117*Q.z+.071*(chip-.5)+.015*grainy;
   float vein=1.-smoothstep(.007,.024,abs(layer-.091));
   float mica=smoothstep(.541,.923,grainy)*smoothstep(.29,.68,chip);
   a*=.792+.326*chip+.117*grainy+.148*mica-.162*vein;
   a=mix(a,vec3(.87,.79,.67),.32*(1.-smoothstep(.004,.016,abs(layer-.123))));
   float tide=1.-smoothstep(-.847,-.357,P.y+.24*(chip-.5));
   float moss=smoothstep(.43,.71,chip+.17*n.y)*(1.-smoothstep(-.39,-.05,P.y));
   a=mix(a,vec3(.23,.341,.205),moss*.45);
   a*=1.-.33*tide-.08*wet;
   spec+=gneissFinish(a,n,P,eye,sun,day,max(tide,wet),1.-.66*moss);
   spec+=vec3(.12,.16,.19)*day*max(tide,wet)*pow(max(0.,dot(eye,reflect(-sun,n))),13.);
`
