import * as THREE from 'three';
import { VillaCloseStock } from './villaCloseStock.js';
import { fringeCount } from './villaFurnitureAccents.js';
import { dress } from './villaUpholsteryFinish.js';

type Ring=[number,number,number,number,number];
/** A double lashing, a tucked root and an open fan. Positions in millimetres
 * on the loom. Ground is zero and plus Z is away from the hem. The last
 * loops relax on the floor independently of the height of the wool pile. */
export function tieBundle(close:boolean){
  const position:number[]=[], colours:number[]=[], uv:number[]=[], ids:number[]=[];
  const unwind=new Map<number,number>(),seam:number[]=[];
  function tow(rings:Ring[],N:number,dye:number,spin=0){
    const circumference=Math.PI*Math.max(...rings.map(q=>q[3]+q[4]));
    for(const [j,[x,y,z,w,h]] of rings.entries()){
      const start=position.length/3;
      for(let k=0;k<N;k++){
        const a=2*Math.PI*k/N,phase=spin*z*.48;
        const nx=Math.cos(a),ny=Math.sin(a);
        const tooth=1+.117*Math.cos(2*a+phase);
        const qx=x+nx*w*tooth,qy=y+ny*h*tooth;
        position.push(qx*.001,qy*.001,z*.001);
        uv.push((k/N*circumference+z*.19)*.001,z*.001);
        const tint=dye*(.87+.118*Math.cos(2*a+phase)+.036*Math.sin(k+j*2.8))*
          (.68+.32*THREE.MathUtils.smoothstep(qy,0,4))*(.80+.20*ny);
        colours.push(tint,tint,tint);
        if(j){
          const a=start+k,b=start+(k+1)%N;
          ids.push(a-N,b-N,a,b-N,b,a);
          if(k+1===N) seam.push(ids.length-5,ids.length-3,ids.length-2);
        }
      }
    }
    // Independent planar cuts at both ends. No collapsed triangles in
    // the woven swatch and no cap normals bleeding into the side wall.
    const last=position.length/3-N;
    for(const end of [0,1]){
      const from=end?last:last-(rings.length-1)*N,base=position.length/3;
      for(let k=0;k<N;k++){
        const i=(from+k)*3;
        position.push(position[i],position[i+1],position[i+2]);
        colours.push(colours[i],colours[i+1],colours[i+2]);
        uv.push(position[i]+.023,position[i+1]);
        if(k>1)ids.push(base,base+k-end,base+k-1+end);
      }
    }
    for(const corner of seam)unwind.set(corner,circumference*.001);
    seam.length=0;
  }
  if(close){
    tow([[0,17.2,-9,10.6,1.78],[0,17.6,1.5,10.8,1.87],[0,16.7,5,10.4,2.6],[0,14.8,9,8.3,3.6],
      [0,13.1,12,7.2,3.44],[0,11.2,16.7,7.92,3.33],[0,10.7,18,7.21,2.2]],14,1.04,.9);
    for(const p of [11.8,15.53]){
      const y=18.6-.458*p;
      tow([[0,y+.31,p-1.68,7.5,3.93],[0,y+.21,p-1.14,8.15,4.48],[0,y+.12,p-.42,8.56,4.62],
        [0,y-.14,p+.64,8.61,4.7],[0,y-.39,p+1.16,8.2,4.21],[0,y-.55,p+1.53,7.58,3.72]],
        14,1.16,.34);
    }
    for(let i=-3;i<=3;i++){
      const end=46+3.78*Math.sin(i*3.74)+1.26*Math.cos(i*2.27);
      const stations:Ring[]=[];
      for(let k=0;k<=12;k++){
        const t=k/12, spread=.41+.59*THREE.MathUtils.smoothstep(t,.05,.88);
        const z=15.7+t*(end-15.7);
        const x=i*4.02*spread+1.42*Math.sin(t*5.43+i*.83)*t;
        const h=(1.32-.4*t)*(1-.56*t**12);
        const y=.28+1.16*h+9.67*(1-t)**2.78+.24*Math.sin(i+8*t);
        stations.push([x,y,z,(1.38+.44*t)*(1-.59*t**12),h]);
      }
      tow(stations,7,1.07+.128*Math.cos(i*2.4),i%2===0?1.35:-1.29);
    }
  }else{
    tow([[0,17.2,-9,10.6,1.62],[0,17.6,1.5,10.8,1.75],[0,13.65,11.8,8.5,4.7],[0,10.07,18,7,2.18],
      [0,3.39,31,9.5,1.6],[0,1.14,46,13.02,.6]],6,1.06);
  }
  const g=new THREE.BufferGeometry();
  g.setAttribute('position',new THREE.Float32BufferAttribute(position,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(colours,3));
  g.setIndex(ids);g.computeVertexNormals();
  const yarn=g.toNonIndexed();g.dispose();
  const yarnUV=yarn.getAttribute('uv');
  for(const [i,period] of unwind)yarnUV.setX(i,yarnUV.getX(i)+period);
  return yarn;
}

/** Register one shared family per floor finish. Height in the matrix is
 * taken from the top of this rug's own supporting slab, including the
 * thin rush mat under the tea seats and the riser in the screening room. */
export function tieEdges(root:THREE.Group,stock:VillaCloseStock){
  function pair(dyed:boolean){
    const make=(close:boolean)=>{
      const g=tieBundle(close);
      const finished=dyed?dress(g,'flax','#ddceb5'):g;
      finished.computeBoundingBox();
      return finished;
    };
    return [make(false),make(true)] as const;
  }
  const inside=pair(true), outdoor=pair(false);
  let epoch=0;
  return (frame:THREE.Matrix4,x:number,y:number,z:number,w:number,d:number,
    bed:number,m:THREE.Material,dyed:boolean)=>{
    const [far,near]=dyed?inside:outdoor;
    const n=fringeCount(w);
    const ties=new THREE.InstancedMesh(far,m,2*n);
    const base=frame.clone().multiply(new THREE.Matrix4().makeTranslation(x,y-bed+.00033,z));
    const bounds:THREE.Box3[]=[];
    const volume=near.boundingBox!.clone().union(far.boundingBox!),work=new THREE.Box3();
    const full=new THREE.Box3();
    const t=new THREE.Matrix4();
    let slot=0;
    for(const sign of [-1,1]){
      const edge=sign*(d/2-.056);
      const b=new THREE.Box3();
      bounds.push(b);
      for(let i=0;i<n;i++){
        const phase=sign*d+i*8.17+epoch*.812;
        const k=w*((i+.5)/n-.5);
        t.set(sign*(1+.058*Math.cos(phase)),0,.142*Math.sin(phase),k,
          0,(bed-.00033)/.018,0,0,0,0,sign*(.953+.093*Math.sin(phase*2.25)),edge,0,0,0,1);
        t.premultiply(base);ties.setMatrixAt(slot,t);
        b.union(work.copy(volume).applyMatrix4(t));
        ties.setColorAt(slot,new THREE.Color().setScalar(.91+.082*Math.cos(phase*.83)));
        slot++;
      }
    }
    // Three caches bounds on InstancedMesh as well as on the geometry.
    // Include both dies, even on the first distant submission.
    for(const b of bounds)full.union(b);
    ties.boundingBox=full;
    ties.boundingSphere=full.getBoundingSphere(new THREE.Sphere());
    ties.name='rug/knots/'+epoch++;
    ties.receiveShadow=true;
    root.add(ties);
    // Extreme tips diverge by at most 7 mm, measured after the longest
    // stretch. Keep all seven threads until this fits within one pixel.
    const detail=new VillaCloseStock(bounds,.007);
    detail.variant(ties,near);
    stock.include(detail);
    stock.enclose(ties,bounds);
    return ties;
  };
}
