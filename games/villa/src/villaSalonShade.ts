import * as THREE from 'three';
import { loft, type Ring } from './villaFurnitureForms.js';

// [height from base, offset from the conical former, pleat fullness, ribbon]
// The pleats return to both binding hoops. Inner and outer faces share the
// folded edge rather than closing the shade with a solid disc.
export function pleatedSalonShade() {
  const rows=[
    [0,-.004,0,1],[.0007,-.001,0,1],[.002,.0006,0,1],
    [.006,.0007,0,1],[.007,.00055,0,2],[.009,.0005,0,2],
    [.010,.0004,0,1],[.012,0,0,1],[.0132,-.001,.07,0],
    [.024,-.002,.64,0],[.047,-.002,1,0],[.211,-.002,1,0],
    [.362,-.002,1,0],[.388,-.002,.54,0],[.393,-.001,.08,0],
    [.394,.00065,0,1],[.397,.00075,0,1],[.398,.0007,0,2],
    [.399,.0007,0,2],[.401,.0007,0,1],[.404,-.00045,0,1],
    [.405,-.002,0,1],[.405,-.0057,0,1],[.404,-.008,0,1],
    [.396,-.008,0,1],[.393,-.007,.06,0],[.388,-.006,.54,0],
    [.362,-.006,1,0],[.211,-.006,1,0],[.047,-.006,1,0],
    [.024,-.006,.64,0],[.013,-.006,.06,0],[.012,-.0085,0,1],
    [.002,-.0085,0,1],[.0007,-.007,0,1],[0,-.004,0,1],
  ] as const;
  const v=72, slices=4*v;
  const rings:Ring[]=rows.map(([y,delta,fold])=>Array.from({length:slices},(_,j)=>{
    const a=-Math.PI*2*j/slices;
    const tuck=Math.cos(v*a+.08*Math.sin(a*3+y));
    const radius=.337-.131*(y/.405)+delta+fold*(.005*tuck-.0007+.00034*Math.cos(a*7-.56*y));
    return [radius*Math.cos(a),y-.2025,radius*Math.sin(a)];
  }));
  const g=loft(rings,false,false);
  const color=new Float32Array(rows.length*slices*3);
  const uv=g.getAttribute('uv');
  for(let j=0;j<rows.length;j++){
    const [y,,fold,band]=rows[j];
    for(let i=0;i<slices;i++){
      const vertex=j*slices+i;
      const tuck=Math.cos(2*Math.PI*i/4);
      const strength=(.97+fold*(tuck*.115-.038))*(.865+.135*Math.sin(y/.405*Math.PI))*(j>24?1.08:1);
      color.set(band===1?[.27,.194,.118]:band===2?[.97,.692,.372]:
        [strength,strength*.985,strength*.934],3*vertex);
      uv.setXY(vertex,i/slices*6,y*3);
    }
  }
  g.setAttribute('color',new THREE.BufferAttribute(color,3));
  return g;
}
