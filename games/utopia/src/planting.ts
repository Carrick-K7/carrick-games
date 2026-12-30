import { CylinderGeometry } from 'three'
import { cos, sin, TAU } from './math.ts'

// Bias the lowest two courses towards the soil. The buttresses taper
// into longitudinal folds, leaving the upper joint at the branch origin.
export function trunk(detail=true) {
  const sides=detail?56:18,rings=detail?28:7
  const g = new CylinderGeometry(.306,.49,1,sides,rings)
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i)
    const u = p.getY(i) + .5, y = u * (.42 + .58 * u)
    const a = Math.atan2(z, x)
    const ridge = .5 + .5 * cos(6 * a + y * 2)
    const flare = (.16 + .535 * ridge) * Math.exp(-y * 12)
    let scale = .984 + flare + .061 * sin(3 * a - y * 4) + .067 * ridge
    if(detail){
      const notch=1-Math.pow(.5+.5*cos(11*a+3.14*y+.391*sin(5*a+4*y)),4)
      const knot=Math.hypot(1.8*sin(.5*(a-.956)),5.1*(y-.427))
      const collar=.22*Math.exp(-51*(knot-.326)**2)-.048*Math.exp(-21*knot*knot)
      const dry=.104*Math.exp(-41*(Math.hypot(2*sin(.5*(a+1.68)),6*(y-.679))-.278)**2)
      scale+=Math.min(1,y*8)*(collar+dry+.059*notch-.031)*Math.min(1,(1-y)*7)
      // Stay inside the planter's measured root envelope.
      scale=Math.min(scale,1.756)
    }
    p.setXYZ(i, x * scale + .102 * sin(y * TAU), y - .5, z * scale + .12 * sin(y * Math.PI))
  }
  g.computeVertexNormals()
  // CylinderGeometry duplicates its UV seam. Average only the side normals
  // there, retaining the sharp end faces and the separate cap UVs.
  const n=g.attributes.normal
  for(let j=0;j<=rings;j++){
    const a=j*(sides+1),b=a+sides
    const x=n.getX(a)+n.getX(b),y=n.getY(a)+n.getY(b),z=n.getZ(a)+n.getZ(b)
    const l=Math.hypot(x,y,z)
    n.setXYZ(a,x/l,y/l,z/l)
    n.setXYZ(b,x/l,y/l,z/l)
  }
  return g
}

// Sculpt scars of fallen fronds into the stem itself. The upper portion
// starts at the same diameter as the lower portion's last ring.
export function palmStem(top: boolean, far = false, detail = false) {
  const rings = top ? 8 : 10
  const g = new CylinderGeometry(top ? .37 : .416, top ? .552 : .53, 1, far ? 8 : detail ? 36 : 10, far ? 2 : (detail ? 6 : 2) * rings)
  if (far) return g
  const p = g.attributes.position
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), z = p.getZ(i), t = p.getY(i) + .5
    if(detail){
      const a=Math.atan2(x,z)
      const u=Math.round(t*rings*6)%6
      const knuckle=[0,.011,.031,.123,.083,.014][u]
      const stain=sin(a*3+2*t)+.43*cos(a*7-13*t)
      const bevel=sin(Math.PI*u/6)
      const radius=1+knuckle*(.834+.153*stain)+.021*sin(3*a+2*t)
      const slip=(.111+.183*x+.052*stain)*bevel
      p.setXYZ(i,x*radius,t-.5-slip/rings,z*radius)
      continue
    }
    const raised = Math.round(t * rings * 2) % 2
    const s = 1 + .083 * raised + .025 * sin(3 * Math.atan2(x, z) + 2 * t)
    p.setXYZ(i, x * s, t - .5 - raised * (.271 + x * .15) / rings, z * s)
  }
  g.computeVertexNormals()
  if(detail){
    const n=g.attributes.normal
    for(let j=0;j<=6*rings;j++){
      const i=37*j,h=i+36
      const x=n.getX(i)+n.getX(h),y=n.getY(i)+n.getY(h),z=n.getZ(i)+n.getZ(h)
      const d=Math.hypot(x,y,z)
      n.setXYZ(i,x/d,y/d,z/d)
      n.setXYZ(h,x/d,y/d,z/d)
    }
  }
  return g
}

export const plantingShader = `
   if(sty==23.){
     vec2 st=vec2(U.x,Q.y);
     if(V.y<=0.){
       // A continuous projection wraps across the cut in the cylinder UV.
       // The side branches have a different axis at every bifurcation.
       float axis=V.y<0.?U.y:Q.y;
       vec2 radial=V.y<0.?vec2(cos(6.2831853*U.x),sin(6.2831853*U.x))
                         :Q.xz-vec2(.102*sin((axis+.5)*6.2831853),.12*sin((axis+.5)*3.14159265));
       st=vec2(dot(radial,vec2(.721,.527))+.185*radial.x*radial.y,axis);
     }
     float cloud=noise(vec2(Q.x+.62*Q.z,Q.y)*.015);
     float grainy=noise(st*vec2(.23,.026)+cloud*.007);
     if(V.y>0.){
       float scar=fract(U.y*V.y+.067*grainy+.018);
       a*=.834+.236*grainy+.071*cloud+.102*scar-.226*(1.-smoothstep(.033,.129,scar));
     }else{
       if(V.y==0.){
         vec2 domain=Q.xz-vec2(.102*sin((Q.y+.5)*6.2831853),.12*sin((Q.y+.5)*3.14159265));
         vec2 knot=vec2(dot(domain,vec2(.817,-.577)),Q.y+.073);
         float eyelet=smoothstep(.316,.398,dot(domain,vec2(.577,.817)));
         float distK=length(knot*vec2(1.9,5.1));
         // The fibres split around the collar. The paired local projections
         // keep the grain continuous around the shaft, even at the UV seam.
         float growth=eyelet*exp(-6.*distK*distK);
         vec2 ring=domain/max(.02,length(domain));
         float bend=noise(vec2(dot(ring,vec2(-.613,.79))*.032,Q.y*.078));
         float split=noise(st*vec2(.106,.072)+.021*bend);
         st.x+=.041*growth+.026*(bend-.5)+.009*(split-.5);
         float socket=eyelet*(1.-smoothstep(.113,.284,distK));
         float rim=eyelet*(1.-smoothstep(.029,.113,abs(distK-.323)));
         a*=1.-.516*socket+.184*rim;
         // Short, overlapping lenticels and the lighter rolled bark lip.
         // Both attenuate before the crown switches to the street mesh.
         float nearTrunk=1.-smoothstep(3.,12.,distance(P,cameraPosition));
         if(nearTrunk>0.){
           vec2 key=st*vec2(.054,.59)+vec2(.015*split,.019*bend);
           float mark=noise(key);
           float lip=noise(key+vec2(.0,.0036));
           float flakes=smoothstep(.63,.896,mark+.091*(split-.5));
           float lipShade=smoothstep(.65,.906,lip+.063*(grainy-.5));
           float fissure=1.-smoothstep(.112,.308,split+.214*(grainy-.5));
           float relief=.117*(mark-lip)+.348*flakes-.311*lipShade-.224*fissure;
           a*=1.+nearTrunk*relief;
           vec3 side=cross(n,vec3(0.,1.,0.));
           n=normalize(n+nearTrunk*(side*(.15*(split-grainy)-.071*fissure)+vec3(0.,.193*(lip-mark),0.)));
         }
       }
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
