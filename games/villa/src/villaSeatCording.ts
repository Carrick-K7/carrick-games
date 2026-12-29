import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { VillaCloseStock } from './villaCloseStock.js';
import { dress, type ClothCut } from './villaUpholsteryFinish.js';

type Point = [number,number,number];
type Rim = { loop: THREE.Vector3[]; out: THREE.Vector3[]; gauge: number;
  frame: THREE.Matrix4; cut: ClothCut; dye: THREE.Color };
type Thread = { pose: THREE.Matrix4; tint: THREE.Color };
const unit = new THREE.Vector3(1,1,1);
const radius = .00365;

/** Follow exactly the cut line of the joined cushion, not a rectangular
 * outline. The binding is wrapped around a small cord. A second thread
 * curves out through two punctures at the side of this cord. */
function binding(path: Rim, steps: number) {
  const { loop, out, gauge } = path;
  const xyz:number[]=[],uv:number[]=[],ids:number[]=[],rgb:number[]=[];
  let running=0;
  for(let i=0; i<=loop.length; i++) {
    const j=i%loop.length;
    if (i>0) running+=loop[i-1].distanceTo(loop[j]);
    const p=loop[j], n=out[j];
    for(let k=0; k<=steps; k++) {
      const a=k*Math.PI*2/steps, t=Math.cos(a), b=Math.sin(a);
      const r=gauge*(.98+.028*Math.cos(2*a));
      const edge=i*(steps+1)+k;
      const shade=.79+.18*b+.073*t-.205*Math.max(0,-b)**4;
      xyz.push(p.x+r*t*n.x,p.y+r*b,p.z+r*t*n.z);
      rgb.push(shade,shade,shade);
      uv.push(running,a*gauge);
      if(i&&k) {
        const u=edge-steps-2;
        ids.push(u,u+1,edge-1, edge-1,u+1,edge);
      }
    }
  }
  const g=profile(xyz,uv,rgb,ids);
  // A continuous circular section needs a split UV and a shared normal
  // at the longitudinal seam. The beginning and end of the run meet too.
  const normal=g.getAttribute('normal');
  for(let i=0; i<=loop.length; i++) average(normal,i*(steps+1),i*(steps+1)+steps);
  for(let k=0;k<=steps;k++)average(normal,k,loop.length*(steps+1)+k);
  return dress(g,path.cut,path.dye).applyMatrix4(path.frame);
}

function average(attr:THREE.BufferAttribute|THREE.InterleavedBufferAttribute,a:number,b:number) {
  const n = new THREE.Vector3(attr.getX(a)+attr.getX(b), attr.getY(a)+attr.getY(b),
    attr.getZ(a)+attr.getZ(b)).normalize();
  attr.setXYZ(a,n.x,n.y,n.z);
  attr.setXYZ(b,n.x,n.y,n.z);
}

function profile(xyz:number[],uv:number[],rgb:number[],ids:number[]){
  const g=new THREE.BufferGeometry();
  g.setIndex(ids);
  g.setAttribute('position',new THREE.Float32BufferAttribute(xyz,3));
  g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));
  g.setAttribute('color',new THREE.Float32BufferAttribute(rgb,3));
  g.computeVertexNormals();
  return g;
}

function threadForm(fine:boolean){
  const xyz:number[]=[],uv:number[]=[],ids:number[]=[],rgb:number[]=[];
  const arcs=fine?9:3;
  const stations=fine?[-1,-.84,-.63,-.29,.08,.41,.67,.85,1]:[-1,0,1];
  const width=.000417;
  for(const [i,u] of stations.entries()){
    const lift=.000234-.00114*u**4;
    for(let j=0;j<=arcs;j++){
      const a=j/arcs*2*Math.PI, c=Math.cos(a), s=Math.sin(a);
      const r=width*(1+.135*Math.cos(2*a+u*Math.PI*3));
      const tint=(.93+.106*Math.cos(2*a+u*Math.PI*3))*(1-.5*u**6);
      xyz.push(.00342*u,.000186*u+r*s,-lift-r*c);
      uv.push(.00342*u,width*a);
      rgb.push(tint,tint,tint);
      const b=i*(arcs+1)+j;
      if(i&&j){
        const v=b-arcs-2;
        ids.push(v,v+1,b-1,b-1,v+1,b);
      }
    }
  }
  const g=profile(xyz,uv,rgb,ids);
  const n=g.getAttribute('normal');
  for(let i=0;i<stations.length;i++)average(n,i*(arcs+1),i*(arcs+1)+arcs);
  return dress(g,'flax');
}

function seams({loop,frame,out,dye,cut,gauge}:Rim,dest:Thread[]){
  const pitch=cut==='hide'?.0063:.00775;
  const tint=dye.clone().lerp(new THREE.Color('#eddfc1'),cut==='hide'?.53:.23);
  for(const [i,a] of loop.entries()){
    const b=loop[(i+1)%loop.length], l=a.distanceTo(b), count=Math.max(1,Math.round(l/pitch));
    const tx=b.clone().sub(a).normalize();
    for(let k=0;k<count;k++){
      const t=(k+.5)/count;
      const outside=out[i].clone().lerp(out[(i+1)%loop.length],t);
      const up=new THREE.Vector3().crossVectors(tx,outside).normalize();
      const inward=tx.clone().cross(up);
      const centre=a.clone().lerp(b,t).addScaledVector(outside,gauge*.953);
      centre.y-=gauge*.327;
      const scale=l/count*.875/.00684;
      const pose=new THREE.Matrix4().makeBasis(tx.clone().multiplyScalar(scale),up,inward).setPosition(centre);
      dest.push({pose:pose.premultiply(frame),tint:tint.clone().multiplyScalar(.948+.049*Math.sin(i*4+k*1.78))});
    }
  }
}

/** All the same elongated stitches share two moulds throughout the house.
 * Keep one batch per sofa so the position and lens of each eye select its
 * own cross-section without dragging the entire upstairs set along. */
export function seatTrimmings(root:THREE.Group, stock:VillaCloseStock, textile:THREE.MeshStandardMaterial) {
  const distant=threadForm(false), close=threadForm(true);
  return (origin:THREE.Matrix4,name:string) => {
    const rims:Rim[]=[];
    return {
      pin(g:THREE.BufferGeometry,cut:ClothCut,dye:THREE.ColorRepresentation,x:number,y:number,z:number,
          rx:number,ry:number,rz:number) {
        const wire=g.userData.upholsteryCord as Point[]|undefined;
        if (!wire) return;
        const pose=new THREE.Matrix4().compose(new THREE.Vector3(x,y,z),
          new THREE.Quaternion().setFromEuler(new THREE.Euler(rx,ry,rz)),unit);
        const loop=wire.map(pt=>new THREE.Vector3(...pt));
        const edge=loop.map((a,i)=>{
          const b=loop[(i+1)%loop.length];
          return new THREE.Vector3(b.z-a.z,0,a.x-b.x).normalize();
        });
        const out=edge.map((n,i)=>n.clone().add(edge[(i+edge.length-1)%edge.length]).normalize());
        rims.push({loop,out,frame:pose.premultiply(origin),gauge:cut==='hide'?.00326:radius,cut,dye:new THREE.Color(dye)});
      },
      hang(){
        if(!rims.length)return;
        const mold=(s:number)=>{
          const gs=rims.map(p=>binding(p,s)), g=mergeGeometries(gs,false);
          for(const piece of gs)piece.dispose();
          if(!g)throw Error('Inconsistent cord stock');
          g.computeBoundingBox();
          return g;
        };
        const coarse=mold(6), fine=mold(16);
        const welt=new THREE.Mesh(coarse,textile);
        welt.name='upholstery/cord/'+name;
        welt.receiveShadow=true;
        const sites=[coarse.boundingBox!.clone().union(fine.boundingBox!).expandByScalar(.002)];
        const group=new VillaCloseStock(sites,.00153);
        group.variant(welt,fine);
        group.enclose(welt,sites);
        const stitches:Thread[]=[];
        for(const path of rims)seams(path,stitches);
        const twine=new THREE.InstancedMesh(distant,textile,stitches.length);
        twine.name='upholstery/stitch/'+name;
        twine.receiveShadow=true;
        for (const [i,stitch] of stitches.entries()){
          twine.setMatrixAt(i,stitch.pose);
          twine.setColorAt(i,stitch.tint);
        }
        twine.boundingBox=sites[0].clone();
        twine.boundingSphere=sites[0].getBoundingSphere(new THREE.Sphere());
        group.variant(twine,close);
        group.enclose(twine,sites);
        root.add(welt,twine);
        stock.include(group);
      },
    };
  };
}
export type SeatFitting = ReturnType<ReturnType<typeof seatTrimmings>>;
