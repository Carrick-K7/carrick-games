import * as THREE from 'three';
import { loft,rectRing,type Point } from './villaFurnitureForms.js';
import { standCuts } from './villaStandCuts.js';

export function bail(fine:boolean){
  const rings=standCuts.bow.filter(p=>fine||p[4]).map(([x,z,tx,tz])=>{
    const count=fine?56:24;
    return Array.from({length:count},(_,i):Point=>{
      const theta=2*Math.PI*i/count,r=5.8*Math.cos(theta);
      return [(x+tz*r)*.001,-.0058*Math.sin(theta),(-z+tx*r)*.001];
    });
  });
  return loft(rings);
}

export function frontAt(x:number){
  const u=1000*x;
  // The die stations are strictly ordered in x, including the two ends.
  const stations=standCuts.blade;
  let lo=1, hi:number=stations.length;
  while(lo<hi){
    const mid=(lo+hi)>>>1;
    if(stations[mid][0]>=u)hi=mid;else lo=mid+1;
  }
  if(lo===stations.length)throw Error('Past the bent leaf');
  const [a,b]=stations[lo-1],[s,t]=stations[lo];
  return .001*THREE.MathUtils.lerp(b,t,(u-a)/(s-a));
}

/** Quarter sawn veneers taken from either side of the same cut. Both
 * faces carry the grain continuously across the horizontal running gap.
 * A few millimetres are planed off the ends of each bent front. */
export function bowedLeaf(fine:boolean,elevation:number,guest:boolean,untrimmed=false){
  const end=fine?[.305,.306148,.307121,.307772,.308]:[.305,.30712,.308];
  const xs=standCuts.blade.filter(p=>(fine||p[4])&&(untrimmed||Math.abs(p[0])<304)).map(p=>p[0]*.001);
  if(!untrimmed)xs.push(...end,...end.map(x=>-x));
  xs.sort((a,b)=>a-b);
  const rings=xs.map(x=>{
    const front=frontAt(x),back=.248;
    const r=.003-Math.sqrt(Math.max(0,.003**2-Math.max(0,Math.abs(x)-.305)**2));
    const trim=untrimmed?0:r;
    const section=rectRing(.186-2*trim,front-back-2*trim,untrimmed?.00002:.00375-.72*trim,0,0,0,fine?7:3);
    return section.map(([y,,z]):Point=>[x,-y,z-(back+front)/2]);
  });
  const timber=loft(rings);
  const pos=timber.getAttribute('position'),uv=timber.getAttribute('uv');
  const slope=guest?.302:.521,cos=Math.cos(slope),sin=Math.sin(slope);
  const grain=.5+(guest?.275:.047);
  for(let i=0;i<pos.count;i++){
    const x=Math.abs(pos.getX(i)),y=pos.getY(i)+elevation,d=pos.getZ(i)+frontAt(Math.min(.308,x));
    // Include the arc of the face in the grain length. Only the
    // return crosses from the face to the edge of the veneer.
    const run=x+.00169*(x/.308)**3,rise=y+THREE.MathUtils.smootherstep(Math.abs(pos.getY(i)),.08925,.093)*d;
    uv.setXY(i,grain+(run*cos-rise*sin)/1.8,(run*sin+rise*cos)/.18);
  }
  timber.userData.villaFinishCharted=true;
  return timber;
}

/** A brass string let into the bow. Give both bends a closed, rounded
 * return, but never leave a straight chord suspended over the curved leaf. */
export function inlay(fine:boolean){
  const half=.282,drop=.071,r=.012;
  const path:THREE.Vector2[]=[];
  const arc=fine?12:5,pitch=fine?64:20;
  for(let i=0;i<4;i++){
    const x=i===0||i===3?half-r:-half+r,y=i<=1?drop-r:-drop+r;
    const theta=i*Math.PI/2;
    for(let j=0;j<=arc;j++){
      const a=theta+Math.PI*.5*j/arc;
      path.push(new THREE.Vector2(x+r*Math.cos(a),y+r*Math.sin(a)));
    }
    if(i%2===0)for(let j=1;j<pitch;j++)path.push(new THREE.Vector2(x*(1-2*j/pitch),y+Math.sign(y)*r));
  }
  const n=path.length;
  const shape=path.map(({x,y},i)=>{
    const tangent=path[(i+1)%n].clone().sub(path[i]).normalize().add(
      path[i].clone().sub(path[(i+n-1)%n]).normalize()).normalize();
    const m=fine?32:18;
    return Array.from({length:m},(_,k):Point=>{
      const a=2*Math.PI*k/m,h=.00131*Math.cos(a);
      const u=x+tangent.y*h,v=y-tangent.x*h;
      return [u,v,-frontAt(u)+.0001-.00111*Math.sin(a)];
    });
  });
  shape.push(shape[0]);
  const g=loft(shape,false,false);
  const normal=g.getAttribute('normal'),m=shape[0].length;
  for(let i=0;i<m;i++){
    const a=new THREE.Vector3().fromBufferAttribute(normal,i);
    a.add(new THREE.Vector3().fromBufferAttribute(normal,i+n*m)).normalize();
    for(const j of [i,i+n*m])normal.setXYZ(j,a.x,a.y,a.z);
  }
  return g;
}
