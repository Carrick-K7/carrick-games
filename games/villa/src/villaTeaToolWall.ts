import * as THREE from 'three';
import { along } from './villaCabinetmaker.js';
import { formedTube } from './villaFittingGeometry.js';
import { fieldFrame, sheet, stock, turn, type FurnitureKit } from './villaFurnitureForms.js';
import { teaCloth } from './villaKilnTable.js';
import { pantryPart } from './villaPantryFinish.js';

/** The tool silhouettes hang on pegs with actual individual cord loops.
 * All parts are transferred into the room's wood/metal/pottery batches. */
export function cabinetTools(k: FurnitureKit) {
  const { put, m, box } = k, xc=.96, front=-.057;
  put(fieldFrame(.941,1.34,.041,.036,true),m.walnut,xc,1.335,-.134);
  put(along(new THREE.BoxGeometry(.878,1.263,.034),'y'),m.oak,xc,1.335,-.151);
  box(xc,1.764,-.113,.833,.047,.035,m.walnut,0);
  box(.966,1.935,-.124,.357,.090,.036,m.brass,0);
  const xs=[.614,.780,.948,1.140,1.310];
  for(const x of xs) {
    put(turn([[.014,0],[.014,.004],[.009,.005],[.009,.056],[.013,.058],[.013,.065],[0,.066]],9),m.brass,x,1.764,-.100,Math.PI/2);
    put(formedTube([[-.007,0,0,.0026],[-.015,.023,.002,.0026],[-.011,.048,.003,.0026],
      [0,.056,.003,.0026],[.011,.047,.003,.0026],[.014,.023,.002,.0026],[.005,0,0,.0026]],5),m.linen,x,1.720,front);
  }
  // A real hollow split-bamboo measure: raised sides along the chamber, a
  // flattened cut lip below and a long, half-turned handle above.
  const scoop=sheet([-1,-.65,0,.65,1],[-1,-.75,-.40,.22,.50,.68,.80,1],(u,v,under)=>{
    const t=(v+1)/2, w=.016+.038*Math.sin(Math.min(1,t/.77)*Math.PI)**.65;
    return [u*w,-.384+.393*t,.015+.010*t+.027*(1-t)*u*u-(under?.004:0)];
  });
  put(along(scoop,'y'),m.oak,xs[0],1.720,front);
  // Bamboo tongs: two spring arms connected by a curved, laminated bridge,
  // ending in separated, inward-turned tips that could actually grasp a cup.
  put(formedTube([[-.010,-.414,.007,.005,.009],[-.026,-.400,.007,.006,.010],[-.024,-.307,.005,.004,.008],
    [-.011,-.101,0,.004,.007],[-.010,-.018,0,.005,.008],[-.007,.006,0,.006],
    [.003,.012,0,.006],[.011,.004,0,.006],[.015,-.063,0,.005,.007],
    [.021,-.238,.002,.004,.008],[.031,-.393,.005,.006,.010],[.019,-.411,.007,.005,.009]],7),m.oak,xs[1],1.720,front);
  // Brass strainer: open hoop and a shallow dished wire sieve; no opaque disc.
  put(stock([[0,0,0,.009],[0,-.10,.004,.008],[0,-.208,.005,.005]],7),m.walnut,xs[2],1.720,front);
  const sy=1.445,r=.068;
  put(new THREE.TorusGeometry(r,.0048,6,20),m.brass,xs[2],sy,front+.005);
  for(const chord of [-.047,-.023,0,.023,.047]) {
    const half=Math.sqrt(r*r-chord*chord), dip=.026*(1-chord*chord/(r*r));
    for(const horizontal of [false,true]) {
      const side: [number,number,number,number][]=[[-half,chord,.004,.00165],[0,chord,.004-dip,.00165],[half,chord,.004,.00165]];
      if(!horizontal)for(const p of side)[p[0],p[1]]=[p[1],p[0]];
      put(stock(side,4),m.brass,xs[2],sy,front);
    }
  }
  // Slim brass clearing pick in a turned handle; a separate tea brush has a
  // crimped ferrule and visible tapered bristle bundles, not a second rod.
  put(turn([[0,0],[.012,.005],[.016,.040],[.012,.083],[.011,.093],[.008,.100],[0,.105]],10),m.walnut,xs[3],1.623,front);
  put(turn([[.001,0],[.002,.017],[.0034,.19],[.006,.232]],8),m.brass,xs[3],1.392,front);
  put(turn([[.012,0],[.017,.023],[.016,.106],[.010,.182],[.015,.208],[.011,.220],[0,.224]],10),m.walnut,xs[4],1.505,front);
  put(turn([[.025,0],[.027,.005],[.025,.039],[.017,.048]],10),m.brass,xs[4],1.467,front);
  for(let i=0;i<9;i++) { const a=i*2.39, bx=.015*Math.cos(a),bz=.013*Math.sin(a);
    put(stock([[bx,0,bz,.008],[1.22*bx,-.027,1.22*bz,.008],[1.72*bx,-.058-.008*(i%2),1.54*bz,.003]],5),i%3?m.cream:m.sage,xs[4],1.469,front);
  }
  // A folded indigo wiping cloth on a dedicated shelf below the tools.
  box(.939,1.129,-.005,.84,.034,.31,m.walnut,.010);
  k.at(.746,1.146,-.014,-.10,()=>teaCloth(k,.291,.170,.062));
  for(const x of [.605,1.275]) put(formedTube([[0,0,0,.010],[0,.09,.095,.010],[0,.12,.115,.010]],6),m.brass,x,.983,-.132);
}

/** Short, arching cymbidium on the well-lit service ledge. Blade creases meet
 * the actual pseudobulbs, and the ochre sepals surround a contrasting lip. */
export function cabinetOrchid(k: FurnitureKit) {
  const { put,m }=k;
  pantryPart(k,turn([[0,.006],[.042,.006],[.044,0],[.062,0],[.067,.010],[.066,.021],[.078,.087],
    [.075,.111],[.081,.114],[.081,.124],[.071,.124],[.067,.113],[.063,.094]],14),'ochre',0,0,0,0,0,0,'turned');
  put(turn([[.069,.111],[.049,.115],[0,.120]],12),m.soil,0,0,0);
  for(let i=0;i<12;i++) {
    const h=.105+(i%3)*.036,reach=.061+.012*(i%6),a=i*2.399;
    const g=sheet([-1,0,1],[-1,-.52,-.03,.45,.80,1],(u,v)=>{
      const t=(v+1)/2,w=.012*(1-t*.88)*(1+.17*Math.sin(t*Math.PI));
      return [w*u,h*Math.sin(t*2.06)+w*(1-Math.abs(u))*.30,.009+reach*t*t];
    },true);
    put(g,i%3?m.leaf:m.leafLight,Math.sin(a)*.017,.115,Math.cos(a)*.017,-.14,a,.10);
  }
  for(let j=0;j<2;j++) {
    const s=j?1:-1, yy=.305+.023*j;
    put(stock([[s*.007,.116,0,.0038],[s*.025,.184,-.008,.0035],[s*.045,yy-.035,.010,.003],
      [s*.062,yy,.023,.0023],[s*.072,yy+.024,.013,.0015]],5),m.leaf,0,0,0);
    for(let i=0;i<5;i++) {
      const a=2*Math.PI*i/5+.13;
      put(sheet([-1,0,1],[-1,-.42,.32,1],(u,v)=>{const t=(v+1)/2;return [u*(.001+.011*Math.sin(t*Math.PI)),.030*t,.008*t+.009*(1-u*u)*Math.sin(t*Math.PI)];},true),
        i%2?m.cream:m.leafLight,s*.062,yy,.023,.21,0,a);
    }
    put(turn([[.003,0],[.006,.004],[.008,.008],[.006,.013],[.003,.014]],7),m.coral,s*.062,yy-.006,.030,Math.PI/2);
  }
}
