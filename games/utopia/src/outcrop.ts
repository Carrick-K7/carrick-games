import { BufferGeometry, Float32BufferAttribute } from 'three'
import { cos, sin, TAU } from './math.ts'

// All three resolutions sample the same strata. At map scale only
// the broad base and inclined crown still cover distinct pixels.
export function boulder(sides: number) {
  const p: number[] = [], indices: number[] = []
  const rings = [
    [-.54, .28], [-.27, .494], [-.075, .501], [.082, .431],
    [.106, .456], [.319, .403], [.39, .318], [.445, .174],
  ]
  const profile = sides === 6 ? [rings[1], rings[5]]
    : sides === 8 ? [rings[0], rings[1], rings[4], rings[5], rings[7]] : rings
  for (const [i, [y, r]] of profile.entries()) {
    for (let j = 0; j < sides; j++) {
      const a = TAU * j / sides
      const radius = r * (1 + .096 * cos(3 * a + y) - .087 * sin(5 * a + y * 3))
      const x = radius * cos(a) + .14 * y, z = radius * sin(a) - .11 * y
      p.push(x, y + .084 * x - .117 * z + .034 * cos(4 * a + y), z)
      if (i) {
        const u = i * sides + j, v = i * sides + (j + 1) % sides
        indices.push(u - sides, u, v, v, v - sides, u - sides)
      }
    }
  }
  const top = p.length / 3, start = top - sides
  p.push(.063, .474, -.046, -.077, -.561, .071)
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
   spec+=vec3(.12,.16,.19)*day*max(tide,wet)*pow(max(0.,dot(eye,reflect(-sun,n))),13.);
`
