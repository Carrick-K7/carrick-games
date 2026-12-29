import { CylinderGeometry } from 'three'
import { cos, sin, TAU } from './math.ts'

// Bias the lowest two courses towards the soil. The buttresses taper
// into longitudinal folds, leaving the upper joint at the branch origin.
export function trunk() {
  const g = new CylinderGeometry(.306, .49, 1, 18, 7)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i)
    const u = p.getY(i) + .5, y = u * (.42 + .58 * u)
    const a = Math.atan2(z, x)
    const ridge = .5 + .5 * cos(6 * a + y * 2)
    const flare = (.16 + .535 * ridge) * Math.exp(-y * 12)
    const scale = .984 + flare + .061 * sin(3 * a - y * 4) + .067 * ridge
    p.setXYZ(i, x * scale + .102 * sin(y * TAU), y - .5, z * scale + .12 * sin(y * Math.PI))
  }
  g.computeVertexNormals()
  return g
}

// Sculpt scars of fallen fronds into the stem itself. The upper portion
// starts at the same diameter as the lower portion's last ring.
export function palmStem(top: boolean, far = false) {
  const rings = top ? 8 : 10
  const g = new CylinderGeometry(top ? .37 : .416, top ? .552 : .53, 1, far ? 8 : 10, far ? 2 : 2 * rings)
  if (far) return g
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), t = p.getY(i) + .5
    const raised = Math.round(t * rings * 2) % 2
    const s = 1 + .083 * raised + .025 * sin(3 * Math.atan2(x, z) + 2 * t)
    p.setXYZ(i, x * s, t - .5 - raised * (.271 + x * .15) / rings, z * s)
  }
  g.computeVertexNormals()
  return g
}

export const plantingShader = `
   if(sty==23.){
     vec2 st=vec2(U.x,Q.y);
     float cloud=noise(vec2(Q.x+.62*Q.z,Q.y)*.015);
     float grainy=noise(st*vec2(.23,.026)+cloud*.007);
     if(V.y>0.){
       float scar=fract(U.y*V.y+.067*grainy+.018);
       a*=.834+.236*grainy+.071*cloud+.102*scar-.226*(1.-smoothstep(.033,.129,scar));
     }else{
       // Keep fissures vertical on sloping trunks. Mip filtering removes
       // the fine grain before a tree reaches its distant silhouette.
       float ridge=noise(st*vec2(.124,.014)+vec2(.009*cloud,.0));
       float cut=1.-smoothstep(.14,.34,ridge+.119*(grainy-.5));
       float fibre=noise(st*vec2(.573,.062)+vec2(.026*ridge,0.));
       float relief=.53+.362*ridge+.238*grainy+.124*cloud+.251*fibre-.23*cut;
       a*=relief;
       a=mix(a,vec3(.456,.487,.265),smoothstep(.66,.84,cloud+.17*grainy)*(.37-.3*Q.y));
     }
     a*=1.-.135*wet;
   }else if(n.y>.75){
     float speck=noise(P.xz*.262);
     if(sty==61.){
       vec2 edge=(.5-abs(Q.xz))*vec2(1.34,1.01);
       float lip=min(edge.x,edge.y);
       vec3 mulch=mix(vec3(.281,.197,.142),vec3(.493,.397,.274),.59*speck+.41*noise(P.xz*.716));
       mulch*=.826+.39*noise(P.xz*.08);
       a=mix(a*(.93+.16*speck),mulch,smoothstep(.062,.073,lip));
       a*=1.-.22*smoothstep(.042,.085,lip)*(1.-smoothstep(.085,.132,lip));
     }else{
       float r=length(Q.xz);
       float angle=atan(Q.z,Q.x);
       float slots=smoothstep(.193,.204,r)*(1.-smoothstep(.437,.446,r));
       slots*=1.-smoothstep(.039,.046,abs(r-.321));
       float rib=smoothstep(-.47,-.24,cos(24.*angle));
       a*=.86+.256*speck-.59*slots*rib+.31*smoothstep(.471,.481,r);
       vec3 earth=vec3(.291,.203,.147)*(.68+.48*speck);
       a=mix(earth,a,smoothstep(.154,.16,r));
       if(V.y==1.){
         float remote=smoothstep(30.,47.,distance(P,cameraPosition));
         a=mix(earth*(.73+.33*noise(P.xz*.071))*(1.-.22*wet),a,remote);
       }
     }
   }
`
